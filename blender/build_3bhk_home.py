"""
Parametric 3 BHK Modern Home Plan Generator for Blender 4.x
Footprint: 13.6 m x 10.4 m (141.4 m² / ~1,522 sq.ft) + 11.6 m² Balconies (~1,647 sq.ft total)

Layout (X: West -> East, Y: South -> North, Z: Up):
  - South Balcony       : X [4.4, 9.2],  Y [-1.5, 0.0]
  - Main Entry Foyer    : X [9.2, 13.6], Y [0.0, 2.4]
  - Living + Dining     : X [4.4, 9.2],  Y [0.0, 6.4]
  - Kitchen             : X [9.2, 13.6], Y [2.4, 6.4]
  - Utility Balcony     : X [13.6, 14.9], Y [2.4, 5.8]
  - Master Bedroom (BR1): X [0.0, 4.4],  Y [0.0, 4.4]
  - Master Bath (B1)    : X [0.0, 2.5],  Y [4.4, 6.4]
  - Common Bath (B2)    : X [2.5, 4.4],  Y [4.4, 6.4]
  - Bedroom 2 (NW)      : X [0.0, 4.4],  Y [6.4, 10.4]
  - North Study Lounge  : X [4.4, 7.4],  Y [6.4, 10.4]
  - Lobby to BR3        : X [7.4, 9.2],  Y [6.4, 7.8]
  - Attached Bath (B3)  : X [7.4, 9.2],  Y [7.8, 10.4]
  - Bedroom 3 (NE)      : X [9.2, 13.6], Y [6.4, 10.4]

Usage:
  blender --background --python blender/build_3bhk_home.py
"""

import math
import os
import bpy
from mathutils import Vector

# ---------------------------------------------------------------------------
# Project Paths & Global Dimensions (meters)
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
BLEND_OUT = os.path.join(SCRIPT_DIR, "3bhk_home_plan.blend")
RENDERS_DIR = os.path.join(SCRIPT_DIR, "renders")
EXPORTS_DIR = os.path.join(SCRIPT_DIR, "exports")
GLB_OUT = os.path.join(EXPORTS_DIR, "3bhk_home_plan.glb")

os.makedirs(RENDERS_DIR, exist_ok=True)
os.makedirs(EXPORTS_DIR, exist_ok=True)

W_TOTAL = 13.6
D_TOTAL = 10.4
H_WALL = 3.05
T_EXT = 0.23
T_INT = 0.12
SLAB_T = 0.18


# ---------------------------------------------------------------------------
# Scene & Collection Helpers
# ---------------------------------------------------------------------------
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.length_unit = "METERS"
    return scene


def make_collection(name, parent=None):
    col = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col


