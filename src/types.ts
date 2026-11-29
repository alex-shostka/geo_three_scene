import type { ACTIVE_TILE, DOOM_PHASE, ERROR_TILE } from './constants';

export interface TileBounds {
  west: number;
  east: number;
  south: number;
  north: number;
}

export interface ErrorTileRecord extends TileBounds {
  type: typeof ERROR_TILE;
  key: string;
  level: number;
  x: number;
  y: number;
  tileUrl: string;
  errorMsg: string;
}

export interface ActiveTileRecord extends TileBounds {
  type: typeof ACTIVE_TILE;
  key: string;
  level: number;
  x: number;
  y: number;
  baseColor: number;
}

export type TileRecord = ErrorTileRecord | ActiveTileRecord;

export interface HoveredTile {
  type: TileRecord['type'];
  key: string;
}

export interface FocusBounds {
  centerLon: number;
  centerLat: number;
  span: number;
  tileZ: number;
  zRange: number;
  manual?: boolean;
}

export interface GlbTileInfo extends TileBounds {
  z: number;
  x: number;
  y: number;
  url: string;
}

export type GlbMetadata = Record<string, string | number | (string | number)[]>;

export interface TileCardSection {
  key: string;
  rows: [string, string][];
}

export type DoomPhase = (typeof DOOM_PHASE)[keyof typeof DOOM_PHASE];

export interface DoomStatus {
  phase: DoomPhase;
  progress: number | null;
}

export interface CameraPose {
  height: number;
  lon: number;
  lat: number;
  heading: number;
  pitch: number;
  roll: number;
}
