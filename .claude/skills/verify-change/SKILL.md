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

- **Tests.** Treat any added `.skip` / `.only` / `.todo`, removed `expect(` or deleted test file from the signals as a finding unless it is clearly intended. Check that changed behaviour has a test; a pure refactor should leave tests untouched. For a bug fix, the report must show the reproducing test failing before the fix (the run's output) and passing after; a test written only after the fix proves nothing about the bug. If there is no such test, say why in the report.
- **Code style.** Check each hunk against the Code style section of `CLAUDE.md`. The rules no tool checks are listed in [reference.md](reference.md).
- **Scope.** Flag changes that the task didn't ask for.

## 3. Fresh review

The session that wrote the code tends to defend its own approach. If the diff touches `src/`, start the `reviewer` subagent (`.claude/agents/reviewer.md`). It has no edit tools and already knows what to read and how to report.

Give it only what a new reviewer would get: the base ref, and what the change is meant to do in one or two sentences from the user's request, not from your plan or reasoning.

Check every finding yourself against the code. Fix the real ones and run step 1 again. Reject a finding only with a reason you can point to in the code, and list it in the report either way. Don't pass the subagent your own conclusions to confirm.

## 4. Browser check when needed

If the diff touches `src/three/`, `src/cesium/`, `src/components/` or `style.css`, start the `browser-verifier` subagent (`.claude/agents/browser-verifier.md`). Build and tests don't catch an error swallowed by an `ErrorBoundary` with a `null` fallback.

Give it the changed files and what the change should do in the UI, so it exercises that behaviour and not only the generic checks. It runs `verify-in-browser` in its own context, so screenshots and probe output stay out of this session. Its report is the evidence for the browser row; anything it says it could not check is not verified.

The two subagents don't depend on each other: start them in the same message so they run in parallel.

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
