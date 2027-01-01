// 02 — THE BRIDGE THAT ALMOST MET
// Two stone arches rise toward each other and stop one keystone short.
// Completion: the missing keystone drops in — in marble, bronze, or glass.
//
// With the Meshy sculpt loaded, the keystone is a wedge cut to the real gap of the
// arch (measured from the mesh: half-width 0.066 at y 0.792 → 0.104 at y 1.034,
// depth 0.23) and the warm seam light runs along the two joints it closes.
import * as THREE from 'three';
import { speckleTexture, clamp01, easeOutBack, easeOutBounce, easeInOutCubic } from '../utils.js';

export function createBridge(def) {
  const group = new THREE.Group();
  const placeholder = new THREE.Group();
  const fx = new THREE.Group();
  group.add(placeholder, fx);

  const stoneMap = speckleTexture(256, '#8d877b', 22, 5, { repeat: [1, 1] });
  const stoneBump = speckleTexture(256, '#808080', 70, 6, { srgb: false });
  const mkStone = (c) => new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: stoneBump, bumpScale: 0.8, color: c, roughness: 0.92, metalness: 0.04 });
  const stoneA = mkStone(0xcfc8ba), stoneB = mkStone(0xb9b2a4), stoneC = mkStone(0xa39c8f);

  const R = 0.70, CX = -0.10, NB = 8;
  const w = (R * (Math.PI / 2) / NB) * 1.05;   // block length along the arc
  const h = 0.17, d = 0.25;
  const blockGeo = new THREE.BoxGeometry(w, h, d);
  for (let k = 0; k < NB; k++) {
    const phi = Math.PI + (k + 0.5) * ((Math.PI / 2) - Math.PI) / NB;
    const x = CX + R * Math.cos(phi);
    const y = R * Math.sin(phi);
    const rot = Math.atan2(-Math.cos(phi), Math.sin(phi));
    const mat = k % 3 === 0 ? stoneA : k % 3 === 1 ? stoneB : stoneC;
    const left = new THREE.Mesh(blockGeo, mat);
    left.position.set(x, y, 0); left.rotation.z = rot;
    left.castShadow = true; left.receiveShadow = true;
    placeholder.add(left);
    const right = new THREE.Mesh(blockGeo, mat);
    right.position.set(-x, y, 0); right.rotation.z = -rot;
    right.castShadow = true; right.receiveShadow = true;
    placeholder.add(right);
  }
  // piers + ground slab
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.06, 0.46), stoneC);
  slab.position.y = 0.03; slab.receiveShadow = true; slab.castShadow = true; placeholder.add(slab);
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.4), stoneB);
    pier.position.set(sx * 0.9, 0.15, 0); pier.castShadow = true; pier.receiveShadow = true; placeholder.add(pier);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.44), stoneA);
    cap.position.set(sx * 0.9, 0.32, 0); cap.castShadow = true; placeholder.add(cap);
  }

  /* ---------- the last piece ---------- */
  const mats = {
    marble: new THREE.MeshStandardMaterial({ color: 0xece5d6, roughness: 0.48, metalness: 0.0, emissive: 0x2a241c, emissiveIntensity: 0.25, envMapIntensity: 0.55 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0xb37c3f, roughness: 0.34, metalness: 0.9, emissive: 0x3a2410, emissiveIntensity: 0.42, envMapIntensity: 1.3 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x6fb9ec, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.82, emissive: 0x1d669e, emissiveIntensity: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
  };
  const lightsFor = { marble: 0xffe9c9, bronze: 0xffa24d, glass: 0x7fc8ff };
  const seamColors = { marble: 0xffe2b4, bronze: 0xffb45e, glass: 0x8fd2ff };

  // procedural fallback keystone — a box over the old stand-in gap
  const keyHolder = new THREE.Group();
  keyHolder.position.set(0, 0.70, 0);
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.225, 0.27), mats.marble);
  keystone.castShadow = true; keystone.receiveShadow = true;
  keyHolder.add(keystone);
  fx.add(keyHolder);

  let keyCenterY = 0.70;
  let keyDropH = 0.42;
  let seamStrips = [];
  let seamMats = [];

  // warm seam glow behind the gap (procedural fallback only)
  const seamMat = new THREE.MeshBasicMaterial({ color: 0xffe3b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const seam = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.2), seamMat);
  seam.position.set(0, 0.70, -0.02);
  fx.add(seam);
  let useStrips = false;

  const glow = new THREE.PointLight(0xffe9c9, 0, 4.0, 1.0);
  glow.position.set(0, 0.8, 0.22);
  fx.add(glow);

  function onGlbLoaded() {
    // wedge that fills the Meshy arch's real gap (builder-group space)
    const hw0 = 0.066, y0 = 0.792, hw1 = 0.104, y1 = 1.034;
    const cy = (y0 + y1) / 2, depth = 0.238, zC = -0.004;
    const shape = new THREE.Shape();
    shape.moveTo(-hw0, y0 - cy); shape.lineTo(hw0, y0 - cy); shape.lineTo(hw1, y1 - cy); shape.lineTo(-hw1, y1 - cy); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1 });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
    if (keystone.geometry) keystone.geometry.dispose();
    keystone.geometry = geo;
    keyCenterY = cy; keyDropH = 0.42;
    keyHolder.position.set(0, cy, zC);

    // glowing mortar seams along the two joints (front & back)
    const jdx = hw1 - hw0, jdy = y1 - y0;
    const len = Math.hypot(jdx, jdy) + 0.006;
    const ang = Math.atan2(jdx, jdy);
    const stripGeo = new THREE.BoxGeometry(0.0075, len, 0.004);
    for (const side of [-1, 1]) {
      const mat = new THREE.MeshBasicMaterial({ color: seamColors.marble, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      seamMats.push(mat);
      for (const zf of [1, -1]) {
        const strip = new THREE.Mesh(stripGeo, mat);
        strip.position.set(side * (hw0 + hw1) / 2, cy, zC + zf * (depth / 2 + 0.0025));
        strip.rotation.z = -side * ang;
        fx.add(strip);
        seamStrips.push(strip);
      }
    }
    useStrips = true;
    seam.visible = false;
    glow.position.set(0, 0.93, 0.26);
  }

  let variantId = 'marble';
  let curP = 0;

  function setProgress(p, variant) {
    curP = p;
    if (variant) variantId = variant;
    const mat = mats[variantId] || mats.marble;
    if (keystone.material !== mat) keystone.material = mat;
    const lightHex = lightsFor[variantId] || lightsFor.marble;
    const seamHex = seamColors[variantId] || seamColors.marble;
    glow.color.setHex(lightHex); seamMat.color.setHex(seamHex);
    for (const m of seamMats) m.color.setHex(seamHex);

    const appear = easeOutBack(clamp01(p / 0.3));
    keystone.scale.setScalar(Math.max(0.001, appear));
    const drop = easeOutBounce(clamp01(p / 0.8));
    keyHolder.position.y = keyCenterY + (1 - drop) * keyDropH;
    keystone.rotation.z = (1 - easeInOutCubic(clamp01(p / 0.8))) * 0.22;

    const seamK = easeInOutCubic(clamp01((p - 0.35) / 0.65));
    seamMat.opacity = useStrips ? 0 : seamK * 0.62;
    for (const m of seamMats) m.opacity = seamK * 0.72;
    glow.intensity = easeInOutCubic(p) * (variantId === 'glass' ? 0.26 : variantId === 'bronze' ? 0.26 : 0.2);
  }

  function tick(dt, t) {
    if (curP > 0.98) {
      if (useStrips) {
        const o = 0.55 + 0.2 * Math.sin(t * 2.1);
        for (const m of seamMats) m.opacity = o;
      } else {
        seamMat.opacity = 0.55 + 0.12 * Math.sin(t * 2.1);
      }
    }
  }

  return {
    group, placeholder, fx, center: [0, 0.42, 0], radius: 1.02, glbTargetSize: 1.75,
    setProgress, tick, onGlbLoaded,
  };
}
