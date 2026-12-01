# Bomvo dashboard

An explorable, low-poly **3D universe of AI coding sessions**. Every coding session is an
island on a shared water globe, every meaningful task is a building (small task → house, large task → office
tower). Statuses change how a building looks, created files grow the land, deleted files shrink
it, and everything is derived deterministically from the data the agent reports.

```
apps/dashboard/
├── index.html                 Vite entry, theme pre-paint script, favicon
├── package.json               scripts, MIT-licensed dependencies only
├── vite.config.ts             dev server on 0.0.0.0:5173, chunk splitting, @/ alias
├── vitest.config.ts           jsdom + Testing Library; tests live next to the code
├── tsconfig.json              strict TypeScript, noUncheckedIndexedAccess, noUnused*
├── INTEGRATION.md             ← the live backend contract (read this to wire a backend)
├── public/favicon.svg
└── src/
    ├── main.tsx / App.tsx     shell: sidebar, universe, top bar, HUD, inspector, status bar
    ├── types/                 domain.ts (Project/Session/Task/…), provider.ts (BomvoProvider)
    ├── providers/             MockBomvoProvider · LiveBomvoProvider · createProvider · live/contracts.ts
    ├── stores/                useDataStore · useFocusStore · useSettingsStore · useUiStore · selectors · useConnection
    ├── hooks/                 useProviderBinding · useTheme · useKeyboardShortcuts · useNow
    ├── data/mock/             hand-written demo universe + the event simulation
    ├── lib/                   seeded randomness, noise, island spec, terrain, layout, geometry, palettes, globe layout & maths
    ├── scenes/                UniverseScene (Canvas) · GlobeRig · Lighting · Sky · GlobeOcean · Clouds · shared materials
    ├── worlds/                Planet · PlanetLabel · Vegetation · Props · island model & caching
    ├── buildings/             Building · StatusEffects · procedural building geometry
    ├── components/            layout chrome (Sidebar, TopBar, Hud, StatusBar, Inspector, Overlay…) · UI primitives · EventRow · ErrorBoundary
    ├── panels/                Sessions · Projects · Activity · Settings · Inspectors · Shortcuts
    ├── styles/index.css       design tokens (dark/light), component classes, motion rules
    └── test/setup.ts          Testing Library cleanup for vitest
```

## Quick start

```bash
cd apps/dashboard
npm install
npm run dev        # http://localhost:5173  (binds 0.0.0.0; preview-host friendly)
npm test           # vitest, single run
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + production build → dist/
npm run preview    # serve dist/ on :4173
```

Node 22+ is recommended (developed on Node 22.22 / npm 10.9). The app starts in **demo mode** —
no backend needed.

## What you see

- **Universe view** — one island per session, spread deterministically over the surface of a
  big water globe (bigger data → more islands → a larger globe, from radius 32 up to 180). Drag to
  spin the globe (it keeps a little momentum), scroll or pinch to zoom, and the globe turns slowly
  on its own if you enable idle auto-spin. The most important island (active session, largest)
  starts facing you. Nothing can be selected through the globe: the far side is hidden.
- **Click an island** → the globe swings it to the front along the shortest path while the camera
  glides in, and the island gently swells vertically with a soft "swoosh" while its shoreline stays anchored.
  `U` / Esc glide back out. Dragging or zooming during the move cancels it — the globe never
  fights you.
- **Islands** — seeded from `hash(projectId, sessionId)`; the same data always produces the same
  island. Land area comes from the file inventory at session start plus `created − deleted` file
  changes (modified files never change the land). Each island gets a biome (meadow, autumn, pine,
  tropical, sakura, tundra) with its own terrain colours, tree mix, rocks, flowers and road colour,
  a coastline shelf into the water, a dock, lamps, drifting clouds and a soft coloured halo in
  the project colour.
- **Buildings** — one per task. `planned` = blue-tinted building with a floating hologram marker;
  `working` = solid with a timber workbench and a softly pulsing beacon; `completed` = warm steady
  window glow; `failed` = dark smoke rising. Hovering scales the building slightly, selecting it
  adds a ground ring and the camera glides toward that building. Nearby buildings in the camera view gain extra
  window mullions, sills and rooftop details; those details are disposed when they leave view, move behind the globe,
  or the camera zooms out, including when using low visualization quality.
- **Click a building or an island** → the inspector on the right (bottom sheet on narrow screens)
  shows only what the provider reported: title, description, status, size, session, agent, project,
  start/completion time and duration, agent-written summary, errors, files created/modified/deleted
  with `+/-` counts, reported tool/command activity with exit codes, and a chronological timeline.
  Missing data is shown as "Not reported", "—" or "No … reported" — nothing is invented.
  **Esc** or the ✕ button closes it without moving the camera.
