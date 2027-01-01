// Shared math, tweening and procedural-texture helpers.
import * as THREE from 'three';

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const clamp01 = (v) => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
export const easeInOutCubic = (t) => { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInCubic = (t) => Math.pow(clamp01(t), 3);
export const easeOutBack = (t) => { t = clamp01(t); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
export const easeOutBounce = (t) => {
  t = clamp01(t); const n1 = 7.5625, d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
};
export const easeOutElastic = (t) => {
  t = clamp01(t); if (t === 0 || t === 1) return t;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
};

/** deterministic PRNG (so every visit builds the same gallery) */
export function seededRandom(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/*  Tween manager (tiny, frame-driven, cancellable)                    */
/* ------------------------------------------------------------------ */
export class Tweens {
  constructor() { this.list = []; }
  add({ from = 0, to = 1, dur = 1, delay = 0, ease = easeInOutCubic, onUpdate, onDone }) {
    const tw = { from, to, dur, delay, ease, onUpdate, onDone, t: 0, dead: false, hold: 0 };
    this.list.push(tw);
    return {
      cancel: () => { tw.dead = true; },
      finish: () => { if (tw.dead) return; tw.t = tw.delay + tw.dur; tw.onUpdate && tw.onUpdate(tw.to); tw.dead = true; tw.onDone && tw.onDone(); },
    };
  }
  update(dt) {
    for (const tw of this.list) {
      if (tw.dead) continue;
      if (tw.hold > 0) { tw.hold -= dt; if (tw.hold > 0) continue; }
      tw.t += dt;
      if (tw.t < tw.delay) continue;
      const u = tw.dur <= 0 ? 1 : clamp01((tw.t - tw.delay) / tw.dur);
      const k = tw.ease(u);
      tw.onUpdate && tw.onUpdate(tw.from + (tw.to - tw.from) * k, u);
      if (u >= 1) {
        tw.dead = true;
        // Wait one held frame so callers can read the final value cleanly.
        tw.onDone && tw.onDone();
      }
    }
    if (this.list.length > 40) this.list = this.list.filter((t) => !t.dead);
  }
}

/* ------------------------------------------------------------------ */
/*  Canvas texture helpers                                             */
/* ------------------------------------------------------------------ */
export function canvasTexture(w, h, draw, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/** speckled concrete / stone tone for bump & colour variation */
export function speckleTexture(size = 256, base = '#504a42', spread = 26, seed = 11, { srgb = true, repeat = [1, 1], speckCount = 2600, streaks = 0 } = {}) {
  return canvasTexture(size, size, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const rnd = seededRandom(seed);
    const [br, bg, bb] = hexToRgb(base);
    for (let i = 0; i < speckCount; i++) {
      const d = (rnd() - 0.5) * 2 * spread;
      g.fillStyle = `rgba(${clamp(br + d, 0, 255) | 0},${clamp(bg + d, 0, 255) | 0},${clamp(bb + d, 0, 255) | 0},${0.25 + rnd() * 0.45})`;
      const r = 0.4 + rnd() * 1.8;
      g.beginPath(); g.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < streaks; i++) {
      const x = rnd() * w;
      const grd = g.createLinearGradient(x, 0, x + 18, 0);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(0.5, `rgba(0,0,0,${0.05 + rnd() * 0.1})`);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(x, 0, 18 + rnd() * 20, h);
    }
  }, { srgb, repeat });
}

/** soft radial alpha blob (contact shadows, glows, dust sprites) */
export function radialTexture(size = 128, stops = [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]) {
  return canvasTexture(size, size, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    for (const [s, c] of stops) grd.addColorStop(s, c);
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }, { srgb: true });
}

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hexToRgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/* ------------------------------------------------------------------ */
/*  Geometry helpers                                                   */
/* ------------------------------------------------------------------ */

/**
 * Thin triangular "paper" prism from three points — gives origami facets real
 * thickness so they catch highlights and cast shadows.
 */
export function paperPrism(a, b, c, thickness = 0.006) {
  const ab = new THREE.Vector3().subVectors(b, a);
  const ac = new THREE.Vector3().subVectors(c, a);
  const n = new THREE.Vector3().crossVectors(ab, ac).normalize();
  const h = thickness / 2;
  const top = [a.clone().addScaledVector(n, h), b.clone().addScaledVector(n, h), c.clone().addScaledVector(n, h)];
  const bot = [a.clone().addScaledVector(n, -h), b.clone().addScaledVector(n, -h), c.clone().addScaledVector(n, -h)];
  const pos = [];
  const tri = (p, q, r) => pos.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
  tri(top[0], top[1], top[2]); tri(bot[0], bot[2], bot[1]);
  for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) {
    tri(top[i], bot[i], bot[j]); tri(top[i], bot[j], top[j]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** flat single-sided triangle (double-sided materials expected on the caller side) */
export function tri(a, b, c) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z], 3));
  g.computeVertexNormals();
  return g;
}

