import { estimateRefreshRate, type LongFrame, type RecordedFrame } from './frameTimes';
import type { GpuTimer } from './gpuTimer';

const LONG_ANIMATION_FRAME = 'long-animation-frame';

export interface RenderedFrame extends RecordedFrame {
  cpuMs: number;
  gpuMs: number | null;
}

interface SceneEvent {
  addEventListener: (listener: () => void) => () => void;
}

export interface RenderEvents {
  preUpdate: SceneEvent;
  preRender: SceneEvent;
  postRender: SceneEvent;
}

export interface FrameRecording {
  frames: RenderedFrame[];
  stop: () => void;
  release: () => void;
}

export interface LongFrameObserver {
  stop: () => LongFrame[] | null;
}

export function recordFrames(scene: RenderEvents, gpuTimer: GpuTimer | null = null): FrameRecording {
  const frames: RenderedFrame[] = [];
  const framesById = new Map<number, RenderedFrame>();
  let previousMs: number | null = null;
  let renderStartMs: number | null = null;
  let frameId = 0;
  let recording = true;
  let released = false;

  const applyGpuResults = () => {
    for (const { frameId: id, gpuMs } of gpuTimer?.poll() ?? []) {
      const frame = framesById.get(id);

      if (frame) {
        frame.gpuMs = gpuMs;
      }
    }
  };
  const removePreUpdate = scene.preUpdate.addEventListener(applyGpuResults);
  const removePreRender = scene.preRender.addEventListener(() => {
    frameId += 1;
    renderStartMs = performance.now();
    gpuTimer?.begin(frameId);
  });
  const removePostRender = scene.postRender.addEventListener(() => {
    const nowMs = performance.now();

    gpuTimer?.end();

    if (previousMs !== null && renderStartMs !== null) {
      const frame: RenderedFrame = {
        endMs: nowMs,
        durationMs: nowMs - previousMs,
        cpuMs: nowMs - renderStartMs,
        gpuMs: null,
      };

      frames.push(frame);
      framesById.set(frameId, frame);
    }

    previousMs = nowMs;
    renderStartMs = null;
  });
  const stop = () => {
    if (!recording) {
      return;
    }

    recording = false;
    removePreRender();
    removePostRender();
    gpuTimer?.end();
  };

  return {
    frames,
    stop,
    release: () => {
      if (released) {
        return;
      }

      released = true;
      stop();
      applyGpuResults();
      removePreUpdate();
      gpuTimer?.dispose();
    },
  };
}

function isLongFrame(entry: PerformanceEntry): entry is PerformanceEntry & LongFrame {
  return entry.entryType === LONG_ANIMATION_FRAME && 'scripts' in entry && Array.isArray(entry.scripts);
}

export function observeLongAnimationFrames(): LongFrameObserver {
  if (!PerformanceObserver.supportedEntryTypes.includes(LONG_ANIMATION_FRAME)) {
    return { stop: () => null };
  }

  const entries: LongFrame[] = [];
  let stopped = false;
  const collect = (list: PerformanceEntryList) => {
    for (const entry of list) {
      if (isLongFrame(entry)) {
        entries.push(entry);
      }
    }
  };
  const observer = new PerformanceObserver((list) => collect(list.getEntries()));

  observer.observe({ type: LONG_ANIMATION_FRAME });

  return {
    stop: () => {
      if (!stopped) {
        stopped = true;
        collect(observer.takeRecords());
        observer.disconnect();
      }

      return entries;
    },
  };
}

export function sampleRefreshRate(frameCount: number, signal: AbortSignal): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const deltas: number[] = [];
    let previousTime: number | null = null;
    let handle = 0;
    const onAbort = () => {
      cancelAnimationFrame(handle);
      reject(signal.reason);
    };
    const tick = (time: number) => {
      if (previousTime !== null) {
        deltas.push(time - previousTime);
      }

      previousTime = time;

      if (deltas.length >= frameCount) {
        signal.removeEventListener('abort', onAbort);
        resolve(estimateRefreshRate(deltas));

        return;
      }

      handle = requestAnimationFrame(tick);
    };

    signal.addEventListener('abort', onAbort, { once: true });
    handle = requestAnimationFrame(tick);
  });
}
