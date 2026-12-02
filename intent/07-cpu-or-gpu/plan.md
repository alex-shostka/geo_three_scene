# Plan: implement `intent/07-cpu-or-gpu/intent.md` (spec: `intent/07-cpu-or-gpu/spec.md`)

## Context

Post 7 has to tell CPU-bound from GPU-bound frames on the camera route. The accepted spec (R1–R12, F1–F8 accepted) asks for render CPU time per frame on both canvases, GPU time where a calibration proves the timer honest, time outside rendering for the globe, `?scale` for the resolution test, `?gputimer=off` for the on/off check, a new "CPU or GPU" panel section and `schemaVersion` 4. The spike showed the GPU timer on the author's laptop returns flat ~0.003 ms, so the calibration must mark it `unreliable` there and the resolution test carries the post.

Branch `post/07-cpu-or-gpu` (already has `move intents into one folder per task`). Approving this plan = permission to make the commits below on this branch. No push.

Step 0: copy this plan to `intent/07-cpu-or-gpu/plan.md`; commit it together with the intent, the spec and the intent skill changes (`add intent, spec and plan for post 7 cpu or gpu`).

## Commits (each keeps `npm run lint` and `npx vitest run` green)

### 1. URL switches and render scale (R6, F3, F4)

- `src/lib/benchmark/benchmarkConfig.ts`: `readRenderScale(search)` (finite 0.25–4, else 1), `readGpuTimerEnabled(search)` (`gputimer=off` → false), `P50_MIN_FRAMES = 5`, `P95_MIN_FRAMES = 20`, calibration constants (`CALIBRATION_MIN_HEAVY_MS = 0.5`, `CALIBRATION_MIN_RATIO = 5`), `BENCHMARK_SCHEMA_VERSION = 4`. Same style as `readMaximumScreenSpaceError`.
- `src/cesium/CesiumGlobe.tsx`: after `new Viewer(…)`, `viewer.resolutionScale = readRenderScale(window.location.search)` next to the `maximumScreenSpaceError` line. Nothing for the overlay.
- Tests in `benchmarkConfig.test.ts`: missing, `0`, negative, text, `0.25`, `2`, `4`, `5`; `gputimer=off` and other values.

### 2. Render time summaries, pure (R4, R7, F5, F6)

- New `src/lib/benchmark/renderTimes.ts`: `MissingReason`, `MeasuredValue`, `CanvasRenderStats` as in the spec; `summarizeRenderTimes(frames, { gpuState, overlayMounted })` reusing `quantile` from `quantile.ts`; `outsideRender(frames)` per frame `durationMs − max(cpu, gpu)` clamped at 0, `basis: 'gpu' | 'cpu-only'`; `summarizeRunsRender(globePerRun, overlayFramesPerRun)` — globe median of per-run values, overlay percentiles over pooled raw frames.
- `renderTimes.test.ts`: thresholds at 0/4/5/19/20 frames, reason order (`overlay-off` → `no-frames` → `gpu-*` → `too-few-frames`), clamp, `cpu-only` basis, pooled overlay summary where single runs are below threshold.

### 3. GPU timer and calibration (R2, R5, F1, F2, F7)

- New `src/lib/benchmark/gpuTimer.ts`: `createGpuTimer(gl)` → `null` without the extension; `begin(frameId)`, `end()`, `poll()` → `{ frameId, gpuMs | null }[]`, on `GPU_DISJOINT_EXT` all pending results are `null`; `dispose()` deletes pending queries.
- New `src/lib/benchmark/gpuCalibration.ts`: pure `decideCalibration(lightMs[], heavyMs[])` → `'reliable' | 'unreliable'`; `calibrateGpuTimer(signal)` creates a detached 512×512 WebGL2 canvas, light/heavy full-screen triangle 3× each under queries, waits up to 1 s via rAF, `WEBGL_lose_context` at the end, returns `{ state, lightMs, heavyMs }` (`unavailable` without WebGL2 or the extension).
- Tests: `gpuTimer.test.ts` with a fake WebGL2 + extension (results available two polls later; disjoint drops pending ones; dispose deletes queries). `gpuCalibration.test.ts` for `decideCalibration`, including the laptop case (0.003 / 0.003 ms → `unreliable`) and a slow honest timer (0.6 / 4 ms → `reliable`). `calibrateGpuTimer` itself is browser-only, checked by hand.

### 4. Globe recording (R1, R2, R11)

- `src/lib/benchmark/recordFrames.ts`: `recordFrames(scene, gpuTimer | null)` adds a `preRender` listener (cpu start, `begin`), `postRender` ends the query and stores `cpuMs`; a `preUpdate` listener calls `poll()` and fills `gpuMs` by frame id. `RecordedFrame` gains `cpuMs` and `gpuMs: number | null`; `durationMs` unchanged, so `buildStepFrames` and post 6 numbers stay as they are. `stop()` removes all three listeners; the timer is disposed by the caller after the quiet wait.
- Tests in `recordFrames.test.ts` with a fake scene (event objects with `addEventListener`) and a fake timer: cpu per frame, late gpu filled in, `null` when the timer is missing.