/** push vertices of a geometry around with smooth pseudo-noise — rock & paper irregularity */
export function jitterGeometry(geom, amp = 0.05, freq = 3.1, seed = 5, axisScale = [1, 0.6, 1]) {
  const pos = geom.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = Math.sin(v.x * freq * 1.7 + seed) * Math.cos(v.z * freq * 2.3 + seed * 0.7) + 0.5 * Math.sin((v.x + v.y) * freq * 3.1 + seed * 1.3);
    const ny = Math.sin(v.y * freq * 2.1 + seed * 0.4) * Math.cos(v.x * freq * 1.3 + seed);
    const nz = Math.sin(v.z * freq * 1.9 + seed * 1.1) * Math.cos(v.y * freq * 2.7 + seed * 0.5) + 0.5 * Math.sin((v.z - v.x) * freq * 2.9 + seed);
    // keep shared vertices welded: displacement is a pure function of position
    pos.setXYZ(i, v.x + nx * amp * axisScale[0], v.y + ny * amp * axisScale[1], v.z + nz * amp * axisScale[2]);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

/**
 * Raycast against a loaded GLB subtree using coordinates in the builder's local space
 * (the space every exhibit's FX group lives in). Returns the hit point and surface
 * normal in that same local space, or null when the ray misses.
 */
const _rayLocal = new THREE.Raycaster();
const _rayInv = new THREE.Matrix4();
const _rayNMat = new THREE.Matrix3();
export function raycastLocal(root, localRoot, originLocal, dirLocal, far = 4) {
  localRoot.updateMatrixWorld(true);
  _rayInv.copy(localRoot.matrixWorld).invert();
  const oW = localRoot.localToWorld(originLocal.clone());
  const dW = dirLocal.clone().transformDirection(localRoot.matrixWorld);
  _rayLocal.set(oW, dW);
  _rayLocal.far = far;
  const hits = _rayLocal.intersectObject(root, true);
  if (!hits.length) return null;
  const h = hits[0];
  const point = localRoot.worldToLocal(h.point.clone());
  let normal = null;
  if (h.face) {
    _rayNMat.getNormalMatrix(h.object.matrixWorld);
    normal = h.face.normal.clone().applyMatrix3(_rayNMat).normalize();
    normal.transformDirection(_rayInv);
  }
  return { point, normal, distance: h.distance, object: h.object };
}

/** four-point radial gradient square mesh used for contact shadows */
export function contactShadowMesh(THREE_NS, size = 2.2, opacity = 0.55, color = 0x000000) {
  const tex = radialTexture(128, [[0, 'rgba(0,0,0,0.95)'], [0.45, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']]);
  const m = new THREE_NS.Mesh(
    new THREE_NS.PlaneGeometry(size, size),
    new THREE_NS.MeshBasicMaterial({ map: tex, transparent: true, opacity, color, depthWrite: false, toneMapped: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 2;
  return m;
}
