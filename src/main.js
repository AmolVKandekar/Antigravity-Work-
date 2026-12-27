import './style.css';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import GUI from 'lil-gui';
import { CONTROL_DEFS } from './core/reel.js';
import { ReelPipeline, Compositor } from './core/pipeline.js';
import { ReelRecorder } from './core/exporter.js';
import { REELS } from './reels/index.js';
import { CadStudio } from './studio/cadStudio.js';
import { bindStudioUI } from './studio/studioUI.js';

RectAreaLightUniformsLib.init();

const stage = document.getElementById('stage');
const viewport = document.getElementById('viewport');
const canvas = document.getElementById('canvas');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // Control 05: Vogel-disk soft PCF shadows
renderer.toneMapping = THREE.ACESFilmicToneMapping; // Control 12: single ACES view transform
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Build all 5 generated reels
const reels = REELS.map((Cls) => {
  const reel = new Cls(renderer);
  reel.build();
  reel.applyControls();
  return reel;
});

const pipeA = new ReelPipeline(renderer);
const pipeB = new ReelPipeline(renderer);
const compositor = new Compositor(renderer);
const recorder = new ReelRecorder(canvas);

// Toast helper
const toastEl = document.getElementById('toast');
let toastTimer = 0;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// Build interactive 3D / 4D Studio
let updateStudioStatus = () => {};
const studio = new CadStudio(renderer, canvas, (st) => updateStudioStatus(st));
updateStudioStatus = bindStudioUI(studio, showToast);

// App & Feed state
let appMode = 'reels'; // 'reels' | 'studio'
const feed = {
  pos: 0,
  target: 0,
  vel: 0,
  dragging: false,
  dragStartY: 0,
  dragStartPos: 0,
  lastY: 0,
  lastT: 0,
  dragVel: 0,
  activeIndex: 0,
  paused: false,
  time: 0,
  frame: 0,
  liked: new Set(),
};

// Responsive sizing across both 9:16 Reels mode and full-bleed Studio mode
function resize() {
  const rect = viewport.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  const dpr = renderer.getPixelRatio();
  renderer.setSize(w, h, false);
  const rw = Math.max(1, Math.round(w * dpr));
  const rh = Math.max(1, Math.round(h * dpr));
  pipeA.setSize(rw, rh);
  pipeB.setSize(rw, rh);
  compositor.setSize(rw, rh);
  const aspect = w / h;
  for (const r of reels) r.setAspect(aspect);
  studio.setAspect(aspect);
}
new ResizeObserver(resize).observe(viewport);
resize();

// UI references
const els = {
  handle: document.getElementById('handle'),
  avatar: document.getElementById('avatar'),
  index: document.getElementById('reel-index'),
  title: document.getElementById('title'),
  caption: document.getElementById('caption'),
  audio: document.getElementById('audio'),
  likes: document.getElementById('like-count'),
  comments: document.getElementById('comment-count'),
  shares: document.getElementById('share-count'),
  likeBtn: document.getElementById('btn-like'),
  commentBtn: document.getElementById('btn-comment'),
  shareBtn: document.getElementById('btn-share'),
  prevBtn: document.getElementById('btn-prev'),
  nextBtn: document.getElementById('btn-next'),
  playBtn: document.getElementById('btn-play'),
  controlsBtn: document.getElementById('btn-controls'),
  recordBtn: document.getElementById('btn-record'),
  modeReelsBtn: document.getElementById('mode-reels'),
  modeStudioBtn: document.getElementById('mode-studio'),
  dots: document.getElementById('dots'),
  heart: document.getElementById('heart-burst'),
  sheet: document.getElementById('comments-sheet'),
  sheetBody: document.getElementById('sheet-body'),
  closeSheet: document.getElementById('btn-close-sheet'),
  guiDock: document.getElementById('gui-dock'),
};

function setMode(mode) {
  appMode = mode;
  const isStudio = mode === 'studio';
  stage.classList.toggle('studio-active', isStudio);
  els.modeReelsBtn.classList.toggle('active', !isStudio);
  els.modeStudioBtn.classList.toggle('active', isStudio);
  els.modeReelsBtn.setAttribute('aria-selected', String(!isStudio));
  els.modeStudioBtn.setAttribute('aria-selected', String(isStudio));

  document.querySelectorAll('.reel-only').forEach((el) => { el.hidden = isStudio; });
  document.querySelectorAll('.studio-only').forEach((el) => { el.hidden = !isStudio; });

  if (isStudio) {
    els.guiDock.hidden = true;
    els.sheet.hidden = true;
    els.controlsBtn.classList.remove('active');
  } else {
    renderer.toneMappingExposure = 1.0;
  }
  studio.setActive(isStudio);
  requestAnimationFrame(resize);
}