def link_to(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def set_bsdf_input(bsdf, names, value):
    for n in (names if isinstance(names, (list, tuple)) else [names]):
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = value
            return


# ---------------------------------------------------------------------------
# Procedural PBR Material Library (Controls 01-03, 07, 08)
# ---------------------------------------------------------------------------
def build_materials():
    mats = {}

    def make_pbr(
        name,
        color,
        roughness=0.5,
        metallic=0.0,
        noise_scale=12.0,
        noise_amp=0.04,
        bump_strength=0.06,
        coat=0.0,
        sheen=0.0,
        transmission=0.0,
        ior=1.45,
        color2=None,
    ):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        nt.nodes.clear()

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        out.location = (520, 0)

        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.location = (220, 0)
        set_bsdf_input(bsdf, "Base Color", (*color, 1.0))
        set_bsdf_input(bsdf, "Roughness", roughness)
        set_bsdf_input(bsdf, "Metallic", metallic)
        set_bsdf_input(bsdf, "IOR", ior)
        set_bsdf_input(bsdf, ["Coat Weight", "Clearcoat"], coat)
        set_bsdf_input(bsdf, ["Sheen Weight", "Sheen"], sheen)
        set_bsdf_input(bsdf, ["Transmission Weight", "Transmission"], transmission)
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

        if noise_scale > 0 and (noise_amp > 0 or bump_strength > 0):
            tc = nt.nodes.new("ShaderNodeTexCoord")
            tc.location = (-640, 0)
            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.location = (-400, 0)
            noise.inputs["Scale"].default_value = noise_scale
            noise.inputs["Detail"].default_value = 6.0
            noise.inputs["Roughness"].default_value = 0.58
            nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])

            if color2 is not None:
                mix = nt.nodes.new("ShaderNodeMix")
                mix.data_type = "RGBA"
                mix.location = (-80, 140)
                mix.inputs["A"].default_value = (*color, 1.0)
                mix.inputs["B"].default_value = (*color2, 1.0)
                nt.links.new(noise.outputs["Fac"], mix.inputs["Factor"])
                nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

            if noise_amp > 0:
                mrange = nt.nodes.new("ShaderNodeMapRange")
                mrange.location = (-80, -40)
                mrange.inputs["To Min"].default_value = max(0.02, roughness - noise_amp)
                mrange.inputs["To Max"].default_value = min(0.98, roughness + noise_amp)
                nt.links.new(noise.outputs["Fac"], mrange.inputs["Value"])
                nt.links.new(mrange.outputs["Result"], bsdf.inputs["Roughness"])

            if bump_strength > 0:
                bump = nt.nodes.new("ShaderNodeBump")
                bump.location = (-40, -240)
                bump.inputs["Strength"].default_value = bump_strength
                bump.inputs["Distance"].default_value = 0.008
                nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
                nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        mats[name] = mat
        return mat

    # Architectural surfaces
    make_pbr("Wall_Plaster", (0.84, 0.80, 0.75), roughness=0.84, noise_scale=8.0, noise_amp=0.05, bump_strength=0.04, color2=(0.78, 0.74, 0.69))
    make_pbr("Wall_Exterior", (0.74, 0.70, 0.65), roughness=0.88, noise_scale=14.0, noise_amp=0.06, bump_strength=0.08, color2=(0.68, 0.64, 0.59))
    make_pbr("Wall_CutTop", (0.14, 0.16, 0.20), roughness=0.72, noise_scale=0, bump_strength=0)
    make_pbr("Slab_Concrete", (0.36, 0.37, 0.39), roughness=0.86, noise_scale=10.0, noise_amp=0.06, bump_strength=0.07, color2=(0.30, 0.31, 0.33))

    # Floors per zone
    make_pbr("Floor_Marble", (0.88, 0.85, 0.80), roughness=0.16, noise_scale=2.2, noise_amp=0.05, bump_strength=0.015, coat=0.35, color2=(0.74, 0.71, 0.67))
    make_pbr("Floor_Oak", (0.48, 0.33, 0.20), roughness=0.40, noise_scale=9.0, noise_amp=0.08, bump_strength=0.05, color2=(0.35, 0.23, 0.13))
    make_pbr("Floor_KitchenTile", (0.58, 0.56, 0.52), roughness=0.44, noise_scale=6.0, noise_amp=0.06, bump_strength=0.04, color2=(0.50, 0.48, 0.45))
    make_pbr("Floor_BathTile", (0.64, 0.68, 0.70), roughness=0.38, noise_scale=8.0, noise_amp=0.05, bump_strength=0.04, color2=(0.56, 0.61, 0.64))
    make_pbr("Floor_Balcony", (0.44, 0.40, 0.36), roughness=0.76, noise_scale=12.0, noise_amp=0.08, bump_strength=0.09, color2=(0.36, 0.32, 0.28))

    # Doors, windows, metals, glass
    make_pbr("Wood_Teak", (0.30, 0.17, 0.09), roughness=0.36, noise_scale=11.0, noise_amp=0.06, bump_strength=0.05, coat=0.2, color2=(0.21, 0.11, 0.05))
    make_pbr("Wood_Walnut", (0.24, 0.15, 0.09), roughness=0.42, noise_scale=10.0, noise_amp=0.06, bump_strength=0.04, color2=(0.17, 0.10, 0.06))
    make_pbr("Wood_LightOak", (0.62, 0.47, 0.31), roughness=0.44, noise_scale=9.0, noise_amp=0.06, bump_strength=0.04, color2=(0.52, 0.38, 0.24))
    make_pbr("Metal_DarkAlum", (0.10, 0.11, 0.13), roughness=0.34, metallic=0.88, noise_scale=25.0, noise_amp=0.04, bump_strength=0.02)
    make_pbr("Metal_Steel", (0.76, 0.78, 0.80), roughness=0.22, metallic=0.96, noise_scale=30.0, noise_amp=0.04, bump_strength=0.015)
    make_pbr("Metal_Brass", (0.82, 0.63, 0.30), roughness=0.24, metallic=0.96, noise_scale=24.0, noise_amp=0.04, bump_strength=0.02)
    make_pbr("Glass_Clear", (0.86, 0.94, 0.96), roughness=0.03, metallic=0.0, noise_scale=0, bump_strength=0, transmission=0.88, ior=1.52)

    # Furniture fabrics, counters & fixtures
    make_pbr("Fabric_Sofa", (0.68, 0.64, 0.58), roughness=0.90, noise_scale=35.0, noise_amp=0.04, bump_strength=0.06, sheen=0.65, color2=(0.61, 0.57, 0.52))
    make_pbr("Fabric_AccentTeal", (0.18, 0.38, 0.42), roughness=0.88, noise_scale=30.0, noise_amp=0.04, bump_strength=0.05, sheen=0.6)
    make_pbr("Fabric_Terracotta", (0.64, 0.31, 0.22), roughness=0.88, noise_scale=30.0, noise_amp=0.04, bump_strength=0.05, sheen=0.6)
    make_pbr("Fabric_BedWhite", (0.91, 0.90, 0.88), roughness=0.86, noise_scale=28.0, noise_amp=0.04, bump_strength=0.04, sheen=0.5)
    make_pbr("Fabric_BedSage", (0.43, 0.52, 0.44), roughness=0.88, noise_scale=28.0, noise_amp=0.04, bump_strength=0.05, sheen=0.55)
    make_pbr("Fabric_BedNavy", (0.17, 0.24, 0.38), roughness=0.88, noise_scale=28.0, noise_amp=0.04, bump_strength=0.05, sheen=0.55)
    make_pbr("Fabric_Rug", (0.76, 0.71, 0.63), roughness=0.95, noise_scale=42.0, noise_amp=0.03, bump_strength=0.10, sheen=0.4, color2=(0.66, 0.61, 0.54))
    make_pbr("Stone_Granite", (0.11, 0.11, 0.12), roughness=0.18, noise_scale=22.0, noise_amp=0.05, bump_strength=0.02, coat=0.4, color2=(0.18, 0.18, 0.19))
    make_pbr("Cabinet_Cream", (0.84, 0.82, 0.77), roughness=0.34, noise_scale=8.0, noise_amp=0.03, bump_strength=0.015, coat=0.2)
    make_pbr("Ceramic_White", (0.94, 0.94, 0.93), roughness=0.12, noise_scale=0, bump_strength=0, coat=0.6)
    make_pbr("Screen_TV", (0.02, 0.025, 0.03), roughness=0.08, metallic=0.1, noise_scale=0, bump_strength=0, coat=0.7)
    make_pbr("Foliage_Green", (0.16, 0.34, 0.14), roughness=0.56, noise_scale=18.0, noise_amp=0.08, bump_strength=0.06, color2=(0.24, 0.44, 0.18))
    make_pbr("Soil_Dark", (0.16, 0.11, 0.08), roughness=0.94, noise_scale=24.0, noise_amp=0.04, bump_strength=0.12)
    make_pbr("Site_Grass", (0.24, 0.33, 0.21), roughness=0.92, noise_scale=4.0, noise_amp=0.06, bump_strength=0.08, color2=(0.19, 0.27, 0.17))

    # Warm emissive for lamps
    lamp = bpy.data.materials.new("Lamp_WarmGlow")
    lamp.use_nodes = True
    bsdf = lamp.node_tree.nodes.get("Principled BSDF")
    set_bsdf_input(bsdf, "Base Color", (1.0, 0.86, 0.64, 1.0))
    set_bsdf_input(bsdf, ["Emission Color", "Emission"], (1.0, 0.76, 0.45, 1.0))
    set_bsdf_input(bsdf, "Emission Strength", 6.0)
    mats["Lamp_WarmGlow"] = lamp

    return mats


# ---------------------------------------------------------------------------
# Geometry Builders (Clean, Quad-Based, Exact World Coordinates)
# ---------------------------------------------------------------------------
def add_box(name, x0, y0, z0, x1, y1, z1, mat, col, bevel=0.0):
    cx, cy, cz = (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5
    sx, sy, sz = abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)
    if sx < 1e-4 or sy < 1e-4 or sz < 1e-4:
        return None
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, cz))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        obj.data.materials.append(mat)
    if bevel > 0:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return link_to(obj, col)


def add_cylinder(name, x, y, z0, z1, radius, mat, col, segs=24):
    h = abs(z1 - z0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=radius, depth=h, location=(x, y, (z0 + z1) * 0.5))
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    return link_to(obj, col)


def add_wall_with_openings(name_prefix, axis, fixed_pos, start, end, thickness, height, openings, mat, col, door_col=None, mats=None, cap_col=None):
    """
    Build clean wall segments along X (axis='X', fixed_pos=y) or Y (axis='Y', fixed_pos=x),
    carving exact rectangular openings: list of dicts {s0, s1, z0, z1, kind, swing}.
    """
    openings = sorted(openings, key=lambda o: o["s0"])
    half_t = thickness * 0.5
    cursor = start
    idx = 0

    def wall_piece(s0, s1, z0, z1, tag):
        nonlocal idx
        if s1 - s0 < 0.005 or z1 - z0 < 0.005:
            return
        idx += 1
        if axis == "X":
            add_box(f"{name_prefix}_{tag}_{idx}", s0, fixed_pos - half_t, z0, s1, fixed_pos + half_t, z1, mat, col)
        else:
            add_box(f"{name_prefix}_{tag}_{idx}", fixed_pos - half_t, s0, z0, fixed_pos + half_t, s1, z1, mat, col)

    for op in openings:
        s0, s1, z0, z1 = op["s0"], op["s1"], op["z0"], op["z1"]
        wall_piece(cursor, s0, 0.0, height, "Seg")
        if z0 > 0.005:
            wall_piece(s0, s1, 0.0, z0, "Sill")
        if z1 < height - 0.005:
            wall_piece(s0, s1, z1, height, "Lintel")
        if door_col and mats:
            build_opening_assembly(f"{name_prefix}_Open_{idx}", axis, fixed_pos, thickness, op, door_col, mats)
        cursor = s1

    wall_piece(cursor, end, 0.0, height, "End")

    # Crisp dark architectural top cap for plan & cutaway views
    if cap_col is not None and mats is not None:
        cap_m = mats["Wall_CutTop"]
        if axis == "X":
            add_box(f"{name_prefix}_Cap", start, fixed_pos - half_t, height, end, fixed_pos + half_t, height + 0.014, cap_m, cap_col)
        else:
            add_box(f"{name_prefix}_Cap", fixed_pos - half_t, start, height, fixed_pos + half_t, end, height + 0.014, cap_m, cap_col)


