---
name: intent
description: Write an intent file before starting new work — a post step, a feature or a fix — with the problem, the outcome, checkable done criteria and the scope. Use when the user starts a new task ("next post", "let's do post 6", "new feature"), asks for an intent, or wants to plan a task that has no intent yet.
---

# Write an intent

An intent says what a change must achieve before any code exists. Plan mode, the branch, the PR description and the reviewer's Intent pass (`REVIEW.md`) all start from it. A post is written after the change, for readers; an intent is written before it, for Claude and the reviewer. The post later reuses the intent's problem and adds the numbers.

## 1. Read what is already written

- For a post step: its section in `plans/posts/profiling-series.md` (Вопрос, Инструмент, В приложении, Эксперимент, Камни, Связь) and the draft in `plans/posts/` if it exists.
- `docs/architecture.md` for the areas the change touches, then the code in those areas.
- Existing folders in `intent/`, to continue the numbering and avoid writing the same intent twice.

## 2. Ask only for what is missing

One round of `AskUserQuestion`, at most four questions. Usual gaps:

- what counts as done: what the user sees, which numbers, measured where;
- what is out of scope;
- constraints: no new dependencies, URL parameters that must keep working on prod, the result JSON format.

Don't ask what the plan entry already answers. When `AskUserQuestion` isn't available (a headless `claude -p` run), don't stop to ask in text: write the intent anyway and put each unanswered question under Open questions.

## 3. Write the file

`intent/NN-short-name/intent.md`, where `NN` is the post number; work outside the series is `intent/fix-short-name/intent.md` or `intent/feat-short-name/intent.md`. The folder name matches the branch name without its prefix. Later stages put their files next to it: `spec.md` and `plan.md`. Follow [TEMPLATE.md](TEMPLATE.md). The file is in English, in short plain sentences.

- **Done when** lists checks someone else can run: a test, a UI state, a number from the benchmark on the Vercel preview. Not "works well" or "is faster".
- **Out of scope** names what a reader could reasonably expect and this change won't do.
- **No implementation plan.** Files, functions and steps belong to plan mode. Affected areas name modules and panels, not edits.
- **Open questions** stay open. Don't answer them yourself to make the intent look finished.

## 4. Hand off

Show the file and suggest:

- the branch: `post/NN-short-name`, `fix/short-name` or `feat/short-name`;
- the next step: plan mode with "implement `intent/<folder>/intent.md`", and save the approved plan as `plan.md` in the same folder.

Don't create the branch or start coding unless the user asks.
