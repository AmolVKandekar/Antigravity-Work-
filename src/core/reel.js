import * as THREE from 'three';

// The twelve realism controls. Stable production settings, editable live from the panel.
export const CONTROL_DEFS = [
  { key: 'texture', label: '01 · Procedural textures', params: { detailScale: [0.25, 4, 0.01] } },
  { key: 'normal', label: '02 · Normal maps & micro-relief', params: { strength: [0, 3, 0.01] } },
  { key: 'roughness', label: '03 · Material roughness', params: { scale: [0.1, 2, 0.01] } },
  { key: 'lighting', label: '04 · Golden-hour lighting', params: { key: [0, 3, 0.01], fill: [0, 3, 0.01], rim: [0, 3, 0.01] } },
  { key: 'shadows', label: '05 · Soft shadows', params: { softness: [0, 4, 0.01] } },
  { key: 'ao', label: '06 · Ambient occlusion', params: { enabled: null, radius: [0.02, 4, 0.01], intensity: [0, 3, 0.01] } },
  { key: 'sss', label: '07 · Subsurface & translucency', params: { amount: [0, 3, 0.01] } },
  { key: 'reflections', label: '08 · Reflections', params: { intensity: [0, 3, 0.01] } },
  { key: 'fog', label: '09 · Volumetric fog & depth', params: { density: [0, 4, 0.01] } },
  { key: 'bloom', label: '10 · Bloom & highlight glow', params: { strength: [0, 2, 0.01], threshold: [0, 12, 0.01], radius: [0, 1, 0.01] } },
  { key: 'motionBlur', label: '11 · Motion blur', params: { shutterAngle: [0, 360, 1] } },
  { key: 'tone', label: '12 · ACES tone mapping', params: { exposure: [0.05, 4, 0.01] } },
];

const DEFAULTS = {
  texture: { detailScale: 1 }, normal: { strength: 1 }, roughness: { scale: 1 },
  lighting: { key: 1, fill: 1, rim: 1 }, shadows: { softness: 1 },
  ao: { enabled: true, radius: 0.3, intensity: 1 }, sss: { amount: 1 }, reflections: { intensity: 1 },
  fog: { density: 1 }, bloom: { strength: 0.3, threshold: 3, radius: 0.4 },
  motionBlur: { shutterAngle: 162 }, tone: { exposure: 1 },
};

function merge(a, b) { for (const k in b) a[k] = typeof b[k] === 'object' ? merge(a[k] || {}, b[k]) : b[k]; return a; }

export class Reel {
  constructor(renderer, overrides = {}) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 9 / 16, 0.1, 200);
    this.controls = merge(structuredClone(DEFAULTS), overrides);
    this.duration = 12;
    this.tracked = []; this.sets = []; this.shadowLights = [];
    this.roles = { key: [], fill: [], rim: [] };
    this.prepassHide = []; this.prepassNoHook = [];
    this.fogBase = 0; this.envBase = 1; this.aoFade = 30;
  }
  tex(recipe, opts) { const s = makeSetProxy(recipe, opts); this.sets.push(s); return s; }
  track(m) {
    this.tracked.push({ m, normal: m.normalScale ? m.normalScale.x : null, rough: m.roughness, att: m.attenuationDistance });
    return m;
  }
  light(role, l) { l.userData.base = l.intensity; this.roles[role].push(l); this.scene.add(l); return l; }
  shadow(l, radius, size = 2048, extent = 4) {
    l.castShadow = true;
    l.shadow.mapSize.set(size, size);
    l.shadow.bias = -0.0003; l.shadow.normalBias = 0.02;
    if (l.shadow.camera.isOrthographicCamera) Object.assign(l.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent });
    l.shadow.camera.updateProjectionMatrix();
    this.shadowLights.push({ l, radius });
  }
  bakeEnv(position, far = 100, toggle = []) {
    const pm = new THREE.PMREMGenerator(this.renderer);
    toggle.forEach((f) => f(true));
    this.envRT = pm.fromScene(this.scene, 0, 0.05, far, { size: 256, position });
    toggle.forEach((f) => f(false));
    pm.dispose();
    this.scene.environment = this.envRT.texture;
  }
  applyControls() {
    const c = this.controls;
    for (const t of this.tracked) {
      if (t.normal != null) t.m.normalScale.setScalar(t.normal * c.normal.strength);
      if (t.rough != null) t.m.roughness = Math.min(1, t.rough * c.roughness.scale);
      if (t.att != null && t.att !== Infinity) t.m.attenuationDistance = t.att * Math.max(0.01, c.sss.amount);
    }
    for (const s of this.sets) s.setDetail(c.texture.detailScale);
    for (const { l, radius } of this.shadowLights) l.shadow.radius = Math.max(1, radius * c.shadows.softness);
    if (this.scene.fog) this.scene.fog.density = this.fogBase * c.fog.density;
    this.scene.environmentIntensity = this.envBase * c.reflections.intensity;
    for (const role of ['key', 'fill', 'rim']) for (const l of this.roles[role]) l.intensity = l.userData.base * c.lighting[role];
    this.onControls?.(c);
  }
  setAspect(a) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); }
  update() {}
}

import { makeSet } from './textures.js';
function makeSetProxy(recipe, opts) { return makeSet(recipe, opts); }