def build_opening_assembly(name, axis, fixed_pos, wall_t, op, col, mats):
    """Add architectural frame, glass panes, sills, or slightly ajar door leaves inside an opening."""
    s0, s1, z0, z1 = op["s0"], op["s1"], op["z0"], op["z1"]
    kind = op.get("kind", "window")
    frame_t = 0.055
    frame_d = wall_t + 0.02

    def box_local(tag, ls0, ls1, ld0, ld1, lz0, lz1, mat):
        if axis == "X":
            return add_box(f"{name}_{tag}", ls0, fixed_pos + ld0, lz0, ls1, fixed_pos + ld1, lz1, mat, col)
        return add_box(f"{name}_{tag}", fixed_pos + ld0, ls0, lz0, fixed_pos + ld1, ls1, lz1, mat, col)

    if kind == "portal":
        # Clean cased timber architrave around open Dining/Kitchen & Living/Foyer portals
        m = mats["Wood_LightOak"]
        box_local("JambL", s0, s0 + 0.04, -frame_d * 0.5, frame_d * 0.5, z0, z1, m)
        box_local("JambR", s1 - 0.04, s1, -frame_d * 0.5, frame_d * 0.5, z0, z1, m)
        box_local("Head", s0, s1, -frame_d * 0.5, frame_d * 0.5, z1 - 0.04, z1, m)
        return

    if kind in ("window", "ventilator"):
        fm = mats["Metal_DarkAlum"]
        gm = mats["Glass_Clear"]
        box_local("FrameL", s0, s0 + frame_t, -0.04, 0.04, z0, z1, fm)
        box_local("FrameR", s1 - frame_t, s1, -0.04, 0.04, z0, z1, fm)
        box_local("FrameB", s0, s1, -0.04, 0.04, z0, z0 + frame_t, fm)
        box_local("FrameT", s0, s1, -0.04, 0.04, z1 - frame_t, z1, fm)
        # Window stone sill
        box_local("Sill", s0 - 0.03, s1 + 0.03, -frame_d * 0.5 - 0.02, frame_d * 0.5 + 0.02, z0 - 0.025, z0 + 0.01, mats["Floor_Marble"])
        # Center mullion for wide windows
        if s1 - s0 > 1.1:
            mid = (s0 + s1) * 0.5
            box_local("Mullion", mid - 0.02, mid + 0.02, -0.035, 0.035, z0 + frame_t, z1 - frame_t, fm)
        box_local("Glass", s0 + frame_t, s1 - frame_t, -0.008, 0.008, z0 + frame_t, z1 - frame_t, gm)
        return

    if kind == "slider":
        # Wide 2-panel sliding balcony glass door
        fm = mats["Metal_DarkAlum"]
        gm = mats["Glass_Clear"]
        box_local("TrackB", s0, s1, -0.06, 0.06, z0, z0 + 0.04, fm)
        box_local("TrackT", s0, s1, -0.06, 0.06, z1 - 0.05, z1, fm)
        box_local("JambL", s0, s0 + 0.05, -0.06, 0.06, z0, z1, fm)
        box_local("JambR", s1 - 0.05, s1, -0.06, 0.06, z0, z1, fm)
        mid = (s0 + s1) * 0.5
        # Left fixed panel + right slightly slid-open panel
        for p_idx, (ps0, ps1, depth_off) in enumerate([(s0 + 0.05, mid + 0.02, -0.02), (mid - 0.35, s1 - 0.38, 0.02)]):
            box_local(f"PaneL_{p_idx}", ps0, ps0 + 0.045, depth_off - 0.02, depth_off + 0.02, z0 + 0.04, z1 - 0.05, fm)
            box_local(f"PaneR_{p_idx}", ps1 - 0.045, ps1, depth_off - 0.02, depth_off + 0.02, z0 + 0.04, z1 - 0.05, fm)
            box_local(f"Glass_{p_idx}", ps0 + 0.045, ps1 - 0.045, depth_off - 0.007, depth_off + 0.007, z0 + 0.08, z1 - 0.09, gm)
        return

    if kind in ("door", "main_door"):
        wood = mats["Wood_Teak"] if kind == "main_door" else mats["Wood_LightOak"]
        frame_mat = mats["Wood_Teak"]
        box_local("JambL", s0, s0 + 0.045, -frame_d * 0.5, frame_d * 0.5, z0, z1, frame_mat)
        box_local("JambR", s1 - 0.045, s1, -frame_d * 0.5, frame_d * 0.5, z0, z1, frame_mat)
        box_local("Head", s0, s1, -frame_d * 0.5, frame_d * 0.5, z1 - 0.045, z1, frame_mat)

        # Door leaf hinged at s0, opened 30 deg so room entry reads cleanly in floor plan
        leaf_w = (s1 - s0) - 0.095
        leaf_h = (z1 - z0) - 0.055
        leaf_t = 0.042
        swing_dir = op.get("swing", 1)
        angle = math.radians(32.0 * swing_dir)

        bpy.ops.mesh.primitive_cube_add(size=1.0)
        leaf = bpy.context.active_object
        leaf.name = f"{name}_Leaf"
        if axis == "X":
            leaf.scale = (leaf_w, leaf_t, leaf_h)
            bpy.ops.object.transform_apply(scale=True)
            # Shift origin to hinge edge
            for v in leaf.data.vertices:
                v.co.x += leaf_w * 0.5
                v.co.z += leaf_h * 0.5
            leaf.location = (s0 + 0.048, fixed_pos, z0 + 0.005)
            leaf.rotation_euler = (0.0, 0.0, angle)
        else:
            leaf.scale = (leaf_t, leaf_w, leaf_h)
            bpy.ops.object.transform_apply(scale=True)
            for v in leaf.data.vertices:
                v.co.y += leaf_w * 0.5
                v.co.z += leaf_h * 0.5
            leaf.location = (fixed_pos, s0 + 0.048, z0 + 0.005)
            leaf.rotation_euler = (0.0, 0.0, angle)
        leaf.data.materials.append(wood)
        link_to(leaf, col)


