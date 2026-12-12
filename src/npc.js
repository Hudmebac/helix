// Crew on the deck: jointed rigs that walk their post, breathe, and answer
// when the player stops to talk. They keep to a short patrol around the spot
// they were posted to, so a deck still reads as the same place each visit.

import * as THREE from '../vendor/three.module.js';
import { clamp, blocked } from './util.js';
import { dampAngle } from './player.js';
import { AREAS, INCIDENT } from './world.js';
import { ROOM_BY_ID } from './operations.js';
import { LIFE_BY_ID } from './life.js';
import { STATION_NEWS, AREA_NEWS, SHIFT_SENSE, HINT_LEADS, NPC_FALLBACK } from './dialogue.js';

const WALK_SPEED = 1.15;
const PATROL_RADIUS = 3.2;

function nameTag(name, role) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(6,12,16,0.72)';
  g.fillRect(48, 40, 160, 52);
  g.strokeStyle = 'rgba(120,200,225,0.5)';
  g.lineWidth = 2;
  g.strokeRect(48, 40, 160, 52);
  g.fillStyle = '#dceef7';
  g.font = 'bold 26px Segoe UI, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText(name, 128, 68);
  g.fillStyle = '#77a9bb';
  g.font = '15px ui-monospace, Consolas, monospace';
  g.fillText(role.toUpperCase(), 128, 86);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// How each named crew member holds their post while the deck is calm. These
// are the same silhouettes the old static pose used; walking is layered on top.
const WORK = {
  voss: { arm: -1.1, sway: 0.42, rate: 2.6 },
  ito: { arm: -0.5, sway: 0.09, rate: 3.4 },
  reyes: { arm: -0.58, sway: 0.2, rate: 2.8 },
  nanda: { arm: -0.95, sway: 0.3, rate: 2.2 },
  okafor: { arm: -0.42, sway: 0.18, rate: 3.2 },
  sol: { arm: -0.42, sway: 0.12, rate: 2.8 },
  chen: { arm: -0.35, sway: 0.06, rate: 5.2 },
  sato: { arm: -0.5, sway: 0.2, rate: 2.6 },
  hale: { arm: -0.3, sway: 0.08, rate: 2.0 },
  mira: { arm: -0.52, sway: 0.34, rate: 2.4 },
  cass: { arm: -0.52, sway: 0.34, rate: 2.4 },
  juno: { arm: -0.42, sway: 0.12, rate: 2.8 },
  tara: { arm: -0.38, sway: 0.1, rate: 3.8 },
  rui: { arm: -0.55, sway: 0.26, rate: 3.0 },
  pia: { arm: -0.46, sway: 0.16, rate: 3.3 },
  suni: { arm: -0.72, sway: 0.24, rate: 3.5 },
  dov: { arm: -0.4, sway: 0.1, rate: 2.7 },
  bex: { arm: -0.9, sway: 0.38, rate: 2.2 },
  lin: { arm: -0.66, sway: 0.18, rate: 3.6 },
  orson: { arm: -0.66, sway: 0.18, rate: 3.6 },
  vik: { arm: -0.62, sway: 0.3, rate: 2.8 },
  ana: { arm: -0.48, sway: 0.12, rate: 4.2 },
  sena: { arm: -0.72, sway: 0.24, rate: 3.0 },
  bolt: { arm: -0.5, sway: 0.14, rate: 3.6 },
};

