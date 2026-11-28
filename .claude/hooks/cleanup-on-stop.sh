#!/usr/bin/env bash
set -uo pipefail

cd "$CLAUDE_PROJECT_DIR" || exit 0

run_dir=".claude/.run"
cleaned=()

for pid_file in "$run_dir"/*.pid; do
  [ -e "$pid_file" ] || continue

  port=$(basename "$pid_file" .pid)
  pid=$(cat "$pid_file")

  if ps -p "$pid" -o command= 2>/dev/null | grep -q vite; then
    kill "$pid" 2>/dev/null
    cleaned+=("vite on port $port")
  fi

  rm -f "$pid_file"
done

if [ -f "$run_dir/baseline-worktree" ]; then
  worktree=$(cat "$run_dir/baseline-worktree")
  real_worktree=$(cd "$worktree" 2>/dev/null && pwd -P)

  if [ -z "$real_worktree" ] || ! git worktree list --porcelain | grep -qx "worktree $real_worktree"; then
    rm -f "$run_dir/baseline-worktree"
  elif git worktree remove --force "$real_worktree" 2>/dev/null; then
    cleaned+=("baseline worktree $real_worktree")
    rm -f "$run_dir/baseline-worktree"
  else
    cleaned+=("FAILED to remove baseline worktree $real_worktree, remove it by hand")
  fi
fi

rm -f "${TMPDIR:-/tmp}"/geo-three-scene-*.log

if [ "${#cleaned[@]}" -gt 0 ]; then
  message="Cleaned up after Claude: $(IFS=', '; echo "${cleaned[*]}")"
  printf '{"systemMessage": "%s"}\n' "$message"
fi

exit 0
