# Plan: implement `intent/07a-react-profiler/intent.md`

## Context

Post 7 found the camera route GPU-bound. Post 7a asks how much of the remaining CPU work is React, and which renders are wasted. The production build has no profiling code and the dev build inflates the numbers, so a third build is needed: production React plus profiling. The numbers come from a small recorder outside `src/` that wraps React's DevTools hook; React DevTools gives the picture and the render reasons. No separate spec: no UI and no export format change.

The spike proved the approach: the `react-dom/client` → `react-dom/profiling` alias works, `keepNames` gives readable names, and commits share a clock with the Benchmark entries. Its recorder replaced the hook. With the extension installed that is impossible, so the new one wraps `onCommitFiberRoot`.

Changes stay uncommitted for review. Commit messages are suggested at the end. No push.

## Steps

### 0. Plan and baseline

- Copy this plan to `intent/07a-react-profiler/plan.md`.
- Run `npm run build` before touching the config and save the file names, sizes and hashes of `dist/assets` in the scratchpad, for the "normal build unchanged" check.

### 1. Profile mode in Vite

- `vite.config.mjs`: keep the current object as `baseConfig`, export `defineConfig(({ command, mode }) => …)`. Only when `mode === 'profile'`, `mergeConfig` adds:
  - `build.outDir: 'dist-profile'` (set for build and preview);
  - `build.rolldownOptions.output.keepNames: true`;
  - the alias `/^react-dom\/client$/` → `react-dom/profiling`, only for `command === 'build'` (dev keeps the dev build of React);
  - a plugin with `transformIndexHtml` that puts `scripts/react-profile/recordCommits.js` inline at the start of `<head>`. It has to be a classic inline script: `react-dom` checks for the hook when its module loads, and a bundled module could run after the `react` chunk.
- `package.json` scripts: `build:profile` (`vite build --mode profile`), `preview:profile` (`vite preview --mode profile --port 4174 --strictPort`), `dev:profile` (`vite --mode profile`). No dependency changes.
- `dist-profile/` goes into `.gitignore`, `.prettierignore`, `.stylelintignore` and `ignorePatterns` in `stryker.config.json`.

### 2. Recorder: `scripts/react-profile/recordCommits.js`

- If `window.__REACT_DEVTOOLS_GLOBAL_HOOK__` exists, wrap its `onCommitFiberRoot` and `onPostCommitFiberRoot` and always call the originals. If not, create a minimal hook.
- For each commit store: time (`performance.now()`), renderer package name, render time (`root.current.actualDuration`), layout and passive effect time, and the rendered components with self time. The fiber walk is the one from the spike, without the render reasons, which come from DevTools.
- `window.reactCommits` has `clear()` and `download()`. `download()` saves JSON: commits, `Run N · step M` measure entries with their tooltip, user agent, window size, DPR.

### 3. Summary: `scripts/react-profile/summarizeCommits.mjs`

- Pure function, plus a CLI: `node scripts/react-profile/summarize.mjs <file.json>` (thin wrapper, so importing the function in a test runs nothing).
- A flight is the step's start to its arrival. Arrival = end of the entry minus the "ms after the camera stopped" value in the tooltip. If the tooltip doesn't match, throw a clear error instead of counting the wait.
- Runs: the first is warm-up and dropped when there is more than one.
- React DOM commits only. Commits that render `BenchmarkPanel` are counted separately and left out.
- Output: flight time, commits, commits per second, total React time (render + layout + passive), share, median commit, top components by self time and by renders, the overlay's commit count. `--all` ignores flights, for the hover recording.
- `summarizeCommits.test.mjs` next to it, picked up by `npx vitest run`: commit in the wait after arrival is ignored, warm-up dropped, `BenchmarkPanel` commit excluded, overlay renderer excluded, effects included, missing tooltip throws, `--all`.

### 4. Docs

- `docs/architecture.md`: short "React profiling" section (profile mode, recorder, what the overlay doesn't report, why the tracks need DevTools).
- `README.md` and the Commands block in `CLAUDE.md`: the three commands and how to record.

### 5. Measure

Conditions as in post 7: window 1440×778, DPR 2 (Chrome zoom 100%), 60 Hz, same laptop, on battery, `?bench&flight=3`, 5 runs, mouse away from the overlay. The spike's window was 1800×862 at DPR 1.6, so the size has to be set first; you set it. About 4–5 minutes per series, with the window left alone.

1. Profiling build, 5 runs, `download()`, summary.
2. Dev build (`dev:profile`), the same. Ratio from total React time and from the median commit (the dev server hides missing tiles, so commit counts differ).
3. Profiling build, hover recording: `clear()`, hover a counted number of overlay tiles, `download()`, `--all`.
4. Side checks: median commit without `keepNames` (throwaway config in the scratchpad); median commit with the extension on against off, if you can turn it off for one series; no commits from `Analytics` / `SpeedInsights` during flights.
5. You, in DevTools: Profiler recording with "Record why each component rendered while profiling" for the `AppFooter` reason and the flamegraph; a Chrome Performance recording for the React tracks next to the Benchmark track; and on the normal build, check that the Profiler says profiling is not supported. The browser tools can't drive the DevTools window.

I ask before each file download. The JSON files go to `plans/bench/` (not in git).

### 6. Post and intent

- `plans/posts/07a-react-profiler.md`: real numbers and conditions, GPU-bound framing, DOM-only and not-from-prod statements, hover claim separate from the route. Check the "about 10 times a second" line here and in `07a-thu-highlight-updates.md` (the spike gave about 9). Keep to 3000 characters.
- `plans/posts/profiling-series.md`: the 7a entry's question matches the new framing.
- `intent.md`: tick the criteria with their evidence, close the remaining open questions.

## Critical files

- `vite.config.mjs`, `package.json`, the ignore files
- `scripts/react-profile/` (new: `recordCommits.js`, `summarizeCommits.mjs`, `summarize.mjs`, `summarizeCommits.test.mjs`)
- `docs/architecture.md`, `README.md`, `CLAUDE.md`
- Nothing in `src/` changes. `BENCHMARK_DEVTOOLS_TRACK` entries from `src/lib/benchmark/runLoadBenchmark.ts` are read, not edited.

## Verification

- `npm run lint`, `npx vitest run`, `npm run build`, `npm run madge`, `npm run jscpd` pass.
- `npm run build` gives the same file names, hashes and sizes as the baseline from step 0, and `dist/` contains no `reactCommits` and no `Components ⚛`.
- `npm run build:profile` writes `dist-profile/`; its `react` chunk has the profiling code, and `AppFooter` is readable.
- In Chrome on `preview:profile` with the extension on: no console errors except the known Vercel script messages, the globe and the overlay draw, `window.reactCommits` collects commits, and React DevTools still shows the component tree.
- The `verify-change` skill before suggesting commits.

## Risks

- The DevTools extension may replace the hook's methods after the page loads. If the recorder misses commits while DevTools is open, that only matters for step 5, where it isn't used.
- A change to the tooltip text in `runLoadBenchmark.ts` breaks the arrival parsing. The summary then fails loudly.

## Suggested commits

1. `add intent and plan for post 7a react profiler`
2. `add a profiling build mode and a react commit recorder`
3. `document the react profiling build`
4. `check off the react profiler intent after measurements`
