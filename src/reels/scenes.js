import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Reel } from '../core/reel.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sunDir = (elevDeg, azimuth) => new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevDeg), azimuth);
const lathe = (pts, seg = 64, smooth = 0) => {
  const vecs = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const profile = smooth > 0 ? new THREE.SplineCurve(vecs).getPoints(smooth) : vecs;
  return new THREE.LatheGeometry(profile, seg);
};
const pbr = (set, extra = {}, Physical = false) =>
  new (Physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ ...(set ? { map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap } : {}), roughness: 1, ...extra });
function mesh(geo, mat, { pos, rot, scale, cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (pos) m.position.copy(pos);
  if (rot) m.rotation.set(...rot);
  if (scale) typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.copy(scale);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

/* ───────────────────────── 1. GOLDEN HOUR ATELIER ───────────────────────── */
export class Atelier extends Reel {
  meta = {
    handle: 'studio.atelier', hue: 30, title: 'Golden hour, slow light',
    caption: 'Late sun through the studio window. Speckled glaze, beeswax and linen. #ceramics #goldenhour #threejs',
    audio: 'Generated scene · Atelier · real-time Three.js', likes: '48.2K', comments: '612', shares: '2.1K',
  };
  constructor(r) {
    super(r, { fog: { density: 0 }, ao: { radius: 0.14, intensity: 1.15 }, bloom: { strength: 0.32, threshold: 4.5, radius: 0.35 }, tone: { exposure: 0.85 } });
    this.duration = 14; this.aoFade = 6;
  }
  build() {
    const s = this.scene, cam = this.camera;
    cam.fov = 30; cam.near = 0.05; cam.far = 150; cam.updateProjectionMatrix();
    const sun = sunDir(10, -1.2);

    const sky = new Sky(); sky.scale.setScalar(120);
    sky.material.uniforms.sunPosition.value.copy(sun);
    sky.material.uniforms.rayleigh.value = 2.2; sky.material.uniforms.mieCoefficient.value = 0.006;
    s.add(sky); this.prepassHide.push(sky);

    // Room shell (plaster), with a window opening in the left wall
    const plaster = this.tex('plaster', { seed: 3, normal: 1.2, repeat: [3, 2.4] });
    const wallMat = this.track(pbr(plaster, { color: 0xfff4e6 }));
    s.add(mesh(new THREE.PlaneGeometry(4, 3), wallMat, { pos: V(0.1, 1.5, -0.85) }));
    s.add(mesh(new THREE.PlaneGeometry(4, 3), wallMat, { pos: V(1.6, 1.5, 0.6), rot: [0, -Math.PI / 2, 0] }));
    s.add(mesh(new THREE.PlaneGeometry(4, 4), wallMat, { pos: V(0.1, 2.8, 0.6), rot: [Math.PI / 2, 0, 0] }));
    const lw = (z0, z1, y0, y1) => s.add(mesh(new THREE.BoxGeometry(0.12, y1 - y0, z1 - z0), wallMat, { pos: V(-1.45, (y0 + y1) / 2, (z0 + z1) / 2) }));
    lw(-0.9, 3, 0, 0.95); lw(-0.9, 3, 2.05, 2.9); lw(-0.9, -0.35, 0.95, 2.05); lw(0.85, 3, 0.95, 2.05);
    const frameMat = this.track(pbr(null, { color: 0x2b2520, roughness: 0.6 }));
    s.add(mesh(new THREE.BoxGeometry(0.06, 1.1, 0.035), frameMat, { pos: V(-1.45, 1.5, 0.25) }));
    s.add(mesh(new THREE.BoxGeometry(0.06, 0.035, 1.2), frameMat, { pos: V(-1.45, 1.5, 0.25) }));

    // Table + floor (wood, real-world plank scale)
    const wood = this.tex('wood', { seed: 7, normal: 2, repeat: [1.1, 1] });
    const woodMat = this.track(pbr(wood, { color: 0xffffff }));
    s.add(mesh(new THREE.BoxGeometry(1.9, 0.05, 1.05), woodMat, { pos: V(0, 0.725, 0.05) }));
    const floor = this.tex('wood', { seed: 11, normal: 2, repeat: [2.5, 3] });
    s.add(mesh(new THREE.PlaneGeometry(5, 5), this.track(pbr(floor, { color: 0x9a8a7a })), { pos: V(0, 0, 0.6), rot: [-Math.PI / 2, 0, 0] }));

    // Speckled glazed vase (spline-smoothed silhouette, zero faceting)
    const glaze = this.tex('ceramic', { seed: 5, normal: 1.5, repeat: [3, 2] });
    const vaseMat = this.track(pbr(glaze, { clearcoat: 0.72, clearcoatRoughness: 0.08, normalScale: new THREE.Vector2(0.55, 0.55) }, true));
    const vase = mesh(lathe([[0, 0], [0.054, 0], [0.072, 0.025], [0.09, 0.085], [0.088, 0.155], [0.058, 0.23], [0.036, 0.28], [0.04, 0.31], [0.034, 0.312], [0.028, 0.29]], 96, 56), vaseMat, { pos: V(-0.13, 0.75, -0.02) });
    s.add(vase);

    // Folded linen cloth (strictly above table top y=0.75, no intersection clipping)
    const linen = this.tex('linen', { seed: 9, normal: 1.4, repeat: [1.5, 1.5] });
    const cloth = new THREE.PlaneGeometry(0.58, 0.44, 80, 60); cloth.rotateX(-Math.PI / 2);
    const cp = cloth.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), z = cp.getZ(i);
      const edge = THREE.MathUtils.smoothstep(Math.abs(x), 0.29, 0.22) * THREE.MathUtils.smoothstep(Math.abs(z), 0.22, 0.16);
      const fold = 0.0045 * (0.5 + 0.5 * Math.sin(x * 22 + z * 6)) * (0.4 + 0.6 * Math.cos(z * 8)) + 0.0012 * (0.5 + 0.5 * Math.sin(x * 58));
      cp.setY(i, 0.002 + fold * edge);
    }
    cloth.computeVertexNormals();
    s.add(mesh(cloth, this.track(pbr(linen, { sheen: 1, sheenColor: new THREE.Color(0xfff0dc), sheenRoughness: 0.55, side: THREE.DoubleSide }, true)), { pos: V(0.18, 0.751, 0.14), rot: [0, 0.22, 0] }));
    const terracotta = this.tex('terracotta', { seed: 4, normal: 1.6, repeat: [3, 1] });
    s.add(mesh(lathe([[0, 0], [0.05, 0], [0.09, 0.025], [0.112, 0.06], [0.109, 0.066], [0.086, 0.036], [0.05, 0.03], [0, 0.03]], 72, 32), this.track(pbr(terracotta)), { pos: V(0.18, 0.758, 0.15) }));

    // Beeswax candle (07: translucency via attenuation) + brass coaster + flame practical
    const brass = this.tex('brass', { seed: 2, normal: 1, repeat: [1, 1] });
    const brassMat = this.track(pbr(brass, { metalness: 1 }));
    s.add(mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.006, 48), brassMat, { pos: V(0.06, 0.753, -0.22) }));
    const wax = this.track(new THREE.MeshPhysicalMaterial({ color: 0xf1d29a, roughness: 0.5, transmission: 0.45, thickness: 0.06, ior: 1.44, attenuationColor: new THREE.Color(0xe08a3c), attenuationDistance: 0.05 }));
    s.add(mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.15, 64), wax, { pos: V(0.06, 0.831, -0.22) }));
    s.add(mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.012), new THREE.MeshStandardMaterial({ color: 0x111111 }), { pos: V(0.06, 0.912, -0.22) }));
    this.flame = mesh(lathe([[0, 0], [0.006, 0.006], [0.0065, 0.014], [0.003, 0.028], [0, 0.036]], 32, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(12, 5.5, 1.8) }), { pos: V(0.06, 0.914, -0.22), cast: false });
    s.add(this.flame); this.prepassHide.push(this.flame);
    this.candle = this.light('key', new THREE.PointLight(0xff9a40, 0.25, 3, 2)); this.candle.position.set(0.06, 0.946, -0.22);

    // Brass dish
    s.add(mesh(lathe([[0, 0], [0.06, 0], [0.075, 0.012], [0.072, 0.014], [0.056, 0.004], [0, 0.004]], 64, 24), brassMat, { pos: V(-0.28, 0.75, 0.24) }));

    // 04 Golden hour: low warm sun (key), cool sky (fill), warm bounce (rim)
    // 05 Soft shadows: tight normalBias for close-up tabletop contact
    const key = this.light('key', new THREE.DirectionalLight(0xffb070, 5.5));
    key.position.copy(sun).multiplyScalar(6).add(V(0, 0.8, 0)); key.target.position.set(0, 0.9, -0.3); s.add(key.target);
    this.shadow(key, 4, 2048, 1.7);
    key.shadow.bias = -0.00015; key.shadow.normalBias = 0.004;
    this.light('fill', new THREE.HemisphereLight(0xa9c6ff, 0x6b4a30, 0.35));
    const rim = this.light('rim', new THREE.DirectionalLight(0xffcf9a, 0.5)); rim.position.set(1.5, 1.6, -1);

    this.bakeEnv(V(0, 1.0, 0.4), 150, [(on) => (sky.material.uniforms.showSunDisc.value = on ? 0 : 1)]);
    this.envBase = 0.6;
  }
  update(t) {
    const ph = (t / this.duration) * TAU, k = 0.5 - 0.5 * Math.cos(ph);
    this.camera.position.set(0.06 + 0.13 * Math.sin(ph), 1.03 + 0.03 * k, 1.44 - 0.14 * k);
    this.camera.lookAt(-0.02, 0.86, -0.02);
    const f = 1 + 0.08 * Math.sin(t * 23) + 0.05 * Math.sin(t * 37.3);
    this.flame.scale.set(1, f, 1); this.candle.intensity = this.candle.userData.base * f * this.controls.lighting.key;
  }
}

