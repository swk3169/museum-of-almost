// Builds the seven plinths (6 exhibits + the visitor's empty one), their spotlights,
// their procedural sculptures, and owns the state machine of "almost ↔ complete".
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BUILDERS } from './sculptures/index.js';
import { PLINTH_TOP_Y } from './hall.js';
import { clamp01, easeInOutCubic, smoothstep } from './utils.js';

const EYE = 1.58;

export function createExhibits({ scene, data, hall, state, audio, tweens, onChange }) {
  const list = [];
  const byId = {};
  const defer = (fn) => { queueMicrotask(fn); };

  for (let i = 0; i < data.exhibits.length; i++) {
    const def = data.exhibits[i];
    const isYours = def.kind === 'yours';

    // world position from polar definition
    const ang = (def.angleDeg * Math.PI) / 180;
    const px = Math.cos(ang) * def.radius;
    const pz = Math.sin(ang) * def.radius;

    const plinth = hall.buildPlinth(def);
    plinth.group.position.set(px, 0, pz);
    // face the centre (for the centre plinth: face the entrance, +Z)
    let faceDir;
    if (def.radius > 0.01) {
      faceDir = new THREE.Vector2(-px, -pz).normalize();
      plinth.group.rotation.y = Math.atan2(faceDir.x, faceDir.y);
    } else {
      faceDir = new THREE.Vector2(0, 1);
      plinth.group.rotation.y = 0;
    }
    scene.add(plinth.group);

    const builder = BUILDERS[def.sculpture.builder](def);
    builder.group.position.y = PLINTH_TOP_Y;
    plinth.group.add(builder.group);

    // spotlight from the dark ceiling
    const spot = hall.makeSpot();
    spot.position.set(px, 6.35, pz);
    spot.target.position.set(px, PLINTH_TOP_Y + (def.focus ? def.focus.height : 0.4), pz);
    scene.add(spot); scene.add(spot.target);

    const focusHeight = def.focus ? def.focus.height : 0.4;
    const distance = def.focus ? def.focus.distance : 2.3;
    const target = new THREE.Vector3(px, PLINTH_TOP_Y + focusHeight, pz);
    const standPos = new THREE.Vector3(px + faceDir.x * distance, EYE, pz + faceDir.y * distance);

    const ex = {
      def, index: i, id: def.id, kind: def.kind || 'exhibit',
      plinth, builder, spot, target, standPos,
      status: 'almost',            // 'almost' | 'left' | 'complete'
      variant: null, lastVariant: null, progress: 0,
      baseSpotColor: new THREE.Color(0xfff0da), baseSpotIntensity: 27,
      variantLight: new THREE.Color(0xfff0da), variantSwatch: new THREE.Color(def.accent || '#e2b266'),
      accentColor: new THREE.Color(def.accent || '#e2b266'),
      progressTween: null,
      glbLoaded: false,
    };
    // gentle per-exhibit spot tuning
    ex.baseSpotIntensity = isYours ? 26 : 27;
    spot.color.copy(ex.baseSpotColor);
    spot.intensity = ex.baseSpotIntensity;

    // helpers bound to this exhibit
    ex.variantById = (vid) => def.variants.find((v) => v.id === vid) || null;

    ex._applyChoiceVisual = (choice) => {
      if (!choice) {
        ex.status = 'almost'; ex.variant = null; ex.progress = 0;
        return;
      }
      if (choice.status === 'complete' && ex.variantById(choice.variant)) {
        const v = ex.variantById(choice.variant);
        ex.status = 'complete'; ex.variant = choice.variant; ex.lastVariant = choice.variant;
        ex.variantLight.set(v.light); ex.variantSwatch.set(v.swatch);
        ex.progress = 1;
      } else {
        ex.status = 'left'; ex.variant = null; ex.progress = 0;
      }
    };

    ex.complete = (variantId, { instant = false, silent = false } = {}) => {
      if (isYours) return false;
      const v = ex.variantById(variantId) || def.variants[0];
      if (!v) return false;
      if (ex.progressTween) { ex.progressTween.cancel(); ex.progressTween = null; }
      ex.status = 'complete'; ex.variant = v.id; ex.lastVariant = v.id;
      ex.variantLight.set(v.light); ex.variantSwatch.set(v.swatch);
      state.setChoice(ex.id, { status: 'complete', variant: v.id });
      if (instant) {
        ex.progress = 1;
      } else {
        const from = ex.progress;
        ex.progressTween = tweens.add({
          from, to: 1, dur: 1.2 + 2.2 * (1 - from), ease: easeInOutCubic,
          onUpdate: (val) => { ex.progress = val; },
          onDone: () => { ex.progress = 1; ex.progressTween = null; },
        });
      }
      if (!silent) {
        const kind = ['gilt', 'kintsugi', 'bronze'].includes(v.id) ? 'gold' : v.id === 'glass' ? 'glass' : 'warm';
        audio.chime((def.audio && def.audio.note) || 440, kind);
        if (v.id === 'kintsugi' || v.id === 'gilt') setTimeout(() => audio.chime(((def.audio && def.audio.note) || 440) * 1.5, 'gold'), 420);
      }
      onChange && onChange(ex, 'complete');
      return true;
    };

    ex.uncomplete = ({ silent = false } = {}) => {
      if (isYours) return;
      if (ex.progressTween) { ex.progressTween.cancel(); ex.progressTween = null; }
      ex.status = 'almost'; ex.variant = null;
      state.setChoice(ex.id, null);
      ex.progressTween = tweens.add({
        from: ex.progress, to: 0, dur: 1.4, ease: easeInOutCubic,
        onUpdate: (val) => { ex.progress = val; },
        onDone: () => { ex.progress = 0; ex.progressTween = null; ex.lastVariant = null; },
      });
      if (!silent) audio.almost((def.audio && def.audio.note) || 300);
      onChange && onChange(ex, 'uncomplete');
    };

    ex.keepAlmost = ({ silent = true } = {}) => {
      if (isYours) return;
      // "Keep it almost" records a quiet mark on the plaque; if it was complete, it returns to almost.
      if (ex.status === 'complete') {
        ex.uncomplete({ silent: true });
      }
      ex.status = 'left';
      state.setChoice(ex.id, { status: 'almost' });
      if (!silent) audio.almost((def.audio && def.audio.note) ? def.audio.note * 0.5 : 220);
      onChange && onChange(ex, 'left');
    };

    // restore saved choice
    ex._applyChoiceVisual(state.getChoice(ex.id));

    list.push(ex); byId[ex.id] = ex;
  }

  /* ---------- GLB slot loading (Meshy hero sculptures) ---------- */
  function loadGlbSlot(ex) {
    const s = ex.def.sculpture || {};
    if (!s.glb) return;
    const loader = new GLTFLoader();
    loader.load(
      s.glb,
      (gltf) => {
        try {
          const obj = gltf.scene || gltf.scenes[0];
          const b = new THREE.Box3().setFromObject(obj);
          const size = b.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const target = ex.builder.glbTargetSize || 1.0;
          const sc = (s.glbScale || 1) * (target / maxDim);
          obj.scale.setScalar(sc);
          obj.rotation.y = THREE.MathUtils.degToRad(s.glbYawDeg || 0);
          obj.updateMatrixWorld(true);
          const b2 = new THREE.Box3().setFromObject(obj);
          const c = b2.getCenter(new THREE.Vector3());
          obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= b2.min.y;
          // Meshy 6 Lite ships geometry only (no NORMAL accessor → GLTFLoader falls back to flat shading,
          // which made the sculpts read as faceted polygons). Smooth vertex normals + a per-exhibit matte
          // plaster / paper / porcelain study material keep the ridges and shading readable.
          const pc = s.plaster || {};
          const plaster = new THREE.MeshStandardMaterial({
            color: new THREE.Color(pc.color || '#dcd6c9'),
            roughness: pc.roughness ?? 0.88,
            metalness: pc.metalness ?? 0.0,
            envMapIntensity: pc.envMapIntensity ?? 0.3,
          });
          obj.traverse((o) => {
            if (o.isMesh) {
              const g = o.geometry;
              if (g && !g.attributes.normal) g.computeVertexNormals();
              o.castShadow = true; o.receiveShadow = true;
              if (!s.glbKeepMaterials) o.material = plaster;
            }
          });
          ex.builder.placeholder.visible = false;
          obj.updateMatrixWorld(true);
          // box in builder-group space (obj is still parentless here)
          const b3 = new THREE.Box3().setFromObject(obj);
          ex.builder.group.add(obj);
          ex.glbLoaded = true;
          // let the exhibit align its "last piece" FX to the real Meshy silhouette (coords in builder-group space)
          if (ex.builder.onGlbLoaded) {
            ex.builder.group.updateMatrixWorld(true);
            ex.builder.onGlbLoaded({ obj, box: b3, size: b3.getSize(new THREE.Vector3()) });
          }
          console.info('[museum] Meshy GLB loaded into slot:', s.glb);
        } catch (e) {
          console.warn('[museum] GLB loaded but could not be normalised; procedural study kept.', e);
        }
      },
      undefined,
      () => { console.warn('[museum] GLB slot empty — procedural plaster study in use:', s.glb); }
    );
  }
  list.forEach(loadGlbSlot);

  /* ---------- visitor's line on the 7th plinth ---------- */
  const yours = byId['yours'];
  if (yours && yours.builder.setLine) yours.builder.setLine(state.myLine);
  function engrave(text) {
    const line = String(text || '').trim().slice(0, 90);
    state.setMyLine(line);
    if (line) { state.addWallLine(line); hall.refreshWallText(state.wallLines); }
    if (yours && yours.builder.setLine) yours.builder.setLine(line);
    if (line) audio.engrave();
    onChange && onChange(yours, 'engrave');
    return line;
  }

  /* ---------- per-frame update ---------- */
  const tmpColor = new THREE.Color();
  function update(dt, t) {
    for (const ex of list) {
      const k = easeInOutCubic(clamp01(ex.progress));
      ex.builder.setProgress(ex.progress, ex.lastVariant || undefined);
      ex.builder.tick(dt, t, ex);

      // spotlight follows the completion — warmer, a touch brighter
      ex.spot.color.copy(ex.baseSpotColor).lerp(ex.variantLight, k);
      ex.spot.intensity = ex.baseSpotIntensity * (1 + (ex.kind === 'yours' ? 0.2 : 0.24) * k);

      // plinth edge light
      tmpColor.copy(ex.accentColor).multiplyScalar(0.5);
      ex.plinth.edgeMat.color.copy(tmpColor).lerp(ex.variantSwatch, k);
      if (ex.status === 'left') ex.plinth.edgeMat.opacity = 0.22;
      else ex.plinth.edgeMat.opacity = 0.32 + 0.62 * k + (ex.kind === 'yours' ? 0.25 : 0);
    }
  }

  return { list, byId, update, engrave, yours };
}
