// Interactive 3D & 4D Drawing / CAD Modeling Studio
// Powered by Three.js r188, three-bvh-csg, three-mesh-bvh, manifold-3d (WASM), GSAP, and hyper4d.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg';
import Module from 'manifold-3d';
import manifoldWasmBytes from 'virtual:manifold-wasm';
import home3BHKBytes from 'virtual:3bhk-glb';
import gsap from 'gsap';
import { Polytope4DObject } from '../core/hyper4d.js';
import { exportGLB, exportSTL, importAssetFile } from '../core/exporter.js';

let manifoldPromise = null;
async function getManifold() {
  if (!manifoldPromise) {
    manifoldPromise = Module({ wasmBinary: manifoldWasmBytes }).then((wasm) => {
      wasm.setup();
      return wasm;
    });
  }
  return manifoldPromise;
}

function manifoldToGeometry(manifoldObj) {
  const mesh = manifoldObj.getMesh();
  const numProp = mesh.numProp || 3;
  const vertCount = mesh.numVert;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  for (let i = 0; i < vertCount; i++) {
    positions[i * 3] = mesh.vertProperties[i * numProp];
    positions[i * 3 + 1] = mesh.vertProperties[i * numProp + 1];
    positions[i * 3 + 2] = mesh.vertProperties[i * numProp + 2];
    uvs[i * 2] = positions[i * 3] * 0.5 + 0.5;
    uvs[i * 2 + 1] = positions[i * 3 + 1] * 0.5 + 0.5;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  geo.computeVertexNormals();
  return geo;
}

function ensureCSGAttributes(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const count = g.attributes.position.count;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  // Keep only position, normal, uv so Evaluator operands match attribute sets cleanly
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  return g;
}

export const MATERIAL_PRESETS = {
  clay: () => new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.62, metalness: 0.04, clearcoat: 0.1 }),
  gold: () => new THREE.MeshPhysicalMaterial({ color: 0xf4c465, roughness: 0.2, metalness: 1.0, anisotropy: 0.5 }),
  chrome: () => new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.05, metalness: 1.0 }),
  glass: () => new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, roughness: 0.08, metalness: 0, transmission: 0.92, thickness: 0.45, ior: 1.5, dispersion: 0.4 }),
  hyper4d: () => new THREE.MeshPhysicalMaterial({ color: 0x6366f1, roughness: 0.16, metalness: 0.65, iridescence: 1.0, iridescenceIOR: 1.4, clearcoat: 0.9 }),
  rubber: () => new THREE.MeshPhysicalMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.02 }),
};

