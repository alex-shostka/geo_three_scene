import { describe, expect, it } from 'vitest';
import {
  attributeFrame,
  buildStepFrames,
  estimateRefreshRate,
  pickWorstFrames,
  summarizeFrameTimes,
  type LongFrame,
  type RecordedFrame,
} from './frameTimes';

function framesOf(...durations: number[]): RecordedFrame[] {
  let endMs = 0;

  return durations.map((durationMs) => {
    endMs += durationMs;

    return { endMs, durationMs };
  });
}

function longFrame(startTime: number, duration: number, ...scriptDurations: number[]): LongFrame {
  return {
    startTime,
    duration,
    scripts: scriptDurations.map((scriptDuration, index) => ({
      sourceURL: `https://example.test/assets/chunk-${index}.js?v=1`,
      sourceFunctionName: `work${index}`,
      invoker: 'FrameRequestCallback',
      duration: scriptDuration,
    })),
  };
}

describe('summarizeFrameTimes', () => {
  it('keeps the median low when one frame out of 60 stutters', () => {
    const stats = summarizeFrameTimes(framesOf(...Array<number>(59).fill(10), 300));

    expect(stats.count).toBe(60);
    expect(stats.p50Ms).toBe(10);
    expect(stats.maxMs).toBe(300);
    expect(stats.slowShare).toBeCloseTo(1 / 60);
  });

  it('shows stutter in p95 once more than 5% of frames are slow', () => {
    const stats = summarizeFrameTimes(framesOf(...Array<number>(90).fill(16), ...Array<number>(10).fill(120)));

    expect(stats.p50Ms).toBe(16);
    expect(stats.p95Ms).toBe(120);
  });

  it('is all zeros without frames', () => {
    expect(summarizeFrameTimes([])).toEqual({ count: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, maxMs: 0, slowShare: 0 });
  });
});

describe('pickWorstFrames', () => {
  it('returns the slowest frames first', () => {
    const worst = pickWorstFrames(framesOf(10, 80, 20, 200, 30), 2);

    expect(worst.map((frame) => frame.durationMs)).toEqual([200, 80]);
  });
});

describe('attributeFrame', () => {
  const frame: RecordedFrame = { endMs: 1300, durationMs: 300 };

  it('takes the longest scripts of the long animation frame that overlaps the frame', () => {
    const scripts = attributeFrame(frame, [longFrame(0, 60, 40), longFrame(1010, 280, 20, 150, 90, 5)]);

    expect(scripts).toEqual([
      { source: 'chunk-1.js', functionName: 'work1', invoker: 'FrameRequestCallback', durationMs: 150 },
      { source: 'chunk-2.js', functionName: 'work2', invoker: 'FrameRequestCallback', durationMs: 90 },
      { source: 'chunk-0.js', functionName: 'work0', invoker: 'FrameRequestCallback', durationMs: 20 },
    ]);
  });

  it('does not credit a long animation frame to the next frame it only grazes', () => {
    const next: RecordedFrame = { endMs: 1525.6, durationMs: 411.6 };

    expect(attributeFrame(next, [longFrame(20, 1098, 1098)])).toEqual([]);
  });

  it('is empty when no long animation frame overlaps the frame', () => {
    expect(attributeFrame(frame, [longFrame(0, 60, 40), longFrame(1400, 80, 50)])).toEqual([]);
  });
});

describe('buildStepFrames', () => {
  it('has no attribution when the browser lacks Long Animation Frames', () => {
    const stepFrames = buildStepFrames(framesOf(10, 300), null);

    expect(stepFrames.loafSupported).toBe(false);
    expect(stepFrames.worst[0]).toEqual({ endMs: 310, durationMs: 300, scripts: null });
  });

  it('attributes the worst frames when the browser reports them', () => {
    const stepFrames = buildStepFrames(framesOf(10, 300), [longFrame(20, 280, 250)]);

    expect(stepFrames.loafSupported).toBe(true);
    expect(stepFrames.worst[0]?.scripts?.[0]).toMatchObject({ functionName: 'work0', durationMs: 250 });
    expect(stepFrames.worst[1]?.scripts).toEqual([]);
  });
});

describe('estimateRefreshRate', () => {
  it.each([
    [[16.7, 16.6, 16.7, 33.4, 16.6], 60],
    [[8.3, 8.4, 8.3, 8.3, 16.7], 120],
  ])('reads %j as %d Hz', (deltas, hz) => {
    expect(estimateRefreshRate(deltas)).toBe(hz);
  });

  it('is unknown without frames', () => {
    expect(estimateRefreshRate([])).toBeNull();
  });
});
