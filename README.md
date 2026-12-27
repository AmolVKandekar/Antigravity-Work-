# Three.js Reels & Interactive 3D / 4D Studio

> **A cinema-grade vertical 9:16 3D Reels feed + full interactive 3D/4D Drawing & CAD Modeling Studio** built with **Three.js `0.188`**, **Manifold-3D (WASM)**, **`three-bvh-csg`**, **GSAP**, and **Vite 8**.

![Three.js](https://img.shields.io/badge/Three.js-0.188-000000?style=flat-square&logo=threedotjs)
![Manifold-3D](https://img.shields.io/badge/Manifold--3D-WASM%20CAD-6366f1?style=flat-square)
![CSG](https://img.shields.io/badge/three--bvh--csg-Live%20Booleans-38bdf8?style=flat-square)
![Vite](https://img.shields.io/badge/Vite-8.4-646cff?style=flat-square&logo=vite)
![GSAP](https://img.shields.io/badge/GSAP-Motion-88ce02?style=flat-square&logo=greensock)

---

## Highlights

### 1. Vertical 9:16 3D Reels Feed (5 Procedural Scenes)
Swipe smoothly through five real-time 3D/4D scenes rendered through a unified HDR post-processing pipeline with all **12 Universal Realism Controls** editable live (`12 Controls` / press `C`):

| # | Reel | Handle | Visual Showcase |
|---|---|---|---|
| 1 | **Golden hour, slow light** | `@studio.atelier` | Low sun window light, spline-smoothed glazed ceramic vase, translucent beeswax candle, pleated linen, brass dish |
| 2 | **After the rain** | `@nightshift.city` | Rainy brick alley, flickering neon tubes, sodium street lamp, clearcoat wet-asphalt reflections, nocturnal fog |
| 3 | **Material study No. 7** | `@form.lab` | Live `CubeCamera` mirror chrome, anisotropic brushed gold torus knot, refractive frosted glass, jade, matte rubber |
| 4 | **Last light at the point** | `@saltair.films` | Physical atmospheric `Sky` with drifting sunset clouds, planar-reflected ocean `Water`, sea stack & rotating lighthouse beam |
| 5 | **4D Slice · Tesseract & 24-Cell** | `@hyper.math` | Live 4D `XW`/`YW`/`ZW` polytope rotations projected from $\mathbb{R}^4 \to \mathbb{R}^3$ around a dispersive refractive crystal core |

- **One-click WebM Reel Recording (`● Rec`)**: Captures the live 60fps WebGL canvas directly to a downloadable `.webm` video clip.
- **Depth-Pull 3D Swipe Transitions**: Spring-damped vertical swipe, wheel, keyboard (`↑`/`↓`), and shutter-matched swipe motion blur.

### 2. Interactive 3D / 4D Drawing & CAD Studio
Click **`3D / 4D Studio`** in the top bar to switch seamlessly into a full-viewport modeling and 4D drawing workshop:

- **Watertight CAD Solids (`manifold-3d` WASM)**: Generate precision machined manifold solids in memory via WebAssembly.
- **Live CSG Booleans (`three-bvh-csg` + `three-mesh-bvh`)**: Select two meshes (`Shift + Click` second mesh) and run **Union**, **Cut (Subtract)**, or **Intersect** interactively.
- **3D & 4D Freehand Ribbon Drawing**: Paint smooth metallic/iridescent 3D tube strokes directly in space — with optional **4D Wave** morphing over time.
- **4D Polytope Lab**: Spawn and switch between **8-Cell (Tesseract)**, **16-Cell**, **24-Cell**, and **Clifford 4D Torus**, with live **XW**, **YW**, and **W-Slice** sliders.
- **Transform Gizmo & PBR Materials**: Orbit, Move (`G`/`W`), Rotate (`R`/`E`), Scale (`S`), and swap between Clay, Brushed Gold, Mirror Chrome, Frosted Glass, Iridescent 4D, and Matte Rubber.
- **Import & Export**: Drag-and-drop Blender **`.glb`/`.gltf`**, **`.obj`**, **`.stl`**, or **Gaussian Splats (`.splat`/`.ply`)**, click **`🏠 Load Blender 3BHK Plan`** to inspect the Blender-authored 3 BHK home live in 3D, and export creations to **`.glb`** or **`.stl`**.

### 3. Parametric Blender 4.x 3 BHK Home Plan (`blender/`)
A complete, editable **~1,647 sq. ft. (`13.6 m × 10.4 m` + balconies) 3 BHK architectural model** generated via Blender Python (`bpy`) with 8 organized Collections, exact door/window cutouts, per-room PBR flooring, full furniture/fixtures, golden-hour Nishita sky, **AgX** color management, Cycles renders, and real-time `.glb` export — see [`blender/README.md`](./blender/README.md).

---

## Project Architecture

```text
├── index.html                   # Dual-mode UI shell (Reels Feed + 3D/4D Studio)
├── vite.config.js               # Vite 8 config + binary virtual asset plugins & code splitting
├── package.json                 # Dependencies & dev/build scripts
├── blender/                     # Parametric Blender 4.x 3 BHK Home Plan project
│   ├── README.md                # Room schedule, collections map & 5-phase enhancement plan
│   ├── build_3bhk_home.py       # Repeatable bpy generator (.blend + .glb + Cycles renders)
│   ├── 3bhk_home_plan.blend     # Editable Blender 4.x project file
│   ├── exports/                 # Real-time 3bhk_home_plan.glb for Three.js Studio
│   └── renders/                 # Top-down plan, isometric cutaway & living room Cycles renders
└── src/
    ├── main.js                  # App orchestrator, mode switcher, spring feed loop & recorder
    ├── style.css                # Glassmorphic 9:16 Reels + full-bleed Studio UI styling
    ├── core/
    │   ├── textures.js          # Controls 01–03: seeded tileable PBR colour/normal/roughness maps
    │   ├── reel.js              # Base Reel class & 12 Universal Realism Controls schema
    │   ├── pipeline.js          # Controls 06, 10, 11, 12: HDR prepass, bilateral AO, bloom, motion blur, ACES
    │   ├── hyper4d.js           # 4D rotation matrices (6 planes), W-projection & instanced 4D polytopes
    │   └── exporter.js          # 60fps WebM canvas recorder, GLB/STL exporters & multi-format asset importer
    ├── reels/
    │   ├── index.js             # Registry of all 5 generated reels
    │   ├── scenes.js            # Reels 1–4: Atelier, Neon Alley, Chrome Studio, Ocean Dusk
    │   └── hyperSpace4D.js      # Reel 5: 4D Hyper-Space (Tesseract + 16-Cell + refractive core)
    └── studio/
        ├── cadStudio.js         # Interactive CAD/CSG/Manifold-3D engine, 3D/4D brush & 3BHK GLB viewer
        └── studioUI.js          # Studio toolbar, 4D sliders, material swatches & drag-and-drop bindings
```

---

## Installed Tech Stack

| Package | Role in This Repo |
|---|---|
| `three` (`0.188.0`) | WebGL/WebGPU PBR engine, `Sky`, `Water`, `TransformControls`, `GLTFExporter`, `STLExporter`, Splat loaders |
| `manifold-3d` (`4.x` WASM) | Guaranteed watertight solid CAD geometry kernel loaded in-memory via `virtual:manifold-wasm` |
| `three-bvh-csg` + `three-mesh-bvh` | Fast BVH-accelerated real-time CSG booleans (`Union`, `Cut`, `Intersect`) on Three.js meshes |
| `gsap` | Smooth spring spawn animations and camera transitions |
| `lil-gui` | Live 12-control realism look-dev inspector per reel |
| `vite` (`8.x`) | Instant HMR dev server & chunk-split production bundler |

---

## Quick Start

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

### Keyboard Shortcuts

| Mode | Shortcut | Action |
|---|---|---|
| **Reels** | `↑` / `↓` or `k` / `j` | Previous / next reel |
| **Reels** | `Space` / `L` / `C` | Play–Pause / Like / Toggle 12 Realism Controls |
| **Studio** | `G` (`W`) / `R` (`E`) / `S` | Move / Rotate / Scale gizmo |
| **Studio** | `Shift + Click` / `Delete` | Pair second mesh for CSG / Delete selected |

---

## Roadmap: How We Can Take This Even Further

1. **Send Studio Creations Directly Into the Reels Feed** — One-click *"Publish to Reel"* button that turns any model or 4D sculpture built in Studio into Reel #6 with a turntable camera path and all 12 realism controls.
2. **WebGPU + TSL Cinema Pipeline** — Migrate [src/core/pipeline.js](src/core/pipeline.js) to Three.js r188 `WebGPURenderer` + TSL nodes for native **GTAO**, **Depth of Field (bokeh)**, **Godrays**, **AgX tone mapping**, and GPU compute particle systems.
3. **Keyframe Timeline & Audio-Reactive Reels** — Add a visual keyframe scrubber (Theatre.js / GSAP timeline) and Web Audio API FFT spectrum binding so 4D polytopes, lights, and shaders pulse to music beats.
4. **Parametric Sketch-to-Extrude & Undo/Redo Stack** — Add 2D vector sketch profiles (`ExtrudeGeometry` / `LatheGeometry` curve editor), multi-step command history (`Ctrl+Z` / `Ctrl+Y`), and cloud scene sharing.
5. **Deterministic 1080×1920 MP4 Export** — Frame-stepped WebCodecs / FFmpeg.wasm exporter for lossless 60fps vertical reels ready to post directly to Instagram Reels, TikTok, or YouTube Shorts.