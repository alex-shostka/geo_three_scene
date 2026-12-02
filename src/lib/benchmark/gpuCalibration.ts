import { CALIBRATION_MIN_HEAVY_MS, CALIBRATION_MIN_RATIO } from './benchmarkConfig';
import { createGpuTimer, type GpuResult } from './gpuTimer';
import { quantile } from './quantile';
import type { GpuTimerState } from './renderTimes';

export interface GpuCalibration {
  state: GpuTimerState;
  lightMs: number[];
  heavyMs: number[];
}

const CANVAS_SIZE = 512;
const LIGHT_ITERATIONS = 1;
const HEAVY_ITERATIONS = 2000;
const REPEATS = 3;
const RESULT_TIMEOUT_MS = 1000;

const VERTEX_SHADER = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform int iterations;
out vec4 color;
void main() {
  float value = gl_FragCoord.x;
  for (int i = 0; i < iterations; i++) {
    value = sin(value * 1.37 + float(i));
  }
  color = vec4(value, 0.0, 0.0, 1.0);
}`;

export const UNAVAILABLE_CALIBRATION: GpuCalibration = { state: 'unavailable', lightMs: [], heavyMs: [] };

export function decideCalibration(lightMs: number[], heavyMs: number[]): GpuTimerState {
  if (lightMs.length === 0 || heavyMs.length === 0) {
    return 'unreliable';
  }

  const light = quantile(lightMs, 0.5);
  const heavy = quantile(heavyMs, 0.5);

  return heavy >= CALIBRATION_MIN_HEAVY_MS && heavy >= light * CALIBRATION_MIN_RATIO ? 'reliable' : 'unreliable';
}

function buildProgram(gl: WebGL2RenderingContext): WebGLUniformLocation | null {
  const program = gl.createProgram();
  const shaders: [number, string][] = [
    [gl.VERTEX_SHADER, VERTEX_SHADER],
    [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
  ];

  for (const [type, source] of shaders) {
    const shader = gl.createShader(type);

    if (!shader) {
      return null;
    }

    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }

  gl.linkProgram(program);

  if (gl.getProgramParameter(program, gl.LINK_STATUS) !== true) {
    return null;
  }

  gl.useProgram(program);

  return gl.getUniformLocation(program, 'iterations');
}

function nextFrame(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      cancelAnimationFrame(handle);
      reject(signal.reason);
    };
    const handle = requestAnimationFrame(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    });

    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export async function calibrateGpuTimer(signal: AbortSignal): Promise<GpuCalibration> {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  const timer = gl ? createGpuTimer(gl) : null;
  const iterations = gl ? buildProgram(gl) : null;

  if (!gl || !timer || !iterations) {
    timer?.dispose();
    gl?.getExtension('WEBGL_lose_context')?.loseContext();

    return UNAVAILABLE_CALIBRATION;
  }

  const results: GpuResult[] = [];
  const expected = REPEATS * 2;
  const deadline = performance.now() + RESULT_TIMEOUT_MS;

  canvas.width = CANVAS_SIZE;
  canvas.height = CANVAS_SIZE;
  gl.viewport(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  try {
    for (let repeat = 0; repeat < REPEATS; repeat++) {
      for (const [index, count] of [LIGHT_ITERATIONS, HEAVY_ITERATIONS].entries()) {
        gl.uniform1i(iterations, count);
        timer.begin(repeat * 2 + index);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        timer.end();
      }
    }

    gl.flush();

    while (results.length < expected && performance.now() < deadline) {
      await nextFrame(signal);
      results.push(...timer.poll());
    }
  } finally {
    timer.dispose();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  const timesOf = (parity: number) =>
    results.flatMap(({ frameId, gpuMs }) => (frameId % 2 === parity && gpuMs !== null ? [gpuMs] : []));
  const lightMs = timesOf(0);
  const heavyMs = timesOf(1);

  return { state: decideCalibration(lightMs, heavyMs), lightMs, heavyMs };
}
