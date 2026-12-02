import type { DrawCallCount, RecordedDrawCalls } from './countDrawCalls';
import type { StepFrames } from './frameTimes';
import { quantile } from './quantile';
import { summarizeRunsRender, type RenderSummary, type StepRender } from './renderTimes';
import type { StepTiles, TileLevelCount } from './tileStats';

export interface FrameGeometry {
  map: RecordedDrawCalls;
  overlay: DrawCallCount | null;
}

export interface LoadStepResult {
  step: number;
  label: string;
  height: number;
  loadMs: number;
  afterArrivalMs: number;
  frame: FrameGeometry;
  frames: StepFrames;
  tiles: StepTiles;
  render: StepRender;
}

export interface StepSummary {
  step: number;
  label: string;
  samples: number;
  medianMs: number;
  p25Ms: number;
  p75Ms: number;
  minMs: number;
  maxMs: number;
  medianAfterArrivalMs: number;
  medianTriangles: number;
  medianDrawCalls: number;
  medianLargestCall: number;
  medianTiles: number;
  medianTileTriangles: number;
  medianTileRequests: number;
  medianTileBytes: number;
  medianFrameP50Ms: number;
  medianFrameP95Ms: number;
  medianFps: number;
  levels: TileLevelCount[];
  render: RenderSummary | null;
}

function framesPerSecond(frameMs: number): number {
  return frameMs > 0 ? 1000 / frameMs : 0;
}

export function warmupRunsFor(runCount: number): number {
  return runCount > 1 ? 1 : 0;
}

export function summarizeRuns(runs: LoadStepResult[][], warmupRuns: number): StepSummary[] {
  const measuredRuns = runs.slice(warmupRuns).filter((run) => run.length > 0);

  if (measuredRuns.length === 0) {
    return [];
  }

  const stepCount = Math.max(...measuredRuns.map((run) => run.length));
  const summaries: StepSummary[] = [];

  for (let index = 0; index < stepCount; index++) {
    const steps = measuredRuns.flatMap((run) => run[index] ?? []);
    const [first] = steps;
    const last = steps[steps.length - 1];

    if (!first || !last) {
      continue;
    }

    const times = steps.map((result) => result.loadMs);

    summaries.push({
      step: first.step,
      label: first.label,
      samples: steps.length,
      medianMs: quantile(times, 0.5),
      p25Ms: quantile(times, 0.25),
      p75Ms: quantile(times, 0.75),
      minMs: Math.min(...times),
      maxMs: Math.max(...times),
      medianAfterArrivalMs: quantile(
        steps.map((result) => result.afterArrivalMs),
        0.5,
      ),
      medianTriangles: quantile(
        steps.map((result) => result.frame.map.triangles),
        0.5,
      ),
      medianDrawCalls: quantile(
        steps.map((result) => result.frame.map.drawCalls),
        0.5,
      ),
      medianLargestCall: quantile(
        steps.map((result) => result.frame.map.largestCall),
        0.5,
      ),
      medianTiles: quantile(
        steps.map((result) => result.tiles.count),
        0.5,
      ),
      medianTileTriangles: quantile(
        steps.map((result) => result.tiles.triangles),
        0.5,
      ),
      medianTileRequests: quantile(
        steps.map((result) => result.tiles.requests),
        0.5,
      ),
      medianTileBytes: quantile(
        steps.map((result) => result.tiles.bytes),
        0.5,
      ),
      medianFrameP50Ms: quantile(
        steps.map((result) => result.frames.stats.p50Ms),
        0.5,
      ),
      medianFrameP95Ms: quantile(
        steps.map((result) => result.frames.stats.p95Ms),
        0.5,
      ),
      medianFps: quantile(
        steps.map((result) => framesPerSecond(result.frames.stats.p50Ms)),
        0.5,
      ),
      levels: last.tiles.levels,
      render: summarizeRunsRender(steps.map((result) => result.render)),
    });
  }

  return summaries;
}

export interface RouteSummary {
  samples: number;
  medianMs: number;
  p25Ms: number;
  p75Ms: number;
}

export function summarizeRoute(runs: LoadStepResult[][], warmupRuns: number, stepCount: number): RouteSummary | null {
  const totals = runs
    .slice(warmupRuns)
    .filter((run) => run.length === stepCount)
    .map((run) => run.reduce((total, result) => total + result.loadMs, 0));

  if (totals.length === 0) {
    return null;
  }

  return {
    samples: totals.length,
    medianMs: quantile(totals, 0.5),
    p25Ms: quantile(totals, 0.25),
    p75Ms: quantile(totals, 0.75),
  };
}
