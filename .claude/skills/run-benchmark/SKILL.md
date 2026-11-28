---
name: run-benchmark
description: Measure map load performance with the in-app Benchmark panel (page open, camera route, triangles, draw calls, tile traffic) and compare it with a baseline. Use when the user asks to benchmark, measure, profile or compare performance, or to check whether a change made the map faster or slower.
---

# Run the benchmark

The Benchmark panel flies a fixed camera route over Amsterdam and times how long each step takes to load fully. Numbers are noisy, so the method below matters more than any single run. Background and past measurements: `plans/posts/03-noise-and-runs.md`. This skill uses the Claude in Chrome tools; load them in one ToolSearch call first.

## Method

| Setting   | Value                                                | Why                                                                                                           |
| --------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Build     | production, `serve.sh preview`                       | the dev server serves unbundled modules and is not what users get; past numbers come from `vite preview`      |
| URL       | `http://localhost:4173/?bench&flight=0.5`            | `?bench` opens the panel; `flight=0.5` matches past measurements. Add `&msse=N` only when testing tile detail |
| Runs      | 10 (the first is warm-up and not counted)            | 5 runs land within ±16% of the true median, 10 runs within ±8%. One run says nothing                          |
| Tab       | stays active and visible, DevTools closed            | a hidden tab stops the benchmark; open DevTools slow it down                                                  |
| Comparing | same machine, window size and settings, back to back | conditions are printed in the panel; if they differ, the comparison is invalid                                |

10 runs take 2–3 minutes (11–18 s per run). Tell the user before starting, and ask them not to use that Chrome window meanwhile.

Tile images stay in the browser's HTTP cache between benchmarks, so a second benchmark in the same Chrome profile measures a warm cache (a few KB of traffic per step). That is fine for before/after comparisons done back to back; say which state it was when reporting absolute numbers.

## Steps

1. `.claude/skills/verify-in-browser/serve.sh preview 4173` (builds, then serves `dist/`).
2. New tab, navigate to the URL above, then navigate to it once more: the Claude tab group's window often isn't in front at the first load, and a page loaded in a hidden tab gets no LCP and a "tab was in the background" warning. Wait until "Page open" shows "Map fully loaded" without that warning.
3. Set "Runs" to 10 (`form_input` on the select), click Start.
4. Every 30–60 s check progress with [read-results.js](read-results.js) in `javascript_tool` until `finished` is true or `error` is set. Don't switch tabs or take focus away in between. Batch several 10 s `wait` actions and the check into one `browser_batch`.
5. Run it once more and save the full output to `plans/bench/YYYY-MM-DD-<label>.json` (`plans/` is not in git). Add the commit (`git rev-parse --short HEAD`) and whether the tree had uncommitted changes.
6. Close the tab, `serve.sh stop`.

## Comparing with a baseline

To measure a change, you need the same benchmark on the code without it. See [reference.md](reference.md) for running the baseline from a git worktree, so the user's working tree is never touched.

## Report

- Conditions line from the panel, Chrome version, machine, runs counted.
- Full route: median and middle half. Per step: median, middle half, triangles, draw calls, tile requests.
- Against a baseline: difference of medians in % per step and for the full route. Call a difference real only if the middle halves don't overlap; otherwise say it is within noise.
- Anything odd: a warning note in the panel, a step far slower than the rest, a run that was cancelled.
