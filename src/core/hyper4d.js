// 4D Spatial Geometry & Projection Library (X, Y, Z, W -> R^3)
// Supports 6-plane 4D rotations (XY, XZ, YZ, XW, YW, ZW), stereographic/perspective projection,
// and canonical 4D polytopes (Tesseract / 8-Cell, 16-Cell, 24-Cell, Clifford Hyper-Torus).
import * as THREE from 'three';

/** Rotate a 4D point [x,y,z,w] across active 4D rotation angles (radians). */
export function rotate4D(pt, { xw = 0, yw = 0, zw = 0, xy = 0, xz = 0, yz = 0 }) {
  let [x, y, z, w] = pt;
  if (xw) { const c = Math.cos(xw), s = Math.sin(xw); [x, w] = [x * c - w * s, x * s + w * c]; }
  if (yw) { const c = Math.cos(yw), s = Math.sin(yw); [y, w] = [y * c - w * s, y * s + w * c]; }
  if (zw) { const c = Math.cos(zw), s = Math.sin(zw); [z, w] = [z * c - w * s, z * s + w * c]; }
  if (xy) { const c = Math.cos(xy), s = Math.sin(xy); [x, y] = [x * c - y * s, x * s + y * c]; }
  if (xz) { const c = Math.cos(xz), s = Math.sin(xz); [x, z] = [x * c - z * s, x * s + z * c]; }
  if (yz) { const c = Math.cos(yz), s = Math.sin(yz); [y, z] = [y * c - z * s, y * s + z * c]; }
  return [x, y, z, w];
}

/** Project a 4D point into 3D space using perspective distance wDist and offset wSlice. */
export function project4Dto3D([x, y, z, w], wDist = 2.8, wSlice = 0, scale = 1) {
  const denom = Math.max(0.45, wDist - (w - wSlice));
  const k = (scale * wDist * 0.52) / denom;
  return [x * k, y * k, z * k, w];
}

/** Generate canonical 4D polytope { vertices: number[][], edges: [number, number][] } */
export function buildPolytope4D(kind = 'tesseract') {
  const vertices = [];
  const edges = [];

  if (kind === '16cell') {
    // 8 vertices on the 4 axes (+/-1), 24 edges connecting all non-opposite pairs
    for (let a = 0; a < 4; a++) {
      for (const s of [-1, 1]) {
        const v = [0, 0, 0, 0];
        v[a] = s * 1.25;
        vertices.push(v);
      }
    }
    for (let i = 0; i < vertices.length; i++) {
      for (let j = i + 1; j < vertices.length; j++) {
        const dot = vertices[i][0] * vertices[j][0] + vertices[i][1] * vertices[j][1] + vertices[i][2] * vertices[j][2] + vertices[i][3] * vertices[j][3];
        if (Math.abs(dot) < 0.01) edges.push([i, j]);
      }
    }
  } else if (kind === '24cell') {
    // 24 vertices: all permutations of (+/-1, +/-1, 0, 0), 96 edges at distance sqrt(2)
    for (let a = 0; a < 4; a++) {
      for (let b = a + 1; b < 4; b++) {
        for (const sa of [-1, 1]) {
          for (const sb of [-1, 1]) {
            const v = [0, 0, 0, 0];
            v[a] = sa * 0.88;
            v[b] = sb * 0.88;
            vertices.push(v);
          }
        }
      }
    }
    for (let i = 0; i < vertices.length; i++) {
      for (let j = i + 1; j < vertices.length; j++) {
        const d2 = (vertices[i][0] - vertices[j][0]) ** 2 + (vertices[i][1] - vertices[j][1]) ** 2 + (vertices[i][2] - vertices[j][2]) ** 2 + (vertices[i][3] - vertices[j][3]) ** 2;
        if (Math.abs(d2 - 2 * 0.88 * 0.88) < 0.05) edges.push([i, j]);
      }
    }
  } else if (kind === 'clifford') {
    // 4D Clifford Torus (flat torus living on S^3 in R^4): (cos u, sin u, cos v, sin v)
    const nu = 20, nv = 16;
    for (let i = 0; i < nu; i++) {
      const u = (i / nu) * Math.PI * 2;
      for (let j = 0; j < nv; j++) {
        const v = (j / nv) * Math.PI * 2;
        vertices.push([Math.cos(u), Math.sin(u), Math.cos(v), Math.sin(v)]);
        const idx = i * nv + j;
        edges.push([idx, i * nv + ((j + 1) % nv)]);
        edges.push([idx, ((i + 1) % nu) * nv + j]);
      }
    }
  } else {
    // Tesseract (8-cell): 16 vertices (+/-0.75)^4, 32 edges differing in 1 coordinate
    for (let i = 0; i < 16; i++) {
      vertices.push([
        i & 1 ? 0.78 : -0.78,
        i & 2 ? 0.78 : -0.78,
        i & 4 ? 0.78 : -0.78,
        i & 8 ? 0.78 : -0.78,
      ]);
    }
    for (let i = 0; i < 16; i++) {
      for (let bit = 0; bit < 4; bit++) {
        const j = i ^ (1 << bit);
        if (j > i) edges.push([i, j]);
      }
    }
  }

  return { kind, vertices, edges };
}

