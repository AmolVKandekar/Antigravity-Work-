// Per-reel HDR pipeline:  prepass(normal+depth) → beauty(MSAA HDR) → 06 AO → 10 bloom → 11 motion blur
// Compositor:            3D swipe transition (+11 swipe motion blur) → 12 single tone-map/output transform
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const AO_FRAG = /* glsl */`
uniform sampler2D tDepth; uniform sampler2D tNormal;
uniform mat4 uProj; uniform mat4 uInvProj;
uniform float uRadius; uniform float uIntensity; uniform float uAspect; uniform float uFade;
varying vec2 vUv;
vec3 vpos(vec2 uv, float d){ vec4 v = uInvProj * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  float d = texture2D(tDepth, vUv).x;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0, 10000.0, 0.0, 1.0); return; }
  vec3 P = vpos(vUv, d);
  vec3 N = normalize(texture2D(tNormal, vUv).xyz * 2.0 - 1.0);
  float sr = min(uRadius * uProj[1][1] / (-P.z) * 0.5, 0.15);
  float nz = hash(gl_FragCoord.xy);
  float occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float r = sr * sqrt((fi + nz) / 12.0);
    float a = fi * 2.39996 + nz * 6.28318;
    vec2 suv = vUv + vec2(cos(a) / uAspect, sin(a)) * r;
    float sd = texture2D(tDepth, suv).x;
    if (sd >= 0.99999) continue;
    vec3 v = vpos(suv, sd) - P;
    float vv = dot(v, v);
    float f = max(0.0, 1.0 - vv / (uRadius * uRadius));
    occ += f * max(0.0, dot(v * inversesqrt(vv + 1e-6), N) - 0.12);
  }
  float ao = clamp(1.0 - uIntensity * occ / 12.0 * 1.6, 0.0, 1.0);
  ao = mix(1.0, ao, 1.0 - smoothstep(uFade * 0.6, uFade, -P.z));
  gl_FragColor = vec4(ao, min(-P.z, 9000.0), 0.0, 1.0);
}`;

