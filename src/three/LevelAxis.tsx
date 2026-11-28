import { Text } from '@react-three/drei';
import { useMemo } from 'react';
import { Vector3 } from 'three';
import { LEVEL_DEPTH, levelColor } from '../lib/tileGeometry';
import { useAppSelector } from '../store/hooks';
import { selectAllTiles } from '../store/tilesSlice';
import { Polyline } from './Polyline';

interface Tick {
  level: number;
  z: number;
  color: number;
  points: Vector3[];
}

export function LevelAxis() {
  const tiles = useAppSelector(selectAllTiles);

  const layout = useMemo(() => {
    if (!tiles.length) {
      return null;
    }

    let west = Infinity;
    let east = -Infinity;
    let south = Infinity;
    let north = -Infinity;
    const levels = new Set<number>();

    tiles.forEach((tile) => {
      if (tile.west < west) {
        west = tile.west;
      }

      if (tile.east > east) {
        east = tile.east;
      }

      if (tile.south < south) {
        south = tile.south;
      }

      if (tile.north > north) {
        north = tile.north;
      }

      levels.add(tile.level);
    });

    const span = Math.max(east - west, north - south) || 1;
    const margin = span * 0.12;
    const axisX = west - margin;
    const axisY = south - margin;
    const tickLength = span * 0.05;
    const maxLevel = Math.max(...levels);

    const spinePoints = [new Vector3(axisX, axisY, 0), new Vector3(axisX, axisY, -maxLevel * LEVEL_DEPTH)];

    const ticks: Tick[] = Array.from(levels)
      .sort((a, b) => a - b)
      .map((level) => {
        const z = -level * LEVEL_DEPTH;
        const color = levelColor(level);
        const points = [new Vector3(axisX, axisY, z), new Vector3(axisX + tickLength, axisY, z)];

        return { level, z, color, points };
      });

    return { axisX, axisY, tickLength, spinePoints, ticks };
  }, [tiles]);

  if (!layout) {
    return null;
  }

  return (
    <group>
      <Polyline points={layout.spinePoints} color={0x8888aa} />
      {layout.ticks.map(({ level, z, color, points }) => (
        <group key={level}>
          <Polyline points={points} color={color} />
          <Text
            position={[layout.axisX - layout.tickLength * 0.5, layout.axisY, z]}
            fontSize={layout.tickLength}
            color={color}
            anchorX="right"
            anchorY="middle"
          >
            {`L${level}`}
          </Text>
        </group>
      ))}
    </group>
  );
}
