# 07b. Letting a compiler do the memoization

Post: `plans/posts/07b-react-compiler.md`
Branch: `post/07b-react-compiler`

## Problem

Post 7a measured React during the camera route: 0.43% of flight time on the profiling build, 1471 commits in 48 flights, median commit 0.4 ms. It also found renders that are clearly not needed: `CameraPoseGauges` renders with the footer closed, `InfoTip` renders with unchanged props, and `StatRoot`, `StatLabel` and `StatValue` render 8418 times each. Nobody removed them, because doing it by hand means `memo`, `useMemo` and `useCallback` in many places.

The React Compiler skips a component that breaks the Rules of React, without an error. Known places, from the code and the spike below:

- `CesiumGlobe` calls `createLocalTilesProvider()` on every render as the argument of `useRef` and reads `localTilesRef.current` during render;
- `useDoomTarget` calls `setTarget` synchronously inside `useEffect`;
- `HoverCursor` in the overlay writes `gl.domElement.style.cursor` on a value returned from a hook (found by the spike).

## Outcome

The app builds with the React Compiler. A check in `npm run lint` and CI reports every component the compiler skips, so later changes can't quietly drop a component out of compilation. The same route, measured the same way as in post 7a, gives before and after numbers for React commits and React time, and the bundle size before and after. The post reports what the numbers show, including a small gain, which 7a's 0.43% makes the expected result.

## Done when

- [x] `npm run build`, `npm run build:profile` and `npm run dev` compile components with the React Compiler. React DevTools shows the "Memo ✨" badge on compiled components in the profiling build.
- [x] `npm run lint` fails when a component or hook in `src/` breaks a rule the compiler checks, and the `gates` CI check runs it. Shown by a temporary violation that makes it fail, then removed.
- [x] Every place the check reports on `main` is fixed in the code, or allowed explicitly in one place with a stated reason. The list of places with the reason for each is in the draft's notes.
- [x] `CesiumGlobe` no longer calls `createLocalTilesProvider()` on re-render: `react-hooks/refs` no longer reports it, and `npm run lint` keeps it that way. No test mounts the Cesium `Viewer`, and mocking enough of Cesium for it would test the mock (agreed with the author 05.12.2026).
- [x] The route is recorded before and after with the 7a method: profiling build served with `vite preview`, `?bench&flight=3`, the recorder script, 5 runs with the first one as warm-up, Benchmark panel commits left out. "Before" is the profiling build of `main` at the branch point. Both series are recorded in the same session on the same machine, window and power settings. The draft has commits per run, total React time, React's share, the median commit and the top 3 components by time and by renders, before and after.
- [x] The hover recording from 7a (6 tiles and moving away, "Active tiles in scene" on) is repeated before and after and gives the number of `CesiumGlobe` renders.
- [x] Initial JS size before and after from `npm run build` (gzip, per chunk), in the draft.
- [x] The draft's placeholders [N], [M], [K], [A], [B], [X], [Y], [Z], [P] are filled, or the sentences are rewritten to match the numbers.
- [x] `CLAUDE.md` and `docs/architecture.md` say how the compiler is set up and what the new check does. The "There is no ESLint" sentence in `CLAUDE.md` matches the result.
- [ ] `npm run lint`, `npx vitest run`, `npm run build` pass, and the `gates` CI check is green on the PR.

## Affected areas

- The Vite config (`vite.config.js`) for every mode: dev, build, profile, and Vitest, which reads the same config.
- `package.json`: dev dependencies and the `lint` script. CI `gates` already runs `npm run lint`, and so does the Stop hook, so the check reaches both without changing them.
- `CesiumGlobe`, `useDoomTarget`, `HoverCursor`.
- The Three.js overlay components in `src/three/`, which the compiler compiles too.
- Docs: `CLAUDE.md`, `docs/architecture.md`, `docs/performance.md` if a number there changes.

## Constraints

- New dev dependencies are expected. `@vitejs/plugin-react` 6.0.3 supports the compiler only through `reactCompilerPreset` with `@rolldown/plugin-babel`, `@babel/core` and `babel-plugin-react-compiler` (1.0.0) as peers, plus `@types/babel__core`. `@rolldown/plugin-babel` is 0.2.x, because `@vitejs/plugin-react` 6.0.3 accepts only `^0.1.7 || ^0.2.0` (0.3.2 fails with ERESOLVE), and the Babel packages are 7.x. The check adds its own. No new runtime dependency: `react/compiler-runtime` ships with React 19.
- TypeScript stays on 7. Checked 05.12.2026: `typescript-eslint` 8.74.0 and canary 8.74.1-alpha.11 require `typescript <6.1.0`, and issue #10940 (TS 7 support) is open. Support waits for TypeScript 7.1, which has no compiler API in 7.0; 7.1.1-rc came out on 04.12.2026. `@typescript-eslint/typescript-estree` 8.74.0 has an optional experimental `@typescript/native` peer for 7.1 builds, but still requires `typescript <6.1.0`, so it doesn't install next to 7.0.2.
- The check is permanent: part of `npm run lint` and CI, not a one-off run for the post (decided by the author 05.12.2026).
- `react-hooks/exhaustive-deps` stays on and `--max-warnings 0` makes warnings fail the check. The warning on `CesiumGlobe`'s mount effect is fixed by listing its dependencies, which are all stable, so the effect still runs once per mount.
- The check is ESLint 9 with `eslint-plugin-react-hooks` 7.1.1 and `@babel/eslint-parser` (`@babel/preset-typescript`, `@babel/preset-react`), which doesn't need the `typescript` package. It covers `src/` without test files; tests and `scripts/` aren't compiled for the app.
- `scripts/check-no-comments.mjs` bans comments in `src/`, so a place can't be allowed with an inline `// eslint-disable` comment. An allowed place is listed in the check's config, or uses a directive string such as `"use no memo"`, with the reason in the commit message.
- Prod URL parameters, the result JSON (`schemaVersion` 4) and the Benchmark panel stay as they are.
- The profiling build and the recorder from post 7a are reused without changing the method, so before and after are comparable.
- Behaviour stays the same: the same map, panels and counters on screen. Both canvases still render on demand.