// One or two lines per role, so stopping to talk is worth the keystroke on
// every deck instead of only the three crew the story names.
const LINES = {
  'Dock officer': [
    "Tug's holding on the port side. Keep the collar clear and she'll come in clean.",
    'Every clamp has a sister clamp. Check the one you cannot see.',
  ],
  Technician: [
    "Half the board's still dark. Start at the console and work outwards.",
    'If a panel is warm and it should not be, tell me before you touch it.',
  ],
  Engineer: [
    "Generator bay's loud. If it ever gets quiet, run.",
    'Good repair is a repair nobody has to revisit next shift.',
  ],
  'Dock master': [
    "Cargo's lashed. Don't untie anything that's already humming.",
    'The stacks lean when the tug nudges us. Mind the corners.',
  ],
  Cook: [
    "Stew's on. It's always on. That's the trick.",
    "Eat before the long jobs. Nobody fixes a bus on an empty stomach.",
  ],
  Doctor: [
    'Hydrate, sleep, stay out of the coolant. In that order.',
    'The med bay is stocked. Try not to need it.',
  ],
  'Comms officer': [
    "Signal's clean on my board. Whatever you fixed, keep it fixed.",
    'Static is just somebody else talking badly.',
  ],
  'Security officer': [
    "No alerts in ten minutes. I'd like to keep the streak.",
    'Lockdowns are for when the deck stops listening. It listens to you.',
  ],
  'Station commander': [
    "The station doesn't need heroes. It needs the checklist finished.",
    'Sign off your duty and go home tired. That is a good day.',
  ],
  Botanist: [
    "The greens are up. They're the only thing here that never complains.",
    'Mind the trays. Roots are more delicate than the hull.',
  ],
  'Grow technician': [
    'Seed trays are warm. Smells like a garden, if you squint.',
    'Water first, questions later.',
  ],
  'Pump technician': [
    'Two thousand litres a minute through this hall. Listen for the note to drop.',
    'A warm valve wheel means the seat is passing. Tag it and keep walking.',
  ],
  'Filter technician': [
    'Cassettes come out grey and go back in clean. That is the whole job.',
    'The scrubbers pull harder when the filters load. That whine is normal.',
  ],
  Medic: [
    "Med bay's open. Sit down before you fall down.",
    'A sealed suit is worth more than a brave one.',
  ],
  'Store keeper': [
    'Parts are behind the counter. Credits first, then the good solder.',
    'Bring back the tools and we stay friends.',
  ],
  'Deck hand': [
    "I've walked this deck twice. It's longer than the plans say.",
    'Watch the junction cabinets. They bite when the bus is live.',
  ],
  'Mess attendant': [
    'Trays are hot. Take one and keep the line moving.',
    'Specials turn over every half hour. Today has been a long half hour.',
  ],
  Stevedore: [
    'Mind the stacks. They shift a hand-width when the tug nudges us.',
    'A crate that hums is not cargo. It is a warning.',
  ],
  'Reactor technician': [
    "Core's steady. Don't touch the housing and it stays that way.",
    "Heat is fine. Heat with a smell is not.",
  ],
  'Systems technician': [
    "Every deck's got one panel nobody labels. That's usually the one.",
    'If it reads nominal twice, check it once by hand.',
  ],
  'Race steward': [
    "Track's clear. Five clean laps and you'll have a time on the board.",
    'Brake before the corner, not in it.',
  ],
  'Range officer': [
    "Aim assist's on. Use the lane, not the wall.",
    'Four guns on the rack. Learn one before you judge the rest.',
  ],
  'Arrivals officer': [
    "Nobody's cleared through here since the last shuttle. Quiet is good.",
    'Have your kit stowed before you clear customs.',
  ],
  'Quarantine medic': [
    "If you're breathing normally, you're cleared. Next.",
    'Keep the suit sealed on the way in. It is easier for both of us.',
  ],
  'Water engineer': [
    "Pressure's holding. I'd like it to keep holding.",
    'A slow drip is a fast problem on this deck.',
  ],
  'Atmosphere technician': [
    "Air's turning over. You can thank me when the filters hold.",
    'If the fans stop, you will hear it before the gauge tells you.',
  ],
  Fabricator: [
    "Printer's warm. Bring me a drawing and I'll bring you a bracket.",
    'Scrap is just stock that has not been measured yet.',
  ],
  'Drone technician': [
    'The little ones are running. Mostly.',
    "If a drone follows you, it's curious. If two do, it's a fault.",
  ],
  'Watch officer': [
    "Nothing on the hull but stars. That's the way I like it.",
    'Keep one eye on the glass and one on your timer.',
  ],
  'Signals analyst': [
    "There's a carrier under the static. Probably the tug. Probably.",
    'A repeating signal is either a beacon or a bad splice.',
  ],
};

