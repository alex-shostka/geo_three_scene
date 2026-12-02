import { useFrame } from '@react-three/fiber';
import { getOverlayFrameRecorder } from './overlayFrameRecorderStore';

const TAKES_OVER_RENDER = 1;

export function OverlayRenderTimer() {
  useFrame((state) => {
    const recorder = getOverlayFrameRecorder();

    if (!recorder) {
      state.gl.render(state.scene, state.camera);

      return;
    }

    recorder.begin();

    const startMs = performance.now();

    state.gl.render(state.scene, state.camera);
    recorder.end(performance.now() - startMs);
  }, TAKES_OVER_RENDER);

  return null;
}
