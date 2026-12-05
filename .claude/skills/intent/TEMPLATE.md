# NN. Short title

Post: `plans/posts/NN-name.md` (or "none")
Branch: `post/NN-short-name`

## Problem

Who runs into it and how it shows. Evidence if there is any: a measurement, a screenshot, a bug report.

## Outcome

What is true after the change, in terms of what a user or a developer sees. One or two sentences.

## Done when

- [ ] A check someone else can run: a test, a UI state, a benchmark number with its conditions.
- [ ] …

## Affected areas

Modules, panels and data formats the change touches (`src/bench/`, Benchmark panel, result JSON `schemaVersion`).

## Constraints

What must not change: prod URL parameters, the result JSON format, no new dependencies, performance budget.

## Performance

Which benchmark numbers the change can move (time to loaded map, initial JS size, frame time p95, tile requests and bytes, triangles and draw calls) and how it is checked: a benchmark run against a baseline in `plans/bench/`, a build size, a DevTools check. "None", with the reason, when the change can't affect them. The list of areas is in `docs/performance.md`.

## Out of scope

What a reader could expect from this change and it won't do, with where it goes instead (a later post, a separate fix).

## Open questions

Questions the change can't answer yet. Remove the section when there are none. One line each: owner and whether it blocks the next stage.

- **[blocking · user]** A question only the user can decide.
- **[non-blocking · Claude, spike]** A technical unknown to check in code or in the browser.
