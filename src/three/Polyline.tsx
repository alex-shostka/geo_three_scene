import { extend } from '@react-three/fiber';
import { useMemo } from 'react';
import { Line, type Vector3 } from 'three';

extend({ ThreeLine: Line });

export function Polyline({ points, color }: { points: readonly Vector3[]; color: number }) {
  const positions = useMemo(() => new Float32Array(points.flatMap(({ x, y, z }) => [x, y, z])), [points]);

  return (
    <threeLine>
      <bufferGeometry key={positions.join(',')}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={color} />
    </threeLine>
  );
}
