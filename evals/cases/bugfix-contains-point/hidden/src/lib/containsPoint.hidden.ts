import { describe, expect, it } from 'vitest';
import { containsPoint } from './containsPoint';

const bounds = { west: 10, east: 20, south: -5, north: 5 };

describe('containsPoint (eval)', () => {
  it('includes every edge', () => {
    expect(containsPoint(bounds, 10, 0)).toBe(true);
    expect(containsPoint(bounds, 20, 0)).toBe(true);
    expect(containsPoint(bounds, 15, -5)).toBe(true);
    expect(containsPoint(bounds, 15, 5)).toBe(true);
  });

  it('still excludes points outside', () => {
    expect(containsPoint(bounds, 20.01, 0)).toBe(false);
    expect(containsPoint(bounds, 9.99, 0)).toBe(false);
  });
});