export class CadStudio {
  constructor(renderer, canvas, onChange = () => {}) {
    this.renderer = renderer;
    this.canvas = canvas;
    this.onChange = onChange;
    this.active = false;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0e17);
    this.scene.fog = new THREE.FogExp2(0x0b0e17, 0.032);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 120);
    this.camera.position.set(3.6, 2.7, 4.4);

    // Baked neutral studio environment for crisp PBR reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.95;
    pmrem.dispose();

    // Lighting
    const key = new THREE.DirectionalLight(0xfff4e6, 2.8);
    key.position.set(4.5, 7.5, 4.0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.015;
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 24 });
    this.scene.add(key);
    this.scene.add(new THREE.HemisphereLight(0x8bb8ff, 0x1e1b2e, 0.75));
    const rim = new THREE.DirectionalLight(0xa855f7, 1.3);
    rim.position.set(-4.5, 3.2, -4.0);
    this.scene.add(rim);

    // Build plate + subtle grid
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.0, 0.08, 72),
      new THREE.MeshStandardMaterial({ color: 0x131826, roughness: 0.72, metalness: 0.25 }),
    );
    plate.position.y = -0.04;
    plate.receiveShadow = true;
    this.scene.add(plate);

    const grid = new THREE.GridHelper(7.2, 24, 0x38bdf8, 0x1f293d);
    grid.position.y = 0.002;
    grid.material.transparent = true;
    grid.material.opacity = 0.45;
    this.scene.add(grid);

    // User workspace root (everything inside here is selectable and exportable to GLB/STL)
    this.workspace = new THREE.Group();
    this.workspace.name = 'StudioWorkspace';
    this.scene.add(this.workspace);

    // Orbit + Transform controls
    this.orbit = new OrbitControls(this.camera, canvas);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.07;
    this.orbit.target.set(0, 0.75, 0);
    this.orbit.enabled = false;

    this.transform = new TransformControls(this.camera, canvas);
    this.transform.enabled = false;
    this.transform.addEventListener('dragging-changed', (e) => {
      if (this.active) this.orbit.enabled = !e.value && !this.drawMode;
    });
    this.transformHelper = this.transform.getHelper();
    this.transformHelper.visible = false;
    this.scene.add(this.transformHelper);

    this.evaluator = new Evaluator();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    // Studio state
    this.objects = [];
    this.selected = null;
    this.secondary = null;
    this.materialKey = 'hyper4d';

    // Interactive 3D / 4D drawing brush state
    this.drawMode = false;
    this.drawing = false;
    this.draw4DMorph = true;
    this.drawPoints = [];
    this.drawPreview = null;
    this.drawPlane = new THREE.Plane();
    this.drawStrokes = [];

    // 4D Polytope state
    this.polytopes = [];
    this.hyper = { autoRotate: true, xw: 0.45, yw: 0.28, zw: 0.18, wSlice: 0, kind: 'tesseract' };

    this._seedStarterComposition();
    this._bindEvents();
  }

  _seedStarterComposition() {
    // Starter scene: one editable rounded block + one overlapping sphere ready for CSG + one live 4D Tesseract
    const box = this.addPrimitive('box', { pos: [-0.85, 0.55, 0.15], mat: 'gold', silent: true });
    const cutter = this.addPrimitive('sphere', { pos: [-0.42, 0.82, 0.48], mat: 'glass', silent: true });
    this.addPolytope('tesseract', { pos: [0.95, 0.95, -0.15], scale: 0.72, silent: true });
    this.select(box, cutter);
  }

  _bindEvents() {
    this._onPointerDown = (e) => {
      if (!this.active || e.button !== 0) return;
      if (e.target !== this.canvas) return;
      this._updatePointer(e);

      if (this.drawMode) {
        this._startDraw();
        return;
      }

      if (this.transform.dragging) return;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.objects, true);
      if (hits.length > 0) {
        const root = this._findWorkspaceRoot(hits[0].object);
        if (root) {
          if (e.shiftKey && this.selected && this.selected !== root) {
            this.secondary = root;
            this._notify();
          } else {
            this.select(root, this.selected && this.selected !== root ? this.selected : this.secondary);
          }
        }
      }
    };

    this._onPointerMove = (e) => {
      if (!this.active || !this.drawing) return;
      this._updatePointer(e);
      this._continueDraw();
    };

    this._onPointerUp = () => {
      if (!this.active || !this.drawing) return;
      this._finishDraw();
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  _updatePointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _findWorkspaceRoot(obj) {
    let cur = obj;
    while (cur && cur.parent && cur.parent !== this.workspace) cur = cur.parent;
    return cur && cur.parent === this.workspace ? cur : null;
  }

  setActive(active) {
    this.active = active;
    this.orbit.enabled = active && !this.drawMode;
    this.transform.enabled = active && !this.drawMode && Boolean(this.selected);
    this.transformHelper.visible = active && !this.drawMode && Boolean(this.selected);
    if (active) {
      gsap.fromTo(this.camera.position, { y: this.camera.position.y + 0.35 }, { y: this.camera.position.y, duration: 0.55, ease: 'power3.out' });
    }
    this._notify();
  }

  setAspect(aspect) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  setDrawMode(enabled) {
    this.drawMode = enabled;
    this.orbit.enabled = this.active && !enabled;
    this.transform.enabled = this.active && !enabled && Boolean(this.selected);
    this.transformHelper.visible = this.active && !enabled && Boolean(this.selected);
    this._notify();
  }

  setTransformMode(mode) {
    this.transform.setMode(mode);
    this._notify();
  }

  select(primary, secondary = null) {
    this.selected = primary || null;
    this.secondary = secondary && secondary !== primary ? secondary : this._pickFallbackSecondary(primary);
    if (this.selected && this.active && !this.drawMode) {
      this.transform.attach(this.selected);
      this.transform.enabled = true;
      this.transformHelper.visible = true;
    } else if (this.selected) {
      this.transform.attach(this.selected);
    } else {
      this.transform.detach();
      this.transform.enabled = false;
      this.transformHelper.visible = false;
    }
    this._notify();
  }

  _pickFallbackSecondary(primary) {
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const o = this.objects[i];
      if (o !== primary && o.isMesh && !o.userData.is4D) return o;
    }
    return null;
  }

  addPrimitive(type, { pos, mat = this.materialKey, silent = false } = {}) {
    let geo;
    if (type === 'sphere') geo = new THREE.SphereGeometry(0.45, 48, 32);
    else if (type === 'cylinder') geo = new THREE.CylinderGeometry(0.36, 0.36, 0.95, 48);
    else if (type === 'torus') geo = new THREE.TorusGeometry(0.42, 0.15, 32, 72);
    else if (type === 'vase') {
      const pts = [[0.001, 0], [0.22, 0], [0.34, 0.14], [0.36, 0.42], [0.2, 0.72], [0.16, 0.92], [0.21, 1.02]]
        .map(([x, y]) => new THREE.Vector2(x, y));
      geo = new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(40), 64);
      geo.center();
    } else if (type === 'star') {
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 0.5 : 0.22;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      shape.closePath();
      geo = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 4 });
      geo.center();
    } else {
      geo = new RoundedBoxGeometry(0.84, 0.84, 0.84, 5, 0.08);
    }

    const material = (MATERIAL_PRESETS[mat] || MATERIAL_PRESETS.clay)();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `${type}_${this.objects.length + 1}`;
    const offset = pos || [(Math.random() - 0.5) * 1.4, 0.55 + Math.random() * 0.4, (Math.random() - 0.5) * 1.2];
    mesh.position.set(offset[0], offset[1], offset[2]);
    this.workspace.add(mesh);
    this.objects.push(mesh);

    if (!silent) {
      gsap.from(mesh.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.42, ease: 'back.out(1.7)' });
      this.select(mesh, this.selected);
    }
    return mesh;
  }

  /** Watertight CAD boolean solid generated via manifold-3d WASM! */
  async addManifoldSolid() {
    const wasm = await getManifold();
    const { Manifold } = wasm;
    const cube = Manifold.cube([0.92, 0.92, 0.92], true);
    const cylZ = Manifold.cylinder(1.2, 0.32, 0.32, 48, true);
    const cylX = cylZ.rotate([0, 90, 0]);
    const cylY = cylZ.rotate([90, 0, 0]);
    const shell = Manifold.difference(cube, Manifold.union([cylX, cylY, cylZ]));
    const core = Manifold.sphere(0.28, 36);
    const result = Manifold.union(shell, core);
    const geo = manifoldToGeometry(result);
    cube.delete(); cylZ.delete(); cylX.delete(); cylY.delete(); shell.delete(); core.delete(); result.delete();

    const mesh = new THREE.Mesh(geo, (MATERIAL_PRESETS[this.materialKey] || MATERIAL_PRESETS.gold)());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `manifold_cad_${this.objects.length + 1}`;
    mesh.position.set((Math.random() - 0.5) * 0.8, 0.62, (Math.random() - 0.5) * 0.8);
    this.workspace.add(mesh);
    this.objects.push(mesh);
    gsap.from(mesh.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.48, ease: 'back.out(1.6)' });
    this.select(mesh, this.selected);
    return mesh;
  }

  /** Run live CSG boolean (union | subtract | intersect) between selected and secondary meshes via three-bvh-csg. */
  runCSG(opName) {
    const a = this.selected;
    const b = this.secondary;
    if (!a || !b || !a.isMesh || !b.isMesh || a.userData.is4D || b.userData.is4D) {
      throw new Error('Select two 3D meshes (Shift+Click a second mesh) to run CSG.');
    }
    const op = opName === 'union' ? ADDITION : opName === 'intersect' ? INTERSECTION : SUBTRACTION;

    const brushA = new Brush(ensureCSGAttributes(a.geometry), a.material);
    brushA.position.copy(a.position);
    brushA.quaternion.copy(a.quaternion);
    brushA.scale.copy(a.scale);
    brushA.updateMatrixWorld(true);

    const brushB = new Brush(ensureCSGAttributes(b.geometry), b.material);
    brushB.position.copy(b.position);
    brushB.quaternion.copy(b.quaternion);
    brushB.scale.copy(b.scale);
    brushB.updateMatrixWorld(true);

    const resultBrush = this.evaluator.evaluate(brushA, brushB, op);
    const geo = resultBrush.geometry;
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    const center = new THREE.Vector3();
    geo.boundingBox.getCenter(center);
    geo.translate(-center.x, -center.y, -center.z);

    const mesh = new THREE.Mesh(geo, a.material.clone());
    mesh.position.copy(center);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `csg_${opName}_${this.objects.length + 1}`;

    this.removeObject(a, true);
    this.removeObject(b, true);
    this.workspace.add(mesh);
    this.objects.push(mesh);
    gsap.from(mesh.scale, { x: 0.85, y: 0.85, z: 0.85, duration: 0.35, ease: 'elastic.out(1, 0.5)' });
    this.select(mesh);
    return { name: mesh.name, triangles: Math.round((geo.index ? geo.index.count : geo.attributes.position.count) / 3) };
  }

  addPolytope(kind = this.hyper.kind, { pos = [0, 1.05, 0], scale = 0.78, silent = false } = {}) {
    const poly = new Polytope4DObject(kind, {
      scale,
      colorA: 0x38bdf8,
      colorB: 0xf472b6,
      strutRadius: 0.014,
    });
    poly.name = `4d_${kind}_${this.objects.length + 1}`;
    poly.userData.is4D = true;
    poly.position.set(pos[0], pos[1], pos[2]);
    this.workspace.add(poly);
    this.objects.push(poly);
    this.polytopes.push(poly);
    this.hyper.kind = kind;

    if (!silent) {
      gsap.from(poly.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.45, ease: 'back.out(1.6)' });
      this.select(poly);
    }
    return poly;
  }

  setPolytopeKind(kind) {
    this.hyper.kind = kind;
    if (this.selected?.userData?.is4D) {
      this.selected.setKind(kind);
    } else if (this.polytopes.length > 0) {
      this.polytopes[this.polytopes.length - 1].setKind(kind);
    } else {
      this.addPolytope(kind);
    }
    this._notify();
  }

  applyMaterialPreset(key) {
    this.materialKey = key;
    if (this.selected && this.selected.isMesh && !this.selected.userData.is4D) {
      const next = (MATERIAL_PRESETS[key] || MATERIAL_PRESETS.clay)();
      this.selected.material?.dispose?.();
      this.selected.material = next;
    }
    this._notify();
  }

  // Interactive 3D / 4D Spatial Drawing Brush
  _startDraw() {
    this.drawing = true;
    this.drawPoints = [];
    const normal = new THREE.Vector3();
    this.camera.getWorldDirection(normal).negate();
    this.drawPlane.setFromNormalAndCoplanarPoint(normal, this.orbit.target);
    this._sampleDrawPoint();
  }

  _continueDraw() {
    this._sampleDrawPoint();
    if (this.drawPoints.length < 2) return;
    if (this.drawPreview) {
      this.scene.remove(this.drawPreview);
      this.drawPreview.geometry.dispose();
    }
    const geo = new THREE.BufferGeometry().setFromPoints(this.drawPoints);
    const mat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    this.drawPreview = new THREE.Line(geo, mat);
    this.scene.add(this.drawPreview);
  }

  _sampleDrawPoint() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.drawPlane, hit)) {
      if (this.drawPoints.length === 0 || this.drawPoints[this.drawPoints.length - 1].distanceTo(hit) > 0.05) {
        this.drawPoints.push(hit.clone());
      }
    }
  }

  _finishDraw() {
    this.drawing = false;
    if (this.drawPreview) {
      this.scene.remove(this.drawPreview);
      this.drawPreview.geometry.dispose();
      this.drawPreview.material.dispose();
      this.drawPreview = null;
    }
    if (this.drawPoints.length < 3) return;
    const curve = new THREE.CatmullRomCurve3(this.drawPoints);
    const geo = new THREE.TubeGeometry(curve, Math.max(24, this.drawPoints.length * 4), 0.036, 14, false);
    const mat = (MATERIAL_PRESETS[this.materialKey] || MATERIAL_PRESETS.hyper4d)();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `stroke_${this.draw4DMorph ? '4d' : '3d'}_${this.objects.length + 1}`;
    mesh.userData.basePos = geo.attributes.position.array.slice();
    mesh.userData.is4DStroke = this.draw4DMorph;
    mesh.userData.phase = Math.random() * Math.PI * 2;
    this.workspace.add(mesh);
    this.objects.push(mesh);
    if (this.draw4DMorph) this.drawStrokes.push(mesh);
    this.select(mesh);
  }

  async importFile(file) {
    const obj = await importAssetFile(file);
    obj.name = file.name;
    this.workspace.add(obj);
    this.objects.push(obj);
    gsap.from(obj.scale, { x: obj.scale.x * 0.01, y: obj.scale.y * 0.01, z: obj.scale.z * 0.01, duration: 0.45, ease: 'back.out(1.4)' });
    this.select(obj);
    return obj;
  }

  /** Load the Blender-authored 3 BHK home plan GLB onto the interactive Studio build plate. */
  async loadBlender3BHK() {
    const loader = new GLTFLoader();
    const gltf = await new Promise((resolve, reject) => {
      loader.parse(home3BHKBytes.buffer, '', resolve, reject);
    });
    this.clearAll();
    const root = gltf.scene;
    root.name = 'Blender_3BHK_Home_Plan';
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 5.4 / maxDim;
    root.scale.setScalar(scale);
    const scaledBox = new THREE.Box3().setFromObject(root);
    const center = scaledBox.getCenter(new THREE.Vector3());
    root.position.set(-center.x, -scaledBox.min.y, -center.z);
    root.traverse((ch) => {
      if (ch.isMesh) {
        ch.castShadow = true;
        ch.receiveShadow = true;
      }
    });
    this.workspace.add(root);
    this.objects.push(root);
    this.select(null); // keep gizmo out of the way for clean architectural orbiting
    gsap.to(this.camera.position, { x: 4.8, y: 4.6, z: 4.8, duration: 0.85, ease: 'power3.out' });
    gsap.to(this.orbit.target, { x: 0, y: 0.35, z: 0, duration: 0.85, ease: 'power3.out' });
    this._notify();
    return root;
  }

  async exportModel(format = 'glb') {
    if (format === 'stl') return exportSTL(this.workspace, 'threejs-studio-model.stl');
    return exportGLB(this.workspace, 'threejs-studio-model.glb');
  }

  removeObject(target = this.selected, silent = false) {
    if (!target) return;
    if (this.transform.object === target) this.transform.detach();
    this.workspace.remove(target);
    this.objects = this.objects.filter((o) => o !== target);
    this.polytopes = this.polytopes.filter((o) => o !== target);
    this.drawStrokes = this.drawStrokes.filter((o) => o !== target);
    target.traverse?.((ch) => {
      ch.geometry?.dispose?.();
      if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose?.());
      else ch.material?.dispose?.();
    });
    if (!silent) this.select(this.objects[this.objects.length - 1] || null);
  }

  clearAll() {
    for (const o of [...this.objects]) this.removeObject(o, true);
    this.select(null);
  }

  update(t, dt) {
    this.orbit.update();

    // Animate 4D polytopes (live W-plane rotations)
    for (const p of this.polytopes) {
      if (this.hyper.autoRotate) {
        p.angles.xw += dt * this.hyper.xw;
        p.angles.yw += dt * this.hyper.yw;
        p.angles.zw += dt * this.hyper.zw;
      } else {
        p.angles.xw = this.hyper.xw * Math.PI;
        p.angles.yw = this.hyper.yw * Math.PI;
        p.angles.zw = this.hyper.zw * Math.PI;
      }
      p.wSlice = this.hyper.wSlice;
      p.update4D();
    }

    // Animate 4D-morph drawn strokes through a subtle W-wave oscillation
    for (const s of this.drawStrokes) {
      const pos = s.geometry.attributes.position;
      const base = s.userData.basePos;
      const ph = s.userData.phase;
      for (let i = 0; i < pos.count; i++) {
        const ix = i * 3;
        const bx = base[ix], by = base[ix + 1], bz = base[ix + 2];
        const wave = 0.045 * Math.sin(t * 2.1 + ph + bx * 3.0 + by * 2.5);
        pos.setXYZ(i, bx, by + wave, bz + wave * 0.65);
      }
      pos.needsUpdate = true;
    }
  }

  render() {
    this.renderer.setRenderTarget(null);
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.render(this.scene, this.camera);
  }

  _notify() {
    this.onChange({
      count: this.objects.length,
      selected: this.selected?.name || 'None',
      secondary: this.secondary?.name || 'None',
      drawMode: this.drawMode,
      materialKey: this.materialKey,
      hyper: { ...this.hyper },
    });
  }
}
