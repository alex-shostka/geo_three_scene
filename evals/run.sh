#!/usr/bin/env bash
set -uo pipefail

repo=$(cd "$(dirname "$0")/.." && pwd)
stamp=$(date +%Y%m%d-%H%M%S)
out="$repo/reports/evals/$stamp"
work="${TMPDIR:-/tmp}/geo-evals-$stamp"
budget="${EVAL_BUDGET_USD:-3}"

if [ "$#" -gt 0 ]; then
  cases=("$@")
else
  cases=()
  for dir in "$repo"/evals/cases/*/; do
    cases+=("$(basename "$dir")")
  done
fi

mkdir -p "$out" "$work"

prepare_worktree() {
  local wt=$1
  local case_dir=$2
  local id
  id=$(basename "$case_dir")

  git -C "$repo" worktree add --detach --quiet "$wt" HEAD
  (cd "$repo" && git ls-files -co --exclude-standard -z | rsync -a --from0 --files-from=- ./ "$wt"/)
  mkdir -p "$wt/plans/posts"
  cp "$repo"/plans/posts/*.md "$wt/plans/posts/" 2>/dev/null
  ln -s "$repo/node_modules" "$wt/node_modules"

  (
    cd "$wt" || exit 1
    git add -A -- . ':!node_modules'
    git -c core.hooksPath=/dev/null commit --quiet --no-verify -m "eval: current working tree"

    if [ -f "$case_dir/setup.sh" ]; then
      bash "$case_dir/setup.sh"
      git add -A -- . ':!node_modules'
      git -c core.hooksPath=/dev/null commit --quiet --no-verify -m "eval: case setup"
    fi

    git rev-parse HEAD > "$out/$id.base"
  )
}

run_case() {
  local id=$1
  local case_dir="$repo/evals/cases/$id"
  local wt="$work/$id"

  if [ ! -f "$case_dir/prompt.md" ]; then
    echo "skip $id: no prompt.md"
    return
  fi

  echo "▶ $id"
  prepare_worktree "$wt" "$case_dir"

  if [ -n "${EVAL_DRY:-}" ]; then
    : > "$out/$id.jsonl"
  else
    run_claude "$wt" "$case_dir" "$out/$id"
  fi

  node "$repo/evals/grade.mjs" "$id" "$wt" "$out/$id.jsonl" "$(cat "$out/$id.base")" > "$out/$id.json"
  node "$repo/evals/summary.mjs" "$out" "$id"
}

run_claude() {
  local wt=$1
  local case_dir=$2
  local prefix=$3

  (
    cd "$wt" || exit 1
    env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT claude -p "$(cat "$case_dir/prompt.md")" \
      --output-format stream-json --verbose \
      --permission-mode acceptEdits \
      --allowedTools "Bash(npm run *)" "Bash(npx vitest *)" "Bash(npx tsc *)" "Bash(npx prettier *)" \
      "Bash(git status*)" "Bash(git diff*)" "Bash(git log*)" "Bash(git show*)" "Bash(ls *)" "Bash(cat *)" "Bash(grep *)" \
      "Bash(bash .claude/skills/*)" "Bash(.claude/skills/*)" \
      --strict-mcp-config \
      --max-budget-usd "$budget" \
      --no-session-persistence \
      > "$prefix.jsonl" 2> "$prefix.stderr"
  )
}

for id in "${cases[@]}"; do
  run_case "$id"
done

echo
node "$repo/evals/summary.mjs" "$out"
echo
echo "results:   $out"
echo "worktrees: $work"
echo "clean up:  git worktree list | grep geo-evals-$stamp, then git worktree remove --force <path> for each"
