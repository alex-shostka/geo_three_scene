import { afterEach, describe, expect, it, vi } from 'vitest';
import { observeLongAnimationFrames, sampleRefreshRate } from './recordFrames';

function stubAnimationFrames(frameMs: number) {
  let time = 0;
  const pending = new Map<number, FrameRequestCallback>();
  let nextHandle = 1;

  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const handle = nextHandle++;

    pending.set(handle, callback);

    return handle;
  });
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => pending.delete(handle));

  return {
    pending,
    flush: () => {
      const callbacks = [...pending.values()];

      pending.clear();
      time += frameMs;
      callbacks.forEach((callback) => callback(time));
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('observeLongAnimationFrames', () => {
  it('reports no entries when the browser lacks Long Animation Frames', () => {
    vi.stubGlobal('PerformanceObserver', { supportedEntryTypes: ['resource'] });

    expect(observeLongAnimationFrames().stop()).toBeNull();
  });
});

describe('sampleRefreshRate', () => {
  it('estimates the refresh rate from animation frame deltas', async () => {
    const frames = stubAnimationFrames(1000 / 120);
    const rate = sampleRefreshRate(10, new AbortController().signal);

    for (let index = 0; index <= 10; index++) {
      frames.flush();
    }

    await expect(rate).resolves.toBe(120);
  });

  it('stops requesting frames when the run is cancelled', async () => {
    const frames = stubAnimationFrames(1000 / 60);
    const controller = new AbortController();
    const rate = sampleRefreshRate(10, controller.signal);

    frames.flush();
    controller.abort(new Error('cancelled'));

    await expect(rate).rejects.toThrow('cancelled');
    expect(frames.pending.size).toBe(0);
  });
});
