// 5. HYPER-SPACE 4D — Real-time 4D spatial geometry (Tesseract + nested 24-cell + refractive 4D-sliced core)
import * as THREE from 'three';
import { Reel } from '../core/reel.js';
import { Polytope4DObject } from '../core/hyper4d.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class HyperSpace4D extends Reel {
  meta = {
    handle: 'hyper.math',
    hue: 265,
    title: '4D Slice · Tesseract & 24-Cell',
    caption: 'Live 4-dimensional XW/YW/ZW rotations projected from R⁴ into R³ around a refractive crystal core. #4d #tesseract #threejs',
    audio: 'Generated scene · 4D Hyper-Space · real-time Three.js',
    likes: '74.5K',
    comments: '942',
    shares: '4.8K',
  };

  constructor(r) {
    super(r, {
      ao: { radius: 0.25, intensity: 1.0 },
      bloom: { strength: 0.42, threshold: 2.2, radius: 0.45 },
      tone: { exposure: 1.05 },
    });
    this.duration = 16;
    this.aoFade = 18;
  }

  build() {
    const s = this.scene;
    const cam = this.camera;
    cam.fov = 34;
    cam.near = 0.05;
    cam.far = 80;
    cam.updateProjectionMatrix();

    const bg = new THREE.Color(0x060814);
    s.background = bg;
    s.fog = new THREE.FogExp2(bg, 0.042);
    this.fogBase = 0.042;

    // Dark obsidian architectural floor with subtle brushed sheen
    const floorTex = this.tex('plaster', { seed: 42, normal: 1.4, repeat: [6, 6] });
    const floorMat = this.track(new THREE.MeshPhysicalMaterial({
      color: 0x161b2e,
      map: floorTex.map,
      normalMap: floorTex.normalMap,
      roughnessMap: floorTex.roughnessMap,
      roughness: 0.55,
      metalness: 0.3,
      clearcoat: 0.55,
      clearcoatRoughness: 0.22,
    }));
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 96), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);

    // Subtle glowing spatial rings on the observatory floor
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.6, 1.8, 3.2) });
    for (const r of [0.95, 1.55, 2.35]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0045, 10, 128), ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.004;
      s.add(ring);
    }

    // Centerpiece 4D sculpture assembly
    this.rig = new THREE.Group();
    this.rig.position.set(0, 1.35, 0);
    s.add(this.rig);

    // Outer 4D Tesseract (8-cell)
    this.outer4D = new Polytope4DObject('tesseract', {
      scale: 1.05,
      colorA: 0x38bdf8,
      colorB: 0xe879f9,
      strutRadius: 0.015,
    });
    this.rig.add(this.outer4D);

    // Inner nested 4D 16-cell (orthoplex) counter-rotating through W
    this.inner4D = new Polytope4DObject('16cell', {
      scale: 0.62,
      colorA: 0xfbbf24,
      colorB: 0x22d3ee,
      strutRadius: 0.011,
    });
    this.rig.add(this.inner4D);

    // Refractive crystal core whose vertices breathe with the W-slice phase
    const coreGeo = new THREE.IcosahedronGeometry(0.24, 5);
    this.coreBasePos = coreGeo.attributes.position.array.slice();
    const coreMat = this.track(new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: 0.92,
      roughness: 0.08,
      metalness: 0.0,
      ior: 1.55,
      thickness: 0.45,
      dispersion: 0.55,
      attenuationColor: new THREE.Color(0x6366f1),
      attenuationDistance: 0.55,
      iridescence: 0.85,
      iridescenceIOR: 1.35,
    }));
    this.core = new THREE.Mesh(coreGeo, coreMat);
    this.core.castShadow = true;
    this.rig.add(this.core);

    // 4D-motivated studio lighting (warm-gold key + cyan fill + magenta rim)
    const key = this.light('key', new THREE.DirectionalLight(0xfff1dc, 3.6));
    key.position.set(3.2, 5.2, 2.8);
    key.target.position.set(0, 1.1, 0);
    s.add(key.target);
    this.shadow(key, 6, 2048, 2.6);
    key.shadow.normalBias = 0.008;

    this.light('fill', new THREE.HemisphereLight(0x38bdf8, 0x1e1b4b, 0.85));
    const rim = this.light('rim', new THREE.DirectionalLight(0xe879f9, 2.2));
    rim.position.set(-3.4, 2.8, -3.0);

    // Subtle softbox reflection cards on layer 1 for crisp speculars on metallic 4D struts
    const card = (w, h, pos, rgb) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...rgb), side: THREE.DoubleSide }),
      );
      m.position.copy(pos);
      m.lookAt(0, 1.35, 0);
      m.layers.set(1);
      s.add(m);
      return m;
    };
    this.cards = [
      card(2.6, 1.2, V(3.2, 3.4, 2.4), [2.4, 2.1, 1.8]),
      card(2.2, 1.6, V(-3.0, 2.2, -2.5), [1.8, 0.7, 2.2]),
      card(3.0, 0.5, V(0, 4.4, -0.8), [0.6, 1.9, 2.6]),
    ];

    this.bakeEnv(V(0, 1.35, 0), 40, [(on) => this.cards.forEach((p) => p.layers.set(on ? 0 : 1))]);
    this.envBase = 1.15;
  }

  update(t) {
    const ph = (t / this.duration) * TAU;
    this.camera.position.set(Math.sin(ph) * 4.95, 1.76 + 0.24 * Math.sin(ph * 2), Math.cos(ph) * 4.95);
    this.camera.lookAt(0, 1.28, 0);

    // True 4D rotation across XW, YW, ZW planes
    this.outer4D.angles.xw = t * 0.55;
    this.outer4D.angles.yw = t * 0.34;
    this.outer4D.angles.zw = t * 0.22;
    this.outer4D.wSlice = 0.22 * Math.sin(t * 0.7);
    this.outer4D.update4D();

    this.inner4D.angles.xw = -t * 0.72;
    this.inner4D.angles.zw = t * 0.48;
    this.inner4D.angles.xy = t * 0.3;
    this.inner4D.update4D();

    // Gentle 4D hyper-ripple on the refractive core
    const pos = this.core.geometry.attributes.position;
    const base = this.coreBasePos;
    for (let i = 0; i < pos.count; i++) {
      const ix = i * 3;
      const x = base[ix], y = base[ix + 1], z = base[ix + 2];
      const ripple = 1 + 0.08 * Math.sin(x * 16 + t * 2.4) * Math.cos(y * 16 - t * 1.9) * Math.sin(z * 16 + t * 1.4);
      pos.setXYZ(i, x * ripple, y * ripple, z * ripple);
    }
    pos.needsUpdate = true;
    this.core.geometry.computeVertexNormals();
    this.core.rotation.y = t * 0.45;
  }
}