/* ───────────────────────── 2. NEON ALLEY (night, after rain) ───────────────────────── */
export class NeonAlley extends Reel {
  meta = {
    handle: 'nightshift.city', hue: 300, title: 'After the rain',
    caption: 'Wet asphalt, sodium lamp, neon hum. Every reflection comes from the alley itself. #neon #night #cyberpunk',
    audio: 'Generated scene · Neon Alley · real-time Three.js', likes: '91.7K', comments: '1,204', shares: '6.3K',
  };
  constructor(r) {
    super(r, { ao: { radius: 0.45, intensity: 1 }, bloom: { strength: 0.55, threshold: 2.6, radius: 0.48 }, tone: { exposure: 1.05 } });
    this.duration = 16; this.aoFade = 25;
  }
  build() {
    const s = this.scene, cam = this.camera;
    cam.fov = 40; cam.near = 0.1; cam.far = 80; cam.updateProjectionMatrix();
    const fogColor = new THREE.Color(0x0b1124);
    s.background = fogColor; s.fog = new THREE.FogExp2(fogColor, 0.022); this.fogBase = 0.022;

    // Wet asphalt with clearcoat puddles so neon reflections stay sharp while aggregate stays matte
    const asphalt = this.tex('asphalt', { seed: 21, normal: 2.5, size: 512, repeat: [1.5, 14] });
    const roadMat = this.track(pbr(asphalt, { clearcoat: 1.0, clearcoatRoughness: 1.0, clearcoatRoughnessMap: asphalt.roughnessMap, envMapIntensity: 1.9 }, true));
    s.add(mesh(new THREE.PlaneGeometry(4.4, 44), roadMat, { pos: V(0, 0, -16), rot: [-Math.PI / 2, 0, 0], cast: false }));
    const brick = this.tex('brick', { seed: 8, normal: 3, repeat: [10, 2.2] });
    const brickMat = this.track(pbr(brick));
    for (const side of [-1, 1]) s.add(mesh(new THREE.BoxGeometry(0.5, 9, 44), brickMat, { pos: V(side * 2.45, 4.5, -16) }));
    s.add(mesh(new THREE.BoxGeometry(6, 9, 0.5), brickMat, { pos: V(0, 4.5, -36) }));

    // Lit windows (emissive practicals)
    const rng = (i) => (Math.sin(i * 127.1) * 43758.5453) % 1;
    for (let i = 0; i < 22; i++) {
      const side = i % 2 ? 1 : -1, z = -3 - i * 1.4, y = 3 + Math.abs(rng(i)) * 4;
      if (Math.abs(rng(i * 3)) < 0.35) continue;
      const warm = Math.abs(rng(i * 7)) > 0.4;
      const c = warm ? new THREE.Color().setRGB(1.6, 1.05, 0.55) : new THREE.Color().setRGB(0.5, 0.8, 1.4);
      s.add(mesh(new THREE.PlaneGeometry(0.7, 0.9), new THREE.MeshBasicMaterial({ color: c }), { pos: V(side * 2.19, y, z), rot: [0, -side * Math.PI / 2, 0], cast: false }));
    }

    // Neon signs with matching practical lights + wet-road specular bounce
    const neon = (geo, rgb, pos, rot, lightPos, li) => {
      const m = mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...rgb) }), { pos, rot, cast: false });
      s.add(m);
      const pl = this.light('key', new THREE.PointLight(new THREE.Color().setRGB(...rgb).multiplyScalar(1 / Math.max(...rgb)), li, 11, 2));
      pl.position.copy(lightPos);
      return m;
    };
    neon(new THREE.TorusGeometry(0.45, 0.025, 12, 96), [9, 0.6, 4.5], V(-2.17, 3.2, -3), [0, Math.PI / 2, 0], V(-1.4, 2.7, -3), 6.5);
    const zig = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 0.35, 0.25), V(0, 0.1, 0.55), V(0, 0.5, 0.85), V(0, 0.25, 1.15)], false, 'catmullrom', 0);
    this.flicker = neon(new THREE.TubeGeometry(zig, 64, 0.022, 10), [0.4, 5, 9], V(2.17, 2.4, -6.5), [0, 0, 0], V(1.4, 2.2, -5.9), 6.5);
    neon(new THREE.TorusGeometry(0.3, 0.02, 10, 3), [9, 3, 0.4], V(-2.17, 2.6, -10), [0, Math.PI / 2, Math.PI / 2], V(-1.5, 2.3, -10), 5);
    // Blade sign
    s.add(mesh(new THREE.BoxGeometry(0.6, 1.8, 0.08), this.track(pbr(null, { color: 0x101014, roughness: 0.4, metalness: 0.6 })), { pos: V(1.85, 4.2, -13), rot: [0, Math.PI / 2, 0] }));
    for (let i = 0; i < 4; i++) s.add(mesh(new THREE.BoxGeometry(0.03, 0.28, 0.46), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(6, 0.5, 1.5) }), { pos: V(1.8, 3.6 + i * 0.4, -13), cast: false }));

    // Sodium street lamp (shadow-casting key)
    const lampHead = mesh(new THREE.CylinderGeometry(0.12, 0.25, 0.18, 24), this.track(pbr(null, { color: 0x222222, roughness: 0.5, metalness: 0.8 })), { pos: V(1.4, 4.4, -8.5) });
    s.add(lampHead);
    s.add(mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(12, 6, 2) }), { pos: V(1.4, 4.28, -8.5), cast: false }));
    s.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0), lampHead.material, { pos: V(1.9, 4.45, -8.5), rot: [0, 0, Math.PI / 2] }));
    const spot = this.light('key', new THREE.SpotLight(0xffa850, 75, 22, 0.75, 0.6, 2));
    spot.position.set(1.4, 4.25, -8.5); spot.target.position.set(0.6, 0, -8); s.add(spot.target);
    this.shadow(spot, 5, 1024); spot.shadow.camera.near = 0.5; spot.shadow.camera.far = 20;

    // Props
    const metal = this.track(pbr(null, { color: 0x5a6068, roughness: 0.35, metalness: 1 }));
    s.add(mesh(new THREE.BoxGeometry(1.2, 1.1, 0.8), this.track(pbr(null, { color: 0x1d3328, roughness: 0.55, metalness: 0.4 })), { pos: V(-1.55, 0.55, -7), rot: [0, 0.1, 0] }));
    for (const [x, z] of [[-2.15, -1], [2.15, -4], [2.15, -15]]) s.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 9, 12), metal, { pos: V(x, 4.5, z) }));
    for (const [x, y, z] of [[2.0, 3.2, -2], [-2.0, 5, -12], [2.0, 2.8, -18]]) s.add(mesh(new THREE.BoxGeometry(0.6, 0.5, 0.9), metal, { pos: V(x, y, z) }));

    // Moonlight fill + cool rim from the cross street
    this.light('fill', new THREE.HemisphereLight(0x2d4175, 0x090b14, 0.28));
    const rim = this.light('rim', new THREE.DirectionalLight(0x7f9cff, 0.3)); rim.position.set(0, 6, -30);

    this.bakeEnv(V(0, 0.45, -5.5), 80); // 08: low capture right above wet asphalt for colored neon reflections
    this.envBase = 1.25;
  }
  update(t) {
    const ph = (t / this.duration) * TAU, k = 0.5 - 0.5 * Math.cos(ph);
    this.camera.position.set(0.15 * Math.sin(ph), 1.25 + 0.05 * Math.sin(ph * 2), 5.5 - 2.2 * k);
    this.camera.lookAt(0.1 * Math.sin(ph + 1), 1.85, -10);
    const on = Math.sin(t * 31) > -0.92 && !(t % 5 > 4.6 && Math.sin(t * 90) > 0);
    this.flicker.material.color.setRGB(0.4, 5, 9).multiplyScalar(on ? 1 : 0.08);
  }
}