/**
 * Reusable 3D object visualizing a 4D polytope with metallic strut tubes, glowing vertex nodes,
 * and W-depth color coding.
 */
export class Polytope4DObject extends THREE.Group {
  constructor(kind = 'tesseract', { scale = 1, colorA = 0x38bdf8, colorB = 0xf472b6, strutRadius = 0.018 } = {}) {
    super();
    this.scaleFactor = scale;
    this.colorA = new THREE.Color(colorA);
    this.colorB = new THREE.Color(colorB);
    this.strutRadius = strutRadius;
    this.angles = { xw: 0, yw: 0, zw: 0, xy: 0, xz: 0, yz: 0 };
    this.wDist = 2.85;
    this.wSlice = 0;
    this._up = new THREE.Vector3(0, 1, 0);
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._mid = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._m = new THREE.Matrix4();
    this._c = new THREE.Color();

    this.setKind(kind);
  }

  setKind(kind) {
    while (this.children.length) {
      const ch = this.children.pop();
      ch.geometry?.dispose?.();
      ch.material?.dispose?.();
    }
    this.data = buildPolytope4D(kind);
    const { vertices, edges } = this.data;

    const strutGeo = new THREE.CylinderGeometry(this.strutRadius, this.strutRadius, 1, 10, 1);
    const strutMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.75,
      roughness: 0.18,
      clearcoat: 0.8,
      clearcoatRoughness: 0.1,
      emissive: new THREE.Color(0x1e293b),
      emissiveIntensity: 0.35,
    });
    this.struts = new THREE.InstancedMesh(strutGeo, strutMat, edges.length);
    this.struts.castShadow = true;
    this.struts.receiveShadow = true;
    this.add(this.struts);

    const nodeGeo = new THREE.SphereGeometry(this.strutRadius * 2.1, 18, 14);
    const nodeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.35,
      roughness: 0.15,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.6,
    });
    this.nodes = new THREE.InstancedMesh(nodeGeo, nodeMat, vertices.length);
    this.nodes.castShadow = true;
    this.add(this.nodes);

    this.projected = new Array(vertices.length);
    this.update4D();
  }

  update4D() {
    const { vertices, edges } = this.data;
    for (let i = 0; i < vertices.length; i++) {
      const r4 = rotate4D(vertices[i], this.angles);
      const p = project4Dto3D(r4, this.wDist, this.wSlice, this.scaleFactor);
      this.projected[i] = p;
      const t = THREE.MathUtils.clamp((p[3] + 1.2) / 2.4, 0, 1);
      const nodeScale = 0.75 + 0.55 * t;
      this._m.compose(
        this._a.set(p[0], p[1], p[2]),
        this._q.identity(),
        this._s.setScalar(nodeScale),
      );
      this.nodes.setMatrixAt(i, this._m);
      this._c.copy(this.colorA).lerp(this.colorB, t);
      this.nodes.setColorAt(i, this._c);
    }

    for (let e = 0; e < edges.length; e++) {
      const pa = this.projected[edges[e][0]];
      const pb = this.projected[edges[e][1]];
      this._a.set(pa[0], pa[1], pa[2]);
      this._b.set(pb[0], pb[1], pb[2]);
      this._dir.subVectors(this._b, this._a);
      const len = Math.max(0.0001, this._dir.length());
      this._mid.addVectors(this._a, this._b).multiplyScalar(0.5);
      this._q.setFromUnitVectors(this._up, this._dir.normalize());
      const wAvg = (pa[3] + pb[3]) * 0.5;
      const t = THREE.MathUtils.clamp((wAvg + 1.2) / 2.4, 0, 1);
      const rad = 0.7 + 0.5 * t;
      this._m.compose(this._mid, this._q, this._s.set(rad, len, rad));
      this.struts.setMatrixAt(e, this._m);
      this._c.copy(this.colorA).lerp(this.colorB, t);
      this.struts.setColorAt(e, this._c);
    }

    this.nodes.instanceMatrix.needsUpdate = true;
    if (this.nodes.instanceColor) this.nodes.instanceColor.needsUpdate = true;
    this.struts.instanceMatrix.needsUpdate = true;
    if (this.struts.instanceColor) this.struts.instanceColor.needsUpdate = true;
  }
}
