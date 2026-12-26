# Three.js 3D Reels Feed

A vertical 9:16 swipeable reels feed built with **Vite**, **vanilla JavaScript**, and **Three.js**, featuring four fully procedural 3D scenes and all **12 Universal Reel Master realism controls** applied simultaneously in real time.

## Reels Included

1. **Golden hour, slow light** (`@studio.atelier`) — Sunlight through a studio window across a speckled glazed ceramic vase, beeswax translucent candle, terracotta bowl on pleated linen, and brass dish.
2. **After the rain** (`@nightshift.city`) — Nighttime brick alley with flickering neon tubes, sodium street lamp, wet-asphalt clearcoat puddle reflections, and nocturnal fog.
3. **Material study No. 7** (`@form.lab`) — Cyclorama studio plinth with live cube-mapped mirror chrome, brushed anisotropic gold torus knot, frosted refractive glass, translucent jade, and matte rubber under softboxes.
4. **Last light at the point** (`@saltair.films`) — Physical atmospheric sunset sky with drifting clouds, animated planar-reflected ocean water, weathered sea stack, and rotating lighthouse beacon in sea haze.

## Twelve Realism Controls

Open **12 Controls** (or press `C`) to inspect or adjust any control live per reel:

1. **Procedural textures & surface detail** (`src/textures.js`) — UV-anchored, tileable seeded noise recipes (`plaster`, `wood`, `ceramic`, `terracotta`, `linen`, `brass`, `asphalt`, `brick`, `paper`, `rubber`, `brushed`, `rock`, `paint`, `water`).
2. **Normal maps & micro-relief** — Non-colour tangent-space normal maps generated from procedural height fields.
3. **Material roughness** — Per-material non-colour roughness maps preserving specular width differences.
4. **Golden-hour / motivated lighting** — Role-tagged `key`, `fill`, and `rim` rigs anchored to each scene's light sources.
5. **Soft shadows** — `PCFShadowMap` (Vogel-disk PCF) with per-scene radius and close-contact shadow bias.
6. **Ambient occlusion & contact depth** — Depth-aware bilateral screen-space AO pass (`src/pipeline.js`), masked away from emissive light sources and sky pixels.
7. **Subsurface scattering & translucency** — `MeshPhysicalMaterial` volume transmission/attenuation on beeswax, jade, and frosted glass while opaque surfaces stay opaque.
8. **Reflections** — Scene-baked PMREM IBL, live `CubeCamera` chrome reflections, clearcoat puddles, and planar `Water` reflections from real scene geometry.
9. **Volumetric fog & atmospheric depth** — Motivated `FogExp2` and lighthouse volumetric cone in exterior/night scenes; neutral in clear-air interior/studio reels.
10. **Bloom & highlight glow** — Thresholded `UnrealBloomPass` limited to emissive practicals and bright glints.
11. **Motion blur** — Depth-reprojected camera velocity blur and swipe-transition shutter blur (default 162° / 0.45 frame).
12. **ACES tone mapping & colour management** — Scene-linear HDR rendering with a single `ACESFilmicToneMapping` `OutputPass`.

## Controls

- **Swipe / drag** vertically, **mouse wheel**, **▲ / ▼** buttons, **dots**, or **`↑` / `↓` (`j` / `k`)** to switch reels with depth-pull 3D transitions.
- **Double-tap** or **`L`** to like, **`Space`** to play/pause, **`C`** to toggle the 12 Realism Controls panel.

## Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```