### 5. Overlay recording (R3, R11)

- New `src/three/overlayRenderTimer.ts`: module slot `setOverlayFrameRecorder(recorder | null)` / `getOverlayFrameRecorder()`, like `overlayRendererStore.ts`. Recorder type: `{ begin(): void; end(cpuMs: number): void }` — no imports from `lib/benchmark`, so the lazy chunk stays lazy.
- New `src/three/OverlayRenderTimer.tsx` mounted in `ThreeOverlay`'s `<Canvas>`: `useFrame((state) => { … state.gl.render(state.scene, state.camera) … }, 1)`; with a recorder it wraps the call in `performance.now()` and `begin`/`end`.
- The benchmark side (`overlayFrames.ts` in `lib/benchmark`) builds the recorder on the overlay's `WebGLRenderer` context from `getOverlayRenderer()`, using `createGpuTimer`, and collects `{ cpu, gpu }` frames.
- Browser check (no unit test can see it): overlay still draws on hover, resize, `CameraRig` refocus, `OrbitControls` damping; idle step still shows ~0 fps for the overlay.

### 6. Wiring the run, slice and summary (R5, R9, R10)

- `src/lib/benchmark/runLoadBenchmark.ts`: new option `gpuTimerEnabled`; before the refresh rate sample, `calibrateGpuTimer` (skipped when disabled → `unavailable`), reported through a new `onGpuCalibration`. In `flyRoute`, per step: create timers only when `reliable`, start globe and overlay recording with the flight, stop at arrival, keep polling (the `preUpdate` listener stays) until `waitForMapLoaded` resolves, then dispose and build `render` with `summarizeRenderTimes` + `outsideRender`. Everything disposed in `finally` (abort, hidden tab).
- `LoadStepResult` in `summarizeRuns.ts` gains `render: { globe, overlay, overlayFrames }`; `StepSummary` gains `render` from `summarizeRunsRender`. Existing fields untouched.
- `src/store/benchmarkSlice.ts`: `RunConditions` gains `renderScale`, `globeBuffer: { width, height }`, `gpuTimerEnabled`; new state `gpuCalibration` + `gpuCalibrationMeasured` reducer (reset in `pending`), selector `selectGpuCalibration`. One dispatch per step, as today.
- Tests in `benchmarkSlice.test.ts` and `summarizeRuns.test.ts` through `makeStore()`: calibration stored and reset, `render` summary in step summaries, warm-up dropped.

### 7. Panel and export (R8, R9, R10, F8)

- New `src/components/BenchmarkRenderSection.tsx` ("CPU or GPU"), like `BenchmarkIdleSection`: note with the rule, table "Globe" (`# | Height | CPU p50 / p95 | GPU p50 / p95 | Outside render p50 / p95`), table "Overlay" (`# | Height | Frames | CPU p50 / p95 | GPU p50 / p95`), using `StatsTable`.
- New `src/components/MissingValue.tsx`: renders `EMPTY_VALUE` with `title` and `aria-label` from the reason ("too few frames: 3 of 5", "GPU timer unreliable", "overlay off"). Outside render with `cpu-only` basis gets an "upper bound" hint.
- `BenchmarkPanel.tsx`: `currentConditions` reads scale, `gputimer`, and the globe buffer from `viewer.canvas`; conditions line adds `· scale k` and `· GPU timer unreliable/unavailable`; export adds `gpuCalibration`; section placed between "Camera flight" and `BenchmarkIdleSection`.
- `BenchmarkRenderSection.test.tsx`: rows by role, dashes with accessible names for each reason, overlay-off layout, numbers formatted.

### 8. Docs

- `docs/architecture.md`: benchmark paragraph — render CPU/GPU per canvas, calibration, `?scale`, `?gputimer=off`, schema 4.
- `intent/07-cpu-or-gpu/spec.md`: "Changes during build" section if anything deviates.

## Verification

- After each commit: `npm run lint`, `npx vitest run`; after the last: `npm run build`, `npm run madge`, check that the main chunk doesn't contain `gpuCalibration` (lazy chunk intact).
- `verify-change` skill: gates, diff review by the `reviewer` subagent, `browser-verifier` for `src/three`, `src/cesium`, `src/components` (overlay renders after the `useFrame` takeover, no console errors, dashes have hints).
- Manual browser checks on the dev server: `?bench&scale=2` doubles the globe buffer and leaves the overlay buffer; `?scale=abc` gives 1; idle step stays ~0 fps for both canvases; calibration reports `unreliable` on this laptop; `?gputimer=off` gives `unavailable`.
- Test stage (separate, after Build): Vercel preview series at `?scale=0.5/1/2`, A/B with `?gputimer=off`, numbers into the post draft per the intent's Done when.
