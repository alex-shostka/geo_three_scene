# 06a. Render on demand

Post: `plans/posts/06a-render-on-demand.md`
Branch: `post/06a-render-on-demand`
Status: implemented and measured on the Vercel preview on 01.12.2026 (PR #3). Deviations are noted under the items below.

## Problem

Most of the time the user looks at a map that doesn't move. Both canvases still draw a new frame on every display refresh: the Cesium globe and the Three.js overlay. On a laptop this costs battery, CPU and GPU for nothing. Nobody sees it, because a profile of a still map looks boring and the Benchmark panel only measures the camera flight. The draft for post 6a has placeholders because the app can't measure idle frames yet.

## Outcome

By default both canvases draw only when something on them changes, and the picture is never stale. The Benchmark panel measures how many frames each canvas draws while the camera stands still. `?render=always` brings back continuous rendering on the same build, so before and after can be compared.

## Done when

- [x] After a Start run, the Benchmark panel shows an idle step: frames per second for the Cesium canvas and for the Three.js overlay over a fixed period with a still camera and a settled tile queue. The same values are in the exported JSON.
- [x] With the default settings, both idle frame rates are close to zero. With `?render=always` they are close to the refresh rate. The run conditions show which mode was used.
  - Measured: 0.0 / 0.0 by default. With `?render=always` 39.5 fps on a 60 Hz screen: the tab is limited by the GPU, not by the screen.
- [x] Every place where the app changes a scene behind the library's back updates the screen without any extra camera movement. Each one is listed in the PR with the manual browser check that proves it. Candidates: the tile grid layer toggle, the hover entity on the globe, `CameraRig` refocusing on new tiles, tile meshes added and removed, overlay drag and resize, `OrbitControls` damping.
- [x] A Start run completes in both modes. Frame time p50 and p95 on the route stay within run-to-run noise between the modes.
  - Measured A/B/A: p50/p95 24.6/48.7, 33.1/51.1 (always), 29.6/57.5 ms. Two runs of the same mode differed as much as the modes, so the difference is within noise, but the noise is large on this laptop.
- [x] The benchmark is run on the Vercel preview of the PR with `?bench` and with `?bench&render=always`, on the author's MacBook Pro 2020, on battery, in Chrome. Recorded for each mode: idle frames per second for both canvases, tab CPU and GPU from Chrome's task manager over 30 s of idle, and route frame time p50/p95. The numbers, the Chrome version and the window size go into the post draft.
  - Deviations: the laptop was on the charger during the benchmark runs; Chrome's task manager on macOS shows no per-tab GPU load, and the GPU process row was not recorded, so GPU is left out of the post. Tab CPU: 19.9% always, 9.4% on demand.
- [x] Unit tests cover the idle frame rate calculation and the reading of `?render=always`.
- [x] `npm run lint`, `npx vitest run` and `npm run build` pass, and the `gates` CI check is green on the PR. The benchmark code stays in the lazily loaded chunk.

## Affected areas

- Cesium `Viewer` setup and the code that changes the Cesium scene directly (tile grid layer, hover entity).
- The Three.js overlay `<Canvas>` and the components that change its scene or camera (`CameraRig`, tile meshes, resize).
- `src/lib/benchmark/`, `benchmarkSlice` and the Benchmark panel: the idle step and the run conditions.
- The format of the result JSON export.

## Constraints

- `?bench`, `?bench=auto`, `?flight=<seconds>`, `?overlay=off` and `?glb=on` keep working on prod.
- Existing export fields keep their names and meaning. Exports from post 6 stay comparable.
- No new dependencies.
- No per-frame dispatch to Redux and no frame data in React state.
- GLB tiles stay metadata-only and are never added to the Three.js scene.

## Out of scope

- Splitting frame time into CPU and GPU time: post 7.
- React re-render profiling of the overlay: post 7a.
- Making each frame faster. This change only stops drawing frames that aren't needed.
- Battery or power numbers from real users (RUM): post 17.
- Automated end-to-end tests for stale pictures: post 15 (Playwright). Here they are checked by hand.

## Open questions

- How long is the idle period, and does it start only after the tile queue is quiet (`waitForQueueQuiet`)?
- Does anything in the Cesium scene depend on scene time (clock, lighting, atmosphere), so that `maximumRenderTimeChange` has to be set to something other than the default?
- Do the new export fields need a `schemaVersion` bump to 3, or is adding fields under new names enough?
- Does the refresh rate sampling from post 6 still work when the render loop is in request render mode?
