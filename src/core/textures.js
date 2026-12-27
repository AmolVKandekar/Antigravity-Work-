// 01 PROCEDURAL TEXTURES · 02 NORMAL MAPS · 03 ROUGHNESS
// Seeded, tileable noise -> colour (sRGB), roughness (non-colour) and normal (non-colour) maps.
import * as THREE from 'three';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const mod = (n, p) => ((n % p) + p) % p;

export class Noise {
  constructor(seed = 1) {
    const r = mulberry32(seed * 9973 + 1);
    const a = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    this.p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.p[i] = a[i & 255];
    this.v = new Float32Array(256).map(() => r());
  }
  h(x, y) { return this.v[this.p[(this.p[x & 255] + y) & 255]]; }
  // periodic value noise (period px, py in lattice units)
  value(x, y, px, py = px) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const x0 = mod(xi, px), x1 = mod(xi + 1, px), y0 = mod(yi, py), y1 = mod(yi + 1, py);
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = this.h(x0, y0), b = this.h(x1, y0), c = this.h(x0, y1), d = this.h(x1, y1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  fbm(u, v, freq = 4, oct = 5, gain = 0.5) { return this.fbm2(u, v, freq, freq, oct, gain); }
  // anisotropic fbm: different integer frequencies along u and v
  fbm2(u, v, fx, fy, oct = 4, gain = 0.5) {
    let s = 0, amp = 0.5, n = 0;
    for (let o = 0; o < oct; o++) {
      s += this.value(u * fx, v * fy, fx, fy) * amp; n += amp; amp *= gain; fx *= 2; fy *= 2;
    }
    return s / n;
  }
  worley(u, v, freq) {
    const x = u * freq, y = v * freq, xi = Math.floor(x), yi = Math.floor(y);
    let d = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx, cy = yi + dy, wx = mod(cx, freq), wy = mod(cy, freq);
      const px = cx + this.h(wx, wy), py = cy + this.h(wy + 17, wx + 31);
      d = Math.min(d, (px - x) ** 2 + (py - y) ** 2);
    }
    return Math.sqrt(d);
  }
}

