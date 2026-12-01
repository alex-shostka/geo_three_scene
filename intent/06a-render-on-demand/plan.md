# Plan: implement `intent/06a-render-on-demand/intent.md` (spec: `intent/06a-render-on-demand/spec.md`)

## Context

Post 6a (02.12) shows that the map draws ~60 frames a second while nothing moves. The intent and the accepted spec (R1–R10, scene changes S1–S10, flags F1–F5 accepted) ask for render on demand in both canvases, `?render=always` to compare on the same build, and an idle step in the benchmark (panel + JSON, `schemaVersion` 3). Branch `post/06a-render-on-demand`, PR #3, preview `https://geo-three-scene-git-post-06a-render-on-demand-ash-burda.vercel.app`.

Step 0 after approval: copy this plan to `intent/06a-render-on-demand/plan.md` and commit it (`add plan for render on demand`).

## Commits (each one keeps the gates green)

### 1. Render mode switch (R1, R2, R3)

- `src/lib/benchmark/benchmarkConfig.ts`: `RENDER_MODE = { DEMAND: 'demand', ALWAYS: 'always' }`, type `RenderMode`, `readRenderMode(search)` (only `render=always` gives `'always'`), `BENCHMARK_SCHEMA_VERSION = 3`, `IDLE_SECONDS = 5`. Tests in `benchmarkConfig.test.ts` (R10).
- `src/cesium/CesiumGlobe.tsx`: module-level `RENDER_MODE_AT_START = readRenderMode(window.location.search)` (same pattern as `OVERLAY_ENABLED` in `App.tsx`); `Viewer` options `requestRenderMode: mode === 'demand'`, `maximumRenderTimeChange: Infinity`.
- `src/three/ThreeOverlay.tsx`: `<Canvas frameloop={mode === 'demand' ? 'demand' : 'always'}>`.

### 2. Explicit redraws for app-made scene changes (R4, S1–S7)

- S1 tile grid effect, S2 hover entity add/remove, S3 GLB hover outline changes (only when it changes; the handler already returns early for the same tile): `viewer.scene.requestRender()` after the change in `CesiumGlobe.tsx`.
- S4 `useDoomTile.ts`: `viewer.scene.requestRender()` after the entity is added and at the end of each `onFrame` (F1).
- S6 `tileWireframe.ts`: `requestRender()` after `labels` are rebuilt inside `updateLabels` (no loop: the next `postRender` sees the same keys and returns) and after `primitives.add(labels)`. S5 already calls it.
- S7 `CameraRig.tsx`: `const invalidate = useThree((state) => state.invalidate)`; call it after `controls.update()` in both effects.
- S8–S10: no code; checked in the browser.
- No unit tests: these are browser-only effects (CLAUDE.md allows a manual check; listed in the PR with the check for each).

### 3. Idle measurement in the benchmark (R5, R9, R10)

- New pure `src/lib/benchmark/idleFrames.ts`: `IdleFrames { seconds, mapFps, overlayFps: number | null }`, `toIdleFrames({ mapFrames, overlayFrames, elapsedMs })` → fps rounded to 0.1; `summarizeIdle(idle, warmupRuns)` → medians via `quantile` from `quantile.ts`. Tests in `idleFrames.test.ts`: 0 frames → 0 fps, 300 frames in 5 s → 60, no overlay → `null`, warm-up skipped in the median.
- `src/lib/benchmark/runLoadBenchmark.ts`: after the last step of `flyRoute`, `measureIdle(viewer, signal)`: `waitForMapLoaded`, then count `scene.postRender` events and the delta of `getOverlayRenderer()?.info.render.frame` over `IDLE_SECONDS` (abortable timer, listener removed in `finally`). `performance.measure('Run N · idle', …)` on the Benchmark track. New option `onIdle(idle)`.
- Refresh-rate sampling stays as is (it pauses Cesium's loop and uses rAF directly).

### 4. Slice, panel, export (R6, R7, R8)

- `src/store/benchmarkSlice.ts`: `RunConditions.renderMode: RenderMode`; state `idle: IdleFrames[]` (reset on pending), action `benchmarkIdleMeasured`, selectors `selectIdleRuns`, `selectIdleSummary` (`createSelector`, warm-up skipped). Tests in `benchmarkSlice.test.ts` through `makeStore()`.
- New `src/components/BenchmarkIdleSection.tsx` (keeps `BenchmarkPanel.tsx`, already 424 lines, from growing): `Panel.Section title="Camera still"`, `StatsTable` with Run / Globe, fps / Overlay, fps, the warm-up row greyed like the other tables, a Median row, and the note from the spec. `—` for a missing overlay.
- `BenchmarkPanel.tsx`: `currentConditions` adds `renderMode: readRenderMode(window.location.search)`; the conditions line adds ` · render always`; the export adds `idle` (per run) and `idleSummary`; `schemaVersion` comes from the constant (3).
- `docs/architecture.md`, Benchmark section: render on demand, `?render=always`, the idle step, `schemaVersion` 3, and the rule "a direct scene change must call `scene.requestRender()` / `invalidate()`". Also add that rule to "Decisions that are easy to break" in `CLAUDE.md` (it is easy to break and no test catches it).

## Verification (stage 4 of the cycle)

1. `.claude/skills/verify-change/check.sh main`: lint, tests, build, madge, jscpd; `dist` still has `runLoadBenchmark` in its own chunk.
2. `verify-change` starts `reviewer` and `browser-verifier` in parallel. The browser check:
   - default mode: idle globe ≈ 0 fps and overlay ≈ 0 fps in the panel after a 2-run Start;
   - `?render=always`: both near the refresh rate, conditions say "render always";
   - S1–S10 by hand: tile grid toggle, hover a tile in the overlay (yellow rectangle on/off), GLB hover outline, triangle grid labels, overlay refocus after a flight, overlay resize and damping, Doom tile video moves;
   - `?overlay=off`: overlay column shows `—`; exported JSON has `schemaVersion: 3`, `conditions.renderMode`, `idle`; console clean.
3. Push → CI `gates` on PR #3 → AI review (stage 5).
4. On the Vercel preview (stage 5.3, by the author): `?bench` and `?bench&render=always`, MacBook Pro 2020 on battery, mouse off the map (F5), 30 s idle CPU/GPU in Chrome's task manager, route frame time p50/p95. Numbers go into `plans/posts/06a-render-on-demand.md`; then every Done-when item in the intent is ticked or rewritten before merge.