els.modeReelsBtn.addEventListener('click', () => setMode('reels'));
els.modeStudioBtn.addEventListener('click', () => setMode('studio'));

// WebM Reel / Studio Video Recorder
els.recordBtn.addEventListener('click', async () => {
  if (!recorder.recording) {
    try {
      recorder.start(60);
      els.recordBtn.classList.add('recording');
      els.recordBtn.textContent = '■ Stop';
      showToast('Recording live WebGL canvas (60 fps WebM)…');
    } catch (err) {
      showToast(err.message);
    }
  } else {
    const slug = appMode === 'studio' ? 'studio-3d-4d' : reels[feed.activeIndex].meta.handle.replace(/\./g, '-');
    const bytes = await recorder.stop(`${slug}-reel.webm`);
    els.recordBtn.classList.remove('recording');
    els.recordBtn.textContent = '● Rec';
    showToast(`Saved video (${(bytes / 1024).toFixed(0)} KB .webm)`);
  }
});

// Indicator dots
const dotButtons = reels.map((_, idx) => {
  const b = document.createElement('button');
  b.className = 'dot';
  b.title = `Reel ${idx + 1}`;
  b.addEventListener('click', (e) => { e.stopPropagation(); snapTo(idx); });
  els.dots.appendChild(b);
  return b;
});

// 12-controls lil-gui inspector synced to the active reel
let gui = null;
function rebuildGui(idx) {
  if (gui) gui.destroy();
  const reel = reels[idx];
  gui = new GUI({ container: els.guiDock, title: `12 Controls · ${reel.meta.title}` });
  for (const def of CONTROL_DEFS) {
    const folder = gui.addFolder(def.label);
    const bag = reel.controls[def.key];
    for (const [param, range] of Object.entries(def.params)) {
      const ctrl = range ? folder.add(bag, param, range[0], range[1], range[2]) : folder.add(bag, param);
      ctrl.onChange(() => reel.applyControls());
    }
    folder.close();
  }
  gui.add({ reset: () => {
    const fresh = new REELS[idx](renderer);
    reel.controls = structuredClone(fresh.controls);
    reel.applyControls();
    rebuildGui(idx);
    showToast('Reset reel controls to master look');
  } }, 'reset').name('Reset to master look');
}

function renderSheet(idx) {
  const r = reels[idx];
  const c = r.controls;
  const rows = [
    ['01 Textures', `detail ×${c.texture.detailScale.toFixed(2)} (UV-anchored procedural)`],
    ['02 Normal / relief', `strength ${c.normal.strength.toFixed(2)} (non-colour tangent maps)`],
    ['03 Roughness', `scale ${c.roughness.scale.toFixed(2)} (per-material specular width)`],
    ['04 Lighting', `key ${c.lighting.key.toFixed(2)} · fill ${c.lighting.fill.toFixed(2)} · rim ${c.lighting.rim.toFixed(2)}`],
    ['05 Soft shadows', `softness ${c.shadows.softness.toFixed(2)} (PCF Vogel disk)`],
    ['06 Ambient occlusion', c.ao.enabled ? `radius ${c.ao.radius.toFixed(2)} · intensity ${c.ao.intensity.toFixed(2)}` : 'neutral'],
    ['07 Subsurface / trans.', `amount ${c.sss.amount.toFixed(2)}`],
    ['08 Reflections', `IBL ×${c.reflections.intensity.toFixed(2)} (scene-baked PMREM / planar / cube)`],
    ['09 Volumetric / depth', r.fogBase > 0 && c.fog.density > 0 ? `density ×${c.fog.density.toFixed(2)}` : 'neutral (clear air)'],
    ['10 Bloom', `strength ${c.bloom.strength.toFixed(2)} · threshold ${c.bloom.threshold.toFixed(1)}`],
    ['11 Motion blur', `${c.motionBlur.shutterAngle}° shutter (${(c.motionBlur.shutterAngle / 360).toFixed(2)} frame)`],
    ['12 Tone mapping', `ACES Filmic · exposure ${c.tone.exposure.toFixed(2)}`],
  ];
  els.sheetBody.innerHTML = rows.map(([k, v]) => `<div class="note-row"><strong>${k}</strong><span>${v}</span></div>`).join('');
}