// Keep a short memory per crew member so a clicked conversation does not repeat
// the same line twice in a row.
function pickNoRepeat(npc, pool) {
  if (!pool || !pool.length) return null;
  let line = null;
  for (let i = 0; i < 4; i++) {
    const candidate = pool[Math.floor(Math.random() * pool.length)];
    if (!npc.recent.includes(candidate)) {
      line = candidate;
      break;
    }
  }
  if (!line) line = pool[Math.floor(Math.random() * pool.length)];
  npc.recent.push(line);
  if (npc.recent.length > 6) npc.recent.shift();
  return line;
}

export class Crew {
  constructor(game, def) {
    this.game = game;
    this.def = def;
    this.name = def.name;
    this.x = def.x;
    this.z = def.z;
    this.home = { x: def.x, z: def.z };
    this.yaw = def.yaw;
    this.phase = Math.random() * 6.28;
    this.walkPhase = Math.random() * 6.28;
    this.lookAt = 0;
    this.talking = 0;
    this.target = null;
    this.wait = 1.5 + Math.random() * 4;
    this.speed = 0;
    this.moving = false;
    this.walkBlend = 0;
    this.recent = [];
    // Needs are deliberately slow-moving. They give the crew an inner state
    // without turning every shift into a babysitting minigame.
    this.mood = 58 + Math.random() * 22;
    this.fatigue = 44 + Math.random() * 16;
    this.currentTask = 'work';
    this.currentRoom = def.area || 'promenade';
    this.schedule = ['work', 'meal', 'socialise', 'rest'];

    this.group = new THREE.Group();
    // The rig is the click target for a conversation.
    this.group.userData.crewId = def.id;
    this.group.position.set(def.x, 0, def.z);
    this.group.rotation.y = def.yaw;
    this.build(def);
    game.scene.scene.add(this.group);
  }

