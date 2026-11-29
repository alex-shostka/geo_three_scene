import type { ThreeEvent } from '@react-three/fiber';
import { flyCameraToTile } from '../cesium/viewerStore';
import { ACTIVE_TILE } from '../constants';
import { useAppDispatch, useAppSelector, useAppStore } from '../store/hooks';
import { selectActiveTilesOnScene, selectFlyToTile } from '../store/settingsSlice';
import { selectIsTileHovered, setHoveredTile } from '../store/tilesSlice';
import type { ActiveTileRecord } from '../types';
import { Polyline } from './Polyline';
import { useTileShape } from './useTileShape';

interface ActiveTileMeshProps {
  record: ActiveTileRecord;
}

export function ActiveTileMesh({ record }: ActiveTileMeshProps) {
  const activeTilesOnScene = useAppSelector(selectActiveTilesOnScene);
  const dispatch = useAppDispatch();
  const store = useAppStore();

  const { west, east, south, north, baseColor, key } = record;
  const { outlinePoints, center, size } = useTileShape(record);

  const isHoveredInStore = useAppSelector((state) => selectIsTileHovered(state, ACTIVE_TILE, key));
  const isHovered = activeTilesOnScene && isHoveredInStore;

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();

    if (activeTilesOnScene) {
      dispatch(setHoveredTile({ type: ACTIVE_TILE, key }));
    }
  };
  const handlePointerOut = () => {
    if (isHoveredInStore) {
      dispatch(setHoveredTile(null));
    }
  };
  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();

    if (activeTilesOnScene && selectFlyToTile(store.getState())) {
      flyCameraToTile({ west, east, south, north });
    }
  };

  return (
    <group>
      <Polyline points={outlinePoints} color={baseColor} />
      <mesh
        position={[center.x, center.y, center.z - 0.01]}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <planeGeometry args={size} />
        <meshBasicMaterial color={baseColor} transparent opacity={isHovered ? 0.15 : 0} depthWrite={false} />
      </mesh>
    </group>
  );
}
