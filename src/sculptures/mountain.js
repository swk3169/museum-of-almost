// 06 — THE MOUNTAIN THAT ALMOST REACHED THE SKY
// A mountain whose last metre is still a rough grey mass of unmade stone.
// Completion: let the summit resolve — a snow cap, or polished marble.
//
// With the Meshy sculpt loaded, the "crown" is a shell cloned from the real summit
// geometry (every triangle above y ≈ 0.86, lifted 6 mm along its own smooth normals),
// so the snow / marble hugs the actual ridges instead of floating as a cone on top.
import * as THREE from 'three';
import { speckleTexture, jitterGeometry, radialTexture, clamp01, easeOutBack, easeOutCubic, easeInOutCubic, lerp, seededRandom, smoothstep } from '../utils.js';

export function createMountain(def) {
  const group = new THREE.Group();
  const placeholder = new THREE.Group();
  const fx = new THREE.Group();
  group.add(placeholder, fx);

  const rockMap = speckleTexture(512, '#756f68', 26, 61, { repeat: [2, 1] });
  const rockMat = new THREE.MeshStandardMaterial({ map: rockMap, color: 0xcfcac2, roughness: 0.96, metalness: 0.03, flatShading: true });
  const roughMat = new THREE.MeshStandardMaterial({ color: 0x6a655e, roughness: 0.98, metalness: 0.02, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, roughness: 0.55, metalness: 0.0, flatShading: true, emissive: 0x1d2a3d, emissiveIntensity: 0.35 });
  const marbleMat = new THREE.MeshPhysicalMaterial({ color: 0xeee9dd, roughness: 0.22, metalness: 0.05, clearcoat: 0.55, clearcoatRoughness: 0.25, flatShading: true, sheen: 0.3, sheenColor: 0xfff4e0 });

  // Meshy-fitted crown materials (smooth, double-sided so the opened shell rim never shows a hole)
  const capSnowMat = new THREE.MeshStandardMaterial({ color: 0xe9eef6, roughness: 0.66, metalness: 0.0, side: THREE.DoubleSide, emissive: 0x2a3a52, emissiveIntensity: 0.2, envMapIntensity: 0.42 });
  const capMarbleMat = new THREE.MeshPhysicalMaterial({ color: 0xe8e2d4, roughness: 0.36, metalness: 0.02, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide, emissive: 0x3a2e1c, emissiveIntensity: 0.1, envMapIntensity: 0.55 });

  /* ---------- body of the mountain (procedural fallback) ---------- */
  const baseGeo = new THREE.CylinderGeometry(0.17, 0.62, 0.56, 10, 6);
  jitterGeometry(baseGeo, 0.05, 2.9, 12, [1, 0.45, 1]);
  const base = new THREE.Mesh(baseGeo, rockMat);
  base.position.y = 0.28;
  base.castShadow = true; base.receiveShadow = true;
  placeholder.add(base);

  // a couple of foothill boulders
  const rnd = seededRandom(404);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.9 + 0.4;
    const r = 0.5 + rnd() * 0.12;
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.07 + rnd() * 0.05, 0), rockMat);
    b.position.set(Math.cos(a) * r, 0.05, Math.sin(a) * r);
    b.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    b.castShadow = true; b.receiveShadow = true;
    placeholder.add(b);
  }

  /* ---------- the 1 metre that never became summit (procedural fallback) ---------- */
  const roughGeo = new THREE.IcosahedronGeometry(0.215, 1);
  jitterGeometry(roughGeo, 0.085, 6.5, 33);
  const rough = new THREE.Mesh(roughGeo, roughMat);
  rough.position.y = 0.6;
  rough.castShadow = true; rough.receiveShadow = true;
  placeholder.add(rough);
  // a few loose lumps still clinging to it
  const lumps = [];
  for (let i = 0; i < 3; i++) {
    const l = new THREE.Mesh(new THREE.DodecahedronGeometry(0.06 + rnd() * 0.03, 0), roughMat);
    const a = i * 2.2;
    l.position.set(Math.cos(a) * 0.19, 0.56 + i * 0.06, Math.sin(a) * 0.17);
    l.castShadow = true;
    placeholder.add(l); lumps.push(l);
  }

  /* ---------- the summit (procedural fallback fx) ---------- */
  const summitGeo = new THREE.ConeGeometry(0.2, 0.32, 8, 3);
  jitterGeometry(summitGeo, 0.012, 7.0, 51, [1, 0.5, 1]);
  const summit = new THREE.Mesh(summitGeo, snowMat);
  summit.castShadow = true; summit.receiveShadow = true;
  summit.position.y = 0.72;
  fx.add(summit);

  const peakLight = new THREE.PointLight(0xcfe4ff, 0, 4.5, 1.0);
  peakLight.position.set(0, 0.86, 0);
  fx.add(peakLight);

  // mist resting at the foot
  const mistTex = radialTexture(128, [[0, 'rgba(210,225,255,0.5)'], [0.5, 'rgba(190,205,235,0.2)'], [1, 'rgba(180,200,230,0)']]);
  const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  mist.scale.set(1.5, 0.75, 1);
  mist.position.set(0, 0.1, 0);
  fx.add(mist);

  // tiny drifting stones — dust of the mountain (procedural fallback; hidden with the Meshy sculpt)
  const chips = [];
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.018 + i * 0.006, 0), rockMat);
    c.castShadow = true;
    fx.add(c); chips.push(c);
  }

  /* ---------- Meshy-fitted crown (built in onGlbLoaded) ---------- */
  let glbMode = false;
  let glb = null;

  function buildCapFromGlb(obj, yCut) {
    const pos = [], nor = [];
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const m4 = new THREE.Matrix4();
    const nMat = new THREE.Matrix3();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
    const fN = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      const P = g.attributes.position;
      const Nn = g.attributes.normal;
      const idx = g.index;
      if (!P) return;
      m4.multiplyMatrices(inv, o.matrixWorld);
      nMat.getNormalMatrix(m4);
      const count = idx ? idx.count : P.count;
      const put = (p, n) => {
        const k = smoothstep((p.y - yCut) / 0.05);
        pos.push(p.x + n.x * 0.0065 * k, p.y + n.y * 0.0065 * k, p.z + n.z * 0.0065 * k);
        nor.push(n.x, n.y, n.z);
      };
      for (let i = 0; i < count; i += 3) {
        const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(P, ia).applyMatrix4(m4);
        b.fromBufferAttribute(P, ib).applyMatrix4(m4);
        c.fromBufferAttribute(P, ic).applyMatrix4(m4);
        if (Math.min(a.y, b.y, c.y) < yCut) continue;
        if (Nn) {
          na.fromBufferAttribute(Nn, ia).applyMatrix3(nMat).normalize();
          nb.fromBufferAttribute(Nn, ib).applyMatrix3(nMat).normalize();
          nc.fromBufferAttribute(Nn, ic).applyMatrix3(nMat).normalize();
        } else {
          e1.subVectors(b, a); e2.subVectors(c, a); fN.crossVectors(e1, e2).normalize();
          na.copy(fN); nb.copy(fN); nc.copy(fN);
        }
        put(a, na); put(b, nb); put(c, nc);
      }
    });
    if (!pos.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.translate(0, -yCut, 0);          // pivot at the cut line so the cap can grow up from it
    geo.computeBoundingSphere();
    return geo;
  }

  function onGlbLoaded({ obj, box }) {
    glbMode = true;
    summit.visible = false;        // old cone stand-in
    chips.forEach((c) => { c.visible = false; });

    const yCut = 0.86;
    const geo = buildCapFromGlb(obj, yCut);
    const capMatSnow = capSnowMat, capMatMarble = capMarbleMat;
    const cap = geo ? new THREE.Mesh(geo, capMatSnow) : null;
    const capGroup = new THREE.Group();
    capGroup.position.set(0, yCut, 0);
    if (cap) { cap.castShadow = true; cap.receiveShadow = true; capGroup.add(cap); capGroup.visible = false; }
    fx.add(capGroup);

    // soft halo behind the summit + dusting of snow motes
    const haloTex = radialTexture(128, [[0, 'rgba(214,230,255,0.75)'], [0.45, 'rgba(190,214,255,0.22)'], [1, 'rgba(170,200,255,0)']]);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.scale.set(0.62, 0.62, 1);
    halo.position.set(0.0, 1.03, -0.02);
    fx.add(halo);

    const SPARK_N = 20;
    const sp = new Float32Array(SPARK_N * 3);
    const srnd = seededRandom(606);
    for (let i = 0; i < SPARK_N; i++) {
      const ang = srnd() * Math.PI * 2, rad = 0.05 + srnd() * 0.24;
      sp[i * 3] = Math.cos(ang) * rad; sp[i * 3 + 1] = 0.84 + srnd() * 0.3; sp[i * 3 + 2] = Math.sin(ang) * rad - 0.01;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sparkMat = new THREE.PointsMaterial({ color: 0xdbe8ff, size: 0.022, map: radialTexture(64, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(230,240,255,0.6)'], [1, 'rgba(220,235,255,0)']]), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false });
    const sparkles = new THREE.Points(sparkGeo, sparkMat);
    sparkles.frustumCulled = false;
    fx.add(sparkles);

    peakLight.position.set(0.0, 1.0, 0.02);
    mist.position.set(0, 0.04, 0);
    mist.scale.set(1.32, 0.58, 1);

    glb = { yCut, cap, capGroup, halo, sparkles, sparkMat };
  }

  const lightsFor = { snow: 0xcfe4ff, marble: 0xffd9a0 };
  let variantId = 'snow';
  let curP = 0;

  function setProgress(p, variant) {
    curP = p;
    if (variant) variantId = variant;
    const e = easeInOutCubic(p);
    const isMarble = variantId === 'marble';

    if (glb) {
      if (glb.cap) {
        glb.cap.material = isMarble ? capMarbleMat : capSnowMat;
        glb.capGroup.visible = p > 0.002;
        glb.capGroup.scale.set(1.015 - 0.015 * e, Math.max(0.001, easeOutCubic(clamp01(p / 0.7))), 1.015 - 0.015 * e);
        glb.capGroup.rotation.y = (1 - e) * 0.06;
      }
      glb.halo.material.color.setHex(lightsFor[variantId] || lightsFor.snow);
      glb.halo.material.opacity = e * (isMarble ? 0.22 : 0.3);
      glb.sparkMat.color.setHex(lightsFor[variantId] || lightsFor.snow);
      glb.sparkMat.opacity = e * 0.75;
      peakLight.color.setHex(lightsFor[variantId] || lightsFor.snow);
      peakLight.intensity = e * (isMarble ? 0.24 : 0.2);
      mist.material.opacity = 0.17 - 0.05 * e;
      return;
    }

    const mat = isMarble ? marbleMat : snowMat;
    if (summit.material !== mat) summit.material = mat;

    // the rough lump dissolves back into the mountain
    const rs = Math.max(0.001, 1 - 0.78 * e);
    rough.scale.setScalar(rs);
    rough.position.y = 0.6 - 0.14 * e;
    lumps.forEach((l, i) => { l.scale.setScalar(Math.max(0.001, 1 - 0.9 * e)); l.position.y = 0.56 + i * 0.06 - 0.06 * e; });

    // the summit resolves and rises
    const pop = easeOutBack(clamp01(p / 0.82));
    summit.scale.setScalar(Math.max(0.001, pop));
    summit.position.y = lerp(0.64, 0.72, easeOutCubic(p));
    summit.rotation.y = (1 - easeOutCubic(p)) * 0.9;
    peakLight.color.setHex(lightsFor[variantId] || lightsFor.snow);
    peakLight.intensity = e * (isMarble ? 0.26 : 0.22);
    mist.material.opacity = 0.28 - 0.08 * e;
  }

  function tick(dt, t) {
    if (glbMode) {
      if (glb) {
        glb.sparkles.rotation.y = t * 0.18;
        if (curP > 0.05) {
          const k = (variantId === 'marble' ? 0.24 : 0.2) + 0.02 * Math.sin(t * 1.8);
          peakLight.intensity = easeInOutCubic(curP) * k;
        }
      }
      return;
    }
    chips.forEach((c, i) => {
      const a = t * (0.25 + i * 0.07) + i * 2.1;
      const r = 0.3 + i * 0.07;
      c.position.set(Math.cos(a) * r, 0.56 + Math.sin(t * 0.7 + i) * 0.05 + i * 0.05, Math.sin(a) * r);
      c.rotation.y = a * 1.7;
    });
    if (curP > 0.05) {
      peakLight.intensity = curP * ((variantId === 'marble' ? 0.26 : 0.22) + 0.02 * Math.sin(t * 1.8));
    }
  }

  return {
    group, placeholder, fx, center: [0, 0.42, 0], radius: 0.72, glbTargetSize: 1.1,
    setProgress, tick, onGlbLoaded,
  };
}
