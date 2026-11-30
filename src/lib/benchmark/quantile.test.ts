import { describe, expect, it } from 'vitest';
import { quantile } from './quantile';

describe('quantile', () => {
  it('takes the middle value of an odd set', () => {
    expect(quantile([5, 1, 3], 0.5)).toBe(3);
  });

  it('interpolates between the two middle values of an even set', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
  });
});