## Performance

- Initial JS size: the compiler adds memo cache code to every compiled component. Checked by `npm run build` before and after.
- React commits and React time during the route: the point of the change. Checked by the 7a method before and after.
- Frame time p95 and time to loaded map: not expected to move, because React is 0.43% of flight time. One benchmark run against the latest baseline in `plans/bench/` confirms it.
- Tile requests, triangles and draw calls: none, the compiler doesn't touch Cesium or the overlay's geometry.

## Out of scope

- Moving high-frequency data out of React, or changing how often `useCameraPose` updates: post 7c.
- Hand-written `memo`, `useMemo` or `useCallback` to make up for components the compiler skips.
- Making frames faster. The GPU limit from post 7 stays.
- The Thursday note with the `useRef(createLocalTilesProvider())` code: written after the post, from this branch's diff.

## Spike results (05.12.2026)

In a scratch copy of `src/`, outside the project's `package.json`.

- ESLint with the babel parser and the `recommended` rules of `eslint-plugin-react-hooks` 7.1.1 ran over `src/` in 8.5 s cold (`npx`, MacBook Pro 2020). It found 3 errors: `CesiumGlobe` reads a ref during render (`react-hooks/refs`), `useDoomTarget` calls `setState` in an effect (`react-hooks/set-state-in-effect`), `HoverCursor` writes `gl.domElement.style.cursor` on a value from a hook (`react-hooks/immutability`). And 1 warning: `exhaustive-deps` on `CesiumGlobe`'s mount-once effect.
- `babel-plugin-react-compiler` 1.0.0 with a `logger` over the same files: 58 functions compiled, 2 skipped, `CesiumGlobe` and `HoverCursor`, with the same reasons as ESLint. `useDoomTarget` compiles: `set-state-in-effect` is advice about extra renders, not a reason to skip.
- So the ESLint check reports every function the compiler skips, plus one place it compiles. Option 3 (a logger script) would catch only the skips and needs custom code; option 2 (`@typescript/typescript6`) isn't needed.
- `TileTooltip` is neither skipped nor flagged: its `setPos` in `useLayoutEffect` after measuring the DOM passes.

After the fixes, the logger over the project: 60 functions compiled, 0 skipped. The overlay components compile and behave as before in the browser: tile groups draw, hover highlights a tile and sets the pointer cursor, the camera rig follows the globe. Vitest keeps the compiler: 18.65 s before, 18.57 s after.

## Measurements (06.12.2026)

Profiling builds of `main` at f922074 (before) and of this branch (after), recorded one after the other in one session: MacBook Pro 2020, battery, low power mode, Chrome 150, 1440×634, DPR 2, `?bench&flight=3`, 5 runs, the first one as warm-up. Raw recordings: `plans/bench/07b/before|after/`.

| Route, 4 counted runs (48 flights) | Before                                            | After                                                |
| ---------------------------------- | ------------------------------------------------- | ---------------------------------------------------- |
| Commits                            | 1341                                              | 1146                                                 |
| React time                         | 533 ms                                            | 320 ms                                               |
| React share of flight time         | 0.36%                                             | 0.22%                                                |
| Median commit                      | 0.4 ms                                            | 0.3 ms                                               |
| Component renders                  | 49 684                                            | 11 162                                               |
| Top by time                        | AppFooter 198, InfoTip 44, CameraPoseGauges 32 ms | AppFooter 169, CameraPoseGauges 23, FooterRoot 12 ms |
| Top by renders                     | StatRoot, StatLabel, StatValue 7788 each          | StatRoot 2469, StatValue 1924, AppFooter 1146        |
| Overlay commits (no times)         | 75                                                | 75                                                   |

Hover, 6 tiles and moving away: `CesiumGlobe` renders 7 times before and after, because the hovered tile it subscribes to changes. The work inside each render is gone: `createLocalTilesProvider()` no longer runs. React time for the recording 10.8 → 6.6 ms; each footer commit renders 4 components instead of 36.

Initial JS, gzip (`gzip -9` over `npm run build`): `index` 28 421 → 39 054 B (+10.6 KB, +37%), `react` 66 975 → 67 077 B, `three`, `cesium` and the runtime unchanged. All initial JS: 1 462 045 → 1 472 780 B (+0.7%).

The benchmark run against `plans/bench/` was skipped by the author's decision on 06.12.2026: React is under 0.4% of flight time, so frame time can't show the change.

## Open questions

- **[non-blocking · Author]** Code days are 08–09.12, the post goes out on 10.12. If the measurements aren't done by 09.12, the post moves, not the method.