- **Top bar** — breadcrumbs Universe › project › session › task, each clickable, a Demo/Live pill
  and an "Universe view" button.
- **HUD** — zoom in/out, re-focus (F), universe view (U) and a one-line hint.
- **Status bar** — legend (L), backend (Demo (mock provider) / Live + phase), agents (derived only
  from reported session statuses), last event + sequence number, missed-event gaps, shortcuts (?).

### Keyboard

| Key | Action |
| --- | --- |
| `U` | Universe view |
| `F` | Re-focus the current island / building |
| `[` `]` | Previous / next session island (recency order) |
| `S` `P` `A` `,` | Sessions · Projects · Activity · Settings (toggle) |
| `L` | Toggle the building legend |
| `T` | Toggle dark / light theme |
| `?` | Keyboard shortcuts dialog |
| `Esc` | Close, layer by layer: shortcuts → panel → inspector → back to universe |

Shortcuts are ignored while typing in a field and never when Ctrl/⌘/Alt is held, so browser
shortcuts keep working. Everything is also reachable with the mouse.

## Demo mode

Demo mode uses `MockBomvoProvider`: a hand-written universe (6 projects, 8 sessions, 40 tasks,
mixed sizes and statuses, ≥1 failed task, completed and disconnected sessions, active sessions)
with a scripted sequence of simulated events that continues in a gentle loop, so the activity feed,
progress bars and buildings keep changing. It is labelled **"Demo (mock provider)"** in the status
bar, **"Demo data"** in the sidebar and the connection card, and the sessions/activity panels say
"demo data" / "Simulated feed". It never claims an agent is connected. The demo universe is not
mixed with live data: switching the data source resets the store.

## Live mode

Settings → Backend connection → **Live**. Enter the snapshot URL, the events WebSocket URL and,
optionally, a replay URL template and a bearer token, then **Apply & connect**. The dashboard
then:

1. fetches the snapshot (HTTP GET) and validates it against the contract,
2. opens the WebSocket, accepts events strictly by increasing `seq`, drops duplicates,
3. reconnects with exponential back-off when the stream drops or goes idle,
4. fills gaps through replay when the backend supports it, otherwise flags them in the status bar.

If the backend is unavailable or sends something unexpected, you get an explicit error card and a
**Switch to demo data** button. There is **no silent fallback** to demo data. The full contract
(snapshot, event frames, replay, heartbeats, connection phases) and a ~40-line mock backend are in
[`INTEGRATION.md`](./INTEGRATION.md).

## Architecture

```
MockBomvoProvider ─┐
                   ├─ implements BomvoProvider ─► useProviderBinding ─► useDataStore (zustand)
LiveBomvoProvider ─┘        (connect / subscribe / getConnectionState / replay / disconnect)
                                                          │
                         selectors (derived lists) ◄──────┼────► useIslands → Planet → Building (R3F)
                                                          │
                         panels & chrome (React DOM) ◄────┘
```

- **Components never fetch.** They read the data store, which is fed by whichever provider is
  active. `createProvider` is the only place that knows about mock vs. live.
- **Stores** (Zustand 5): `useDataStore` (entities + events + connection, with reducer-style
  actions), `useFocusStore` (camera focus, hover, zoom requests), `useSettingsStore` (persisted,
  versioned schema `bomvo.dashboard.settings.v1`), `useUiStore` (view, inspector, legend…).
  Components subscribe through small hooks/atomic selectors — never to the whole store.
- **Deterministic world generation** (`src/lib`, `src/worlds/islandModel.ts`): `deriveIslandSpec`
  → `layoutGlobe` (farthest-point placement on a sphere: the first island faces the camera, every
  other one takes the direction farthest from everything placed so far; the radius is the smallest
  quantised value that keeps all coastlines `ISLAND_MARGIN` apart and ≥ 2.4× the largest island;
  positions are **sticky**, so a new session or a status change never moves existing islands) →
  `IslandTerrain` (seeded fBm height field bent onto the globe by subtracting the sphere's sag, so
  every coast meets the water sphere exactly) → `layoutIsland` (buildings on buildable land without
  overlaps, each tilted to the local surface normal, roads, vegetation). Heavy per-island work is
  cached by a signature that **excludes task status**, so status changes never re-roll an island;
  status only changes the building's appearance.