# ---------------------------------------------------------------------------
# Furniture & Fixture Builders (Real-World Proportions)
# ---------------------------------------------------------------------------
def build_bed(name, cx, cy, w, l, rot_deg, duvet_mat, mats, col):
    """Build a modern platform bed with headboard, mattress, duvet, 2 pillows, and nightstands."""
    parent = bpy.data.objects.new(name, None)
    parent.location = (cx, cy, 0.0)
    parent.rotation_euler = (0.0, 0.0, math.radians(rot_deg))
    link_to(parent, col)

    def part(tag, x0, y0, z0, x1, y1, z1, mat, bevel=0.015):
        o = add_box(f"{name}_{tag}", x0, y0, z0, x1, y1, z1, mat, col, bevel=bevel)
        o.parent = parent
        return o

    # Headboard along local -Y edge
    part("Headboard", -w * 0.52, -l * 0.5, 0.0, w * 0.52, -l * 0.5 + 0.10, 1.12, mats["Wood_Walnut"], 0.015)
    part("HeadCushion", -w * 0.48, -l * 0.5 + 0.09, 0.45, w * 0.48, -l * 0.5 + 0.16, 1.06, mats["Fabric_Sofa"], 0.02)
    # Bed frame & mattress
    part("Frame", -w * 0.5, -l * 0.46, 0.08, w * 0.5, l * 0.5, 0.30, mats["Wood_Walnut"], 0.01)
    part("Mattress", -w * 0.47, -l * 0.42, 0.30, w * 0.47, l * 0.48, 0.50, mats["Fabric_BedWhite"], 0.03)
    # Folded duvet cover on lower 70%
    part("Duvet", -w * 0.49, -l * 0.10, 0.36, w * 0.49, l * 0.50, 0.54, duvet_mat, 0.03)
    # Two pillows
    part("PillowL", -w * 0.42, -l * 0.39, 0.50, -0.04, -l * 0.16, 0.64, mats["Fabric_BedWhite"], 0.04)
    part("PillowR", 0.04, -l * 0.39, 0.50, w * 0.42, -l * 0.16, 0.64, mats["Fabric_BedWhite"], 0.04)
    # Bedside nightstands + warm bedside lamps
    for side, sx in [("L", -w * 0.5 - 0.28), ("R", w * 0.5 + 0.28)]:
        part(f"Nightstand_{side}", sx - 0.22, -l * 0.48, 0.0, sx + 0.22, -l * 0.12, 0.48, mats["Wood_LightOak"], 0.01)
        shade = add_cylinder(f"{name}_Lamp_{side}", sx, -l * 0.32, 0.56, 0.74, 0.09, mats["Lamp_WarmGlow"], col, 20)
        shade.parent = parent
        base = add_cylinder(f"{name}_LampBase_{side}", sx, -l * 0.32, 0.48, 0.57, 0.045, mats["Metal_Brass"], col, 16)
        base.parent = parent


def build_wardrobe(name, x0, y0, x1, y1, mats, col):
    add_box(f"{name}_Carcass", x0, y0, 0.0, x1, y1, 2.35, mats["Wood_LightOak"], col, bevel=0.008)
    # Subtle handle strips
    cx, cy = (x0 + x1) * 0.5, (y0 + y1) * 0.5
    if (x1 - x0) > (y1 - y0):
        add_box(f"{name}_Trim", x0 + 0.04, y0 - 0.01, 0.06, x1 - 0.04, y1 + 0.01, 2.30, mats["Cabinet_Cream"], col, bevel=0.005)
        add_box(f"{name}_Handle", cx - 0.015, y0 - 0.025, 0.95, cx + 0.015, y1 + 0.025, 1.45, mats["Metal_Brass"], col)
    else:
        add_box(f"{name}_Trim", x0 - 0.01, y0 + 0.04, 0.06, x1 + 0.01, y1 - 0.04, 2.30, mats["Cabinet_Cream"], col, bevel=0.005)
        add_box(f"{name}_Handle", x0 - 0.025, cy - 0.015, 0.95, x1 + 0.025, cy + 0.015, 1.45, mats["Metal_Brass"], col)


def build_bathroom_fixtures(name, x0, y0, x1, y1, layout, mats, col):
    """Populate a bathroom with a glass shower zone, floating vanity + basin + mirror, and WC."""
    if layout == "bath1":
        # Master Bath: X [0.23, 2.44], Y [4.46, 6.34]
        add_box(f"{name}_ShowerTray", x0, y0 + 0.05, 0.0, x0 + 0.95, y1 - 0.05, 0.04, mats["Ceramic_White"], col)
        add_box(f"{name}_ShowerGlass", x0 + 0.95, y0 + 0.55, 0.04, x0 + 0.97, y1 - 0.05, 2.15, mats["Glass_Clear"], col)
        # Vanity along North wall
        add_box(f"{name}_Vanity", x0 + 1.15, y1 - 0.50, 0.45, x1 - 0.10, y1 - 0.02, 0.84, mats["Wood_Walnut"], col, 0.01)
        add_box(f"{name}_Counter", x0 + 1.14, y1 - 0.52, 0.84, x1 - 0.09, y1 - 0.01, 0.87, mats["Ceramic_White"], col, 0.005)
        add_cylinder(f"{name}_Basin", (x0 + 1.15 + x1 - 0.10) * 0.5, y1 - 0.27, 0.87, 0.96, 0.19, mats["Ceramic_White"], col)
        # WC on East wall
        add_box(f"{name}_WCTank", x1 - 0.18, y0 + 0.55, 0.35, x1 - 0.02, y0 + 0.95, 0.82, mats["Ceramic_White"], col, 0.015)
        add_box(f"{name}_WCBowl", x1 - 0.62, y0 + 0.57, 0.18, x1 - 0.16, y0 + 0.93, 0.42, mats["Ceramic_White"], col, 0.04)
    elif layout == "bath2":
        # Common Bath: X [2.56, 4.34], Y [4.46, 6.34]
        add_box(f"{name}_ShowerTray", x0, y0 + 0.04, 0.0, x0 + 0.85, y0 + 0.95, 0.04, mats["Ceramic_White"], col)
        add_box(f"{name}_ShowerGlass", x0 + 0.85, y0 + 0.04, 0.04, x0 + 0.87, y0 + 0.95, 2.15, mats["Glass_Clear"], col)
        add_box(f"{name}_Vanity", x0 + 0.10, y1 - 0.48, 0.45, x0 + 0.98, y1 - 0.02, 0.84, mats["Wood_LightOak"], col, 0.01)
        add_cylinder(f"{name}_Basin", x0 + 0.54, y1 - 0.25, 0.84, 0.94, 0.18, mats["Ceramic_White"], col)
        add_box(f"{name}_WCTank", x1 - 0.65, y0 + 0.02, 0.35, x1 - 0.25, y0 + 0.18, 0.82, mats["Ceramic_White"], col, 0.015)
        add_box(f"{name}_WCBowl", x1 - 0.63, y0 + 0.16, 0.18, x1 - 0.27, y0 + 0.62, 0.42, mats["Ceramic_White"], col, 0.04)
    else:
        # Attached Bath-3: X [7.46, 9.14], Y [7.86, 10.17]
        add_box(f"{name}_ShowerTray", x0 + 0.04, y1 - 0.92, 0.0, x1 - 0.04, y1 - 0.02, 0.04, mats["Ceramic_White"], col)
        add_box(f"{name}_ShowerGlass", x0 + 0.04, y1 - 0.92, 0.04, x0 + 1.05, y1 - 0.90, 2.15, mats["Glass_Clear"], col)
        add_box(f"{name}_Vanity", x0 + 0.02, y0 + 0.25, 0.45, x0 + 0.48, y0 + 1.12, 0.84, mats["Wood_Walnut"], col, 0.01)
        add_cylinder(f"{name}_Basin", x0 + 0.25, y0 + 0.68, 0.84, 0.94, 0.18, mats["Ceramic_White"], col)
        add_box(f"{name}_WCTank", x0 + 0.02, y0 + 1.28, 0.35, x0 + 0.18, y0 + 1.68, 0.82, mats["Ceramic_White"], col, 0.015)
        add_box(f"{name}_WCBowl", x0 + 0.16, y0 + 1.30, 0.18, x0 + 0.62, y0 + 1.66, 0.42, mats["Ceramic_White"], col, 0.04)


