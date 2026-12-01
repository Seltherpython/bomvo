# Bomvo dashboard — design and model guide

This document describes the dashboard in `apps/dashboard`: its interface, the procedural 3D world, the intended island art direction, and the limits of the current implementation. It is a design guide, not a backend specification. See [INTEGRATION.md](./INTEGRATION.md) for the live-provider boundary and [README.md](./README.md) for running the app.

## 1. Product idea

Bomvo turns reported coding activity into a navigable miniature world. A **project** groups work, a **session** becomes an island, and each **task** can become a building on that island. The globe is an overview and navigation device; panels and inspectors provide the precise information that the illustration cannot. The image should invite exploration without suggesting that decorative elements are evidence of activity.

Design priorities:

1. **Read the work first:** a session, its tasks, and their statuses should be understandable without decoding a scene.
2. **Explore without losing context:** move smoothly between the globe, an island, a building, and its inspector.
3. **Be truthful:** display reported data and explicitly label demo data. Never imply a mock agent is connected or invent events, files, commands, or task progress.
4. **Keep the miniature legible:** cream-and-terracotta architecture is the focal point; olive land and dark stone support it, and small details come last.
5. **Offer alternatives to the canvas:** navigation, lists, labels, keyboard controls, and inspectors make the same information available outside 3D picking.

## 2. Interface and visual hierarchy

The dashboard is an application shell around a large 3D viewport, not a marketing landing page.

- **Primary sidebar:** Bomvo identity and navigation to Universe, Sessions, Projects, Activity, and Settings. It can collapse; it starts collapsed on narrow screens.
- **Universe viewport:** the central water globe and its session islands. The chrome overlays the scene without replacing the viewport.
- **Top bar:** focus breadcrumbs, connection state, and a way back to the universe. The connection badge explicitly says **Demo mode — mock data** in demo mode.
- **HUD and status bar:** concise scene controls, legend, and status information.
- **Panels and inspector:** lists, activity, settings, and details for the selected session or task. These are the authoritative text views for the data represented in the scene.
- **Overlays and fallbacks:** loading, empty, connection, and error states communicate what is happening; the 3D scene has an error boundary.

### Interface tokens

The UI has dark/dusk and light/day themes, plus a system preference. Tokens are defined in `src/styles/index.css`. Elevated translucent panels, subtle borders, rounded controls, and restrained shadows distinguish interactive chrome from the illustrated world. The font stack starts with Inter or system sans-serif; monospaced fallbacks are used for technical information. The actual theme colors are separate from the island palette: the island-only pencil-and-wash direction must not recolor the global water, sky, or clouds.

Task state is expressed with text and shape as well as color: planned blue, working amber, completed green, and failed red. Project accents identify projects and island halos; they are not task-status colors. Text and semantic controls must remain useful even when color, animation, or WebGL is unavailable.

## 3. Globe and navigation

The overview is a large draggable **water globe**, with islands positioned on different parts of its surface. Cloud coverage is translucent, and the scene has its own sky, ocean, lighting, and atmosphere. These global elements are deliberately distinct from the island-only illustrated treatment.

- Drag to rotate the globe; scroll or pinch to zoom. Gesture filtering distinguishes a deliberate click from a drag or pinch.
- Select an island to rotate it toward the viewer and move the camera closer. The island swells vertically while its shoreline stays anchored; selecting a building focuses that task and opens its inspector.
- Visible labels and the Sessions list offer non-canvas selection. Labels on the hidden side of the globe must not intercept input.
- Breadcrumbs and the Universe button restore context. `U` returns to the overview, `F` refocuses, `[` and `]` cycle sessions, and `S`, `P`, `A`, and `,` open their respective panels. `?` opens the shortcut guide and Escape dismisses or backs out of the current view.
- Respect reduced-motion settings; camera smoothing, ambient motion, labels, shadows, quality, and vegetation density are configurable.

