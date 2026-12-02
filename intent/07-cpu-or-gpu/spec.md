# 07. CPU or GPU: spec

Intent: `intent/07-cpu-or-gpu/intent.md`
Status: accepted by the product owner on 02.12.2026. F1–F8 accepted as proposed.

## Requirements

- **R1.** For every frame the globe draws during a route step's flight, the benchmark records render CPU time: `performance.now()` from Cesium's `preRender` to `postRender`.
- **R2.** For the same frames, it records GPU time with `EXT_disjoint_timer_query_webgl2` when GPU timing is reliable.
- **R3.** For every frame the overlay draws during the same window, it records render CPU time around the overlay's render call and GPU time under the same condition as R2. The frame count is always recorded.
- **R4.** For globe frames, time outside rendering is frame time minus max(CPU, GPU).
- **R5.** Before the first run of a Start, a calibration decides whether GPU timing is `reliable`, `unreliable` or `unavailable` for the whole Start.
- **R6.** `?scale=<k>` sets the globe's `resolutionScale` to `k`. No parameter, `k = 1` or an invalid value leaves the globe as it renders today. The overlay is never scaled.
- **R7.** A percentile is shown only when there are enough frames: p50 from 5 frames, p95 from 20. Every missing value carries a reason: `no-frames`, `too-few-frames`, `gpu-unavailable`, `gpu-unreliable`, `overlay-off`.
- **R8.** The Benchmark panel shows, per route step, the globe's CPU, GPU and outside-render times and the overlay's frames, CPU and GPU, with the series summary when there is more than one run. A dash shows its reason on hover.
- **R9.** The run conditions record the scale, the globe's real drawing buffer size, the GPU timer state and the calibration times. The panel's conditions line shows the scale and the GPU timer state when they differ from the default.
- **R10.** The exported JSON contains the per-step values for both canvases, the overlay's raw frames per step as `[{ cpu, gpu }]`, and the reasons in separate fields. Existing fields keep their names and meaning. `schemaVersion` becomes 4.
- **R11.** GPU timing runs only while a Start is in progress and never asks either canvas for a frame.
- **R12.** Unit tests cover `?scale` reading, the threshold and reason logic, outside-render time, the calibration decision, late GPU results and disjoint results.

## Design

### Where the time comes from

```
Cesium tick (every rAF)
  preUpdate        ← poll pending GPU queries of both canvases
  … update passes
  preRender        ← cpuStart = now(); beginQuery(globe)        only on drawn frames
  render passes
  postRender       ← endQuery(globe); cpu = now() − cpuStart;   only on drawn frames
                     frame time = now() − previous postRender (as today)

R3F frame (only when invalidated, frameloop="demand")
  useFrame(…, priority 1)
    cpuStart = now(); beginQuery(overlay)
    gl.render(scene, camera)
    endQuery(overlay); cpu = now() − cpuStart
```

Both canvases share the main thread but have their own WebGL2 contexts, so each has its own queries. Only one `TIME_ELAPSED` query can be active per context; neither Cesium 1.141 nor three 0.185 uses timer queries, so there is no conflict.

### Globe recording (R1, R2, R4)

`recordFrames(scene)` in `src/lib/benchmark/recordFrames.ts` already records frame deltas from `postRender`. It gains a `preRender` listener and an optional GPU timer. Each `RecordedFrame` gets `cpuMs` and `gpuMs: number | null`. `durationMs` keeps its current meaning, so post 6 numbers stay comparable.

A new pure module `src/lib/benchmark/gpuTimer.ts` wraps the extension for one context:

- `begin()` / `end()` around a frame, with a frame id;
- `poll()` reads every finished query, checks `GPU_DISJOINT_EXT`, and returns `{ frameId, gpuMs | null }`;
- on disjoint, every query still pending in that context is dropped (the spec of the extension says their results are undefined), so those frames get `gpuMs: null`;
- `dispose()` deletes pending queries; it runs when the step ends, on abort and on a hidden tab.

Polling happens in `scene.preUpdate`, which fires on every tick even when the globe draws nothing, so no extra frame is ever requested (R11). Results arrive a few frames late. The step's result is built after `waitForMapLoaded` (at least 500 ms of a quiet tile queue), so every result of the flight has arrived by then. A frame whose result never comes gets `gpuMs: null`. This answers the intent's question on late results: a result belongs to the frame that drew it, and the step waits for it.

Outside-render time per frame is `durationMs − max(cpuMs, gpuMs)`, clamped at 0, computed per frame and then summarized. It uses the globe only: frame time is the globe's `postRender` delta, and overlay frames don't line up with globe frames. Overlay render time, when it falls in the same browser frame, counts as outside the globe's rendering. See F5 for frames without GPU time.

### Overlay recording (R3)

The overlay must stay outside the lazily loaded benchmark chunk, so its part is small:

- `src/three/overlayRenderTimer.ts`: a module-level slot like `overlayRendererStore.ts`. The benchmark sets a recorder into it at the start of a step's flight and clears it after.
- `src/three/OverlayRenderTimer.tsx`, mounted inside `<Canvas>`: `useFrame((state) => { … state.gl.render(state.scene, state.camera) … }, 1)`. A subscriber with a positive priority makes R3F skip its own render call, so this component renders every overlay frame itself. With no recorder set it only renders. With a recorder it wraps the render in `performance.now()` and the recorder's `begin()` / `end()`.

This is public R3F API; no Three.js internals. drei's `OrbitControls` subscribes with a lower priority and still runs before the render. In `frameloop="demand"` the callback runs only on drawn frames, so a step's overlay frame count is exact. The overlay's GPU queries are polled from the same Cesium `preUpdate` as the globe's, because the overlay may draw no further frames to poll from.

### Calibration (R5)

Once per Start, before the refresh rate sample, `calibrateGpuTimer()` in `src/lib/benchmark/gpuCalibration.ts`:

1. creates a hidden 512×512 WebGL2 canvas, not attached to the page;
2. if the extension is missing → `unavailable`;
3. draws a full-screen triangle whose fragment shader runs a loop: light (1 iteration) and heavy (calibrated count), 3 times each, each under its own query, and waits for the results (up to 1 s);
4. `reliable` if the median heavy time is at least 0.5 ms and at least 5× the median light time; otherwise `unreliable`;
5. loses the context (`WEBGL_lose_context`) and drops the canvas.

The calibration uses its own context, not the app's two. Cesium and three keep a cache of bound GL state (program, framebuffer, viewport); a draw behind their back would make their next frame render with wrong state. The timer's behaviour comes from the browser, the ANGLE backend and the driver, which all three contexts share. The intent says "on both contexts"; see F1.

On the author's laptop the spike measured light ≈ 0.003 ms and heavy ≈ 0.003 ms, so it fails both conditions and the state is `unreliable`. When the state is not `reliable`, no GPU queries are created during the runs at all.

### Render scale (R6)

`readRenderScale(search)` in `benchmarkConfig.ts`, in the style of `readMaximumScreenSpaceError`: a finite number from 0.25 to 4 is used, anything else gives 1 (F4). `CesiumGlobe` sets `viewer.resolutionScale` once after creating the viewer. `useBrowserRecommendedResolution` stays on, so the scale multiplies CSS pixels, as the intent decided. The overlay `<Canvas>` doesn't read it.

The run conditions record the requested scale and `viewer.canvas.width × height` read at the start of the run. If the browser clamps a large buffer, the real size shows it.

### Summaries and thresholds (R7)

A pure `summarizeRenderTimes(frames)` in `src/lib/benchmark/renderTimes.ts` returns, for one canvas and one step:

```ts
interface MeasuredValue {
  ms: number | null;
  reason: MissingReason | null;
}

interface CanvasRenderStats {
  frames: number;
  cpu: { p50: MeasuredValue; p95: MeasuredValue };
  gpu: { p50: MeasuredValue; p95: MeasuredValue };
}
```

Order of reasons: `overlay-off` (overlay not mounted) → `no-frames` (0 frames) → `gpu-unavailable` / `gpu-unreliable` (from the calibration, GPU only) → `too-few-frames` (fewer than 5 for p50, 20 for p95, counted over frames that have a value). The same thresholds apply to the globe; in practice it always has enough frames.

Series summary: for the globe, the median over the measured runs of each run's p50 and p95, like the existing frame time columns. For the overlay, the percentiles are recomputed over the raw frames of all measured runs together, so a run with 3 frames still adds them (F6).

### Panel (R8, R9)

A new section **CPU or GPU** between "Camera flight" and the idle section, with a short explanation of the rule: if GPU time is close to frame time, or frame time grows with `?scale` while CPU time stays flat, the globe is GPU-bound.

- Table "Globe": `# | Height | CPU p50 / p95 | GPU p50 / p95 | Outside render p50 / p95`.
- Table "Overlay": `# | Height | Frames | CPU p50 / p95 | GPU p50 / p95`.

A missing value renders `—` in a small `MissingValue` component with a `title` and an accessible name built from the reason ("too few frames: 3 of 5"). Conditions line: `· scale 2` when the scale isn't 1, `· GPU timer unreliable` or `· GPU timer unavailable` when it isn't reliable.

Per-frame data never goes through Redux: the step result carries the summary and the overlay's raw frames, dispatched once per step as today.

### Export (R10)