/* ───────────────────────── 3. CHROME STUDIO ───────────────────────── */
export class ChromeStudio extends Reel {
  meta = {
    handle: 'form.lab', hue: 200, title: 'Material study No. 7',
    caption: 'Chrome, brushed gold, frosted glass, jade and rubber under one softbox. #3d #productdesign #materials',
    audio: 'Generated scene · Chrome Studio · real-time Three.js', likes: '27.9K', comments: '388', shares: '1.4K',
  };
  constructor(r) {
    super(r, { fog: { density: 0 }, ao: { radius: 0.15, intensity: 1 }, bloom: { strength: 0.12, threshold: 7.5, radius: 0.25 }, tone: { exposure: 0.96 } });
    this.duration = 16; this.aoFade = 12;
  }
  build() {
    const s = this.scene, cam = this.camera;
    cam.fov = 30; cam.near = 0.05; cam.far = 60; cam.updateProjectionMatrix();

    // Cyclorama backdrop: floor → curve → wall
    const geo = new THREE.PlaneGeometry(12, 1, 1, 96), p = geo.attributes.position, uv = geo.attributes.uv;
    const L1 = 6, R = 2, arc = (Math.PI / 2) * R, L = L1 + arc + 6;
    for (let i = 0; i < p.count; i++) {
      const sv = uv.getY(i) * L; let y, z;
      if (sv < L1) { y = 0; z = 4 - sv; }
      else if (sv < L1 + arc) { const a = (sv - L1) / R; y = R - R * Math.cos(a); z = 4 - L1 - R * Math.sin(a); }
      else { y = R + (sv - L1 - arc); z = 4 - L1 - R; }
      p.setXYZ(i, p.getX(i), y, z);
    }
    geo.computeVertexNormals();
    const paper = this.tex('paper', { seed: 6, normal: 0.6, repeat: [6, 7] });
    s.add(mesh(geo, this.track(pbr(paper, { color: 0xdedede })), { cast: false }));

    const plinthMat = this.track(pbr(this.tex('plaster', { seed: 12, normal: 0.6, repeat: [2, 0.4] }), { color: 0xf4f2ee }));
    s.add(mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.3, 96), plinthMat, { pos: V(0, 0.15, 0) }));
    const turn = new THREE.Group(); turn.position.y = 0.3; s.add(turn); this.turn = turn;

    this.cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
    this.cubeCam = new THREE.CubeCamera(0.05, 40, this.cubeRT);
    this.cubeCam.children.forEach((c) => c.layers.enableAll());
    this.chrome = mesh(new THREE.SphereGeometry(0.21, 96, 64), this.track(new THREE.MeshStandardMaterial({ color: 0xf0f0f0, metalness: 1, roughness: 0.05, envMap: this.cubeRT.texture })), { pos: V(-0.33, 0.21, 0.06) });
    turn.add(this.chrome);

    const brushed = this.tex('brushed', { seed: 3, normal: 0.8, repeat: [6, 1] });
    turn.add(mesh(new THREE.TorusKnotGeometry(0.14, 0.042, 256, 32), this.track(pbr(brushed, { metalness: 1, anisotropy: 0.7 }, true)), { pos: V(0.24, 0.29, -0.15) }));
    const rubber = this.tex('rubber', { seed: 4, normal: 0.8, repeat: [1, 1] });
    turn.add(mesh(new RoundedBoxGeometry(0.28, 0.28, 0.28, 5, 0.042), this.track(pbr(rubber)), { pos: V(0.06, 0.14, 0.32), rot: [0, 0.6, 0] }));
    turn.add(mesh(new THREE.CapsuleGeometry(0.085, 0.21, 12, 48), this.track(new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, roughness: 0.22, thickness: 0.18, ior: 1.5, attenuationColor: new THREE.Color(0xd8ecff), attenuationDistance: 0.6 })), { pos: V(-0.07, 0.19, -0.34) }));
    turn.add(mesh(new THREE.IcosahedronGeometry(0.105, 6), this.track(new THREE.MeshPhysicalMaterial({ color: 0x7cc8a2, transmission: 0.6, roughness: 0.32, thickness: 0.2, ior: 1.6, attenuationColor: new THREE.Color(0x2f8f5f), attenuationDistance: 0.12 })), { pos: V(0.32, 0.063, 0.18), scale: V(1, 0.6, 1) }));

    // Softboxes: area lights + restrained emissive panels for clean speculars without bloom flare
    const softbox = (w, h, pos, intensity, color, role) => {
      const ra = this.light(role, new THREE.RectAreaLight(color, intensity, w, h)); ra.position.copy(pos); ra.lookAt(0, 0.5, 0);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity * 0.36), side: THREE.DoubleSide }));
      panel.position.copy(pos); panel.lookAt(0, 0.5, 0); panel.layers.set(1); s.add(panel);
      return panel;
    };
    this.panels = [
      softbox(2.2, 1.3, V(-2.3, 2.5, 1.6), 6.5, 0xfff4e8, 'key'),
      softbox(1.4, 1.0, V(2.4, 1.4, 2.4), 1.6, 0xdde9ff, 'fill'),
      softbox(3.2, 0.35, V(0.2, 1.7, -2.6), 5.5, 0xffffff, 'rim'),
    ];
    const key = this.light('key', new THREE.DirectionalLight(0xfff4e8, 1.5)); key.position.set(-2.3, 2.5, 1.6);
    this.shadow(key, 12, 2048, 1.6);
    this.bakeEnv(V(0, 0.8, 0), 40, [(on) => this.panels.forEach((p) => p.layers.set(on ? 0 : 1))]);
    this.frame = 0;
  }
  update(t) {
    const ph = (t / this.duration) * TAU, a = 0.45 * Math.sin(ph) + 0.12;
    this.camera.position.set(Math.sin(a) * 3.85, 1.24 + 0.08 * Math.cos(ph), Math.cos(a) * 3.85);
    this.camera.lookAt(0.02, 0.38, 0);
    this.turn.rotation.y = ph * 0.25;
    if (this.frame++ % 4 === 0) { // real reflections of neighbouring objects in the chrome sphere
      const r = this.renderer;
      this.chrome.visible = false; this.chrome.getWorldPosition(this.cubeCam.position);
      r.shadowMap.autoUpdate = false; this.cubeCam.update(r, this.scene); r.shadowMap.autoUpdate = true;
      this.chrome.visible = true;
    }
  }
}

