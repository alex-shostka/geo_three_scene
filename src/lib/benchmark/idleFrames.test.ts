import { describe, expect, it } from 'vitest';
import { summarizeIdle, toIdleFrames, type IdleFrames } from './idleFrames';

function idle(mapFps: number, overlayFps: number | null): IdleFrames {
  return { seconds: 5, mapFps, overlayFps };
}

describe('toIdleFrames', () => {
  it('is zero when nothing was drawn', () => {
    expect(toIdleFrames({ mapFrames: 0, overlayFrames: 0, elapsedMs: 5000 })).toEqual(idle(0, 0));
  });

  it('reads a frame on every refresh as the refresh rate', () => {
    expect(toIdleFrames({ mapFrames: 300, overlayFrames: 299, elapsedMs: 5000 })).toEqual(idle(60, 59.8));
  });

  it('has no overlay rate without the overlay', () => {
    expect(toIdleFrames({ mapFrames: 2, overlayFrames: null, elapsedMs: 5000 })).toEqual(idle(0.4, null));
  });

  it('is zero for an empty window', () => {
    expect(toIdleFrames({ mapFrames: 3, overlayFrames: 3, elapsedMs: 0 }).mapFps).toBe(0);
  });
});

describe('summarizeIdle', () => {
  it('skips the warm-up run in the medians', () => {
    expect(summarizeIdle([idle(60, 60), idle(0.2, 0), idle(0.4, 0), idle(0, 0)], 1)).toEqual({
      medianMapFps: 0.2,
      medianOverlayFps: 0,
    });
  });

  it('has no overlay median without the overlay', () => {
    expect(summarizeIdle([idle(0, null), idle(0, null)], 1)?.medianOverlayFps).toBeNull();
  });

  it('is empty before a measured run', () => {
    expect(summarizeIdle([idle(60, 60)], 1)).toBeNull();
  });
});
