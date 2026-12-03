import { describe, expect, it } from 'vitest';
import { summarizeCommits } from './summarizeCommits.mjs';

function commitAt(atMs, overrides = {}) {
  return {
    atMs,
    renderer: 'react-dom',
    renderMs: 2,
    layoutEffectsMs: 0,
    passiveEffectsMs: 0,
    components: [{ name: 'AppFooter', selfMs: 1 }],
    ...overrides,
  };
}

function stepMeasure(run, startMs) {
  return {
    name: `Run ${run} · step 1 · 50 km`,
    startMs,
    durationMs: 1500,
    tooltip: `Run ${run}, step 1, 50 km: 1500 ms (500 ms after the camera stopped), 10 triangles`,
  };
}

describe('summarizeCommits', () => {
  it('counts commits during the flight and ignores the wait after arrival', () => {
    const summary = summarizeCommits({ measures: [stepMeasure(1, 1000)], commits: [commitAt(1500), commitAt(2200)] });

    expect(summary).toMatchObject({ flights: 1, flightMs: 1000, commits: 1, reactMs: 2, sharePercent: 0.2 });
  });

  it('drops the warm-up run when there are more runs', () => {
    const summary = summarizeCommits({
      measures: [stepMeasure(1, 1000), stepMeasure(2, 5000)],
      commits: [commitAt(1500), commitAt(5500), commitAt(5600)],
    });

    expect(summary).toMatchObject({ flights: 1, commits: 2 });
  });

  it('leaves out commits of the Benchmark panel and the overlay', () => {
    const summary = summarizeCommits({
      measures: [stepMeasure(1, 1000)],
      commits: [
        commitAt(1100),
        commitAt(1200, { components: [{ name: 'BenchmarkPanel', selfMs: 3 }] }),
        commitAt(1300, { renderer: '@react-three/fiber', renderMs: null }),
      ],
    });

    expect(summary).toMatchObject({ commits: 1, benchmarkPanelCommits: 1, overlayCommits: 1, reactMs: 2 });
  });

  it('adds layout and passive effects to the React time', () => {
    const summary = summarizeCommits({
      measures: [stepMeasure(1, 1000)],
      commits: [commitAt(1100, { layoutEffectsMs: 1, passiveEffectsMs: 3 })],
    });

    expect(summary).toMatchObject({ reactMs: 6, medianCommitMs: 6 });
  });

  it('sums renders and self time per component', () => {
    const summary = summarizeCommits({ measures: [stepMeasure(1, 1000)], commits: [commitAt(1100), commitAt(1200)] });

    expect(summary.topByRenders).toEqual([{ name: 'AppFooter', renders: 2, selfMs: 2 }]);
  });

  it('throws when the arrival time is missing from the tooltip', () => {
    const measures = [{ ...stepMeasure(1, 1000), tooltip: 'Run 1' }];

    expect(() => summarizeCommits({ measures, commits: [] })).toThrow("Can't read the arrival time");
  });

  it('throws without a route unless all commits are requested', () => {
    const recording = { measures: [], commits: [commitAt(10)] };

    expect(() => summarizeCommits(recording)).toThrow('no finished benchmark steps');
    expect(summarizeCommits(recording, { all: true })).toMatchObject({ commits: 1, sharePercent: null });
  });
});
