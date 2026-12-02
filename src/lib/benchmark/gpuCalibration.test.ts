import { describe, expect, it } from 'vitest';
import { decideCalibration } from './gpuCalibration';

describe('decideCalibration', () => {
  it('rejects the flat times measured on the author laptop', () => {
    expect(decideCalibration([0.003, 0.004, 0.003], [0.003, 0.003, 0.004])).toBe('unreliable');
  });

  it('accepts a slow but honest timer', () => {
    expect(decideCalibration([0.6, 0.5, 0.7], [4, 4.2, 3.9])).toBe('reliable');
  });

  it('rejects a heavy draw below the minimum time even when it grows', () => {
    expect(decideCalibration([0.01, 0.01, 0.01], [0.3, 0.3, 0.3])).toBe('unreliable');
  });

  it('rejects a heavy draw that is not clearly heavier than the light one', () => {
    expect(decideCalibration([1, 1, 1], [3, 3, 3])).toBe('unreliable');
  });

  it('rejects a calibration that got no results', () => {
    expect(decideCalibration([], [])).toBe('unreliable');
  });
});
