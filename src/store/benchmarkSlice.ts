import { createAsyncThunk, createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { getViewer } from '../cesium/viewerStore';
import { BENCHMARK_STATUS } from '../constants';
import { WORST_FRAMES_SHOWN } from '../lib/benchmark/benchmarkConfig';
import type { WorstFrame } from '../lib/benchmark/frameTimes';
import { summarizeRoute, summarizeRuns, warmupRunsFor, type LoadStepResult } from '../lib/benchmark/summarizeRuns';

export interface RunConditions {
  width: number;
  height: number;
  devicePixelRatio: number;
  flightSeconds: number;
  maximumScreenSpaceError: number;
  overlay: boolean;
  glbTiles: boolean;
  runs: number;
}

export interface RunWorstFrame extends WorstFrame {
  run: number;
  step: number;
  label: string;
}

export interface InitialLoad {
  ms: number;
  tabWasHidden: boolean;
}

type BenchmarkStatus = (typeof BENCHMARK_STATUS)[keyof typeof BENCHMARK_STATUS];

interface BenchmarkState {
  status: BenchmarkStatus;
  initialLoad: InitialLoad | null;
  conditions: RunConditions | null;
  refreshRateHz: number | null;
  runs: LoadStepResult[][];
  error: string | null;
}

const initialState: BenchmarkState = {
  status: BENCHMARK_STATUS.IDLE,
  initialLoad: null,
  conditions: null,
  refreshRateHz: null,
  runs: [],
  error: null,
};

const selectRuns = (state: BenchmarkState) => state.runs;
const selectWarmupRuns = (state: BenchmarkState) => (state.conditions ? warmupRunsFor(state.conditions.runs) : 0);

const computeStepSummaries = createSelector([selectRuns, selectWarmupRuns], (runs, warmupRuns) =>
  summarizeRuns(runs, warmupRuns),
);

const computeRouteSummary = createSelector(
  [selectRuns, selectWarmupRuns, computeStepSummaries],
  (runs, warmupRuns, summaries) => summarizeRoute(runs, warmupRuns, summaries.length),
);
const computeWorstFrames = createSelector([selectRuns, selectWarmupRuns], (runs, warmupRuns) =>
  runs
    .flatMap((steps, index) =>
      index < warmupRuns
        ? []
        : steps.flatMap(({ step, label, frames }) =>
            frames.worst.map((frame): RunWorstFrame => ({ ...frame, run: index + 1, step, label })),
          ),
    )
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, WORST_FRAMES_SHOWN),
);
const countFinishedSteps = createSelector([selectRuns], (runs) => runs.reduce((total, run) => total + run.length, 0));

export const runBenchmark = createAsyncThunk<void, RunConditions>(
  'benchmark/run',
  async (conditions, { dispatch, signal }) => {
    const { runLoadBenchmark } = await import('../lib/benchmark/runLoadBenchmark');
    const viewer = getViewer();

    if (!viewer) {
      throw new Error('Viewer is not ready');
    }

    await runLoadBenchmark(viewer, {
      runs: conditions.runs,
      flightSeconds: conditions.flightSeconds,
      signal,
      onRefreshRate: (hz) => dispatch(refreshRateMeasured(hz)),
      onRunStart: () => dispatch(benchmarkRunStarted()),
      onStep: (result) => dispatch(benchmarkStepFinished(result)),
    });
  },
);

export const benchmarkSlice = createSlice({
  name: 'benchmark',
  initialState,
  reducers: {
    initialLoadMeasured(state, action: PayloadAction<InitialLoad>) {
      state.initialLoad = action.payload;
    },
    refreshRateMeasured(state, action: PayloadAction<number | null>) {
      state.refreshRateHz = action.payload;
    },
    benchmarkRunStarted(state) {
      state.runs.push([]);
    },
    benchmarkStepFinished(state, action: PayloadAction<LoadStepResult>) {
      state.runs[state.runs.length - 1]?.push(action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(runBenchmark.pending, (state, action) => {
        state.status = BENCHMARK_STATUS.RUNNING;
        state.conditions = action.meta.arg;
        state.refreshRateHz = null;
        state.runs = [];
        state.error = null;
      })
      .addCase(runBenchmark.fulfilled, (state) => {
        state.status = BENCHMARK_STATUS.DONE;
      })
      .addCase(runBenchmark.rejected, (state, action) => {
        if (action.meta.aborted) {
          state.status = BENCHMARK_STATUS.CANCELLED;

          return;
        }

        state.status = BENCHMARK_STATUS.ERROR;
        state.error = action.error.message ?? 'Benchmark failed';
      });
  },
  selectors: {
    selectBenchmarkStatus: (state) => state.status,
    selectInitialLoad: (state) => state.initialLoad,
    selectBenchmarkConditions: (state) => state.conditions,
    selectBenchmarkRuns: (state) => state.runs,
    selectRefreshRate: (state) => state.refreshRateHz,
    selectWorstFrames: computeWorstFrames,
    selectLoafSupported: (state) => state.runs.flat()[0]?.frames.loafSupported ?? true,
    selectBenchmarkError: (state) => state.error,
    selectStepSummaries: computeStepSummaries,
    selectRouteSummary: computeRouteSummary,
    selectFinishedStepsCount: countFinishedSteps,
    selectLastOverlay: (state) => {
      const lastRun = state.runs[state.runs.length - 1];

      return lastRun?.[lastRun.length - 1]?.frame.overlay ?? null;
    },
  },
});

export const { initialLoadMeasured, refreshRateMeasured, benchmarkRunStarted, benchmarkStepFinished } =
  benchmarkSlice.actions;
export const {
  selectBenchmarkStatus,
  selectInitialLoad,
  selectBenchmarkConditions,
  selectBenchmarkRuns,
  selectRefreshRate,
  selectWorstFrames,
  selectLoafSupported,
  selectBenchmarkError,
  selectStepSummaries,
  selectRouteSummary,
  selectFinishedStepsCount,
  selectLastOverlay,
} = benchmarkSlice.selectors;
