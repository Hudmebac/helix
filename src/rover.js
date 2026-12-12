// A deck rover: the only vehicle on this level, and it fits down the promenade.

import * as THREE from '../vendor/three.module.js';
import { clamp, damp } from './util.js';
import { DECK } from './world.js';

const BODY = new THREE.MeshStandardMaterial({ color: 0x8a9299, roughness: 0.55, metalness: 0.55 });
const DARK = new THREE.MeshStandardMaterial({ color: 0x22282e, roughness: 0.8, metalness: 0.3 });
const ORANGE = new THREE.MeshStandardMaterial({ color: 0xd97a2b, roughness: 0.6, metalness: 0.2, emissive: 0x2a1204, emissiveIntensity: 0.5 });
const TYRE = new THREE.MeshStandardMaterial({ color: 0x0f1214, roughness: 0.95 });
const HUB = new THREE.MeshStandardMaterial({ color: 0x9aa6b1, roughness: 0.4, metalness: 0.8 });
const LAMP = new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xfff0c8, emissiveIntensity: 2.2 });
const FRAME = new THREE.MeshStandardMaterial({ color: 0x2e363c, roughness: 0.55, metalness: 0.7 });
const COIL = new THREE.MeshStandardMaterial({ color: 0xd9a23c, roughness: 0.45, metalness: 0.65 });
const GLASS = new THREE.MeshStandardMaterial({ color: 0x9fd0e8, transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0.2, side: THREE.DoubleSide });
const TAIL = new THREE.MeshStandardMaterial({ color: 0x3a0d08, emissive: 0xff3b2a, emissiveIntensity: 1.2 });

