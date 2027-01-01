// The rotunda: brutalist concrete, dusk oculus, light shaft, dust, polished floor.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  canvasTexture, speckleTexture, radialTexture, seededRandom, clamp, clamp01,
  contactShadowMesh, hexToRgba, lerp, easeInOutSine,
} from './utils.js';

export const PLINTH_TOP_Y = 1.15;

export function buildHall({ scene, data, state, audio }) {
  const H = data.hall;
  const R = H.radius;         // 13
  const CH = H.height;        // 7.6
  const group = new THREE.Group();
  group.name = 'hall';
  scene.add(group);

  scene.fog = new THREE.FogExp2(0x0b0a10, 0.021);

  /* ============================== textures ============================== */
  const wallMap = speckleTexture(512, '#3a352f', 20, 21, { repeat: [8, 1], streaks: 18 });
  const wallBump = speckleTexture(512, '#808080', 80, 22, { srgb: false, repeat: [8, 1] });
  const floorMap = speckleTexture(512, '#4a443c', 16, 31, { repeat: [5, 5] });
  const floorBump = speckleTexture(512, '#808080', 60, 32, { srgb: false, repeat: [5, 5] });
  const stoneMap = speckleTexture(256, '#6b655c', 18, 41, { repeat: [1, 1] });
  const stoneBump = speckleTexture(256, '#808080', 60, 42, { srgb: false });

  /* ============================== floor ============================== */
  // 1) mirror underlay — the polished floor "reflects" the gallery
  const reflector = new Reflector(new THREE.CircleGeometry(R - 0.04, 96), {
    clipBias: 0.003,
    textureWidth: 1024,
    textureHeight: 1024,
    color: 0x6f6a62,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.001;
  group.add(reflector);

  // 2) dark honed stone laid over the mirror, slightly transparent so reflections bleed through
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMap, bumpMap: floorBump, bumpScale: 0.6,
    color: 0x9d9283, roughness: 0.34, metalness: 0.5,
    transparent: true, opacity: 0.8, envMapIntensity: 1.1,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R - 0.03, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.006;
  floor.receiveShadow = true;
  group.add(floor);

  // 3) brass inlay rings — a quiet compass that guides the walk
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x9a7842, metalness: 0.95, roughness: 0.32,
    emissive: 0x2a1e0e, emissiveIntensity: 0.55,
  });
  const ringDefs = [[2.42, 2.5], [4.82, 4.88], [11.35, 11.55]];
  for (const [a, b] of ringDefs) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(a, b, 128), brassMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    group.add(ring);
  }
  // radial ticks around the centre medallion
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.045, i % 6 === 0 ? 0.62 : 0.3), brassMat);
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = -ang;
    const r = i % 6 === 0 ? 3.0 : 2.78;
    tick.position.set(Math.cos(ang) * r, 0.02, Math.sin(ang) * r);
    group.add(tick);
  }

  /* ============================== walls ============================== */
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallMap, bumpMap: wallBump, bumpScale: 1.4,
    color: 0xffffff, roughness: 0.94, metalness: 0.03, side: THREE.BackSide,
  });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, CH, 72, 1, true), wallMat);
  wall.position.y = CH / 2;
  wall.receiveShadow = true;
  group.add(wall);

  const concreteMat = new THREE.MeshStandardMaterial({
    map: stoneMap, bumpMap: stoneBump, bumpScale: 1.0,
    color: 0x8a8378, roughness: 0.92, metalness: 0.04,
  });
  // vertical brutalist fins
  const finGeo = new THREE.BoxGeometry(0.46, CH, 0.34);
  const FIN_N = 24;
  for (let i = 0; i < FIN_N; i++) {
    const th = (i / FIN_N) * Math.PI * 2 + 0.13;
    const fin = new THREE.Mesh(finGeo, concreteMat);
    fin.position.set(Math.cos(th) * (R - 0.42), CH / 2, Math.sin(th) * (R - 0.42));
    fin.rotation.y = Math.PI / 2 - th;
    fin.castShadow = true; fin.receiveShadow = true;
    group.add(fin);
  }
  // ring beam + skirting
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(R - 0.55, R - 0.55, 0.38, 72, 1, true).translate(0, 0, 0),
    new THREE.MeshStandardMaterial({ map: wallMap, color: 0xbfb8ac, roughness: 0.95, side: THREE.BackSide })
  );
  beam.position.y = CH - 0.68;
  group.add(beam);

  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(R - 0.35, R - 0.35, 0.3, 72, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x17140f, roughness: 0.6, metalness: 0.3, side: THREE.BackSide })
  );
  skirt.position.y = 0.15;
  group.add(skirt);

  /* ============================== ceiling + oculus ============================== */
  const ceiling = new THREE.Mesh(
    new THREE.RingGeometry(2.28, R - 0.02, 72, 1),
    new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 0.96, metalness: 0.02, side: THREE.DoubleSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = CH;
  group.add(ceiling);

  const oculusRim = new THREE.Mesh(
    new THREE.TorusGeometry(2.3, 0.14, 12, 72),
    new THREE.MeshStandardMaterial({ color: 0x4c463d, roughness: 0.7, metalness: 0.25, emissive: 0x3a2a16, emissiveIntensity: 0.35 })
  );
  oculusRim.rotation.x = Math.PI / 2;
  oculusRim.position.y = CH - 0.02;
  group.add(oculusRim);

  // the dusk sky seen through the oculus — a painted dome
  const skyTex = canvasTexture(512, 512, (g, w, h) => {
    const grd = g.createRadialGradient(w * 0.5, h * 0.54, w * 0.03, w * 0.5, h * 0.5, w * 0.52);
    grd.addColorStop(0.0, '#ffe0b0');
    grd.addColorStop(0.16, '#ffbd78');
    grd.addColorStop(0.38, '#d97a55');
    grd.addColorStop(0.62, '#6a4a78');
    grd.addColorStop(0.84, '#242c62');
    grd.addColorStop(1.0, '#12163a');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    const rnd = seededRandom(77);
    // soft dusk clouds
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, rr = rnd() * w * 0.42;
      const x = w / 2 + Math.cos(a) * rr, y = h / 2 + Math.sin(a) * rr;
      const r = 20 + rnd() * 46;
      const cg = g.createRadialGradient(x, y, 0, x, y, r);
      cg.addColorStop(0, `rgba(255,${180 + rnd() * 40 | 0},${130 + rnd() * 40 | 0},${0.05 + rnd() * 0.08})`);
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  });
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false, fog: false, color: new THREE.Color(1.45, 1.4, 1.32) });
  const skyDisc = new THREE.Mesh(new THREE.CircleGeometry(2.42, 64), skyMat);
  skyDisc.rotation.x = Math.PI / 2;
  skyDisc.position.y = CH + 2.6;
  group.add(skyDisc);

  /* ============================== volumetric light shaft ============================== */
  const shaftUniforms = { uColor: { value: new THREE.Color(0xffb877) }, uOpacity: { value: 0.13 }, uTime: { value: 0 } };
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: shaftUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
      varying vec2 vUv; varying vec3 vWorldPos; varying vec3 vNormalW;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float facing = abs(dot(normalize(vNormalW), viewDir));
        float edge = pow(1.0 - facing, 1.7);
        float vertical = 0.18 + 0.82 * pow(vUv.y, 1.4);
        float rays = 0.72 + 0.28 * sin(vUv.x * 52.0 + uTime * 0.22) * sin(vUv.x * 21.0 - uTime * 0.13 + 1.7);
        float a = uOpacity * edge * vertical * rays;
        gl_FragColor = vec4(uColor * a, a);
      }`,
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.24, 4.4, CH, 64, 1, true), shaftMat);
  shaft.position.y = CH / 2;
  shaft.renderOrder = 4;
  group.add(shaft);

  const shaftInner = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.55, CH, 48, 1, true), shaftMat.clone());
  shaftInner.material.uniforms.uOpacity.value = 0.08;
  shaftInner.material.uniforms.uTime = shaftUniforms.uTime;
  shaftInner.position.y = CH / 2;
  shaftInner.renderOrder = 5;
  group.add(shaftInner);

  // pool of warm light where the shaft lands (centre medallion)
  const poolTex = radialTexture(256, [[0, 'rgba(255,214,160,0.65)'], [0.5, 'rgba(255,180,110,0.22)'], [1, 'rgba(255,160,90,0)']]);
  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(4.6, 64),
    new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.013;
  pool.renderOrder = 1;
  group.add(pool);

  /* ============================== dust motes ============================== */
  const DUST_N = 900;
  const dustGeo = new THREE.BufferGeometry();
  const dPos = new Float32Array(DUST_N * 3);
  const dCol = new Float32Array(DUST_N * 3);
  const dSeed = new Float32Array(DUST_N);
  const dBase = new Float32Array(DUST_N * 3);
  const rnd = seededRandom(909);
  const warm = new THREE.Color(0xffd9a6);
  for (let i = 0; i < DUST_N; i++) {
    const ang = rnd() * Math.PI * 2;
    const rad = Math.sqrt(rnd()) * (R - 1.2);
    const y = 0.15 + rnd() * (CH - 0.4);
    dPos[i * 3] = Math.cos(ang) * rad; dPos[i * 3 + 1] = y; dPos[i * 3 + 2] = Math.sin(ang) * rad;
    dBase[i * 3] = dPos[i * 3]; dBase[i * 3 + 1] = y; dBase[i * 3 + 2] = dPos[i * 3 + 2];
    dSeed[i] = rnd() * 100;
    // brighter inside the light shaft
    const shaftIn = clamp01(1 - rad / 5.2) * 0.85 + 0.15;
    const hf = 0.35 + 0.65 * (y / CH);
    const b = (0.3 + 0.7 * shaftIn) * hf * (0.55 + rnd() * 0.45);
    dCol[i * 3] = warm.r * b; dCol[i * 3 + 1] = warm.g * b; dCol[i * 3 + 2] = warm.b * b;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
  const dustTex = radialTexture(64, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
  const dustMat = new THREE.PointsMaterial({
    size: 0.058, map: dustTex, transparent: true, opacity: 0.85, vertexColors: true,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 6;
  group.add(dust);

  /* ============================== lights ============================== */
  const hemi = new THREE.HemisphereLight(0x55639a, 0x1a1410, 0.5);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(0x35271b, 0.42);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffc98f, 1.55);
  sun.position.set(2.0, 16, 3.0);
  sun.target.position.set(0, 0, -0.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -13.5; sun.shadow.camera.right = 13.5;
  sun.shadow.camera.top = 13.5; sun.shadow.camera.bottom = -13.5;
  sun.shadow.camera.near = 2; sun.shadow.camera.far = 32;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  group.add(sun); group.add(sun.target);

  const rim = new THREE.DirectionalLight(0x6f86c9, 0.78);
  rim.position.set(-9, 5, -7);
  group.add(rim);

  /* ============================== the Wall of Almosts ============================== */
  const WALL_W = 3072, WALL_H = 512;
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = WALL_W; wallCanvas.height = WALL_H;
  const wallTex = new THREE.CanvasTexture(wallCanvas);
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.wrapS = THREE.RepeatWrapping;
  wallTex.repeat.x = -1; wallTex.offset.x = 1;   // un-mirror the band as seen from inside
  wallTex.anisotropy = 8;

  const defaultLines = (data.wall && data.wall.defaultLines) || [];
  function drawWall(lines) {
    const g = wallCanvas.getContext('2d');
    g.clearRect(0, 0, WALL_W, WALL_H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(226, 178, 102, 0.85)';
    g.font = '600 24px Georgia, serif';
    g.fillText('—  T H E   W A L L   O F   A L M O S T S  —', WALL_W / 2, 54);
    const all = [...defaultLines, ...lines.map((l) => `“${l}”`).filter(Boolean)];
    const perRow = Math.ceil(all.length / 2);
    const colW = (WALL_W - 180) / Math.max(1, perRow);
    for (let row = 0; row < 2; row++) {
      const items = all.slice(row * perRow, (row + 1) * perRow);
      items.forEach((line, i) => {
        const x = 90 + colW * (i + 0.5);
        const y = row === 0 ? 196 : 372;
        const isUser = lines.includes(line.replace(/^“|”$/g, ''));
        g.fillStyle = isUser ? 'rgba(246, 208, 140, 0.98)' : 'rgba(216, 199, 166, 0.82)';
        let size = isUser ? 36 : 31;
        g.font = `italic ${isUser ? 600 : 400} ${size}px Georgia, "Times New Roman", serif`;
        while (g.measureText(line).width > colW - 34 && size > 19) { size -= 1; g.font = `italic ${isUser ? 600 : 400} ${size}px Georgia, "Times New Roman", serif`; }
        g.fillText(line, x, y);
        // three small etch dots beneath each line
        g.fillStyle = 'rgba(226, 178, 102, 0.35)';
        for (let d = -1; d <= 1; d++) { g.beginPath(); g.arc(x + d * 14, y + 42, 2, 0, Math.PI * 2); g.fill(); }
      });
    }
    wallTex.needsUpdate = true;
  }
  drawWall(state.wallLines);

  const wallBand = new THREE.Mesh(
    new THREE.CylinderGeometry(R - 0.74, R - 0.74, 1.22, 96, 1, true, Math.PI - 0.9, 1.8),
    new THREE.MeshBasicMaterial({ map: wallTex, transparent: true, depthWrite: false, toneMapped: false, side: THREE.BackSide, opacity: 0.82 })
  );
  wallBand.position.y = 3.42;
  wallBand.renderOrder = 3;
  group.add(wallBand);

  /* ============================== plinth factory ============================== */
  const plinthConcrete = new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: stoneBump, bumpScale: 0.7, color: 0x6a645b, roughness: 0.9, metalness: 0.05 });
  const plinthCap = new THREE.MeshStandardMaterial({ map: stoneMap, color: 0x2c2823, roughness: 0.35, metalness: 0.35, envMapIntensity: 1.2 });
  const topShadowTex = radialTexture(128, [[0, 'rgba(0,0,0,0.9)'], [0.42, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']]);

  function makeLabelTexture(number, title) {
    return canvasTexture(512, 168, (g, w, h) => {
      g.fillStyle = '#171310'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(226,178,102,0.65)'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#e2b266'; g.font = '400 86px Georgia, serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillText(number, 30, h / 2 + 4);
      g.fillStyle = '#efe3cd'; g.font = '400 30px Georgia, serif';
      // wrap title to two lines if long
      const words = title.split(' ');
      const lines = [];
      let cur = '';
      for (const wd of words) {
        const test = cur ? cur + ' ' + wd : wd;
        if (g.measureText(test).width > 330 && cur) { lines.push(cur); cur = wd; } else cur = test;
      }
      if (cur) lines.push(cur);
      if (lines.length === 1) g.fillText(lines[0], 158, h / 2 + 2);
      else { g.fillText(lines[0], 158, h / 2 - 22); g.fillText(lines[1], 158, h / 2 + 26); }
    });
  }

  function buildPlinth(def) {
    const isYours = def.kind === 'yours';
    const accent = new THREE.Color(def.accent || '#e2b266');
    const g = new THREE.Group();
    g.name = 'plinth-' + def.id;

    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.5), plinthConcrete);
    base.position.y = 0.06; base.castShadow = true; base.receiveShadow = true; g.add(base);

    const colGeo = new THREE.CylinderGeometry(0.66, 0.78, 0.94, 4, 1);
    colGeo.rotateY(Math.PI / 4);
    const col = new THREE.Mesh(colGeo, plinthConcrete);
    col.position.y = 0.12 + 0.47; col.castShadow = true; col.receiveShadow = true; g.add(col);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.09, 1.12), plinthCap);
    cap.position.y = 1.06 + 0.045; cap.castShadow = true; cap.receiveShadow = true; g.add(cap);
    // top at y = 1.15

    const edgeMat = new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(0.55), toneMapped: false, transparent: true, opacity: 0.35 });
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.135, 0.014, 1.135), edgeMat);
    edge.position.y = 1.052;
    g.add(edge);

    // engraved label on the face toward the visitor
    const labelTex = makeLabelTexture(def.number, def.title);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.164), new THREE.MeshBasicMaterial({ map: labelTex, toneMapped: false }));
    plate.position.set(0, 0.705, 0.505);
    g.add(plate);

    // soft contact shadows
    const topShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.06), new THREE.MeshBasicMaterial({ map: topShadowTex, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
    topShadow.rotation.x = -Math.PI / 2; topShadow.position.y = PLINTH_TOP_Y + 0.0015; topShadow.renderOrder = 3;
    g.add(topShadow);

    const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.MeshBasicMaterial({ map: topShadowTex, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false }));
    floorShadow.rotation.x = -Math.PI / 2; floorShadow.position.y = 0.014; floorShadow.renderOrder = 2;
    g.add(floorShadow);

    // small pool-type AO on the base skirt
    return { group: g, edgeMat, plate, labelTex, topY: PLINTH_TOP_Y, accent };
  }

  /* ============================== helpers for exhibits ============================== */
  function makeSpot(colorHex = 0xfff0da) {
    const s = new THREE.SpotLight(colorHex, 150, 18, 0.36, 0.62, 1.65);
    s.castShadow = false;
    return s;
  }

  /* ============================== update loop ============================== */
  let warmth = 0;         // 0 = dusk, 1 = fully finished (warmer, brighter)
  let warmthTarget = 0;

  function update(dt, t, shaftMul = 1) {
    shaftUniforms.uTime.value = t;
    shaftInner.material.uniforms.uTime.value = t;
    // dust drift
    const pos = dustGeo.attributes.position.array;
    for (let i = 0; i < DUST_N; i++) {
      const s = dSeed[i];
      let y = pos[i * 3 + 1] + dt * (0.018 + 0.03 * ((s * 7) % 1));
      if (y > CH - 0.15) y = 0.15;
      pos[i * 3 + 1] = y;
      pos[i * 3] = dBase[i * 3] + Math.sin(t * 0.11 + s) * 0.35 + Math.sin(t * 0.31 + s * 2.0) * 0.08;
      pos[i * 3 + 2] = dBase[i * 3 + 2] + Math.cos(t * 0.09 + s * 1.3) * 0.35 + Math.cos(t * 0.27 + s) * 0.08;
    }
    dustGeo.attributes.position.needsUpdate = true;

    // gradual mood shift
    warmth += (warmthTarget - warmth) * Math.min(1, dt * 1.2);
    const w = easeInOutSine(warmth);
    hemi.intensity = lerp(0.5, 0.72, w);
    ambient.intensity = lerp(0.42, 0.56, w);
    sun.intensity = lerp(1.55, 2.05, w);
    sun.color.setRGB(lerp(1.0, 1.0, w), lerp(0.79, 0.86, w), lerp(0.56, 0.66, w));
    pool.material.opacity = (0.55 + 0.08 * Math.sin(t * 0.5) + w * 0.18) * (0.3 + 0.7 * shaftMul);
    shaftUniforms.uOpacity.value = (0.13 + w * 0.04) * shaftMul;
    shaftInner.material.uniforms.uOpacity.value = 0.08 * shaftMul;
  }

  return {
    group, reflector, floor, wall, ceiling, skyDisc, dust, shaft,
    lights: { hemi, ambient, sun, rim },
    buildPlinth, makeSpot, update,
    refreshWallText(lines) { drawWall(lines); },
    setWarmth(v) { warmthTarget = clamp01(v); },
    getWarmth() { return warmth; },
    get shaftOpacity() { return shaftUniforms.uOpacity; },
  };
}
