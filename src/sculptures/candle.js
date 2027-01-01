// 03 — THE CANDLE THAT ALMOST LIT
// A brass candlestick whose wick stops three centimetres short of a flame.
// Completion: the flame catches — warm amber, or a cold blue.
import * as THREE from 'three';
import { canvasTexture, radialTexture, clamp01, easeOutCubic, easeOutBack, easeInOutCubic } from '../utils.js';

export function createCandle(def) {
  const group = new THREE.Group();
  const placeholder = new THREE.Group();
  const fx = new THREE.Group();
  group.add(placeholder, fx);

  /* ---------- brass candlestick (LatheGeometry) ---------- */
  const profile = [
    [0.0, 0.0], [0.17, 0.0], [0.175, 0.022], [0.115, 0.055], [0.062, 0.09], [0.036, 0.135],
    [0.052, 0.175], [0.03, 0.235], [0.028, 0.35], [0.05, 0.372], [0.03, 0.41],
    [0.075, 0.45], [0.088, 0.47], [0.082, 0.49], [0.0, 0.49],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const brass = new THREE.MeshStandardMaterial({ color: 0x9c7a44, metalness: 0.92, roughness: 0.32, envMapIntensity: 1.5 });
  const stick = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), brass);
  stick.castShadow = true; stick.receiveShadow = true;
  placeholder.add(stick);

  // wax candle — slightly irregular, with a melted rim
  const wax = new THREE.MeshPhysicalMaterial({ color: 0xdccfb6, roughness: 0.56, metalness: 0.0, clearcoat: 0.22, clearcoatRoughness: 0.5, sheen: 0.2, sheenColor: 0xfff4e0, envMapIntensity: 0.4 });
  const waxBody = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.08, 0.31, 32, 4, false), wax);
  waxBody.position.y = 0.49 + 0.155;
  waxBody.castShadow = true; waxBody.receiveShadow = true;
  placeholder.add(waxBody);
  // a couple of drips
  const dripMat = wax.clone();
  for (const [ang, len] of [[0.6, 0.11], [2.5, 0.08], [4.4, 0.13]]) {
    const drip = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, len, 4, 8), dripMat);
    drip.position.set(Math.cos(ang) * 0.082, 0.80 - len * 0.5, Math.sin(ang) * 0.082);
    drip.castShadow = true;
    placeholder.add(drip);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 8, 32), wax);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.8;
  placeholder.add(rim);

  // wick (FX layer — always visible; anchors the flame on the Meshy wax top, whose surface sits at y ≈ 0.787 centre / 0.798 rim)
  const wickMat = new THREE.MeshStandardMaterial({ color: 0x2f251d, roughness: 0.9 });
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0048, 0.058, 8), wickMat);
  wick.position.set(0.009, 0.81, 0.001);
  wick.rotation.z = -0.2;
  wick.castShadow = false;
  fx.add(wick);
  // ember tip (lights up when the flame catches)
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff9a3c, toneMapped: false, transparent: true, opacity: 0 });
  const ember = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), emberMat);
  ember.position.set(0.0148, 0.837, 0.001);
  fx.add(ember);

  /* ---------- flame (shader lathe) ---------- */
  const flamePoints = [[0.0, 0.0], [0.02, 0.012], [0.038, 0.04], [0.045, 0.075], [0.034, 0.115], [0.016, 0.155], [0.0, 0.19]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const flameGeo = new THREE.LatheGeometry(flamePoints, 28);
  const flameUniforms = {
    uColorCore: { value: new THREE.Color(0xfff3c4) },
    uColorEdge: { value: new THREE.Color(0xff9a3c) },
    uOpacity: { value: 0 },
    uTime: { value: 0 },
  };
  const flameMat = new THREE.ShaderMaterial({
    uniforms: flameUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColorCore, uColorEdge; uniform float uOpacity, uTime;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float core = pow(clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 1.6);
        float along = pow(1.0 - vUv.y, 1.35);
        float flick = 0.82 + 0.18 * sin(vUv.x * 22.0 + uTime * 11.0) * sin(uTime * 7.0 + vUv.y * 9.0);
        float a = uOpacity * (0.25 + 0.75 * core) * along * flick;
        vec3 col = mix(uColorEdge, uColorCore, clamp(core * along * 1.5, 0.0, 1.0));
        gl_FragColor = vec4(col * a, a);
      }`,
  });
  const flame = new THREE.Mesh(flameGeo, flameMat);
  flame.position.set(0.012, 0.827, 0.001);
  fx.add(flame);

  const coreMat = flameMat.clone();
  coreMat.uniforms = {
    uColorCore: { value: new THREE.Color(0xffffff) },
    uColorEdge: { value: new THREE.Color(0xffe2a8) },
    uOpacity: { value: 0 }, uTime: flameUniforms.uTime,
  };
  const flameCore = new THREE.Mesh(flameGeo, coreMat);
  flameCore.scale.set(0.55, 0.62, 0.55);
  flameCore.position.copy(flame.position);
  fx.add(flameCore);

  // soft halo sprite
  const haloTex = radialTexture(128, [[0, 'rgba(255,220,160,0.9)'], [0.35, 'rgba(255,170,90,0.35)'], [1, 'rgba(255,140,60,0)']]);
  const haloMat = new THREE.SpriteMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(0.36, 0.36, 1);
  halo.position.set(0.012, 0.9, 0.001);
  fx.add(halo);

  const light = new THREE.PointLight(0xffa64d, 0, 6.0, 1.0);
  light.position.set(0.012, 0.9, 0.02);
  fx.add(light);

  const VARIANTS = {
    warm: { core: 0xfff3c4, edge: 0xff9a3c, light: 0xffa64d, halo: 0xffc27a, intensity: 0.34, ember: 0xff8a2a },
    azure: { core: 0xeaf7ff, edge: 0x4a8dff, light: 0x6fb0ff, halo: 0x8fc4ff, intensity: 0.28, ember: 0x7fc0ff },
  };
  let variantId = 'warm';
  let curP = 0;

  function setProgress(p, variant) {
    curP = p;
    if (variant) variantId = variant;
    const V = VARIANTS[variantId] || VARIANTS.warm;
    flameUniforms.uColorCore.value.setHex(V.core);
    flameUniforms.uColorEdge.value.setHex(V.edge);
    coreMat.uniforms.uColorEdge.value.setHex(V.core);
    haloMat.color.setHex(V.halo);
    light.color.setHex(V.light);
    emberMat.color.setHex(V.ember);

    const e = easeOutCubic(p);
    const pop = easeOutBack(clamp01(p / 0.45));
    flame.scale.set(0.25 + 0.75 * pop, 0.12 + 0.88 * pop, 0.25 + 0.75 * pop);
    flameCore.scale.set(0.55 * (0.25 + 0.75 * pop), 0.62 * (0.12 + 0.88 * pop), 0.55 * (0.25 + 0.75 * pop));
    flameUniforms.uOpacity.value = e * 1.05;
    coreMat.uniforms.uOpacity.value = e * 0.95;
    haloMat.opacity = e * 0.42;
    halo.scale.setScalar(0.22 + 0.18 * pop);
    emberMat.opacity = e;
    light.intensity = V.intensity * e;
    wickMat.emissive = wickMat.emissive || new THREE.Color();
    wickMat.emissive.setHex(V.ember);
    wickMat.emissiveIntensity = e * 0.8;
    light.position.y = 0.9;
  }

  function tick(dt, t) {
    flameUniforms.uTime.value = t;
    if (curP > 0.04) {
      const k = curP;
      flame.scale.x = (0.25 + 0.75 * k) * (1 + 0.05 * Math.sin(t * 19.0) + 0.03 * Math.sin(t * 31.0 + 1.2));
      flame.scale.z = flame.scale.x;
      flame.scale.y = (0.12 + 0.88 * k) * (1 + 0.07 * Math.sin(t * 13.0 + 0.5) + 0.03 * Math.sin(t * 29.0));
      flame.rotation.z = 0.07 * Math.sin(t * 8.2) * k;
      flameCore.rotation.z = flame.rotation.z;
      light.intensity = (VARIANTS[variantId] || VARIANTS.warm).intensity * k * (0.86 + 0.10 * Math.sin(t * 21.0) + 0.04 * Math.sin(t * 47.0));
      halo.material.opacity = (0.32 + 0.08 * Math.sin(t * 17.0)) * k;
    }
  }

  return {
    group, placeholder, fx, center: [0, 0.5, 0], radius: 0.5, glbTargetSize: 0.95,
    setProgress, tick,
  };
}
