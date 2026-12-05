# Review instructions

Read by the `reviewer` subagent (`.claude/agents/reviewer.md`), by `/code-review`, and by any PR reviewer added later. `CLAUDE.md`, `docs/architecture.md` and `.claude/rules/react.md` hold the rules; this file says how to review against them.

## Passes

Run each pass and tag every finding with its pass:

- **Bugs**: wrong behaviour, stale or missing state, broken cleanup, a case the old code handled and the new one doesn't, a hunk that breaks a caller.
- **Decisions**: the change breaks a rule from "Decisions that are easy to break" in `CLAUDE.md` or from `.claude/rules/react.md`: Cesium viewer outside Redux, handlers reading `store.getState()`, high-frequency data kept out of React state, closed panels unmounted, GLB tiles added to the scene, Context used for app data, a handler-only value subscribed with a selector.
- **Tests**: changed behaviour without a test, a bug fix without a test that reproduces it, a test that asserts nothing the change could break, weakened tests (`.skip`, `.only`, removed `expect`).
- **Intent**: the change does what the task says and nothing else. When the task, the branch name or the PR description points to a folder in `intent/` (`intent.md`, and `spec.md` or `plan.md` when they exist), check the change against it: flag every "Done when" item the diff doesn't meet and anything listed under "Out of scope" that the diff does.
- **Performance**: what `docs/performance.md` lists under "When a change can affect performance". A new static import of a module that is needed only after a user action or after the map has loaded (Three.js, `GLTFLoader`, a panel's heavy code), where `import()` would do. A new dependency, request or third-party script before the first tile. New work per frame, per camera move or per tile without a throttle or a settle. Async content that pushes the layout instead of being overlaid or having its space reserved. Ask for a benchmark number when the intent's Performance section names one and the PR has none.
- **Security**: secrets or tokens in code, untrusted tile or network data written into the DOM as HTML.

## What Important means here

Important: the app behaves wrongly, crashes (including a crash an `ErrorBoundary` hides), leaks memory or listeners, breaks a rule from the Decisions pass, a bug fix lacks its reproducing test, or a Performance finding puts something new before the first tile or a benchmark number shows a regression beyond the run-to-run spread. Other Performance findings are nits.

Nit: everything else, including the Code style rules from `CLAUDE.md` that no tool checks (`.claude/skills/verify-change/reference.md`), naming, and simpler ways to write the same thing.

Mark a finding you aren't sure about as unsure instead of leaving it out or raising its severity.

## Cap the nits

Report every Important finding. Report at most five nits, the ones closest to Important; give the rest as a count with their files.

## Do not report

- What tools already enforce: Prettier formatting, types (`npm run lint`), comments (`scripts/check-no-comments.mjs`), circular imports (`madge`), duplication (`jscpd`).
- Lines the diff didn't touch, including the existing `as` assertions listed in `reference.md`.
- Generated or local files: `dist/`, `reports/`, `public/`, `package-lock.json`, `plans/`.

## Output

A table, Important first:

| Severity | Pass | File:Line | Issue | Failure scenario |
| -------- | ---- | --------- | ----- | ---------------- |

Then the nit count, and one line if the change makes `CLAUDE.md` or `docs/architecture.md` out of date, or repeats a mistake that a rule in `CLAUDE.md` would prevent.
