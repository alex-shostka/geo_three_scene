#!/usr/bin/env bash
set -uo pipefail

cd "$(git rev-parse --show-toplevel)" || exit 1

base="${1:-HEAD}"
failed=0
log_dir=$(mktemp -d)

run_gate() {
  local name="$1"
  local summary_pattern="$2"
  shift 2
  local log="$log_dir/$name.log"
  local started=$SECONDS
  local summary

  if "$@" >"$log" 2>&1; then
    summary=$(sed 's/\x1b\[[0-9;]*m//g' "$log" | grep -E "$summary_pattern" | tail -2 | sed 's/^[[:space:]]*//' | paste -sd ';' -)
    printf 'PASS  %-10s %3ss  %s\n' "$name" "$((SECONDS - started))" "$summary"
  else
    printf 'FAIL  %-10s %3ss\n' "$name" "$((SECONDS - started))"
    tail -40 "$log" | sed 's/^/      /'
    failed=1
  fi
}

jscpd_has_no_clones() {
  local output

  output=$(npm run -s jscpd 2>&1)
  printf '%s\n' "$output"
  printf '%s' "$output" | grep -q 'Found 0 clones'
}

echo "== Gates"
run_gate lint 'All matched files use Prettier' npm run -s lint
run_gate tests '^ *(Test Files|Tests) ' npx vitest run
run_gate build 'built in' npm run -s build
run_gate madge 'circular' npm run -s madge
run_gate jscpd 'Found [0-9]+ clones' jscpd_has_no_clones

echo
echo "== Changed files (against $base, plus untracked)"
git diff --stat "$base" -- . ':!package-lock.json'
git ls-files --others --exclude-standard | sed 's/^/  new: /'

echo
echo "== Test weakening signals"
diff_text=$(git diff "$base" -- '*.test.ts' '*.test.tsx')
untracked_tests=$(git ls-files --others --exclude-standard -- '*.test.ts' '*.test.tsx')
added_focus=$( { printf '%s\n' "$diff_text" | grep -E '^\+' ; for file in $untracked_tests; do sed 's/^/+/' "$file"; done; } | grep -cE '\.(skip|only|todo)\(|\bx(it|describe)\(' )
removed_expects=$(printf '%s\n' "$diff_text" | grep -E '^-' | grep -v '^---' | grep -c 'expect(')
added_expects=$( { printf '%s\n' "$diff_text" | grep -E '^\+' | grep -v '^+++' ; for file in $untracked_tests; do cat "$file"; done; } | grep -c 'expect(')
deleted_tests=$(git diff --name-only --diff-filter=D "$base" -- '*.test.ts' '*.test.tsx')

echo "  added .skip/.only/.todo/xit: $added_focus"
echo "  expect( removed: $removed_expects, added: $added_expects"
echo "  deleted test files: ${deleted_tests:-none}"

rm -rf "$log_dir"

echo

if [ "$failed" -ne 0 ]; then
  echo "RESULT: FAIL"
  exit 1
fi

echo "RESULT: gates passed; review the diff and the signals above"
