# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development

```bash
npm run dev              # start Vite dev server (http://localhost:5173)
npm test                 # Vitest in watch mode (npx vitest run for a single pass)
npm run typecheck        # tsc --noEmit
npm run lint             # typecheck + format:check + stylelint:check
npm run build            # production build into dist/
npm run format:check     # Prettier (npm run format to fix)
npm run stylelint:check  # Stylelint for style.css (npm run stylelint to fix)
npm run madge            # circular import check
npm run jscpd            # copy-paste detection in src/
npm run mutate           # Stryker mutation tests (currently scoped to ui/Settings)
```

A Claude Code Stop hook (`.claude/hooks/verify-on-stop.sh`) runs `npm run lint` and `npx vitest run` when `src/` or `package.json` has uncommitted changes and blocks finishing until both pass.

A Husky pre-commit hook runs lint-staged: Prettier on staged files, Stylelint on CSS, and `scripts/check-no-comments.mjs` on `src/`. There is no ESLint: `typescript-eslint` does not support TypeScript 7 yet.

## Stack

- **Vite** (Rolldown) — dev server and bundler; `vite.config.mjs` splits vendor chunks into `cesium`, `three` and `react`, and serves `/tiles` locally with simulated 404s
- **React 19** + **TypeScript 7** — application layer; strict mode plus `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`
- **React Three Fiber** / **@react-three/drei** — declarative Three.js scene
- **Three.js** — 3D rendering (via R3F) and `GLTFLoader` for GLB tile metadata
- **Cesium** — 3D globe / geospatial rendering (imperative, no React binding exists)
- **Redux Toolkit** + **react-redux** — application state
- **web-vitals**, **@vercel/analytics**, **@vercel/speed-insights** — page metrics (Vercel ones in production only)
- **js-dos `emulators`** — the Doom easter egg, loaded from `public/emulators` at runtime
- **Vitest** + **Testing Library** (jsdom) — unit and component tests; **Stryker** — mutation testing
- **Prettier** (sorted imports, sorted CSS declarations) and **Stylelint**

## Architecture

`index.html` mounts `src/main.tsx`, which creates the Redux store (`makeStore()`) and renders `src/App.tsx` inside `<Provider>` and a root `ErrorBoundary` (`AppFallback`, which also explains a missing WebGL). Cesium has no declarative React binding, so `src/cesium/CesiumGlobe.tsx` creates and owns the `Viewer` imperatively inside a `useEffect`; everything else is idiomatic React/R3F.

### State

Application state lives in a Redux Toolkit store (`src/store/`), built with `combineSlices`. Each slice declares its selectors in the `selectors` field, and components use the typed hooks from `src/store/hooks.ts` (`useAppSelector`, `useAppDispatch`, `useAppStore`):

- `settingsSlice` — the 7 side-panel toggles and their interdependent reset rules (turning off active tiles resets fly-to-tile; turning off GLB tiles resets GLB metadata).
- `tilesSlice` — error/active tile records in a `createEntityAdapter` collection (built from Cesium's `errorEvent` / `tileLoadProgressEvent`), the hovered tile and the camera-focus target. An `extraReducers` case clears an active-tile hover when active tiles are turned off.
- `uiSlice` — which panel is open (menu / analytics / network / benchmark), the tile-info-card content and the tooltip position/data.
- `benchmarkSlice` — the scene benchmark: time from page open to the first fully loaded map, plus the per-run step results of a Start run.
- `doomSlice` — Doom loading phase and progress; an `extraReducers` case resets it when the Doom toggle is turned off.

The live Cesium `Viewer` is deliberately kept out of Redux (it isn't serializable): `src/cesium/viewerStore.ts` holds it, `useViewer()` subscribes components via `useSyncExternalStore`, and `flyCameraToTile()` moves the camera. Cesium event handlers are registered once, so they read current state with `store.getState()` (via `useAppStore()`) instead of refs.

High-frequency data stays out of React on purpose: `useCameraPose` copies the camera pose at most every 100 ms, and active tiles are rebuilt only after the tile queue has been empty for `ACTIVE_TILES_SETTLE_MS` (`src/lib/onQueueSettled.ts`), because the queue drops to zero for a moment while the camera is moving.

React Context is used only inside compound UI components (`src/components/ui/*`, `src/components/Footer`), read with React 19 `use()` through a guard hook; application data goes through Redux.

### UI

Panels are built from the compound `Panel` component (`Panel.Trigger`, `Panel.Content`, `Panel.Section`). All panels stay mounted and a closed panel is only hidden with CSS and `inert`, so hooks like `useWebVitals` collect data from page load. `Panel.Content` wraps its children in an `ErrorBoundary` that shows `PanelError` with a Retry button, and `App.tsx` wraps each panel and the Three.js overlay in a boundary with a `null` fallback, so a failing panel never takes down the map. `InfoTip` renders its bubble through a portal into `document.body`.

### Benchmark

The Benchmark panel (`?bench` opens it, `?flight=<seconds>` sets the flight duration) measures time to a fully loaded map: the tile queue (`globe.tileLoadProgressEvent`) has to stay empty for a quiet period (`src/lib/benchmark/waitForQueueQuiet.ts`). The page-open load is measured automatically (`useInitialMapLoad`); Start flies a fixed camera route (`cameraRoute.ts`) N times, and `summarizeRuns.ts` drops warm-up runs and reports medians and spread. A run stops if the tab is hidden. Each step is a `performance.measure` on a custom "Benchmark" track in DevTools → Performance. `runLoadBenchmark` is loaded with `import()` only when Start is pressed.

### Three.js overlay

`src/three/ThreeOverlay.tsx` renders the small fixed-position `<Canvas>` (`TileGroup` → `ErrorTileMesh` / `ActiveTileMesh` per tile record, `CameraRig` to refocus on new tiles, `HoverCursor`, `LevelAxis`), which the user can drag and resize (`useDragMove`, `useCornerResize`). GLB tiles (`src/cesium/useGlbTiles.ts`) are loaded for metadata lookup only — they are intentionally never added to the Three.js scene.

### Doom

When the Doom toggle is on, `useDoomTarget` flies to a tile and `useDoomTile` boots the js-dos emulator (`src/lib/loadEmulators.ts`, bundle in `public/doom`) and paints its frames onto that tile on the globe as an image material; keyboard and mouse input go to the emulator.

### Tests

Tests sit next to the code (`*.test.ts(x)`): slice tests in `src/store/` go through a real store from `makeStore()` and assert via selectors; pure logic in `src/lib/` is tested directly; UI components are tested with Testing Library by role and accessible name.

## Code style

- Always use braced `if` blocks on separate lines — no `if (...) return ...;` one-liners.
- A blank line before and after every `if` block unless it's the first or last statement in its block.
- A blank line before `return` unless it's the first statement in its block.
- Name event parameters `event`, never `e` / `ev`.
- No comments in code: no `//` lines, no JSDoc, no comment-only blocks. Make the code explain itself through names; put explanations in the commit message or docs instead.
- Named exports only, no `export default`.
- Type-only imports use `import type` / `type` specifiers.