- `schemaVersion: 4`.
- `conditions`: `renderScale`, `globeBuffer: { width, height }`, `gpuTimer: 'reliable' | 'unreliable' | 'unavailable'`, `calibration: { lightMs: number[], heavyMs: number[] } | null`.
- Each step in `runs`: `render: { globe: CanvasRenderStats & { outside: { p50, p95 } }, overlay: CanvasRenderStats, overlayFrames: { cpu: number, gpu: number | null }[] }`.
- `steps` (series summary): `render` with the same shape as above, without raw frames.
- Old fields unchanged. A reader treats a missing `render` as "not measured" (exports of version 1–3).

## How the constraints are met

- Prod URL parameters: untouched; `?scale` and the GPU timing only add behaviour.
- Old exports: no field renamed or redefined; version 4 only adds.
- No new dependencies: plain WebGL2 and R3F API.
- No per-frame dispatch: frames are collected in plain arrays inside the benchmark run and the overlay recorder; one dispatch per step.
- GPU timing only during a Start (R11): the recorder slot is empty otherwise; the calibration runs only on Start.
- No extra frames: polling uses `preUpdate`, which fires without drawing; the calibration draws in its own hidden context.
- Default resolution unchanged: `resolutionScale` stays 1 without `?scale`.
- Lazy chunk: `gpuTimer`, `gpuCalibration`, `renderTimes` live in `src/lib/benchmark/` and are imported only by `runLoadBenchmark`; the overlay imports only the tiny recorder slot.
- GLB tiles: not touched.

## Answers to the intent's open questions

- **`schemaVersion` 4 or not:** 4. Post 6a bumped the version when it added the idle step; this follows the same rule, and a reader can tell that `render` may be present.
- **Late GPU results:** each result belongs to the frame that drew it; the step's result is built after the quiet tile queue, by which time every result has arrived; a missing result is `null`.
- **Where the calibration runs and what "grows" means:** a separate hidden context (state caches of Cesium and three); heavy median ≥ 0.5 ms and ≥ 5× light median. See F1, F2.

The questions addressed to the product owner are flags below.

## Flags for the product owner

- **F1.** The intent says the calibration runs "on both contexts". Proposal: one hidden context instead, because drawing in the app's contexts breaks Cesium's and three's GL state caches. The intent's Done-when item gets reworded to "a calibration in a hidden WebGL2 context".
- **F2.** Calibration thresholds: heavy ≥ 0.5 ms and ≥ 5× light. Too strict fails a slow but honest timer; too loose passes a lying one.
- **F3.** The A/B check "timing on vs off" needs a switch. Proposal: `?gputimer=off` skips the calibration and all queries (state `unavailable` with reason `gpu-unavailable`). On the author's laptop timing is `unreliable` anyway, so there the check compares CPU recording on vs off.
- **F4.** `?scale` validity: 0.25 to 4, anything else silently gives 1, and the conditions line shows the scale actually used. Alternative: refuse to start with a message.
- **F5.** Outside-render time when GPU is missing: proposal `frame − CPU`, labeled "upper bound" in the panel hint and as `outsideBasis: 'cpu-only'` in the JSON. Alternative: a dash.
- **F6.** Series summary for the overlay: percentiles over the pooled raw frames of all measured runs (proposal), or the median of per-run values like the globe.
- **F7.** Disjoint during a step: drop only the frames whose queries were pending (proposal), not the whole step.
- **F8.** `?overlay=off`: the overlay table stays, every value is a dash with reason `overlay-off` (proposal), so the layout doesn't change between setups. `?scale` combines with all other parameters.

## Changes during build

- The overlay recorder slot is `src/three/overlayFrameRecorderStore.ts`, not `overlayRenderTimer.ts`: on macOS that name clashed with `OverlayRenderTimer.tsx`, which differs only in case. Same pattern as `overlayRendererStore.ts`.
- The dash component is `MeasuredValueText`, not `MissingValue`: it also renders present values and the "≤" upper bound, so the name covers both.
- Each step's render result carries the GPU timer state (`render.gpuTimer`), so the series summary doesn't need it passed in.
- In the series summary the overlay's frame count is the median of per-run counts; only its percentiles are computed over the pooled frames. A pooled count would grow with the number of runs.
- First run in Chrome on the author's laptop (dev server, 1 run, flight 1 s): calibration `unreliable`; globe render CPU p50 2.5–3.7 ms against a frame time p50 of ~31 ms, so up to ~28 ms of each frame is outside the globe's render call. The overlay drew 0–2 frames per step during the flight. These are not the post's numbers; those come from the preview in the Test stage.
- Found in review: the upper-bound marker is `render.globe.outside.basis`, not a separate `outsideBasis` field; the intent now names it that way. A frame lost to the disjoint flag is dropped (F7), so a step that loses too many shows "too few frames", not "GPU timing unavailable"; the intent's Done-when item now says so. The GPU timer state and calibration are exported inside `conditions` (`conditions.gpuTimer`, `conditions.calibration`), as the Export section says.
- Found in review: in the series summary a missing globe value showed the summed sample count of all runs ("30 of 20"); it now shows the median per-run count.