/* ───────────────────────── 4. OCEAN DUSK ───────────────────────── */
export class OceanDusk extends Reel {
  meta = {
    handle: 'saltair.films', hue: 18, title: 'Last light at the point',
    caption: 'The sun touches the horizon and the lighthouse wakes up. Sea haze, real sky scattering. #ocean #sunset #lighthouse',
    audio: 'Generated scene · Ocean Dusk · real-time Three.js', likes: '133K', comments: '2,870', shares: '11.2K',
  };
  constructor(r) {
    super(r, { ao: { radius: 1.5, intensity: 0.7 }, bloom: { strength: 0.18, threshold: 16, radius: 0.35 }, tone: { exposure: 0.18 } });
    this.duration = 18; this.aoFade = 300;
  }
  build() {
    const s = this.scene, cam = this.camera;
    cam.fov = 42; cam.near = 0.5; cam.far = 20000; cam.updateProjectionMatrix();
    const sun = sunDir(1.1, Math.PI + 0.18);
    this.sun = sun;

    const sky = new Sky(); sky.scale.setScalar(10000);
    const u = sky.material.uniforms;
    u.sunPosition.value.copy(sun); u.rayleigh.value = 3.2; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.86;
    u.cloudCoverage.value = 0.44; u.cloudDensity.value = 0.42; u.cloudElevation.value = 0.52;
    s.add(sky); this.prepassHide.push(sky); this.sky = sky;
    s.fog = new THREE.FogExp2(0x3a2526, 0.00065); this.fogBase = 0.00065;

    const wn = this.tex('water', { seed: 31, normal: 6, size: 256 }).normalMap;
    this.water = new Water(new THREE.PlaneGeometry(10000, 10000), {
      textureWidth: 512, textureHeight: 512, waterNormals: wn, sunDirection: sun.clone(), sunColor: 0xff9a52,
      waterColor: 0x05131d, distortionScale: 2.8, fog: true,
    });
    this.water.rotation.x = -Math.PI / 2; this.water.material.uniforms.size.value = 2.5;
    s.add(this.water); this.prepassNoHook.push(this.water);

    // Sea stack + rocks (displaced, procedural rock material)
    const rock = this.tex('rock', { seed: 14, normal: 3, repeat: [4, 4] });
    const rockMat = this.track(pbr(rock, { color: 0xb8a898 }));
    const stack = new THREE.IcosahedronGeometry(1, 6), sp = stack.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < sp.count; i++) {
      v.fromBufferAttribute(sp, i);
      const n = 1 + 0.18 * Math.sin(v.x * 5 + v.y * 3) * Math.cos(v.z * 4) + 0.08 * Math.sin(v.y * 17 + v.x * 9);
      v.multiplyScalar(n); if (v.y > 0.6) v.y = 0.6 + (v.y - 0.6) * 0.2; sp.setXYZ(i, v.x, v.y, v.z);
    }
    stack.computeVertexNormals();
    s.add(mesh(stack, rockMat, { pos: V(-70, 0, -260), scale: V(26, 34, 20) }));
    for (const [x, z, sc] of [[-38, -200, 6], [-20, -150, 3], [25, -120, 2.4]]) s.add(mesh(stack, rockMat, { pos: V(x, -sc * 0.3, z), scale: V(sc * 1.3, sc, sc) }));

