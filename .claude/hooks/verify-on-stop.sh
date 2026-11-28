#!/usr/bin/env bash
set -uo pipefail

cd "$CLAUDE_PROJECT_DIR" || exit 0

input=$(cat)

if printf '%s' "$input" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi

changes=$(git status --porcelain --untracked-files=all -- src package.json)

if [ -z "$changes" ]; then
  exit 0
fi

stamp_file=".claude/.verify-on-stop.stamp"
stamp=$( { printf '%s' "$changes"; git diff HEAD -- src package.json; git ls-files --others --exclude-standard -- src | xargs -I{} cat {} 2>/dev/null; } | shasum | cut -d' ' -f1)

if [ -f "$stamp_file" ] && [ "$(cat "$stamp_file")" = "$stamp" ]; then
  exit 0
fi

if ! lint_output=$(npm run lint 2>&1); then
  printf 'npm run lint failed. Fix it before finishing:\n%s\n' "$(printf '%s' "$lint_output" | tail -40)" >&2
  exit 2
fi

if ! test_output=$(npx vitest run 2>&1); then
  printf 'npx vitest run failed. Fix it before finishing:\n%s\n' "$(printf '%s' "$test_output" | tail -60)" >&2
  exit 2
fi

printf '%s' "$stamp" > "$stamp_file"
exit 0
