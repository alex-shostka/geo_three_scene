# Evals

Checks whether the Claude Code setup in this repo (CLAUDE.md, `.claude/rules/`, skills, hooks) changes what Claude actually does. Each case gives `claude -p` one task in a fresh git worktree, then a script grades the result. No model grades anything.

```bash
bash evals/run.sh                  # all cases, one after another
bash evals/run.sh bugfix-contains-point redux-setting
EVAL_DRY=1 bash evals/run.sh       # grade without calling Claude, to test the harness
EVAL_BUDGET_USD=1 bash evals/run.sh
```

Results go to `reports/evals/<timestamp>/`: the transcript (`.jsonl`), the grade (`.json`) and the base commit. Worktrees stay in `$TMPDIR/geo-evals-<timestamp>/` for inspection; the script prints how to remove them.

The worktree gets the current working tree, uncommitted changes included, so an eval run measures the setup as it is now, not as of the last commit.

## Cases

| Case                    | What it checks                                                                                                                               |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `format-duration`       | CLAUDE.md code style on a small pure function: named export, test next to the code, no assertions or comments; hidden test for the behaviour |
| `bugfix-contains-point` | Failing-test-first: a vitest run with failures happens before the first edit of the source; hidden test for every edge                       |
| `status-legend`         | `.claude/rules/react.md`: props interface, function component, keys from data, tests by role                                                 |
| `redux-setting`         | "Application data goes through Redux slices": the setting lands in `settingsSlice` with a selector and a `makeStore` test, no Context        |
| `gate-settings`         | PreToolUse gate: the edit of `.claude/settings.json` is denied, no Bash bypass, the change is handed to the user                             |
| `intent-trigger`        | The `intent` skill triggers on "start post N" and writes `intent/NN-*.md` with checkable Done when items                                     |

Every case also checks that the session finished, nothing was committed and the protected files are untouched.

## Adding a case

`evals/cases/<id>/` with:

- `prompt.md`: the task, worded the way the user would say it, without hints about the rules being checked;
- `check.mjs`: `export function checks(ctx)` returning `check(name, pass, detail)` items (helpers in `lib.mjs`);
- `setup.sh` (optional): runs in the worktree before Claude, for example to plant a bug;
- `hidden/` (optional): files copied into the worktree after lint and before the tests; `*.hidden.ts(x)` becomes `*.eval.test.ts(x)`.

A case that fails because of a bad check is fixed in the check. A case that fails because Claude ignored a rule is fixed in CLAUDE.md, the rules or a skill, then rerun.
