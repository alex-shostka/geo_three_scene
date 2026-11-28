import { useMemo } from 'react';
import { geoToScene, LEVEL_DEPTH } from '../lib/tileGeometry';
import type { TileBounds } from '../types';

export function useTileShape({ west, east, south, north, level }: TileBounds & { level: number }) {
  const outlinePoints = useMemo(
    () => [
      geoToScene(west, south, level),
      geoToScene(east, south, level),
      geoToScene(east, north, level),
      geoToScene(west, north, level),
      geoToScene(west, south, level),
    ],
    [west, east, south, north, level],
  );

  return {
    outlinePoints,
    center: { x: (west + east) / 2, y: (south + north) / 2, z: -level * LEVEL_DEPTH },
    size: [east - west, north - south] as const,
  };
}
