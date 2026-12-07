---
paths:
  - 'src/**/*.tsx'
  - 'src/**/use*.ts'
  - 'src/**/*Context.ts'
---

# React rules

React 19, React Three Fiber 9, built with the React Compiler, which memoizes components and hooks (see "React Compiler" in `docs/architecture.md`; `npm run eslint:check` reports a component it would skip). These rules describe how the existing code is written; follow them in new code. Redux, Context scope, `inert` panels and Cesium handlers are covered in `CLAUDE.md`.

## Components

- `export function Name(props)` with props typed by `interface NameProps` above it and destructured in the parameter list. No `React.FC`, no `memo()`, no `forwardRef`: in React 19 `ref` is a regular prop.
- Static values (material settings, colors, offsets) are `UPPER_CASE` constants at module level, not objects rebuilt on every render (`MAT_NORMAL` in `three/ErrorTileMesh.tsx`).
- Handlers are `const handleX = (event: …) => { … }` inside the component. An inline arrow is fine for a single call: `onClick={() => dispatch(closeTileCard())}`.
- List keys come from the data (`record.key`, `section.key`), not the array index. When the data has no unique field, add one where the list is built.

## Compound components

Pattern from `src/components/ui/Panel/`:

- One folder: `XContext.ts`, `XRoot.tsx`, one file per part, and `index.ts` with `export const X = Object.assign(XRoot, { Part: XPart })`.
- `createContext<Value | null>(null)` plus a `useXContext()` that reads it with `use()` and throws `'X.* must be rendered inside <X>'` when it is `null`.
- Provide with `<XContext value={…}>`, not `<XContext.Provider>`.

## State, refs and effects

- Subscribe with `useAppSelector` only to values the render uses. A value needed only inside a handler is read at event time with `selectX(store.getState())` from `useAppStore()`, so changing it doesn't re-render every subscriber (`flyToTile` in `three/ErrorTileMesh.tsx`).
- Effect dependencies are primitives or stable references. An object built by a selector or during render is new each time and re-runs the effect; depend on its fields instead.
- Conditional JSX uses a boolean on the left of `&&` (`items.length > 0 && …`) or a ternary with `null`. `count && <X />` renders `0`.
- Compute derived values during render. Don't copy props or store data into `useState` through an effect.
- `useEffect` only to subscribe to something outside React: Cesium events, DOM listeners, three.js controls. Start with a guard (`if (!viewer) { return; }`) and return a cleanup that removes exactly what was added (`cesium/useCameraPose.ts`).
- `useLayoutEffect` when the effect measures the DOM or moves the camera before paint (`components/TileTooltip.tsx`, `three/CameraRig.tsx`).
- An instance that must live as long as the component goes in `useState(() => new GLTFLoader())` or `useRef`, not `useMemo`: React may throw a memo cache away.
- A value that handlers read but the render doesn't show goes in `useRef` (`userTouchedRef` in `CameraRig`).
- Drag and resize write `element.style` directly on each pointer move instead of setting state (`three/useDragMove.ts`).

## Memoization

- `useMemo` when building three.js data from props (`Float32Array`, outline points, axis layout), so R3F doesn't recreate buffers on every render.
- `useCallback` when a custom hook returns a handler to its caller (`useDragMove`, `useCornerResize`).
- Otherwise none: don't wrap cheap values or inline handlers just in case.

## React Three Fiber

- Create three.js objects as JSX; R3F disposes them on unmount. Dispose objects you create yourself, such as loaded GLTFs (`lib/disposeGltf.ts`).
- Register a class R3F's catalog lacks once at module level: `extend({ ThreeLine: Line })` (the `ThreeLine` name avoids a clash with SVG `<line>`).
- When the vertex count changes, remount `<bufferGeometry>` with a `key` instead of resizing the attribute (`three/Polyline.tsx`).
- Read from `useThree` with a selector (`useThree((state) => state.camera)`), not the whole state.
- Narrow three.js objects with type guards (`isOrbitControls`) or `instanceof THREE.PerspectiveCamera`.
- Call `event.stopPropagation()` in mesh pointer handlers, or tiles behind the hovered one get the event too.
- Never call `setState` or `dispatch` in `useFrame` or another per-frame callback. Mutate refs and three.js objects there, and throttle anything the UI shows (100 ms, like `useCameraPose`).

## Accessibility

UI tests query by role and accessible name, so markup must provide both.

- Use native elements: `<button>`, not a `div` with `onClick`. A clickable non-button element gets `tabIndex={0}` and Enter/Space handling (`components/ui/StatsTable/StatsTableRow.tsx`).
- Icon-only buttons get `aria-label`. Buttons that toggle a region get `aria-expanded` and `aria-controls` (`components/ui/Panel/PanelTrigger.tsx`).
