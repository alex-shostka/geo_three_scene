# 07. CPU or GPU: what limits a slow frame

Post: `plans/posts/07-cpu-or-gpu.md`
Branch: `post/07-cpu-or-gpu`
Status: implemented and measured on the Vercel preview on 02.12.2026; post published 02.12.2026. One item stays open: the cost of timer queries can't be measured on a laptop whose timer is unreliable.

## Problem

Post 6 showed that frames during the camera flight are slow: p50 around 25–43 ms on the author's laptop. It didn't show why. The frame time from post 6 is the gap between two `postRender` events, so it mixes JavaScript work and GPU work. WebGL calls return almost at once and the GPU does the real work later, so the JavaScript profiler sees only half of the frame. The fix for a CPU limit and for a GPU limit is completely different, and right now the app can't tell them apart. The draft for post 7 has placeholders for that reason.

## Outcome

After a run, a developer can tell whether slow frames on the route are CPU-bound or GPU-bound, without guessing. The result is numbers, not a verdict: the app measures, the reader decides using the rule written in the post. The numbers appear in three places:

- the Benchmark panel after Start: for each route step, CPU ms and GPU ms for both canvases, next to the existing columns;
- the exported JSON: the same numbers;
- the summary of a series of runs (the median over runs, as for the existing metrics), which is what goes into the post.

CPU time of a frame is render CPU time, not all main-thread work: the wall-clock time between Cesium's `preRender` and `postRender`, and the span around the overlay's render call, measured with `performance.now()`. The gap between frame time and max(CPU, GPU) is reported as work outside rendering.

The overlay renders on demand, so during a step it may draw only a few frames. Its columns are honest about that: the frame count is always shown, a percentile only when there are enough frames for it, and the JSON keeps every overlay frame's raw CPU and GPU time. This shows not only how expensive an overlay frame is but how rarely it draws, which links this post to 6a.

The resolution test is the main tool, because it works in every browser. GPU ms is a bonus where the GPU timer can be trusted. A timer can be present and still wrong: on the author's laptop (Chrome, ANGLE Metal, Intel Iris Plus) it returns about 0.003 ms for any amount of work. So every run starts with a calibration: a draw with known, growing work. If the measured GPU time doesn't grow with it, GPU timing counts as unreliable for that run and every GPU value is a dash.

A dash is never ambiguous: the JSON stores its reason next to the value (no frames, too few frames, GPU timing unavailable, GPU timer unreliable), and the panel shows the reason on hover. `?scale=<value>` sets the render resolution of the Cesium globe for a run, relative to how it renders today: Cesium renders at CSS pixels, so `?scale=2` means twice the CSS pixel resolution, and `?scale=1` is the same as no parameter. The overlay keeps its resolution (device pixels). The two canvases still have different pixel densities; the test looks at whether each canvas's time grows with the scale, not at one canvas against the other. So the resolution test (frame time and CPU time at 0.5, 1 and 2) gives the answer without a working GPU timer, on the same build: if frame time grows with the scale while CPU time stays flat, the globe is GPU-bound.

## Done when

