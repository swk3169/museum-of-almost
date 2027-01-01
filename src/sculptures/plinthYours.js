// 07 — THE THING YOU ALMOST DID
// An empty plinth at the centre of the rotunda, with a bronze plaque for one line
// that only the visitor can supply. Stored locally; engraved into the Wall of Almosts.
import * as THREE from 'three';
import { canvasTexture, radialTexture, clamp01 } from '../utils.js';

export function createEmptyPlinth(def) {
  const group = new THREE.Group();
  const placeholder = new THREE.Group();
  const fx = new THREE.Group();
  group.add(placeholder, fx);

  const W = 1024, H = 716;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  function wrap(g, text, maxWidth) {
    const words = text.split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (g.measureText(t).width > maxWidth && cur) { lines.push(cur); cur = w; } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function draw(line) {
    const g = canvas.getContext('2d');
    // bronze plate
    const grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#2f2316'); grd.addColorStop(0.45, '#1e160d'); grd.addColorStop(1, '#2a2013');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    // brushed streaks
    for (let i = 0; i < 140; i++) {
      g.strokeStyle = `rgba(226,178,102,${0.02 + (i % 5) * 0.008})`;
      g.beginPath(); const y = (i / 140) * H; g.moveTo(0, y); g.lineTo(W, y + 3); g.stroke();
    }
    g.strokeStyle = 'rgba(226,178,102,0.75)'; g.lineWidth = 4; g.strokeRect(26, 26, W - 52, H - 52);
    g.strokeStyle = 'rgba(226,178,102,0.3)'; g.lineWidth = 1.5; g.strokeRect(40, 40, W - 80, H - 80);

    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#e2b266'; g.font = '600 34px Georgia, serif';
    g.fillText('T H E   T H I N G   Y O U   A L M O S T   D I D', W / 2, 128);
    g.fillStyle = 'rgba(226,178,102,0.55)'; g.fillRect(W / 2 - 120, 170, 240, 2);

    if (line && line.trim()) {
      g.fillStyle = '#f4dfb6'; g.font = 'italic 400 68px Georgia, "Times New Roman", serif';
      const lines = wrap(g, '“' + line.trim() + '”', W - 220).slice(0, 3);
      const startY = H / 2 - (lines.length - 1) * 42;
      lines.forEach((ln, i) => g.fillText(ln, W / 2, startY + i * 88));
      g.fillStyle = 'rgba(226,178,102,0.85)'; g.font = '400 24px Georgia, serif';
      g.fillText('— almost, by you', W / 2, H - 118);
    } else {
      g.fillStyle = 'rgba(233,214,183,0.5)'; g.font = 'italic 400 54px Georgia, "Times New Roman", serif';
      g.fillText('— this plate is still waiting —', W / 2, H / 2 - 6);
      g.fillStyle = 'rgba(226,178,102,0.55)'; g.font = '400 25px Georgia, serif';
      g.fillText('write the thing you almost did, and it will be engraved here', W / 2, H / 2 + 74);
    }
    g.fillStyle = 'rgba(148,138,122,0.7)'; g.font = '400 20px Georgia, serif';
    g.fillText('ENGRAVED BY A VISITOR  ·  KEPT ONLY ON THIS SCREEN', W / 2, H - 62);
    tex.needsUpdate = true;
  }
  draw('');

  /* ---------- lectern plaque ---------- */
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 0.2, 0.04);
  plaqueGroup.rotation.x = -0.78;

  const bronzeBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.435, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x4b3820, roughness: 0.42, metalness: 0.88, emissive: 0x201408, emissiveIntensity: 0.35, envMapIntensity: 1.3 })
  );
  bronzeBack.position.z = -0.017;
  bronzeBack.castShadow = true; bronzeBack.receiveShadow = true;
  plaqueGroup.add(bronzeBack);

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.6, 0.42),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.46, metalness: 0.62, emissive: 0x1c1206, emissiveIntensity: 0.22, envMapIntensity: 0.8 })
  );
  face.position.z = 0.0;
  plaqueGroup.add(face);
  fx.add(plaqueGroup);

  // a stand so the plaque is not floating
  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: 0x2c2823, roughness: 0.6, metalness: 0.4 }));
  stem.position.set(0, 0.06, 0.02);
  stem.castShadow = true;
  fx.add(stem);

  // faint column of light above the empty plate — brightens once a line is engraved
  const beamTex = radialTexture(64, [[0, 'rgba(255,220,160,1)'], [0.5, 'rgba(255,200,120,0.35)'], [1, 'rgba(255,190,100,0)']]);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.13, 0.85, 20, 1, true), beamMat);
  beam.position.y = 0.66;
  beam.renderOrder = 5;
  fx.add(beam);

  const glow = new THREE.PointLight(0xffca80, 0.08, 3.5, 1.0);
  glow.position.set(0, 0.45, 0.25);
  fx.add(glow);

  let hasLine = false;
  let pulse = 0;

  function setLine(text) {
    hasLine = !!(text && text.trim());
    draw(text || '');
    beamMat.opacity = hasLine ? 0.12 : 0.045;
    glow.intensity = hasLine ? 0.3 : 0.08;
  }

  function setProgress(p, variant) { pulse = clamp01(p); }
  function tick(dt, t) {
    beamMat.opacity = (hasLine ? 0.115 : 0.045) + Math.sin(t * 1.4) * 0.012;
    beam.rotation.y = t * 0.15;
    glow.intensity = (hasLine ? 0.3 : 0.08) + Math.sin(t * 1.9) * 0.02;
  }

  return { group, placeholder, fx, center: [0, 0.32, 0], radius: 0.6, glbTargetSize: 0.9, setLine, setProgress, tick };
}