  build(def) {
    const g = this.group;
    const suit = new THREE.MeshStandardMaterial({ color: def.suit, roughness: 0.82, metalness: 0.06 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b242c, roughness: 0.85 });
    const trim = new THREE.MeshStandardMaterial({
      color: def.hi, roughness: 0.6, emissive: def.hi, emissiveIntensity: 0.25,
    });
    const boot = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.9 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xb08a6a, roughness: 0.75 });

    const add = (m, x, y, z) => {
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    const bx = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

    // Jointed legs so a walking crew member reads as walking. The knee takes
    // the bend and the boot stays planted rather than swinging like a plank.
    this.legs = [];
    this.knees = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.115, 0.86, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.18, 4, 10), suit);
      thigh.position.y = -0.2;
      hip.add(thigh);
      const knee = new THREE.Group();
      knee.position.y = -0.4;
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.14, 4, 10), suit);
      shin.position.y = -0.17;
      knee.add(shin);
      const bootMesh = bx(0.17, 0.12, 0.29, boot);
      bootMesh.position.set(0, -0.32, 0.04);
      knee.add(bootMesh);
      const sole = bx(0.18, 0.03, 0.31, dark);
      sole.position.set(0, -0.385, 0.04);
      knee.add(sole);
      hip.add(knee);
      hip.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(hip);
      this.legs.push(hip);
      this.knees.push(knee);
    }

    // torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.158, 0.52, 12), suit);
    torso.position.set(0, 1.2, 0);
    torso.scale.z = 0.76;
    torso.castShadow = true;
    torso.receiveShadow = true;
    g.add(torso);
    add(bx(0.3, 0.14, 0.22, dark), 0, 0.95, 0);
    add(bx(0.34, 0.06, 0.24, trim), 0, 0.99, 0);            // belt
    add(bx(0.4, 0.14, 0.25, trim), 0, 1.33, 0);             // hi-vis band
    add(bx(0.32, 0.34, 0.14, dark), 0, 1.22, -0.18);        // pack
    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), suit);
      pad.scale.y = 0.78;
      pad.position.set(side * 0.22, 1.41, 0);
      pad.castShadow = true;
      g.add(pad);
    }

    // arms: shoulder and elbow, so a wave or a work gesture bends the forearm
    this.arms = [];
    this.elbows = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(side * 0.25, 1.38, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.12, 4, 10), suit);
      upper.position.y = -0.15;
      arm.add(upper);
      const band = bx(0.12, 0.05, 0.135, trim);
      band.position.y = -0.2;
      arm.add(band);
      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.1, 4, 10), dark);
      fore.position.y = -0.12;
      elbow.add(fore);
      const glove = bx(0.09, 0.11, 0.1, boot);
      glove.position.y = -0.27;
      elbow.add(glove);
      arm.add(elbow);
      arm.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(arm);
      this.arms.push(arm);
      this.elbows.push(elbow);
    }

    const head = new THREE.Group();
    head.position.set(0, 1.6, 0);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.1, 8), skin);
    neck.position.y = -0.08;
    head.add(neck);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin);
    skull.scale.set(0.95, 1.08, 1);
    head.add(skull);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), dark);
    cap.scale.set(1.02, 1.04, 1.02);
    head.add(cap);
    for (const side of [-1, 1]) {
      const eye = bx(0.022, 0.026, 0.02, dark);
      eye.position.set(side * 0.038, -0.005, 0.104);
      head.add(eye);
    }
    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), trim);
    badge.position.set(0.1, 0.01, 0.02);
    head.add(badge);
    head.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(head);
    this.head = head;

    const tag = new THREE.Sprite(new THREE.SpriteMaterial({
      map: nameTag(def.name, def.role), transparent: true, depthWrite: false,
    }));
    tag.scale.set(1.5, 0.75, 1);
    tag.position.set(0, 2.12, 0);
    g.add(tag);
    this.tag = tag;
  }

  get collider() {
    return { x: this.x, z: this.z, w: 0.62, d: 0.62, h: 1.9, kind: 'crew' };
  }

  // A click or a stop is answered from the reply database plus the live shift:
  // a fault is the most useful thing to say, a hint is next, then station news,
  // then the deck's own voice, so no two conversations land the same way.
  reply() {
    const g = this.game;
    const area = this.def.area || 'promenade';
    const r = Math.random();
    const fault = g.operations?.faults?.find((f) => f.room === area);
    if (fault && r < 0.36) {
      const room = ROOM_BY_ID[fault.room]?.name || AREAS[area].name;
      return pickNoRepeat(this, [`${fault.label} — ${room}. Get it signed off before the review, or we all wear it.`]);
    }
    if (r < 0.5) {
      const hint = this.hint();
      if (hint) return hint;
    }
    if (r < 0.9) {
      const local = AREA_NEWS[area];
      const pool = local && Math.random() < 0.55 ? local : STATION_NEWS;
      return pickNoRepeat(this, pool);
    }
    return pickNoRepeat(this, LINES[this.def.role] || NPC_FALLBACK);
  }

  // Hints are built from the shift, so a crew member never sends the player to
  // a job that is already finished.
  hint() {
    const g = this.game;
    const c = g.career;
    let body = null;
    if (c?.emergency && !c.emergency.resolved) {
      const where = c.emergency.location || AREAS[c.emergency.area]?.name || 'the station';
      body = `the emergency board still has ${c.emergency.title.toLowerCase()} open at ${where}. The clock is running.`;
    } else if (c) {
      const duty = c.duties.find((d) => !d.done);
      if (duty) {
        const area = AREAS[duty.area] || AREAS.promenade;
        const forms = [
          `your next order is "${duty.title}" — ${area.short}, ${area.zone.toLowerCase()}.`,
          `"${duty.title}" is still open on ${area.short}. Ops will ask about it.`,
          `you have not signed off "${duty.title}" on ${area.short} yet.`,
        ];
        body = forms[Math.floor(Math.random() * forms.length)];
      }
    }
    if (!body) {
      const job = g.jobBoard?.active;
      if (job) {
        const area = AREAS[job.area] || AREAS.promenade;
        const left = Math.max(1, Math.ceil(job.timeLeft));
        body = `${job.title.toLowerCase()} on ${area.short} has ${left} seconds on the clock.`;
      }
    }
    if (!body && g.lifeGuideId && LIFE_BY_ID[g.lifeGuideId]) {
      const act = LIFE_BY_ID[g.lifeGuideId];
      body = `${act.title.toLowerCase()} is marked on your slate — ${act.location.toLowerCase()}.`;
    }
    if (!body && g.state?.suit < 55) body = 'your suit is reading low. Use a charger before the next job.';
    if (!body && g.life && g.life.energy < 30) body = 'you look short on energy. The galley or a rack beats a mistake.';
    if (!body) return pickNoRepeat(this, SHIFT_SENSE);
    const lead = HINT_LEADS[Math.floor(Math.random() * HINT_LEADS.length)];
    return `${lead} ${body}`;
  }

  updateNeeds(dt) {
    const o = this.game.operations;
    if (!o) return;
    const area = this.def.area || 'promenade';
    const deckFault = o.faults.find((f) => f.room === area);
    const morale = o.systems.morale ?? 65;
    this.fatigue = clamp(this.fatigue + dt * (deckFault ? 0.045 : 0.018), 0, 100);
    this.mood = clamp(this.mood + (morale - this.mood) * Math.min(1, dt * 0.012), 0, 100);
    this.currentRoom = area;
    this.currentTask = deckFault ? 'FAULT RESPONSE' : this.game.state?.airlock ? 'DOCKING' : 'POST';
  }

  // Pick a spot inside the patrol radius that the crew member can actually
  // stand in, preferring somewhere they have not just been.
  pickTarget() {
    const game = this.game;
    const area = this.def.area || 'promenade';
    const bounds = game.areaDef || AREAS[area];
    const colliders = game.crewColliders(this);
    const nav = game.nav?.[area];
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 0.9 + Math.random() * (PATROL_RADIUS - 0.9);
      const x = clamp(this.home.x + Math.sin(angle) * dist, bounds.minX + 1.3, bounds.maxX - 1.3);
      const z = clamp(this.home.z + Math.cos(angle) * dist, bounds.minZ + 1.2, bounds.maxZ - 1.2);
      if (blocked(x, z, 0.34, colliders, 0)) continue;
      // Only accept a post we can reach in a straight line; that keeps the
      // patrol from grinding against a crate halfway there.
      if (nav && !nav.segmentClear(this.x, this.z, x, z, 0, colliders)) continue;
      if (Math.hypot(x - this.x, z - this.z) < 0.5) continue;
      return { x, z };
    }
    return null;
  }

  update(dt) {
    // Crew belong to one deck; hidden decks should not animate or track the player.
    const area = this.def.area || 'promenade';
    if (area !== this.game.area) return;
    this.phase += dt;
    const g = this.game;
    const p = g.player;
    const distPlayer = Math.hypot(p.x - this.x, p.z - this.z);
    const alarm = !!(g.scene?.incident?.active || g.scene?.states?.alarm);
    const deckFault = g.operations?.faults.find((f) => f.room === area);
    const busy = !!alarm || !!deckFault;
    this.talking = Math.max(0, this.talking - dt);

    // Walk the post. An alarm freezes everyone at their station; a deck fault
    // keeps them moving, because a fault response is still work being done.
    let moving = false;
    if (!alarm && this.talking <= 0) {
      if (!this.target && this.wait <= 0) this.target = this.pickTarget();
      if (this.target) {
        const dx = this.target.x - this.x;
        const dz = this.target.z - this.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.28) {
          this.target = null;
          this.wait = 2.5 + Math.random() * 5;
        } else if (distPlayer < 1.5) {
          // Let the player pass rather than shoulder-checking them.
          this.speed = Math.max(0, this.speed - dt * 6);
        } else {
          this.speed = Math.min(WALK_SPEED, this.speed + dt * 4);
          const step = this.speed * dt;
          const nx = this.x + (dx / d) * step;
          const nz = this.z + (dz / d) * step;
          if (blocked(nx, nz, 0.3, g.crewColliders(this), 0)) {
            this.target = null;
            this.wait = 0.8;
            this.speed = 0;
          } else {
            this.x = nx;
            this.z = nz;
            this.headingTarget = Math.atan2(dx, dz);
            moving = true;
            this.walkPhase += dt * 6.6;
          }
        }
      } else {
        this.wait = Math.max(0, this.wait - dt);
        this.speed = Math.max(0, this.speed - dt * 6);
      }
    } else {
      this.speed = 0;
      this.target = null;
    }
    this.moving = moving;
    this.walkBlend += ((moving ? 1 : 0) - this.walkBlend) * Math.min(1, dt * 7);

    // Where to look: the player when close, the incident in an alarm, the job
    // otherwise. A talking crew member turns promptly and stays turned.
    let wantYaw = this.yaw;
    if (this.talking > 0) wantYaw = Math.atan2(p.x - this.x, p.z - this.z);
    else if (moving) wantYaw = this.headingTarget ?? this.yaw;
    else if (alarm) wantYaw = Math.atan2(INCIDENT.x - this.x, INCIDENT.z - this.z);
    else if (distPlayer < 9 && !p.inVehicle) wantYaw = Math.atan2(p.x - this.x, p.z - this.z);
    this.yaw = dampAngle(this.yaw, wantYaw, moving ? 5 : 3.5, dt);

    // Gait. Legs swing from the knee, arms counter-swing, and the whole body
    // settles onto the boots between steps.
    const swing = Math.sin(this.walkPhase) * 0.5 * this.walkBlend;
    const settle = 1 - Math.exp(-14 * dt);
    for (let i = 0; i < 2; i++) {
      const legTarget = i === 0 ? swing : -swing;
      this.legs[i].rotation.x += (legTarget - this.legs[i].rotation.x) * settle;
      const kneeBend = Math.max(0, -legTarget) * 1.0 + this.walkBlend * 0.08;
      this.knees[i].rotation.x += (kneeBend - this.knees[i].rotation.x) * settle;
    }

    // Work gesture while posted; walking overrides it with a natural swing.
    const work = busy
      ? { arm: -0.85, sway: 0.38, rate: 4.2 }
      : WORK[this.def.id] || { arm: -0.45, sway: 0.16, rate: 3.2 };
    this.arms.forEach((a, i) => {
      const typing = this.def.id === 'chen' && i === 1 ? 0.07 : 0;
      const gesture = work.arm + (work.arm < -0.2 ? Math.sin(this.phase * work.rate + i) * work.sway : 0) + typing;
      const walkTarget = (i === 0 ? -swing : swing) * 0.75 - 0.08;
      const target = gesture * (1 - this.walkBlend) + walkTarget * this.walkBlend;
      a.rotation.x += (target - a.rotation.x) * Math.min(1, dt * 6);
      a.rotation.z = (i === 0 ? 0.04 : -0.04) + Math.sin(this.phase * 1.1 + i) * 0.02;
      const elbow = this.elbows[i];
      if (elbow) {
        const bend = -0.2 - Math.max(0, -target) * 0.9 - this.walkBlend * 0.3;
        elbow.rotation.x += (bend - elbow.rotation.x) * Math.min(1, dt * 6);
      }
    });

    // The head tracks whoever is talking to them, otherwise it drifts.
    if (this.talking > 0 || (distPlayer < 9 && !alarm)) {
      this.lookAt = clamp(dampAngle(this.lookAt, 0, 6, dt), -0.9, 0.9);
      this.head.rotation.y = 0;
    } else {
      this.lookAt = dampAngle(this.lookAt, Math.sin(this.phase * 0.35) * 0.5, 1.2, dt);
      this.head.rotation.y = this.lookAt;
    }

    const breathe = Math.sin(this.phase * 1.4) * 0.012;
    const bob = Math.abs(Math.sin(this.walkPhase)) * 0.02 * this.walkBlend;
    this.group.position.set(this.x, breathe + bob, this.z);
    this.group.rotation.y = dampAngle(this.group.rotation.y, this.yaw, 4, dt);
    const tagScale = clamp((14 - distPlayer) / 6, 0.55, 1);
    this.tag.material.opacity = tagScale;
  }
}
