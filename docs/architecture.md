# Architecture

## Stack

- **Vite** (Rolldown) — dev server and bundler; `vite.config.mjs` splits vendor chunks into `cesium`, `three` and `react`, and serves `/tiles` locally with simulated 404s
- **React Compiler** — memoizes components and hooks at build time, through `reactCompilerPreset` from `@vitejs/plugin-react` and `@rolldown/plugin-babel`, in every Vite mode including Vitest
- **React 19** + **TypeScript 7** — application layer; strict mode plus `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`
- **React Three Fiber** / **@react-three/drei** — declarative Three.js scene
- **Three.js** — 3D rendering (via R3F) and `GLTFLoader` for GLB tile metadata
- **Cesium** — 3D globe / geospatial rendering (imperative, no React binding exists)
- **Redux Toolkit** + **react-redux** — application state
- **web-vitals**, **@vercel/analytics**, **@vercel/speed-insights** — page metrics (Vercel ones in production only)
- **js-dos `emulators`** — the Doom easter egg, loaded from `public/emulators` at runtime
- **Vitest** + **Testing Library** (jsdom) — unit and component tests; **Stryker** — mutation testing
- **Prettier** (sorted imports, sorted CSS declarations), **Stylelint**, and **ESLint** with only the React Compiler rules of `eslint-plugin-react-hooks` (see below)

## Entry point

`index.html` mounts `src/main.tsx`, which creates the Redux store (`makeStore()`) and renders `src/App.tsx` inside `<Provider>` and a root `ErrorBoundary` (`AppFallback`, which also explains a missing WebGL). Cesium has no declarative React binding, so `src/cesium/CesiumGlobe.tsx` creates and owns the `Viewer` imperatively inside a `useEffect`; everything else is idiomatic React/R3F.

## State

Application state lives in a Redux Toolkit store (`src/store/`), built with `combineSlices`. Each slice declares its selectors in the `selectors` field, and components use the typed hooks from `src/store/hooks.ts` (`useAppSelector`, `useAppDispatch`, `useAppStore`):

