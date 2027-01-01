// 04 — THE VASE THAT ALMOST HELD WATER
// A porcelain vase with one hairline crack and a droplet frozen above the rim.
// Completion: fill it with water — or mend the crack in gold (kintsugi).
//
// With the Meshy sculpt loaded the FX is fitted to the real mesh by raycasting the
// surface: the kintsugi seam is a gold tube riding the actual vase wall, the gold
// rim wraps the real mouth (r ≈ 0.113 at y 0.605), the droplet sits exactly over the
// sculpt's own suspended droplet (y ≈ 0.685) and the water variant brims over the lip
// (dome + spill ribbons on the real shoulder) so it stays visible from eye height.
import * as THREE from 'three';
import { canvasTexture, seededRandom, clamp01, easeOutBack, easeInOutCubic, easeOutCubic, lerp, raycastLocal } from '../utils.js';

export function createVase(def) {
  const group = new THREE.Group();
  const placeholder = new THREE.Group();
  const fx = new THREE.Group();
  group.add(placeholder, fx);

  /* ---------- crack path (shared by both crack textures) ---------- */
  function crackPath() {
    const pts = [];
    const rnd = seededRandom(17);
    let x = 0.53, y = 0.065;
    pts.push([x, y]);
    for (let i = 0; i < 26; i++) {
      x += (rnd() - 0.5) * 0.05 + (rnd() < 0.2 ? 0.035 : 0);
      y += 0.012 + rnd() * 0.014;
      pts.push([Math.min(0.62, Math.max(0.44, x)), y]);
    }
    // a short branch
    const branch = [];
    let bx = pts[9][0], by = pts[9][1];
    for (let i = 0; i < 7; i++) { bx += 0.017 + rnd() * 0.01; by += -0.004 + rnd() * 0.012; branch.push([bx, by]); }
    return { pts, branch };
  }
  const path = crackPath();

  const crackDarkTex = canvasTexture(1024, 1024, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#e3dccd'); grd.addColorStop(0.5, '#d8d0c0'); grd.addColorStop(1, '#c6bcab');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    // faint celadon speckle
    const rnd = seededRandom(23);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(120,140,150,${0.015 + rnd() * 0.03})`;
      g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.5 + rnd() * 1.6, 0, Math.PI * 2); g.fill();
    }
    // the crack
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(58,42,32,0.92)';
    const draw = (pts, width) => {
      for (let i = 1; i < pts.length; i++) {
        g.lineWidth = width * (1 - i / pts.length * 0.75);
        g.beginPath(); g.moveTo(pts[i - 1][0] * w, pts[i - 1][1] * h); g.lineTo(pts[i][0] * w, pts[i][1] * h); g.stroke();
      }
    };
    draw(path.pts, 5); draw(path.branch, 2.6);
    // faint hairline echo
    g.strokeStyle = 'rgba(58,42,32,0.3)'; g.lineWidth = 1;
    g.beginPath();
    path.pts.forEach(([px, py], i) => { const dx = (i % 2 ? 5 : -5); if (i === 0) g.moveTo(px * w + dx, py * h); else g.lineTo(px * w + dx, py * h); });
    g.stroke();
  });

  const crackGoldTex = canvasTexture(1024, 1024, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const draw = (pts, width, color) => {
      g.strokeStyle = color;
      for (let i = 1; i < pts.length; i++) {
        g.lineWidth = width * (1 - i / pts.length * 0.6);
        g.beginPath(); g.moveTo(pts[i - 1][0] * w, pts[i - 1][1] * h); g.lineTo(pts[i][0] * w, pts[i][1] * h); g.stroke();
      }
    };
    // soft glow under the gold
    draw(path.pts, 26, 'rgba(255,196,96,0.20)'); draw(path.branch, 14, 'rgba(255,196,96,0.18)');
    draw(path.pts, 13, 'rgba(255,205,110,0.75)'); draw(path.branch, 8, 'rgba(255,205,110,0.7)');
    draw(path.pts, 6, 'rgba(255,236,180,1)'); draw(path.branch, 3.6, 'rgba(255,236,180,1)');
  });

  const porcelainBump = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    const rnd = seededRandom(31);
    for (let i = 0; i < 2400; i++) {
      const v = 112 + rnd() * 32 | 0;
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1);
    }
  }, { srgb: false });

  /* ---------- procedural vase (fallback stand-in) ---------- */
  const profile = [
    [0.0, 0.0], [0.115, 0.0], [0.125, 0.015], [0.108, 0.032], [0.14, 0.10], [0.21, 0.22],
    [0.236, 0.34], [0.205, 0.44], [0.138, 0.52], [0.114, 0.56], [0.126, 0.588], [0.136, 0.602], [0.128, 0.614], [0.112, 0.604],
  ].map(([x, y]) => new THREE.Vector2(x, y));

  const vaseMat = new THREE.MeshPhysicalMaterial({
    map: crackDarkTex, bumpMap: porcelainBump, bumpScale: 0.12,
    roughness: 0.28, metalness: 0.0, clearcoat: 0.62, clearcoatRoughness: 0.24,
    sheen: 0.15, sheenColor: 0xfff0dc, envMapIntensity: 0.75,
  });
  const vase = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), vaseMat);
  vase.castShadow = true; vase.receiveShadow = true;
  vase.rotation.y = Math.PI;          // turn the crack (u = 0.5) toward the visitor
  placeholder.add(vase);

  // gold kintsugi overlay, revealed on completion (procedural fallback)
  const goldMat = new THREE.MeshBasicMaterial({ map: crackGoldTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const goldOverlay = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), goldMat);
  goldOverlay.scale.set(1.004, 1.002, 1.004);
  goldOverlay.rotation.y = Math.PI;
  goldOverlay.visible = false;
  fx.add(goldOverlay);

  const goldLight = new THREE.PointLight(0xffc46b, 0, 3.5, 1.0);
  goldLight.position.set(0.05, 0.42, 0.24);
  fx.add(goldLight);

  /* ---------- water (procedural fallback) ---------- */
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x4a9cc9, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.62,
    clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.7, emissive: 0x0d2a3a, emissiveIntensity: 0.4,
  });
  const waterGroup = new THREE.Group();
  const waterCol = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.13, 1, 24, 1, true), waterMat);
  waterCol.renderOrder = 3;
  const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(0.103, 32), waterMat);
  waterDisc.rotation.x = -Math.PI / 2;
  waterGroup.add(waterCol, waterDisc);
  fx.add(waterGroup);

  /* ---------- the droplet (both modes) ---------- */
  const dropMatBlue = new THREE.MeshPhysicalMaterial({ color: 0x77b9dd, roughness: 0.04, metalness: 0.0, transparent: true, opacity: 0.8, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.8, emissive: 0x1a4a66, emissiveIntensity: 0.55, depthWrite: false });
  const dropMatGold = new THREE.MeshPhysicalMaterial({ color: 0xd9a24c, roughness: 0.2, metalness: 0.95, emissive: 0x6e4410, emissiveIntensity: 0.42, envMapIntensity: 1.1, clearcoat: 0.6 });
  const dropGeo = new THREE.SphereGeometry(0.03, 24, 18);
  dropGeo.scale(1, 1.38, 1);
  const drop = new THREE.Mesh(dropGeo, dropMatBlue);
  drop.castShadow = true;
  drop.position.set(0, 0.685, 0);
  fx.add(drop);
  const dropHaloTex = canvasTexture(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,230,180,0.8)'); gr.addColorStop(0.5, 'rgba(255,190,110,0.22)'); gr.addColorStop(1, 'rgba(255,180,90,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const dropHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dropHaloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  dropHalo.scale.set(0.3, 0.3, 1);
  dropHalo.position.set(0, 0.685, 0);
  fx.add(dropHalo);

  /* ---------- Meshy-fitted FX (built in onGlbLoaded) ---------- */
  let glbMode = false;
  let glb = null;

  function onGlbLoaded({ obj }) {
    glbMode = true;
    waterGroup.visible = false;
    goldOverlay.visible = false;

    const surf = (azDeg, y) => {
      const a = THREE.MathUtils.degToRad(azDeg);
      const sx = Math.sin(a), cz = Math.cos(a);
      return raycastLocal(obj, group, new THREE.Vector3(sx * 0.8, y, cz * 0.8), new THREE.Vector3(-sx, 0, -cz), 1.0);
    };
    const raise = (azDeg, y, lift = 0.0026) => {
      const h = surf(azDeg, y);
      if (!h) return new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(azDeg)) * 0.14, y, Math.cos(THREE.MathUtils.degToRad(azDeg)) * 0.14);
      return h.point.clone().addScaledVector(h.normal || new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(azDeg)), 0, Math.cos(THREE.MathUtils.degToRad(azDeg))), lift);
    };

    // --- kintsugi seam: gold / hairline tubes hugging the real wall
    const mainDef = [[-22, 0.10], [2, 0.145], [20, 0.20], [6, 0.255], [-16, 0.31], [-2, 0.36], [18, 0.405], [30, 0.45], [14, 0.495], [0, 0.525], [-10, 0.56], [-16, 0.598]];
    const branchDef = [[30, 0.45], [44, 0.482], [52, 0.515], [56, 0.55]];
    const tubeOf = (def, radius, radial, mat) => {
      const pts = def.map(([az, y]) => raise(az, y));
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
      const geo = new THREE.TubeGeometry(curve, 72, radius, radial, false);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 2;
      return mesh;
    };
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x5a4636, roughness: 0.9, metalness: 0.0, transparent: true, opacity: 0.9 });
    const goldSeamMat = new THREE.MeshStandardMaterial({ color: 0xe9b45a, roughness: 0.28, metalness: 0.82, emissive: 0xffb347, emissiveIntensity: 0.42, envMapIntensity: 1.0 });
    const darkTubes = [tubeOf(mainDef, 0.0017, 5, darkMat), tubeOf(branchDef, 0.0014, 5, darkMat)];
    const goldTubes = [tubeOf(mainDef, 0.0048, 6, goldSeamMat), tubeOf(branchDef, 0.004, 6, goldSeamMat)];
    const goldRimGeo = new THREE.TorusGeometry(0.1125, 0.0038, 8, 96);
    goldRimGeo.rotateX(Math.PI / 2);
    const goldRim = new THREE.Mesh(goldRimGeo, goldSeamMat);
    goldRim.position.set(0, 0.6045, 0);
    fx.add(...darkTubes, ...goldTubes, goldRim);

    // --- water: brimming dome + spill ribbons on the real shoulder + ripples
    const domeMat = new THREE.MeshPhysicalMaterial({ color: 0x63b4dc, roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.74, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.4, emissive: 0x1a587a, emissiveIntensity: 0.5, depthWrite: false });
    const domeGeo = new THREE.SphereGeometry(0.100, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    domeGeo.scale(1, 0.38, 1);
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.set(0, 0.600, 0);
    dome.renderOrder = 3;
    fx.add(dome);

    const spillMat = new THREE.MeshPhysicalMaterial({ color: 0x74c0e6, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.6, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3, emissive: 0x1f6288, emissiveIntensity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    const spills = [];
    for (const [si, az] of [-34, 5, 40].entries()) {
      const a = THREE.MathUtils.degToRad(az);
      const lat = new THREE.Vector3(-Math.cos(a), 0, Math.sin(a));
      const N = 12, pos = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const f = i / N;
        const y = lerp(0.600, 0.462, f);
        const h = surf(az, y);
        const p = h ? h.point.clone().addScaledVector(h.normal || new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), 0.0032) : new THREE.Vector3(Math.sin(a) * 0.12, y, Math.cos(a) * 0.12);
        const halfW = 0.0105 * (1 - 0.45 * f) + 0.0018 * Math.sin(i * 1.7 + si * 2.1);
        pos.push(p.x - lat.x * halfW, p.y, p.z - lat.z * halfW, p.x + lat.x * halfW, p.y, p.z + lat.z * halfW);
        if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, spillMat);
      mesh.renderOrder = 3;
      fx.add(mesh);
      spills.push(mesh);
    }

    const ripMat = new THREE.MeshBasicMaterial({ color: 0xcdedff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const ripples = [];
    for (let i = 0; i < 2; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.0245, 40), ripMat.clone());
      r.rotation.x = -Math.PI / 2;
      r.position.set(0, 0.6405, 0);
      r.renderOrder = 4;
      fx.add(r);
      ripples.push(r);
    }

    const waterLight = new THREE.PointLight(0x7cc4ff, 0, 2.4, 1.0);
    waterLight.position.set(0, 0.63, 0.05);
    fx.add(waterLight);

    glb = { darkMat, darkTubes, goldSeamMat, goldTubes, goldRim, dome, domeMat, spills, spillMat, ripples, waterLight, dropBaseY: 0.685, dropBaseScale: 0.78, waterK: 0 };
    goldLight.position.set(0.12, 0.42, 0.38);
  }

  let variantId = 'water';
  let curP = 0;

  function setProgress(p, variant) {
    curP = p;
    if (variant) variantId = variant;
    const isGold = variantId === 'kintsugi';
    const e = easeInOutCubic(p);

    const mat = isGold ? dropMatGold : dropMatBlue;
    if (drop.material !== mat) drop.material = mat;

    if (glb) {
      // --- kintsugi seam grows along the wall, hairline crack fades beneath it
      const goldK = isGold ? clamp01((p - 0.08) / 0.8) : 0;
      for (const [i, t] of glb.goldTubes.entries()) {
        const k = i === 0 ? easeInOutCubic(goldK) : easeInOutCubic(clamp01((goldK - 0.45) / 0.55));
        t.geometry.setDrawRange(0, Math.floor(t.geometry.index.count * k));
        t.visible = isGold && k > 0.002;
      }
      const rimK = isGold ? easeInOutCubic(clamp01((p - 0.35) / 0.65)) : 0;
      glb.goldRim.geometry.setDrawRange(0, Math.floor(glb.goldRim.geometry.index.count * rimK));
      glb.goldRim.visible = isGold && rimK > 0.002;
      glb.darkMat.opacity = 0.9 * (1 - 0.92 * easeInOutCubic(goldK));
      for (const t of glb.darkTubes) t.visible = glb.darkMat.opacity > 0.03;
      glb.goldSeamMat.emissiveIntensity = isGold ? 0.42 : 0;
      goldLight.intensity = isGold ? e * 0.1 : 0;

      // --- water brims over the lip
      const waterK = !isGold ? clamp01((p - 0.05) / 0.6) : 0;
      glb.waterK = waterK;
      glb.dome.visible = !isGold && p > 0.001;
      const domePop = easeOutCubic(waterK);
      glb.dome.scale.set(0.55 + 0.45 * domePop, Math.max(0.02, domePop), 0.55 + 0.45 * domePop);
      glb.domeMat.opacity = 0.74 * clamp01(waterK * 2);
      for (const sp of glb.spills) {
        const k = easeInOutCubic(clamp01((p - 0.28) / 0.62));
        sp.geometry.setDrawRange(0, Math.floor(sp.geometry.index.count * k));
        sp.visible = !isGold && k > 0.002;
      }
      glb.spillMat.opacity = 0.68 * clamp01(waterK * 2);
      for (const r of glb.ripples) r.visible = !isGold && waterK > 0.05;
      glb.waterLight.intensity = !isGold ? waterK * 0.3 : 0;

      // --- droplet aligns with the sculpt's own suspended droplet
      const pop = easeOutBack(clamp01(p / 0.6));
      const baseS = glb.dropBaseScale;
      const dropScale = isGold ? baseS * (0.94 + 0.06 * pop) : baseS * (0.78 + 0.22 * pop);
      drop.scale.setScalar(Math.max(0.001, dropScale));
      glb.dropBaseY = lerp(0.685, isGold ? 0.695 : 0.664, e);
      drop.position.set(0, glb.dropBaseY, 0);
      dropMatBlue.opacity = 0.55 + 0.25 * e;
      dropHalo.material.opacity = isGold ? e * 0.26 : 0;
      dropHalo.position.set(0, glb.dropBaseY, 0);
      dropHalo.scale.setScalar(0.18 + 0.1 * pop);
      return;
    }

    // ---------- procedural fallback ----------
    // kintsugi crack
    goldOverlay.visible = isGold && p > 0.001;
    goldMat.opacity = isGold ? e : 0;
    goldLight.intensity = isGold ? e * 0.26 : 0;

    // water
    waterGroup.visible = !isGold && p > 0.001;
    const topY = lerp(0.16, 0.588, easeOutCubic(p));
    waterCol.scale.y = Math.max(0.001, topY - 0.06);
    waterCol.position.y = 0.06 + (topY - 0.06) / 2;
    waterDisc.position.y = topY;
    waterMat.opacity = 0.62 * clamp01(p / 0.25);
    dropMatBlue.opacity = 0.58 + 0.22 * e;
    dropMatBlue.transparent = true;

    // droplet — frozen above the rim even while unfinished; it rises a little when you decide
    const pop = easeOutBack(clamp01(p / 0.6));
    drop.scale.setScalar(Math.max(0.001, 0.72 + 0.28 * pop));
    drop.position.y = lerp(0.7, 0.8, easeOutCubic(p));
    dropHalo.material.opacity = isGold ? e * 0.3 : 0;
    dropHalo.position.y = drop.position.y;
    dropHalo.scale.setScalar(0.2 + 0.1 * pop);
  }

  function tick(dt, t) {
    if (glb) {
      const wob = Math.sin(t * 1.7) * 0.0012;
      drop.position.y = glb.dropBaseY + wob;
      drop.rotation.y = t * 0.5;
      dropHalo.position.y = glb.dropBaseY + wob * 0.6;
      if (variantId === 'kintsugi' && curP > 0.1) {
        glb.goldSeamMat.emissiveIntensity = curP * (0.38 + 0.16 * Math.sin(t * 2.4));
      }
      if (variantId !== 'kintsugi' && curP > 0.05 && glb.waterK > 0.05) {
        for (let i = 0; i < glb.ripples.length; i++) {
          const u = ((t * 0.42 + i * 0.5) % 1 + 1) % 1;
          const r = glb.ripples[i];
          r.scale.setScalar(0.45 + u * 2.6);
          r.material.opacity = (1 - u) * 0.5 * glb.waterK * curP;
        }
      }
      return;
    }
    if (curP > 0.02) {
      drop.position.y += Math.sin(t * 1.7) * 0.0009;
      drop.rotation.y = t * 0.5;
      dropHalo.position.y = drop.position.y + Math.sin(t * 1.7) * 0.002;
      if (variantId !== 'kintsugi') {
        const s = 1 + Math.sin(t * 2.3) * 0.02;
        waterDisc.scale.set(s, s, 1);
      } else {
        goldMat.opacity = curP * (0.92 + 0.08 * Math.sin(t * 2.6));
      }
    }
  }

  return {
    group, placeholder, fx, center: [0, 0.34, 0], radius: 0.4, glbTargetSize: 0.78,
    setProgress, tick, onGlbLoaded,
  };
}
