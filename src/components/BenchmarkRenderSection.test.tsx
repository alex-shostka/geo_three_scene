import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';
import {
  summarizeCanvas,
  summarizeGlobe,
  type GlobeRenderFrame,
  type GpuTimerState,
  type RenderFrame,
} from '../lib/benchmark/renderTimes';
import type { LoadStepResult } from '../lib/benchmark/summarizeRuns';
import { benchmarkRunStarted, benchmarkStepFinished, runBenchmark, type RunConditions } from '../store/benchmarkSlice';
import { makeStore } from '../store/index';
import { BenchmarkRenderSection } from './BenchmarkRenderSection';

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
  runs: 1,
};

function repeat<T>(count: number, item: T): T[] {
  return Array.from({ length: count }, () => item);
}

function stepWith(gpuTimer: GpuTimerState, globe: GlobeRenderFrame[], overlay: RenderFrame[] | null): LoadStepResult {
  return {
    step: 1,
    label: '50 km',
    height: 50_000,
    loadMs: 3400,
    afterArrivalMs: 400,
    frame: { map: { drawCalls: 120, triangles: 250_000, largestCall: 131_072 }, overlay: null },
    frames: {
      stats: { count: globe.length, p50Ms: 30, p95Ms: 30, p99Ms: 30, maxMs: 30, slowShare: 0 },
      worst: [],
      loafSupported: true,
    },
    tiles: { count: 40, triangles: 22_800, requests: 25, bytes: 310_000, levels: [{ level: 10, tiles: 40 }] },
    render: {
      gpuTimer,
      globe: summarizeGlobe(globe, gpuTimer),
      overlay: summarizeCanvas(overlay, gpuTimer),
      overlayFrames: overlay,
    },
  };
}

function renderSection(step: LoadStepResult | null, running = false) {
  const store = makeStore();

  store.dispatch(runBenchmark.pending('req-1', conditions));

  if (step) {
    store.dispatch(benchmarkRunStarted());
    store.dispatch(benchmarkStepFinished(step));
  }

  render(
    <Provider store={store}>
      <BenchmarkRenderSection running={running} />
    </Provider>,
  );
}

function rowTexts(tableIndex: number): string[] {
  const table = screen.getAllByRole('table')[tableIndex];

  return [...(table?.querySelectorAll('tbody tr') ?? [])].map((row) => row.textContent ?? '');
}

describe('BenchmarkRenderSection', () => {
  it('asks to press Start before the first step', () => {
    renderSection(null);

    expect(rowTexts(0)).toEqual(['Press Start to measure']);
    expect(rowTexts(1)).toEqual(['Press Start to measure']);
  });

  it('shows globe CPU, GPU and outside render times when the GPU timer is reliable', () => {
    renderSection(
      stepWith('reliable', repeat(30, { durationMs: 30, cpu: 8, gpu: 12 }), repeat(30, { cpu: 1, gpu: 2 })),
    );

    expect(rowTexts(0)).toEqual(['150 km8.0 / 8.012.0 / 12.018.0 / 18.0']);
    expect(rowTexts(1)).toEqual(['150 km301.0 / 1.02.0 / 2.0']);
  });

  it('dashes GPU with its reason and marks outside render as an upper bound on an unreliable timer', () => {
    renderSection(stepWith('unreliable', repeat(30, { durationMs: 30, cpu: 8, gpu: null }), []));

    expect(screen.getAllByRole('img', { name: /GPU timer is unreliable here/ })).toHaveLength(2);
    expect(screen.getAllByTitle(/Upper bound/)).toHaveLength(2);
    expect(screen.getAllByRole('img', { name: 'No frames drawn during this step' })).toHaveLength(4);
  });

  it('shows how many overlay frames are missing for a percentile', () => {
    renderSection(
      stepWith('unavailable', repeat(30, { durationMs: 30, cpu: 8, gpu: null }), repeat(7, { cpu: 1, gpu: null })),
    );

    expect(rowTexts(1)).toEqual(['150 km71.0 / —— / —']);
    expect(screen.getByRole('img', { name: 'Too few frames for p95: 7 of 20' })).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: 'GPU timer is not available in this browser' })).toHaveLength(4);
  });

  it('keeps the overlay table with dashes when the overlay is off', () => {
    renderSection(stepWith('reliable', repeat(30, { durationMs: 30, cpu: 8, gpu: 12 }), null));

    expect(rowTexts(1)).toEqual(['150 km0— / —— / —']);
    expect(screen.getAllByRole('img', { name: 'Overlay is off (?overlay=off)' })).toHaveLength(4);
  });
});