    // Lighthouse (painted, weathered) with practical lamp and rotating beam in sea haze
    const paint = this.tex('paint', { seed: 15, normal: 1.5, repeat: [3, 2] });
    const lh = new THREE.Group(); lh.position.set(-70, 20, -260); s.add(lh);
    lh.add(mesh(new THREE.CylinderGeometry(2.0, 2.6, 14, 48), this.track(pbr(paint)), { pos: V(0, 7, 0) }));
    lh.add(mesh(new THREE.CylinderGeometry(2.05, 2.25, 3, 48), this.track(pbr(paint, { color: 0xb02a20 })), { pos: V(0, 7, 0) }));
    lh.add(mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.2, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(36, 22, 8) }), { pos: V(0, 15.1, 0), cast: false }));
    lh.add(mesh(new THREE.ConeGeometry(2.2, 1.8, 32), this.track(pbr(null, { color: 0x1a1a1a, roughness: 0.4, metalness: 0.7 })), { pos: V(0, 17.1, 0) }));
    const lamp = this.light('key', new THREE.PointLight(0xffb060, 800, 90, 2)); lamp.position.set(-70, 35, -256);

    const grad = document.createElement('canvas'); grad.width = 4; grad.height = 128;
    const g = grad.getContext('2d'), lg = g.createLinearGradient(0, 0, 0, 128);
    lg.addColorStop(0, '#000'); lg.addColorStop(0.75, '#555'); lg.addColorStop(1, '#fff'); g.fillStyle = lg; g.fillRect(0, 0, 4, 128);
    const beamGeo = new THREE.ConeGeometry(9, 160, 32, 1, true); beamGeo.translate(0, -80, 0); beamGeo.rotateZ(Math.PI / 2);
    this.beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(4.5, 2.8, 1.2), alphaMap: new THREE.CanvasTexture(grad), transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.beam.position.set(0, 15.1, 0); lh.add(this.beam); this.prepassHide.push(this.beam);

    const key = this.light('key', new THREE.DirectionalLight(0xff9b5e, 5.2)); key.position.copy(sun).multiplyScalar(400).add(V(-70, 0, -260));
    key.target.position.set(-70, 10, -260); s.add(key.target); this.shadow(key, 4, 2048, 60);
    key.shadow.camera.far = 900;
    this.light('fill', new THREE.HemisphereLight(0x7088b8, 0x261a18, 0.9));
    const rim = this.light('rim', new THREE.DirectionalLight(0xff8c5a, 1.4)); rim.position.set(60, 40, -400);

    this.bakeEnv(V(0, 5, 0), 20000, [(on) => {
      sky.material.uniforms.showSunDisc.value = on ? 0 : 1;
      [this.water, lh].forEach((o) => (o.visible = !on));
    }]);
    this.envBase = 0.65;
  }
  onControls(c) {
    if (this.beam) this.beam.material.opacity = Math.min(0.65, 0.24 * c.fog.density);
  }
  update(t, dt) {
    const ph = (t / this.duration) * TAU;
    this.camera.position.set(6 * Math.sin(ph), 4 + 0.35 * Math.sin(ph * 3), 30 - 4 * Math.sin(ph * 2));
    this.camera.lookAt(-35, 12, -250);
    this.camera.rotation.z += 0.012 * Math.sin(ph * 2);
    this.sky.material.uniforms.time.value = t;
    this.water.material.uniforms.time.value += dt * 0.6;
    this.beam.rotation.y = -t * 0.9;
  }
}

export const REELS = [Atelier, NeonAlley, ChromeStudio, OceanDusk];
