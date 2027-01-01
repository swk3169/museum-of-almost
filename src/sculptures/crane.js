// 01 — THE CRANE THAT ALMOST FLEW
// An origami crane whose right wing never left the flat sheet it was folded from.
// Completion: the flat sheet folds itself into the missing wing (rice paper or gold leaf).
//
// The Meshy hero sculpt already carries the "almost" state: the left wing is folded up,
// the right side is still the creased flat sheet. When the GLB is present, the last-piece
// FX mirrors the real folded wing (cloned straight from the loaded mesh geometry) and
// raises it out of the sheet, so the completion always hugs the actual silhouette.
import * as THREE from 'three';
import { paperPrism, canvasTexture, seededRandom, clamp01, easeOutBack, easeInOutCubic, smoothstep, lerp } from '../utils.js';

export function createCrane(def) {
  const group = new THREE.Group();
  const placeholder = new THREE.Group();
  const fx = new THREE.Group();
  group.add(placeholder, fx);

  /* ---------- materials ---------- */
  const paperBump = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    const rnd = seededRandom(3);
    for (let i = 0; i < 1800; i++) {
      const v = 110 + rnd() * 60 | 0;
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 10, 1);
    }
  }, { srgb: false });

  const creaseTex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#f1e6d0'; g.fillRect(0, 0, w, h);
    const rnd = seededRandom(7);
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = `rgba(120,100,70,${0.02 + rnd() * 0.05})`;
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 8, 1);
    }
    g.lineWidth = 2.2; g.strokeStyle = 'rgba(116,94,64,0.4)';
    const seg = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
    seg(0, 0, w, h); seg(w, 0, 0, h); seg(w / 2, 0, w / 2, h); seg(0, h / 2, w, h / 2);
    g.lineWidth = 1.4; g.strokeStyle = 'rgba(116,94,64,0.26)';
    seg(w / 2, 0, w, h / 2); seg(w, h / 2, w / 2, h); seg(w / 2, h, 0, h / 2); seg(0, h / 2, w / 2, 0);
  });

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xd6c9b0, roughness: 0.86, metalness: 0.0, bumpMap: paperBump, bumpScale: 0.55, envMapIntensity: 0.4 });
  const sheetMat = new THREE.MeshStandardMaterial({ map: creaseTex, color: 0xc9bda7, roughness: 0.84, metalness: 0.0, side: THREE.DoubleSide, transparent: true, opacity: 1, envMapIntensity: 0.4 });
  const paperWingMat = new THREE.MeshStandardMaterial({ color: 0xe6dbc4, roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide, emissive: 0x2a1f10, emissiveIntensity: 0.1, envMapIntensity: 0.35 });
  const giltMat = new THREE.MeshStandardMaterial({ color: 0xdfa64e, roughness: 0.3, metalness: 0.9, side: THREE.DoubleSide, emissive: 0x7a4a12, emissiveIntensity: 0.42, envMapIntensity: 1.1 });

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T = V(0, 0.50, 0.0), F = V(0, 0.32, 0.30), B = V(0, 0.32, -0.30), L = V(-0.20, 0.26, 0.0), R = V(0.20, 0.26, 0.0);
  const N = V(0, 0.86, 0.50), K = V(0, 0.77, 0.66);
  const Tt = V(0, 0.82, -0.47);
  const LW = V(-0.74, 0.90, -0.03), S1 = V(-0.26, 0.31, -0.22);
  const RW = V(0.74, 0.90, -0.03), S1r = V(0.26, 0.31, -0.22);

  const addPrism = (parent, pts, mat, thick = 0.006) => {
    const m = new THREE.Mesh(paperPrism(pts[0], pts[1], pts[2], thick), mat);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /* ---------- unfinished crane (procedural fallback, hidden when the GLB loads) ---------- */
  addPrism(placeholder, [T, F, L], bodyMat);
  addPrism(placeholder, [T, F, R], bodyMat);
  addPrism(placeholder, [T, B, L], bodyMat);
  addPrism(placeholder, [T, B, R], bodyMat);
  // neck & head
  addPrism(placeholder, [F, N, V(-0.022, 0.32, 0.36)], bodyMat, 0.005);
  addPrism(placeholder, [F, N, V(0.022, 0.32, 0.36)], bodyMat, 0.005);
  addPrism(placeholder, [N, K, V(0, 0.83, 0.49)], bodyMat, 0.03);
  // tail
  addPrism(placeholder, [B, Tt, V(-0.022, 0.32, -0.36)], bodyMat, 0.005);
  addPrism(placeholder, [B, Tt, V(0.022, 0.32, -0.36)], bodyMat, 0.005);
  // left wing — the one that was finished
  addPrism(placeholder, [T, L, LW], bodyMat, 0.009);
  addPrism(placeholder, [L, S1, LW], bodyMat, 0.009);
  // right wing stub — the fold that never happened
  addPrism(placeholder, [T, R, V(0.235, 0.30, 0.02)], bodyMat, 0.009);

  // the flat, unfolded sheet lying next to the crane
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), sheetMat);
  sheet.rotation.x = -Math.PI / 2;
  sheet.rotation.z = 0.42;
  sheet.position.set(0.42, 0.01, 0.18);
  sheet.receiveShadow = true;
  placeholder.add(sheet);

  /* ---------- the last piece (fx) — procedural fallback wing ---------- */
  const pivot = V(0, 0.42, 0);
  const sub = (p) => p.clone().sub(pivot);
  const wing = new THREE.Group();
  wing.position.copy(pivot);
  let wingMeshes = [];
  const buildWing = (mat) => {
    wing.clear();
    wingMeshes = [];
    const add = (pts, thick = 0.009) => {
      const m = new THREE.Mesh(paperPrism(sub(pts[0]), sub(pts[1]), sub(pts[2]), thick), mat);
      m.castShadow = true; m.receiveShadow = true;
      wing.add(m); wingMeshes.push(m);
    };
    add([T, R, RW]);
    add([R, S1r, RW]);
  };
  buildWing(paperWingMat);
  fx.add(wing);

  /* ---------- the last piece (fx) — wing cloned from the Meshy sculpt ---------- */
  // The pivot sits on the sheet's inner crease; the mirrored left wing starts folded down
  // into the flat sheet and rises into its final raised pose.
  const WING_PIVOT = new THREE.Vector3(0.07, 0.15, 0.0);
  const glbWingMat = { paper: paperWingMat, gilt: giltMat };
  const glbPivot = new THREE.Group();
  glbPivot.position.copy(WING_PIVOT);
  const glbRoot = new THREE.Group();
  glbRoot.visible = false;
  let glbWing = null;

  function buildWingFromGlb(obj) {
    const pos = [];
    // the mesh lives under obj's own transform (position + yaw). Work in the model's un-yawed
    // normalised space so the mirror is always across the crane's own symmetry plane,
    // then let glbRoot re-apply the same yaw/position as the loaded GLB.
    const invGroup = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const tInv = new THREE.Matrix4().makeTranslation(-obj.position.x, -obj.position.y, -obj.position.z);
    const rInv = new THREE.Matrix4().makeRotationY(-obj.rotation.y);
    const pre = new THREE.Matrix4().multiplyMatrices(rInv, tInv);
    const m4 = new THREE.Matrix4();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      const p = g.attributes.position;
      const idx = g.index;
      if (!p) return;
      m4.multiplyMatrices(invGroup, o.matrixWorld);
      m4.premultiply(pre);
      const count = idx ? idx.count : p.count;
      for (let i = 0; i < count; i += 3) {
        const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(p, ia).applyMatrix4(m4);
        b.fromBufferAttribute(p, ib).applyMatrix4(m4);
        c.fromBufferAttribute(p, ic).applyMatrix4(m4);
        // folded left wing only — the mesh's body / neck / tail all sit around |x| < 0.06
        if (Math.max(a.x, b.x, c.x) > -0.07) continue;
        // mirror X to the missing-wing side; reverse winding so the surface still faces out
        pos.push(-c.x - WING_PIVOT.x, c.y - WING_PIVOT.y, c.z - WING_PIVOT.z);
        pos.push(-b.x - WING_PIVOT.x, b.y - WING_PIVOT.y, b.z - WING_PIVOT.z);
        pos.push(-a.x - WING_PIVOT.x, a.y - WING_PIVOT.y, a.z - WING_PIVOT.z);
      }
    });
    if (!pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  const glow = new THREE.PointLight(0xffb85c, 0, 4.0, 1.0);
  glow.position.set(0.1, 0.62, 0.05);
  fx.add(glow);

  let variantId = 'paper';
  let curP = 0;

  function onGlbLoaded({ obj }) {
    const geo = buildWingFromGlb(obj);
    if (!geo) return;
    glbWing = new THREE.Mesh(geo, paperWingMat);
    glbWing.castShadow = true; glbWing.receiveShadow = true;
    glbPivot.add(glbWing);
    // same transform as the loaded GLB (centred position + yaw) so the wing tracks the sculpt
    glbRoot.position.copy(obj.position);
    glbRoot.rotation.y = obj.rotation.y;
    glbRoot.add(glbPivot);
    fx.remove(glbPivot);
    fx.add(glbRoot);
    glow.position.set(0.28, 0.35, 0.06);
    glbRoot.add(glow);
    glbRoot.visible = true;
    wing.visible = false;          // hide the procedural stand-in wing
  }

  function setProgress(p, variant) {
    curP = p;
    if (variant) variantId = variant;
    const mat = variantId === 'gilt' ? giltMat : paperWingMat;
    const e = clamp01(p / 0.72);
    const eb = easeOutBack(e);
    const unfold = easeInOutCubic(e);

    if (glbWing) {
      if (glbWing.material !== mat) glbWing.material = mat;
      // scale in from the crease, rotation lifts the wing off the flat sheet into a raised pose
      glbPivot.scale.setScalar(Math.max(0.001, 0.25 + 0.75 * eb));
      glbPivot.rotation.z = lerp(-0.42, 0.14, unfold);
    } else {
      if (wingMeshes.length && wingMeshes[0].material !== mat) buildWing(mat);
      wing.scale.setScalar(Math.max(0.001, eb));
      wing.rotation.z = -1.5 * (1 - unfold);
      wing.rotation.x = 0.35 * (1 - unfold);
    }

    sheetMat.opacity = clamp01(1 - p / 0.3);
    sheet.visible = sheetMat.opacity > 0.02;
    sheet.scale.setScalar(0.65 + 0.35 * sheetMat.opacity);

    const lift = smoothstep((p - 0.55) / 0.45);
    placeholder.position.y = lift * 0.075;
    fx.position.y = lift * 0.075;
    glow.intensity = (variantId === 'gilt' ? 0.34 : 0.12) * easeInOutCubic(p);
  }

  function tick(dt, t) {
    const lift = smoothstep((curP - 0.55) / 0.45);
    if (lift > 0.001) {
      const bob = lift * 0.075 + Math.sin(t * 1.35) * 0.014 * lift;
      const sway = Math.sin(t * 0.55) * 0.05 * lift;
      placeholder.position.y = bob; fx.position.y = bob;
      placeholder.rotation.y = sway; fx.rotation.y = sway;
    } else {
      placeholder.position.y = 0; fx.position.y = 0;
      placeholder.rotation.y = 0; fx.rotation.y = 0;
    }
    if (glbWing && variantId === 'gilt') {
      giltMat.emissiveIntensity = 0.36 + 0.14 * Math.sin(t * 2.2);
    }
  }

  return {
    group, placeholder, fx, center: [0, 0.42, 0], radius: 0.78, glbTargetSize: 1.1,
    setProgress, tick, onGlbLoaded,
  };
}
