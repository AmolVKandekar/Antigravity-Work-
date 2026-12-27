# Blender 3 BHK Modern Home Plan

Built parametrically with **Blender 4.0.2 Python (`bpy`)** using clean, quad-based architecture, real-world metric dimensions, AgX color management, physical golden-hour Nishita sky lighting, and modular Collections so every room, wall, door, roof, and furniture item can be refined step by step.

## Files

- [`build_3bhk_home.py`](./build_3bhk_home.py) — Repeatable parametric Blender Python generator (`bpy`)
- [`3bhk_home_plan.blend`](./3bhk_home_plan.blend) — Editable Blender 4.x project with 8 organized Collections & 3 cameras
- [`exports/3bhk_home_plan.glb`](./exports/3bhk_home_plan.glb) — Clean real-time GLB export (also loadable inside the web **3D / 4D Studio** via **Load Blender 3BHK Plan**)
- [`renders/`](./renders/) — Cycles architectural renders (`01_topdown_plan.png`, `02_isometric_cutaway.png`, `03_living_perspective.png`)

## Architectural Room Schedule (~1,647 sq. ft. Total)

- **Main Footprint**: `13.6 m × 10.4 m` (`141.4 m²` / `~1,522 sq. ft.`) + `11.6 m²` (`125 sq. ft.`) Balconies
- **Exterior Walls**: `0.23 m` (9") · **Interior Partitions**: `0.12 m` (4.5") · **Clear Height**: `3.05 m` (10 ft)

| Room / Zone | Dimensions (m) | Area (m² / sq. ft.) | Key Features |
|---|---:|---:|---|
| **Living + Dining Hall** | `4.8 × 6.4` | `30.7 m²` (`330 sf`) | L-sofa, walnut coffee table, 65" TV unit, 6-seater dining table, Italian marble floor |
| **Main Entry Foyer** | `4.4 × 2.4` | `10.6 m²` (`114 sf`) | East teak entrance door, walnut console + brass mirror, accent bench |
| **South Balcony** | `4.8 × 1.5` | `7.2 m²` (`78 sf`) | 2.6 m sliding glass door, glass & dark-aluminium railing, teak chairs |
| **Kitchen (SE / Agni)** | `4.4 × 4.0` | `17.6 m²` (`189 sf`) | L-shaped granite counter, 4-burner hob, sink, overhead cabinets, island + 2 stools, fridge |
| **Utility Balcony** | `1.3 × 3.4` | `4.4 m²` (`48 sf`) | Direct kitchen door, washing machine bay, glass balustrade |
| **Master Bedroom (BR-1, SW)** | `4.4 × 4.4` | `19.4 m²` (`208 sf`) | King bed + nightstands + lamps, sliding wardrobe, engineered oak floor |
| **Master Attached Bath (B-1)** | `2.5 × 2.0` | `5.0 m²` (`54 sf`) | Glass walk-in shower, floating vanity + basin, WC, West ventilator |
| **Common Bath (B-2)** | `1.9 × 2.0` | `3.8 m²` (`41 sf`) | Shared guest / BR-2 bath with shower enclosure, vanity & WC |
| **Bedroom 2 (NW)** | `4.4 × 4.0` | `17.6 m²` (`189 sf`) | Queen bed, built-in wardrobe, study desk, dual-aspect cross-ventilation |
| **North Study / Lounge** | `3.0 × 4.0` | `12.0 m²` (`129 sf`) | Built-in walnut desk, bookshelf, North window overlooking lawn |
| **Bedroom 3 (NE)** | `4.4 × 4.0` | `17.6 m²` (`189 sf`) | Queen bed, wardrobe, dresser, direct attached bathroom |
| **Attached Bath (B-3)** | `1.8 × 2.6` | `4.7 m²` (`50 sf`) | Shower enclosure, vanity, WC, North ventilator |

## Blender Collection Hierarchy

1. `01_Floors_And_Slabs` — Site lawn, plinth slabs, per-room marble/oak/tile/deck floors
2. `02_Walls_Exterior` — 0.23 m perimeter walls with exact window & door cutouts
3. `03_Walls_Interior` — 0.12 m interior partitions with seamless T-junctions
4. `04_Doors_And_Windows` — Teak/oak doors, aluminium glazed windows, sliding balcony door, glass railings
5. `05_Furniture_And_Fixtures` — Full furniture & kitchen/bath fixtures across all rooms
6. `06_Roof_And_Ceiling` — Removable roof/ceiling slab (hidden for cutaway/plan, enabled for interior shots)
7. `06b_Wall_CutCaps` — Crisp dark charcoal architectural cut-top caps for plan/cutaway clarity
8. `07_Lighting_And_Cameras` — Golden-hour Nishita sky, interior fill area lights, and 3 cameras (`Cam_Plan_TopDown`, `Cam_Iso_Cutaway`, `Cam_Living_Interior`)

## Regenerate Locally

```bash
# Build .blend, export .glb, and render all 3 views
blender --background --python blender/build_3bhk_home.py

# Fast interior-only re-render while iterating on living room lighting/decor
blender --background --python blender/build_3bhk_home.py -- --only-interior
```

## Step-by-Step Enhancement Plan

- **Phase 1 (Complete)**: Parametric 3 BHK architectural shell, exact door/window cutouts, room zoning, baseline furniture, Nishita sky, AgX tone mapping, Cycles renders & GLB export.
- **Phase 2 (Next)**: False ceiling with recessed warm LED cove strips, pendant dining chandelier, curtains/sheers, wall panelling behind TV & Master headboard, and decorative wall art.
- **Phase 3**: Detailed modular kitchen appliances (chimney hood, microwave tower, faucet, backsplash tiles) + bathroom mirrors, towel warmers, and vanity backlit LEDs.
- **Phase 4**: Full exterior elevation (parapet, cantilever chajjas/pergola over balcony, driveway/compound wall, trees & garden lighting).
- **Phase 5**: Animated 9:16 architectural walkthrough camera reel rendered in Blender AND playable live inside the Three.js Reels Feed.
