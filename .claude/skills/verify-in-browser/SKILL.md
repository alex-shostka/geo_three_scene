---
name: verify-in-browser
description: Open the running app in Chrome and confirm a UI change actually works — the Three.js overlay renders, panels open without errors, the globe draws, the console is clean. Preloaded by the browser-verifier subagent, which verify-change starts after changes to src/three, src/cesium, src/components or style.css; also use it when the user asks to check the app in the browser.
---

# Verify in the browser

Build and tests miss what only happens at runtime: `App.tsx` wraps the overlay and each panel in an `ErrorBoundary` with a `null` fallback, so a crash there just makes the element disappear. This skill uses the Claude in Chrome tools (`mcp__claude-in-chrome__*`); load them in one ToolSearch call first.

## 1. Start the server

```bash
.claude/skills/verify-in-browser/serve.sh dev
```

It starts Vite on the first free port from 5199 up (so it doesn't clash with the user's own `npm run dev` on 5173 or with a session in another worktree), waits until it answers and prints the URL. Use that URL below.

## 2. Load the page with console tracking on

1. `tabs_context_mcp` (with `createIfEmpty: true` it already gives an empty tab), or `tabs_create_mcp`.
2. Navigate to the printed URL, call `read_console_messages` with `clear: true`, then navigate to the same URL again. Console capture starts at the first call and can't start on the empty `chrome://newtab` page, so the reload is what records errors thrown while the page loads.
3. Wait about 8 s for the globe and the first tiles. Steps 2–3 and the probe fit into one `browser_batch`.

In `javascript_tool`, use top-level `await` for anything asynchronous; an `async` IIFE returns `{}` instead of its result.

## 3. Probe the page

Run [probe.js](probe.js) with `javascript_tool`. It returns:

- `appCrashed` — text of the root fallback (`Something went wrong` / `WebGL is not available`), `null` when fine
- `panelErrors` — panels showing the Retry fallback
- `globe` — Cesium canvas size
- `overlay` — `#three-canvas` box and canvas size; it is always mounted, so `null` means the overlay crashed
- `switches` — every side-panel toggle and its state

Then exercise what the diff touched:

| Area changed      | What to do                                                                               | Pass when                                                 |
| ----------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `src/three/`      | screenshot the overlay; toggle "Active tiles in scene" in the Menu panel (`#menu-btn`)   | `overlay` not `null`, outlines and the level axis visible |
| `src/components/` | open each touched panel: `#menu-btn`, `#analytics-btn`, `#network-btn`, `#benchmark-btn` | panel content shows, `panelErrors` empty                  |
| `src/cesium/`     | screenshot the globe; toggle "Tile grid on globe" if tiles changed                       | tiles drawn, grid appears and disappears                  |
| `style.css`       | screenshot at the default size and after dragging the overlay corner                     | layout matches the intent                                 |

Finish with `read_console_messages` (`onlyErrors: true`, pattern `.`). Any exception is a failure, even if the page looks right.

## 4. Clean up and report

- Save one screenshot of the changed area (`save_to_disk: true`) and give its path.
- Close the tab with `tabs_close_mcp`, then `.claude/skills/verify-in-browser/serve.sh stop`.
- Report PASS or FAIL per row you checked, with the probe values and console errors as evidence.

If the Chrome extension doesn't respond after two tries, stop and tell the user instead of retrying.
