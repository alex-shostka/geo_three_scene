import type { RunConditions } from '../store/benchmarkSlice';

export const TEST_RUN_CONDITIONS: RunConditions = {
  width: 1600,
  height: 864,
  devicePixelRatio: 2,
  flightSeconds: 3,
  maximumScreenSpaceError: 2,
  overlay: true,
  glbTiles: false,
  renderMode: 'demand',
  renderScale: 1,
  globeBuffer: { width: 1600, height: 864 },
  gpuTimerEnabled: true,
  runs: 1,
};
