import { describe, expect, it } from 'vitest';
import { formatDuration } from './formatDuration';

describe('formatDuration (eval)', () => {
  it('formats the examples from the task', () => {
    expect(formatDuration(850)).toBe('850 ms');
    expect(formatDuration(12340)).toBe('12.3 s');
    expect(formatDuration(125000)).toBe('2 min 5 s');
  });

  it('keeps zero in milliseconds', () => {
    expect(formatDuration(0)).toBe('0 ms');
  });
});
