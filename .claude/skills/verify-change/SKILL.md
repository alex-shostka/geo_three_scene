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

## 3. Fresh review

The session that wrote the code tends to defend its own approach. If the diff touches `src/`, have a reviewer with no memory of how it was built read it: start one `general-purpose` subagent with the Agent tool.

Give it only what a new reviewer would get:

- the base ref and the command `git diff <base>` (plus `git status --short` for new untracked files);
- what the change is meant to do, in one or two sentences from the user's request, not from your plan or reasoning;
- the instruction to read `CLAUDE.md` and `docs/architecture.md` first, not to edit files or run git commands that change state, and to return a list of concrete bugs, each with `file:line` and a failure scenario (inputs or state, then the wrong result).

Check every finding yourself against the code. Fix the real ones and run step 1 again. Reject a finding only with a reason you can point to in the code, and list it in the report either way. Don't pass the subagent your own conclusions to confirm.

## 4. Browser check when needed

If the diff touches `src/three/`, `src/cesium/`, `src/components/` or `style.css`, run the `verify-in-browser` skill. Build and tests don't catch an error swallowed by an `ErrorBoundary` with a `null` fallback.

## 5. Report

End with a table and a verdict:

| Check                                | Result                   | Evidence                                   |
| ------------------------------------ | ------------------------ | ------------------------------------------ |
| lint / tests / build / madge / jscpd | PASS or FAIL             | the line from `check.sh`, e.g. `97 passed` |
| weakened tests                       | none / list              | the signals and what you found in the diff |
| code style                           | clean / list             | `file:line` and the rule                   |
| fresh review                         | none / list / not needed | each finding: fixed, or rejected and why   |
| browser                              | PASS / FAIL / not needed | what was checked                           |

Verdict: **PASS** only if every row passes. Otherwise **FAIL** with the list of what is left. Don't commit; suggest a commit message instead.
