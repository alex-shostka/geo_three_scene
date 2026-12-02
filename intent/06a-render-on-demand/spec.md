# 06a. Render on demand: spec

Intent: `intent/06a-render-on-demand/intent.md`
Status: accepted by the product owner on 01.12.2026. F1–F5 accepted as proposed.

## Requirements

- **R1.** By default the Cesium globe uses request render mode: it draws a frame only when the camera moves, tiles load, the scene changes or the app asks for a frame.
- **R2.** By default the Three.js overlay draws a frame only when its scene, camera or size changes.
- **R3.** `?render=always` turns both canvases back to continuous rendering on the same build. Any other value, or no parameter, means render on demand.
- **R4.** Every scene change the app makes behind the library's back asks for a new frame, so the screen is never stale. The list is in "Scene changes made by the app" below.
- **R5.** After the camera route of each run, the benchmark waits until the tile queue is quiet and then counts the frames each canvas draws during a fixed idle period with a still camera. It reports frames per second for the globe and for the overlay. The overlay value is empty when the overlay isn't mounted (`?overlay=off`).
- **R6.** The Benchmark panel shows the idle frame rates per run and their median over the measured runs.
- **R7.** The run conditions record the render mode, and the panel's conditions line shows it.
- **R8.** The exported JSON contains the render mode and the idle frame rates per run. Existing fields keep their names and meaning.
- **R9.** A Start run completes in both modes. Frame time during the flight is recorded as before.
- **R10.** Unit tests cover reading `?render=always` and the idle frame rate calculation.

## Design

### Where the frames come from

Both canvases are driven by their library's own render loop. Cesium's `Viewer` runs a `requestAnimationFrame` loop. In request render mode the loop keeps running, but `scene.render` only draws when a render was requested or the library saw a change. React Three Fiber does the same with `frameloop="demand"`: it draws when `invalidate()` was called. React prop changes on R3F objects call `invalidate()` automatically. Direct changes to Three.js objects don't.

So there are three sources of frames after the change:

1. Changes the library sees by itself: Cesium camera movement, tile and imagery loading. R3F prop changes, mounting and unmounting meshes, and `OrbitControls` events (drei calls `invalidate()` on every `change` event, including damping).
2. Changes the app makes directly. These need an explicit `scene.requestRender()` or `invalidate()` (R4).
3. Things that change every frame by nature: the Doom tile video. It has to keep asking for frames while it runs.

### Render mode switch

`benchmarkConfig.ts` gets `readRenderMode(search)`, which returns `'demand'` or `'always'`, in the same style as `readOverlayEnabled` and `readGlbTiles`. `CesiumGlobe` passes `requestRenderMode` and `maximumRenderTimeChange: Infinity` to the `Viewer` when the mode is `'demand'`. `ThreeOverlay` passes `frameloop="demand"` or `"always"` to `<Canvas>`. The mode is read once at startup. It's a page setting, not something to toggle at runtime.

### Scene changes made by the app (R4)

The list comes from reading the code. During the browser check, each item is confirmed by hand.

| #   | Where                                                                        | What changes                                                                   | Seen by the library?                                               | Needed                                                     |
| --- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| S1  | `CesiumGlobe`, tile grid setting                                             | imagery layer added or `show` toggled                                          | not reliably                                                       | `requestRender()` after the change                         |
| S2  | `CesiumGlobe`, hovered tile from the overlay                                 | yellow rectangle entity added or removed                                       | entity changes are processed in the next rendered frame only       | `requestRender()` after add and remove                     |
| S3  | `CesiumGlobe`, GLB hover on mousemove                                        | cyan outline: positions and `show`                                             | same as S2                                                         | `requestRender()` when the outline changes                 |
| S4  | `useDoomTile`                                                                | entity added, video texture changes 30 times a second                          | no                                                                 | `requestRender()` on each emulator frame while Doom runs   |
| S5  | `tileWireframe`, wireframe toggle                                            | debug flag                                                                     | no                                                                 | already calls `requestRender()`                            |
| S6  | `tileWireframe`, triangle grid labels                                        | label collection added or removed, labels updated in `postRender`              | no                                                                 | `requestRender()` after adding and removing the collection |
| S7  | `CameraRig`, new focus bounds                                                | `controls.target` and `camera.position` set directly, then `controls.update()` | `update()` fires `change` only if the camera moved; not guaranteed | `invalidate()` after the change                            |
| S8  | `useCornerResize` → R3F `setSize`                                            | canvas size                                                                    | yes, R3F redraws on resize                                         | check only                                                 |
| S9  | Tile meshes, hover highlight, level axis                                     | React props                                                                    | yes                                                                | check only                                                 |
| S10 | Camera `flyTo` / `setView` (map controls, analytics, Doom target, benchmark) | Cesium camera                                                                  | yes                                                                | check only                                                 |

Drag-moving the overlay and the hover cursor change only CSS, so they need no frame.

### Idle measurement (R5)