- `settingsSlice` — the side-panel toggles and their interdependent reset rules (turning off active tiles resets fly-to-tile; turning off GLB tiles resets GLB metadata).
- `tilesSlice` — error/active tile records in a `createEntityAdapter` collection (built from Cesium's `errorEvent` / `tileLoadProgressEvent`), the hovered tile and the camera-focus target. An `extraReducers` case clears an active-tile hover when active tiles are turned off.
- `uiSlice` — which panel is open (menu / analytics / network / benchmark), the tile-info-card content and the tooltip position/data.
- `benchmarkSlice` — the scene benchmark: time from page open to the first fully loaded map, plus the per-run step results of a Start run.
- `doomSlice` — Doom loading phase and progress; an `extraReducers` case resets it when the Doom toggle is turned off.

The live Cesium `Viewer` is kept out of Redux (it isn't serializable): `src/cesium/viewerStore.ts` holds it, `useViewer()` subscribes components via `useSyncExternalStore`, and `flyCameraToTile()` moves the camera. Cesium event handlers are registered once, so they read current state with `store.getState()` (via `useAppStore()`) instead of refs.

High-frequency data stays out of React: `useCameraPose` copies the camera pose at most every 100 ms, and active tiles are rebuilt only after the tile queue has been empty for `ACTIVE_TILES_SETTLE_MS` (`src/lib/onQueueSettled.ts`), because the queue drops to zero for a moment while the camera is moving.

React Context is used only inside compound UI components (`src/components/ui/*`, `src/components/Footer`), read with React 19 `use()` through a guard hook; application data goes through Redux.

## UI

Panels are built from the compound `Panel` component (`Panel.Trigger`, `Panel.Content`, `Panel.Section`). All panels stay mounted and a closed panel is only hidden with CSS and `inert`, so hooks like `useWebVitals` collect data from page load. `Panel.Content` wraps its children in an `ErrorBoundary` that shows `PanelError` with a Retry button, and `App.tsx` wraps each panel and the Three.js overlay in a boundary with a `null` fallback, so a failing panel never takes down the map. `InfoTip` renders its bubble through a portal into `document.body`.

## Benchmark

The Benchmark panel (`?bench` opens it, `?flight=<seconds>` sets the flight duration) measures time to a fully loaded map: the tile queue (`globe.tileLoadProgressEvent`) has to stay empty for a quiet period (`src/lib/benchmark/waitForQueueQuiet.ts`). The page-open load is measured automatically (`useInitialMapLoad`); Start flies a fixed camera route (`cameraRoute.ts`) N times, and `summarizeRuns.ts` drops warm-up runs and reports medians and spread. A run stops if the tab is hidden. Each step is a `performance.measure` on a custom "Benchmark" track in DevTools → Performance. `runLoadBenchmark` is loaded with `import()` only when Start is pressed.

During each flight `recordFrames.ts` collects the time between Cesium `postRender` events, and `frameTimes.ts` turns it into frame time p50/p95/p99, the share of frames over 50 ms and the five worst frames per step. A frame is matched to the Long Animation Frames entry that overlaps it, which names the scripts that ran in it. Browsers without that API still get frame times, just without attribution. The refresh rate is estimated from `requestAnimationFrame` before the first run, with Cesium's render loop paused, so a slow map frame doesn't pass for a slow screen. `?overlay=off` doesn't mount the Three.js overlay and `?glb=on` turns GLB loading on at startup, so a run can be repeated with and without them. Both are recorded in the run conditions. After the route of each run, the benchmark waits for the tile queue to be quiet and counts the frames each canvas draws during `IDLE_SECONDS` with a still camera: `scene.postRender` events for the globe and the change in `renderer.info.render.frame` for the overlay. The panel shows them in "Camera still" (`BenchmarkIdleSection`), and the export carries them as `idle` (one entry per run, in the same order as `runs`) with the medians in `idleSummary`. The exported JSON carries `schemaVersion` (currently 4, which added render CPU/GPU times, `conditions.renderScale`, `globeBuffer`, `gpuTimerEnabled` and `gpuCalibration`; 3 added `conditions.renderMode` and `idle`; 2 added frame times; an export without it is version 1). New fields are added under new names, and existing fields keep their meaning.

The "CPU or GPU" section (`BenchmarkRenderSection`) splits each flight frame. Render CPU time is `performance.now()` from Cesium's `preRender` to `postRender` for the globe, and around `gl.render` for the overlay: `OverlayRenderTimer` subscribes to `useFrame` with priority 1, which makes R3F skip its own render call, and wraps the call in a recorder only while the benchmark sets one in `overlayFrameRecorderStore`. GPU time comes from `EXT_disjoint_timer_query_webgl2` (`gpuTimer.ts`); queries of both canvases are polled in the globe's `scene.preUpdate`, which fires on every tick without drawing, so late results arrive without extra frames. The timer can be present and still wrong (on ANGLE Metal with Intel Iris Plus it returns ~0.003 ms for any load), so each Start first runs `calibrateGpuTimer` in a hidden WebGL2 context, never in the app's contexts, whose GL state caches must not be disturbed. Unless the calibration says `reliable`, no queries are made and GPU values are dashes with a reason. `renderTimes.ts` turns frames into p50 (from 5 frames) and p95 (from 20), each missing value with its reason, and the globe's time outside rendering (frame time minus max(CPU, GPU), or minus CPU as an upper bound). `?scale=<k>` (0.25–4) sets the globe's `resolutionScale` relative to CSS pixels for the resolution test; the overlay is never scaled. `?gputimer=off` skips the calibration and all queries.

## React Compiler

The compiler skips a component or hook that breaks the Rules of React (reading a ref during render, mutating a value returned from a hook) and leaves it unmemoized without an error. `npm run eslint:check` reports those rules with warnings as errors, so a change can't drop a component out of compilation unnoticed. One exception is set in `eslint.config.mjs`: `useDoomTarget` sets its target in an effect after picking the centre tile from the Cesium camera, which is an external system. Calling the pick during render would let the compiler cache it, because `viewer` doesn't change. The compiler's own `logger` option lists every compiled and skipped function, which is how the check was compared with the compiler: every function the compiler skipped was also reported by the check.

## React profiling

The Vite mode `profile` (`npm run build:profile`, `preview:profile`, `dev:profile`) exists only for measuring React; the normal build doesn't change. The build aliases `react-dom/client` to `react-dom/profiling`, keeps component names and writes to `dist-profile/`. The dev server in this mode keeps React's development build.

In both, `scripts/react-profile/recordCommits.js` is put inline at the start of `<head>`, because `react-dom` looks for the DevTools hook as soon as its module loads. The recorder wraps the hook of the React DevTools extension, or creates a minimal one, and stores every commit with its render and effect times and the components that rendered. `reactCommits.download()` saves the recording and `scripts/react-profile/summarize.mjs` counts it: only commits during the flights (parsed from the tooltip of the Benchmark track entries), without the warm-up run and without commits of the Benchmark panel itself.

The numbers cover the DOM tree only. `@react-three/fiber` bundles its own reconciler, whose production version has no profiling code, so overlay commits are counted but have no times. The React component track in DevTools → Performance needs the React DevTools extension or any other hook on the page.

## Render on demand

Both canvases draw only when something changes: the Cesium `Viewer` uses `requestRenderMode` with `maximumRenderTimeChange: Infinity`, and the overlay `<Canvas>` uses `frameloop="demand"`. `?render=always` switches both back to drawing every frame, so the two modes can be compared on the same build; the run conditions record the mode. The libraries notice camera movement, tile loading and React prop changes on their own. Code that changes a scene directly has to ask for a frame itself: `viewer.scene.requestRender()` after changing an imagery layer, an entity or a primitive, and `invalidate()` from `useThree` after moving the Three.js camera or controls. The Doom tile asks for a frame on every emulator frame, so the globe draws continuously while it runs.

## Three.js overlay

`src/three/ThreeOverlay.tsx` renders the small fixed-position `<Canvas>` (`TileGroup` → `ErrorTileMesh` / `ActiveTileMesh` per tile record, `CameraRig` to refocus on new tiles, `HoverCursor`, `LevelAxis`), which the user can drag and resize (`useDragMove`, `useCornerResize`). Lines are drawn with `Polyline` (`<threeLine>`, registered with `extend`). GLB tiles (`src/cesium/useGlbTiles.ts`) are loaded for metadata lookup only and are never added to the Three.js scene.

## Doom

When the Doom toggle is on, `useDoomTarget` flies to a tile and `useDoomTile` boots the js-dos emulator (`src/lib/loadEmulators.ts`, bundle in `public/doom`) and paints its frames onto that tile on the globe as an image material; keyboard and mouse input go to the emulator.

## Tests

Tests sit next to the code (`*.test.ts(x)`): slice tests in `src/store/` go through a real store from `makeStore()` and assert via selectors; pure logic in `src/lib/` is tested directly; UI components are tested with Testing Library by role and accessible name.
