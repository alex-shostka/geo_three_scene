# CLAUDE.md

Debugging tool for map tiles: a Cesium globe plus a small React Three Fiber overlay showing which tiles loaded, which failed and what data they carry. Stack, state slices and module layout are in `docs/architecture.md`; read it before changing an area you haven't touched yet. `docs/performance.md` maps performance principles to the code and to the benchmark numbers a change can move.

## Commands

```bash
npm run dev              # Vite dev server (http://localhost:5173)
npx vitest run           # tests, single pass (npm test is watch mode)
npm run lint             # typecheck + format:check + stylelint:check + eslint:check
npm run build            # production build into dist/
npm run build:profile    # production build with React profiling into dist-profile/, see docs/architecture.md
npm run preview:profile  # serve it on http://localhost:4174 (npm run dev:profile: dev server with the same recorder)
npm run madge            # circular import check
npm run jscpd            # copy-paste detection in src/
npm run mutate           # Stryker mutation tests (scoped to ui/Settings)
bash evals/run.sh        # evals of the Claude setup itself, runs claude -p (costs money), see evals/README.md
```

A Claude Code Stop hook (`.claude/hooks/verify-on-stop.sh`) runs `npm run lint` and `npx vitest run` when `src/` or `package.json` has uncommitted changes and blocks finishing until both pass. A PostToolUse hook runs Prettier on every file Claude writes or edits. PreToolUse hooks deny edits to `package-lock.json`, `dist/`, `reports/`, `.claude/hooks/` and `.claude/settings.json`, and ask before any `git push`. A Husky pre-commit hook runs lint-staged: Prettier, Stylelint on CSS, and `scripts/check-no-comments.mjs` on `src/`. ESLint (`eslint.config.mjs`) runs only the React Compiler rules of `eslint-plugin-react-hooks` on `src/`, with warnings as errors: a component that breaks them is silently left uncompiled. It parses TypeScript with `@babel/eslint-parser`, because `typescript-eslint` does not support TypeScript 7 yet, so there are no type-aware rules.

## Decisions that are easy to break

- The Cesium `Viewer` lives in `src/cesium/viewerStore.ts`, not in Redux. Read it with `useViewer()`, move the camera with `flyCameraToTile()`.
- Cesium event handlers are registered once; read current state inside them with `store.getState()` from `useAppStore()`, not with refs.
- Keep high-frequency data out of React state: throttle like `useCameraPose` (100 ms) or wait for the queue to settle like `onQueueSettled`.
- Closed panels stay mounted and are hidden with CSS and `inert`; don't unmount them, hooks like `useWebVitals` collect from page load.
- GLB tiles are loaded for metadata only; never add them to the Three.js scene.
- Both canvases render on demand. Code that changes a Cesium scene directly calls `viewer.scene.requestRender()`; code that changes Three.js objects outside React props calls `invalidate()`. Otherwise the screen shows a stale picture, and no test catches it.
- React Context only inside compound UI components (`src/components/ui/*`, `Footer`); application data goes through Redux slices with selectors in the slice's `selectors` field.
- `App.tsx` wraps the overlay and each panel in an `ErrorBoundary` with a `null` fallback, so a runtime crash there hides the element silently. Build and tests don't catch it; the `verify-in-browser` skill does.

## Code style

- Braced `if` blocks on separate lines, never `if (...) return ...;` or `if (a) { b(); return; }` on one line.
- A blank line before and after every `if` block, unless it is the first or last statement in its block. An `if … else if … else` chain counts as one block.
- A blank line before `return`, unless it is the first statement in its block.
- Declare variables together at the top of the block, then a blank line, then the code. Exceptions: declarations after an early-return guard that narrows a value, or ones that need the result of preceding code.
- Use explicit types, type guards and narrowing (`in`, `instanceof`, discriminants) instead of type assertions (`as X`, `as unknown as`, `as const`) and `any`.
- Name event parameters `event`; in a nested handler use a descriptive name like `moveEvent` instead of `e`, `ev` or shadowing `event`.
- Explain code through names, not comments: no `//`, no JSDoc. Put the reasoning in the commit message or `docs/`.
- Named exports, not `export default`.
- Type-only imports use `import type` / `type` specifiers.
- Tests sit next to the code (`*.test.ts(x)`); slice tests go through a real store from `makeStore()`, UI tests query by role and accessible name.
- A bug fix starts with a test that reproduces the bug: run it, confirm it fails for the reason in the bug report, then fix the code without changing that test. If the bug can't be reproduced in a test (only visible in the browser), say so and describe the manual check instead.
