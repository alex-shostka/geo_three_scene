# 07a. How much of the flight is React

Post: `plans/posts/07a-react-profiler.md`
Branch: `post/07a-react-profiler`

## Problem

Post 7 showed that the camera route is GPU-bound at scale 1 on the author's laptop: frame p50 23.8 ms, globe CPU p50 2.3 ms. It didn't show what React does during the same flight. The panels, the footer and the globe component are React, and some of them re-render while the camera moves. From the code, `AppFooter` re-renders up to 10 times a second (`useCameraPose` updates every 100 ms), and `CesiumGlobe` re-renders when a tile in the overlay is hovered. Nobody has published numbers for either.

The existing builds can't measure it properly. The production build has no profiling code. The dev build has it, but runs extra checks and inflates the numbers. The draft for post 7a has placeholders for that reason.

## Outcome

A developer can build the app with production React plus profiling, fly the benchmark route and see which components re-rendered, how often, how long they took and why. The result answers one question: the frame is limited by the GPU, so how much of the remaining CPU work is React, and which renders are wasted? React is expected to be small. If the numbers say otherwise, the post follows the numbers.

React's share is total React time during the flights divided by total flight time. It is an average that includes the frames without React work. It covers the DOM tree only (panels, footer, globe component), not the components inside the Three.js overlay. Next to it stands the median cost of one commit. React time of a commit is render time plus layout effects plus passive effects, as React reports them, in both the profiling and the dev build.

## Done when

- [x] One npm command makes the profiling build, and the README or `docs/` says how to run it and record a profile. React DevTools → Profiler records on that build; on `npm run build` it says that profiling is not supported.
- [x] Component names in the profile are readable (`AppFooter`, not a minified letter).
- [x] `npm run build` is unchanged: it contains `react-dom-client.production.js`, not the profiling file, and the chunk sizes are the same as on `main`.
- [x] The route is recorded on the profiling build, served locally with `vite preview`, with `?bench&flight=3`, by the recorder script, with the mouse away from the overlay and no DevTools recording running. From the flights only, the draft has: the number of commits, total React time, React's share of flight time, the median commit time, the top 3 components by time and by number of renders, and the reason for the `AppFooter` renders. The reason is confirmed in a separate React DevTools → Profiler recording with "Record why each component rendered while profiling" on.
- [x] A separate short recording with hovers over overlay tiles shows how many times `CesiumGlobe` rendered per hover. The route has no hover, so this number is never mixed with the route numbers.
- [x] The same route is recorded on the dev build. The draft has the ratio dev / profiling for total React time, counted for the DOM root only in both: dev also times the overlay's root, and that time is left out.
- [x] A Chrome Performance recording of the profiling build shows the React tracks next to the Benchmark track. A screenshot of it, or of a Profiler flamegraph with `AppFooter`, is the post's picture.
- [x] The draft states the conditions: profiling build served locally, Chrome version, React DevTools version, laptop, window size, DPR, refresh rate, flight 3 s, 5 runs (the first one is warm-up and not counted). It says openly that the numbers are not from prod and why, and that React's share covers the DOM tree only, without the overlay's components.
- [x] The style rule in `plans/posts/README.md` allows numbers from a local profiling build when the prod build has no profiling code and the post says so.
- [x] The draft's framing matches post 7: the route is GPU-bound. The sentence "when the CPU is the limit" is gone.
- [ ] `npm run lint`, `npx vitest run` and `npm run build` pass, and the `gates` CI check is green on the PR.

## Affected areas

- The Vite config and the npm scripts (a separate build mode).
- A recorder script outside `src/`.
- Documentation of the commands.
- The draft of post 7a and, if its "about 10 times a second" isn't confirmed, the short note `07a-thu-highlight-updates.md`.

## Constraints

