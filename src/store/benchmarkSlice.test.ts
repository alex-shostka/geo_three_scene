import { describe, expect, it } from 'vitest';
import { BENCHMARK_STATUS } from '../constants';
import type { GpuCalibration } from '../lib/benchmark/gpuCalibration';
import { summarizeCanvas, summarizeGlobe, summarizeRunsRender } from '../lib/benchmark/renderTimes';
import type { LoadStepResult } from '../lib/benchmark/summarizeRuns';
import {
  benchmarkIdleMeasured,
  benchmarkRunStarted,
  benchmarkStepFinished,
  gpuCalibrationMeasured,
  initialLoadMeasured,
  refreshRateMeasured,
  runBenchmark,
  selectBenchmarkConditions,
  selectBenchmarkError,
  selectBenchmarkRuns,
  selectBenchmarkStatus,
  selectFinishedStepsCount,
  selectGpuCalibration,
  selectIdleRuns,
  selectIdleSummary,
  selectInitialLoad,
  selectLastOverlay,
  selectLoafSupported,
  selectRefreshRate,
  selectRouteSummary,
  selectStepSummaries,
  selectWorstFrames,
  type RunConditions,
} from './benchmarkSlice';
import { makeStore } from './index';

const step: LoadStepResult = {
  step: 1,
  label: '50 km',
  height: 50_000,
  loadMs: 3400,
  afterArrivalMs: 400,
  frame: { map: { drawCalls: 120, triangles: 250_000, largestCall: 131_072 }, overlay: null },
  frames: {
    stats: { count: 180, p50Ms: 16.7, p95Ms: 40, p99Ms: 90, maxMs: 120, slowShare: 0.02 },
    worst: [{ endMs: 900, durationMs: 120, scripts: null }],
    loafSupported: true,
  },
  tiles: { count: 40, triangles: 22_800, requests: 25, bytes: 310_000, levels: [{ level: 10, tiles: 40 }] },
  render: {
    gpuTimer: 'unreliable',
    globe: summarizeGlobe([{ durationMs: 16.7, cpu: 6, gpu: null }], 'unreliable'),
    overlay: summarizeCanvas([], 'unreliable'),
    overlayFrames: [],
  },
};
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

function storeWithWarmupAndMeasuredRun(warmupStep: LoadStepResult, measuredStep: LoadStepResult) {
  const store = makeStore();

  store.dispatch(runBenchmark.pending('req-1', { ...conditions, runs: 2 }));
  store.dispatch(benchmarkRunStarted());
  store.dispatch(benchmarkStepFinished(warmupStep));
  store.dispatch(benchmarkRunStarted());
  store.dispatch(benchmarkStepFinished(measuredStep));

  return store;
}

const started = runBenchmark.pending('req-1', conditions);
const failed = runBenchmark.rejected(new Error('Tiles did not finish loading within 60 s'), 'req-1', conditions);