- [x] From the panels of runs at `?scale=0.5`, `1` and `2`, someone who didn't write the code can say whether the route is CPU-bound or GPU-bound, using the rule in the post draft, even when every GPU value is a dash. Where the GPU timer is reliable, one run's CPU and GPU columns give the same answer. The panel shows numbers only, no "CPU-bound" / "GPU-bound" label.
- [x] Each Start begins with a GPU timer calibration in a hidden WebGL2 context, not in the app's two contexts (their GL state caches must not be disturbed): timed draws with a light and a heavy load. GPU timing is reliable when the heavy draw takes at least 0.5 ms and at least 5× the light one. Otherwise, the run conditions in the panel and the JSON say "GPU timer unreliable", and every GPU value of that run is a dash with that reason. The calibration result (the measured times) is saved in the JSON. The calibration doesn't draw anything visible on either canvas.
- [x] After a Start run, the Benchmark panel shows CPU ms and GPU ms (p50 and p95) per route step for the Cesium canvas and for the Three.js overlay, added to the existing columns, plus the time outside rendering (frame time minus max(CPU, GPU)). The existing columns keep their meaning.
- [x] The overlay's columns per step are: frames | CPU p50/p95 | GPU p50/p95. The frame count is always shown. With 0 frames every value is a dash; p50 is shown from 5 frames, p95 from 20 frames, otherwise a dash.
- [x] Every dash in the panel has a hover hint with its reason: no frames, too few frames, GPU timing unavailable, or GPU timer unreliable.
- [x] The exported JSON has the same per-step CPU and GPU values for both canvases. For the overlay it also keeps every frame's raw measurements per step as `[{ cpu, gpu }]`. Each missing value has its reason stored in a separate field, not encoded in the value.
  - The export was checked in code, tests and review, not by downloading a file during the preview runs.