- What Vercel deploys doesn't change: no profiling code, no size change.
- No new dependencies. React DevTools is a browser extension, not a package.
- No measuring code inside the app: no `<Profiler>` component, no new Benchmark panel columns, no change to the export (`schemaVersion` stays 4).
- The route numbers come from a small recorder script that reads React's commit data through the DevTools hook. It lives outside `src/` and is added only to the profiling and dev pages used for measuring. React DevTools gives the picture and the render reasons, not the numbers.
- React DevTools is installed in the Chrome profile used for measuring (checked 03.12.2026). Its hook on `window` can't be replaced, but `onCommitFiberRoot` on it is writable, so the recorder wraps the existing hook. The spike's recorder replaced the hook and can't be reused as is.
- All URL parameters keep working on prod and in the profiling build.
- Only `react-dom/client` (one import, in `src/main.tsx`) has to change to `react-dom/profiling`, which exports the same `createRoot`. Checked in react-dom 19.2.7. `createPortal` from `react-dom` stays as it is.
- The Three.js overlay has its own React renderer: `@react-three/fiber` 9.6.1 bundles its own reconciler, and its production version has no profiling code. The `react-dom` alias doesn't change that, so overlay components have no timings in the profiling build.
- The React tracks need no extra code, but the component track has data only when React DevTools is installed or a `<Profiler>` is mounted: without them, React doesn't turn on profile mode for the root. The recording is made with the extension installed.
- A Benchmark track entry covers the flight and the wait for tiles after it. The flight is only its first part, until the camera arrives. React time is counted in that part.
- The Benchmark panel commits once per finished step, and that commit lands at the start of the next flight (11 of them in a 12-step run). Commits that render the Benchmark panel are counted separately and left out of the share.
- `performance.now()` has a 0.1 ms step on this page (not cross-origin isolated), and most components take less than that. Per-component times are sums over many renders, never single renders.
- The dev server answers missing tiles with a transparent PNG, while `vite preview` doesn't, so the two builds have different numbers of error tiles and of commits caused by them. The dev / profiling ratio is also given for the median commit, which depends less on that.
- The Profiler has an overhead. Frame times measured while it records are not compared with post 7; the 23.8 ms and 2.3 ms come from post 7 as published.

## Out of scope

- React time of the components inside the Three.js overlay (`TileGroup`, `ActiveTileMesh`, `CameraRig`). The overlay's render CPU time is already in post 7.
- Removing the wasted renders, including the `UrlTemplateImageryProvider` created on each `CesiumGlobe` render: post 7b.
- React Compiler and ESLint: post 7b.
- Counting Cesium frames and queue events against React commits: post 7c.
- React profiling on prod or from real users.
- Making frames faster. The GPU limit from post 7 stays.

## Spike results (03.12.2026)

One run per build, window 1800×862, DPR 1.6, Chrome 150, with a small recorder in place of the React DevTools hook. These are for planning and don't go into the post: no warm-up run, other window size.

- Profiling build: 401 DOM commits in 36.3 s of flight, React time about 225 ms (0.6%), median commit render 0.5 ms. Dev build: 347 commits, about 1925 ms (5.3%), median 4.7 ms. Effects are about 1 ms in total in both. These totals still include the Benchmark panel's commits.
- The overlay has no render times in the profiling build and has them in dev, as expected.
- `AppFooter` rendered 390 times, 332 of them for the camera pose (about 9 a second). `CameraPoseGauges` rendered every time too, with the footer closed. `InfoTip` rendered 1560 times with unchanged props.
- `CesiumGlobe` rendered 12 times without any hover. From the code, the likely cause is `useDoomTarget`, which selects the first active tile even when Doom is off.
- `output.keepNames: true` keeps component names readable. Its effect on timings wasn't measured.
- Commits and Benchmark entries share the `performance.now()` clock, so a recorder in the page can assign each commit to a flight.

## Measurements (03.12.2026)

Window 1440×634, DPR 2, 60 Hz, Chrome 150, MacBook Pro 2020 on battery with low power mode on, flight 3 s, 5 runs (first one warm-up), React DevTools 8.0.0 installed and not recording. The height is 634 instead of post 7's 778 (the Dock and Chrome's own bars took the rest), agreed with the author. The median frame was 16–17 ms, the 60 Hz limit, so this series doesn't reproduce post 7's 23.8 ms and isn't compared with it.

- Profiling build: 48 flights, 145.3 s, 1471 commits, 630.9 ms, 0.43%, median commit 0.4 ms.
- Dev build: 146.1 s, 1460 commits, 6134.9 ms, 4.20%, median 4.2 ms. Ratio 9.7 by total time, about 10 by median.
- Top by self time: `AppFooter` 230 ms, `InfoTip` 50 ms, `CameraPoseGauges` 32 ms. Top by renders: `StatRoot`, `StatLabel` and `StatValue`, 8418 each.
- Hover: active tiles react only with "Active tiles in scene" on. 6 tiles and moving away gave 7 `CesiumGlobe` renders.
- On `npm run build`, the Profiler tab says "Profiling not supported" (checked by the author).
- `AppFooter` render reason, from a React DevTools Profiler recording of one run (378 commits): "Hook changed: CameraPose: State".
- `keepNames` doesn't change the timings: 718 ms with it, 731 ms without, median 0.4 ms in both (Benchmark panel commits included, because names aren't readable without it).
- `Analytics` and `SpeedInsights` rendered once each at page load and never during flights.
- The profiling build is written to `dist-profile/`.

## Open questions

- **[non-blocking · Author]** Does the installed extension slow commits down when it isn't recording? The median with it is 0.4 ms, the spike's without it was 0.5 ms in another window, so no slowdown is visible. A series with the extension off would settle it.
