// Deck 11 fields other crews, not just a stopwatch. These rivals are station
// habitants in open circuit pods: built from the same parts language as the
// walking crew (suit colour, hi-vis trim, helmet) so they read as people from
// the deck rather than generic opponents. They are computer driven and follow
// the deployed track's gate order.

import * as THREE from '../vendor/three.module.js';
import { clamp, damp } from './util.js';

// Three named crew, each with a suit colour pulled from the station palette
// and a slightly different top speed, so a field has an order to it.
export const RIVAL_ROSTER = [
  { name: 'OKAFOR', suit: 0x2f5d7a, hi: 0x62e6ff, top: 15.0 },
  { name: 'SATO', suit: 0x6b4a2f, hi: 0xffc45a, top: 14.4 },
  { name: 'NANDA', suit: 0x4a3f6b, hi: 0x9dffb0, top: 13.9 },
];

// The names the player will meet in a field of this size.
export function fieldNames(count) {
  return RIVAL_ROSTER.slice(0, clamp(count, 0, RIVAL_ROSTER.length)).map((r) => r.name);
}

// "OKAFOR", "OKAFOR and SATO", "OKAFOR, SATO and NANDA".
export function listNames(names) {
  if (!names || !names.length) return '';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function angleDelta(from, to) {
  return ((to - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
}

export class Rival {
  constructor(def, index) {
    this.def = def;
    this.index = index;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.x = 0;
    this.z = 0;
    this.lane = 0;
    this.heading = 0;
    this.speed = 0;
    this.gate = 1;
    this.lap = 1;
    this.phase = index * 1.7;
    this.track = null;
    this.active = false;
    this.build();
  }

  build() {
    const def = this.def;
    const g = this.body;
    const suit = new THREE.MeshStandardMaterial({ color: def.suit, roughness: 0.8, metalness: 0.08 });
    const hi = new THREE.MeshStandardMaterial({
      color: def.hi, roughness: 0.55, emissive: def.hi, emissiveIntensity: 0.32,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b242c, roughness: 0.85 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa6b1, roughness: 0.45, metalness: 0.6 });
    const tyre = new THREE.MeshStandardMaterial({ color: 0x0f1214, roughness: 0.95 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fd0e8, transparent: true, opacity: 0.28, roughness: 0.15 });

    const add = (mesh, x, y, z) => {
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const bx = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

    // Low pan, hull and nose. Nose points along +Z so the heading angle can be
    // applied straight to the group.
    add(bx(1.5, 0.14, 2.6, dark), 0, 0.34, 0);
    add(bx(1.0, 0.3, 1.5, suit), 0, 0.54, -0.1);
    add(bx(0.82, 0.2, 0.9, suit), 0, 0.52, 0.95);
    add(bx(0.3, 0.07, 0.5, hi), 0, 0.63, 1.24);
    for (const sx of [-1, 1]) add(bx(0.26, 0.22, 0.9, suit), sx * 0.62, 0.52, -0.1);
    // Rear wing on two uprights.
    add(bx(1.3, 0.06, 0.26, hi), 0, 0.94, -1.06);
    for (const sx of [-1, 1]) add(bx(0.06, 0.3, 0.06, steel), sx * 0.5, 0.8, -1.06);
    // Wheels: axle across X, so the cylinders are turned a quarter about Z.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 14), tyre);
        wheel.rotation.z = Math.PI / 2;
        add(wheel, sx * 0.72, 0.32, sz * 0.82);
      }
    }
    // Roll hoop over the driver.
    for (const sx of [-1, 1]) add(bx(0.06, 0.52, 0.06, steel), sx * 0.34, 0.88, -0.52);
    add(bx(0.74, 0.06, 0.08, steel), 0, 1.12, -0.52);

    // The driver: suited torso, hi-vis chest band, arms to the wheel, helmet
    // with a visor. This is what makes the pod read as a crew member's kart.
    add(bx(0.4, 0.46, 0.3, suit), 0, 0.86, -0.2);
    add(bx(0.42, 0.1, 0.32, hi), 0, 0.94, -0.2);
    for (const sx of [-1, 1]) add(bx(0.1, 0.3, 0.1, suit), sx * 0.26, 0.9, 0.0);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), hi);
    add(helmet, 0, 1.19, -0.16);
    add(bx(0.2, 0.09, 0.05, dark), 0, 1.19, -0.01);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), glass);
    add(visor, 0, 1.2, -0.16);

    // Wheel: a torus already faces +Z, which is the driver's eyeline here.
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.028, 6, 16), dark);
    add(rim, 0, 1.0, 0.2);
    for (let i = 0; i < 3; i++) {
      const spoke = bx(0.22, 0.025, 0.025, steel);
      spoke.rotation.z = (i / 3) * Math.PI;
      add(spoke, 0, 1.0, 0.2);
    }
  }

  // Line up behind the player's grid slot, alternating sides so the field is
  // readable from the cockpit.
  deploy(track, parent) {
    this.track = track;
    this.gate = 1;
    this.lap = 1;
    this.speed = 0;
    this.active = false;
    const s = track.start;
    const back = 7.5 + this.index * 6.5;
    const side = (this.index % 2 === 0 ? 1 : -1) * 2.7;
    // The lane is held for the whole run, so the field never converges on the
    // player's start line or drives through the player's machine.
    this.lane = side;
    this.x = s.x - Math.sin(s.heading) * back + Math.cos(s.heading) * side;
    this.z = s.z - Math.cos(s.heading) * back - Math.sin(s.heading) * side;
    this.heading = s.heading;
    if (parent && this.group.parent !== parent) parent.add(this.group);
    this.group.visible = true;
    this.place();
  }

  hide() {
    this.active = false;
    this.group.visible = false;
  }

  start() {
    if (this.group.visible) this.active = true;
  }

  progress() {
    const n = this.track ? this.track.gates.length : 1;
    return (this.lap - 1) * n + this.gate;
  }

  place() {
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.heading;
  }

  update(dt) {
    if (!this.group.visible || !this.track) return;
    this.phase += dt;
    if (!this.active) {
      // Waiting on the grid: engine idle, slight body rock.
      this.body.position.y = Math.sin(this.phase * 3.2) * 0.008;
      this.body.rotation.z = Math.sin(this.phase * 1.4) * 0.01;
      return;
    }
    const gates = this.track.gates;
    const target = gates[this.gate % gates.length];
    const dx = target.x - this.x;
    const dz = target.z - this.z;
    const dist = Math.hypot(dx, dz) || 1;
    // Aim beside the gate centre by the pod's lane, measured across the line
    // of approach.
    // Perpendicular (cos h, -sin h) matches the sign used for the grid slot.
    const ax = target.x + (dz / dist) * this.lane;
    const az = target.z - (dx / dist) * this.lane;
    const want = Math.atan2(ax - this.x, az - this.z);
    const err = angleDelta(this.heading, want);

    // Turn toward the gate, harder at low speed. The cap keeps the pod from
    // snapping around like a turret.
    const turnRate = 2.0 + 1.1 * clamp(this.speed / this.def.top, 0, 1);
    this.heading += clamp(err, -turnRate * dt, turnRate * dt);

    // Brake for corners: the sharper the error, the lower the target speed.
    const corner = clamp(Math.abs(err) / 0.85, 0, 1);
    const targetSpeed = this.def.top * (1 - 0.6 * corner);
    this.speed = damp(this.speed, targetSpeed, 2.4, dt);
    const step = this.speed * dt;
    this.x += Math.sin(this.heading) * step;
    this.z += Math.cos(this.heading) * step;

    if (dist < 9) {
      this.gate += 1;
      if (this.gate >= gates.length) {
        this.gate = 0;
        this.lap += 1;
      }
    }

    // Lean into the corner and bob on the suspension.
    const lean = clamp(-err * 0.35, -0.14, 0.14);
    this.body.rotation.z += (lean - this.body.rotation.z) * Math.min(1, dt * 6);
    this.body.position.y = Math.sin(this.phase * (6 + this.speed * 0.4)) * 0.012;
    this.place();
  }
}