- **Rendering** (R3F 9 / three r187 / drei 10): `<Canvas shadows="percentage" dpr={[1,2]}>`
  (lazy-loaded, so the shell paints first; `three` and the R3F stack ship as separate cacheable
  chunks), one shared material per surface type for all islands, vertex-coloured merged geometry per
  building/terrain/roads, `InstancedMesh` for every kind of vegetation and lamp posts,
  a seamless procedural nebula sky that follows the camera, a restrained star field, the globe itself as two spheres (an opaque
  deep core that hides the far side and a transparent flat-shaded water sphere whose vertices wave
  through a chunk injected via `onBeforeCompile` with a shared uniform clock, so toggling "ambient
  motion" never recompiles shaders), a translucent procedural cloud shell that turns with the globe and fades when zoomed in, a subtle atmospheric rim, curved
  island halos. Geometry and materials created in components are disposed on unmount.
- **Camera** (`GlobeRig`): the camera only ever dollies along a fixed line towards the globe
  centre (distance clamped between just above the surface and 5.5 radii); rotation happens on the
  globe itself, so the lit side always faces you. Drag → axis/angle rotation around the screen
  axes (`premultiply`), inertia with exponential damping, wheel/pinch/HUD zoom with easing.
  Focusing slerps the globe quaternion so the island faces the camera with world-up as the roll
  hint and eases the camera in after the turn begins (GSAP `sine.inOut`, ~1.55 s); any drag/wheel kills the tweens.
  Nothing calls `setState` in the frame loop. "Reduce motion" makes every move instant and
  disables idle spin, waves, sway, beacons and smoke.
- **Shadows**: a soft directional sun and shadow-free fill lights, with an orthographic
  frustum sized to the globe (1024 map on low quality, 2048 otherwise; `normalBias 0.035`,
  `bias −0.00035`, radius 2.5).
- **Performance**: DPR capped at 2, drei `PerformanceMonitor` lowers DPR automatically on slow
  devices (quality "Auto"), "Low" quality disables shadows and pins DPR to 1, islands are
  `memo`-ised and only re-render when their island inputs change, event log capped at 600 events,
  no per-frame allocations in frame loops, no `setState` inside `useFrame`.

## Settings (all persisted, all real)

| Group | Options |
| --- | --- |
| Appearance | Theme: dark / light / system (applies to DOM **and** scene: dusk vs. day sky, water, lights) |
| Camera | Smooth transitions, damping (drag momentum + eased zoom), idle auto-spin, reduce motion (system/on/off), drag sensitivity, zoom speed |
| Visualization | Quality (auto/high/low), shadows, island labels, ambient motion, vegetation density (sparse/normal/lush) |
| Backend connection | Data source (demo/live), snapshot URL, events WebSocket URL, replay URL template, bearer token, Apply & connect / Reconnect, live connection card with phase, error, gap and sequence |
| Shortcuts | Reference list; Reset preferences (keeps the configured backend mode) |

## Accessibility

Semantic landmarks (`nav`, `main`, `aside`, `footer`, dialogs with `aria-modal` where
appropriate), every icon-only button has an accessible name, `role="switch"` toggles with
`aria-checked`, `aria-pressed` segmented controls, visible `:focus-visible` rings, `aria-live`
announcements for important events and connection changes, `<time>` elements with machine-readable
`dateTime`, `Intl.*` formatting for all dates/numbers, `tabular-nums`, `prefers-reduced-motion`
honoured via the OS and the explicit setting, and a "Skip to the universe" link. The 3D canvas is
marked as an application region with instructions; all information is also available through the
panels.

## Testing

`npm test` runs **106 tests** (Vitest + Testing Library, jsdom) covering:

- seeded randomness/noise determinism and bounds; island spec derivation (land grows with created
  files and inventory, shrinks with deletions, modified files ignored, seed stable); terrain
  continuity and "land in the middle, sea far away"; building placement without overlaps, roads
  and vegetation on land; building geometry for every status/size; globe layout (deterministic,
  unit directions, coastline margins on the sphere arc, bounded & quantised radius, highest
  priority faces the camera, sticky positions when sessions come and go, empty globe); globe
  maths (sag, focus rotation puts any island in front with the tangent up, drag follows the
  pointer); terrain bent onto the sphere (land mask unchanged, normal leans outwards, the whole
  demo dataset lays out with every building placed); the `useIslands` hook against the seeded
  store (every session on one globe, upright at its spot, coasts apart, the most important island
  facing the camera, terrain reused and positions kept across status changes, new sessions get a
  free spot);
- the mock universe invariants (status mix, consistent references, gap-free event log, simulation
  continues the sequence) and the `MockBomvoProvider` demo labelling;
- the live contract parsers (defaults, precise error paths, every frame shape, replay);
- `LiveBomvoProvider` against a fake WebSocket + fetch: snapshot → open → connected, duplicate and
  out-of-order events, gaps with and without replay, replay failures, snapshot/contract failures
  (never fabricates a snapshot, never switches to demo), configuration errors, back-off
  reconnect, malformed frames and heartbeats, entity upserts, clean disconnect;
- store reducers (dedupe, derived entity state, terminal-state protection, caps), selectors,
  connection tone mapping, focus store, settings persistence/merge/reset;
- `useProviderBinding` (demo → ready, live failure → error without demo data, provider rebuild on
  configuration change / reconnect / mode switch) and `useApplyTheme`;
- keyboard shortcuts (views, toggles, focus, session cycling, layered Escape, typing targets and
  modifier chords ignored, listener cleanup);
- UI: inspectors never fabricate and list exactly what was reported, inspector close does not
  move the camera, status bar demo/live labelling and gaps, sidebar navigation, top bar/HUD
  actions, overlay semantics (focus moves in, Tab is trapped in modals, focus returns to the
  trigger), views host, loading/error states, error boundary, live-region announcements, primitive
  accessibility, event row rendering, settings panel behaviour and live validation, sessions /
  projects / activity panels (filters, ordering, navigation).

The WebGL scene itself is not rendered in tests (no GPU/browser in CI); it is covered by strict
typing plus the pure world-generation tests above.

## Dependencies & licences

Runtime: `react`, `react-dom`, `three`, `@react-three/fiber`, `@react-three/drei`, `three-stdlib`
(transitive), `zustand`, `lucide-react` — all MIT (lucide: ISC). `gsap` is used for camera tweens
under the GSAP standard "no charge" licence (free for this use; not GPL/AGPL). Tooling: `vite`,
`vitest`, `tailwindcss`, `@tailwindcss/vite`, `@vitejs/plugin-react`, `jsdom`,
`@testing-library/*` (MIT), `typescript` (Apache-2.0). This dashboard is MIT-licensed.

## Skills consulted

The Arena skill catalogue was searched first (`npx skills find`); the design/3D/frontend skills
named in the brief were **not available by name**, so the closest community skills (all MIT) were
installed into `.agents/skills/` at the repository root and consulted:

- Used: `threejs-react-three-fiber`, `threejs-performance`, `threejs-lighting`,
  `threejs-r3f`, `threejs-fundamentals`, `threejs-geometry`, `threejs-materials`,
  `threejs-scene`, `threejs-interaction`, `threejs-animation`, `web-design-guidelines`,
  `vercel-react-best-practices`, `vercel-composition-patterns`, `zustand`.
- Unavailable by name (substituted as above): Modern UI/UX Design, Premium SaaS Dashboard Design,
  Modern Application Interface Design, Design Systems and Component Architecture, Advanced CSS,
  Responsive Web Design, Visual Hierarchy and Typography, Accessibility and Usability Testing,
  Procedural 3D Modelling, Low-Poly 3D Environment Design, 3D World Building, Procedural Terrain
  Generation, 3D Camera Controls and Navigation, Interactive 3D Objects, 3D Animation and Motion
  Design, WebGL Optimization, API Integration, WebSocket Integration, Real-Time Data
  Visualization, Component Architecture, Frontend Testing.

## Known limitations

- No Bomvo backend exists yet; live mode is implemented against the documented contract and tested
  with fakes, not against a real server. WebSocket authentication is not implemented (HTTP bearer
  token only).
- Rendering needs WebGL 2; without it the scene is replaced by an explanatory card (panels keep
  working). Not verified on real GPUs in this environment — no browser was available, so the 3D
  output was validated through type-checking, unit tests of the world generation and a production
  build, not by eye.
- The island labels are DOM overlays projected from 3D; they fade out when an island is around
  the back of the globe or far away, but do not occlude behind terrain.
- Demo mode's simulated events are a script, not a real agent; the dashboard says so everywhere.
- Only the mouse/keyboard/touch camera is implemented (no gamepad/VR). There is no panning —
  on a globe, dragging rotates it — and no level-of-detail streaming for hundreds of sessions;
  the practical limit tested is a few dozen islands (200 islands of the largest size saturate the
  globe radius at 180, after which coastlines may touch).

### Visual references

The AI-generated concept images in `public/reference/` document the visual direction for
planet, cloud, island, vegetation, building, environment and interface. They are **design
references**, not textures or 3D models: the interactive scene is rebuilt with procedural
geometry, instancing and shaders so that data, picking and animation continue to work.
