# 06. Frame time during the camera flight

Post: `plans/posts/06-frame-time.md`
Branch: `post/06-frame-time`
Status: post published 30.11.2026. Measurements were taken on a local production build (`vite preview`), not on the Vercel preview; that item stays open.

## Problem

The map can load quickly and still stutter while the camera flies. The Benchmark panel measures load time, triangles and draw calls, but nothing about how long each frame takes. Average FPS would hide the stutter: 59 frames of 10 ms and one of 300 ms still look fine on average. Web Vitals don't see panning and zooming either, as the INP post showed. The draft for post 6 has placeholders instead of numbers because the app can't measure this yet.

## Outcome

A Start run in the Benchmark panel records the duration of every frame during the flight. It shows frame time p50, p95 and FPS per step, plus the worst frames with Long Animation Frames attribution (which script blocked the frame). The same data, along with the screen refresh rate, goes into the exported JSON, which now has a `schemaVersion`.

## Done when

- [x] After a Start run, the Benchmark panel shows frame time p50 and p95 (ms) and FPS for each route step.
- [x] The panel lists the worst frames of the run, each with its duration and the LoAF script attribution (source and duration) when the browser reports it.
- [x] In a browser without the Long Animation Frames API, frame time is still shown and the attribution list says it isn't available, with no console errors.
- [x] The exported JSON has `schemaVersion`, per-step frame time percentiles, the worst frames with attribution, and the measured refresh rate.
- [x] Existing export fields keep their names and meaning, so an export from before this change can be compared with a new one field by field. An export without `schemaVersion` counts as version 1.
- [x] Unit tests cover the percentile and slow-frame calculations, including the "59 × 10 ms + 1 × 300 ms" case: p50 stays near 10 ms while the worst frame is 300 ms.
- [ ] The benchmark is run on the Vercel preview with `?bench`, on the author's laptop, in Chrome at 1920×1080, in four setups: baseline, Three.js overlay off, GLB tiles off, both off. The p50 and p95 values from each setup are written into the post draft, together with the Chrome version and refresh rate.
- [x] `npm run lint`, `npx vitest run` and `npm run build` pass. The benchmark code stays in the lazily loaded chunk: a page opened without `?bench` doesn't download it.

## Affected areas

- `src/lib/benchmark/`: the run, the step results and the summaries.
- `benchmarkSlice` and the Benchmark panel.
- The format of the result JSON export.
- A way to turn off the Three.js overlay and GLB tile loading for a run.

## Constraints

- `?bench`, `?bench=auto` and `?flight=<seconds>` keep working on prod.
- Old exported results stay readable and comparable.
- No new dependencies.
- Frame recording must not add noticeable work per frame or push frame data through React state on every frame (see "Keep high-frequency data out of React state" in `CLAUDE.md`).
- GLB tiles stay metadata-only and are never added to the Three.js scene.

## Out of scope

- Render on demand (`requestRenderMode`, `frameloop="demand"`) and idle frames: post 6a.
- Splitting frame time into CPU and GPU time: post 7.
- React re-render profiling of the overlay: post 7a.
- Fixing the stutter found by the measurements. This change measures and reports it; fixes come in later posts.
- Frame time from real users (RUM): post 17.

## Open questions

- How should the overlay and GLB be turned off for a run: URL parameters, panel toggles or both? It has to be reproducible on the preview.
- How should the refresh rate be measured or recorded: estimated from frame deltas, or entered by hand?
- How many worst frames go in the panel list, and does "slow frame" use a fixed threshold (for example 50 ms, as in LoAF) or one relative to the refresh rate?
