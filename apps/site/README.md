# Bomvo public website

A standalone React + TypeScript/Vite landing site. It lives entirely in `apps/site` and doesn't require a dashboard, backend, database, MCP server, or credentials.

## Run locally

Use Node.js 22.12+ (verified with Node 22) and npm:

```sh
cd apps/site
npm ci
npm run dev
```

`npm run build` type-checks and creates the static deployment in `dist/`. Run `npm run preview` to preview that build. All imagery, geometry, icons and fonts are served by the site; it does not fetch any live project or agent data.

## Configure links

Copy `.env.example` to `.env.local`, supply published URLs, then restart Vite or rebuild. `src/config.ts` centralizes external links and in-page CTA destinations.

| Destination       | Variable             | When unset                                                            |
| ----------------- | -------------------- | --------------------------------------------------------------------- |
| GitHub            | `VITE_GITHUB_URL`    | Labeled not linked                                                    |
| Documentation     | `VITE_DOCS_URL`      | Navigation points to the footer, where the link is labeled not linked |
| Install           | `VITE_INSTALL_URL`   | Get started points to the closing CTA and interactive demo            |
| Community/contact | `VITE_COMMUNITY_URL` | Omitted                                                               |
| License page      | `VITE_LICENSE_URL`   | MIT is named without adding an unverified link                        |

## Included

- Responsive navigation, orbitable 3D hero, problem and concept explanation, five-step workflow, interactive field guide, planned feature grid, MCP compatibility, local-first privacy, MIT/open-source section, closing CTA, and footer.
- A procedural Three.js scene via React Three Fiber with Drei controls, faceted terrain, green water, trees, paths, houses and a tower. Drag or use the rotation buttons. The sample inspector selects tasks and highlights their buildings; the six guide views illustrate the product model, including terrain growth and neighboring session planets.
- GSAP ScrollTrigger drives guide view changes; explicit view controls work without scrolling. Reduced motion removes automatic drift and scroll-driven changes. The 3D module loads separately, only animates continuously while visible, and falls back to a locally bundled illustration when WebGL 2 is unavailable.
- The illustration was generated for this landing site and is used as preview/fallback and closing artwork, not as the interactive world. Fonts are bundled through Fontsource under the SIL Open Font License. No copyleft package license is introduced.

## Verification and limits

Validated the production build and used headless Chromium to check the rendered 3D scene, static fallback with WebGL disabled, chapter switching, sample task details, keyboard rotation, pointer drag, scroll-triggered changes, mobile navigation, and layout overflow at 320, 390, 768, 1024 and 1440 px. The desktop axe-core scan reported no automated violations after a contrast adjustment. No physical-device or cross-browser validation was performed.

The inspector and planets use sample data only. Real agent integrations, persistent history, live file tracking, and terrain updates from a real project are not included. The lazy 3D chunk triggers Vite's size advisory (about 250 kB gzip); it is not part of the main entry bundle.

## Arena skills

No Arena skill catalogue tool or local `SKILL.md` files were exposed in this workspace. None were installed or reported as used. The requested UI/design, frontend/React/TypeScript, 3D/WebGL, motion/GSAP, accessibility, SEO, and performance/testing skills were unavailable as Arena skills. Their corresponding libraries and implementation techniques were used directly where appropriate.