function updateUI(idx) {
  const m = reels[idx].meta;
  els.handle.textContent = `@${m.handle}`;
  els.avatar.style.background = `linear-gradient(135deg, hsl(${m.hue} 80% 58%), hsl(${(m.hue + 48) % 360} 75% 42%))`;
  els.index.textContent = `${idx + 1} / ${reels.length}`;
  els.title.textContent = m.title;
  els.caption.textContent = m.caption;
  els.audio.textContent = m.audio;
  els.likes.textContent = m.likes;
  els.comments.textContent = m.comments;
  els.shares.textContent = m.shares;
  els.likeBtn.classList.toggle('liked', feed.liked.has(idx));
  dotButtons.forEach((b, i) => b.classList.toggle('active', i === idx));
  rebuildGui(idx);
  if (!els.sheet.hidden) renderSheet(idx);
}

function snapTo(idx) {
  feed.target = Math.max(0, Math.min(reels.length - 1, idx));
}

function toggleLike(idx = feed.activeIndex, burst = false) {
  if (feed.liked.has(idx)) feed.liked.delete(idx);
  else feed.liked.add(idx);
  els.likeBtn.classList.toggle('liked', feed.liked.has(idx));
  if (burst && feed.liked.has(idx)) {
    els.heart.classList.remove('pop');
    void els.heart.offsetWidth;
    els.heart.classList.add('pop');
  }
}

// Reels pointer drag / swipe + double-tap to like
let lastTap = 0;
function isInteractive(target) {
  return Boolean(target.closest('button, input, label, .gui-dock, .sheet, .dots, .rail, .top-bar, .studio-panel'));
}

viewport.addEventListener('pointerdown', (e) => {
  if (appMode !== 'reels' || isInteractive(e.target)) return;
  feed.dragging = true;
  feed.dragStartY = e.clientY;
  feed.dragStartPos = feed.pos;
  feed.lastY = e.clientY;
  feed.lastT = performance.now();
  feed.dragVel = 0;
  viewport.classList.add('dragging');
  viewport.setPointerCapture(e.pointerId);
});

viewport.addEventListener('pointermove', (e) => {
  if (appMode !== 'reels' || !feed.dragging) return;
  const h = Math.max(1, viewport.clientHeight);
  const dy = feed.dragStartY - e.clientY;
  let next = feed.dragStartPos + dy / h;
  const max = reels.length - 1;
  if (next < 0) next *= 0.28;
  else if (next > max) next = max + (next - max) * 0.28;
  const now = performance.now();
  const dt = Math.max(0.004, (now - feed.lastT) / 1000);
  feed.dragVel = ((feed.lastY - e.clientY) / h) / dt;
  feed.lastY = e.clientY;
  feed.lastT = now;
  feed.pos = next;
  feed.target = next;
});

function endDrag(e) {
  if (!feed.dragging) return;
  feed.dragging = false;
  viewport.classList.remove('dragging');
  const moved = Math.abs(e.clientY - feed.dragStartY);
  if (moved < 8) {
    const now = performance.now();
    if (now - lastTap < 300) { toggleLike(feed.activeIndex, true); lastTap = 0; }
    else lastTap = now;
  }
  const projected = feed.pos + feed.dragVel * 0.16;
  snapTo(Math.round(projected));
  feed.vel = feed.dragVel * 0.35;
}
viewport.addEventListener('pointerup', endDrag);
viewport.addEventListener('pointercancel', endDrag);

// Wheel navigation in Reels mode
let wheelAccum = 0;
let wheelLock = 0;
viewport.addEventListener('wheel', (e) => {
  if (appMode !== 'reels' || e.target.closest('.gui-dock, .sheet')) return;
  e.preventDefault();
  const now = performance.now();
  if (now < wheelLock) return;
  wheelAccum += e.deltaY;
  if (Math.abs(wheelAccum) > 36) {
    snapTo(Math.round(feed.target) + (wheelAccum > 0 ? 1 : -1));
    wheelAccum = 0;
    wheelLock = now + 380;
  }
}, { passive: false });