const mix = (a, b, t) => a + (b - a) * t;
const sat = (x) => Math.min(1, Math.max(0, x));
const smooth = (e0, e1, x) => { const t = sat((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const col = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// Each recipe returns [height, r, g, b (sRGB 0..1), roughness]
export const Recipes = {
  plaster(u, v, N) {
    const lo = N.fbm(u, v, 3, 4), hi = N.fbm(u, v, 48, 3);
    return [lo * 0.25 + hi * 0.75, ...mul(col([0.86, 0.80, 0.72], [0.76, 0.69, 0.6], lo), 0.94 + hi * 0.1), 0.84 + hi * 0.12];
  },
  wood(u, v, N) {
    const plank = Math.floor(v * 4), pv = v * 4 - plank, off = N.h(plank, 3);
    const g = N.fbm2(u + off, v, 2, 16, 4);
    const rings = Math.sin(v * 70 + g * 9 + off * 10) * 0.5 + 0.5;
    const fine = N.fbm2(u, v, 4, 128, 3);
    const seam = smooth(0, 0.035, pv) * smooth(1, 0.965, pv);
    const c = mul(col([0.36, 0.2, 0.1], [0.6, 0.38, 0.2], rings * 0.6 + fine * 0.4), (0.78 + off * 0.35) * (0.55 + 0.45 * seam));
    const wear = N.fbm(u, v, 4, 3);
    return [rings * 0.2 + fine * 0.3 + seam * 0.5, ...c, mix(0.35, 0.6, wear) + (1 - seam) * 0.3];
  },
  ceramic(u, v, N) {
    const sp = 1 - smooth(0.06, 0.13, N.worley(u, v, 40));
    const pool = N.fbm(u, v, 4, 4), fine = N.fbm(u, v, 64, 2);
    let c = col([0.9, 0.86, 0.77], [0.72, 0.6, 0.46], smooth(0.45, 0.75, pool));
    c = col(c, [0.24, 0.15, 0.09], sp * 0.9);
    return [pool * 0.25 - sp * 0.25 + fine * 0.1, ...c, 0.12 + fine * 0.08 + sp * 0.2];
  },
  terracotta(u, v, N) {
    const n = N.fbm(u, v, 8, 5), f = N.fbm(u, v, 96, 2);
    return [n * 0.4 + f * 0.6, ...mul(col([0.62, 0.33, 0.2], [0.74, 0.45, 0.3], n), 0.92 + f * 0.12), 0.82 + f * 0.1];
  },
  linen(u, v, N) {
    const wu = Math.abs(Math.sin(u * Math.PI * 2 * 140)), wv = Math.abs(Math.sin(v * Math.PI * 2 * 140));
    const slub = N.fbm2(u, v, 4, 64, 3);
    return [(wu + wv) * 0.3 + slub * 0.4, ...mul([0.82, 0.77, 0.68], 0.88 + slub * 0.18), 0.93];
  },
  brass(u, v, N) {
    const br = N.fbm2(u, v, 2, 256, 3), tar = N.fbm(u, v, 6, 4);
    return [br * 0.3, ...col([0.88, 0.68, 0.38], [0.55, 0.42, 0.24], smooth(0.55, 0.8, tar)), 0.22 + br * 0.12 + tar * 0.15];
  },
  asphalt(u, v, N) {
    const agg = N.worley(u, v, 64), dirt = N.fbm(u, v, 6, 5), grain = N.fbm(u, v, 64, 2);
    const puddle = smooth(0.5, 0.56, N.fbm(u, v, 3, 5));
    const base = mul([0.12, 0.12, 0.13], 0.75 + 0.5 * grain);
    const c = mul(base, mix(1, 0.5, puddle));
    return [mix(agg * 0.6 + dirt * 0.4, 0.3, puddle), ...c, mix(0.7 + dirt * 0.2, 0.04, puddle)];
  },
  brick(u, v, N) {
    const rows = 16, row = Math.floor(v * rows), by = v * rows - row;
    const bu = u * 8 + (row % 2) * 0.5, bi = Math.floor(bu), bx = bu - bi;
    const m = smooth(0, 0.06, bx) * smooth(1, 0.94, bx) * smooth(0, 0.12, by) * smooth(1, 0.88, by);
    const id = N.h(mod(bi, 8) + 40, row), fine = N.fbm(u, v, 64, 3), grime = N.fbm2(u, v, 16, 2, 3);
    let c = col([0.33, 0.31, 0.28], mul([0.42, 0.17, 0.11], 0.7 + 0.6 * id), m);
    c = mul(c, (0.85 + fine * 0.25) * mix(1, 0.6, smooth(0.5, 0.8, grime)));
    return [m * 0.8 + fine * 0.2, ...c, 0.86 + fine * 0.1];
  },
  paper(u, v, N) {
    const f = N.fbm(u, v, 64, 3), lo = N.fbm(u, v, 3, 3);
    return [f * 0.2, ...mul([0.56, 0.55, 0.54], 0.96 + f * 0.05 + lo * 0.03), 0.88];
  },
  rubber(u, v, N) {
    const h = N.fbm(u, v, 96, 3);
    return [h, 0.04, 0.04, 0.045, 0.8 + h * 0.15];
  },
  brushed(u, v, N) {
    const s = N.fbm2(u, v, 2, 256, 3), lo = N.fbm(u, v, 4, 3);
    return [s * 0.4, ...mul([0.92, 0.72, 0.4], 0.95 + s * 0.08), 0.24 + s * 0.08 + lo * 0.06];
  },
  rock(u, v, N) {
    const s = N.fbm(u, v, 4, 6), strata = Math.sin(v * 40 + s * 10) * 0.5 + 0.5;
    const lichen = smooth(0.6, 0.7, N.fbm(u + 0.3, v, 8, 4));
    const c = col(col([0.26, 0.23, 0.21], [0.42, 0.38, 0.33], strata), [0.5, 0.47, 0.28], lichen * 0.7);
    return [s * 0.6 + strata * 0.3, ...c, 0.82 + s * 0.1];
  },
  paint(u, v, N) {
    const chip = smooth(0.64, 0.68, N.fbm(u, v, 8, 5)), f = N.fbm(u, v, 64, 2);
    return [1 - chip * 0.6 + f * 0.1, ...col([0.9, 0.88, 0.84], [0.36, 0.2, 0.12], chip), mix(0.42, 0.82, chip)];
  },
  water(u, v, N) {
    return [N.fbm(u, v, 8, 5), 0.5, 0.5, 0.5, 0.1];
  },
};

function dataTex(data, size, colorSpace, repeat) {
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.colorSpace = colorSpace;
  t.repeat.set(repeat[0], repeat[1]);
  t.needsUpdate = true;
  return t;
}

const cache = new Map();

/** Build a texture set. repeat should express real-world scale (tiles per object size). */
export function makeSet(recipe, { size = 256, seed = 1, normal = 2, repeat = [1, 1] } = {}) {
  const key = `${recipe}|${size}|${seed}|${normal}`;
  let raw = cache.get(key);
  if (!raw) {
    const fn = Recipes[recipe], N = new Noise(seed), n = size * size;
    const H = new Float32Array(n), C = new Uint8Array(n * 4), R = new Uint8Array(n * 4), Nm = new Uint8Array(n * 4);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const s = fn((i + 0.5) / size, (j + 0.5) / size, N), k = j * size + i, k4 = k * 4;
      H[k] = s[0];
      C[k4] = sat(s[1]) * 255; C[k4 + 1] = sat(s[2]) * 255; C[k4 + 2] = sat(s[3]) * 255; C[k4 + 3] = 255;
      R[k4] = R[k4 + 1] = R[k4 + 2] = sat(s[4]) * 255; R[k4 + 3] = 255;
    }
    const k = (normal * size) / 64;
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const dx = (H[j * size + mod(i + 1, size)] - H[j * size + mod(i - 1, size)]) * 0.5 * k;
      const dy = (H[mod(j + 1, size) * size + i] - H[mod(j - 1, size) * size + i]) * 0.5 * k;
      const l = Math.hypot(dx, dy, 1), k4 = (j * size + i) * 4;
      Nm[k4] = (-dx / l * 0.5 + 0.5) * 255; Nm[k4 + 1] = (-dy / l * 0.5 + 0.5) * 255; Nm[k4 + 2] = (1 / l * 0.5 + 0.5) * 255; Nm[k4 + 3] = 255;
    }
    raw = { C, R, Nm };
    cache.set(key, raw);
  }
  const map = dataTex(raw.C, size, THREE.SRGBColorSpace, repeat);
  const roughnessMap = dataTex(raw.R, size, THREE.NoColorSpace, repeat);
  const normalMap = dataTex(raw.Nm, size, THREE.NoColorSpace, repeat);
  const base = repeat.slice();
  return {
    map, roughnessMap, normalMap,
    setDetail(s) { for (const t of [map, roughnessMap, normalMap]) t.repeat.set(base[0] * s, base[1] * s); },
  };
}
