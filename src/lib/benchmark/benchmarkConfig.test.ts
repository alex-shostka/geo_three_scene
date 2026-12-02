import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FLIGHT_SECONDS,
  DEFAULT_MAXIMUM_SCREEN_SPACE_ERROR,
  DEFAULT_RENDER_SCALE,
  readFlightSeconds,
  readGlbTiles,
  readGpuTimerEnabled,
  readMaximumScreenSpaceError,
  readOverlayEnabled,
  readRenderMode,
  readRenderScale,
} from './benchmarkConfig';

describe('readFlightSeconds', () => {
  it.each([
    ['?bench', DEFAULT_FLIGHT_SECONDS],
    ['?bench&flight=0.5', 0.5],
    ['?bench&flight=0', DEFAULT_FLIGHT_SECONDS],
    ['?bench&flight=fast', DEFAULT_FLIGHT_SECONDS],
  ])('reads %s as %d s', (search, seconds) => {
    expect(readFlightSeconds(search)).toBe(seconds);
  });
});

describe('readMaximumScreenSpaceError', () => {
  it.each([
    ['?bench', DEFAULT_MAXIMUM_SCREEN_SPACE_ERROR],
    ['?bench&msse=8', 8],
    ['?bench&msse=0', DEFAULT_MAXIMUM_SCREEN_SPACE_ERROR],
    ['?bench&msse=sharp', DEFAULT_MAXIMUM_SCREEN_SPACE_ERROR],
  ])('reads %s as %d', (search, value) => {
    expect(readMaximumScreenSpaceError(search)).toBe(value);
  });
});

describe('readOverlayEnabled', () => {
  it.each([
    ['?bench', true],
    ['?bench&overlay=off', false],
    ['?bench&overlay=on', true],
  ])('reads %s as %s', (search, enabled) => {
    expect(readOverlayEnabled(search)).toBe(enabled);
  });
});

describe('readGlbTiles', () => {
  it.each([
    ['?bench', false],
    ['?bench&glb=on', true],
    ['?bench&glb=off', false],
  ])('reads %s as %s', (search, enabled) => {
    expect(readGlbTiles(search)).toBe(enabled);
  });
});

describe('readRenderMode', () => {
  it.each([
    ['?bench', 'demand'],
    ['?bench&render=always', 'always'],
    ['?bench&render=demand', 'demand'],
    ['?bench&render=fast', 'demand'],
  ])('reads %s as %s', (search, mode) => {
    expect(readRenderMode(search)).toBe(mode);
  });
});

describe('readRenderScale', () => {
  it.each([
    ['?bench', DEFAULT_RENDER_SCALE],
    ['?bench&scale=', DEFAULT_RENDER_SCALE],
    ['?bench&scale=0', DEFAULT_RENDER_SCALE],
    ['?bench&scale=-2', DEFAULT_RENDER_SCALE],
    ['?bench&scale=big', DEFAULT_RENDER_SCALE],
    ['?bench&scale=Infinity', DEFAULT_RENDER_SCALE],
    ['?bench&scale=0.2', DEFAULT_RENDER_SCALE],
    ['?bench&scale=5', DEFAULT_RENDER_SCALE],
    ['?bench&scale=0.25', 0.25],
    ['?bench&scale=0.5', 0.5],
    ['?bench&scale=1', 1],
    ['?bench&scale=2', 2],
    ['?bench&scale=4', 4],
  ])('reads %s as %d', (search, scale) => {
    expect(readRenderScale(search)).toBe(scale);
  });
});

describe('readGpuTimerEnabled', () => {
  it.each([
    ['?bench', true],
    ['?bench&gputimer=off', false],
    ['?bench&gputimer=on', true],
  ])('reads %s as %s', (search, enabled) => {
    expect(readGpuTimerEnabled(search)).toBe(enabled);
  });
});
