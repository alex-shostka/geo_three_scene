import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GpuResult, GpuTimer } from './gpuTimer';
import { observeLongAnimationFrames, recordFrames, sampleRefreshRate, type RenderEvents } from './recordFrames';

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

function fakeEvent() {
  const listeners = new Set<() => void>();

  return {
    addEventListener: (listener: () => void) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    raise: () => listeners.forEach((listener) => listener()),
    size: () => listeners.size,
  };
}

function fakeScene() {
  const preUpdate = fakeEvent();
  const preRender = fakeEvent();
  const postRender = fakeEvent();
  const scene: RenderEvents = { preUpdate, preRender, postRender };

  return { scene, preUpdate, preRender, postRender };
}

function fakeTimer() {
  const ready: GpuResult[] = [];
  const begun: number[] = [];
  const timer: GpuTimer = {
    begin: (frameId) => begun.push(frameId),
    end: () => undefined,
    poll: () => ready.splice(0),
    dispose: vi.fn(),
  };

  return { timer, ready, begun };
}

describe('recordFrames', () => {
  function drawFrame(fake: ReturnType<typeof fakeScene>, startMs: number, renderMs: number) {
    vi.spyOn(performance, 'now')
      .mockReturnValueOnce(startMs)
      .mockReturnValueOnce(startMs + renderMs);
    fake.preUpdate.raise();
    fake.preRender.raise();
    fake.postRender.raise();
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('records frame time between postRender events and render CPU time inside each frame', () => {
    const fake = fakeScene();
    const recording = recordFrames(fake.scene);

    drawFrame(fake, 0, 5);
    drawFrame(fake, 20, 7);
    drawFrame(fake, 50, 4);

    expect(recording.frames).toEqual([
      { endMs: 27, durationMs: 22, cpuMs: 7, gpuMs: null },
      { endMs: 54, durationMs: 27, cpuMs: 4, gpuMs: null },
    ]);
  });

  it('fills in GPU time that arrives a few frames later, also after the flight stopped', () => {
    const fake = fakeScene();
    const gpu = fakeTimer();
    const recording = recordFrames(fake.scene, gpu.timer);

    drawFrame(fake, 0, 5);
    drawFrame(fake, 20, 5);
    recording.stop();
    gpu.ready.push({ frameId: 2, gpuMs: 3.5 });
    fake.preUpdate.raise();

    expect(gpu.begun).toEqual([1, 2]);
    expect(recording.frames[0]?.gpuMs).toBe(3.5);
  });

  it('stops listening and disposes the timer on release', () => {
    const fake = fakeScene();
    const gpu = fakeTimer();
    const recording = recordFrames(fake.scene, gpu.timer);

    recording.release();
    recording.release();

    expect([fake.preUpdate.size(), fake.preRender.size(), fake.postRender.size()]).toEqual([0, 0, 0]);
    expect(gpu.timer.dispose).toHaveBeenCalledTimes(1);
  });
});