def build_potted_plant(name, x, y, mats, col):
    add_cylinder(f"{name}_Pot", x, y, 0.0, 0.38, 0.17, mats["Ceramic_White"], col, 20)
    add_cylinder(f"{name}_Soil", x, y, 0.34, 0.39, 0.15, mats["Soil_Dark"], col, 16)
    add_cylinder(f"{name}_Stem", x, y, 0.36, 0.95, 0.018, mats["Wood_Walnut"], col, 10)
    for idx, (dx, dy, dz, r) in enumerate([
        (0.0, 0.0, 1.08, 0.22),
        (0.14, 0.08, 0.92, 0.16),
        (-0.14, -0.06, 0.96, 0.17),
        (0.05, -0.14, 0.84, 0.15),
        (-0.08, 0.14, 0.86, 0.15),
    ]):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(x + dx, y + dy, dz))
        leaf = bpy.context.active_object
        leaf.name = f"{name}_Crown_{idx}"
        bpy.ops.object.shade_smooth()
        leaf.data.materials.append(mats["Foliage_Green"])
        link_to(leaf, col)


# ---------------------------------------------------------------------------
# Main 3 BHK Home Plan Assembly
# ---------------------------------------------------------------------------
def build_3bhk_home():
    scene = reset_scene()
    mats = build_materials()

    col_floors = make_collection("01_Floors_And_Slabs")
    col_ext = make_collection("02_Walls_Exterior")
    col_int = make_collection("03_Walls_Interior")
    col_open = make_collection("04_Doors_And_Windows")
    col_furn = make_collection("05_Furniture_And_Fixtures")
    col_roof = make_collection("06_Roof_And_Ceiling")
    col_caps = make_collection("06b_Wall_CutCaps")
    col_cam = make_collection("07_Lighting_And_Cameras")

    # ── 1. Site Ground & Plinth Slab + Per-Room Finished Floors ─────────────
    site_ground = add_box("Site_Ground", -60.0, -60.0, -0.45, 80.0, 80.0, -0.18, mats["Site_Grass"], col_floors)
    add_box("Plinth_Main", -0.25, -0.25, -SLAB_T, W_TOTAL + 0.25, D_TOTAL + 0.25, 0.0, mats["Slab_Concrete"], col_floors)
    add_box("Plinth_SouthBalcony", 4.3, -1.6, -SLAB_T, 9.3, 0.0, 0.0, mats["Slab_Concrete"], col_floors)
    add_box("Plinth_UtilBalcony", W_TOTAL, 2.35, -SLAB_T, 15.0, 5.9, 0.0, mats["Slab_Concrete"], col_floors)

    # Distinct finished floor zones (0.015 m thick sitting cleanly atop Z = 0.0)
    floor_zones = [
        ("Floor_LivingDining", 4.4, 0.0, 9.2, 6.4, mats["Floor_Marble"]),
        ("Floor_Foyer", 9.2, 0.0, 13.6, 2.4, mats["Floor_Marble"]),
        ("Floor_NorthStudy", 4.4, 6.4, 7.4, 10.4, mats["Floor_Marble"]),
        ("Floor_LobbyBR3", 7.4, 6.4, 9.2, 7.8, mats["Floor_Marble"]),
        ("Floor_Kitchen", 9.2, 2.4, 13.6, 6.4, mats["Floor_KitchenTile"]),
        ("Floor_MasterBR1", 0.0, 0.0, 4.4, 4.4, mats["Floor_Oak"]),
        ("Floor_Bedroom2", 0.0, 6.4, 4.4, 10.4, mats["Floor_Oak"]),
        ("Floor_Bedroom3", 9.2, 6.4, 13.6, 10.4, mats["Floor_Oak"]),
        ("Floor_MasterBath1", 0.0, 4.4, 2.5, 6.4, mats["Floor_BathTile"]),
        ("Floor_CommonBath2", 2.5, 4.4, 4.4, 6.4, mats["Floor_BathTile"]),
        ("Floor_AttachBath3", 7.4, 7.8, 9.2, 10.4, mats["Floor_BathTile"]),
        ("Floor_SouthBalcony", 4.4, -1.5, 9.2, 0.0, mats["Floor_Balcony"]),
        ("Floor_UtilBalcony", 13.6, 2.4, 14.9, 5.8, mats["Floor_Balcony"]),
    ]
    for fname, x0, y0, x1, y1, fmat in floor_zones:
        add_box(fname, x0, y0, 0.0, x1, y1, 0.015, fmat, col_floors)

    # ── 2. Exterior Perimeter Walls (0.23 m thick, exact door/window cutouts) ──
    add_wall_with_openings(
        "ExtWall_South", "X", 0.0, -T_EXT * 0.5, W_TOTAL + T_EXT * 0.5, T_EXT, H_WALL,
        [
            {"s0": 1.2, "s1": 3.0, "z0": 0.85, "z1": 2.25, "kind": "window"},
            {"s0": 5.4, "s1": 8.0, "z0": 0.015, "z1": 2.35, "kind": "slider"},
            {"s0": 10.6, "s1": 12.4, "z0": 0.90, "z1": 2.25, "kind": "window"},
        ],
        mats["Wall_Exterior"], col_ext, col_open, mats, col_caps,
    )
    add_wall_with_openings(
        "ExtWall_North", "X", D_TOTAL, -T_EXT * 0.5, W_TOTAL + T_EXT * 0.5, T_EXT, H_WALL,
        [
            {"s0": 1.3, "s1": 3.1, "z0": 0.85, "z1": 2.25, "kind": "window"},
            {"s0": 5.1, "s1": 6.7, "z0": 0.90, "z1": 2.25, "kind": "window"},
            {"s0": 7.9, "s1": 8.7, "z0": 1.75, "z1": 2.35, "kind": "ventilator"},
            {"s0": 10.5, "s1": 12.3, "z0": 0.85, "z1": 2.25, "kind": "window"},
        ],
        mats["Wall_Exterior"], col_ext, col_open, mats, col_caps,
    )
    add_wall_with_openings(
        "ExtWall_West", "Y", 0.0, T_EXT * 0.5, D_TOTAL - T_EXT * 0.5, T_EXT, H_WALL,
        [
            {"s0": 1.5, "s1": 2.9, "z0": 0.85, "z1": 2.25, "kind": "window"},
            {"s0": 5.0, "s1": 5.8, "z0": 1.75, "z1": 2.35, "kind": "ventilator"},
            {"s0": 7.6, "s1": 9.0, "z0": 0.85, "z1": 2.25, "kind": "window"},
        ],
        mats["Wall_Exterior"], col_ext, col_open, mats, col_caps,
    )
    add_wall_with_openings(
        "ExtWall_East", "Y", W_TOTAL, T_EXT * 0.5, D_TOTAL - T_EXT * 0.5, T_EXT, H_WALL,
        [
            {"s0": 0.65, "s1": 1.75, "z0": 0.015, "z1": 2.25, "kind": "main_door", "swing": 1},
            {"s0": 2.75, "s1": 3.60, "z0": 0.015, "z1": 2.15, "kind": "door", "swing": -1},
            {"s0": 4.10, "s1": 5.65, "z0": 1.05, "z1": 2.25, "kind": "window"},
            {"s0": 7.6, "s1": 9.0, "z0": 0.85, "z1": 2.25, "kind": "window"},
        ],
        mats["Wall_Exterior"], col_ext, col_open, mats, col_caps,
    )

    # ── 3. Interior Partition Walls (0.12 m thick, clean non-coplanar T-junctions) ────
    hi = T_INT * 0.5 - 0.002
    add_wall_with_openings(
        "IntWall_X44", "Y", 4.4, T_EXT * 0.5 - 0.002, D_TOTAL - T_EXT * 0.5 + 0.002, T_INT, H_WALL,
        [
            {"s0": 3.20, "s1": 4.15, "z0": 0.015, "z1": 2.15, "kind": "door", "swing": 1},
            {"s0": 5.30, "s1": 6.05, "z0": 0.015, "z1": 2.15, "kind": "door", "swing": 1},
            {"s0": 6.65, "s1": 7.60, "z0": 0.015, "z1": 2.15, "kind": "door", "swing": 1},
        ],
        mats["Wall_Plaster"], col_int, col_open, mats, col_caps,
    )
    add_wall_with_openings("IntWall_X25", "Y", 2.5, 4.4 - hi, 6.4 + hi, T_INT, H_WALL, [], mats["Wall_Plaster"], col_int, None, mats, col_caps)

    add_wall_with_openings(
        "IntWall_X92", "Y", 9.2, T_EXT * 0.5 - 0.002, D_TOTAL - T_EXT * 0.5 + 0.002, T_INT, H_WALL,
        [
            {"s0": 0.35, "s1": 2.10, "z0": 0.015, "z1": 2.45, "kind": "portal"},
            {"s0": 3.90, "s1": 5.80, "z0": 0.015, "z1": 2.40, "kind": "portal"},
            {"s0": 6.60, "s1": 7.55, "z0": 0.015, "z1": 2.15, "kind": "door", "swing": -1},
            {"s0": 8.10, "s1": 8.85, "z0": 0.015, "z1": 2.15, "kind": "door", "swing": 1},
        ],
        mats["Wall_Plaster"], col_int, col_open, mats, col_caps,
    )
    add_wall_with_openings("IntWall_X74", "Y", 7.4, 7.8 - hi, D_TOTAL - T_EXT * 0.5 + 0.002, T_INT, H_WALL, [], mats["Wall_Plaster"], col_int, None, mats, col_caps)

    add_wall_with_openings("IntWall_Y24_FoyerKitchen", "X", 2.4, 9.2 - hi, W_TOTAL - T_EXT * 0.5 + 0.002, T_INT, H_WALL, [], mats["Wall_Plaster"], col_int, None, mats, col_caps)
    add_wall_with_openings(
        "IntWall_Y44_MasterBath", "X", 4.4, T_EXT * 0.5 - 0.002, 4.4 + hi, T_INT, H_WALL,
        [{"s0": 1.45, "s1": 2.20, "z0": 0.015, "z1": 2.15, "kind": "door", "swing": 1}],
        mats["Wall_Plaster"], col_int, col_open, mats, col_caps,
    )
    add_wall_with_openings("IntWall_Y64_West", "X", 6.4, T_EXT * 0.5 - 0.002, 4.4 + hi, T_INT, H_WALL, [], mats["Wall_Plaster"], col_int, None, mats, col_caps)
    add_wall_with_openings("IntWall_Y64_East", "X", 6.4, 7.4 - hi, W_TOTAL - T_EXT * 0.5 + 0.002, T_INT, H_WALL, [], mats["Wall_Plaster"], col_int, None, mats, col_caps)
    add_wall_with_openings("IntWall_Y78_Bath3", "X", 7.8, 7.4 - hi, 9.2 + hi, T_INT, H_WALL, [], mats["Wall_Plaster"], col_int, None, mats, col_caps)

    # Balcony Glass Railings & Handrails
    def add_railing(tag, x0, y0, x1, y1):
        add_box(f"{tag}_Glass", x0, y0, 0.06, x1, y1, 1.02, mats["Glass_Clear"], col_open)
        add_box(f"{tag}_Rail", x0 - 0.015, y0 - 0.015, 1.02, x1 + 0.015, y1 + 0.015, 1.07, mats["Metal_DarkAlum"], col_open)

    add_railing("SouthBalc_Front", 4.42, -1.48, 9.18, -1.45)
    add_railing("SouthBalc_Left", 4.42, -1.48, 4.45, -0.12)
    add_railing("SouthBalc_Right", 9.15, -1.48, 9.18, -0.12)
    add_railing("UtilBalc_East", 14.86, 2.42, 14.89, 5.78)
    add_railing("UtilBalc_South", 13.72, 2.42, 14.88, 2.45)
    add_railing("UtilBalc_North", 13.72, 5.75, 14.88, 5.78)

    # ── 4. Furniture & Fixtures (All Rooms Properly Furnished) ──────────────
    # LIVING ROOM (X [4.4, 9.2], Y [0.0, 3.6])
    add_box("Living_Rug", 5.25, 0.65, 0.015, 8.25, 3.15, 0.028, mats["Fabric_Rug"], col_furn, 0.005)
    add_box("Sofa_MainBase", 7.35, 0.85, 0.08, 8.25, 2.95, 0.42, mats["Fabric_Sofa"], col_furn, 0.03)
    add_box("Sofa_MainBack", 8.05, 0.85, 0.42, 8.28, 2.95, 0.84, mats["Fabric_Sofa"], col_furn, 0.03)
    add_box("Sofa_Chaise", 6.50, 2.25, 0.08, 7.35, 2.95, 0.42, mats["Fabric_Sofa"], col_furn, 0.03)
    add_box("Sofa_ChaiseBack", 6.50, 2.76, 0.42, 7.35, 2.98, 0.84, mats["Fabric_Sofa"], col_furn, 0.03)
    add_box("Sofa_Cushion1", 7.82, 1.05, 0.43, 8.04, 1.45, 0.72, mats["Fabric_AccentTeal"], col_furn, 0.04)
    add_box("Sofa_Cushion2", 7.82, 2.35, 0.43, 8.04, 2.75, 0.72, mats["Fabric_Terracotta"], col_furn, 0.04)
    add_box("CoffeeTable_Top", 5.95, 1.25, 0.34, 7.00, 2.00, 0.40, mats["Wood_Walnut"], col_furn, 0.012)
    for lx, ly in [(6.02, 1.32), (6.93, 1.32), (6.02, 1.93), (6.93, 1.93)]:
        add_cylinder(f"CoffeeLeg_{lx:.1f}_{ly:.1f}", lx, ly, 0.02, 0.34, 0.022, mats["Metal_DarkAlum"], col_furn, 12)
    add_box("TV_Console", 4.50, 0.75, 0.12, 4.95, 2.75, 0.54, mats["Wood_Walnut"], col_furn, 0.012)
    add_box("TV_Panel", 4.48, 0.92, 0.82, 4.53, 2.58, 1.76, mats["Screen_TV"], col_furn, 0.008)
    build_potted_plant("Living_Plant", 4.82, 0.42, mats, col_furn)
    add_cylinder("Living_LampBase", 8.60, 0.62, 0.015, 0.05, 0.16, mats["Metal_Brass"], col_furn)
    add_cylinder("Living_LampPole", 8.60, 0.62, 0.05, 1.55, 0.015, mats["Metal_Brass"], col_furn, 12)
    add_cylinder("Living_LampShade", 8.60, 0.62, 1.48, 1.78, 0.19, mats["Lamp_WarmGlow"], col_furn)

    # South Balcony Lounge Chairs
    for idx, bx in enumerate([5.15, 8.35]):
        add_box(f"BalcChair_Seat_{idx}", bx - 0.32, -1.15, 0.36, bx + 0.32, -0.55, 0.44, mats["Wood_Teak"], col_furn, 0.01)
        add_box(f"BalcChair_Back_{idx}", bx - 0.32, -1.15, 0.44, bx + 0.32, -1.07, 0.84, mats["Wood_Teak"], col_furn, 0.01)
    build_potted_plant("Balc_Plant", 4.82, -1.12, mats, col_furn)

    # MAIN ENTRY FOYER (X [9.2, 13.6], Y [0.0, 2.4])
    add_box("Foyer_Console", 10.2, 1.92, 0.05, 12.1, 2.32, 0.84, mats["Wood_Walnut"], col_furn, 0.01)
    add_box("Foyer_Mirror", 10.65, 2.30, 1.05, 11.65, 2.33, 2.05, mats["Metal_Brass"], col_furn, 0.008)
    add_box("Foyer_Bench", 10.4, 0.25, 0.05, 11.9, 0.68, 0.46, mats["Fabric_AccentTeal"], col_furn, 0.025)
    build_potted_plant("Foyer_Plant", 9.65, 2.00, mats, col_furn)

    # DINING AREA (X [4.4, 9.2], Y [3.6, 6.4])
    add_box("Dining_Top", 5.85, 4.25, 0.72, 7.75, 5.25, 0.78, mats["Wood_LightOak"], col_furn, 0.015)
    for lx, ly in [(5.98, 4.38), (7.62, 4.38), (5.98, 5.12), (7.62, 5.12)]:
        add_box(f"DiningLeg_{lx:.1f}_{ly:.1f}", lx - 0.035, ly - 0.035, 0.015, lx + 0.035, ly + 0.035, 0.72, mats["Wood_Walnut"], col_furn)
    for cx_ch in [6.20, 6.80, 7.40]:
        add_box(f"ChairS_Seat_{cx_ch:.1f}", cx_ch - 0.21, 3.75, 0.42, cx_ch + 0.21, 4.18, 0.47, mats["Fabric_AccentTeal"], col_furn, 0.015)
        add_box(f"ChairS_Back_{cx_ch:.1f}", cx_ch - 0.21, 3.74, 0.47, cx_ch + 0.21, 3.81, 0.88, mats["Wood_Walnut"], col_furn, 0.01)
        add_box(f"ChairN_Seat_{cx_ch:.1f}", cx_ch - 0.21, 5.32, 0.42, cx_ch + 0.21, 5.75, 0.47, mats["Fabric_AccentTeal"], col_furn, 0.015)
        add_box(f"ChairN_Back_{cx_ch:.1f}", cx_ch - 0.21, 5.69, 0.47, cx_ch + 0.21, 5.76, 0.88, mats["Wood_Walnut"], col_furn, 0.01)

    # KITCHEN (X [9.2, 13.6], Y [2.4, 6.4])
    add_box("Kitchen_BaseN", 9.85, 5.70, 0.015, 13.46, 6.32, 0.86, mats["Cabinet_Cream"], col_furn, 0.008)
    add_box("Kitchen_TopN", 9.83, 5.67, 0.86, 13.47, 6.33, 0.90, mats["Stone_Granite"], col_furn, 0.006)
    add_box("Kitchen_BaseE", 12.82, 3.75, 0.015, 13.46, 5.70, 0.86, mats["Cabinet_Cream"], col_furn, 0.008)
    add_box("Kitchen_TopE", 12.80, 3.73, 0.86, 13.47, 5.70, 0.90, mats["Stone_Granite"], col_furn, 0.006)
    add_box("Kitchen_UpperN", 9.90, 5.95, 1.55, 13.30, 6.32, 2.30, mats["Wood_LightOak"], col_furn, 0.008)
    add_box("Kitchen_Hob", 10.95, 5.78, 0.90, 11.75, 6.24, 0.93, mats["Screen_TV"], col_furn, 0.004)
    add_box("Kitchen_Sink", 12.92, 4.45, 0.89, 13.38, 5.25, 0.92, mats["Metal_Steel"], col_furn, 0.004)
    add_box("Kitchen_Fridge", 9.55, 2.50, 0.015, 10.35, 3.22, 1.92, mats["Metal_Steel"], col_furn, 0.015)
    add_box("Kitchen_IslandBase", 10.55, 3.55, 0.015, 11.95, 4.30, 0.88, mats["Wood_Walnut"], col_furn, 0.01)
    add_box("Kitchen_IslandTop", 10.50, 3.50, 0.88, 12.00, 4.35, 0.93, mats["Floor_Marble"], col_furn, 0.008)
    for sx in [10.90, 11.60]:
        add_cylinder(f"BarStool_{sx:.1f}", sx, 3.18, 0.015, 0.66, 0.03, mats["Metal_DarkAlum"], col_furn, 14)
        add_cylinder(f"BarSeat_{sx:.1f}", sx, 3.18, 0.65, 0.72, 0.17, mats["Fabric_Terracotta"], col_furn, 20)
    add_box("Utility_Washer", 13.82, 4.85, 0.015, 14.52, 5.55, 0.88, mats["Ceramic_White"], col_furn, 0.015)
    add_cylinder("Utility_WasherDoor", 14.17, 4.84, 0.44, 0.47, 0.20, mats["Metal_DarkAlum"], col_furn, 20)

    # MASTER BEDROOM (BR-1: X [0.0, 4.4], Y [0.0, 4.4])
    build_bed("Master_Bed", 1.32, 2.20, 1.95, 2.15, -90, mats["Fabric_BedSage"], mats, col_furn)
    build_wardrobe("Master_Wardrobe", 3.68, 0.25, 4.32, 2.65, mats, col_furn)
    add_box("Master_Rug", 0.75, 0.80, 0.015, 3.10, 3.60, 0.028, mats["Fabric_Rug"], col_furn, 0.005)
    build_potted_plant("Master_Plant", 3.35, 0.55, mats, col_furn)

    # BEDROOM 2 (NW: X [0.0, 4.4], Y [6.4, 10.4])
    build_bed("BR2_Bed", 1.32, 8.62, 1.70, 2.05, -90, mats["Fabric_BedNavy"], mats, col_furn)
    build_wardrobe("BR2_Wardrobe", 0.35, 6.50, 2.75, 7.12, mats, col_furn)
    add_box("BR2_StudyDesk", 3.45, 9.65, 0.72, 4.25, 10.22, 0.77, mats["Wood_LightOak"], col_furn, 0.01)
    add_box("BR2_DeskLegL", 3.48, 9.68, 0.015, 3.54, 10.18, 0.72, mats["Metal_DarkAlum"], col_furn)
    add_box("BR2_DeskLegR", 4.18, 9.68, 0.015, 4.24, 10.18, 0.72, mats["Metal_DarkAlum"], col_furn)

    # BEDROOM 3 (NE: X [9.2, 13.6], Y [6.4, 10.4])
    build_bed("BR3_Bed", 12.28, 8.62, 1.70, 2.05, 90, mats["Fabric_Terracotta"], mats, col_furn)
    build_wardrobe("BR3_Wardrobe", 10.60, 6.50, 13.10, 7.12, mats, col_furn)
    add_box("BR3_Dresser", 9.32, 9.45, 0.015, 9.85, 10.22, 0.80, mats["Wood_LightOak"], col_furn, 0.01)

    # NORTH STUDY & FAMILY LOUNGE (X [4.4, 7.4], Y [6.4, 10.4])
    add_box("Study_DeskTop", 4.85, 9.52, 0.72, 6.95, 10.22, 0.77, mats["Wood_Walnut"], col_furn, 0.012)
    add_box("Study_DeskCab", 4.88, 9.56, 0.015, 5.38, 10.18, 0.72, mats["Cabinet_Cream"], col_furn, 0.008)
    add_box("Study_DeskLegR", 6.86, 9.56, 0.015, 6.92, 10.18, 0.72, mats["Metal_DarkAlum"], col_furn)
    add_box("Study_ChairSeat", 5.80, 8.92, 0.42, 6.32, 9.40, 0.48, mats["Fabric_AccentTeal"], col_furn, 0.02)
    add_box("Study_ChairBack", 5.82, 8.90, 0.48, 6.30, 8.98, 0.96, mats["Fabric_AccentTeal"], col_furn, 0.02)
    # Bookshelf along East Study wall (X [6.95, 7.32], Y [7.95, 9.45])
    add_box("Study_Bookshelf", 6.96, 7.95, 0.015, 7.32, 9.42, 2.15, mats["Wood_LightOak"], col_furn, 0.008)
    build_potted_plant("Study_Plant", 4.82, 9.05, mats, col_furn)

    # ALL THREE BATHROOMS
    build_bathroom_fixtures("Bath1", 0.23, 4.46, 2.44, 6.34, "bath1", mats, col_furn)
    build_bathroom_fixtures("Bath2", 2.56, 4.46, 4.34, 6.34, "bath2", mats, col_furn)
    build_bathroom_fixtures("Bath3", 7.46, 7.86, 9.14, 10.17, "bath3", mats, col_furn)

    # ── 5. Removable Ceiling / Roof Slab (Hidden by default for Plan/Iso) ───
    roof = add_box("Roof_CeilingSlab", -0.25, -0.25, H_WALL, W_TOTAL + 0.25, D_TOTAL + 0.25, H_WALL + 0.22, mats["Wall_Plaster"], col_roof)
    roof.hide_viewport = True
    roof.hide_render = True

    # ── 6. World Sky (Golden-Hour Nishita) & Practical Lighting ─────────────
    world = bpy.data.worlds.new("World_GoldenHour")
    scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    wnt.nodes.clear()
    wout = wnt.nodes.new("ShaderNodeOutputWorld")
    bg = wnt.nodes.new("ShaderNodeBackground")
    sky = wnt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "NISHITA"
    sky.sun_disc = True
    sky.sun_elevation = math.radians(28.0)
    sky.sun_rotation = math.radians(140.0)  # Warm golden-hour sun from South-West
    sky.sun_intensity = 0.65
    sky.air_density = 1.25
    sky.dust_density = 1.6
    bg.inputs["Strength"].default_value = 0.085
    wnt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    wnt.links.new(bg.outputs["Background"], wout.inputs["Surface"])

    # Soft interior fill area lights (living, dining, kitchen, bedrooms)
    for lname, loc, energy, size, color in [
        ("Light_Living", (6.8, 1.9, 2.75), 90.0, 2.0, (1.0, 0.90, 0.76)),
        ("Light_Dining", (6.8, 4.8, 2.75), 85.0, 1.6, (1.0, 0.91, 0.78)),
        ("Light_Kitchen", (11.4, 4.6, 2.75), 85.0, 1.8, (1.0, 0.95, 0.88)),
        ("Light_MasterBR", (2.2, 2.2, 2.75), 75.0, 1.6, (1.0, 0.89, 0.75)),
        ("Light_BR2", (2.2, 8.4, 2.75), 70.0, 1.5, (1.0, 0.92, 0.82)),
        ("Light_BR3", (11.4, 8.4, 2.75), 70.0, 1.5, (1.0, 0.92, 0.82)),
    ]:
        ldata = bpy.data.lights.new(lname, type="AREA")
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(lname, ldata)
        lobj.location = loc
        link_to(lobj, col_cam)

    # ── 7. Architectural Cameras ────────────────────────────────────────────
    def add_camera(cname, loc, target, ortho_scale=None, lens=28.0):
        cdata = bpy.data.cameras.new(cname)
        if ortho_scale is not None:
            cdata.type = "ORTHO"
            cdata.ortho_scale = ortho_scale
        else:
            cdata.type = "PERSP"
            cdata.lens = lens
        cobj = bpy.data.objects.new(cname, cdata)
        cobj.location = loc
        direction = Vector(target) - Vector(loc)
        cobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return link_to(cobj, col_cam)

    cam_top = add_camera("Cam_Plan_TopDown", (7.1, 4.7, 22.0), (7.1, 4.7, 0.0), ortho_scale=17.2)
    cam_iso = add_camera("Cam_Iso_Cutaway", (18.8, -9.2, 14.5), (6.9, 5.0, 0.9), lens=38.0)
    cam_int = add_camera("Cam_Living_Interior", (7.85, 0.42, 1.50), (5.75, 4.15, 1.12), lens=21.0)
    scene.camera = cam_iso

    # ── 8. Render Engine & AgX Color Management (Control 12) ────────────────
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.04
    scene.cycles.use_denoising = False
    scene.cycles.sample_clamp_indirect = 5.0
    scene.cycles.max_bounces = 5
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 4

    scene.render.resolution_x = 1080
    scene.render.resolution_y = 760
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    # Single output view transform (AgX if supported in Blender 4.0+, fallback Filmic)
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.view_transform = "Filmic"
    scene.view_settings.exposure = -0.15

    # Save editable .blend project first
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[3BHK] Saved editable Blender project -> {BLEND_OUT}")

    # Export clean GLB for interactive Three.js / web inspection (house only, no giant site ground/roof)
    for obj in bpy.data.objects:
        obj.select_set(obj.type == "MESH" and obj != roof and obj != site_ground)
    bpy.ops.export_scene.gltf(
        filepath=GLB_OUT,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
    )
    print(f"[3BHK] Exported GLB -> {GLB_OUT}")

    # Render architectural previews
    import sys
    only_interior = "--only-interior" in sys.argv
    no_render = "--no-render" in sys.argv
    renders = [
        (cam_top, False, 0.085, -0.15, os.path.join(RENDERS_DIR, "01_topdown_plan.png"), 1080, 810),
        (cam_iso, False, 0.075, -0.25, os.path.join(RENDERS_DIR, "02_isometric_cutaway.png"), 1080, 760),
        (cam_int, True, 0.16, 0.15, os.path.join(RENDERS_DIR, "03_living_perspective.png"), 1080, 680),
    ]
    if no_render:
        renders = []
    elif only_interior:
        renders = [renders[2]]
    for cam, show_roof, sky_strength, exp, out_path, rx, ry in renders:
        roof.hide_render = not show_roof
        for cap in col_caps.objects:
            cap.hide_render = show_roof
        bg.inputs["Strength"].default_value = sky_strength
        scene.view_settings.exposure = exp
        scene.camera = cam
        scene.render.resolution_x = rx
        scene.render.resolution_y = ry
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)
        print(f"[3BHK] Rendered -> {out_path}")

    # Restore hero cutaway state before final .blend save
    roof.hide_render = True
    roof.hide_viewport = True
    for cap in col_caps.objects:
        cap.hide_render = False
    bg.inputs["Strength"].default_value = 0.08
    scene.view_settings.exposure = -0.20
    scene.camera = cam_iso
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print("[3BHK] Done!")


if __name__ == "__main__":
    build_3bhk_home()
