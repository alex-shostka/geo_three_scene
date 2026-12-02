import { setOverlayFrameRecorder } from '../../three/overlayFrameRecorderStore';
import type { GpuTimer } from './gpuTimer';
import type { RenderFrame } from './renderTimes';

export interface OverlayRecording {
  frames: RenderFrame[];
  poll: () => void;
  stop: () => void;
  release: () => void;
}

export function recordOverlayFrames(gpuTimer: GpuTimer | null): OverlayRecording {
  const frames: RenderFrame[] = [];
  const framesById = new Map<number, RenderFrame>();
  let frameId = 0;
  let released = false;

  const poll = () => {
    for (const { frameId: id, gpuMs } of gpuTimer?.poll() ?? []) {
      const frame = framesById.get(id);

      if (frame) {
        frame.gpu = gpuMs;
      }
    }
  };
  const stop = () => setOverlayFrameRecorder(null);

  setOverlayFrameRecorder({
    begin: () => {
      frameId += 1;
      gpuTimer?.begin(frameId);
    },
    end: (cpuMs) => {
      const frame: RenderFrame = { cpu: cpuMs, gpu: null };

      gpuTimer?.end();
      frames.push(frame);
      framesById.set(frameId, frame);
    },
  });

  return {
    frames,
    poll,
    stop,
    release: () => {
      if (released) {
        return;
      }

      released = true;
      stop();
      poll();
      gpuTimer?.dispose();
    },
  };
}
