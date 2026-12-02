export interface OverlayFrameRecorder {
  begin: () => void;
  end: (cpuMs: number) => void;
}

let recorder: OverlayFrameRecorder | null = null;

export function setOverlayFrameRecorder(next: OverlayFrameRecorder | null): void {
  recorder = next;
}

export function getOverlayFrameRecorder(): OverlayFrameRecorder | null {
  return recorder;
}
