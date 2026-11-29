#!/usr/bin/env bash
set -uo pipefail

cd "$CLAUDE_PROJECT_DIR" || exit 0

file=$(node -e '
let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  const event = JSON.parse(input || "{}");
  process.stdout.write(event.tool_input?.file_path ?? "");
});
')

case "$file" in
  "$CLAUDE_PROJECT_DIR"/*) ;;
  *) exit 0 ;;
esac

[ -f "$file" ] || exit 0

./node_modules/.bin/prettier --write --ignore-unknown --log-level silent "$file" >/dev/null 2>&1

exit 0
