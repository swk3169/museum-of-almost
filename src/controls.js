// First-person walker + guided exhibit orbit camera ("lean in").
import * as THREE from 'three';
import { clamp, easeInOutSine } from './utils.js';

const EYE = 1.62;

export class Rig {
  constructor(camera) {
    this.camera = camera;
    this.camera.rotation.order = 'YXZ';

    // walking state
    this.walk = { pos: new THREE.Vector3(0, EYE, 9.4), yaw: 0, pitch: 0.02 };
    this.vel = new THREE.Vector2(0, 0);
    this.keys = new Set();
    this.obstacles = [];         // {x, z, r}
    this.boundsRadius = 11.35;

    // orbit state (when leaning into an exhibit)
    this.orbit = null;           // {target, radius, phi, theta, baseTheta, minR, maxR, sway}
    this.look = 'walk';          // 'walk' | 'orbit' | 'locked'
    this.time = 0;
    this.dragging = false;
    this.walkEnabled = true;
  }

  setObstacles(list) { this.obstacles = list; }

  /* ------------------------------ input ------------------------------ */
  onDragStart() { this.dragging = true; }
  onDragEnd() { this.dragging = false; }

  onDrag(dx, dy) {
    if (this.look === 'walk' && this.walkEnabled) {
      this.walk.yaw -= dx * 0.0029;
      this.walk.pitch = clamp(this.walk.pitch - dy * 0.0023, -0.62, 0.72);
    } else if (this.look === 'orbit' && this.orbit) {
      this.orbit.theta -= dx * 0.0042;
      this.orbit.phi = clamp(this.orbit.phi - dy * 0.0032, 0.62, 1.46);
      this.orbit.sway = 0;
      this.orbit.theta = clamp(this.orbit.theta, this.orbit.baseTheta - 1.35, this.orbit.baseTheta + 1.35);
    }
  }

  onWheel(deltaY) {
    if (this.look === 'orbit' && this.orbit) {
      this.orbit.radius = clamp(this.orbit.radius * (1 + deltaY * 0.0011), this.orbit.minR, this.orbit.maxR);
    }
  }

  setKey(code, down) {
    if (down) this.keys.add(code); else this.keys.delete(code);
  }
  clearKeys() { this.keys.clear(); }

  /* ------------------------------ walking ------------------------------ */
  setWalk(x, z, yaw = this.walk.yaw, pitch = this.walk.pitch) {
    this.walk.pos.set(x, EYE, z);
    this.walk.yaw = yaw; this.walk.pitch = pitch;
    this.vel.set(0, 0);
  }

  /** yaw (Euler.y) that makes the camera look from `from` toward `to` on the XZ plane */
  static yawToward(fromX, fromZ, toX, toZ) {
    return Math.atan2(-(toX - fromX), -(toZ - fromZ));
  }

  updateWalk(dt) {
    if (!this.walkEnabled) return;
    const k = this.keys;
    let ix = 0, iz = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) iz += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) iz -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) ix -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) ix += 1;
    const len = Math.hypot(ix, iz) || 1;
    ix /= len; iz /= len;
    const run = k.has('ShiftLeft') || k.has('ShiftRight');
    const speed = run ? 4.4 : 2.75;

    const sin = Math.sin(this.walk.yaw), cos = Math.cos(this.walk.yaw);
    // forward (yaw=0) is -Z; right is +X
    const fx = -sin, fz = -cos;
    const rx = cos, rz = -sin;
    const tx = (fx * iz + rx * ix) * speed;
    const tz = (fz * iz + rz * ix) * speed;

    const accel = 1 - Math.exp(-9 * dt);
    this.vel.x += (tx - this.vel.x) * accel;
    this.vel.y += (tz - this.vel.y) * accel;

    const p = this.walk.pos;
    p.x += this.vel.x * dt;
    p.z += this.vel.y * dt;

    // stay inside the rotunda
    const d = Math.hypot(p.x, p.z);
    if (d > this.boundsRadius) {
      p.x *= this.boundsRadius / d; p.z *= this.boundsRadius / d;
    }
    // push out of plinths
    for (const o of this.obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z;
      const dist = Math.hypot(dx, dz);
      const min = o.r + 0.42;
      if (dist < min && dist > 1e-5) {
        p.x = o.x + (dx / dist) * min;
        p.z = o.z + (dz / dist) * min;
      }
    }
    p.y = EYE;
    this._applyWalkCamera();
  }

  _applyWalkCamera() {
    const c = this.camera;
    c.position.copy(this.walk.pos);
    c.rotation.set(this.walk.pitch, this.walk.yaw, 0, 'YXZ');
  }

  /* ------------------------------ orbit ------------------------------ */
  /** begin orbiting around `target` starting from camera position `fromPos` */
  enterOrbit(target, fromPos, { minR = 1.5, maxR = 4.0, yawShift = 0 } = {}) {
    const off = new THREE.Vector3().subVectors(fromPos, target);
    const radius = off.length();
    const phi = Math.acos(clamp(off.y / radius, -1, 1));
    const theta = Math.atan2(off.x, off.z);
    this.orbit = {
      target: target.clone(),
      radius, phi, theta, baseTheta: theta,
      minR: Math.min(minR, radius * 0.7), maxR: Math.max(maxR, radius * 1.5),
      sway: 0, basePhi: phi, baseRadius: radius, yawShift,
    };
    this.look = 'orbit';
  }

  exitOrbit() { this.orbit = null; this.look = 'walk'; }

  updateOrbit(dt) {
    if (!this.orbit) return;
    this.orbit.sway = Math.min(1, this.orbit.sway + dt * 0.4);
    const o = this.orbit;
    const swayT = Math.sin(this.time * 0.24) * 0.035 * o.sway;
    const swayP = Math.sin(this.time * 0.19 + 1.3) * 0.018 * o.sway;
    const th = o.theta + swayT;
    const ph = clamp(o.phi + swayP, 0.5, 1.5);
    const sp = Math.sin(ph), cp = Math.cos(ph);
    this.camera.position.set(
      o.target.x + o.radius * sp * Math.sin(th),
      o.target.y + o.radius * cp,
      o.target.z + o.radius * sp * Math.cos(th)
    );
    this.camera.lookAt(o.target);
    // compositional offset: in focus the plaque sits on the right, so the subject
    // is shifted a touch to the left of the frame (desktop only)
    if (o.yawShift) this.camera.rotateY(o.yawShift);
  }

  update(dt) {
    this.time += dt;
    if (this.look === 'walk') this.updateWalk(dt);
    else if (this.look === 'orbit') this.updateOrbit(dt);
  }

  /** camera pose for a lookAt interpolation tween target */
  static quatLookingAt(fromPos, lookAt) {
    const m = new THREE.Matrix4().lookAt(fromPos, lookAt, new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }
}

export { EYE, easeInOutSine };
