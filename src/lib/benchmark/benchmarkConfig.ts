export const MAP_LOADED_QUIET_MS = 500;
export const MAP_LOADED_TIMEOUT_MS = 60_000;

export const BENCHMARK_DEVTOOLS_TRACK = 'Benchmark';

export const ROUTE_START_HEIGHT = 50_000;
export const ROUTE_MIN_HEIGHT = 500;
export const ROUTE_HEIGHT_RATIO = 2 / 3;
export const ROUTE_PITCH_DEG = -45;

export const DEFAULT_FLIGHT_SECONDS = 3;

export const DEFAULT_MAXIMUM_SCREEN_SPACE_ERROR = 2;

export const TILE_PATH_PREFIX = '/tiles/';

export const BENCHMARK_RUN_OPTIONS = [1, 5, 10, 20] as const;

export function readFlightSeconds(search: string): number {
  const value = Number(new URLSearchParams(search).get('flight'));

  return value > 0 ? value : DEFAULT_FLIGHT_SECONDS;
}

export function readMaximumScreenSpaceError(search: string): number {
  const value = Number(new URLSearchParams(search).get('msse'));

  return value > 0 ? value : DEFAULT_MAXIMUM_SCREEN_SPACE_ERROR;
}

export const BENCHMARK_SCHEMA_VERSION = 4;

export const SLOW_FRAME_MS = 50;
export const WORST_FRAMES_PER_STEP = 5;
export const WORST_FRAMES_SHOWN = 5;
export const SCRIPTS_PER_FRAME = 3;
export const REFRESH_RATE_SAMPLE_FRAMES = 60;
export const IDLE_SECONDS = 5;

export type RenderMode = 'demand' | 'always';

export function readOverlayEnabled(search: string): boolean {
  return new URLSearchParams(search).get('overlay') !== 'off';
}

export function readGlbTiles(search: string): boolean {
  return new URLSearchParams(search).get('glb') === 'on';
}

export function readRenderMode(search: string): RenderMode {
  return new URLSearchParams(search).get('render') === 'always' ? 'always' : 'demand';
}

export const DEFAULT_RENDER_SCALE = 1;
export const MIN_RENDER_SCALE = 0.25;
export const MAX_RENDER_SCALE = 4;

export const P50_MIN_FRAMES = 5;
export const P95_MIN_FRAMES = 20;

export const CALIBRATION_MIN_HEAVY_MS = 0.5;
export const CALIBRATION_MIN_RATIO = 5;

export function readRenderScale(search: string): number {
  const raw = new URLSearchParams(search).get('scale');
  const value = raw === null || raw.trim() === '' ? Number.NaN : Number(raw);

  if (!Number.isFinite(value) || value < MIN_RENDER_SCALE || value > MAX_RENDER_SCALE) {
    return DEFAULT_RENDER_SCALE;
  }

  return value;
}

export function readGpuTimerEnabled(search: string): boolean {
  return new URLSearchParams(search).get('gputimer') !== 'off';
}
