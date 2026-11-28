# Baseline from a git worktree

Measure the baseline from a separate checkout, so the user's uncommitted work stays as it is.

```bash
base=HEAD
dir="${TMPDIR:-/tmp}/geo-three-scene-baseline"

mkdir -p .claude/.run
git worktree add --detach "$dir" "$base"
echo "$dir" > .claude/.run/baseline-worktree
ln -s "$PWD/node_modules" "$dir/node_modules"
(cd "$dir" && ./node_modules/.bin/vite build >/dev/null)
(cd "$dir" && nohup ./node_modules/.bin/vite preview --port 4174 --strictPort >/dev/null 2>&1 & echo $! > "$OLDPWD/.claude/.run/4174.pid")
```

Writing the worktree path and the pid into `.claude/.run/` lets the cleanup Stop hook remove both if the run is interrupted.

The tile folders in `public/` are in git, so the worktree serves the same data. If a future change puts tiles outside git, link them into the worktree too, or the baseline loads different data.

Then run the same steps on `http://localhost:4174/?bench&flight=0.5`. Alternate the two builds (baseline, change, baseline, change) when the difference is small, so a laptop that heats up over time doesn't favour one side.

Clean up:

```bash
.claude/skills/verify-in-browser/serve.sh stop 4174
git worktree remove --force "$dir" && rm -f .claude/.run/baseline-worktree
```

# Reading the numbers

- **Median** — middle value of the counted runs; one slow run doesn't move it.
- **Middle half** — 25th to 75th percentile; shown from 3 runs on.
- **After stop** — time from the camera stopping to the map being fully loaded.
- **Full route** — median of whole-route times, not the sum of step medians (medians don't add up).
- **Triangles / draw calls** — what the GPU draws in one map frame after the step loaded; the overlay canvas is reported separately.
- **Requests / traffic** — tile images downloaded during the step; cached images are not counted.
- Raw per-step times are in `measures` (`Run N · step S · label`) and on the "Benchmark" track in DevTools → Performance.