- [x] The summary of a series of runs (N > 1, warm-up runs dropped as today) includes CPU and GPU per step and canvas, aggregated the same way as the existing metrics, in the panel and in the JSON.
- [x] When the GPU timer extension is unavailable, the GPU value is a dash in the panel and `null` in the JSON with the reason "GPU timing unavailable", with no console errors. A query result lost to the "disjoint" flag drops only that frame (F7); if too few frames are left, the reason is "too few frames". The run conditions say whether GPU timing was available.
- [x] `?scale=0.5`, `?scale=1` and `?scale=2` change the render resolution of the Cesium globe. The overlay canvas has the same drawing buffer size at every scale. The run conditions in the panel and the JSON show the scale used. Without `?scale` and with `?scale=1` the app renders exactly as it does today: the globe's drawing buffer size is the same as on the current prod build.
- [x] Unit tests cover reading `?scale` (missing, invalid and valid values), the time outside rendering, the overlay thresholds (0, 4, 5, 19 and 20 frames) with the dash reasons, the calibration decision (times that grow with the work pass; flat times like the laptop's 0.003 ms fail), and the GPU time summary, including results that arrive a few frames late and discarded disjoint results.
- [x] The benchmark is run on the Vercel preview of the PR with `?bench` at `?scale=0.5`, `1` and `2`, on the author's MacBook Pro 2020, in Chrome, as a series of runs. For each scale, from the series summary: CPU and GPU p50/p95 for both canvases (GPU is expected to be a dash with "GPU timer unreliable" on this laptop), frames drawn per step by each canvas, and route frame time p50/p95. The numbers, the calibration result, the Chrome version, the GPU renderer string, window size, DPR and refresh rate go into the post draft, with the conclusion from the resolution test: CPU-bound or GPU-bound at scale 1. The draft's honest part says that the timer extension can be present and still return wrong numbers, and how the calibration caught it. The draft says that the resolution test changes only the main globe, not the overlay, and that the scale is relative to the globe's default resolution (CSS pixels).
  - Measured 02.12.2026 on the preview, Chrome 150, 1440×778, DPR 2, 60 Hz, on battery, 5 runs (first one warm-up), flight 3 s. Calibration: unreliable, so every GPU value is a dash. Median over steps of frame p50 / p95 and globe CPU p50: scale 0.5 (720×389) 16.7 / 17.7 ms, CPU 2.2 ms, frames at the 60 Hz limit; scale 1 (1440×778) 23.8 / 27.1 ms, CPU 2.3 ms; scale 2 (2880×1556) 69.7 / 84.9 ms, CPU 2.6 ms. Conclusion: GPU-bound at scale 1. The overlay drew 1–3 frames per step, CPU p50 about 2.5 ms.
- [ ] GPU timing doesn't change the measured frame time beyond run-to-run noise: a run with timing on and one with `?gputimer=off` (or the A/B/A pattern from post 6a) give the same route p50/p95 within noise.
  - Measured A/B/A: 23.8 / 27.1 ms, 24.3 / 32.8 ms (`?gputimer=off`), 22.4 / 25.2 ms. The last run had a 1440×722 window (the browser window changed height), which fits a GPU-bound frame. Within noise, but on this laptop the calibration says unreliable, so no timer queries run in either mode: the comparison covers only the calibration, not the cost of the queries. Open until measured on a machine with a reliable timer.
- [x] `npm run lint`, `npx vitest run` and `npm run build` pass, and the `gates` CI check is green on the PR. The benchmark code stays in the lazily loaded chunk: a page opened without `?bench` doesn't download it.

## Affected areas

- `src/lib/benchmark/`: frame recording, step summaries and run conditions.
- The Cesium `Viewer` setup (render resolution) and the Three.js overlay `<Canvas>` (its WebGL context for GPU timing).
- `benchmarkSlice` and the Benchmark panel.
- The format of the result JSON export (`schemaVersion`).

## Constraints

- `?bench`, `?bench=auto`, `?flight=<seconds>`, `?msse=`, `?overlay=off`, `?glb=on` and `?render=always` keep working on prod.
- Existing export fields keep their names and meaning. Exports from posts 6 and 6a stay comparable.
- No new dependencies.
- No per-frame dispatch to Redux and no frame data in React state.
- GPU timing is active only during a benchmark run, not on a normal page open.
- Both canvases keep rendering on demand; GPU timing must not force extra frames.
- The default render resolution of both canvases doesn't change on prod. Cesium keeps rendering at CSS pixels and the overlay at device pixels.
- Cesium's measured span is `preRender` to `postRender`. In request render mode both fire only on frames that are actually drawn. The span holds the render passes and also the post-render updates and after-render callbacks (tile load events), so they count as render CPU time. Per-tick work before `preRender` (ray picks, preload passes) runs even on ticks that draw nothing and is outside the span. The app uses only `camera.pickEllipsoid`, which is math, not a GPU pick.
- The overlay is measured through public R3F API: a `useFrame` subscriber with a positive render priority takes over the render call and calls `gl.render` itself. In `frameloop="demand"` it runs only on frames that are drawn. No Three.js internals.
- Both canvases use WebGL2 contexts (Cesium 1.141 and three 0.185 request WebGL2), which `EXT_disjoint_timer_query_webgl2` needs. Each canvas has its own context and its own queries.
- CPU time is measured directly with `performance.now()` around the render span. It is never derived by subtracting GPU time from the frame delta.
- GLB tiles stay metadata-only and are never added to the Three.js scene.
- `?scale` accepts a number from 0.25 to 4; anything else gives 1, and the conditions line shows the scale actually used. It combines with every other parameter.
- `?gputimer=off` skips the calibration and all timer queries, for the on/off comparison.
- Time outside rendering is computed per globe frame and then summarized; it uses the globe only. When GPU time is missing it is frame time minus CPU time, marked as an upper bound (`render.globe.outside.basis: 'cpu-only'` in the JSON).
- A disjoint result drops only the frames whose queries were pending, not the whole step.
- With `?overlay=off` the overlay table stays and every value is a dash with the reason "overlay off".
- The series summary takes the median of per-run values for the globe and recomputes percentiles over the pooled raw frames of all measured runs for the overlay.
- The export is `schemaVersion` 4 and only adds fields.

## Out of scope

- Measurements on a weaker device and on a browser without the extension. The draft mentions both; this change only makes the panel handle a missing extension. The post text gets adjusted to the MacBook numbers, or the other devices are measured later as a Thursday note.
- Explaining the 9.4% idle tab CPU left over from post 6a.
- Changing the overlay's resolution with `?scale`. The resolution test covers the globe only; the overlay's CPU and GPU time are still measured, at its normal resolution.
- Making frames faster. This change measures where the time goes; fixes come later.
- Splitting the CPU time between Cesium and React: posts 7a–7c.
- GPU time from real users (RUM): post 17.
