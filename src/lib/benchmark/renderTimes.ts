import { P50_MIN_FRAMES, P95_MIN_FRAMES } from './benchmarkConfig';
import { quantile } from './quantile';

export type GpuTimerState = 'reliable' | 'unreliable' | 'unavailable';

export type MissingReason = 'overlay-off' | 'no-frames' | 'gpu-unavailable' | 'gpu-unreliable' | 'too-few-frames';

export type OutsideBasis = 'gpu' | 'cpu-only';

export interface RenderFrame {
  cpu: number;
  gpu: number | null;
}

export interface GlobeRenderFrame extends RenderFrame {
  durationMs: number;
}

export interface MeasuredValue {
  ms: number | null;
  reason: MissingReason | null;
  samples: number;
}

export interface Percentiles {
  p50: MeasuredValue;
  p95: MeasuredValue;
}

export interface CanvasRenderStats {
  frames: number;
  cpu: Percentiles;
  gpu: Percentiles;
}

export interface OutsideRender extends Percentiles {
  basis: OutsideBasis;
}

export interface GlobeRenderStats extends CanvasRenderStats {
  outside: OutsideRender;
}

export interface StepRender {
  gpuTimer: GpuTimerState;
  globe: GlobeRenderStats;
  overlay: CanvasRenderStats;
  overlayFrames: RenderFrame[] | null;
}

export interface RenderSummary {
  globe: GlobeRenderStats;
  overlay: CanvasRenderStats;
}

function measure(values: number[], q: number, minSamples: number, reason: MissingReason | null): MeasuredValue {
  if (reason) {
    return { ms: null, reason, samples: values.length };
  }

  if (values.length < minSamples) {
    return { ms: null, reason: 'too-few-frames', samples: values.length };
  }

  return { ms: quantile(values, q), reason: null, samples: values.length };
}

function percentiles(values: number[], reason: MissingReason | null): Percentiles {
  return {
    p50: measure(values, 0.5, P50_MIN_FRAMES, reason),
    p95: measure(values, 0.95, P95_MIN_FRAMES, reason),
  };
}

function gpuReason(gpuState: GpuTimerState): MissingReason | null {
  if (gpuState === 'unavailable') {
    return 'gpu-unavailable';
  }

  if (gpuState === 'unreliable') {
    return 'gpu-unreliable';
  }

  return null;
}

function gpuValues(frames: RenderFrame[]): number[] {
  return frames.flatMap((frame) => (frame.gpu === null ? [] : [frame.gpu]));
}

export function summarizeCanvas(frames: RenderFrame[] | null, gpuState: GpuTimerState): CanvasRenderStats {
  if (frames === null) {
    return { frames: 0, cpu: percentiles([], 'overlay-off'), gpu: percentiles([], 'overlay-off') };
  }

  const noFrames = frames.length === 0 ? 'no-frames' : null;

  return {
    frames: frames.length,
    cpu: percentiles(
      frames.map((frame) => frame.cpu),
      noFrames,
    ),
    gpu: percentiles(gpuValues(frames), noFrames ?? gpuReason(gpuState)),
  };
}

export function summarizeOutside(frames: GlobeRenderFrame[], gpuState: GpuTimerState): OutsideRender {
  const basis: OutsideBasis =
    gpuState === 'reliable' && frames.length > 0 && frames.every((frame) => frame.gpu !== null) ? 'gpu' : 'cpu-only';
  const outside = frames.map((frame) =>
    Math.max(0, frame.durationMs - (basis === 'gpu' ? Math.max(frame.cpu, frame.gpu ?? 0) : frame.cpu)),
  );

  return { ...percentiles(outside, frames.length === 0 ? 'no-frames' : null), basis };
}

export function summarizeGlobe(frames: GlobeRenderFrame[], gpuState: GpuTimerState): GlobeRenderStats {
  return { ...summarizeCanvas(frames, gpuState), outside: summarizeOutside(frames, gpuState) };
}

function medianValue(values: MeasuredValue[]): MeasuredValue {
  const present = values.flatMap((value) => (value.ms === null ? [] : [value.ms]));
  const samples = quantile(
    values.map((value) => value.samples),
    0.5,
  );

  if (present.length === 0) {
    return { ms: null, reason: values[0]?.reason ?? 'no-frames', samples };
  }

  return { ms: quantile(present, 0.5), reason: null, samples };
}

function medianPercentiles(values: Percentiles[]): Percentiles {
  return {
    p50: medianValue(values.map((value) => value.p50)),
    p95: medianValue(values.map((value) => value.p95)),
  };
}

export function summarizeRunsRender(steps: StepRender[]): RenderSummary | null {
  const [first] = steps;

  if (!first) {
    return null;
  }

  const globes = steps.map((step) => step.globe);
  const overlayMounted = steps.some((step) => step.overlayFrames !== null);
  const pooledOverlay = overlayMounted ? steps.flatMap((step) => step.overlayFrames ?? []) : null;

  return {
    globe: {
      frames: quantile(
        globes.map((globe) => globe.frames),
        0.5,
      ),
      cpu: medianPercentiles(globes.map((globe) => globe.cpu)),
      gpu: medianPercentiles(globes.map((globe) => globe.gpu)),
      outside: {
        ...medianPercentiles(globes.map((globe) => globe.outside)),
        basis: globes.every((globe) => globe.outside.basis === 'gpu') ? 'gpu' : 'cpu-only',
      },
    },
    overlay: {
      ...summarizeCanvas(pooledOverlay, first.gpuTimer),
      frames: quantile(
        steps.map((step) => step.overlay.frames),
        0.5,
      ),
    },
  };
}