The globe placement and island geometry are seeded and stable for equivalent input. Camera and interaction behavior must not make the first click target a different island or let an orbit gesture accidentally navigate.

## 4. Island art direction

### Reference and visual order

The target is a **miniature pencil illustration filled with muted color washes**: a tabletop village with simple low-poly silhouettes, visible polygon faces, and crafted architectural details. The reference depicts a wider-than-deep irregular oval of olive grass, cream cottages with terracotta roofs, dark conifers, a taller field station, a green pond, and a warm rocky base. The village should read first, the rocky terrain second, and details last.

The reference's seven buildings—one landmark and six cottages—describe composition and proportion, **not a fixed data requirement**. Actual sessions may have different task counts. A small task uses a cottage-sized model; a large task uses a taller field-station model. A model's decorations must not be interpreted as extra tasks.

### Terrain and shoreline

- A seeded height field forms a broadly oval, irregular island with a mostly level settlement surface, olive faceted land, and steeper warm-brown edges. Paths and placements sample the same terrain height.
- A local, translucent moss-green coastal shelf follows the coastline and bends to the globe. It is separate from the global ocean; it uses the island wash rather than changing the ocean shader.
- Rocks, vegetation, and small color variations break up the terrain. The island is bounded and generated deterministically rather than re-randomized on every render.
- **Current constraint:** islands sit on the globe. They do not currently have the reference's visible suspended, tapered bedrock underside or a fully detached floating-island silhouette. The rocky shoreline is an adaptation, not a claim of a complete floating base.

### Village architecture

Buildings use simplified, readable masses with warm cream walls, dark timber frames, stone-colored foundations, terracotta pitched roofs, doors, and amber panes. Small variants differ in footprint and height. The taller field station has stacked windows, an entrance canopy on posts, and a small roof lantern. Close, visible buildings add mullions, projecting sills, and roof seams; these details are removed again when the building is distant or out of view.

Dark-brown pencil contours trace selected longer building creases at normal and close views, with a small deterministic bend in each stroke. Short edges and coplanar splits are filtered rather than rendering a full wireframe. Selected tree and rock creases also have contour lines. Building hatching and grain are anchored to model coordinates.

### Paths, planting, and water

- Sand-colored ring and spine paths follow the terrain; a plaza, dock, and lamps may appear when the layout permits.
- Stacked angular conifers dominate the tree mix. Seeded variations in scale and muted greens keep planting from looking identical. Bushes, stones, and flowers fill suitable open areas without representing reported work.
- A moss-green pond is placed only where a suitable clear area exists. It has a dark rim and a small plank jetty. The reference's more elaborate ripples, boardwalk posts, and fieldstone terrace are **direction**, not features guaranteed by the current model.
- The island's local green coastal shelf is faceted and washed; the global globe remains the existing blue/teal water.

### Island palette

Representative base colors; lighting, status, and biome variation affect the displayed result.

| Element | Representative colors | Role |
| --- | --- | --- |
| Grass | `#6F7645`, `#737A45`, `#7A7F48` | Muted olive terrain |
| Bedrock and rocks | `#51493B`, `#645C48`, `#746850` | Warm stone and faceted edges |
| Paths and masonry | `#B5A77A`, `#A39778` | Sandy paths and foundations |
| Walls | `#D9C79F`, `#D7C5A1` | Warm cream architecture |
| Roofs | `#A4603D`, `#986045`, `#BD7951` | Terracotta and copper-brown roofs |
| Timber and frames | `#514539`, `#594B37`, `#9C7C57` | Dark frames and warmer wood |
| Window panes | `#E7AD5E` | Warm amber contrast |
| Foliage | `#394D2A`, `#526436`, `#657443` | Evergreen and olive vegetation |
| Pond and shelf | `#394E34`, `#50664B` | Moss-green local water |
| Pencil | `#30261B` | Selected warm dark contours |

The six named biomes—meadow, autumn, pine, tropical, sakura, and tundra—share this restrained family while varying foliage and ground tones. Conifers dominate even where biome names suggest other climates.

