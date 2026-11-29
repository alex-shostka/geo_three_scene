#!/usr/bin/env bash
set -uo pipefail

root="$(git rev-parse --show-toplevel)" || exit 1
cd "$root" || exit 1

mode="${1:-dev}"
run_dir="$root/.claude/.run"
vite="$root/node_modules/.bin/vite"

stop_tracked() {
  local only_port="${1:-}"

  for pid_file in "$run_dir"/*.pid; do
    [ -e "$pid_file" ] || continue

    local port
    port=$(basename "$pid_file" .pid)

    if [ -n "$only_port" ] && [ "$port" != "$only_port" ]; then
      continue
    fi

    local pid
    pid=$(cat "$pid_file")

    if ps -p "$pid" -o command= 2>/dev/null | grep -q vite; then
      kill "$pid" 2>/dev/null
      echo "stopped vite on port $port (pid $pid)"
    fi

    rm -f "$pid_file"
  done
}

if [ "$mode" = "stop" ]; then
  stop_tracked "${2:-}"
  exit 0
fi

port_taken() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN -t >/dev/null 2>&1
}

case "$mode" in
  dev) port="${2:-}" ;;
  preview) port="${2:-4173}" ;;
  *)
    echo "usage: serve.sh dev|preview [port] [keep] | serve.sh stop [port]"
    exit 2
    ;;
esac

if [ -z "$port" ]; then
  for candidate in $(seq 5199 5218); do
    stop_tracked "$candidate"

    if ! port_taken "$candidate"; then
      port="$candidate"
      break
    fi
  done

  if [ -z "$port" ]; then
    echo "ports 5199-5218 are all taken"
    exit 1
  fi
fi

keep="${3:-}"
log="${TMPDIR:-/tmp}/geo-three-scene-$mode-$port.log"

stop_tracked "$port"

if port_taken "$port"; then
  echo "port $port is taken by a process this script didn't start; pick another port"
  exit 1
fi

if [ "$mode" = "preview" ]; then
  "$vite" build >"$log" 2>&1 || {
    tail -30 "$log"
    exit 1
  }
  nohup "$vite" preview --port "$port" --strictPort >>"$log" 2>&1 &
else
  nohup "$vite" --port "$port" --strictPort >"$log" 2>&1 &
fi

pid=$!
disown

if [ "$keep" != "keep" ]; then
  mkdir -p "$run_dir"
  echo "$pid" >"$run_dir/$port.pid"
fi

for _ in $(seq 1 60); do
  if curl -sf -o /dev/null "http://localhost:$port/"; then
    echo "ready: http://localhost:$port/ (pid $pid, log: $log)"
    exit 0
  fi

  sleep 1
done

echo "server did not answer on port $port within 60 s"
tail -30 "$log"
exit 1
