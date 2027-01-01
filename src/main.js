// THE MUSEUM OF ALMOST — entry point.
// Boots the Three.js rotunda, the seven plinths, the exhibit state machine,
// first-person walking, guided exhibit orbit, the 48-second auto-tour and the two endings.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { buildHall } from './hall.js';
import { createExhibits } from './exhibitLoader.js';
import { Rig, EYE } from './controls.js';
import { MuseumAudio } from './audio.js';
import { MuseumState } from './state.js';
import { MuseumUI } from './ui.js';
import { Tweens, clamp, clamp01, easeInOutCubic, easeInOutSine, lerp } from './utils.js';

const params = new URLSearchParams(window.location.search);
const LOW_FX = params.get('fx') === 'low';

function showFatal(msg, detail) {
  if (window.__museumFatal) window.__museumFatal(msg, detail);
  const f = document.getElementById('fatal');
  if (f) { f.classList.remove('hidden'); if (detail) document.getElementById('fatal-detail').textContent = detail; if (msg) document.getElementById('fatal-msg').textContent = msg; }
}

async function boot() {
  const canvas = document.getElementById('stage');

  /* ---------------- data ---------------- */
  let data;
  try {
    const res = await fetch('./data/exhibits.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    data = await res.json();
  } catch (e) {
    showFatal('The gallery catalogue (data/exhibits.json) could not be loaded. Serve this folder over HTTP: python3 -m http.server', String(e && e.message || e));
    return;
  }

  /* ---------------- WebGL renderer ---------------- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false });
  } catch (e) {
    showFatal('This experience needs WebGL 2. Please open it in a recent desktop Chrome, Edge or Firefox with hardware acceleration enabled.', String(e && e.message || e));
    return;
  }
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const glInfo = {
    version: gl.getParameter(gl.VERSION),
    renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
  };

  let W = window.innerWidth, H = window.innerHeight;
  const PR = LOW_FX ? 1 : Math.min(window.devicePixelRatio || 1, 1.6);
  renderer.setPixelRatio(PR);
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  /* ---------------- scene & camera ---------------- */
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060508);
  const camera = new THREE.PerspectiveCamera(42, W / H, 0.05, 140);
  camera.position.set(0, EYE, 11.3);
  camera.lookAt(0, 2.05, 0);

  // neutral studio reflections for porcelain / brass / glass
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.22;
  pmrem.dispose();

  /* ---------------- post-processing ---------------- */
  let composer = null, bloom = null;
  if (!LOW_FX) {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(PR);
    composer.setSize(W, H);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.42, 0.62, 1.18);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  /* ---------------- systems ---------------- */
  const state = new MuseumState();
  const audio = new MuseumAudio();
  audio.muted = state.muted;
  const tweens = new Tweens();
  const rig = new Rig(camera);
  const hall = buildHall({ scene, data, state, audio });

  let ui = null;
  const exhibits = createExhibits({
    scene, data, hall, state, audio, tweens,
    onChange: (ex, why) => {
      if (!ui) return;
      ui.refreshChips(exhibits.list);
      if (focused && focused.id === ex.id && (mode === 'focus')) ui.refreshPlaque(ex);
      updateWarmth();
    },
  });
  ui = new MuseumUI({ state, data });
  ui.setSoundState(state.muted);

  // collision + picking anchors
  rig.setObstacles(exhibits.list.map((ex) => ({ x: ex.target.x, z: ex.target.z, r: ex.kind === 'yours' ? 1.15 : 1.02 })));
  rig.boundsRadius = 11.3;

  /* ---------------- app state ---------------- */
  let mode = 'intro';       // 'intro' | 'entering' | 'walk' | 'walk-transition' | 'focus-transition' | 'focus' | 'tour' | 'ending'
  let focused = null;
  let nearEx = null;
  let elapsed = 0;
  let camToken = 0;
  let tourState = null;

  /* ---------------- camera helpers ---------------- */
  function setBodyMode() {
    const b = document.body.classList;
    b.remove('mode-walk', 'mode-focus', 'mode-tour');
    if (mode === 'walk' || mode === 'walk-transition' || mode === 'entering') b.add('mode-walk');
    else if (mode === 'focus' || mode === 'focus-transition') b.add('mode-focus');
    else if (mode === 'tour') b.add('mode-tour');
  }

  function flyCamera(toPos, toQuat, dur, ease, onDone) {
    camToken++;
    const token = camToken;
    const fromPos = camera.position.clone();
    const fromQuat = camera.quaternion.clone();
    tweens.add({
      from: 0, to: 1, dur, ease,
      onUpdate: (k) => { if (token !== camToken) return; camera.position.lerpVectors(fromPos, toPos, k); camera.quaternion.slerpQuaternions(fromQuat, toQuat, k); },
      onDone: () => { if (token !== camToken) return; onDone && onDone(); },
    });
    return token;
  }
  function cancelFly() { camToken++; }

  function walkPoseQuat(yaw, pitch) {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  }

  /* ---------------- intro → museum ---------------- */
  function enterMuseum(autoTour = false) {
    if (mode !== 'intro') return;
    audio.init();
    audio.setMuted(state.muted);
    ui.hideIntro();
    ui.showHUD(true);
    ui.buildChips(exhibits.list);
    mode = 'entering'; setBodyMode();
    rig.look = 'locked';
    rig.setWalk(0, 9.4, 0, 0.02);          // yaw 0 → facing the centre (yaw 0 looks down -Z)
    const toPos = rig.walk.pos.clone();
    const toQuat = walkPoseQuat(0, 0.02);
    flyCamera(toPos, toQuat, 2.4, easeInOutCubic, () => {
      if (mode !== 'entering') return;
      mode = 'walk'; rig.look = 'walk'; setBodyMode();
      if (autoTour) startTour();
    });
  }

  /* ---------------- focus (lean in) ---------------- */
  function focusExhibit(id) {
    if (mode === 'intro' || mode === 'entering' || mode === 'tour' || mode === 'ending') return;
    const ex = exhibits.byId[id];
    if (!ex) return;
    if (mode === 'focus' && focused === ex) return;

    ui.hideNear();
    focused = ex;
    ui.closePlaque();
    ui.refreshChips(exhibits.list);

    const stand = ex.standPos.clone(); stand.y = EYE;
    const look = ex.target.clone();
    rig.setWalk(stand.x, stand.z, Rig.yawToward(stand.x, stand.z, look.x, look.z), 0.02);
    rig.look = 'locked';
    mode = 'focus-transition'; setBodyMode();
    flyCamera(stand, Rig.quatLookingAt(stand, look), 1.35, easeInOutCubic, () => {
      if (mode !== 'focus-transition') return;
      rig.enterOrbit(look, stand, { minR: ex.def.focus.distance * 0.72, maxR: ex.def.focus.distance * 1.5, yawShift: window.innerWidth >= 900 ? -0.135 : -0.02 });
      rig.look = 'orbit';
      mode = 'focus'; setBodyMode();
      ui.openPlaque(ex);
    });
  }

  function exitFocus() {
    if (mode !== 'focus' && mode !== 'focus-transition') return;
    const ex = focused;
    ui.closePlaque(); ui.hideNear();
    if (ex) rig.setWalk(ex.standPos.x, ex.standPos.z, Rig.yawToward(ex.standPos.x, ex.standPos.z, ex.target.x, ex.target.z), 0.02);
    const stand = rig.walk.pos.clone(); stand.y = EYE;
    const look = ex ? ex.target.clone() : new THREE.Vector3(0, 1.7, 0);
    rig.look = 'locked';
    mode = 'walk-transition'; setBodyMode();
    flyCamera(stand, Rig.quatLookingAt(stand, look), 1.05, easeInOutCubic, () => {
      if (mode !== 'walk-transition') return;
      rig.look = 'walk'; mode = 'walk'; focused = null; setBodyMode();
      ui.refreshChips(exhibits.list);
    });
  }

  /* ---------------- endings / leaving ---------------- */
  function updateWarmth() {
    const core = exhibits.list.filter((e) => e.kind !== 'yours');
    const all = core.every((e) => e.status === 'complete');
    hall.setWarmth(all ? 1 : 0);
  }

  function leaveMuseum() {
    if (mode === 'ending' || mode === 'intro') return;
    if (mode === 'tour') { tourState = null; ui.showTourBar(false); ui.setCaption(null); ui.setTourTitle(null); }
    ui.hideNear(); ui.closePlaque(); ui.hideEnding && null;
    focused = null;
    rig.look = 'locked';
    mode = 'ending'; setBodyMode();
    const core = exhibits.list.filter((e) => e.kind !== 'yours');
    const all = core.every((e) => e.status === 'complete');
    state.noteEnding(all ? 'all' : 'almost');
    if (all) { audio.resolveChord(); hall.setWarmth(1); renderer.toneMappingExposure = 1.1; }
    else { audio.unresolved(); hall.setWarmth(0); renderer.toneMappingExposure = 0.92; }
    ui.showEnding({ kind: all ? 'all' : 'almost', exhibits: exhibits.list, myLine: state.myLine });
  }

  function backToHall() {
    ui.hideEnding();
    renderer.toneMappingExposure = 1.0;
    camera.fov = 42; camera.updateProjectionMatrix();
    updateWarmth();
    mode = 'walk'; rig.look = 'walk'; focused = null;
    rig.setWalk(0, 9.4, 0, 0.02);
    camera.position.copy(rig.walk.pos);
    camera.rotation.set(rig.walk.pitch, rig.walk.yaw, 0, 'YXZ');
    setBodyMode();
    ui.refreshChips(exhibits.list);
  }

  function eraseChoices() {
    cancelFly();
    state.clearChoices();
    hall.refreshWallText([]);
    exhibits.engrave('');
    for (const ex of exhibits.list) {
      if (ex.kind === 'yours') continue;
      if (ex.progressTween) { ex.progressTween.cancel(); ex.progressTween = null; }
      ex._applyChoiceVisual(null);
      ex.lastVariant = null;
    }
    ui.hideEnding();
    renderer.toneMappingExposure = 1.0;
    camera.fov = 42; camera.updateProjectionMatrix();
    updateWarmth();
    mode = 'walk'; rig.look = 'walk'; focused = null;
    rig.setWalk(0, 9.4, 0, 0.02);
    camera.position.copy(rig.walk.pos);
    camera.rotation.set(rig.walk.pitch, rig.walk.yaw, 0, 'YXZ');
    setBodyMode();
    ui.refreshChips(exhibits.list);
    ui.toast('Every choice was erased — the museum is almost again');
  }

  /* ---------------- auto-tour ---------------- */
  const TOUR_DUR = 48.0;

  function tourView(ex, lift = 0.08, side = 0, distK = 1.06) {
    const dir = new THREE.Vector2(ex.standPos.x - ex.target.x, ex.standPos.z - ex.target.z);
    dir.normalize();
    const perp = new THREE.Vector2(-dir.y, dir.x);
    const pos = ex.target.clone().add(new THREE.Vector3(dir.x * 1, 0, dir.y * 1).multiplyScalar(ex.def.focus.distance * distK));
    pos.add(new THREE.Vector3(perp.x * side, 0, perp.y * side));
    pos.y = EYE + lift;
    return { pos, look: ex.target.clone().add(new THREE.Vector3(0, 0.02, 0)) };
  }

  function buildTourTimeline() {
    const ex = exhibits.byId;
    const keys = [];
    const K = (t, pos, look, fov = 42) => keys.push({ t, pos: pos.clone ? pos.clone() : new THREE.Vector3(...pos), look: look.clone ? look.clone() : new THREE.Vector3(...look), fov });
    K(0.0, [0, 3.9, 12.1], [0, 1.55, -0.6], 56);
    K(4.0, [0, 2.5, 8.8], [0, 1.72, 0], 46);
    const v1 = tourView(ex.crane, 0.1, 0.22, 1.05); K(8.5, v1.pos, v1.look); K(11.4, v1.pos, v1.look);
    const v2 = tourView(ex.bridge, 0.16, -0.3, 1.08); K(15.4, v2.pos, v2.look); K(18.0, v2.pos, v2.look);
    const v3 = tourView(ex.candle, 0.06, 0.2, 1.05); K(21.6, v3.pos, v3.look); K(23.8, v3.pos, v3.look);
    const v4 = tourView(ex.vase, 0.06, -0.2, 1.05); K(27.4, v4.pos, v4.look); K(29.4, v4.pos, v4.look);
    const v5 = tourView(ex.letter, 0.12, 0.24, 1.06); K(32.6, v5.pos, v5.look); K(34.8, v5.pos, v5.look);
    const v6 = tourView(ex.mountain, 0.16, -0.24, 1.08); K(37.8, v6.pos, v6.look); K(40.2, v6.pos, v6.look);
    K(43.6, [0, 2.5, 7.4], [0, 1.85, 0], 46);
    K(48.0, [0, 3.9, 12.1], [0, 1.55, -0.6], 57);

    const actions = [
      { t: 10.0, fn: () => ex.crane.complete('gilt') },
      { t: 16.8, fn: () => ex.bridge.keepAlmost({ silent: false }) },
      { t: 22.6, fn: () => ex.candle.complete('warm') },
      { t: 28.2, fn: () => ex.vase.complete('kintsugi') },
      { t: 33.4, fn: () => ex.letter.complete('send') },
      { t: 38.6, fn: () => ex.mountain.complete('snow') },
    ];

    const captions = [
      { id: 'enter', from: 5.0, to: 8.2, kicker: 'ENTER THE ROTUNDA', line: '“A finished museum of unfinished masterpieces.”' },
      { id: 'c1', from: 8.7, to: 14.8, kicker: '01 · ' + ex.crane.def.title.toUpperCase(), line: '“' + ex.crane.def.almost + '”' },
      { id: 'c2', from: 15.5, to: 20.9, kicker: '02 · ' + ex.bridge.def.title.toUpperCase(), line: '“' + ex.bridge.def.almost + '”' },
      { id: 'c3', from: 21.7, to: 26.9, kicker: '03 · ' + ex.candle.def.title.toUpperCase(), line: '“' + ex.candle.def.almost + '”' },
      { id: 'c4', from: 27.5, to: 31.9, kicker: '04 · ' + ex.vase.def.title.toUpperCase(), line: '“' + ex.vase.def.almost + '”' },
      { id: 'c5', from: 32.7, to: 36.9, kicker: '05 · ' + ex.letter.def.title.toUpperCase(), line: '“' + ex.letter.def.almost + '”' },
      { id: 'c6', from: 37.9, to: 42.2, kicker: '06 · ' + ex.mountain.def.title.toUpperCase(), line: '“' + ex.mountain.def.almost + '”' },
    ];
    const titles = [
      { id: 't0', from: 0.5, to: 3.9, main: 'THE MUSEUM OF ALMOST', sub: 'A FINISHED, WALKABLE MUSEUM ABOUT UNFINISHED THINGS' },
      { id: 't1', from: 44.0, to: 47.9, main: 'Some things are lovelier almost.', sub: 'ENDING B — YOU LEFT ONE ALMOST' },
    ];
    return { keys, actions, captions, titles };
  }

  function startTour() {
    if (mode === 'tour' || mode === 'intro' || mode === 'ending') return;
    cancelFly();
    ui.closePlaque(); ui.hideNear();
    focused = null;
    ui.refreshChips(exhibits.list);
    audio.init(); audio.setMuted(state.muted);

    const tl = buildTourTimeline();
    const camDir = new THREE.Vector3(); camera.getWorldDirection(camDir);
    const leadPos = camera.position.clone();
    const leadLook = leadPos.clone().addScaledVector(camDir, 6);
    const lead = { t: -1.7, pos: leadPos, look: leadLook };

    tourState = {
      ...tl,
      segKeys: [lead, ...tl.keys],
      t: -1.7, fired: new Set(), capId: null, titleId: null,
    };
    mode = 'tour'; rig.look = 'locked'; setBodyMode();
    ui.showTourBar(true);
    ui.updateTour(0, TOUR_DUR);
  }

  function skipTour() {
    if (mode !== 'tour') return;
    endTour(true);
  }

  function endTour(skipped) {
    tourState = null;
    ui.showTourBar(false); ui.setCaption(null); ui.setTourTitle(null);
    mode = 'walk'; rig.look = 'walk'; focused = null; setBodyMode();
    rig.setWalk(0, 9.4, 0, 0.02);
    camera.position.copy(rig.walk.pos);
    camera.rotation.set(rig.walk.pitch, rig.walk.yaw, 0, 'YXZ');
    if (skipped) { camera.fov = 42; camera.updateProjectionMatrix(); }
    if (!skipped) leaveMuseum();
  }

  function updateTour(dt) {
    const ts = tourState; if (!ts) return;
    ts.t += dt;
    const t = ts.t;
    // actions
    for (const a of ts.actions) {
      if (t >= a.t && !ts.fired.has(a.t)) { ts.fired.add(a.t); try { a.fn(); } catch (e) { console.warn(e); } }
    }
    // captions
    const cap = ts.captions.find((c) => t >= c.from && t < c.to) || null;
    if ((cap && cap.id) !== ts.capId) {
      ts.capId = cap ? cap.id : null;
      if (cap) ui.setCaption(cap.kicker, cap.line); else ui.setCaption(null);
    }
    const ttl = ts.titles.find((c) => t >= c.from && t < c.to) || null;
    if ((ttl && ttl.id) !== ts.titleId) {
      ts.titleId = ttl ? ttl.id : null;
      if (ttl) ui.setTourTitle(ttl.main, ttl.sub); else ui.setTourTitle(null);
    }
    // camera along keyed path
    const keys = ts.segKeys;
    let pos, look;
    if (t <= keys[0].t) { pos = keys[0].pos; look = keys[0].look; }
    else if (t >= keys[keys.length - 1].t) { pos = keys[keys.length - 1].pos; look = keys[keys.length - 1].look; }
    else {
      let i = 0;
      while (i < keys.length - 2 && t > keys[i + 1].t) i++;
      const a = keys[i], b = keys[i + 1];
      const s = clamp01((t - a.t) / Math.max(0.0001, b.t - a.t));
      const e = easeInOutSine(s);
      pos = new THREE.Vector3().lerpVectors(a.pos, b.pos, e);
      look = new THREE.Vector3().lerpVectors(a.look, b.look, e);
      const fov = lerp(a.fov || 42, b.fov || 42, e);
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }
    camera.position.copy(pos);
    camera.lookAt(look);
    ui.updateTour(clamp(t, 0, TOUR_DUR), TOUR_DUR);
    if (t >= TOUR_DUR) endTour(false);
  }

  /* ---------------- per-frame helpers ---------------- */
  function updateProximity() {
    let best = null, bestD = 2.25;
    const wp = rig.walk.pos;
    for (const ex of exhibits.list) {
      const d = Math.hypot(wp.x - ex.target.x, wp.z - ex.target.z);
      if (d < bestD) { bestD = d; best = ex; }
    }
    if (best !== nearEx) {
      nearEx = best;
      if (nearEx) ui.showNear(nearEx); else ui.hideNear();
    }
  }

  function tryPick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const camDir = new THREE.Vector3(); camera.getWorldDirection(camDir);
    const v = new THREE.Vector3();
    let best = null, bestD = 1e9;
    for (const ex of exhibits.list) {
      const p = ex.target.clone(); p.y += 0.05;
      const to = p.clone().sub(camera.position);
      if (to.dot(camDir) <= 0) continue;
      v.copy(p).project(camera);
      const dx = (v.x - nx) * rect.width * 0.5;
      const dy = (v.y - ny) * rect.height * 0.5;
      const d = Math.hypot(dx, dy);
      if (d < 86 && d < bestD) { bestD = d; best = ex; }
    }
    if (best) focusExhibit(best.id);
  }

  function toggleMute() {
    state.setMuted(!state.muted);
    audio.setMuted(state.muted);
    ui.setSoundState(state.muted);
    ui.toast(state.muted ? 'Sound off' : 'Sound on');
  }

  /* ---------------- UI wiring ---------------- */
  ui.el.enter.addEventListener('click', () => enterMuseum(false));
  ui.el.tourIntro.addEventListener('click', () => enterMuseum(true));
  ui.el.btnTour.addEventListener('click', () => startTour());
  ui.el.btnSound.addEventListener('click', toggleMute);
  ui.el.btnLeave.addEventListener('click', () => leaveMuseum());
  ui.el.tourSkip.addEventListener('click', () => skipTour());
  ui.el.plaqueClose.addEventListener('click', () => exitFocus());
  ui.el.endingBack.addEventListener('click', () => backToHall());
  ui.el.endingErase.addEventListener('click', () => eraseChoices());
  ui.el.near.addEventListener('click', () => { if (nearEx) focusExhibit(nearEx.id); });
  ui.el.near.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (nearEx) focusExhibit(nearEx.id); } });

  ui.bind({
    getExhibits: () => exhibits.list,
    onChip: (id) => {
      if (mode === 'tour' || mode === 'ending' || mode === 'intro' || mode === 'entering') return;
      if (focused && focused.id === id && mode === 'focus') exitFocus();
      else focusExhibit(id);
    },
    onComplete: (id, variantId) => { const ex = exhibits.byId[id]; if (ex) { ex.complete(variantId); ui.refreshPlaque(ex); } },
    onKeepAlmost: (id) => { const ex = exhibits.byId[id]; if (ex) { ex.keepAlmost({ silent: false }); ui.refreshPlaque(ex); } },
    onUncomplete: (id) => { const ex = exhibits.byId[id]; if (ex) { ex.uncomplete(); ui.refreshPlaque(ex); } },
    onEngrave: (text) => { const l = exhibits.engrave(text); ui.refreshPlaque(exhibits.yours); return l; },
  });

  /* ---------------- pointer & keyboard ---------------- */
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (mode !== 'walk' && mode !== 'focus') return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    document.body.classList.add('dragging');
    rig.onDragStart();
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    rig.onDrag(dx, dy);
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const wasClick = drag.moved < 8 && performance.now() - drag.t < 600;
    const cx = e.clientX, cy = e.clientY;
    drag = null;
    document.body.classList.remove('dragging');
    rig.onDragEnd();
    if (wasClick && mode === 'walk') tryPick(cx, cy);
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => {
    if (mode === 'focus') { e.preventDefault(); rig.onWheel(e.deltaY); }
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const DIGITS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5, Digit7: 6, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5, Numpad7: 6 };
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const typing = tag === 'TEXTAREA' || tag === 'INPUT';
    if (typing) { if (e.code === 'Escape') e.target.blur(); return; }

    if (e.code === 'KeyM') { toggleMute(); return; }
    if (e.code === 'KeyT') { if (mode === 'tour') skipTour(); else startTour(); return; }

    if (e.code === 'Escape') {
      if (mode === 'tour') skipTour();
      else if (mode === 'focus' || mode === 'focus-transition') exitFocus();
      else if (mode === 'ending') backToHall();
      return;
    }
    if (mode === 'intro') { if (e.code === 'Enter' && !ui.el.enter.disabled) enterMuseum(false); return; }

    if (DIGITS[e.code] !== undefined) {
      if (mode === 'walk' || mode === 'focus') {
        const ex = exhibits.list[DIGITS[e.code]];
        if (ex) { if (mode === 'focus' && focused === ex) exitFocus(); else focusExhibit(ex.id); }
      }
      return;
    }
    if (mode === 'walk' && e.code === 'KeyE' && nearEx) { focusExhibit(nearEx.id); return; }
    if (MOVE_KEYS.has(e.code)) {
      if (mode === 'walk') rig.setKey(e.code, true);
      if (e.code.startsWith('Arrow')) e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => { if (MOVE_KEYS.has(e.code)) rig.setKey(e.code, false); });
  window.addEventListener('blur', () => rig.clearKeys());

  /* ---------------- resize ---------------- */
  function onResize() {
    W = window.innerWidth; H = window.innerHeight;
    camera.aspect = W / H; camera.updateProjectionMatrix();
    renderer.setPixelRatio(PR);
    renderer.setSize(W, H, false);
    if (composer) { composer.setPixelRatio(PR); composer.setSize(W, H); if (bloom) bloom.resolution.set(W, H); }
  }
  window.addEventListener('resize', onResize);

  /* ---------------- stats ---------------- */
  const stats = { fps: 0, frame: 0, drawCalls: 0, triangles: 0, gl: glInfo };
  let fFrames = 0, fTime = 0;

  /* ---------------- simulation step (also callable from the verification API) ---------------- */
  let paused = false;
  let shaftMul = 1;
  function simulate(dt) {
    elapsed += dt;
    stats.frame++;
    tweens.update(dt);

    if (mode === 'intro') {
      // slow, breathing establishing shot behind the title card
      camera.position.set(Math.sin(elapsed * 0.10) * 1.15, EYE, 11.3 - Math.sin(elapsed * 0.07) * 0.35);
      camera.lookAt(0, 2.05, 0);
    } else if (mode === 'walk' || mode === 'focus') {
      rig.update(dt);
      if (mode === 'walk') updateProximity();
    } else if (mode === 'tour') {
      updateTour(dt);
    }

    exhibits.update(dt, elapsed);
    // inside the centre light shaft (the 7th plinth) the volumetric cone is dimmed so the bronze plate reads clearly
    const targetMul = (focused && focused.kind === 'yours' && (mode === 'focus' || mode === 'focus-transition')) ? 0.16 : 1;
    shaftMul += (targetMul - shaftMul) * Math.min(1, dt * 3.0);
    hall.update(dt, elapsed, shaftMul);
  }

  /* ---------------- main loop ---------------- */
  let last = performance.now();
  let firstFrame = true;
  function frame(now) {
    requestAnimationFrame(frame);
    const rawDt = (now - last) / 1000; last = now;
    if (paused) return;
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0.016, 0.0001, 0.05);

    simulate(dt);

    renderer.info.reset();
    if (composer) composer.render(dt); else renderer.render(scene, camera);

    fFrames++; fTime += rawDt;
    if (fTime >= 0.5) {
      stats.fps = Math.round((fFrames / fTime) * 10) / 10;
      stats.drawCalls = renderer.info.render.calls;
      stats.triangles = renderer.info.render.triangles;
      fFrames = 0; fTime = 0;
    }

    if (firstFrame) {
      firstFrame = false;
      ui.setReady();
      museum.ready = true;
    }
  }
  requestAnimationFrame(frame);

  /* ---------------- debug / verification API ---------------- */
  const museum = {
    ready: false,
    three: THREE, renderer, scene, camera, composer, bloom, rig, hall, state, audio, ui, tweens,
    exhibits: exhibits.list, exhibitsById: exhibits.byId,
    stats,
    get mode() { return mode; },
    get focusedId() { return focused ? focused.id : null; },
    get tourTime() { return tourState ? tourState.t : null; },
    tourDuration: TOUR_DUR,
    enter: () => enterMuseum(false),
    enterTour: () => enterMuseum(true),
    focus: (id) => focusExhibit(id),
    exitFocus: () => exitFocus(),
    complete: (id, v) => {
      const ex = exhibits.byId[id]; if (!ex) return false;
      const vid = v || (ex.def.variants[0] && ex.def.variants[0].id);
      return ex.complete(vid);
    },
    keepAlmost: (id) => { const ex = exhibits.byId[id]; if (!ex) return; ex.keepAlmost({ silent: false }); },
    uncomplete: (id) => { const ex = exhibits.byId[id]; if (!ex) return; ex.uncomplete(); },
    engrave: (text) => exhibits.engrave(text),
    startTour: () => startTour(),
    skipTour: () => skipTour(),
    leave: () => leaveMuseum(),
    backToHall: () => backToHall(),
    erase: () => eraseChoices(),
    setWalk: (x, z, yaw, pitch = 0.02) => { mode = 'walk'; rig.look = 'walk'; rig.setWalk(x, z, yaw, pitch); setBodyMode(); camera.position.copy(rig.walk.pos); camera.rotation.set(pitch, yaw, 0, 'YXZ'); },
    /** free camera for verification screenshots: locks control and places the camera */
    setView: (pos, look, fov = 42) => {
      cancelFly(); tourState = null; focused = null;
      ui.closePlaque(); ui.hideNear(); ui.showTourBar(false); ui.hideEnding(); ui.showHUD(true);
      mode = 'locked'; rig.look = 'locked'; setBodyMode();
      camera.fov = fov; camera.updateProjectionMatrix();
      camera.position.set(pos[0], pos[1], pos[2]);
      camera.lookAt(look[0], look[1], look[2]);
    },
    hideHUD: (v) => { ui.showHUD(!v); ui.hideNear(); },
    showPlaque: (id) => { const ex = exhibits.byId[id]; if (ex) { focused = ex; ui.openPlaque(ex); } },
    hidePlaque: () => { ui.closePlaque(); },
    /** stop / resume the live rAF loop (verification captures use pause + advance + renderNow) */
    setPaused: (v) => { paused = !!v; last = performance.now(); },
    /** step the simulation forward by `sec` seconds without rendering (deterministic fast-forward) */
    advance: (sec, step = 1 / 30) => {
      const n = Math.max(1, Math.round(sec / step));
      for (let i = 0; i < n; i++) simulate(step);
      return elapsed;
    },
    /** force one more render synchronously (useful for deterministic captures) */
    renderNow: () => { renderer.info.reset(); if (composer) composer.render(0.016); else renderer.render(scene, camera); },
    exportState: () => JSON.parse(JSON.stringify(state.data)),
  };
  window.__museum = museum;

  // first render already happened inside requestAnimationFrame; make sure intro button enables even if rAF is throttled
  setTimeout(() => { if (!museum.ready) { museum.ready = true; ui.setReady(); } }, 2500);
}

boot().catch((err) => {
  console.error(err);
  showFatal('Something went wrong while opening the gallery.', String(err && (err.stack || err.message) || err));
});