### Surface finish and lighting

The geometry remains low-poly and faceted rather than smoothed into a painted image. `src/scenes/islandWash.ts` adds model-coordinate grain, mottled wash, diagonal hatch, and stronger crosshatching on more vertical faces. The marks rotate with the model. The wash is applied to island terrain, buildings, paths, vegetation, rocks, and the local shelf; it is not a global post-processing effect. The pond and its jetty use separate simple materials.

Warm directional light and softer fill are intended to keep cream walls, roof planes, and shaded sides legible. The illustration is a reference for an elevated three-quarter view; in the interactive app the actual camera angle changes with globe navigation. Status indicators remain intentionally distinguishable, so the current scene can include blue planned markers, amber beacons, colored selection accents, and smoke even though the art reference avoids neon.

## 5. Data and status mapping

| Data | Visual representation | Important qualification |
| --- | --- | --- |
| Project | Grouping, project accent and island halo | Project color is identity, not task status. |
| Session | One seeded island on the globe | Placement is stable for the same session within the current layout. |
| Inventory and file changes | Contribution to island radius | Reported created files grow land; deleted files reduce it; modified files do not expand it. Unknown inventory stays unknown. |
| Small / large task | Cottage / taller field station | The layout attempts to place tasks within available space; it does not fabricate a fixed village size. |
| Planned | Opaque blue-tinted building and floating marker | Remains visibly solid rather than disappearing into terrain. |
| Working | Timber workbench, window activity, small beacon | An activity cue, not proof of unreported operations. |
| Completed | Pennant and warm window glow | The inspector supplies the actual completion information. |
| Failed | Darker treatment, beacon and smoke | Errors come from provider data, not the visual effect. |

Island radius is bounded to 3–18 world units. The seed derives from project and session IDs; task identity, size, and ordering affect layout. Equivalent inputs produce the same island, and status changes do not intentionally re-roll its terrain. Dense sessions may not fit every task building; panels remain the source of truth for the complete task list.

Demo mode starts with mock data and is labeled accordingly. Live mode is a separate provider configured by the integrator; it must not silently fall back to mocks. No backend connection is implied by the visual scene.

## 6. Accessibility and performance

- Semantic buttons, labels, focus-visible styling, a skip link, keyboard shortcuts, and text lists complement canvas interaction. The 3D scene is not the only path to session and task data.
- Motion preferences can reduce or disable camera transitions and ambient effects. Visual status colors are paired with labels or other cues.
- The 3D stack is lazy-loaded, expensive island data is cached, repeated vegetation is instanced, and a simpler invisible terrain mesh handles island picking.
- Building detail is created only when close and visible, with distance hysteresis and checks for camera-frustum and globe occlusion; it is disposed when no longer needed. Baseline pencil contours remain on buildings at normal detail.
- Manually created geometries and materials are disposed on replacement or unmount. Quality and density settings allow the scene to be scaled down.

## 7. Implementation map

| Area | Source |
| --- | --- |
| Shell, navigation, overlays | `src/App.tsx`, `src/components/layout/`, `src/panels/` |
| UI tokens | `src/styles/index.css` |
| Globe, sky, ocean, clouds, camera and lighting | `src/scenes/` |
| Seed, biome, terrain, roads, placements | `src/lib/island.ts`, `palette.ts`, `terrain.ts`, `layout.ts`, `geo.ts` |
| Island assembly, shelf, pond, vegetation, caching | `src/worlds/` |
| Task geometry, outlines, LOD, status | `src/buildings/` |
| Data contracts and provider separation | `src/types/`, `src/providers/`, `INTEGRATION.md` |
| Concept references | `public/reference/` — references, not runtime textures or literal models |

The example illustration is the visual target, not a pre-rendered texture or a promise that every feature of the floating-island reference is currently present. When changing the design, preserve the distinction between artistic direction, implemented behavior, and reported data.
