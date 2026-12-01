import { quantile } from './quantile';

export interface IdleFrames {
  seconds: number;
  mapFps: number;
  overlayFps: number | null;
}

export interface IdleCounts {
  mapFrames: number;
  overlayFrames: number | null;
  elapsedMs: number;
}

export interface IdleSummary {
  medianMapFps: number;
  medianOverlayFps: number | null;
}

function framesPerSecond(frames: number, elapsedMs: number): number {
  if (elapsedMs <= 0) {
    return 0;
  }

  return Math.round((frames / elapsedMs) * 10_000) / 10;
}

export function toIdleFrames({ mapFrames, overlayFrames, elapsedMs }: IdleCounts): IdleFrames {
  return {
    seconds: Math.round(elapsedMs / 100) / 10,
    mapFps: framesPerSecond(mapFrames, elapsedMs),
    overlayFps: overlayFrames === null ? null : framesPerSecond(overlayFrames, elapsedMs),
  };
}

export function summarizeIdle(idle: IdleFrames[], warmupRuns: number): IdleSummary | null {
  const measured = idle.slice(warmupRuns);
  const overlayFps = measured.flatMap((run) => (run.overlayFps === null ? [] : [run.overlayFps]));

  if (measured.length === 0) {
    return null;
  }

  return {
    medianMapFps: quantile(
      measured.map((run) => run.mapFps),
      0.5,
    ),
    medianOverlayFps: overlayFps.length > 0 ? quantile(overlayFps, 0.5) : null,
  };
}
