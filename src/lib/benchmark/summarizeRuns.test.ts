import { describe, expect, it } from 'vitest';
import { summarizeCanvas, summarizeGlobe } from './renderTimes';
import { summarizeRoute, summarizeRuns, warmupRunsFor, type LoadStepResult } from './summarizeRuns';

function run(...times: number[]): LoadStepResult[] {
  return times.map((loadMs, index) => ({
    step: index + 1,
    label: `step ${index + 1}`,
    height: 1000,
    loadMs,
    afterArrivalMs: loadMs / 10,
    frame: { map: { drawCalls: loadMs / 100, triangles: loadMs * 10, largestCall: loadMs }, overlay: null },
    frames: {
      stats: { count: 60, p50Ms: loadMs / 20, p95Ms: loadMs / 5, p99Ms: loadMs / 4, maxMs: loadMs / 2, slowShare: 0 },
      worst: [],
      loafSupported: true,
    },
    tiles: {
      count: loadMs / 10,
      triangles: loadMs * 5,
      requests: loadMs / 20,
      bytes: loadMs * 100,
      levels: [{ level: 14, tiles: loadMs / 10 }],
    },
    render: {
      gpuTimer: 'unreliable',
      globe: summarizeGlobe([{ durationMs: loadMs / 20, cpu: loadMs / 40, gpu: null }], 'unreliable'),
      overlay: summarizeCanvas(null, 'unreliable'),
      overlayFrames: null,
    },
  }));
}

describe('warmupRunsFor', () => {
  it('keeps a single run and drops the first of several', () => {
    expect(warmupRunsFor(1)).toBe(0);
    expect(warmupRunsFor(5)).toBe(1);
  });
});

describe('summarizeRuns', () => {
  it('uses a single run as it is', () => {
    const [summary] = summarizeRuns([run(400)], 0);

    expect(summary).toMatchObject({ samples: 1, medianMs: 400, minMs: 400, maxMs: 400 });
  });

  it('drops the warm-up run and takes the median per step', () => {
    const summaries = summarizeRuns([run(9000, 900), run(100, 10), run(300, 30), run(200, 20)], 1);

    expect(summaries.map((summary) => summary.medianMs)).toEqual([200, 20]);
    expect(summaries[0]).toMatchObject({
      samples: 3,
      minMs: 100,
      maxMs: 300,
      medianAfterArrivalMs: 20,
      medianTriangles: 2000,
      medianDrawCalls: 2,
      medianLargestCall: 200,
      medianTiles: 20,
      medianTileTriangles: 1000,
      medianTileRequests: 10,
      medianTileBytes: 20_000,
      medianFrameP50Ms: 10,
      medianFrameP95Ms: 40,
      medianFps: 100,
      levels: [{ level: 14, tiles: 20 }],
    });
  });

  it('counts each step over the runs that reached it', () => {
    const summaries = summarizeRuns([run(1, 1), run(100, 10), run(300)], 1);

    expect(summaries.map((summary) => summary.samples)).toEqual([2, 1]);
  });

  it('is empty until a measured run has a step', () => {
    expect(summarizeRuns([run(100), []], 1)).toEqual([]);
  });
});

describe('summarizeRoute', () => {
  it('takes the median of full-route times, not the sum of step medians', () => {
    const route = summarizeRoute([run(9000, 9000), run(100, 500), run(500, 100), run(300, 300)], 1, 2);

    expect(route).toMatchObject({ samples: 3, medianMs: 600 });
  });

  it('skips runs that did not finish the route', () => {
    expect(summarizeRoute([run(100), run(100, 200), run(300)], 1, 2)).toMatchObject({ samples: 1, medianMs: 300 });
    expect(summarizeRoute([run(100, 200), run(300)], 1, 2)).toBeNull();
  });
});