After the last route step of a run, the benchmark waits for the tile queue to be quiet, as it does for every step. Then it counts frames for `IDLE_SECONDS` (proposal: 5 s):

- Globe: the number of `scene.postRender` events in the window. In request render mode `postRender` fires only for frames that were really drawn.
- Overlay: the difference in `renderer.info.render.frame` of the overlay renderer (`overlayRendererStore`) between the start and the end of the window. Three.js increments this counter on every `render` call. This adds no per-frame hook and no React state.

Frames per second = frames / seconds, rounded to one decimal. A pure function computes it from the two counters and the window length, and that function gets the unit tests (R10).

The idle window is a separate `performance.measure` on the Benchmark track ("Run N · idle"), so it shows up in DevTools next to the steps.

### Panel (R6, R7)

A new section "Camera still" under "Camera flight":

| Run    | Globe, fps | Overlay, fps |
| ------ | ---------- | ------------ |
| 2      | 0.4        | 0            |
| …      | …          | …            |
| Median | 0.4        | 0            |

The warm-up run is shown greyed out and isn't counted, as in the other tables. A short note under the table: "Frames drawn per second while nothing moves. Near 0 means the map draws only on change; near the screen's refresh rate means it draws all the time." The conditions line adds "· render always" when that mode is on. Nothing is added in the default mode, the same rule as "overlay off".

### Export (R8)

- `conditions.renderMode`: `'demand'` or `'always'`.
- Per run: `idle: { seconds, mapFps, overlayFps }`, where `overlayFps` is `null` without the overlay.
- `schemaVersion` becomes 3 (see flag F3).

## How the constraints are met

| Constraint from the intent                                                 | How                                                                                                                |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `?bench`, `?bench=auto`, `?flight`, `?overlay=off`, `?glb=on` keep working | The new parameter is independent. The idle step runs inside the existing run flow, and `?bench=auto` gets it too.  |
| Existing export fields keep their meaning                                  | Only new fields are added. Frame time is still recorded during the flight only, so post 6 numbers stay comparable. |
| No new dependencies                                                        | Both modes are built into Cesium and R3F.                                                                          |
| No per-frame dispatch or frame data in React state                         | Idle counters live inside `runLoadBenchmark`. Only the final numbers reach the slice once per run.                 |
| GLB tiles stay metadata-only                                               | Not touched.                                                                                                       |

## Answers to the intent's open questions

- **Idle period and start.** It starts after `waitForQueueQuiet`, like the end of every step, and lasts 5 s per run (proposal, F2). The 30 s CPU/GPU reading from Chrome's task manager stays a manual step on the preview, as the intent says.
- **`maximumRenderTimeChange`.** Nothing in the scene animates with scene time: no clock-driven entities, and the `Viewer` is created without the animation widget or a running clock. The spec sets `maximumRenderTimeChange: Infinity`, so time alone never triggers a frame. An idle globe rate near 0 confirms it. If the browser check shows lighting or atmosphere frozen in a wrong state, this answer is wrong and goes back to the spec.
- **`schemaVersion`.** Bump to 3. See F3.
- **Refresh rate sampling.** It still works. It pauses Cesium's loop and samples `requestAnimationFrame` directly, and that doesn't depend on the render mode. The browser check confirms it shows the real refresh rate in both modes.

## Flags for the product owner

- **F1. The Doom tile has to keep drawing while it runs.** It shows emulator video on a globe tile. In request render mode the picture would freeze. The spec asks for a frame on every emulator frame (S4), so while Doom plays, the globe draws about 30 frames a second. It's honest behaviour, and it's also a nice detail for the post. Accept, or leave Doom out of scope and freeze it?
- **F2. The idle window is 5 s per run.** With 5 runs, a Start run gets about 25 s longer. A shorter window gives noisier numbers. A longer one makes the run slow.
- **F3. `schemaVersion` 3.** The rule in `docs/architecture.md` allows adding fields without a bump. A bump makes it easy to tell an export with idle data from one without, at no cost to old exports. Accept the bump, or stay on 2?
- **F4. Stale pictures are checked by hand.** S1–S10 come from reading the code, and each one is checked once in the browser. A place missed both in the code and by clicking would show an old picture in prod. Automated checks come with Playwright in post 15. Accept this risk for now?
- **F5. The mouse has to stay off the map during the idle window.** With render on demand, hovering over the globe with GLB metadata on, or over the overlay, legitimately draws frames. The benchmark doesn't move the mouse. The manual instructions for the preview measurement will say so.

## Changes during build

Recorded after the plan was committed, from the review in stage 4.

- **Warm-up row.** The other tables have no per-run rows to copy a grey style from. The warm-up run is labelled "1 · warm-up" instead and is left out of the median.
- **Export shape.** `idle` is a top-level array with one entry per run, in the same order as `runs`, not a field inside each run. `runs` is a list of step arrays and has no per-run object to hold it. The export also carries `idleSummary` with the medians, the same way `steps` carries the step summaries.
- **S4 also covers turning Doom off.** Removing the entity asks for a frame too, or the last emulator frame stays on the tile.
