import { useFrame, type RootState } from '@react-three/fiber';
import { getOverlayFrameRecorder } from './overlayFrameRecorderStore';

const TAKES_OVER_RENDER = 1;

function timeRender(state: RootState): number {
  const startMs = performance.now();

  state.gl.render(state.scene, state.camera);

  return performance.now() - startMs;
}

export function OverlayRenderTimer() {
  useFrame((state) => {
    const recorder = getOverlayFrameRecorder();

    if (!recorder) {
      state.gl.render(state.scene, state.camera);

      return;
    }

    recorder.begin();
    recorder.end(timeRender(state));
  }, TAKES_OVER_RENDER);

  return null;
}
