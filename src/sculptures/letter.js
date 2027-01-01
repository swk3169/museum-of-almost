// 05 — THE LETTER THAT ALMOST LEFT
// A sealed envelope with a half-stuck stamp, and a paper plane frozen at 90% of its fold.
// Completion: finish the fold and send it — or close the flap and seal it in wax.
//
// With the Meshy sculpt loaded (envelope standing on its slab, paper plane folded beside it),
// the wax seal is stamped onto the real envelope face (found by raycasting the mesh) and the
// "send it" paper plane lifts off from the actual folded plane's position, leaving a light trail.
import * as THREE from 'three';
import { paperPrism, tri, canvasTexture, clamp01, easeOutBack, easeOutBounce, easeOutCubic, easeInOutCubic, smoothstep, raycastLocal } from '../utils.js';

export function createLetter(def) {
  const group = new THREE.Group();
  const placeholder = new THREE.Group();
  const fx = new THREE.Group();
  group.add(placeholder, fx);

  /* ---------- textures ---------- */
  const envelopeTex = canvasTexture(512, 336, (g, w, h) => {
    g.fillStyle = '#d9ccb2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(110,88,58,0.35)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.5, h * 0.52); g.lineTo(w, h); g.stroke();   // front folds
    g.strokeStyle = 'rgba(110,88,58,0.18)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.5, h * 0.42); g.lineTo(w, 0); g.stroke();
    // address lines
    g.strokeStyle = 'rgba(80,62,44,0.4)'; g.lineWidth = 2;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(w * 0.16, h * 0.62 + i * 26); g.lineTo(w * 0.16 + (150 - i * 30), h * 0.62 + i * 26); g.stroke(); }
  });
  const stampTex = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#f3e6c8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b5482f'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#b5482f'; g.beginPath(); g.arc(w / 2, h * 0.44, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f3e6c8'; g.beginPath(); g.arc(w / 2 + 8, h * 0.44 - 6, 16, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a6a3c'; g.fillRect(20, h - 30, w - 40, 6); g.fillRect(20, h - 20, w - 70, 4);
  });

  const paperMat = new THREE.MeshStandardMaterial({ color: 0xb9ad96, roughness: 0.84, metalness: 0, envMapIntensity: 0.4 });
  const planeMat = new THREE.MeshStandardMaterial({ color: 0xd8ccb4, roughness: 0.72, metalness: 0, side: THREE.DoubleSide, transparent: true, opacity: 1, emissive: 0x1b1408, emissiveIntensity: 0.08, envMapIntensity: 0.4 });
  const flapMat = new THREE.MeshStandardMaterial({ color: 0xb9ac94, roughness: 0.86, metalness: 0, envMapIntensity: 0.4 });
  const stampMat = new THREE.MeshStandardMaterial({ map: stampTex, roughness: 0.8, side: THREE.DoubleSide });
  const waxMat = new THREE.MeshPhysicalMaterial({ color: 0x8e2b25, roughness: 0.38, metalness: 0.0, clearcoat: 0.55, clearcoatRoughness: 0.3, emissive: 0x2a0705, emissiveIntensity: 0.35 });
  const goldWaxRingMat = new THREE.MeshStandardMaterial({ color: 0xd9a65a, roughness: 0.32, metalness: 0.88, emissive: 0x4a2e0c, emissiveIntensity: 0.35 });

  /* ---------- envelope (procedural fallback) ---------- */
  const env = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.016, 0.38), paperMat);
  env.position.y = 0.018;
  env.castShadow = true; env.receiveShadow = true;
  placeholder.add(env);
  const envTop = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.38), new THREE.MeshStandardMaterial({ map: envelopeTex, color: 0xd8ceba, roughness: 0.86, envMapIntensity: 0.4 }));
  envTop.rotation.x = -Math.PI / 2;
  envTop.rotation.z = 0; // texture drawn facing the reader when looking from +Z toward -Z
  envTop.position.y = 0.0265;
  envTop.receiveShadow = true;
  placeholder.add(envTop);

  // flap — pivot along the back edge (z = -0.19)
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0, 0.028, -0.19);
  const flapMesh = new THREE.Mesh(paperPrism(new THREE.Vector3(-0.29, 0, 0), new THREE.Vector3(0.29, 0, 0), new THREE.Vector3(0, 0.012, 0.335), 0.004), flapMat);
  flapMesh.castShadow = true;
  flapPivot.add(flapMesh);
  flapPivot.rotation.x = -0.95;        // half open — the fold that stopped
  placeholder.add(flapPivot);

  // the stamp, half stuck
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.105), stampMat);
  stamp.rotation.x = -Math.PI / 2;
  stamp.rotation.z = 0.22;
  stamp.position.set(0.205, 0.0285, 0.115);
  placeholder.add(stamp);

  /* ---------- the paper plane, frozen at 90% (procedural fallback) ---------- */
  const planeRoot = new THREE.Group();
  planeRoot.position.set(0, 0.38, 0.02);
  planeRoot.rotation.set(0.38, -0.3, 0.32);
  planeRoot.scale.setScalar(1.22);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const N = V(0, 0.035, 0.31), Tb = V(0, 0.0, -0.26);
  const wingL = new THREE.Group(), wingR = new THREE.Group(), keel = new THREE.Group();
  wingL.add(new THREE.Mesh(tri(N.clone(), Tb.clone(), V(-0.27, 0.085, -0.24)), planeMat));
  wingR.add(new THREE.Mesh(tri(N.clone(), Tb.clone(), V(0.27, 0.085, -0.24)), planeMat));
  keel.add(new THREE.Mesh(tri(N.clone(), Tb.clone(), V(0, -0.105, -0.22)), planeMat));
  const FOLD = 0.88;
  wingL.rotation.z = -FOLD; wingR.rotation.z = FOLD;   // folded in — not quite finished
  planeRoot.add(wingL, wingR, keel);
  planeRoot.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  placeholder.add(planeRoot);

  /* ---------- completion pieces ---------- */
  const seal = new THREE.Group();
  const sealBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.063, 0.016, 28), waxMat);
  sealBody.castShadow = true;
  const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0055, 8, 24), goldWaxRingMat);
  sealRing.rotation.x = Math.PI / 2; sealRing.position.y = 0.009;
  const sealStar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.01, 5), goldWaxRingMat);
  sealStar.position.y = 0.011;
  seal.add(sealBody, sealRing, sealStar);
  seal.visible = false;
  fx.add(seal);
  const SEAL_Y = 0.028 + 0.012;   // resting on the closed flap above the envelope (fallback)

  const sealLight = new THREE.PointLight(0xff8a6a, 0, 3.0, 1.0);
  sealLight.position.set(0, 0.16, 0.14);
  fx.add(sealLight);

  const flightLight = new THREE.PointLight(0xffe0b0, 0, 4.0, 1.0);
  fx.add(flightLight);

  /* ---------- Meshy-fitted FX ---------- */
  let glbMode = false;
  let glb = null;

  function onGlbLoaded({ obj }) {
    glbMode = true;

    // 1) wax seal target: first surface hit on the envelope front (x≈-0.17, y≈0.34, ray from +Z)
    const hit = raycastLocal(obj, group, new THREE.Vector3(-0.17, 0.34, 0.7), new THREE.Vector3(0, 0, -1), 1.4);
    let sealPos = new THREE.Vector3(-0.17, 0.34, 0.09);
    let sealNrm = new THREE.Vector3(0, 0.36, 0.93).normalize();
    if (hit) { sealPos = hit.point.clone(); sealNrm = (hit.normal || sealNrm).clone().normalize(); }
    const sealPivot = new THREE.Group();
    sealPivot.position.copy(sealPos).addScaledVector(sealNrm, 0.0085);
    sealPivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sealNrm);
    // scale the wax seal to the Meshy envelope (envelope is ~0.44 m wide)
    sealPivot.scale.setScalar(0.78);
    fx.remove(seal);
    sealPivot.add(seal);
    seal.position.set(0, 0, 0);
    sealPivot.visible = false;
    fx.add(sealPivot);
    sealLight.position.copy(sealPos).addScaledVector(sealNrm, 0.1);

    // 2) the real folded paper plane's anchor (builder-local centroid of x > 0.11, y > 0.115 vertices)
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const m4 = new THREE.Matrix4();
    const p3 = new THREE.Vector3();
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, sumX = 0, sumY = 0, sumZ = 0, n = 0;
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position;
      if (!pos) return;
      m4.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        p3.fromBufferAttribute(pos, i).applyMatrix4(m4);
        if (p3.x < 0.11 || p3.y < 0.115) continue;
        if (p3.y > 0.45) continue;               // skip the top corner of the envelope if any
        minX = Math.min(minX, p3.x); maxX = Math.max(maxX, p3.x);
        minY = Math.min(minY, p3.y); maxY = Math.max(maxY, p3.y);
        sumX += p3.x; sumY += p3.y; sumZ += p3.z; n++;
      }
    });
    const anchor = n > 0 ? new THREE.Vector3(sumX / n, (minY + maxY) / 2, sumZ / n) : new THREE.Vector3(0.27, 0.24, 0.0);
    const spanX = n > 0 ? (maxX - minX) : 0.34;

    // 3) FX paper plane (same folded-triangle build as the fallback, in its own group)
    const planeMat2 = new THREE.MeshStandardMaterial({ color: 0xf4ecda, roughness: 0.62, metalness: 0.0, side: THREE.DoubleSide, transparent: true, opacity: 1, emissive: 0x4a3a20, emissiveIntensity: 0.22, envMapIntensity: 0.4 });
    const gPlane = new THREE.Group();
    const gWL = new THREE.Group(), gWR = new THREE.Group(), gKeel = new THREE.Group();
    gWL.add(new THREE.Mesh(tri(N.clone(), Tb.clone(), V(-0.27, 0.085, -0.24)), planeMat2));
    gWR.add(new THREE.Mesh(tri(N.clone(), Tb.clone(), V(0.27, 0.085, -0.24)), planeMat2));
    gKeel.add(new THREE.Mesh(tri(N.clone(), Tb.clone(), V(0, -0.105, -0.22)), planeMat2));
    gWL.rotation.z = -FOLD; gWR.rotation.z = FOLD;
    gPlane.add(gWL, gWR, gKeel);
    gPlane.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const planeBaseScale = THREE.MathUtils.clamp(spanX / 0.54, 0.4, 1.0) * 0.92;
    gPlane.visible = false;
    fx.add(gPlane);

    // 4) light trail behind the departing plane
    const TRAIL_N = 22;
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3));
    const trailLine = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    trailLine.frustumCulled = false;
    trailLine.visible = false;
    fx.add(trailLine);

    glb = { sealPivot, sealPos, sealNrm, anchor, planeBaseScale, gPlane, gWL, gWR, planeMat2, trailLine, trailGeo, TRAIL_N };
  }

  // analytic flight path of the departing plane for a given take-off progress ss∈[0,1]
  function flightAt(ss, out) {
    const a = glb.anchor;
    const ang = ss * Math.PI * 2 * 1.75 - 0.4;
    const rad = 0.05 + ss * 0.42;
    out.set(a.x + Math.cos(ang) * rad * 0.95, a.y + 0.03 + ss * 0.42, a.z + Math.sin(ang) * rad * 0.8);
    return ang;
  }
  const _p = new THREE.Vector3();

  let variantId = 'send';
  let curP = 0;

  function setProgress(p, variant) {
    curP = p;
    if (variant) variantId = variant;
    const isSend = variantId === 'send';

    if (glb) {
      const { sealPivot, sealNrm, gPlane, gWL, gWR, planeMat2, trailLine, trailGeo, TRAIL_N } = glb;
      if (isSend) {
        sealPivot.visible = false;
        sealLight.intensity = 0;
        // wings finish folding open over the first 30% …
        const u = easeOutCubic(clamp01(p / 0.3));
        gWL.rotation.z = -FOLD * (1 - u); gWR.rotation.z = FOLD * (1 - u);
        // …then it lifts off from the real folded plane and climbs in a spiral
        const s = clamp01((p - 0.22) / 0.78);
        const ss = easeInOutCubic(s);
        const ang = flightAt(ss, _p);
        gPlane.visible = p > 0.02;
        gPlane.position.copy(_p);
        gPlane.rotation.set(0.22 - 0.42 * ss, ang * 0.5 + 0.4, 0.3 * (1 - ss) + Math.sin(ang * 1.5) * 0.22 * ss);
        const sc = glb.planeBaseScale * (0.55 + 0.45 * u);
        gPlane.scale.setScalar(Math.max(0.001, sc));
        planeMat2.opacity = 1;
        flightLight.position.copy(_p);
        flightLight.intensity = (p > 0.22 ? 1 : 0) * 0.16 * clamp01(s * 3) * (1 - 0.35 * ss);
        flightLight.color.setHex(0xffe0b0);

        // trail: previous positions along the same analytic path
        const posAttr = trailGeo.attributes.position;
        for (let j = 0; j < TRAIL_N; j++) {
          const sj = Math.max(0, ss - j * 0.016);
          flightAt(sj, _p);
          posAttr.setXYZ(j, _p.x, _p.y, _p.z);
        }
        posAttr.needsUpdate = true;
        trailLine.visible = s > 0.02;
        trailLine.material.opacity = 0.6 * clamp01(s * 4) * (1 - 0.45 * ss);

        // fallback pieces stay hidden
        seal.visible = false;
        planeRoot.visible = false;
      } else {
        // 'seal': the plane settles and disappears, the wax seal stamps onto the envelope face
        gPlane.visible = false;
        trailLine.visible = false;
        flightLight.intensity = 0;
        const sd = clamp01((p - 0.3) / 0.7);
        sealPivot.visible = sd > 0.001;
        seal.visible = sd > 0.001;
        const bounce = easeOutBounce(clamp01(sd / 0.72));
        seal.position.set(0, (1 - bounce) * 0.42, 0);
        seal.rotation.y = (1 - easeInOutCubic(clamp01(sd / 0.6))) * 1.2;
        const pop = easeOutBack(clamp01(sd / 0.5));
        seal.scale.setScalar(Math.max(0.001, 0.35 + 0.65 * pop));
        sealLight.intensity = easeInOutCubic(sd) * 0.15;
      }
      return;
    }

    // ---------- procedural fallback ----------
    if (isSend) {
      // wings finish folding open
      const u = easeOutCubic(clamp01(p / 0.35));
      wingL.rotation.z = -FOLD * (1 - u); wingR.rotation.z = FOLD * (1 - u);
      // ...then the plane takes off in a climbing spiral
      const s = clamp01((p - 0.35) / 0.65);
      const ss = easeInOutCubic(s);
      const ang = ss * Math.PI * 2.35;
      const rad = 0.16 + ss * 0.46;
      planeRoot.position.set(Math.cos(ang) * rad * 0.95, 0.38 + ss * 0.06, 0.02 + Math.sin(ang) * rad * 0.8);
      planeRoot.rotation.set(0.38 * (1 - ss) - 0.2 * ss, -0.3 * (1 - ss) + ang * 0.55, 0.32 * (1 - ss) + Math.sin(ang) * 0.55);
      planeMat.opacity = 1;
      planeRoot.visible = true;
      flightLight.position.copy(planeRoot.position);
      flightLight.intensity = (p > 0.35 ? 1 : 0) * 0.14 * clamp01(s * 3) * (1 - 0.35 * ss);
      flightLight.color.setHex(0xffe0b0);

      flapPivot.rotation.x = -0.95;
      stamp.rotation.z = 0.22;
      seal.visible = false;
      sealLight.intensity = 0;
    } else {
      // 'seal': the plane settles and disappears, the flap folds, wax stamps down
      const vanish = easeInOutCubic(clamp01(p / 0.28));
      planeRoot.scale.setScalar(Math.max(0.001, 1 - vanish));
      planeRoot.visible = vanish < 0.97;
      wingL.rotation.z = -FOLD - 0.2 * vanish; wingR.rotation.z = FOLD + 0.2 * vanish;
      planeMat.opacity = 1;
      flightLight.intensity = 0;

      const c = easeInOutCubic(clamp01((p - 0.18) / 0.42));
      flapPivot.rotation.x = -0.95 * (1 - c);
      stamp.rotation.z = 0.22 * (1 - c);

      const sd = clamp01((p - 0.56) / 0.44);
      seal.visible = sd > 0.001;
      seal.scale.setScalar(Math.max(0.001, easeOutBack(clamp01(sd / 0.55))));
      seal.position.set(0, SEAL_Y + (1 - easeOutBounce(clamp01(sd / 0.72))) * 0.32, 0.14);
      seal.rotation.y = (1 - easeInOutCubic(sd)) * 0.8;
      sealLight.intensity = easeInOutCubic(sd) * 0.16;
    }
  }

  function tick(dt, t) {
    if (glb) {
      const isSend = variantId === 'send';
      if (curP < 0.02) {
        // the frozen plane waits on the slab — a faint shimmer on the FX plane only when idle is unnecessary
      } else if (isSend && curP > 0.985) {
        // sent: it keeps circling above the envelope
        const a = glb.anchor;
        const ang = t * 0.55;
        glb.gPlane.position.set(a.x + Math.cos(ang) * 0.26, a.y + 0.46 + Math.sin(t * 1.4) * 0.025, a.z + Math.sin(ang) * 0.2);
        glb.gPlane.rotation.set(-0.1, ang * 0.55 + 1.2, Math.sin(t * 1.7) * 0.26);
        glb.gPlane.visible = true;
        glb.planeMat2.opacity = 1;
        flightLight.position.copy(glb.gPlane.position);
        flightLight.intensity = 0.11 + 0.03 * Math.sin(t * 1.9);
        // let the trail trail the circle too
        const posAttr = glb.trailGeo.attributes.position;
        for (let j = 0; j < glb.TRAIL_N; j++) {
          const aj = ang - j * 0.05;
          posAttr.setXYZ(j, a.x + Math.cos(aj) * 0.26, a.y + 0.46, a.z + Math.sin(aj) * 0.2);
        }
        posAttr.needsUpdate = true;
      }
      return;
    }
    if (curP < 0.02) {
      // the frozen plane trembles, as if deciding
      planeRoot.position.y = 0.38 + Math.sin(t * 1.35) * 0.018;
      planeRoot.rotation.z = 0.32 + Math.sin(t * 0.9) * 0.03;
    } else if (variantId === 'send' && curP > 0.985) {
      // sent: it keeps circling above the envelope
      const ang = t * 0.55;
      planeRoot.position.set(Math.cos(ang) * 0.34, 0.45 + Math.sin(t * 1.4) * 0.02, 0.02 + Math.sin(ang) * 0.26);
      planeRoot.rotation.set(-0.12, ang * 0.55 + 1.2, Math.sin(t * 1.7) * 0.28);
      planeMat.opacity = 1; planeRoot.visible = true;
      flightLight.position.copy(planeRoot.position);
      flightLight.intensity = 0.1 + 0.03 * Math.sin(t * 1.9);
    }
  }

  return {
    group, placeholder, fx, center: [0, 0.2, 0], radius: 0.55, glbTargetSize: 0.9,
    setProgress, tick, onGlbLoaded,
  };
}
