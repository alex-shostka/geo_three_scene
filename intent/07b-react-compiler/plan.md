# Plan: implement `intent/07b-react-compiler/intent.md`

## Context

Post 7a found React at 0.43% of flight time, with renders that aren't needed. Post 7b turns on the React Compiler and measures the difference with the 7a method. The spike chose the permanent check: ESLint 9 with `eslint-plugin-react-hooks` 7.1.1 and `@babel/eslint-parser`, without the `typescript` package. It reports both functions the compiler skips (`CesiumGlobe`, `HoverCursor`) and one more place (`useDoomTarget`). No spec: no UI and no export format change.

"Before" numbers are taken first, on this branch before any change, which is `main` at the branch point. Changes stay uncommitted for review; commit messages are suggested per step. No push.

## Steps

### 1. Baseline, before any change

- `npm run build`: save the chunk names and gzip sizes of `dist/assets` in the scratchpad.
- `npx vitest run`: note the duration, for the Vitest decision in step 3.
- `npm run build:profile` and `npm run preview:profile`. Record the route with the 7a recorder and summary script: `?bench&flight=3`, 5 runs, first one warm-up, Benchmark panel commits left out. Then the hover recording: "Active tiles in scene" on, 6 tiles and moving away, summary with `--all`.
- One benchmark run with the `run-benchmark` skill against the latest baseline in `plans/bench/`.
- Before recording, the author confirms the window, power and DPR setup. The same setup is used in step 6. Raw JSON goes to `plans/bench/07b/before/`.

### 2. The check: ESLint

- Dev dependencies: `eslint@^9`, `eslint-plugin-react-hooks@7.1.1`, `@babel/eslint-parser`, `@babel/preset-typescript`, `@babel/preset-react`. `@babel/core` comes in step 3.
- `eslint.config.mjs` at the root, as in the spike: `src/**/*.{ts,tsx}` without `*.test.*`, the babel parser with both presets and `configFile: false`, `reactHooks.configs.recommended.rules`.
- `package.json`: `eslint:check` is `eslint src --max-warnings 0 --cache --cache-location node_modules/.cache/eslint/`, added to the end of `lint`. `--max-warnings 0` makes the `exhaustive-deps` warning fail the check too.
- Run it: it should report the 3 errors and 1 warning from the spike. Fixed in step 4.

### 3. The compiler in Vite

- Dev dependencies: `@rolldown/plugin-babel`, `@babel/core`, `babel-plugin-react-compiler@1.0.0`, `@types/babel__core`.
- `vite.config.mjs`: `babel({ presets: [reactCompilerPreset()] })` after `react()` in `baseConfig.plugins`. The profile mode merges into `baseConfig`, so it gets the compiler too.
- Vitest uses the same config. Keep the compiler in tests, because tests should check what ships, unless `npx vitest run` gets more than 30% slower than in step 1. In that case the compiler is left out when `process.env.VITEST` is set, and the reason goes in the commit message.
- Check: `npm run build` passes, and `dist/assets` contains `react/compiler-runtime` code (`useMemoCache` or `c(` from `react/compiler-runtime`).

### 4. Fix what the check reports

Each fix is checked by the ESLint run and by the test or browser check named here.

- `CesiumGlobe`: `const [localTiles] = useState(createLocalTilesProvider)` instead of `useRef(createLocalTilesProvider())` and `.current` during render. Add the missing dependencies to the mount effect: `dispatch`, `store`, `loadGlbForViewport`, `loadedGlbsRef`, `localTiles`. All of them are stable for the component's life: `localTiles` comes from `useState`, so `loadGlbForViewport`'s `useCallback` never changes, and `dispatch`, `store` and the ref are stable. The effect still runs once per mount. Checked in the browser: the viewer is created once, and Strict Mode in dev mounts it twice as before.
- `useDoomTarget`: no `setTarget(null)` in the effect. Reset during render when `playDoom` changes, with the previous value kept in state (React's "adjust state when a prop changes" pattern, which the compiler allows when the call is conditional). Picking the target and `flyTo` stay in the effect. If ESLint also flags `setTarget(bounds)` there, the same check decides the shape. A new `useDoomTarget.test.ts` comes first and passes on the current code: Doom on picks a target, Doom off returns `null`, Doom on again picks a new target instead of the old one. It goes through a real store from `makeStore()`, with `pickRenderedTile` mocked.
- `HoverCursor`: read `useThree((state) => state.get)` and set `get().gl.domElement.style.cursor` inside the effect, so no value returned from a hook is mutated. Checked in the browser: the cursor turns into a pointer over an overlay tile and back.
- Run ESLint with a temporary violation (a ref read during render in any component) to show that `npm run lint` fails, then remove it.

### 5. Overlay and app check in the browser

- `npm run dev` and the production preview: the map, the panels and the overlay draw as before, the console is clean. Overlay: tile groups appear, hover highlights a tile, the camera rig follows the globe camera.
- The author checks the "Memo ✨" badge in React DevTools on the profiling build: `AppFooter`, `CesiumGlobe` and the overlay components are compiled.
- The compiler logger from the spike, run once more over the project: 0 skipped functions. Result in the intent's spike section.

### 6. After numbers

- The same as step 1, in the same session and setup: build sizes, route, hover recording, one benchmark run. Raw JSON goes to `plans/bench/07b/after/`.
- A before/after table in the intent's Measurements section.

### 7. Docs and draft

- `CLAUDE.md`: in Commands, `npm run lint` also runs ESLint with the compiler's rules. Replace "There is no ESLint…" with what is there now and why the babel parser: `typescript-eslint` doesn't support TS 7.
- `docs/architecture.md`: the compiler in the Vite config, the ESLint check, and how to list skipped functions.
- `docs/performance.md`: the row about memoization, if the numbers change what it says.
- Draft `plans/posts/07b-react-compiler.md`: fill [N], [M], [K], [A], [B], [X], [Y], [Z], [P] or rewrite the sentences to match the numbers. The draft says "the linter found [N] places, and one of them was a real bug": the spike found 3, and `HoverCursor` is new. Conditions line as in 7a.

### 8. Verify

- The `verify-change` skill: lint, tests, build, madge, jscpd, the reviewer subagent, the browser check.
- Check off "Done when" in the intent.

## Change to the intent for approval

"Done when" asks for a test that shows one `createLocalTilesProvider()` call per mount. No test in the project mounts the Cesium `Viewer`, and mocking enough of Cesium for `CesiumGlobe` would be a large test of the mock. Proposal: replace it with "`react-hooks/refs` no longer reports `CesiumGlobe`, and `npm run lint` keeps it that way". The hover recording in step 6 shows the effect: fewer `CesiumGlobe` renders do no work.

## Commits (suggested)

1. `add intent and plan for post 7b`
2. `add eslint with react compiler rules` (steps 2 and 4 together, because the check fails until the fixes are in)
3. `build with the react compiler`
4. `record react compiler measurements and update docs`