describe('benchmark', () => {
  it('stores the GPU timer calibration of a Start and clears it on the next one', () => {
    const store = makeStore();
    const calibration: GpuCalibration = { state: 'unreliable', lightMs: [0.003], heavyMs: [0.003] };

    store.dispatch(started);
    store.dispatch(gpuCalibrationMeasured(calibration));
    expect(selectGpuCalibration(store.getState())).toEqual(calibration);

    store.dispatch(started);
    expect(selectGpuCalibration(store.getState())).toBeNull();
  });

  it('collects step results until the run finishes', () => {
    const store = makeStore();

    store.dispatch(started);
    store.dispatch(benchmarkRunStarted());
    store.dispatch(benchmarkStepFinished(step));

    expect(selectBenchmarkStatus(store.getState())).toBe(BENCHMARK_STATUS.RUNNING);

    store.dispatch(runBenchmark.fulfilled(undefined, 'req-1', conditions));

    expect(selectBenchmarkStatus(store.getState())).toBe(BENCHMARK_STATUS.DONE);
    expect(selectBenchmarkRuns(store.getState())).toEqual([[step]]);
  });

  it('a new run clears the previous results and error', () => {
    const store = makeStore();

    store.dispatch(started);
    store.dispatch(benchmarkRunStarted());
    store.dispatch(benchmarkStepFinished(step));
    store.dispatch(failed);
    store.dispatch(started);

    expect(selectBenchmarkRuns(store.getState())).toEqual([]);
    expect(selectBenchmarkError(store.getState())).toBeNull();
  });

  it('a failed run keeps the steps that finished', () => {
    const store = makeStore();

    store.dispatch(started);
    store.dispatch(benchmarkRunStarted());
    store.dispatch(benchmarkStepFinished(step));
    store.dispatch(failed);

    expect(selectBenchmarkStatus(store.getState())).toBe(BENCHMARK_STATUS.ERROR);
    expect(selectBenchmarkRuns(store.getState())).toEqual([[step]]);
  });

  it('a new run keeps the page-open measurement', () => {
    const store = makeStore();

    store.dispatch(initialLoadMeasured({ ms: 2100, tabWasHidden: false }));
    store.dispatch(started);

    expect(selectInitialLoad(store.getState())).toEqual({ ms: 2100, tabWasHidden: false });
  });

  it('remembers the conditions the run started with', () => {
    const store = makeStore();

    store.dispatch(started);

    expect(selectBenchmarkConditions(store.getState())).toEqual(conditions);
  });

  it('keeps every run separately', () => {
    const store = makeStore();
    const secondStep = { ...step, loadMs: 3100 };

    store.dispatch(runBenchmark.pending('req-1', { ...conditions, runs: 2 }));
    store.dispatch(benchmarkRunStarted());
    store.dispatch(benchmarkStepFinished(step));
    store.dispatch(benchmarkRunStarted());
    store.dispatch(benchmarkStepFinished(secondStep));

    expect(selectBenchmarkRuns(store.getState())).toEqual([[step], [secondStep]]);
  });

  it('a cancelled run keeps the steps that finished', async () => {
    const store = makeStore();
    const task = store.dispatch(runBenchmark(conditions));

    store.dispatch(benchmarkRunStarted());
    store.dispatch(benchmarkStepFinished(step));
    task.abort();
    await task;

    expect(selectBenchmarkStatus(store.getState())).toBe(BENCHMARK_STATUS.CANCELLED);
    expect(selectBenchmarkRuns(store.getState())).toEqual([[step]]);
    expect(selectBenchmarkError(store.getState())).toBeNull();
  });

  it('summarizes measured runs and memoizes the result', () => {
    const warmupStep = { ...step, loadMs: 5000 };
    const overlay = { drawCalls: 8, triangles: 16 };
    const measuredStep = { ...step, loadMs: 3000, frame: { ...step.frame, overlay } };
    const store = storeWithWarmupAndMeasuredRun(warmupStep, measuredStep);

    const state = store.getState();

    expect(selectFinishedStepsCount(state)).toBe(2);
    expect(selectLastOverlay(state)).toEqual(overlay);
    expect(selectStepSummaries(state)).toEqual([
      {
        step: 1,
        label: '50 km',
        samples: 1,
        medianMs: 3000,
        p25Ms: 3000,
        p75Ms: 3000,
        minMs: 3000,
        maxMs: 3000,
        medianAfterArrivalMs: 400,
        medianTriangles: 250_000,
        medianDrawCalls: 120,
        medianLargestCall: 131_072,
        medianTiles: 40,
        medianTileTriangles: 22_800,
        medianTileRequests: 25,
        medianTileBytes: 310_000,
        medianFrameP50Ms: 16.7,
        medianFrameP95Ms: 40,
        medianFps: 1000 / 16.7,
        levels: [{ level: 10, tiles: 40 }],
        render: summarizeRunsRender([measuredStep.render]),
      },
    ]);
    expect(selectRouteSummary(state)).toEqual({
      samples: 1,
      medianMs: 3000,
      p25Ms: 3000,
      p75Ms: 3000,
    });
    expect(selectStepSummaries(state)).toBe(selectStepSummaries(state));
    expect(selectRouteSummary(state)).toBe(selectRouteSummary(state));
  });

  it('lists the slowest frames of the measured runs, slowest first', () => {
    const frameOf = (endMs: number, durationMs: number) => ({ endMs, durationMs, scripts: [] });
    const warmupStep = { ...step, frames: { ...step.frames, worst: [frameOf(100, 900)] } };
    const measuredStep = {
      ...step,
      frames: {
        ...step.frames,
        worst: [40, 300, 60, 80, 200, 70].map((durationMs, index) => frameOf(index, durationMs)),
      },
    };
    const store = storeWithWarmupAndMeasuredRun(warmupStep, measuredStep);

    const worst = selectWorstFrames(store.getState());

    expect(worst.map((frame) => frame.durationMs)).toEqual([300, 200, 80, 70, 60]);
    expect(worst[0]).toMatchObject({ run: 2, step: 1, label: '50 km' });
  });

  it('remembers the refresh rate until the next run starts', () => {
    const store = makeStore();

    store.dispatch(started);
    store.dispatch(refreshRateMeasured(120));

    expect(selectRefreshRate(store.getState())).toBe(120);

    store.dispatch(started);

    expect(selectRefreshRate(store.getState())).toBeNull();
  });

  it('reports whether the browser gave Long Animation Frames', () => {
    const store = makeStore();

    expect(selectLoafSupported(store.getState())).toBe(true);

    store.dispatch(started);
    store.dispatch(benchmarkRunStarted());
    store.dispatch(benchmarkStepFinished({ ...step, frames: { ...step.frames, loafSupported: false } }));

    expect(selectLoafSupported(store.getState())).toBe(false);
  });

  it('keeps the idle frame rates per run and summarizes the measured ones', () => {
    const store = storeWithWarmupAndMeasuredRun(step, step);

    store.dispatch(benchmarkIdleMeasured({ seconds: 5, mapFps: 60, overlayFps: 60 }));
    store.dispatch(benchmarkIdleMeasured({ seconds: 5, mapFps: 0.4, overlayFps: 0 }));

    expect(selectIdleRuns(store.getState())).toHaveLength(2);
    expect(selectIdleSummary(store.getState())).toEqual({ medianMapFps: 0.4, medianOverlayFps: 0 });

    store.dispatch(started);

    expect(selectIdleRuns(store.getState())).toEqual([]);
    expect(selectIdleSummary(store.getState())).toBeNull();
  });
});
