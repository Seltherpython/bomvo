# Island design

## Purpose and theme

Each coding session is a small, living island: a readable pencil-and-colour-wash miniature settlement rather than a literal map of a repository. A task becomes a building, so the island grows into a visual record of work. The art direction is warm, playful and low-poly, with roughly oval coastlines, muted olive faceted grass, evergreen trees, sand-coloured paths and cream-and-terracotta workshop architecture. Subtle model-anchored grain and crosshatching sit on the terrain, paths and buildings; close buildings have warm brown ink edges. Each island has a distinct biome and project-coloured halo while belonging to the same visual world.

## Structure

From the outside in, an island consists of:

1. **Coast and shallow shelf:** a faceted moss-green local shelf follows an irregular oval shore. The height field bends to meet the globe's curved water surface.
2. **Land and hills:** seeded terrain forms a mostly level village tabletop and steeper warm-brown rocky edges. Colours change by height and slope.
3. **Circulation:** light-coloured ring and spine paths follow buildable terrain, with a central plaza where space permits. A dock and lamps may be placed where the layout allows.
4. **Pond:** where the terrain and available space allow it, a small moss-green pond with a short plank jetty adds a decorative feature without implying task activity.
5. **Task buildings:** small tasks use cottage-sized buildings; large tasks use taller office-style forms. Buildings have terracotta pitched roofs with close-up pencil-like tile strokes, warm windows, foundations and dark trim, and stand aligned with the local terrain normal.
6. **Vegetation and details:** trees, bushes, rocks and flowers are distributed around the settlement, with subtle palette variation and density controlled by the biome and settings. Trees and other repeated details are instanced; selected vegetation and rock creases receive dark contour lines.
7. **Identification and interaction:** a subtle project-coloured ring surrounds the island, and an optional label identifies its project and session. Clicking an island focuses it; clicking a building opens the corresponding task inspector. On focus, the island gently swells vertically without lifting its square terrain mesh out of the water.

## Biomes and colour

The session's stable seed chooses one of six palettes: **meadow, autumn, pine, tropical, sakura or tundra**. Each has subtle variations within the same olive, warm stone, cream and terracotta family. Conifers dominate; foliage and stone tones vary between sessions. Project colours identify islands without replacing the task-status cues.

## Data-driven form

The island seed derives from project and session IDs; equivalent inputs produce the same terrain and layout rather than re-randomising on each render. Radius is bounded from 3 to 18 world units. Baseline file inventory, reported created and deleted files, and task count contribute to land size; modified files represent activity but do not expand land. When no baseline inventory is reported it is treated as unknown, not invented. File events affect the island only when provided by the active data source.

Buildings represent task size and status: planned tasks have a blue tint and floating hologram marker, working tasks show a small timber workbench and activity, completed tasks have a pennant and steady glow, and failed tasks have darker treatment and smoke. Details and inspection text come from reported data; visual decoration does not imply unreported file changes or commands.

## Implementation notes

- `src/lib/island.ts` derives the seeded island specification; `src/lib/terrain.ts` creates the curved height field and faceted terrain.
- `src/lib/layout.ts` places roads, buildings and scatter objects; `src/worlds/useIslands.ts` caches the generated island data.
- `src/worlds/Planet.tsx`, `Vegetation.tsx` and `Props.tsx` assemble the terrain, details and interaction; `src/buildings/` supplies task geometry and status effects.
- Expensive terrain and layout data are memoised, repeated vegetation uses instancing, and the island uses a simpler hidden picking mesh rather than raycasting its full terrain on every pointer move.
- Close buildings gain additional window framing, sills and rooftop detailing only when in the camera frustum and not hidden behind the globe. Those extra geometries are discarded when no longer needed, including in low-quality mode.

The generated concept references at `public/reference/island.png`, `vegetation.png` and `building.png` document the direction. They are references, not textures or literal models; the islands are built from procedural geometry.

## Globe adaptation

The island sits on the existing water globe: its shoreline and shelf conform to the sphere. The requested floating bedrock underside is not visible in this layout, because a detached floating island would conflict with the draggable globe and expose the underlying terrain edge. The ocean, clouds and global lighting remain unchanged. The task count comes from real session data; the illustration's seven-building village is a style reference, not a fixed or fabricated task count.
