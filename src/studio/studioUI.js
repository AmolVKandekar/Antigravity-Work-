// Studio UI controller binding toolbar buttons, 4D sliders, material swatches, and drag-and-drop import.
export function bindStudioUI(studio, showToast) {
  const statusEl = document.getElementById('studio-status');
  const fileInput = document.getElementById('studio-file-input');
  const drawBtn = document.getElementById('tool-draw');
  const morphToggle = document.getElementById('tool-4d-morph');

  const bindClick = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };

  // Primitives & Manifold-3D WASM CAD solid
  for (const type of ['box', 'sphere', 'cylinder', 'torus', 'vase', 'star']) {
    bindClick(`add-${type}`, () => {
      const m = studio.addPrimitive(type);
      showToast(`Added ${m.name}`);
    });
  }
  bindClick('add-manifold', async () => {
    showToast('Building watertight Manifold-3D WASM solid…');
    try {
      const m = await studio.addManifoldSolid();
      showToast(`Created Manifold solid: ${m.name}`);
    } catch (err) {
      showToast(`Manifold error: ${err.message}`);
    }
  });
  bindClick('load-3bhk', async () => {
    showToast('Loading Blender 3 BHK Home Plan…');
    try {
      const home = await studio.loadBlender3BHK();
      showToast(`Loaded ${home.name} — drag to orbit rooms!`);
    } catch (err) {
      showToast(`3BHK load error: ${err.message}`);
    }
  });

  // Live CSG Booleans (three-bvh-csg)
  for (const op of ['union', 'subtract', 'intersect']) {
    bindClick(`csg-${op}`, () => {
      try {
        const res = studio.runCSG(op);
        showToast(`CSG ${op} → ${res.triangles.toLocaleString()} tris`);
      } catch (err) {
        showToast(err.message);
      }
    });
  }

  // Transform gizmo modes
  const gizmoBtns = ['translate', 'rotate', 'scale'].map((mode) => {
    const btn = document.getElementById(`gizmo-${mode}`);
    btn?.addEventListener('click', () => {
      studio.setDrawMode(false);
      studio.setTransformMode(mode);
      gizmoBtns.forEach((b) => b?.classList.toggle('active', b === btn));
      drawBtn?.classList.remove('active');
    });
    return btn;
  });

  // 3D / 4D Freehand Spatial Brush
  drawBtn?.addEventListener('click', () => {
    const next = !studio.drawMode;
    studio.setDrawMode(next);
    drawBtn.classList.toggle('active', next);
    showToast(next ? 'Draw mode: drag on canvas to paint 3D/4D ribbons' : 'Orbit & Transform mode');
  });
  morphToggle?.addEventListener('change', (e) => {
    studio.draw4DMorph = e.target.checked;
  });

  // 4D Polytopes & W-plane sliders
  for (const kind of ['tesseract', '16cell', '24cell', 'clifford']) {
    bindClick(`poly-${kind}`, () => {
      studio.setPolytopeKind(kind);
      showToast(`4D Polytope: ${kind}`);
    });
  }
  bindClick('add-poly', () => {
    const p = studio.addPolytope(studio.hyper.kind);
    showToast(`Spawned ${p.name}`);
  });

  const bindSlider = (id, key) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      studio.hyper[key] = parseFloat(el.value);
    });
  };
  bindSlider('slider-xw', 'xw');
  bindSlider('slider-yw', 'yw');
  bindSlider('slider-wslice', 'wSlice');

  const autoRot = document.getElementById('toggle-4d-spin');
  autoRot?.addEventListener('change', (e) => {
    studio.hyper.autoRotate = e.target.checked;
  });

  // PBR Material swatches
  const swatches = [...document.querySelectorAll('[data-mat]')];
  swatches.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.mat;
      studio.applyMaterialPreset(key);
      swatches.forEach((b) => b.classList.toggle('active', b === btn));
      showToast(`Material: ${key}`);
    });
  });

  // Delete / Clear
  bindClick('tool-delete', () => {
    studio.removeObject();
    showToast('Deleted selected object');
  });
  bindClick('tool-clear', () => {
    studio.clearAll();
    showToast('Cleared studio workspace');
  });

  // Import & Export (.glb / .stl / .obj / .splat / .ply)
  bindClick('tool-import', () => fileInput?.click());
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showToast(`Importing ${file.name}…`);
    try {
      await studio.importFile(file);
      showToast(`Imported ${file.name}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      fileInput.value = '';
    }
  });

  bindClick('export-glb', async () => {
    try {
      const bytes = await studio.exportModel('glb');
      showToast(`Exported GLB (${(bytes / 1024).toFixed(1)} KB)`);
    } catch (err) {
      showToast(`Export error: ${err.message}`);
    }
  });
  bindClick('export-stl', async () => {
    try {
      const bytes = await studio.exportModel('stl');
      showToast(`Exported STL (${(bytes / 1024).toFixed(1)} KB)`);
    } catch (err) {
      showToast(`Export error: ${err.message}`);
    }
  });

  // Drag-and-drop asset import on viewport
  const stage = document.getElementById('viewport');
  stage.addEventListener('dragover', (e) => {
    if (!studio.active) return;
    e.preventDefault();
  });
  stage.addEventListener('drop', async (e) => {
    if (!studio.active) return;
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    showToast(`Importing ${file.name}…`);
    try {
      await studio.importFile(file);
      showToast(`Imported ${file.name}`);
    } catch (err) {
      showToast(err.message);
    }
  });

  return (state) => {
    if (statusEl) {
      statusEl.textContent = `${state.count} objects · Selected: ${state.selected} · Pair: ${state.secondary}`;
    }
  };
}
