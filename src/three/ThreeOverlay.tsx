import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { LevelList } from '../components/LevelList';
import { readRenderMode } from '../lib/benchmark/benchmarkConfig';
import { CameraRig } from './CameraRig';
import { CanvasResizeBridge } from './CanvasResizeBridge';
import { HoverCursor } from './HoverCursor';
import { LevelAxis } from './LevelAxis';
import { setOverlayRenderer } from './overlayRendererStore';
import { OverlayRenderTimer } from './OverlayRenderTimer';
import { TileGroup } from './TileGroup';
import { useCornerResize, type SetCanvasSize } from './useCornerResize';
import { useDragMove } from './useDragMove';

const FRAME_LOOP = readRenderMode(window.location.search) === 'demand' ? 'demand' : 'always';

export function ThreeOverlay() {
  const containerRef = useRef<HTMLDivElement>(null);
  const setSizeRef = useRef<SetCanvasSize | null>(null);
  const startResize = useCornerResize(containerRef, setSizeRef);
  const startDrag = useDragMove(containerRef);

  useEffect(() => () => setOverlayRenderer(null), []);

  return (
    <div id="three-canvas" ref={containerRef}>
      <Canvas
        camera={{ fov: 60, near: 0.0002, far: 10000 }}
        frameloop={FRAME_LOOP}
        gl={{ antialias: true }}
        onCreated={({ gl }) => setOverlayRenderer(gl)}
      >
        <CanvasResizeBridge setSizeRef={setSizeRef} />
        <color attach="background" args={[0x1a1a2e]} />
        <TileGroup />
        <LevelAxis />
        <CameraRig />
        <HoverCursor />
        <OverlayRenderTimer />
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} minDistance={0.001} maxDistance={5000} />
      </Canvas>
      <LevelList />
      <div className="drag-handle" onPointerDown={startDrag} />
      <div className="resize-handle resize-handle--nw" onPointerDown={startResize('nw')} />
      <div className="resize-handle resize-handle--ne" onPointerDown={startResize('ne')} />
      <div className="resize-handle resize-handle--sw" onPointerDown={startResize('sw')} />
      <div className="resize-handle resize-handle--se" onPointerDown={startResize('se')} />
    </div>
  );
}