// Keyboard controls
let lastKeyNav = 0;
window.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea') || e.repeat) return;
  if (appMode === 'studio') {
    if (e.key === 'g' || e.key === 'w') studio.setTransformMode('translate');
    else if (e.key === 'r' || e.key === 'e') studio.setTransformMode('rotate');
    else if (e.key === 's') studio.setTransformMode('scale');
    else if (e.key === 'Delete' || e.key === 'Backspace') studio.removeObject();
    return;
  }
  if (e.key === 'ArrowDown' || e.key === 'j') {
    e.preventDefault();
    const now = performance.now();
    if (now - lastKeyNav < 180) return;
    lastKeyNav = now;
    snapTo(Math.round(feed.target) + 1);
  } else if (e.key === 'ArrowUp' || e.key === 'k') {
    e.preventDefault();
    const now = performance.now();
    if (now - lastKeyNav < 180) return;
    lastKeyNav = now;
    snapTo(Math.round(feed.target) - 1);
  }
  else if (e.key === ' ') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'l' || e.key === 'L') toggleLike(feed.activeIndex, true);
  else if (e.key === 'c' || e.key === 'C') toggleControls();
});

function togglePlay() {
  feed.paused = !feed.paused;
  els.playBtn.textContent = feed.paused ? '▶' : '❚❚';
  viewport.classList.toggle('paused', feed.paused);
}
function toggleControls() {
  const open = els.guiDock.hidden;
  els.guiDock.hidden = !open;
  els.controlsBtn.classList.toggle('active', open);
  if (open) els.sheet.hidden = true;
}

els.playBtn.addEventListener('click', togglePlay);
els.controlsBtn.addEventListener('click', toggleControls);
els.likeBtn.addEventListener('click', () => toggleLike(feed.activeIndex, true));
els.commentBtn.addEventListener('click', () => {
  const open = els.sheet.hidden;
  els.sheet.hidden = !open;
  if (open) {
    els.guiDock.hidden = true;
    els.controlsBtn.classList.remove('active');
    renderSheet(feed.activeIndex);
  }
});
els.closeSheet.addEventListener('click', () => { els.sheet.hidden = true; });
els.shareBtn.addEventListener('click', () => {
  const m = reels[feed.activeIndex].meta;
  navigator.clipboard?.writeText(location.href).catch(() => {});
  showToast(`Shared "${m.title}" — @${m.handle}`);
});
els.prevBtn.addEventListener('click', () => snapTo(Math.round(feed.target) - 1));
els.nextBtn.addEventListener('click', () => snapTo(Math.round(feed.target) + 1));

updateUI(0);

// Render loop
let prevNow = performance.now();
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
  prevNow = now;
  feed.frame++;

  if (appMode === 'studio') {
    feed.time += dt;
    studio.update(feed.time, dt);
    studio.render();
    return;
  }

  const prevPos = feed.pos;
  if (!feed.dragging) {
    const force = (feed.target - feed.pos) * 140;
    const damp = -feed.vel * 19;
    feed.vel += (force + damp) * dt;
    feed.pos += feed.vel * dt;
    if (Math.abs(feed.target - feed.pos) < 0.0005 && Math.abs(feed.vel) < 0.002) {
      feed.pos = feed.target;
      feed.vel = 0;
    }
  }
  const swipeVel = (feed.pos - prevPos);

  const nearest = Math.max(0, Math.min(reels.length - 1, Math.round(feed.pos)));
  if (nearest !== feed.activeIndex) {
    feed.activeIndex = nearest;
    updateUI(nearest);
  }

  if (!feed.paused) feed.time += dt;

  const idxA = Math.max(0, Math.min(reels.length - 1, Math.floor(feed.pos)));
  const frac = feed.pos - idxA;
  const showB = frac > 0.001 && idxA + 1 < reels.length;
  const showA = frac < 0.999;

  const reelA = reels[idxA];
  const reelB = showB ? reels[idxA + 1] : null;

  let texA = null;
  let texB = null;
  if (showA) {
    reelA.update(feed.time, feed.paused ? 0 : dt);
    texA = pipeA.render(reelA, feed.frame);
  }
  if (reelB) {
    reelB.update(feed.time, feed.paused ? 0 : dt);
    texB = pipeB.render(reelB, feed.frame);
  }

  const activeShutter = reels[feed.activeIndex].controls.motionBlur.shutterAngle / 360;
  compositor.render({
    texA,
    texB,
    progress: Math.max(0, Math.min(1, frac)),
    vel: swipeVel,
    shutter: activeShutter,
    expA: reelA.controls.tone.exposure,
    expB: reelB ? reelB.controls.tone.exposure : 1,
  });
}

window.__APP__ = { reels, feed, studio, setMode, snapTo };
requestAnimationFrame(tick);
