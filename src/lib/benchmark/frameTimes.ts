import { SCRIPTS_PER_FRAME, SLOW_FRAME_MS, WORST_FRAMES_PER_STEP } from './benchmarkConfig';
import { quantile } from './quantile';

export interface RecordedFrame {
  endMs: number;
  durationMs: number;
}

export interface LongFrameScript {
  sourceURL: string;
  sourceFunctionName: string;
  invoker: string;
  duration: number;
}

export interface LongFrame {
  startTime: number;
  duration: number;
  scripts: LongFrameScript[];
}

export interface ScriptAttribution {
  source: string;
  functionName: string;
  invoker: string;
  durationMs: number;
}

export interface WorstFrame {
  endMs: number;
  durationMs: number;
  scripts: ScriptAttribution[] | null;
}

export interface FrameStats {
  count: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  slowShare: number;
}

export interface StepFrames {
  stats: FrameStats;
  worst: WorstFrame[];
  loafSupported: boolean;
}

export function summarizeFrameTimes(frames: RecordedFrame[]): FrameStats {
  const durations = frames.map((frame) => frame.durationMs);

  if (durations.length === 0) {
    return { count: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0, slowShare: 0 };
  }

  return {
    count: durations.length,
    p50Ms: quantile(durations, 0.5),
    p95Ms: quantile(durations, 0.95),
    p99Ms: quantile(durations, 0.99),
    maxMs: Math.max(...durations),
    slowShare: durations.filter((duration) => duration > SLOW_FRAME_MS).length / durations.length,
  };
}

export function pickWorstFrames(frames: RecordedFrame[], count: number): RecordedFrame[] {
  return [...frames].sort((a, b) => b.durationMs - a.durationMs).slice(0, count);
}

function scriptSource(url: string): string {
  const path = url.split(/[?#]/)[0] ?? '';
  const fileName = path.slice(path.lastIndexOf('/') + 1);

  return fileName || 'unknown source';
}

export function attributeFrame(frame: RecordedFrame, longFrames: LongFrame[]): ScriptAttribution[] {
  const frameStart = frame.endMs - frame.durationMs;
  const overlapMs = (longFrame: LongFrame) =>
    Math.min(frame.endMs, longFrame.startTime + longFrame.duration) - Math.max(frameStart, longFrame.startTime);
  const [mostOverlapping] = longFrames
    .filter((longFrame) => overlapMs(longFrame) > frame.durationMs / 2)
    .sort((a, b) => overlapMs(b) - overlapMs(a));

  if (!mostOverlapping) {
    return [];
  }

  return [...mostOverlapping.scripts]
    .sort((a, b) => b.duration - a.duration)
    .slice(0, SCRIPTS_PER_FRAME)
    .map((script) => ({
      source: scriptSource(script.sourceURL),
      functionName: script.sourceFunctionName,
      invoker: script.invoker,
      durationMs: script.duration,
    }));
}

export function buildStepFrames(frames: RecordedFrame[], longFrames: LongFrame[] | null): StepFrames {
  return {
    stats: summarizeFrameTimes(frames),
    worst: pickWorstFrames(frames, WORST_FRAMES_PER_STEP).map((frame) => ({
      endMs: frame.endMs,
      durationMs: frame.durationMs,
      scripts: longFrames ? attributeFrame(frame, longFrames) : null,
    })),
    loafSupported: longFrames !== null,
  };
}

export function estimateRefreshRate(deltas: number[]): number | null {
  const median = quantile(deltas, 0.5);

  if (median <= 0) {
    return null;
  }

  return Math.round(1000 / median);
}
