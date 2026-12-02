import { describe, expect, it } from 'vitest';
import {
  summarizeCanvas,
  summarizeGlobe,
  summarizeOutside,
  summarizeRunsRender,
  type GlobeRenderFrame,
  type GpuTimerState,
  type MissingReason,
  type RenderFrame,
  type StepRender,
} from './renderTimes';

function overlayFrames(count: number, gpu: number | null = 1): RenderFrame[] {
  return Array.from({ length: count }, (_, index) => ({ cpu: index + 1, gpu }));
}

function globeFrames(count: number, frame: GlobeRenderFrame): GlobeRenderFrame[] {
  return Array.from({ length: count }, () => ({ ...frame }));
}

describe('summarizeCanvas', () => {
  it.each([
    [0, 'no-frames', 'no-frames'],
    [4, 'too-few-frames', 'too-few-frames'],
    [5, null, 'too-few-frames'],
    [19, null, 'too-few-frames'],
    [20, null, null],
  ])('with %d frames gives p50 reason %s and p95 reason %s', (count, p50Reason, p95Reason) => {
    const stats = summarizeCanvas(overlayFrames(count), 'reliable');

    expect(stats.frames).toBe(count);
    expect(stats.cpu.p50.reason).toBe(p50Reason);
    expect(stats.cpu.p95.reason).toBe(p95Reason);
    expect(stats.cpu.p50.ms === null).toBe(p50Reason !== null);
    expect(stats.cpu.p95.ms === null).toBe(p95Reason !== null);
  });

  it('marks every value of an unmounted overlay as overlay off', () => {
    const stats = summarizeCanvas(null, 'reliable');

    expect(stats.frames).toBe(0);
    expect([stats.cpu.p50.reason, stats.cpu.p95.reason, stats.gpu.p50.reason, stats.gpu.p95.reason]).toEqual([
      'overlay-off',
      'overlay-off',
      'overlay-off',
      'overlay-off',
    ]);
  });

  it('puts no frames before an unreliable GPU timer', () => {
    expect(summarizeCanvas([], 'unreliable').gpu.p50.reason).toBe('no-frames');
  });

  const missingTimers: [GpuTimerState, MissingReason][] = [
    ['unreliable', 'gpu-unreliable'],
    ['unavailable', 'gpu-unavailable'],
  ];

  it.each(missingTimers)('keeps CPU values and dashes GPU when the timer is %s', (state, reason) => {
    const stats = summarizeCanvas(overlayFrames(30, null), state);

    expect(stats.cpu.p50.ms).toBe(15.5);
    expect(stats.gpu.p50).toEqual({ ms: null, reason, samples: 0 });
  });

  it('counts only frames with a GPU result for the GPU thresholds', () => {
    const frames = [...overlayFrames(3, 2), ...overlayFrames(10, null)];
    const stats = summarizeCanvas(frames, 'reliable');

    expect(stats.cpu.p50.reason).toBeNull();
    expect(stats.gpu.p50).toEqual({ ms: null, reason: 'too-few-frames', samples: 3 });
  });
});

describe('summarizeOutside', () => {
  it('subtracts the larger of CPU and GPU from the frame time when GPU is reliable', () => {
    const outside = summarizeOutside(globeFrames(20, { durationMs: 30, cpu: 8, gpu: 12 }), 'reliable');

    expect(outside.basis).toBe('gpu');
    expect(outside.p50.ms).toBe(18);
  });

  it('falls back to frame time minus CPU as an upper bound without GPU time', () => {
    const outside = summarizeOutside(globeFrames(20, { durationMs: 30, cpu: 8, gpu: null }), 'unreliable');

    expect(outside.basis).toBe('cpu-only');
    expect(outside.p50.ms).toBe(22);
  });

  it('never goes below zero', () => {
    expect(summarizeOutside(globeFrames(5, { durationMs: 10, cpu: 4, gpu: 16 }), 'reliable').p50.ms).toBe(0);
  });

  it('uses the CPU basis when a single frame lost its GPU result', () => {
    const frames = [...globeFrames(10, { durationMs: 30, cpu: 8, gpu: 12 }), { durationMs: 30, cpu: 8, gpu: null }];

    expect(summarizeOutside(frames, 'reliable').basis).toBe('cpu-only');
  });
});

describe('summarizeRunsRender', () => {
  function step(globeCpu: number, overlay: RenderFrame[] | null): StepRender {
    return {
      gpuTimer: 'unreliable',
      globe: summarizeGlobe(globeFrames(30, { durationMs: 40, cpu: globeCpu, gpu: null }), 'unreliable'),
      overlay: summarizeCanvas(overlay, 'unreliable'),
      overlayFrames: overlay,
    };
  }

  it('returns null without steps', () => {
    expect(summarizeRunsRender([])).toBeNull();
  });

  it('takes the median of per-run globe values', () => {
    const summary = summarizeRunsRender([step(10, []), step(20, []), step(30, [])]);

    expect(summary?.globe.cpu.p50.ms).toBe(20);
    expect(summary?.globe.gpu.p50.reason).toBe('gpu-unreliable');
  });

  it('pools overlay frames of all runs, so runs below the threshold still add up', () => {
    const summary = summarizeRunsRender([
      step(10, overlayFrames(2)),
      step(10, overlayFrames(3)),
      step(10, overlayFrames(4)),
    ]);

    expect(summary?.overlay.frames).toBe(3);
    expect(summary?.overlay.cpu.p50.reason).toBeNull();
    expect(summary?.overlay.cpu.p50.samples).toBe(9);
  });

  it('reports the per-run sample count for a globe value that is missing in every run', () => {
    const run: StepRender = {
      gpuTimer: 'reliable',
      globe: summarizeGlobe(
        [
          ...globeFrames(10, { durationMs: 30, cpu: 8, gpu: 12 }),
          ...globeFrames(20, { durationMs: 30, cpu: 8, gpu: null }),
        ],
        'reliable',
      ),
      overlay: summarizeCanvas([], 'reliable'),
      overlayFrames: [],
    };

    expect(summarizeRunsRender([run, run, run])?.globe.gpu.p95).toEqual({
      ms: null,
      reason: 'too-few-frames',
      samples: 10,
    });
  });

  it('keeps overlay off when the overlay was never mounted', () => {
    expect(summarizeRunsRender([step(10, null)])?.overlay.cpu.p50.reason).toBe('overlay-off');
  });
});