const COMP_FRAG = /* glsl */`
uniform sampler2D tBeauty; uniform sampler2D tAO; uniform float uUseAO; uniform vec2 uAOTexel;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tBeauty, vUv).rgb;
  if (uUseAO > 0.5) {
    vec2 cz = texture2D(tAO, vUv).rg;
    if (cz.y < 9500.0) {
      float s = 0.0, w = 0.0;
      for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) {
        vec2 t = texture2D(tAO, vUv + (vec2(x, y) + 0.5) * uAOTexel).rg;
        if (t.y >= 9500.0) continue;
        float wt = 1.0 / (1.0 + abs(t.y - cz.y) * 10.0 / max(cz.y, 0.05));
        s += t.x * wt; w += wt;
      }
      float ao = w > 0.0 ? s / w : 1.0;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= mix(ao, 1.0, smoothstep(1.5, 6.0, l)); // never darken emissive/bright sources
    }
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const MB_FRAG = /* glsl */`
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform mat4 uInvVP; uniform mat4 uPrevVP; uniform float uShutter; uniform vec2 uRes;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tColor, vUv).rgb;
  float d = texture2D(tDepth, vUv).x;
  vec4 w = uInvVP * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); w /= w.w;
  vec4 p = uPrevVP * w;
  vec2 v = (vUv - (p.xy / p.w * 0.5 + 0.5)) * uShutter;
  float px = length(v * uRes);
  if (p.w <= 0.0 || px < 0.75) { gl_FragColor = vec4(c, 1.0); return; }
  if (px > 40.0) v *= 40.0 / px;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 10; i++) acc += texture2D(tColor, vUv + v * (float(i) / 9.0 - 0.5)).rgb;
  gl_FragColor = vec4(acc / 10.0, 1.0);
}`;

const TRANSITION_FRAG = /* glsl */`
uniform sampler2D tA; uniform sampler2D tB;
uniform float uHasA; uniform float uHasB; uniform float uP; uniform float uVel; uniform float uShutter;
uniform float uExpA; uniform float uExpB; uniform vec2 uRes;
varying vec2 vUv;
float sdRB(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec3 frame(vec2 uv){
  float k = sin(3.14159265 * clamp(uP, 0.0, 1.0));
  float s = 1.0 - 0.1 * k;                       // pull back in depth mid-swipe
  vec2 p = (uv - 0.5) / s; float gap = 0.04;
  vec2 asp = vec2(uRes.x / uRes.y, 1.0);
  float rad = 0.05 * k, aa = 1.5 / uRes.y / s;
  vec3 col = vec3(0.004, 0.004, 0.006) * (1.3 - length(uv - 0.5));
  if (uHasA > 0.5) {
    vec2 pa = p - vec2(0.0, uP * (1.0 + gap));
    float m = 1.0 - smoothstep(-aa, 0.0, sdRB(pa * asp, 0.5 * asp, rad));
    if (m > 0.0) col = mix(col, texture2D(tA, clamp(pa + 0.5, 0.0, 1.0)).rgb * uExpA * (1.0 - 0.55 * uP), m);
  }
  if (uHasB > 0.5) {
    vec2 pb = p - vec2(0.0, (uP - 1.0) * (1.0 + gap));
    float m = 1.0 - smoothstep(-aa, 0.0, sdRB(pb * asp, 0.5 * asp, rad));
    if (m > 0.0) col = mix(col, texture2D(tB, clamp(pb + 0.5, 0.0, 1.0)).rgb * uExpB * (0.45 + 0.55 * uP), m);
  }
  return col;
}
void main(){
  float v = uVel * uShutter;
  if (abs(v * uRes.y) < 0.75) { gl_FragColor = vec4(frame(vUv), 1.0); return; }
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) acc += frame(vUv + vec2(0.0, v * (float(i) / 11.0 - 0.5)));
  gl_FragColor = vec4(acc / 12.0, 1.0);
}`;

const quad = (frag, uniforms) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false }));
const HF = { type: THREE.HalfFloatType };

export class ReelPipeline {
  constructor(renderer) {
    this.r = renderer; this.w = 0; this.h = 0;
    this.beauty = new THREE.WebGLRenderTarget(1, 1, { ...HF, samples: 4 });
    this.rtA = new THREE.WebGLRenderTarget(1, 1, HF);
    this.rtB = new THREE.WebGLRenderTarget(1, 1, HF);
    this.pre = new THREE.WebGLRenderTarget(1, 1, HF);
    this.pre.depthTexture = new THREE.DepthTexture(1, 1);
    this.aoRT = new THREE.WebGLRenderTarget(1, 1, HF);
    this.normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this.ao = quad(AO_FRAG, { tDepth: { value: this.pre.depthTexture }, tNormal: { value: this.pre.texture }, uProj: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uRadius: { value: 0.3 }, uIntensity: { value: 1 }, uAspect: { value: 1 }, uFade: { value: 30 } });
    this.comp = quad(COMP_FRAG, { tBeauty: { value: this.beauty.texture }, tAO: { value: this.aoRT.texture }, uUseAO: { value: 1 }, uAOTexel: { value: new THREE.Vector2() } });
    this.mb = quad(MB_FRAG, { tColor: { value: this.rtA.texture }, tDepth: { value: this.pre.depthTexture }, uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() }, uShutter: { value: 0.45 }, uRes: { value: new THREE.Vector2() } });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.4, 3);
    this.vp = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.lastFrame = -10;
  }
  setSize(w, h) {
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.beauty.setSize(w, h); this.rtA.setSize(w, h); this.rtB.setSize(w, h);
    this.pre.setSize(hw, hh); this.aoRT.setSize(hw, hh);
    this.bloom.setSize(w, h);
    this.comp.material.uniforms.uAOTexel.value.set(1 / hw, 1 / hh);
    this.mb.material.uniforms.uRes.value.set(w, h);
    this.ao.material.uniforms.uAspect.value = w / h;
  }
  render(reel, frame) {
    const { scene, camera, controls: c } = reel, r = this.r;
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (frame !== this.lastFrame + 1) this.prevVP.copy(this.vp); // reel just became visible: no stale velocity
    this.lastFrame = frame;
    const shutter = c.motionBlur.shutterAngle / 360;

    // Prepass: view normals + depth (shadows not re-rendered)
    if (c.ao.enabled || shutter > 0) {
      const bg = scene.background, hidden = reel.prepassHide.filter((o) => o.visible);
      const hooks = reel.prepassNoHook.map((o) => [o, o.onBeforeRender]);
      hidden.forEach((o) => (o.visible = false));
      hooks.forEach(([o]) => (o.onBeforeRender = () => {}));
      scene.background = null; scene.overrideMaterial = this.normalMat;
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.pre); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, camera);
      r.shadowMap.autoUpdate = true;
      scene.overrideMaterial = null; scene.background = bg;
      hidden.forEach((o) => (o.visible = true));
      hooks.forEach(([o, f]) => (o.onBeforeRender = f));
    }

    // Beauty (scene-linear HDR, no tone mapping on render targets)
    r.setRenderTarget(this.beauty); r.setClearColor(0x000000, 1); r.clear(); r.render(scene, camera);

    // 06 Ambient occlusion
    if (c.ao.enabled) {
      const u = this.ao.material.uniforms;
      u.uProj.value.copy(camera.projectionMatrix); u.uInvProj.value.copy(camera.projectionMatrixInverse);
      u.uRadius.value = c.ao.radius; u.uIntensity.value = c.ao.intensity; u.uFade.value = reel.aoFade;
      r.setRenderTarget(this.aoRT); this.ao.render(r);
    }
    this.comp.material.uniforms.uUseAO.value = c.ao.enabled ? 1 : 0;
    r.setRenderTarget(this.rtA); this.comp.render(r);

    // 10 Thresholded bloom (in place on rtA)
    if (c.bloom.strength > 0) {
      Object.assign(this.bloom, { strength: c.bloom.strength, radius: c.bloom.radius, threshold: c.bloom.threshold });
      this.bloom.render(r, null, this.rtA, 0.016, false);
    }

    // 11 Motion blur from real camera motion (depth reprojection)
    let out = this.rtA;
    if (shutter > 0) {
      const u = this.mb.material.uniforms;
      u.uInvVP.value.copy(this.vp).invert(); u.uPrevVP.value.copy(this.prevVP); u.uShutter.value = shutter;
      r.setRenderTarget(this.rtB); this.mb.render(r); out = this.rtB;
    }
    this.prevVP.copy(this.vp);
    return out.texture;
  }
}

export class Compositor {
  constructor(renderer) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(1, 1, HF);
    const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
    this.black = black;
    this.q = quad(TRANSITION_FRAG, {
      tA: { value: black }, tB: { value: black }, uHasA: { value: 0 }, uHasB: { value: 0 }, uP: { value: 0 },
      uVel: { value: 0 }, uShutter: { value: 0.45 }, uExpA: { value: 1 }, uExpB: { value: 1 }, uRes: { value: new THREE.Vector2() },
    });
    this.output = new OutputPass();
    this.output.renderToScreen = true;
  }
  setSize(w, h) { this.rt.setSize(w, h); this.q.material.uniforms.uRes.value.set(w, h); }
  render(o) {
    const u = this.q.material.uniforms;
    u.tA.value = o.texA || this.black; u.tB.value = o.texB || this.black;
    u.uHasA.value = o.texA ? 1 : 0; u.uHasB.value = o.texB ? 1 : 0;
    u.uP.value = o.progress; u.uVel.value = o.vel; u.uShutter.value = o.shutter;
    u.uExpA.value = o.expA; u.uExpB.value = o.expB;
    this.r.setRenderTarget(this.rt); this.q.render(this.r);
    this.output.render(this.r, null, this.rt); // 12: one view transform for the whole film
  }
}
