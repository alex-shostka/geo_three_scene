import { afterEach, describe, expect, it, vi } from 'vitest';
import { getOverlayFrameRecorder, setOverlayFrameRecorder } from '../../three/overlayFrameRecorderStore';
import type { GpuResult, GpuTimer } from './gpuTimer';
import { recordOverlayFrames } from './overlayFrames';

function fakeTimer() {
  const ready: GpuResult[] = [];
  const timer: GpuTimer = {
    begin: () => undefined,
    end: () => undefined,
    poll: () => ready.splice(0),
    dispose: vi.fn(),
  };

  return { timer, ready };
}

function drawOverlayFrame(cpuMs: number) {
  const recorder = getOverlayFrameRecorder();

  recorder?.begin();
  recorder?.end(cpuMs);
}

afterEach(() => {
  setOverlayFrameRecorder(null);
});

describe('recordOverlayFrames', () => {
  it('collects the CPU time of every overlay frame while recording', () => {
    const recording = recordOverlayFrames(null);

    drawOverlayFrame(1.5);
    drawOverlayFrame(2);
    recording.stop();
    drawOverlayFrame(9);

    expect(recording.frames).toEqual([
      { cpu: 1.5, gpu: null },
      { cpu: 2, gpu: null },
    ]);
  });

  it('fills in late GPU results by frame and disposes the timer once on release', () => {
    const gpu = fakeTimer();
    const recording = recordOverlayFrames(gpu.timer);

    drawOverlayFrame(1);
    drawOverlayFrame(1);
    recording.stop();
    gpu.ready.push({ frameId: 2, gpuMs: 0.8 });
    recording.release();
    recording.release();

    expect(recording.frames.map((frame) => frame.gpu)).toEqual([null, 0.8]);
    expect(gpu.timer.dispose).toHaveBeenCalledTimes(1);
    expect(getOverlayFrameRecorder()).toBeNull();
  });
});