function partBox(w, h, d, mat, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// Separating-axis test for the chassis against one deck collider. Returns the
// shortest push that would free the chassis, or null when they do not overlap.
// The old nine corner samples left gaps wide enough for a gantry post or a
// ladder corner to slip inside the footprint, which wedged the rover with
// every forward and reverse move rejected.
function pushVector(x, z, halfLength, halfWidth, heading, c) {
  const h = c.h === undefined ? 2 : c.h;
  const base = c.base || 0;
  if (0.12 > base + h) return null;
  if (1.72 < base) return null;
  const chw = (c.w || c.width) / 2;
  const chd = (c.d || c.depth) / 2;
  if (!(chw > 0) || !(chd > 0)) return null;
  const rot = c.rot || 0;
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  const rx = Math.cos(heading);
  const rz = -Math.sin(heading);
  const ux = Math.cos(rot);
  const uz = Math.sin(rot);
  const vx = -Math.sin(rot);
  const vz = Math.cos(rot);
  const dx = c.x - x;
  const dz = c.z - z;
  let best = null;
  let bestDepth = Infinity;
  for (const [nx, nz] of [[fx, fz], [rx, rz], [ux, uz], [vx, vz]]) {
    const dist = Math.abs(dx * nx + dz * nz);
    const ra = halfLength * Math.abs(fx * nx + fz * nz) + halfWidth * Math.abs(rx * nx + rz * nz);
    const rb = chw * Math.abs(ux * nx + uz * nz) + chd * Math.abs(vx * nx + vz * nz);
    const depth = ra + rb - dist;
    if (depth <= 0) return null;
    if (depth < bestDepth) {
      bestDepth = depth;
      const side = dx * nx + dz * nz >= 0 ? -1 : 1;
      best = { x: nx * side, z: nz * side };
    }
  }
  return { x: best.x * (bestDepth + 0.02), z: best.z * (bestDepth + 0.02) };
}

export class Rover {
  constructor(game, start, opts = {}) {
    this.game = game;
    this.x = start.x;
    this.z = start.z;
    this.heading = start.heading;
    this.speed = 0;
    this.occupied = false;
    this.w = 2.7;
    this.d = 1.7;
    this.bump = 0;
    this.prevSpeed = 0;
    this.steerAmount = 0;
    this.area = opts.area || 'promenade';
    this.bounds = opts.bounds || DECK;
    this.spec = opts.spec || { id: 'utility', name: 'M-3 Utility', maxSpeed: 13, accel: 9, steer: 1.9 };

    this.group = new THREE.Group();
    this.build();
    this.applySpec();
    this.place();
    (opts.parent || game.scene.scene).add(this.group);
    if (opts.visible === false) this.group.visible = false;
  }

  applySpec() {
    const spec = this.spec || {};
    if (spec.scale) this.group.scale.setScalar(spec.scale);
    const body = new THREE.MeshStandardMaterial({ color: spec.color ?? 0x8a9299, roughness: 0.55, metalness: 0.55 });
    const accent = new THREE.MeshStandardMaterial({
      color: spec.accent ?? 0xd97a2b, roughness: 0.6, metalness: 0.2,
      emissive: spec.accent ? spec.accent : 0x2a1204, emissiveIntensity: 0.35,
    });
    const frame = new THREE.MeshStandardMaterial({ color: spec.frame ?? 0x2e363c, roughness: 0.55, metalness: 0.7 });
    const map = new Map([[BODY, body], [ORANGE, accent], [FRAME, frame]]);
    this.group.traverse((o) => {
      if (o.isMesh && map.has(o.material)) o.material = map.get(o.material);
    });

    // Each machine gets a recognisable silhouette without rebuilding the
    // whole rover. The sprint car gets a rear wing and side pods; the hauler
    // gets a roof rack and a reinforced rear cargo frame.
    if (spec.kit === 'sprint' && this.chassis) {
      this.chassis.add(partBox(0.46, 0.1, 2.0, accent, -1.7, 1.92, 0));
      for (const s of [-1, 1]) {
        this.chassis.add(partBox(0.12, 0.42, 0.12, frame, -1.65, 1.68, s * 0.72));
        this.chassis.add(partBox(0.86, 0.18, 0.28, body, 0.15, 0.93, s * 0.84));
      }
      this.chassis.add(partBox(0.32, 0.06, 1.35, accent, 1.9, 0.64, 0));
    } else if (spec.kit === 'haul' && this.chassis) {
      this.chassis.add(partBox(1.5, 0.16, 1.8, frame, -0.45, 1.94, 0));
      for (const s of [-1, 1]) this.chassis.add(partBox(0.08, 0.42, 0.08, accent, -1.1, 1.74, s * 0.72));
      this.chassis.add(partBox(0.72, 0.5, 1.0, body, -1.92, 1.12, 0));
    }
  }

  build() {
    // The body is modelled nose-along +X while heading uses +Z. Keep the pose
    // group for heading/position and put the whole rig 90° inside it so the
    // nose, headlights and wheels all agree with the direction of travel.
    const g = new THREE.Group();
    g.rotation.y = -Math.PI / 2;
    this.group.add(g);
    this.rig = g;
    const chassis = new THREE.Group();
    this.chassis = chassis;
    g.add(chassis);
    const add = (mesh, x = 0, y = 0, z = 0, ry = 0) => {
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      chassis.add(mesh);
      return mesh;
    };
    const bx = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

    // ladder frame, skid plates and machine deck
    for (const sz of [-0.46, 0.46]) add(bx(2.85, 0.14, 0.13, FRAME), 0, 0.47, sz);
    for (const x of [-1.15, -0.35, 0.45, 1.2]) add(bx(0.14, 0.12, 1.15, FRAME), x, 0.48, 0);
    add(bx(this.w, 0.2, this.d, DARK), 0, 0.62, 0);
    add(bx(this.w - 0.28, 0.12, this.d - 0.24, BODY), 0, 0.76, 0);
    add(bx(0.5, 0.08, 1.35, FRAME), -0.3, 0.84, 0);
    add(bx(0.9, 0.05, this.d - 0.5, ORANGE), 0.72, 0.85, 0);

    // nose: bumper, grille, tow eyes
    add(bx(0.5, 0.3, this.d - 0.25, BODY), 1.48, 0.7, 0);
    add(bx(0.16, 0.24, this.d, FRAME), 1.82, 0.62, 0);
    add(bx(0.06, 0.16, 0.42, ORANGE), 1.9, 0.64, 0);
    for (const sz of [-0.62, 0.62]) {
      add(bx(0.08, 0.1, 0.14, FRAME), 1.9, 0.47, sz);
      add(bx(0.62, 0.12, 0.36, BODY), 0.98, 0.85, sz * 0.95); // fender
    }
    // rear cargo bed with clamps and a strapped pallet
    add(bx(0.22, 0.34, this.d, DARK), -1.49, 0.72, 0);
    add(bx(0.86, 0.08, 1.26, FRAME), -1.93, 0.84, 0);
    add(bx(0.64, 0.3, 0.94, new THREE.MeshStandardMaterial({ color: 0x6a6155, roughness: 0.9 })), -1.93, 1.03, 0);
    for (const sz of [-0.35, 0.35]) add(bx(0.74, 0.06, 0.1, ORANGE), -1.93, 1.2, sz);
    for (const sz of [-0.52, 0.52]) {
      add(bx(0.12, 0.34, 0.1, FRAME), -1.55, 0.98, sz);
      add(bx(0.26, 0.06, 0.14, ORANGE), -1.48, 1.15, sz);
    }
    // tow hitch and exhaust stack
    add(bx(0.3, 0.12, 0.16, FRAME), -1.55, 0.42, 0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.72, 8), FRAME)).position.set(-1.18, 1.15, 0.66);
    add(bx(0.12, 0.05, 0.12, DARK)).position.set(-1.18, 1.52, 0.66);

    // roll cage, seat and dash
    for (const s of [-1, 1]) {
      add(bx(0.08, 1.0, 0.08, FRAME), 0.55, 1.3, s * (this.d / 2 - 0.16));
      add(bx(0.08, 1.0, 0.08, FRAME), -0.55, 1.3, s * (this.d / 2 - 0.16));
      add(bx(1.2, 0.08, 0.08, FRAME), 0, 1.78, s * (this.d / 2 - 0.16));
    }
    add(bx(0.08, 0.08, this.d - 0.2, FRAME), 0.55, 1.78, 0);
    add(bx(0.08, 0.08, this.d - 0.2, FRAME), -0.55, 1.78, 0);
    add(bx(0.62, 0.12, 0.62, DARK), 0, 0.96, 0);
    add(bx(0.62, 0.58, 0.14, DARK), 0, 1.25, -0.3);
    add(bx(0.56, 0.06, 0.54, FRAME), 0, 1.56, -0.25);
    add(bx(0.12, 0.16, 0.12, ORANGE), -0.32, 1.5, -0.25);
    const dash = add(bx(0.26, 0.38, this.d - 0.34, DARK), 0.56, 1.05, 0);
    dash.rotation.z = 0.16;
    for (const sz of [-0.42, 0, 0.42]) {
      const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), new THREE.MeshBasicMaterial({ color: 0x8fe8ff }));
      gauge.position.set(0.7, 1.14, sz);
      gauge.rotation.y = -0.16;
      chassis.add(gauge);
    }
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 8), FRAME);
    col.position.set(0.35, 1.14, 0.16);
    col.rotation.z = -0.9;
    col.castShadow = true;
    chassis.add(col);
    this.steerWheel = new THREE.Group();
    this.steerWheel.position.set(0.53, 1.3, 0.18);
    // A torus lies in its local XY plane, so its axis is local Z. The rig's
    // nose is local X, which means the rim has to be yawed a quarter turn to
    // face the driver; without it the wheel reads as a disc standing edge-on
    // beside the seat. The 0.28 cant keeps it turned slightly toward the seat.
    this.steerWheel.rotation.y = Math.PI / 2 + 0.28;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 7, 18), DARK);
    this.steerWheel.add(rim);
    for (let i = 0; i < 3; i++) {
      const spoke = bx(0.3, 0.03, 0.03, FRAME);
      spoke.rotation.z = (i / 3) * Math.PI;
      this.steerWheel.add(spoke);
    }
    chassis.add(this.steerWheel);

    // beacon on the cage
    this.beacon = new THREE.Group();
    this.beacon.position.set(-0.55, 1.92, 0.52);
    const beaconLamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({
      color: 0x3a1c04, emissive: 0xffa040, emissiveIntensity: 0.2,
    }));
    this.beaconLampMat = beaconLamp.material;
    this.beacon.add(beaconLamp);
    const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.07, 10), FRAME);
    beaconBase.position.y = -0.08;
    this.beacon.add(beaconBase);
    this.beaconLight = new THREE.PointLight(0xffa040, 0, 7, 2);
    this.beaconLight.position.y = 0.06;
    this.beacon.add(this.beaconLight);
    chassis.add(this.beacon);

    // wheels
    this.wheels = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx * (this.w / 2 - 0.1), 0.38, sz * (this.d / 2 - 0.12));
        // The rig is long on local X, so the axle must run across local Z.
        // A Y-axis cylinder turned around X gives that; the old Z rotation
        // put the axle along the vehicle instead and made the wheels read as
        // spinning discs. Keep a separate spin group so steering yaw and
        // rolling motion do not fight each other.
        const spinGroup = new THREE.Group();
        pivot.add(spinGroup);
        const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 18), TYRE);
        tyre.rotation.x = Math.PI / 2;
        tyre.castShadow = true;
        spinGroup.add(tyre);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 10), HUB);
        hub.rotation.x = Math.PI / 2;
        spinGroup.add(hub);
        for (let i = 0; i < 5; i++) {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 6), FRAME);
          bolt.rotation.x = Math.PI / 2;
          const a = (i / 5) * Math.PI * 2;
          bolt.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0);
          spinGroup.add(bolt);
        }
        g.add(pivot);
        this.wheels.push({ pivot, spin: spinGroup, front: sx > 0 });

        // swing arm, coil-over and hydraulic damper
        const arm = new THREE.Group();
        arm.position.set(sx * 0.95, 0.5, sz * 0.62);
        const link = bx(0.58, 0.09, 0.12, FRAME);
        link.position.set(sx * 0.2, -0.04, 0);
        arm.add(link);
        arm.rotation.z = sx * 0.06;
        g.add(arm);

        const spring = new THREE.Group();
        spring.position.set(sx * 0.9, 0.72, sz * 0.62);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.42, 8), HUB);
        spring.add(rod);
        for (let r = 0; r < 5; r++) {
          const coil = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 5, 10), COIL);
          coil.rotation.x = Math.PI / 2;
          coil.position.y = -0.17 + r * 0.08;
          spring.add(coil);
        }
        spring.userData.baseY = 0.72;
        g.add(spring);
        if (!this.springs) this.springs = [];
        this.springs.push(spring);
      }
    }

    // lamps: two headlights, tail cluster, work light bar
    this.headLampMats = [];
    for (const sz of [-0.52, 0.52]) {
      const lamp = bx(0.1, 0.16, 0.24, LAMP);
      lamp.position.set(1.88, 0.74, sz);
      chassis.add(lamp);
      this.headLampMats.push(lamp.material);
      const tail = bx(0.1, 0.12, 0.2, TAIL);
      tail.position.set(-1.57, 0.78, sz);
      chassis.add(tail);
    }
    const bar = bx(0.1, 0.08, 1.1, FRAME);
    bar.position.set(1.78, 1.24, 0);
    chassis.add(bar);
    for (const sz of [-0.36, 0, 0.36]) {
      const work = bx(0.08, 0.12, 0.18, LAMP);
      work.position.set(1.82, 1.24, sz);
      chassis.add(work);
    }
    this.tailMat = TAIL;

    this.headlight = new THREE.SpotLight(0xfff0d0, 16, 26, 0.55, 0.45, 1.4);
    this.headlight.position.set(this.w / 2, 0.8, 0);
    this.headlight.target.position.set(this.w / 2 + 9, 0, 0);
    chassis.add(this.headlight);
    chassis.add(this.headlight.target);
    this.cabinGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.62), GLASS);
    this.cabinGlass.position.set(0.56, 1.48, 0);
    this.cabinGlass.rotation.y = Math.PI / 2;
    chassis.add(this.cabinGlass);
  }

  place() {
    this.group.position.set(this.x, 0, this.z);
    this.group.rotation.y = this.heading;
  }

  get collider() {
    // The visual rig is turned 90°, so the footprint's long axis is local Z.
    // Keep the collision footprint in sync with the vehicle's visual scale.
    const scale = this.spec?.scale || 1;
    return { x: this.x, z: this.z, w: this.d * scale, d: this.w * scale, h: 1.8, rot: this.heading, kind: 'rover' };
  }

  // The whole chassis is the collider, not a few points inside it. That keeps
  // thin posts and ladder corners out of the footprint instead of letting them
  // slip between sample points and trap the machine. A hit test only needs the
  // collider; freeUp() asks pushVector() for the separation when it needs it.
  hitsAt(x, z, colliders) {
    const scale = this.spec?.scale || 1;
    const halfLength = this.w * 0.5 * scale;
    const halfWidth = this.d * 0.5 * scale;
    for (const c of colliders) {
      if (pushVector(x, z, halfLength, halfWidth, this.heading, c)) return c;
    }
    return null;
  }

  // A machine that is already inside a fitting must never stay welded to it:
  // every move would be rejected because the new pose still overlaps. Ease it
  // out along the shortest separation until the chassis is clear.
  freeUp(colliders) {
    let moved = false;
    for (let pass = 0; pass < 8; pass++) {
      const scale = this.spec?.scale || 1;
      const halfLength = this.w * 0.5 * scale;
      const halfWidth = this.d * 0.5 * scale;
      let best = null;
      let bestLen = 0;
      for (const c of colliders) {
        const push = pushVector(this.x, this.z, halfLength, halfWidth, this.heading, c);
        if (!push) continue;
        const len = Math.hypot(push.x, push.z);
        if (len > bestLen) {
          best = push;
          bestLen = len;
        }
      }
      if (!best) break;
      const nx = this.x + best.x;
      const nz = this.z + best.z;
      if (!this.insideDeck(nx, nz)) break;
      this.x = nx;
      this.z = nz;
      moved = true;
    }
    if (moved) {
      this.speed = 0;
      this.prevSpeed = 0;
      this.bump = Math.max(this.bump, 0.05);
      this.place();
    }
    return moved;
  }

  enter() {
    this.occupied = true;
    this.headlight.intensity = 30;
    this.beaconLight.intensity = 2.2;
    this.beaconLampMat.emissiveIntensity = 2.2;
  }

  exit() {
    this.occupied = false;
    this.speed = 0;
    this.headlight.intensity = 5;
    this.beaconLight.intensity = 0;
    this.beaconLampMat.emissiveIntensity = 0.2;
  }

  update(dt, input) {
    const throttle = input.throttle;
    const steer = input.steer;
    const spec = this.spec || {};
    const max = spec.maxSpeed ?? 13;
    const specAccel = spec.accel ?? 9;
    const reverse = spec.reverse ?? 5;
    const steerRate = spec.steer ?? 1.9;
    if (throttle > 0) this.speed += specAccel * dt;
    else if (throttle < 0) this.speed -= (specAccel + 2) * dt;
    else this.speed = damp(this.speed, 0, 2.2, dt);
    if (input.brake) this.speed = damp(this.speed, 0, 9, dt);
    // Assisted machines scrub a little speed when the wheel is loaded. This
    // gives the big Velocity oval a friendly corner entry without changing
    // straight-line acceleration or the heavier vehicles' handling.
    if (spec.cornerAssist && Math.abs(steer) > 0.15 && Math.abs(this.speed) > max * 0.62) {
      const assisted = Math.sign(this.speed) * max * 0.62;
      this.speed = damp(this.speed, assisted, spec.cornerAssist, dt);
    }
    this.speed = clamp(this.speed, -reverse, max);

    const colliders = this.game.vehicleColliders
      ? this.game.vehicleColliders(this)
      : this.game.colliders.filter((c) => c.kind !== 'rover');
    // If a previous pose left the chassis inside a fitting, get it out before
    // reading the controls, or the machine can never move again.
    if (this.hitsAt(this.x, this.z, colliders)) this.freeUp(colliders);

    const grip = clamp(Math.abs(this.speed) / 4, 0, 1);
    const priorHeading = this.heading;
    this.heading -= steer * steerRate * dt * grip * (this.speed < 0 ? -1 : 1);
    // Turning in place must not rotate the long chassis into a post or rail.
    if (this.hitsAt(this.x, this.z, colliders)) this.heading = priorHeading;

    const step = this.speed * dt;
    const nx = this.x + Math.sin(this.heading) * step;
    const nz = this.z + Math.cos(this.heading) * step;

    const hitX = nx < this.bounds.minX + 1.9 || nx > this.bounds.maxX - 1.9;
    const hitZ = nz < this.bounds.minZ + 1.4 || nz > this.bounds.maxZ - 1.4;

    let bumped = false;
    let crewBump = false;
    if (!hitX) {
      const hit = this.hitsAt(nx, this.z, colliders);
      if (!hit && this.insideDeck(nx, this.z)) this.x = nx;
      else {
        bumped = true;
        if (hit?.kind === 'crew') crewBump = true;
      }
    } else bumped = true;
    if (!hitZ) {
      const hit = this.hitsAt(this.x, nz, colliders);
      if (!hit && this.insideDeck(this.x, nz)) this.z = nz;
      else {
        bumped = true;
        if (hit?.kind === 'crew') crewBump = true;
      }
    } else bumped = true;

    if (bumped) {
      const impact = Math.abs(this.speed);
      // A person is not a bulkhead: stop dead instead of rebounding and
      // nudging them again on the next throttle frame.
      this.speed = crewBump ? 0 : this.speed * -0.12;
      this.bump = Math.min(0.14, 0.05 + impact * 0.01);
      if (impact > 1.4) this.game.onBump(impact);
      if (impact > 3) {
        this.game.emit(
          crewBump ? 'Rover brakes hard — crew in the lane.' : 'Rover clangs against the bulkhead',
          crewBump ? 'bad' : 'dim',
          'ROVER',
        );
      }
    }

    // Wheels roll around their axles and the front pair yaws with the steering.
    // Negative Z spin is forward for this rig, because local +X is the nose.
    const spin = this.speed * dt * 2.1;
    this.steerAmount += (steer - this.steerAmount) * Math.min(1, dt * 8);
    const wheelTurn = -this.steerAmount * 0.5;
    for (const wheel of this.wheels) {
      wheel.spin.rotation.z -= spin;
      if (wheel.front) wheel.pivot.rotation.y = wheelTurn;
    }
    const travel = Math.min(1, Math.abs(this.speed) / 5);
    const wheelPhase = this.wheels[0] ? this.wheels[0].spin.rotation.z : 0;
    const road = Math.sin(wheelPhase * 1.7) * 0.016 * travel;
    if (this.springs) {
      for (let i = 0; i < this.springs.length; i++) {
        const s = this.springs[i];
        const compress = Math.sin(wheelPhase + i * 1.3) * 0.045 * travel;
        s.scale.y = 1 - compress + this.bump * 1.6;
        s.position.y = s.userData.baseY + road * 0.5;
      }
    }
    this.bump = Math.max(0, this.bump - dt * 0.55);
    const accel = (this.speed - this.prevSpeed) / Math.max(dt, 0.001);
    this.prevSpeed = this.speed;
    if (this.chassis) {
      this.chassis.position.y += ((road + this.bump * Math.sin(this.game.scene.clock * 18)) - this.chassis.position.y) * Math.min(1, dt * 12);
      this.chassis.rotation.x += ((clamp(-accel * 0.006, -0.05, 0.05) + this.bump * 0.5) - this.chassis.rotation.x) * Math.min(1, dt * 6);
      this.chassis.rotation.z += ((clamp(-this.steerAmount * this.speed * 0.012, -0.07, 0.07)) - this.chassis.rotation.z) * Math.min(1, dt * 5);
    }
    // The rim's local +Z points down the nose, so the driver sees a positive
    // rotation as clockwise (right). Steer +1 is D/right, so the rim follows
    // the input directly; the old negative target turned the wheel the wrong way.
    if (this.steerWheel) this.steerWheel.rotation.z += (this.steerAmount * 1.1 - this.steerWheel.rotation.z) * Math.min(1, dt * 8);
    if (this.beacon) {
      this.beacon.rotation.y += dt * (this.occupied ? 7 : 1.2);
      if (this.occupied) {
        const pulse = 0.6 + Math.abs(Math.sin(this.game.scene.clock * 6)) * 1.8;
        this.beaconLight.intensity = pulse;
        this.beaconLampMat.emissiveIntensity = pulse;
      }
    }
    if (this.tailMat) this.tailMat.emissiveIntensity = input.brake ? 3.0 : 1.2;

    this.place();
  }

  insideDeck(x, z) {
    return x > this.bounds.minX + 1.5 && x < this.bounds.maxX - 1.5
      && z > this.bounds.minZ + 1.2 && z < this.bounds.maxZ - 1.2;
  }
}
