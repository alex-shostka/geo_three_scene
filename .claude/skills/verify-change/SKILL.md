---
name: verify-change
description: Verify a finished code change before calling it done — after a refactor, a feature or a bug fix, before suggesting a commit, or when the user asks to check, verify or review the changes. Runs every project gate, reads the diff for weakened tests and style rules, and reports pass/fail with evidence.
---

# Verify a change

"Done" means every gate below was run and its result observed. Reading the diff alone is not verification.

## 1. Run the gates

```bash
.claude/skills/verify-change/check.sh [base]
```

`base` defaults to `HEAD` (uncommitted work). Pass a ref such as `main` or `HEAD~2` to verify committed work. The script runs lint, tests, build, madge and jscpd, then prints the changed files and test weakening signals. It never stops early, so one run shows every failure.

If a gate fails, fix the cause and run the script again. Don't edit a test or its expectation to make it pass unless the behaviour change is intended and you say so in the report.

## 2. Read the diff

Run `git diff <base>` and read every hunk, including new untracked files.

- **Tests.** Treat any added `.skip` / `.only` / `.todo`, removed `expect(` or deleted test file from the signals as a finding unless it is clearly intended. Check that changed behaviour has a test; a pure refactor should leave tests untouched.
- **Code style.** Check each hunk against the Code style section of `CLAUDE.md`. The rules no tool checks are listed in [reference.md](reference.md).
- **Scope.** Flag changes that the task didn't ask for.

## 3. Browser check when needed

If the diff touches `src/three/`, `src/cesium/`, `src/components/` or `style.css`, run the `verify-in-browser` skill. Build and tests don't catch an error swallowed by an `ErrorBoundary` with a `null` fallback.

## 4. Report

End with a table and a verdict:

| Check                                | Result                   | Evidence                                   |
| ------------------------------------ | ------------------------ | ------------------------------------------ |
| lint / tests / build / madge / jscpd | PASS or FAIL             | the line from `check.sh`, e.g. `97 passed` |
| weakened tests                       | none / list              | the signals and what you found in the diff |
| code style                           | clean / list             | `file:line` and the rule                   |
| browser                              | PASS / FAIL / not needed | what was checked                           |

Verdict: **PASS** only if every row passes. Otherwise **FAIL** with the list of what is left. Don't commit; suggest a commit message instead.
