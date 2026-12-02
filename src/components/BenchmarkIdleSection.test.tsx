import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';
import type { IdleFrames } from '../lib/benchmark/idleFrames';
import { benchmarkIdleMeasured, runBenchmark, type RunConditions } from '../store/benchmarkSlice';
import { makeStore } from '../store/index';
import { BenchmarkIdleSection } from './BenchmarkIdleSection';

const conditions: RunConditions = {
  width: 1600,
  height: 864,
  devicePixelRatio: 2,
  flightSeconds: 3,
  maximumScreenSpaceError: 2,
  overlay: true,
  glbTiles: false,
  renderMode: 'demand',
  renderScale: 1,
  globeBuffer: { width: 1600, height: 864 },
  gpuTimerEnabled: true,
  runs: 3,
};

function renderSection(idle: IdleFrames[], running = false) {
  const store = makeStore();

  store.dispatch(runBenchmark.pending('req-1', conditions));
  idle.forEach((run) => store.dispatch(benchmarkIdleMeasured(run)));
  render(
    <Provider store={store}>
      <BenchmarkIdleSection running={running} warmupRuns={1} />
    </Provider>,
  );
}

function rowTexts(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent ?? '');
}

describe('BenchmarkIdleSection', () => {
  it('lists every run, marks the warm-up and adds the median of the measured runs', () => {
    renderSection([
      { seconds: 5, mapFps: 60, overlayFps: 60 },
      { seconds: 5, mapFps: 0.4, overlayFps: 0 },
      { seconds: 5, mapFps: 0.2, overlayFps: 0 },
    ]);

    expect(rowTexts()).toEqual(['1 · warm-up60.060.0', '20.40.0', '30.20.0', 'Median0.30.0']);
  });

  it('shows a dash for the overlay when it is not mounted', () => {
    renderSection([{ seconds: 5, mapFps: 0, overlayFps: null }]);

    expect(screen.getByRole('cell', { name: '—' })).toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: 'Median' })).not.toBeInTheDocument();
  });

  it('says it is measuring while a run is going', () => {
    renderSection([], true);

    expect(screen.getByRole('cell', { name: 'Measuring…' })).toBeInTheDocument();
  });
});
