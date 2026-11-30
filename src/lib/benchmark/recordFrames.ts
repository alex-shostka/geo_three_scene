import type { Scene } from 'cesium';
import { estimateRefreshRate, type LongFrame, type RecordedFrame } from './frameTimes';

const LONG_ANIMATION_FRAME = 'long-animation-frame';

export interface FrameRecording {
  frames: RecordedFrame[];
  stop: () => void;
}

export interface LongFrameObserver {
  stop: () => LongFrame[] | null;
}

export function recordFrames(scene: Scene): FrameRecording {
  const frames: RecordedFrame[] = [];
  let previousMs: number | null = null;
  const removeListener = scene.postRender.addEventListener(() => {
    const nowMs = performance.now();

    if (previousMs !== null) {
      frames.push({ endMs: nowMs, durationMs: nowMs - previousMs });
    }

    previousMs = nowMs;
  });

  return { frames, stop: removeListener };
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
