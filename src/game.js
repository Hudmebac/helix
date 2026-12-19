// HELIX · Deck 7 — mission flow, interaction, cameras and atmosphere.

import { Station3D } from './station3d.js';
import { Player } from './player.js';
import { Rover } from './rover.js';
import { Crew } from './npc.js';
import { Rival, RIVAL_ROSTER, listNames } from './rivals.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import {
  staticColliders, SPAWN, BREAKERS, CONSOLE, AIRLOCK, ROVER_START, DECK,
  LEAK, CANISTER, CREW, MISSION, sectionAt, CHARGERS, AREAS, AREA_ORDER, TRANSIT_KEYS, areaOf, CELL, MEDBAY, MODULES,
  SUPPLY_STORE, WARDROBE, ROOM_ANCHORS,
  GANTRY, groundHeightAt, AREA_PROPS, BENCHES, CELL_BENCH,
} from './world.js';
import { generateShift } from './contracts.js';
import { createMarket, marketTick, marketPrice, pushMarketLog } from './market.js';
import {
  createJobBoard, fillJobBoard, makeJob, makeJobForTemplate, jobClock,
  PARTS, STARTING_PARTS, SUPPLY_ORDER, departmentForCategory, JOB_SITES,
} from './jobs.js';
import {
  createOperations, OPERATION_FAULTS, EVENT_META, EVENT_ESCALATIONS,
  SYSTEM_DEFS, ROOM_DEFS, ROOM_BY_ID, STATION_ROOMS, primarySystemForRoom,
} from './operations.js';
import { WARDROBE_SLOTS, WARDROBE_ITEMS, defaultWardrobe } from './wardrobe.js';
import {
  ROLES, ROLE_BY_ID, createCareer, generateDuties, rollEmergency, defaultRole, DAILY_DUTIES,
  careerSavePayload, careerFromSave, lifeFromSave, DUTY_REWARD, PROMOTION_SCORE,
  SHIFT_ORDERS, SHIFT_ORDER_BY_ID, CREW_CALLS, CREW_CALL_BY_ID,
} from './career.js';
import { LIFE_ACTIVITIES, LIFE_BY_ID, createLife } from './life.js';
import {
  CIRCUIT_PIT, REC_RANGE, RANGE_WEAPONS, RANGE_WEAPON_BY_ID, TRACK_BY_ID, TRACK_LIST,
  TRAINING, TRAINING_GATES, VEHICLE_BY_ID, VEHICLE_LIST, VEHICLES, CIRCUIT_BAYS,
  RACE_MODES, SPRINT_LAPS,
} from './racing.js';
import { EVA_PREP, EVA_RETURN, EVA_SITES, EVA_TASKS } from './eva.js';
import { buildNav, linkLadder } from './nav.js';
import { clamp, blocked } from './util.js';

const HOLD = { console: 1.4, breaker: 1.6, seal: 2.4, airlock: 2.6, pickup: 0.6, comms: 2.0, clamp: 2.0 };
const RACE_GATE = { halfWidth: 4.6, halfDepth: 3.2 };
const RACE_START = { halfWidth: 4.8, halfDepth: 4.2 };
const DEFAULT_SETTINGS = { sens: 1, mode: 'strafe', invertY: false };
const CAREER_SAVE_KEY = 'helix.career';

export class Game {
  constructor(canvas, seed = Date.now(), missionId = 'coldstart') {
    this.canvas = canvas;
    this.plan = generateShift(seed, missionId);
    this.missionDef = this.plan.mission;
    this.area = this.plan.startArea;
    this.areaDef = areaOf(this.area);
    // Finite wall-charger reserves, tracked here so the HUD and the station
    // gauges read the same number.
    this.chargers = Object.fromEntries(
      CHARGERS.map((c) => [c.id, { reserve: c.kind === 'health' ? 70 : 85, max: c.kind === 'health' ? 70 : 85 }]),
    );
    this.scene = new Station3D(this, canvas, this.plan);
    this.collidersByArea = Object.fromEntries(
      AREA_ORDER.map((id) => [id, staticColliders(this.plan, id)]),
    );
    this.collidersByArea.exterior = staticColliders(null, 'exterior');
    this.colliders = this.collidersByArea[this.area];
    this.audio = new Audio();
    this.look = { yaw: this.plan.spawn.yaw, pitch: -0.04, offset: 0, orbit: 0 };
    this.selectedRoleId = defaultRole().id;
    this.career = null;
    this.life = createLife();
    this.lifeGuideId = null;
    this.eva = { suitOn: false, oxygen: 100, done: new Set() };
    this.wardrobe = this.loadWardrobe();
    this.player = new Player(this);
    this.rover = new Rover(this, ROVER_START);
    // Deck 11 garage: three machines share the same proven chassis but carry
    // different bodies, top speeds and handling. The selected one is the only
    // race vehicle that responds to the player; the rest stay in the pit lane.
    this.raceVehicles = Object.fromEntries(VEHICLE_LIST.map((spec, i) => {
      const bay = CIRCUIT_BAYS[i] || CIRCUIT_PIT;
      const v = new Rover(this, { ...bay }, { area: 'circuit', bounds: AREAS.circuit, spec, parent: this.scene.areas.circuit });
      v.group.visible = true;
      return [spec.id, v];
    }));
    this.raceVehicleId = this.loadRaceVehicle();
    this.raceVehicle = this.raceVehicles[this.raceVehicleId] || this.raceVehicles.vector;
    // Deck 11 can field other crews. These pods are computer driven and only
    // appear once a track is deployed; the player chooses how many.
    this.rivalCount = this.loadRivalCount();
    this.rivals = RIVAL_ROSTER.map((def, i) => new Rival(def, i));
    this.npcs = CREW.map((c) => new Crew(this, c));
    this.rover.group.visible = this.area === 'promenade';
    for (const n of this.npcs) n.group.visible = (n.def.area || 'promenade') === this.area;
    this.ui = new UI(this);
    this.ui.setTheme(this.plan.theme);
    this.ui.setArea(this.areaDef);
    this.settings = this.loadSettings();
    this.ui.syncSettings();
    this.keys = new Set();
    this.mouseDown = false;
    this.dragLook = false;
    this.lmbLook = false;
    this.lmbOrigin = null;
    this.suppressClick = false;
    this.pendingClick = null;
    this.escapeGuard = 0;
    this.started = false;
    this.paused = false;
    this.cinematic = 0;
    this.shake = 0;
    // A conversation is one line at a time: the voice takes a moment to land.
    this.talkCooldown = 0;
    this.clockMinutes = MISSION.clockStart;
    this.walked = 0;
    this.feed = [];
    this.feedVersion = 0;
    this.focus = null;
    this.hurt = 0;
    this.dying = 0;
    this.hazardWarnT = 0;
    this.hazardSoundT = 0;
    this.chargeSoundT = 0;
    this.vitalsWarn = { suit: false, health: false };
    this.suitBreach = false;
    this.chapter = 1;
    this.incidentTimer = 0;
    this.incidentSeen = false;
    this.holdT = 0;
    this.holdKey = null;
    this.holdLock = false;
    this.holdHeld = false;
    this.cleanHinted = false;
    this.waypoint = null;
    // A room picked on the deck map. It outranks duties until reached or cleared.
    this.manualWaypoint = null;
    this.lastPos = { x: this.plan.spawn.x, z: this.plan.spawn.z };
    this.routePoints = [];
    this.routeKey = '';
    this.routeFrom = { x: this.plan.spawn.x, z: this.plan.spawn.z };
    this.routeTimer = 0;
    this.travel = null;
    this.transitOpen = false;
    this.pendingRace = null;
    this.pendingArena = null;
    this.raceMode = this.loadRaceMode();
    const bests = this.loadRaceBests();
    this.race = {
      active: false, next: 1, lap: 1, laps: 0, time: 0, best: null,
      bestByTrack: bests, trackId: this.loadRaceTrack(), cooldown: 0, last: null,
    };
    this.race.best = this.raceBest();
    this.range = {
      active: false, shots: 0, hits: 0, total: REC_RANGE.targets.length, time: 0,
      best: this.loadNumber('helix.range.best'), last: null,
      weapon: RANGE_WEAPONS[0].id, cooldown: 0,
    };
    this.training = {
      active: false, next: 0, total: TRAINING_GATES.length, time: 0,
      best: this.loadNumber(TRAINING.bestKey), last: null,
    };

    // Contract depth: rigs are worked in stages, and each shift carries two
    // optional standing orders that only change the rating.
    this.taskStages = new Map();
    this.directives = (this.plan.directives || []).map((d) => ({ ...d, ok: true }));
    this.tookHazard = false;
    this.usedCharger = false;
    this.medbayNotice = false;
    this.usedRover = false;
    this.powerElapsed = null;

    this.jobBoard = fillJobBoard(createJobBoard(seed));
    this.market = createMarket(seed);
    this.jobBoard.credits = this.loadCredits();
    this.parts = { ...STARTING_PARTS };
    this.trust = this.loadTrust();
    this.gear = {
      scanner: true,
      toolkit: true,
      multitool: Math.max(0, ...Object.values(this.trust)) >= 3,
      drone: Math.max(0, ...Object.values(this.trust)) >= 6,
    };
    this.operations = createOperations(seed, !!this.missionDef.powered);
    this.operations.crewCount = this.npcs.length;
    this.operations.visitors = 0;

    // Module doors are physical barriers on the central hub bulkhead. The
    // state lives here; Station3D owns the sliding panels and lamp meshes.
    this.doors = MODULES.map((m) => ({
      id: m.id,
      label: m.label,
      x: m.x,
      z: DECK.minZ + 0.42,
      w: m.w - 1.5,
      open: 0,
      target: 0,
      lastTarget: 0,
      closeDelay: 0,
      manualLock: false,
      obstructed: false,
    }));

    this.state = {
      power: false,
      breakers: new Set(),
      comms: false,
      carrying: false,
      sealed: false,
      clamp: false,
      airlock: false,
      done: false,
      tasks: new Set(),
      cell: false,
      health: 100,
      suit: 100,
    };
    this.mission = {
      status: 'briefing',
      timeLeft: this.missionDef.limit,
      limit: this.missionDef.limit,
      rating: null,
    };

    // One walkable graph per deck, built from the same colliders the body
    // uses. The promenade also gets its catwalk linked in through the ladders.
    this.nav = Object.fromEntries(
      AREA_ORDER.map((id) => [id, buildNav(AREAS[id], this.collidersByArea[id])]),
    );
    this.buildPromenadeNav();
    this.chapter = this.missionDef.powered ? 3 : 1;

    if (this.missionDef.powered) {
      this.state.power = true;
      this.state.breakers = new Set(BREAKERS.map((b) => b.id));
      this.scene.setAux(true);
      for (let i = 0; i < 3; i++) this.scene.setSection(i, true);
    }
    this.rover.group.visible = this.area === 'promenade';
    for (const n of this.npcs) n.group.visible = (n.def.area || 'promenade') === this.area;

    const sp = this.plan.spawn;
    this.player.placeAt(sp.x, sp.z, sp.yaw);
    this.player.camInit = false;
    this.bindInput();
    window.addEventListener('resize', () => this.scene.resize());
    window.addEventListener('pagehide', () => this.saveCareer());

    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- world queries ----------
  // The roster positions baked into the deck plan are frozen, but the crew
  // walk now, so their live bodies are the colliders that matter.
  solidColliders() {
    if (!this._solidCache || this._solidCacheArea !== this.area) {
      this._solidCacheArea = this.area;
      this._solidCache = this.colliders.filter((c) => c.kind !== 'crew');
    }
    // The coolant rupture is a scripted set piece: its fitting is hidden until
    // the incident fires, so its collider must not sit invisibly on the deck
    // stencil beforehand. Once the incident is visible, it becomes solid.
    const incident = this.scene?.incident;
    if (this.area === 'promenade' && incident && !incident.active) {
      return this._solidCache.filter((c) => c.kind !== 'rupture');
    }
    return this._solidCache;
  }

  crewColliders(except = null) {
    const out = this.solidColliders().slice();
    for (const n of this.npcs || []) {
      if (n === except || (n.def.area || 'promenade') !== this.area) continue;
      out.push(n.collider);
    }
    if (this.area === 'promenade') {
      // A closed module door is a wall to a walking crew member too; they will
      // pick another patrol point instead of stepping through the plate.
      for (const d of this.doors || []) {
        if (d.open > 0.28) continue;
        out.push({ x: d.x, z: d.z, w: d.w, d: 0.34, h: 2.8, kind: 'door' });
      }
    }
    // A visible vehicle is the player's body while driving, and a parked
    // machine is still an obstacle. Crew route around its real footprint
    // instead of an invisible marker at its centre.
    const p = this.player;
    const v = this.vehicle();
    if (v && v.group.visible && v.area === this.area) {
      const inside = except && blocked(except.x, except.z, 0.3, [v.collider], 0);
      if (!inside) out.push(v.collider);
    }
    if (!p.inVehicle) out.push({ x: p.x, z: p.z, w: 0.66, d: 0.66, h: 1.8, kind: 'player' });
    return out;
  }

  playerColliders() {
    const extra = [];
    for (const n of this.npcs || []) {
      if ((n.def.area || 'promenade') === this.area) extra.push(n.collider);
    }
    if (this.area === 'promenade') {
      if (!this.player.inVehicle) extra.push(this.rover.collider);
      for (const d of this.doors || []) {
        if (d.open > 0.28) continue;
        extra.push({ x: d.x, z: d.z, w: d.w, d: 0.34, h: 2.8, kind: 'door' });
      }
    }
    if (this.area === 'circuit' && !this.player.inVehicle && this.raceVehicle) {
      extra.push(this.raceVehicle.collider);
    }
    return extra.length ? [...this.solidColliders(), ...extra] : this.solidColliders();
  }

  // Vehicles collide with the deck's static props, the living crew and the
  // other parked machines. The active vehicle is excluded so it cannot block
  // itself.
  vehicleColliders(active = null) {
    const out = this.solidColliders().filter((c) => c.kind !== 'rover');
    // A driven machine stops for a person. Without this the rover only felt
    // walls and props, so it could pass straight through the crew.
    for (const n of this.npcs || []) {
      if ((n.def.area || 'promenade') === this.area) out.push(n.collider);
    }
    if (this.area === 'promenade' && this.rover && this.rover !== active) {
      out.push(this.rover.collider);
    }
    if (this.area === 'promenade') {
      for (const d of this.doors || []) {
        if (d.open > 0.28) continue;
        out.push({ x: d.x, z: d.z, w: d.w, d: 0.34, h: 2.8, kind: 'door' });
      }
      // Ladders are climbable access, so they stay out of the walking
      // colliders; their rails and rungs still need to stop a vehicle.
      for (const l of GANTRY.ladders) {
        out.push({ x: l.x, z: l.z, w: l.w, d: l.d, h: l.top, kind: 'ladder' });
      }
    }
    if (this.area === 'circuit') {
      for (const v of Object.values(this.raceVehicles || {})) {
        if (v !== active && v.group.visible) out.push(v.collider);
      }
    }
    return out;
  }

  groundAt(x, z, feetY = 0) {
    return this.area === 'promenade' ? groundHeightAt(x, z, feetY) : 0;
  }

  // Link the service catwalk into the promenade graph through both ladders and
  // both stair flights, so a route to a gantry rig climbs instead of flying.
  buildPromenadeNav() {
    const nav = this.nav.promenade;
    const cols = this.collidersByArea.promenade;
    const y = GANTRY.y;
    for (const span of GANTRY.spans) {
      let prev = null;
      for (let x = span.x0 + 1.4; x <= span.x1 - 1.4; x += 2.6) {
        if (blocked(x, -9.2, 0.5, cols, y)) continue;
        const n = nav.add(x, -9.2, y);
        if (prev && nav.segmentClear(prev.x, prev.z, n.x, n.z, y, cols)) nav.link(prev, n);
        prev = n;
      }
    }
    for (const l of GANTRY.ladders) {
      linkLadder(nav, { x: l.x, z: l.z + 0.45 }, { x: l.x, z: l.topZ, y });
    }
    for (const st of GANTRY.stairs) {
      const zc = (st.z0 + st.z1) / 2;
      const lowX = st.highX === st.x1 ? st.x0 - 0.7 : st.x1 + 0.7;
      const toe = nav.nearest(lowX, zc, 0);
      const low = nav.add(lowX, zc, 0);
      if (toe) nav.link(low, toe);
      const head = nav.nearest(st.highX, zc, 2.6);
      const high = nav.add(st.highX, zc, 2.6);
      if (head) nav.link(high, head);
      nav.link(low, high, 2.6);
    }
  }

  loadNumber(key) {
    try {
      const v = Number(localStorage.getItem(key));
      return Number.isFinite(v) && v > 0 ? v : null;
    } catch { return null; }
  }

  saveNumber(key, value) {
    try { localStorage.setItem(key, String(value)); } catch { /* private mode */ }
  }

  loadRaceVehicle() {
    try {
      const id = localStorage.getItem('helix.race.vehicle');
      return VEHICLE_BY_ID[id] ? id : 'vector';
    } catch { return 'vector'; }
  }

  loadRaceTrack() {
    try {
      const id = localStorage.getItem('helix.race.track');
      return TRACK_BY_ID[id] ? id : 'velocity';
    } catch { return 'velocity'; }
  }

  loadRaceBests() {
    const out = {};
    try {
      // Times from a removed circuit are not comparable with the Deck 11
      // events. Reset them once when the set of circuits changes.
      const version = 'deck11';
      const savedVersion = localStorage.getItem('helix.race.laps');
      if (savedVersion !== version) {
        localStorage.setItem('helix.race.laps', version);
        localStorage.removeItem('helix.race.bests');
        localStorage.removeItem('helix.race.best');
        return out;
      }
      const raw = JSON.parse(localStorage.getItem('helix.race.bests') || '{}');
      for (const t of TRACK_LIST) {
        // Endurance times keep the bare track key; sprints live beside them.
        for (const key of [t.id, `${t.id}:sprint`]) {
          const v = Number(raw[key]);
          if (Number.isFinite(v) && v > 0) out[key] = v;
        }
      }
    } catch { /* private mode */ }
    return out;
  }

  saveRaceBests() {
    try { localStorage.setItem('helix.race.bests', JSON.stringify(this.race.bestByTrack)); } catch { /* private mode */ }
  }

  loadRaceMode() {
    try { return localStorage.getItem('helix.race.mode') === 'endurance' ? 'endurance' : 'sprint'; } catch { return 'sprint'; }
  }

  saveRaceMode() {
    try { localStorage.setItem('helix.race.mode', this.raceMode); } catch { /* private mode */ }
  }

  // Sprint is the default event so a short session can finish something; the
  // full-distance run keeps its own records under the bare track key.
  raceLaps(track = this.raceTrack()) {
    return this.raceMode === 'sprint' ? SPRINT_LAPS : (track?.laps || SPRINT_LAPS);
  }

  raceBestKey(track = this.raceTrack()) {
    return this.raceMode === 'sprint' ? `${track.id}:sprint` : track.id;
  }

  raceBest(track = this.raceTrack()) {
    return this.race.bestByTrack[this.raceBestKey(track)] || null;
  }

  setRaceMode(mode) {
    const next = RACE_MODES.some((m) => m.id === mode) ? mode : 'sprint';
    if (next === this.raceMode) return;
    if (this.race.active) {
      this.ui.toast('FINISH OR CANCEL THE RUN BEFORE CHANGING MODE', 'bad');
      this.audio.blip();
      return;
    }
    this.raceMode = next;
    this.saveRaceMode();
    this.race.best = this.raceBest();
    if (!this.race.active) this.race.laps = this.raceLaps();
    this.audio.blip();
    this.ui.refreshLife();
    this.ui.updateRace(this.race);
    this.ui.toast(next === 'sprint'
      ? `SPRINT · ${SPRINT_LAPS} LAPS · SHORT SITTING`
      : `ENDURANCE · FULL DISTANCE · SEPARATE RECORD`, 'amber');
  }

  loadCredits() {
    try {
      const v = Number(localStorage.getItem('helix.credits'));
      return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
    } catch { return 0; }
  }

  saveCredits() {
    try { localStorage.setItem('helix.credits', String(this.jobBoard.credits)); } catch { /* private mode */ }
  }

  loadWardrobe() {
    const base = defaultWardrobe();
    try {
      const raw = JSON.parse(localStorage.getItem('helix.wardrobe') || '{}');
      for (const slot of WARDROBE_SLOTS) {
        const owned = Array.isArray(raw.owned?.[slot.id]) ? raw.owned[slot.id] : [];
        const valid = owned.filter((id) => WARDROBE_ITEMS[id]?.slot === slot.id);
        base.owned[slot.id] = [...new Set([slot.items[0].id, ...valid])];
        const equipped = raw.equipped?.[slot.id];
        base.equipped[slot.id] = base.owned[slot.id].includes(equipped) ? equipped : base.owned[slot.id][0];
      }
    } catch { /* first shift or private mode */ }
    return base;
  }

  saveWardrobe() {
    try { localStorage.setItem('helix.wardrobe', JSON.stringify(this.wardrobe)); } catch { /* private mode */ }
  }

  selectRole(roleId) {
    if (ROLE_BY_ID[roleId]) this.selectedRoleId = roleId;
    return ROLE_BY_ID[this.selectedRoleId];
  }

  careerRole() {
    return ROLE_BY_ID[this.career?.roleId || this.selectedRoleId] || defaultRole();
  }

  // ---------- clean work ----------
  // The clean band is a small, optional skill moment on real work. Holding to
  // the end still finishes the job; releasing inside the green band pays extra.
  // Wellbeing widens the window, so a rested crew member has steadier hands.
  cleanWindow() {
    const wellbeing = this.life?.wellbeing ?? 60;
    return 0.16 + clamp((wellbeing - 50) / 50, 0, 1) * 0.08;
  }

  cleanBand() {
    const width = this.cleanWindow();
    const max = 0.84;
    return { min: max - width, max, width };
  }

  isCleanAct(f) {
    return !!f && f.enabled && f.hold >= 1.2
      && ['duty', 'emergency', 'job', 'eva-task', 'call'].includes(f.act);
  }

  // Fitness is a real stat, not a decoration: it gives a small walking and
  // sprint edge. The bonus is positive-only, so a low stat never punishes.
  lifeSpeedBoost() {
    const fitness = this.life?.fitness ?? 55;
    return 1 + clamp((fitness - 50) / 50, 0, 1) * 0.08;
  }

  // ---------- shift order ----------
  assignShiftOrder(previous = null) {
    const c = this.career;
    if (!c) return;
    let id = 'clean-sweep';
    if (c.day > 1) {
      // Clean Sweep is the day-one teacher. After that, rotate the optional
      // goal and avoid repeating yesterday's pick.
      const pool = SHIFT_ORDERS.filter((o) => o.id !== 'clean-sweep' && o.id !== previous);
      const pick = pool[Math.floor(c.rng() * pool.length)] || SHIFT_ORDERS[1];
      id = pick.id;
    }
    c.order = { id, done: false, failed: false };
  }

  shiftOrderProgress() {
    const c = this.career;
    if (!c || !c.order) return null;
    const def = SHIFT_ORDER_BY_ID[c.order.id];
    if (!def) return null;
    let value = 0;
    let target = 1;
    let text = '';
    if (def.id === 'clean-sweep') {
      value = Math.min(2, c.cleanCloses || 0);
      target = 2;
      text = `${value}/2 clean closes`;
    } else if (def.id === 'station-pride') {
      const best = this.operations ? Math.round(Math.max(...Object.values(this.operations.rooms))) : 0;
      value = Math.min(90, best);
      target = 90;
      text = `best deck ${best}% / 90%`;
    } else if (def.id === 'extra-mile') {
      value = Math.min(1, c.jobsDone || 0);
      text = `${value}/1 contract`;
    } else if (def.id === 'breathing-room') {
      value = Math.min(1, c.activitiesDone || 0);
      text = `${value}/1 break`;
    } else if (def.id === 'own-two-feet') {
      const done = c.duties.filter((d) => d.done).length;
      value = Math.min(done, c.duties.length);
      target = c.duties.length;
      text = `${value}/${c.duties.length} duties · rover ${c.usedRover ? 'USED' : 'parked'}`;
    }
    const done = !!c.order.done;
    const failed = !!c.order.failed;
    return {
      def, done, failed, value, target, text,
      pct: target ? clamp(value / target, 0, 1) : 0,
      complete: !done && !failed && value >= target,
    };
  }

  checkShiftOrder() {
    const c = this.career;
    if (!c || c.ending) return;
    const progress = this.shiftOrderProgress();
    if (!progress || !progress.complete) return;
    c.order.done = true;
    c.performance = clamp(c.performance + progress.def.reward.performance, 0, 100);
    this.jobBoard.credits += progress.def.reward.credits;
    this.saveCredits();
    this.saveCareer();
    this.audio.seal();
    this.ui.toast(`SHIFT ORDER COMPLETE · ${progress.def.title.toUpperCase()} · +${progress.def.reward.credits} CR`, 'good');
    this.emit(`Shift order met: ${progress.def.title}. +${progress.def.reward.credits} credits and +${progress.def.reward.performance} performance.`, 'good', 'CAREER');
    this.ui.refreshDuties();
  }

  // A break is voluntary. It still counts for the daily order, so the career
  // board can point a player at the life and recreation systems without
  // making them mandatory.
  noteBreak() {
    const c = this.career;
    if (!c || c.ending) return;
    c.activitiesDone = (c.activitiesDone || 0) + 1;
    this.checkShiftOrder();
  }

  // ---------- station condition ----------
  // The condition average is the station's health. Duties raise their deck and
  // its service; the review pays a dividend for the uplift the shift made.
  stationCondition() {
    const o = this.operations;
    if (!o) return 100;
    // Deck condition is the work the player physically does. The service
    // systems drift toward their own targets each tick, so including them
    // would pay a dividend for the passage of time rather than for the shift.
    const values = Object.values(o.rooms).map(Number).filter(Number.isFinite);
    if (!values.length) return 100;
    return values.reduce((sum, v) => sum + v, 0) / values.length;
  }

  stationUplift() {
    const c = this.career;
    if (!c) return 0;
    const start = Number.isFinite(Number(c.stationStart)) ? Number(c.stationStart) : this.stationCondition();
    return Math.round((this.stationCondition() - start) * 10) / 10;
  }

  beginCareer() {
    this.career = createCareer(this.selectedRoleId, this.plan.seed);
    this.career.emergencyChecked = false;
    this.career.elapsed = 0;
    this.clearCareerSave();
    this.prepareCareerStation();
    this.prepareCareerDay();
  }

  // A new day resets only the day counters. The station condition carries over
  // from the last shift, so work has a life beyond the review screen.
  prepareCareerDay() {
    const c = this.career;
    if (!c) return;
    const previous = c.order?.id || c.lastReview?.order?.id || null;
    c.order = null;
    c.call = null;
    c.callStarted = false;
    c.cleanCloses = 0;
    c.jobsDone = 0;
    c.activitiesDone = 0;
    c.usedRover = false;
    c.stationStart = Math.round(this.stationCondition() * 10) / 10;
    this.assignShiftOrder(previous);
  }

  // Every career day starts on a working station: the duties are the work,
  // not a pile of unrelated start-of-shift faults. Faults still appear later
  // if a duty goes unresolved, and emergency calls remain rare.
  prepareCareerStation() {
    this.clockMinutes = 6 * 60;
    this.state.power = true;
    this.state.breakers = new Set(BREAKERS.map((b) => b.id));
    this.state.comms = true;
    this.state.sealed = true;
    this.state.clamp = true;
    this.state.airlock = true;
    this.state.tasks = new Set(this.plan.optionals.map((t) => t.id));
    this.scene.setAux(true);
    for (let i = 0; i < 3; i++) this.scene.setSection(i, true);
    this.scene.sealLeak();
    this.scene.openAirlock();
    this.scene.setComms(true);
    this.scene.setClamp(true);
    this.scene.setCell(false);
    this.scene.setCanister(false);
    for (const t of this.plan.optionals) this.scene.setTaskDone(t.id);
    this.incidentSeen = false;
    this.incidentTimer = 0;

    if (this.operations) {
      for (const id of Object.keys(this.operations.systems)) this.operations.systems[id] = 78;
      for (const id of Object.keys(this.operations.rooms)) this.operations.rooms[id] = 84;
      this.operations.faults = [];
      this.operations.nextFault = 999;
      // A resumed day keeps the station it left, so condition and the review
      // dividend do not jump backwards on a reload.
      const saved = this.career?.station;
      if (saved) {
        for (const [id, value] of Object.entries(saved.systems || {})) {
          if (this.operations.systems[id] !== undefined && Number.isFinite(Number(value))) {
            this.operations.systems[id] = clamp(Number(value), 0, 100);
          }
        }
        for (const [id, value] of Object.entries(saved.rooms || {})) {
          if (this.operations.rooms[id] !== undefined && Number.isFinite(Number(value))) {
            this.operations.rooms[id] = clamp(Number(value), 0, 100);
          }
        }
      }
      if (this.jobBoard) {
        this.jobBoard.active = null;
        this.jobBoard.available = this.jobBoard.available.filter((j) => !j.faultId);
      }
      this.ui.updateOperations();
    }

    this.ui.setPhase('ON SHIFT');
  }

  // ---------- saved career day ----------
  loadCareerSave() {
    try {
      const raw = localStorage.getItem(CAREER_SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  // The briefing only needs the promise of the saved day, not the whole state.
  savedCareerSummary() {
    const career = careerFromSave(this.loadCareerSave());
    if (!career) return null;
    return {
      day: career.day,
      role: (ROLE_BY_ID[career.roleId] || defaultRole()).title,
      done: career.duties.filter((d) => d.done).length,
      total: career.duties.length,
      review: !!(career.ending && career.lastReview),
    };
  }

  saveCareer() {
    if (!this.career || this.careerAbandoned) return;
    const station = this.operations
      ? { systems: { ...this.operations.systems }, rooms: { ...this.operations.rooms } }
      : null;
    const payload = careerSavePayload(this.career, this.life, station);
    if (!payload) return;
    const area = this.area === 'exterior' || !AREAS[this.area] ? 'promenade' : this.area;
    payload.area = area;
    // Outside the hull is not a safe place to reopen a shift, so a walk in the
    // suit resumes at the promenade lift instead.
    if (this.area !== 'exterior') {
      const x = Number(this.player?.x);
      const z = Number(this.player?.z);
      if (Number.isFinite(x) && Number.isFinite(z) && !blocked(x, z, 0.55, this.collidersByArea[area])) {
        payload.x = x;
        payload.z = z;
      }
    }
    try { localStorage.setItem(CAREER_SAVE_KEY, JSON.stringify(payload)); } catch { /* private mode */ }
  }

  clearCareerSave() {
    try { localStorage.removeItem(CAREER_SAVE_KEY); } catch { /* private mode */ }
  }

  resumeCareer() {
    const saved = this.loadCareerSave();
    const career = careerFromSave(saved);
    if (!career) return false;
    this.selectedRoleId = career.roleId;
    this.career = career;
    this.life = lifeFromSave(saved.life);
    this.prepareCareerStation();
    if (!this.career.order) this.assignShiftOrder(this.career.lastReview?.order?.id || null);
    if (this.career.stationStart == null) this.career.stationStart = Math.round(this.stationCondition() * 10) / 10;
    const area = AREAS[saved.area] ? saved.area : 'promenade';
    const x = Number(saved.x);
    const z = Number(saved.z);
    const safe = Number.isFinite(x) && Number.isFinite(z)
      && !blocked(x, z, 0.55, this.collidersByArea[area]);
    if (safe) this.enterArea(area, { x, z, yaw: this.plan.spawn.yaw });
    else this.enterArea(area);
    // A day resumed at its review never runs updateCareer again, so its clock
    // has to be placed here rather than left at the start of the shift.
    const ratio = clamp(career.elapsed / career.daySeconds, 0, 1);
    this.clockMinutes = 6 * 60 + ratio * 12 * 60;
    return true;
  }

  updateCareer(dt) {
    const c = this.career;
    if (!c || c.ending) return;
    c.elapsed += dt;
    this.careerSaveT = (this.careerSaveT || 0) + dt;
    if (this.careerSaveT > 5) {
      this.careerSaveT = 0;
      this.saveCareer();
    }
    const ratio = clamp(c.elapsed / c.daySeconds, 0, 1);
    this.clockMinutes = 6 * 60 + ratio * 12 * 60;

    if (!c.emergencyChecked && c.elapsed > 2) {
      c.emergencyChecked = true;
      c.emergency = rollEmergency(c, this.careerRole());
      if (c.emergency) this.startEmergency(c.emergency);
    }

    if (c.emergency && !c.emergency.resolved) {
      c.emergency.timeLeft = Math.max(0, c.emergency.timeLeft - dt);
      if (c.emergency.timeLeft <= 0) this.failEmergency();
    }

    // One crew call per day, after the player has settled into the shift. It is
    // optional: a missed call closes quietly and never touches performance.
    if (!c.callStarted && c.elapsed > c.daySeconds * 0.3) {
      c.callStarted = true;
      if (c.day > 1 && (!c.emergency || c.emergency.resolved) && c.rng() < 0.7) {
        this.startCrewCall();
      }
    }
    if (c.call && !c.call.resolved) {
      c.call.timeLeft = Math.max(0, c.call.timeLeft - dt);
      if (c.call.timeLeft <= 0) this.missCrewCall();
    }

    // A race that is already on the clock outlives the shift boundary: the
    // review waits for the flag instead of cancelling a long event with no
    // result. The next update after the race closes ends the day as usual.
    if (c.elapsed >= c.daySeconds) {
      if (this.race?.active) {
        if (!c.overtime) {
          c.overtime = true;
          this.ui.toast('SHIFT OVERRUN · REVIEW HELD FOR THE FLAG', 'amber');
          this.emit('The shift clock has run out. The review waits until the race is flagged.', 'dim', 'CAREER');
        }
      } else {
        this.endDay();
      }
    }
  }

  startEmergency(em) {
    this.audio.alarm();
    this.ui.announce(`EMERGENCY · ${em.title} · ${em.location}`, 'bad');
    this.ui.toast(`EMERGENCY · ${em.title}`, 'bad');
    this.emit(`Emergency at ${em.location}: ${em.title}. The response window is ninety seconds.`, 'bad', 'OPS');
  }

  failEmergency() {
    const c = this.career;
    if (!c || !c.emergency || c.emergency.resolved) return;
    c.emergency.resolved = true;
    c.emergency.failed = true;
    c.performance = clamp(c.performance - 14, 0, 100);
    this.saveCareer();
    this.audio.failure();
    this.ui.announce(`EMERGENCY MISSED · ${c.emergency.title}`, 'bad');
    this.ui.toast('EMERGENCY WINDOW CLOSED · PERFORMANCE HIT', 'bad');
    this.emit(`${c.emergency.title} went unanswered. The review will reflect it.`, 'bad', 'OPS');
  }

  resolveEmergency(clean = false) {
    const c = this.career;
    if (!c || !c.emergency || c.emergency.resolved) return;
    c.emergency.resolved = true;
    c.emergency.done = true;
    c.emergenciesResolved += 1;
    c.performance = clamp(c.performance + 5 + (clean ? 2 : 0), 0, 100);
    this.saveCareer();
    this.audio.seal();
    this.ui.announce(`EMERGENCY RESOLVED · ${c.emergency.title}`, 'good');
    this.ui.toast(clean ? 'CLEAN RESPONSE · EMERGENCY RESOLVED · +2 PERF' : 'EMERGENCY RESOLVED · RESPONSE LOGGED', 'good');
    this.emit(clean
      ? `${c.emergency.title} resolved cleanly inside the response window. Steady hands under pressure.`
      : `${c.emergency.title} resolved inside the response window.`, 'good', 'OPS');
    this.ui.refreshDuties();
  }

  // ---------- crew call ----------
  startCrewCall() {
    const c = this.career;
    if (!c || c.call || c.ending) return;
    // Stay off every duty site, done or open, so a call is a detour to a
    // different fixture rather than a repeat of the work just finished.
    const blocked = new Set(c.duties.map((d) => `${d.area}:${d.site}`));
    if (c.emergency && !c.emergency.resolved) blocked.add(`${c.emergency.area}:${c.emergency.site}`);
    const pool = CREW_CALLS.filter((def) => !blocked.has(`${def.area}:${def.site}`));
    if (!pool.length) return;
    const def = pool[Math.floor(c.rng() * pool.length)];
    const site = JOB_SITES[def.area]?.[def.site];
    if (!site) return;
    c.call = {
      ...def, x: site.x, y: site.y || 0, z: site.z, location: site.name,
      limit: 120, timeLeft: 120, resolved: false, done: false, missed: false,
    };
    this.saveCareer();
    this.audio.comms();
    this.ui.announce(`CREW CALL · ${def.crew.toUpperCase()} · ${def.title.toUpperCase()} · ${AREAS[def.area].short}`, 'amber');
    this.ui.toast(`CREW CALL · ${def.title.toUpperCase()} · 2:00`, 'amber');
    this.emit(`CREW CALL · ${def.title.toUpperCase()} · ${site.name}. ${def.crew.toUpperCase()} is asking. Two minutes, no penalty if you are busy.`, 'dim', 'CREW');
    this.npcSay(def.crew, def.blurb, 'dim');
    this.ui.refreshDuties();
  }

  missCrewCall() {
    const c = this.career;
    const call = c?.call;
    if (!call || call.resolved) return;
    call.resolved = true;
    call.missed = true;
    this.saveCareer();
    this.ui.toast('CREW CALL CLOSED · NO PENALTY', 'dim');
    this.emit(`${call.crew.toUpperCase()} handled the call without you: ${call.title}. The shift moves on.`, 'dim', 'CREW');
    this.ui.refreshDuties();
  }

  resolveCrewCall(clean = false) {
    const c = this.career;
    const call = c?.call;
    if (!call || call.resolved) return;
    call.resolved = true;
    call.done = true;
    c.performance = clamp(c.performance + 1.5, 0, 100);
    this.jobBoard.credits += call.reward + (clean ? 5 : 0);
    if (this.life) {
      this.life.wellbeing = clamp(this.life.wellbeing + 2, 0, 100);
      this.ui.refreshLife();
    }
    this.gainTrust(call.trust, 1);
    this.saveCredits();
    this.saveCareer();
    this.audio.seal();
    this.ui.toast(`CREW CALL COMPLETE · +${call.reward + (clean ? 5 : 0)} CR · +${call.trust.toUpperCase()} TRUST`, 'good');
    this.emit(`${call.crew.toUpperCase()} owes you one. ${call.title} is off the list at ${call.location}${clean ? ' · clean work' : ''}.`, 'good', 'CREW');
    this.npcSay(call.crew, 'That is the second thing off my list. I owe you one.', 'good');
    this.ui.refreshDuties();
    this.checkShiftOrder();
  }

  completeDuty(id, clean = false) {
    const c = this.career;
    if (!c) return;
    const duty = c.duties.find((d) => d.id === id && !d.done);
    if (!duty) return;
    duty.done = true;
    duty.clean = !!clean;
    if (clean) c.cleanCloses = (c.cleanCloses || 0) + 1;
    c.performance = clamp(c.performance + DUTY_REWARD.performance + (clean ? 1.5 : 0), 0, 100);
    this.boostStation(duty.area, DUTY_REWARD.deck, null, DUTY_REWARD.system);
    this.saveCareer();
    this.audio.seal();
    this.ui.toast(clean
      ? `CLEAN CLOSE · ${duty.title.toUpperCase()} · +3 PERF`
      : `DUTY COMPLETE · ${duty.title.toUpperCase()}`, 'good');
    const next = c.duties.find((d) => !d.done);
    this.emit(clean
      ? `${duty.title} closed with clean work on ${AREAS[duty.area].short}.${next ? ` Next: ${next.title} · ${AREAS[next.area].short}.` : ' All duties closed.'}`
      : next
        ? `${duty.title} closed on ${AREAS[duty.area].short}. Next: ${next.title} · ${AREAS[next.area].short}.`
        : `All ${c.duties.length} duties closed. Open the career board (J) to request the review.`,
      'good', this.careerRole().dept.toUpperCase());
    this.checkShiftOrder();
    this.ui.refreshDuties();
    this.focus = this.focusFor();
    this.scene.setFocus(this.focus);
  }

  endDay() {
    const c = this.career;
    if (!c) return;
    // The review button is also the recovery path. If the day already ended but
    // its review was dismissed or never painted, reopen the saved review. The
    // payroll must not run twice.
    if (c.ending) {
      if (c.lastReview) {
        this.ui.showDayReview(c.lastReview);
        document.exitPointerLock?.();
      }
      return;
    }
    if (this.range.active) this.endRange();
    if (this.training.active) this.endTraining();
    if (this.race.active) this.cancelRace(false);
    c.ending = true;
    const role = this.careerRole();
    const total = c.duties.length;
    const done = c.duties.filter((d) => d.done).length;
    const faults = Math.min(4, this.operations?.faults?.length || 0);
    // A timer that ran out is already marked resolved, but it still counts as a
    // missed emergency in the review.
    const emergencyMissed = !!(c.emergency && (c.emergency.failed || !c.emergency.resolved));
    const score = clamp(Math.round(33 + (done / Math.max(1, total)) * 58 + c.emergenciesResolved * 5 - faults * 5 - (emergencyMissed ? 18 : 0)), 0, 100);
    // Payroll follows the shift that was worked: the daily rate is earned duty by
    // duty, so an empty day pays nothing and a full day pays what it always did.
    // The parts are kept for the review, which spells the total out.
    const payBase = Math.round(role.pay * (done / Math.max(1, total)));
    const payDuties = done * DUTY_REWARD.credits;
    const payEmergency = c.emergenciesResolved * 30;
    const station = Math.round(this.stationCondition());
    const stationUplift = this.stationUplift();
    const stationBonus = stationUplift >= 1.5 ? 20 : stationUplift >= 0.8 ? 10 : 0;
    const pay = payBase + payDuties + payEmergency + stationBonus;
    let outcome = 'steady';
    let nextRoleId = c.roleId;
    let message = 'A steady day. The station expects the same tomorrow.';

    if (score >= PROMOTION_SCORE && done === total) {
      if (role.next && ROLE_BY_ID[role.next]) {
        nextRoleId = role.next;
        outcome = 'promotion';
        message = `Promotion approved. You are moving from ${role.title} to ${ROLE_BY_ID[role.next].title}.`;
      } else {
        c.grade += 1;
        outcome = 'promotion';
        message = `Merit increase approved. You remain ${role.title}, now at grade ${c.grade}.`;
      }
    } else if (score < 45) {
      // Day one is the tutorial: no warning, no demotion, ladder starts tomorrow.
      if (c.day <= 1) {
        message = 'Day one counts as training. Close one duty tomorrow — the duties screen lists the deck and the steps.';
      } else {
        c.warnings += 1;
        if (c.warnings >= 2 || score < 22) {
          outcome = 'sacked';
          message = 'The review board has ended your contract. The station cannot carry an unfilled role.';
        } else if (role.prev && ROLE_BY_ID[role.prev]) {
          nextRoleId = role.prev;
          outcome = 'demotion';
          message = `Performance below standard. You are being moved to ${ROLE_BY_ID[role.prev].title} with a formal improvement plan.`;
        } else {
          c.grade = Math.max(1, c.grade - 1);
          outcome = 'warning';
          message = 'Performance below standard. This is a formal warning; the next poor review ends the contract.';
        }
      }
    }

    c.roleId = nextRoleId;
    c.performance = Math.round(c.performance * 0.25 + score * 0.75);
    const orderDef = c.order ? SHIFT_ORDER_BY_ID[c.order.id] : null;
    c.lastReview = {
      day: c.day, role, nextRole: ROLE_BY_ID[nextRoleId], done, total, faults,
      emergencyMissed, emergenciesResolved: c.emergenciesResolved, score, pay, payBase, payDuties, payEmergency,
      station, stationStart: c.stationStart, stationUplift, stationBonus,
      order: orderDef ? { id: orderDef.id, title: orderDef.title, done: !!c.order.done, failed: !!c.order.failed } : null,
      outcome, message,
      fired: outcome === 'sacked', warnings: c.warnings,
    };
    this.jobBoard.credits += pay;
    this.saveCredits();
    this.saveCareer();
    this.keys.clear();
    this.mouseDown = false;
    this.audio.directive();
    if (this.ui.boardOpen) this.ui.showJobs(false);
    this.ui.showDayReview(c.lastReview);
    document.exitPointerLock?.();
  }

  nextDay() {
    const c = this.career;
    if (!c || !c.lastReview || c.lastReview.fired) return;
    c.day += 1;
    c.grade = Math.max(1, c.grade);
    c.elapsed = 0;
    c.ending = false;
    c.overtime = false;
    c.lastReview = null;
    if (this.life) {
      this.life.used = {};
      this.life.energy = clamp(this.life.energy + 15, 0, 100);
      this.lifeGuideId = null;
    }
    this.endRange();
    this.endTraining();
    c.emergency = null;
    c.emergencyChecked = false;
    c.emergenciesResolved = 0;
    const previousDuties = (c.duties || []).map((d) => d.templateId).filter(Boolean);
    c.dutyHistory = [...(c.dutyHistory || []), previousDuties].slice(-5);
    c.duties = generateDuties(this.careerRole(), c.rng, DAILY_DUTIES, {
      day: c.day,
      grade: c.grade,
      previous: previousDuties,
      history: c.dutyHistory,
    });
    c.performance = clamp(c.performance, 0, 100);
    this.prepareCareerDay();
    this.clockMinutes = 6 * 60;
    this.ui.hideDayReview();
    this.ui.refreshDuties();
    this.ui.refreshLife();
    this.ui.refreshJobs();
    this.ui.chapter(`DAY ${String(c.day).padStart(2, '0')}`, this.careerRole().title.toUpperCase(), `${this.careerRole().dept.toUpperCase()} · PAY ${this.careerRole().pay} CR ON A FULL DAY`);
    this.saveCareer();
    this.ui.toast(`DAY ${c.day} · ${this.careerRole().title.toUpperCase()}`, 'amber');
    this.emit(`Day ${c.day} begins. ${this.careerRole().title}, ${this.careerRole().dept} department.`, 'dim', 'CAREER');
    this.requestLock();
  }

  quitCareer() {
    // The reload fires pagehide, which would write the day straight back.
    this.careerAbandoned = true;
    this.clearCareerSave();
    window.location.reload();
  }

  // ---------- deck 11: racing, range and training ----------
  vehicle() {
    return this.area === 'circuit' ? (this.raceVehicle || this.rover) : this.rover;
  }

  raceTrack() {
    return TRACK_BY_ID[this.race?.trackId] || TRACK_LIST[0];
  }

  loadRivalCount() {
    try {
      const n = Number(localStorage.getItem('helix.race.rivals'));
      return Number.isFinite(n) ? clamp(Math.round(n), 0, 3) : 2;
    } catch {
      return 2;
    }
  }

  setRivalCount(n) {
    if (this.race.active) return;
    this.rivalCount = clamp(Math.round(n), 0, 3);
    try { localStorage.setItem('helix.race.rivals', String(this.rivalCount)); } catch { /* private mode */ }
    this.audio.blip();
    this.ui.refreshLife();
    this.ui.toast(this.rivalCount
      ? `FIELD SET · ${this.rivalCount} RIVAL${this.rivalCount > 1 ? 'S' : ''}`
      : 'FIELD SET · SOLO RUN', 'amber');
    // Re-grid immediately if the player is already sitting on a machine.
    if (this.player.inVehicle) this.deployRivals(this.raceTrack());
  }

  deployRivals(t) {
    if (!t) return;
    const parent = this.scene.areas[t.area];
    for (const rival of this.rivals) {
      if (rival.index < (this.rivalCount || 0)) rival.deploy(t, parent);
      else rival.hide();
    }
  }

  hideRivals() {
    for (const rival of this.rivals) rival.hide();
  }

  // Position is the lap/gate each machine has reached, with the player's next
  // gate counted the same way as a rival's target. Ties go to the player.
  // `named` is only set on the flag, where the result prints who was where.
  racePosition(named = false) {
    const n = this.raceTrack().gates.length;
    const mine = (this.race.lap - 1) * n + this.race.next;
    const ahead = named ? [] : null;
    const behind = named ? [] : null;
    let place = 1;
    let field = 1;
    for (const rival of this.rivals) {
      if (!rival.group.visible) continue;
      field += 1;
      const up = rival.progress() > mine + 0.0001;
      if (up) place += 1;
      if (named) (up ? ahead : behind).push(rival.def.name);
    }
    return named ? { place, field, ahead, behind } : { place, field };
  }

  // Bracket keys cycle the circuits that share the deck the player is on.
  cycleTrack(dir = 1) {
    const tracks = TRACK_LIST.filter((t) => t.area === this.raceTrack().area);
    if (tracks.length < 2) return;
    const i = tracks.findIndex((t) => t.id === this.race.trackId);
    const next = tracks[(i + dir + tracks.length) % tracks.length];
    if (next && next.id !== this.race.trackId) this.enterTrack(next.id);
  }

  selectRaceVehicle(id) {
    if (!VEHICLE_BY_ID[id] || this.race?.active) return;
    this.raceVehicleId = id;
    this.raceVehicle = this.raceVehicles[id];
    try { localStorage.setItem('helix.race.vehicle', id); } catch { /* private mode */ }
    this.audio.blip();
    this.ui.refreshLife();
    this.ui.toast(`MACHINE SELECTED · ${VEHICLE_BY_ID[id].name.toUpperCase()}`, 'amber');
  }

  enterTrack(id) {
    const t = TRACK_BY_ID[id];
    if (!t || !this.started) return;
    if (this.range.active) this.endRange();
    if (this.training.active) this.endTraining();
    if (this.race.active) this.cancelRace(false);
    if (this.ui.boardOpen) this.ui.showJobs(false);
    this.race.trackId = id;
    this.race.best = this.raceBest(t);
    this.scene.setRaceTrack(id);
    if (this.area !== t.area) {
      this.pendingRace = id;
      this.travelTo(t.area);
      return;
    }
    this.deployRace(t);
  }

  deployRace(t) {
    if (!t) return;
    if (this.player.inVehicle) this.vehicle().exit();
    this.player.inVehicle = false;
    this.race.trackId = t.id;
    this.race.active = false;
    this.race.next = 1;
    this.race.lap = 1;
    this.race.time = 0;
    this.race.last = null;
    this.race.cooldown = 0;
    this.scene.setRaceTrack(t.id);
    const v = this.vehicle();
    v.x = t.start.x;
    v.z = t.start.z;
    v.heading = t.start.heading;
    v.speed = 0;
    v.place();
    v.enter();
    this.player.inVehicle = true;
    this.deployRivals(t);
    this.player.placeAt(t.start.x, t.start.z, t.start.heading);
    this.player.camInit = false;
    this.look.yaw = t.start.heading;
    this.look.offset = 0;
    this.look.pitch = -0.04;
    this.keys.clear();
    this.mouseDown = false;
    this.race.laps = this.raceLaps(t);
    this.race.best = this.raceBest(t);
    this.scene.setRaceState(-1);
    this.ui.updateRace(this.race);
    this.ui.refreshLife();
    this.ui.toast(`${t.name.toUpperCase()} · ${this.race.laps} LAPS · DRIVE THROUGH START`, 'amber');
    this.emit(`${t.name} loaded. ${this.race.laps} laps (${this.raceMode}); ${this.rivalCount ? `${this.rivalCount} rival${this.rivalCount > 1 ? 's' : ''}` : 'solo'}; [ ] cycles circuits.`, 'dim', 'RACE');
    this.requestLock();
  }

  enterArena(mode) {
    if (!this.started || !mode) return;
    if (this.range.active) this.endRange();
    if (this.training.active) this.endTraining();
    if (this.race.active) this.cancelRace(false);
    if (this.ui.boardOpen) this.ui.showJobs(false);
    if (this.area !== 'rec') {
      this.pendingArena = mode;
      this.travelTo('rec');
      return;
    }
    if (mode === 'range') this.startRange();
    else this.startTraining();
  }

  startRange() {
    if (!this.started || this.area !== 'rec' || this.paused || this.dying > 0) return;
    if (this.player.inVehicle) {
      this.vehicle().exit();
      this.player.inVehicle = false;
    }
    const r = this.range;
    r.active = true;
    r.shots = 0;
    r.hits = 0;
    r.time = 0;
    r.cooldown = 0;
    r.last = null;
    r.weapon = RANGE_WEAPON_BY_ID[r.weapon] ? r.weapon : RANGE_WEAPONS[0].id;
    const spec = this.rangeWeapon();
    this.scene.resetRangeTargets();
    this.player.setRangeTool(true);
    this.player.setRangeWeapon(spec);
    this.player.placeAt(REC_RANGE.start.x, REC_RANGE.start.z, REC_RANGE.start.heading);
    this.player.camInit = false;
    this.look.yaw = REC_RANGE.start.heading;
    this.look.pitch = -0.02;
    this.keys.clear();
    this.mouseDown = false;
    this.range.active = true;
    this.ui.updateRange(r);
    this.ui.toast(`LONG RANGE · ${spec.name.toUpperCase()} · 1-4 SWAP · LMB FIRE`, 'amber');
    this.emit(`Long range live. ${spec.name}; ${spec.tip.toLowerCase()}. Six targets at 35 m; aim assist is on.`, 'dim', 'RANGE');
    this.requestLock();
  }

  rangeWeapon() {
    return RANGE_WEAPON_BY_ID[this.range.weapon] || RANGE_WEAPONS[0];
  }

  selectRangeWeapon(id) {
    const spec = RANGE_WEAPON_BY_ID[id];
    if (!spec || !this.range.active || spec.id === this.range.weapon) return;
    this.range.weapon = spec.id;
    this.range.cooldown = 0;
    this.player.setRangeWeapon(spec);
    this.ui.updateRange(this.range);
    this.ui.toast(`${spec.name.toUpperCase()} · ${spec.tip.toUpperCase()}`, 'amber');
    this.audio.blip();
  }

  cycleRangeWeapon(dir = 1) {
    if (!this.range.active) return;
    const i = RANGE_WEAPONS.findIndex((w) => w.id === this.range.weapon);
    const next = RANGE_WEAPONS[(i + dir + RANGE_WEAPONS.length) % RANGE_WEAPONS.length];
    this.selectRangeWeapon(next.id);
  }

  endRange(reset = true) {
    if (!this.range.active && !reset) return;
    this.range.active = false;
    this.player.setRangeTool(false);
    if (reset) this.scene.resetRangeTargets();
    this.ui.updateRange(this.range);
    this.focus = this.focusFor();
  }

  fireRange() {
    const r = this.range;
    if (!r.active || r.cooldown > 0) return;
    const spec = this.rangeWeapon();
    r.cooldown = spec.cooldown;
    r.shots += 1;
    const target = this.scene.raycastRange({ assist: spec.assist, reach: spec.reach });
    let hit = false;
    if (target && !target.down) {
      this.scene.hitRangeTarget(target);
      r.hits += 1;
      hit = true;
      this.audio.blip();
    } else {
      this.audio.suit();
    }
    this.scene.rangeShotFromCamera(target, spec);
    this.ui.rangeHit?.(hit);
    this.ui.updateRange(r);
    if (r.hits >= r.total) this.finishRange();
  }

  finishRange() {
    const r = this.range;
    if (!r.active) return;
    r.active = false;
    this.player.setRangeTool(false);
    r.last = { time: r.time, hits: r.hits, shots: r.shots };
    const accuracy = r.shots ? Math.round((r.hits / r.shots) * 100) : 0;
    if (!r.best || r.time < r.best) {
      r.best = r.time;
      this.saveNumber('helix.range.best', r.time);
    }
    const l = this.life;
    if (l && !l.used[REC_RANGE.lifeKey]) {
      l.used[REC_RANGE.lifeKey] = true;
      l.wellbeing = clamp(l.wellbeing + 3, 0, 100);
      this.emit('Range session logged for wellbeing.', 'good', 'LIFE');
      this.ui.refreshLife();
    }
    this.noteBreak();
    this.ui.updateRange(r);
    this.ui.toast(`RANGE CLEAR · ${this.formatRace(r.time)} · ACC ${accuracy}%`, 'good');
    this.audio.seal();
  }

  updateRange(dt) {
    const r = this.range;
    if (!r.active) return;
    r.time += dt;
    if (r.cooldown > 0) r.cooldown = Math.max(0, r.cooldown - dt);
    const spec = this.rangeWeapon();
    if (spec.auto && this.mouseDown && r.cooldown <= 0) this.fireRange();
  }

  startTraining() {
    if (!this.started || this.area !== 'rec' || this.paused || this.dying > 0) return;
    const l = this.life;
    if (l && l.energy < TRAINING.energyCost) {
      this.ui.toast(`TRAINING NEEDS ${TRAINING.energyCost} ENERGY`, 'bad');
      return;
    }
    if (this.player.inVehicle) {
      this.vehicle().exit();
      this.player.inVehicle = false;
    }
    const t = this.training;
    t.active = true;
    t.next = 0;
    t.time = 0;
    t.last = null;
    this.scene.setTrainingState(0);
    this.player.placeAt(TRAINING.start.x, TRAINING.start.z, TRAINING.start.heading);
    this.player.camInit = false;
    this.look.yaw = TRAINING.start.heading;
    this.look.pitch = -0.04;
    this.keys.clear();
    this.mouseDown = false;
    this.ui.updateTraining(t);
    this.ui.toast('TRAINING COURSE · FOLLOW THE PADS', 'amber');
    this.emit('Training course live. Clear the pads; the raised pads need a jump.', 'dim', 'TRAINING');
    this.requestLock();
  }

  endTraining() {
    if (!this.training.active) return;
    this.training.active = false;
    this.scene.setTrainingState(-1);
    this.ui.updateTraining(this.training);
  }

  updateTraining(dt) {
    const t = this.training;
    if (!t.active) return;
    t.time += dt;
    const gate = TRAINING_GATES[t.next];
    if (!gate) return;
    const p = this.player;
    if (Math.hypot(p.x - gate.x, p.z - gate.z) > 2.9) return;
    if (gate.jump && p.y < 0.45) return;
    this.scene.flashTrainingGate?.(t.next);
    this.audio.blip();
    t.next += 1;
    if (t.next >= TRAINING_GATES.length) {
      this.finishTraining();
      return;
    }
    this.scene.setTrainingState(t.next);
    this.ui.updateTraining(t);
    this.ui.toast(`TRAINING · CP ${t.next}/${TRAINING_GATES.length}`, 'dim');
  }

  finishTraining() {
    const t = this.training;
    if (!t.active) return;
    t.active = false;
    t.last = t.time;
    if (!t.best || t.time < t.best) {
      t.best = t.time;
      this.saveNumber(TRAINING.bestKey, t.time);
    }
    const l = this.life;
    if (l) {
      l.energy = clamp(l.energy - TRAINING.energyCost, 0, 100);
      if (!l.used[TRAINING.lifeKey]) {
        l.used[TRAINING.lifeKey] = true;
        l.fitness = clamp(l.fitness + 6, 0, 100);
        l.wellbeing = clamp(l.wellbeing + 4, 0, 100);
        this.emit('Training course counts for fitness and wellbeing.', 'good', 'LIFE');
      }
      this.ui.refreshLife();
    }
    this.noteBreak();
    this.scene.setTrainingState(-1);
    this.ui.updateTraining(t);
    this.ui.toast(`TRAINING CLEAR · ${this.formatRace(t.time)}`, 'good');
    this.audio.seal();
  }

  // ---------- life beyond the roster ----------
  lifeWaypoint() {
    const l = this.life;
    if (!l) return null;
    const act = this.lifeGuideId ? LIFE_BY_ID[this.lifeGuideId] : null;
    if (act && act.site && act.area) {
      const site = JOB_SITES[act.area]?.[act.site];
      if (site) return { x: site.x, y: 1.7, z: site.z, name: `LIFE · ${act.title.toUpperCase()}`, area: act.area };
    }
    return null;
  }

  lifeFocusFor() {
    const l = this.life;
    if (!l) return null;
    for (const act of LIFE_ACTIVITIES) {
      if (act.kind !== 'recreation' || !act.site || act.area !== this.area) continue;
      const site = JOB_SITES[act.area]?.[act.site];
      if (!site || !this.near(site, 3.2)) continue;
      if (l.used[act.id]) return null;
      const affordable = this.jobBoard.credits >= (act.cost || 0);
      return {
        act: 'life', id: act.id,
        label: `${act.title}${act.cost ? ` · ${act.cost} CR` : ''}${affordable ? '' : ' · NEED CREDITS'}`,
        hold: act.hold || 1.8, enabled: affordable, x: site.x, z: site.z, y: 0.04,
      };
    }
    return null;
  }

  guideLifeActivity(id) {
    const act = LIFE_BY_ID[id];
    if (!act) return;
    this.lifeGuideId = id;
    if (this.ui.boardOpen) this.ui.showJobs(false);
    this.audio.blip();
    this.ui.toast(`LIFE · ${act.title.toUpperCase()} MARKED`, 'amber');
    this.emit(`${act.title} marked. ${act.location}.`, 'dim', 'LIFE');
    this.requestLock();
  }

  doLifeActivity(id) {
    const act = LIFE_BY_ID[id];
    const l = this.life;
    if (!act || !l || act.kind !== 'recreation') return;
    if (l.used[act.id]) {
      this.ui.toast('ALREADY DONE TODAY', 'bad');
      return;
    }
    const cost = act.cost || 0;
    if (this.jobBoard.credits < cost) {
      this.ui.toast(`NOT ENOUGH CREDITS · ${cost} CR`, 'bad');
      this.audio.blip();
      return;
    }
    l.used[act.id] = true;
    if (cost) {
      this.jobBoard.credits -= cost;
      this.saveCredits();
    }
    l.energy = clamp(l.energy + (act.energy || 0), 0, 100);
    l.wellbeing = clamp(l.wellbeing + (act.wellbeing || 0), 0, 100);
    l.fitness = clamp(l.fitness + (act.fitness || 0), 0, 100);
    if (act.boost) this.boostStation(act.boost.area, act.boost.room, act.boost.system, act.boost.amount);
    this.lifeGuideId = null;
    this.noteBreak();
    this.saveCareer();
    this.audio.pickup();
    const boost = act.boost ? ` · ${act.boost.system.toUpperCase()} +${act.boost.amount}` : '';
    this.ui.toast(`${act.title.toUpperCase()} · WELLBEING +${act.wellbeing || 0}${boost}`, 'good');
    this.emit(`${act.title} at ${act.location}.${cost ? ` ${cost} credits spent.` : ''}${boost ? ` Station ${act.boost.system.toUpperCase()} +${act.boost.amount}.` : ''}`, 'good', 'LIFE');
    this.ui.refreshLife();
    this.ui.refreshJobs();
  }

  loadTrust() {
    const base = { engineering: 0, medical: 0, security: 0 };
    try {
      const raw = JSON.parse(localStorage.getItem('helix.trust') || '{}');
      for (const id of Object.keys(base)) {
        const v = Number(raw[id]);
        if (Number.isFinite(v)) base[id] = clamp(Math.floor(v), 0, 20);
      }
    } catch { /* first shift or private mode */ }
    return base;
  }

  saveTrust() {
    try { localStorage.setItem('helix.trust', JSON.stringify(this.trust)); } catch { /* private mode */ }
  }

  partCount(id) {
    return this.parts[id] || 0;
  }

  hasPart(id) {
    return !!id && this.partCount(id) > 0;
  }

  addPart(id, amount = 1) {
    if (!PARTS[id]) return;
    this.parts[id] = Math.max(0, (this.parts[id] || 0) + amount);
  }

  takePart(id) {
    if (!this.hasPart(id)) return false;
    this.parts[id] -= 1;
    return true;
  }

  atSupplyStore() {
    return this.area === 'promenade' && this.player.y < 1.2
      && Math.hypot(this.player.x - SUPPLY_STORE.x, this.player.z - SUPPLY_STORE.z) < 3.4;
  }

  partPrice(id) {
    return marketPrice(this.market, id);
  }

  // The shelves are a market: open work puts a premium on the parts it needs,
  // freight brings stock back and crew purchases quietly take it away.
  updateMarket(dt) {
    if (!this.market) return;
    const board = this.jobBoard;
    if (!board) return;
    const jobs = [...(board.available || []), ...(board.active ? [board.active] : [])];
    const demand = jobs.map((j) => j.requiredPart).filter(Boolean);
    // The shelf cannot quote more than the cheapest open contract needing the
    // part pays, so a market premium can never turn a job into a loss.
    const caps = {};
    for (const job of jobs) {
      if (!job.requiredPart) continue;
      caps[job.requiredPart] = Math.min(caps[job.requiredPart] ?? Infinity, job.reward);
    }
    marketTick(this.market, dt, {
      demand,
      caps,
      onEvent: (text, loud) => {
        pushMarketLog(this.market, text, loud ? 'good' : 'dim');
        if (loud) this.emit(text, 'dim', 'STORES');
      },
    });
  }

  buyPart(id) {
    const def = PARTS[id];
    if (!def) return;
    if (!this.atSupplyStore()) {
      this.ui.toast('FIELD STORES · PROMENADE CENTRAL HUB', 'bad');
      this.audio.blip();
      return;
    }
    const stock = this.market ? this.market.stock[id] || 0 : 1;
    if (stock <= 0) {
      this.ui.toast(`${def.label.toUpperCase()} · OUT OF STOCK`, 'bad');
      this.audio.blip();
      return;
    }
    const price = this.partPrice(id);
    if (this.jobBoard.credits < price) {
      this.ui.toast(`NOT ENOUGH CREDITS · ${def.label.toUpperCase()} COSTS ${price} CR`, 'bad');
      this.audio.blip();
      return;
    }
    this.jobBoard.credits -= price;
    this.addPart(id, 1);
    if (this.market) this.market.stock[id] = Math.max(0, stock - 1);
    pushMarketLog(this.market, `You bought ${def.label.toLowerCase()} · −${price} CR`, 'dim');
    this.saveCredits();
    this.audio.pickup();
    this.ui.toast(`${def.label.toUpperCase()} ACQUIRED · −${price} CR`, 'good');
    this.ui.renderSupplies();
    this.ui.refreshJobs();
  }

  trustFor(category) {
    return departmentForCategory(category);
  }

  gainTrust(categoryOrDept, amount) {
    const dept = ['engineering', 'medical', 'security'].includes(categoryOrDept)
      ? categoryOrDept : departmentForCategory(categoryOrDept);
    const before = this.trust[dept] || 0;
    this.trust[dept] = clamp(before + amount, 0, 20);
    this.saveTrust();
    const peak = Math.max(0, ...Object.values(this.trust));
    if (peak >= 3 && !this.gear.multitool) {
      this.gear.multitool = true;
      this.ui.toast('FIELD CERTIFICATION · MULTI-TOOL UNLOCKED', 'good');
      this.emit('Department trust unlocked a multi-tool. Repair holds are now shorter.', 'good', 'TRUST');
      this.audio.power();
    }
    if (peak >= 6 && !this.gear.drone) {
      this.gear.drone = true;
      this.ui.toast('REPAIR DRONE UNLOCKED · +10 CR PER CONTRACT', 'good');
      this.emit('Trust unlocked a repair drone. Contract payouts increased by 10 credits.', 'good', 'TRUST');
      this.audio.power();
    }
    return this.trust[dept];
  }

  investigationHold() {
    return this.gear.drone ? 0.55 : 1.15;
  }

  repairHold(base) {
    return Math.max(0.6, base * (this.gear.multitool ? 0.8 : 1));
  }

  workJob(id, clean = false) {
    const b = this.jobBoard;
    if (!b || !b.active || b.active.id !== id) return;
    const job = b.active;
    if (!job.investigated) {
      job.investigated = true;
      this.audio.blip();
      this.ui.toast(`DIAGNOSIS · ${job.cause.label.toUpperCase()}`, 'amber');
      this.emit(`Diagnosis: ${job.cause.finding} Required part: ${PARTS[job.requiredPart].label}.`, 'dim', 'ENG');
      this.ui.refreshJobs();
      this.focus = this.focusFor();
      this.scene.setFocus(this.focus);
      return;
    }
    if (!this.hasPart(job.requiredPart)) {
      this.audio.blip();
      this.ui.toast(`PART REQUIRED · ${PARTS[job.requiredPart].label.toUpperCase()} · CHECK SUPPLIES`, 'bad');
      return;
    }
    this.takePart(job.requiredPart);
    this.completeJob(id, clean);
  }

  updateJobs(dt) {
    const b = this.jobBoard;
    if (!b || this.mission.status !== 'running') return;
    b.nextIn -= dt;
    if (b.nextIn <= 0) {
      b.nextIn = 58 + b.rng() * 38;
      if (b.available.length < b.max) {
        b.available.push(makeJob(b));
        this.emit('Labor exchange posted new work. Check the job board.', 'dim', 'OPS');
        this.ui.refreshJobs();
      }
    }
    let changed = false;
    for (const job of b.available) job.expiresIn -= dt;
    const before = b.available.length;
    b.available = b.available.filter((j) => j.expiresIn > 0);
    if (before !== b.available.length) changed = true;
    if (b.active) {
      b.active.timeLeft -= dt;
      if (b.active.timeLeft <= 0) this.expireJob();
    }
    if (changed) this.ui.refreshJobs();
  }

  acceptJob(id) {
    const b = this.jobBoard;
    if (!b) return;
    if (b.active) {
      this.ui.toast('FINISH OR ABANDON THE ACTIVE CONTRACT', 'bad');
      return;
    }
    const i = b.available.findIndex((j) => j.id === id);
    if (i < 0) return;
    const job = b.available.splice(i, 1)[0];
    job.timeLeft = job.window;
    b.active = job;
    this.holdT = 0;
    this.holdKey = null;
    this.audio.blip();
    this.ui.toast(`CONTRACT ACCEPTED · +${job.reward} CR`, 'amber');
    this.emit(`Side contract: ${job.title} · ${job.reward} credits.`, 'dim', 'OPS');
    this.closeJobBoard();
    this.ui.refreshJobs();
  }

  // A warning is useful only if the player can act on it. Accepting the posted
  // response job is the first step of every station fault repair; the job HUD
  // then carries the site, inspection and required part.
  fixFault(id) {
    const o = this.operations;
    const b = this.jobBoard;
    if (!o || !b) return;
    const fault = o.faults.find((f) => f.id === id);
    if (!fault) {
      this.ui.toast('FAULT ALREADY CLEARED', 'dim');
      return;
    }
    const job = [...(b.active ? [b.active] : []), ...b.available]
      .find((j) => j && j.faultId === id);
    if (!job) {
      this.ui.toast('NO RESPONSE JOB POSTED · CHECK THE JOB BOARD', 'bad');
      if (this.ui.boardOpen) this.ui.setOpsTab('jobs');
      else this.openJobBoard('jobs');
      return;
    }
    if (b.active && b.active.id !== job.id) {
      this.ui.toast('FINISH OR ABANDON THE ACTIVE CONTRACT FIRST', 'bad');
      if (this.ui.boardOpen) this.ui.setOpsTab('jobs');
      else this.openJobBoard('jobs');
      return;
    }
    if (b.active?.id === job.id) {
      this.closeJobBoard();
    } else {
      this.acceptJob(job.id);
    }
    const missing = job.investigated && !this.hasPart(job.requiredPart);
    const wp = this.sideJobWaypoint(job);
    if (wp) {
      const where = wp.area === this.area ? job.title : `LIFT TO ${AREAS[wp.area].short}`;
      this.manualWaypoint = { ...wp, name: wp.job ? `FIX · ${where}` : `FIX · ${wp.name}`, wait: 0 };
    }
    if (missing) {
      const part = PARTS[job.requiredPart];
      this.ui.toast(`PART REQUIRED · ${part ? part.label.toUpperCase() : 'PART'} · FIELD STORES`, 'amber');
      this.emit(`Station fix: ${job.title}. The part is missing; the guide points to field stores.`, 'dim', 'OPS');
    } else {
      this.ui.toast(`FIX IN PROGRESS · GO TO ${AREAS[job.area].short}`, 'amber');
      this.emit(`Station fix: ${job.title}. Guide set. Inspect the site, then repair with the part shown.`, 'dim', 'OPS');
    }
  }

  requeuePriorityJob(job) {
    if (!job || !job.faultId) return false;
    job.timeLeft = 0;
    job.expiresIn = 9999;
    job.urgent = true;
    if (!this.jobBoard.available.some((j) => j.id === job.id)) this.jobBoard.available.unshift(job);
    return true;
  }

  abandonJob() {
    const b = this.jobBoard;
    if (!b || !b.active) return;
    const job = b.active;
    b.active = null;
    this.focus = null;
    this.scene.setFocus(null);
    this.audio.blip();
    const priority = this.requeuePriorityJob(job);
    this.ui.toast(priority ? 'PRIORITY CONTRACT RETURNED TO BOARD' : `CONTRACT RELEASED · ${job.title}`, priority ? 'bad' : 'dim');
    this.emit(priority ? `Priority contract returned to the board: ${job.title}.` : `Contract released: ${job.title}.`, 'dim', 'OPS');
    this.ui.refreshJobs();
  }

  expireJob() {
    const b = this.jobBoard;
    if (!b || !b.active) return;
    const job = b.active;
    b.active = null;
    this.focus = null;
    this.scene.setFocus(null);
    this.audio.directive();
    const priority = this.requeuePriorityJob(job);
    if (job.faultId) this.gainTrust(job.category, -1);
    this.ui.toast(priority ? 'PRIORITY WINDOW CLOSED · RETURNED TO BOARD' : `CONTRACT EXPIRED · ${job.title}`, 'bad');
    this.emit(priority
      ? `Priority window closed. ${job.title} is back on the board. Trust lost with ${this.trustFor(job.category)}.`
      : `Contract window closed: ${job.title}. No payout.`, 'bad', 'OPS');
    this.ui.refreshJobs();
  }

  completeJob(id, clean = false) {
    const b = this.jobBoard;
    if (!b || !b.active || b.active.id !== id) return;
    const job = b.active;
    b.active = null;
    const cleanBonus = clean ? 10 : 0;
    const payout = job.reward + (this.gear.drone ? 10 : 0) + cleanBonus;
    b.credits += payout;
    this.saveCredits();
    const resolved = job.faultId ? this.resolveOperationFault(job.faultId) : false;
    this.boostStation(job.area, resolved ? 2 : 4);
    if (this.career) this.career.jobsDone = (this.career.jobsDone || 0) + 1;
    const trustGain = job.urgent ? 2 : 1;
    const dept = this.trustFor(job.category);
    this.gainTrust(job.category, trustGain);
    // A completed repair leaves usable salvage behind. This keeps the supply
    // loop moving without making the player grind credits for every fuse.
    const salvage = SUPPLY_ORDER[Math.floor(b.rng() * SUPPLY_ORDER.length)];
    this.addPart(salvage, 1);
    this.focus = null;
    this.scene.setFocus(null);
    this.holdT = 0;
    this.holdKey = null;
    this.audio.seal();
    this.ui.toast(clean
      ? `CLEAN CONTRACT · +${payout} CR · +1 ${PARTS[salvage].label.toUpperCase()}`
      : `JOB COMPLETE · +${payout} CR · +1 ${PARTS[salvage].label.toUpperCase()}`, 'good');
    this.emit(`${job.title} closed${clean ? ' with clean work' : ''}. ${payout} credits transferred. ${dept} trust +${trustGain}. Salvaged ${PARTS[salvage].label.toLowerCase()}.`, 'good', 'OPS');
    this.checkShiftOrder();
    this.ui.refreshJobs();
  }

  boostStation(area, roomAmount = 4, systemId = null, systemAmount = null) {
    const o = this.operations;
    if (!o) return;
    if (o.rooms[area] !== undefined) o.rooms[area] = clamp(o.rooms[area] + roomAmount, 0, 100);
    const sys = systemId || primarySystemForRoom(area);
    if (o.systems[sys] !== undefined) {
      o.systems[sys] = clamp(o.systems[sys] + (systemAmount == null ? Math.max(1, roomAmount - 2) : systemAmount), 0, 100);
    }
  }

  resolveOperationFault(id) {
    const o = this.operations;
    if (!o) return false;
    const i = o.faults.findIndex((f) => f.id === id);
    if (i < 0) return false;
    const fault = o.faults.splice(i, 1)[0];
    o.systems[fault.system] = clamp(o.systems[fault.system] + 12, 0, 100);
    if (fault.id === 'fatigue') {
      for (const n of this.npcs) n.fatigue = clamp((n.fatigue || 0) - 20, 0, 100);
    }
    o.rooms[fault.room] = clamp(o.rooms[fault.room] + 12, 0, 100);
    this.jobBoard.available = this.jobBoard.available.filter((j) => j.faultId !== fault.id);
    if (this.jobBoard.active && this.jobBoard.active.faultId === fault.id) {
      this.jobBoard.active = null;
      this.focus = null;
      this.scene.setFocus(null);
    }
    this.ui.announce(`FAULT CLEARED · ${fault.label}`, 'good');
    this.emit(`Station fault cleared: ${fault.label}.`, 'good', 'STATION');
    this.ui.refreshJobs();
    this.ui.updateOperations();
    return true;
  }

  createOperationFault(forceId = null) {
    const o = this.operations;
    if (!o) return null;
    let pick = null;
    if (forceId) {
      if (o.faults.some((f) => f.id === forceId)) return null;
      pick = OPERATION_FAULTS.find((f) => f.id === forceId) || null;
    } else {
      const candidates = OPERATION_FAULTS.filter((f) => !o.faults.some((a) => a.id === f.id));
      if (!candidates.length) return null;
      // Push the next event toward the weakest service, while keeping variety.
      candidates.sort((a, b) => o.systems[a.system] - o.systems[b.system]);
      const pool = candidates.slice(0, Math.min(3, candidates.length));
      pick = pool[Math.floor(o.rng() * pool.length)];
    }
    if (!pick) return null;
    const meta = EVENT_META[pick.id] || {};
    const fault = {
      ...pick,
      ...meta,
      status: 'active',
      age: 0,
      stage: 0,
      createdAt: this.mission ? this.mission.timeLeft : 0,
      escalated: false,
      escalatedTo: null,
      generatedJobs: [],
      escalation: EVENT_ESCALATIONS[pick.id] || null,
    };
    o.faults.push(fault);
    o.systems[fault.system] = clamp(o.systems[fault.system] - 8, 0, 100);
    o.rooms[fault.room] = clamp(o.rooms[fault.room] - 9, 0, 100);

    // An event offers the direct response and, where one exists, a different
    // workaround. Either response resolves the event; the chain is built from
    // the unresolved event, not from a scripted mission.
    const postResponse = (templateId, workaround) => {
      const existing = [...this.jobBoard.available, this.jobBoard.active]
        .find((j) => j && j.templateId === templateId && (!j.faultId || j.faultId === fault.id));
      if (existing) {
        existing.urgent = true;
        existing.faultId = fault.id;
        existing.generatedByEvent = fault.id;
        existing.priority = 'critical';
        existing.expiresIn = 9999;
        existing.workaround = !!workaround;
        existing.reward += workaround ? 10 : 20;
        if (!fault.generatedJobs.includes(existing.id)) fault.generatedJobs.push(existing.id);
        return existing;
      }
      const job = makeJobForTemplate(this.jobBoard, templateId, workaround ? 1.1 : 1.35);
      if (!job) return null;
      job.faultId = fault.id;
      job.generatedByEvent = fault.id;
      job.priority = 'critical';
      job.urgent = true;
      job.workaround = !!workaround;
      if (this.jobBoard.available.length >= this.jobBoard.max) {
        const i = this.jobBoard.available.findIndex((j) => !j.urgent);
        if (i >= 0) this.jobBoard.available.splice(i, 1);
      }
      this.jobBoard.available.unshift(job);
      fault.generatedJobs.push(job.id);
      return job;
    };
    postResponse(pick.templateId, false);
    if (pick.altTemplateId) postResponse(pick.altTemplateId, true);
    const responses = fault.generatedJobs.length || 1;

    this.ui.refreshJobs();
    this.ui.updateOperations();
    this.ui.announce(`EVENT · ${fault.label} · ${fault.severity?.toUpperCase() || 'ACTIVE'} · ${responses} RESPONSE${responses > 1 ? 'S' : ''}`, 'bad');
    this.emit(`Event ${fault.label}: ${fault.detail} ${fault.announce}`, 'bad', 'STATION');
    this.ui.toast(`${fault.severity?.toUpperCase() || 'ACTIVE'} EVENT · ${fault.label}`, 'bad');
    this.audio.alarm();
    return fault;
  }

  stationAnnouncement() {
    const o = this.operations;
    if (!o) return;
    const s = o.systems;
    const lines = [
      'Docking request approved. Collar three is clear.',
      'Cargo inspection team to the hangar apron.',
      'Transit lift departing Deck 7.',
      'Life-support filters cycling on the habitat ring.',
      'Arrivals reports a clean disembarkation on Deck 1.',
      'Atmosphere plant is holding nominal on Deck 2.',
      'The print bay finished the overnight parts run on Deck 3.',
      'Observation watch reports a clean plot on Deck 12.',
    ];
    if (o.faults.length) lines.unshift(`Maintenance response required in ${ROOM_BY_ID[o.faults[0].room].name.toLowerCase()}.`);
    if (s.power < 55) lines.unshift('Power fluctuations detected in Sector 4.');
    if (s.oxygen < 55) lines.unshift('Oxygen reserve below nominal. Reduce non-essential draw.');
    if (s.security < 50) lines.unshift('Security patrol coverage is below station minimum.');
    if (s.food < 50) lines.unshift('Galley reports food stocks below reserve.');
    if (s.water < 50) lines.unshift('Recycler output below reserve. Ration water until further notice.');
    const line = lines[Math.floor(o.rng() * lines.length)];
    const critical = o.faults.length > 0 || Math.min(...SYSTEM_DEFS.map((d) => s[d.id])) < 35;
    this.ui.announce(line, critical ? 'bad' : '');
    this.emit(line, 'dim', 'STATION');
  }

  stationChatter() {
    const o = this.operations;
    if (!o) return;
    const s = o.systems;
    const lines = [];
    if (s.food < 55) lines.push('Ration packs are thin again. The galley is counting every tray.');
    if (s.water < 55) lines.push('The recycled water still tastes like the inside of a boot.');
    if (s.power < 55) lines.push('Lights are browning out on the east run. Engineering knows.');
    if (s.security < 55) lines.push('Cargo deck feels too quiet. Patrols are stretched thin.');
    if (s.morale < 55) lines.push('Half the ring is grumbling about the roster.');
    if (!lines.length) lines.push(
      'Tug is still holding off the port side.',
      'Hydroponics is finally green again.',
      'The lift is running smoother than the roster.',
      'Docking clearance came through. We might actually make the window.',
      'The observation gallery is quiet enough to hear the hull settle.',
      'Someone left a half-finished bracket on the print line again.',
    );
    const crew = [
      'ito', 'voss', 'reyes', 'nanda', 'okafor', 'sol', 'chen', 'sato', 'hale',
      'ida', 'moss', 'priya', 'dal', 'kade', 'nix', 'orlov', 'sen',
    ];
    this.npcSay(crew[Math.floor(o.rng() * crew.length)], lines[Math.floor(o.rng() * lines.length)], 'dim');
  }

  updateOperations(dt) {
    const o = this.operations;
    if (!o || this.mission.status !== 'running') return;
    const s = this.state;
    const powered = s.power && s.breakers.size === 3;
    const partial = s.power && s.breakers.size < 3;
    const hasFault = (system) => o.faults.some((f) => f.system === system);

    for (const room of ROOM_DEFS) {
      const faulted = o.faults.some((f) => f.room === room.id);
      o.rooms[room.id] = clamp(o.rooms[room.id] - dt * (faulted ? 0.028 : 0.007), 8, 100);
    }

    // Neglect is not a frozen penalty. An ignored fault spreads into morale
    // and then into a second station service, so the cost of waiting rises.
    const pendingChains = [];
    for (const f of o.faults) {
      f.age = (f.age || 0) + dt;
      f.stage = f.stage || 0;
      if (f.stage === 0 && f.age >= 45) {
        f.stage = 1;
        o.systems[f.system] = clamp(o.systems[f.system] - 3, 0, 100);
        o.rooms[f.room] = clamp(o.rooms[f.room] - 4, 0, 100);
        o.systems.morale = clamp(o.systems.morale - 2, 0, 100);
        this.ui.announce(`NEGLECT SPREADING · ${f.label}`, 'bad');
        this.emit(`${f.label} is spreading. Crew morale and ${f.system} output are falling.`, 'bad', 'STATION');
        this.ui.toast(`FAULT ESCALATED · ${f.label}`, 'bad');
      } else if (f.stage === 1 && f.age >= 95) {
        f.stage = 2;
        o.systems[f.system] = clamp(o.systems[f.system] - 5, 0, 100);
        o.rooms[f.room] = clamp(o.rooms[f.room] - 6, 0, 100);
        o.systems.morale = clamp(o.systems.morale - 3, 0, 100);
        o.systems.security = clamp(o.systems.security - 3, 0, 100);
        this.ui.announce(`SECONDARY FAILURE · ${ROOM_BY_ID[f.room].name}`, 'bad');
        this.emit(`${f.label} has escalated in ${ROOM_BY_ID[f.room].name}. Security and morale are taking the spillover.`, 'bad', 'STATION');
        this.ui.toast('FAULT CRITICAL · SECONDARY SYSTEMS AFFECTED', 'bad');
      }
      const chain = f.escalation;
      if (chain && !f.escalated && f.age >= chain.delay) {
        f.escalated = true;
        if (o.rng() < chain.chance) pendingChains.push({ source: f, target: chain.target });
      }
    }

    for (const chain of pendingChains) {
      const next = this.createOperationFault(chain.target);
      if (!next) continue;
      chain.source.status = 'escalated';
      chain.source.escalatedTo = next.id;
      this.ui.announce(`CHAIN REACTION · ${chain.source.label} → ${next.label}`, 'bad');
      this.emit(`${chain.source.label} escalated into ${next.label}. The station is generating a new problem faster than the crew can clear it.`, 'bad', 'STATION');
      this.ui.toast(`CHAIN REACTION · ${next.label}`, 'bad');
    }

    const sys = o.systems;
    const target = {
      power: (powered ? 86 : partial ? 48 : 22) + o.rooms.engineering * 0.14 + o.rooms.core * 0.05 - (hasFault('power') ? 26 : 0),
      oxygen: 42 + o.rooms.habitat * 0.22 + o.rooms.core * 0.12 + (powered ? 10 : 0) + (s.sealed ? 5 : -5) - (hasFault('oxygen') ? 30 : 0),
      food: 28 + o.rooms.habitat * 0.34 + o.rooms.cargo * 0.10 - (hasFault('food') ? 30 : 0),
      water: 28 + o.rooms.cargo * 0.30 + o.rooms.hangar * 0.16 - (hasFault('water') ? 30 : 0),
      morale: 30 + o.rooms.promenade * 0.22 + o.rooms.habitat * 0.12 + sys.food * 0.08 + sys.water * 0.08 - (hasFault('morale') ? 22 : 0) - (sys.power < 40 ? 5 : 0),
      security: 30 + o.rooms.command * 0.34 + (s.comms ? 6 : 0) + (s.clamp ? 4 : 0) - (hasFault('security') ? 26 : 0) - (sys.power < 35 ? 8 : 0),
    };
    const rates = { power: 0.12, oxygen: 0.06, food: 0.045, water: 0.05, morale: 0.04, security: 0.05 };
    for (const id of Object.keys(rates)) {
      const goal = clamp(target[id], 6, 100);
      sys[id] = clamp(sys[id] + (goal - sys[id]) * (1 - Math.exp(-rates[id] * dt)), 0, 100);
    }

    // Career days are driven by the role's posted duties. Station faults still
    // exist and damage output, but they no longer spawn a new timed task every
    // minute; emergencies are the rare timed interruption.
    if (!this.career) {
      o.nextFault -= dt;
      if (o.nextFault <= 0) {
        // An unresolved fault puts the next one on a shorter fuse.
        o.nextFault = (62 + o.rng() * 45) * (o.faults.length ? 0.72 : 1);
        if (o.faults.length < 3) this.createOperationFault();
      }

      // Crew state is part of the simulation, not set dressing. A crew member
      // pushed past their limit can create a welfare event even without a
      // technical fault.
      o.crewCheckIn = (o.crewCheckIn || 38) - dt;
      if (o.crewCheckIn <= 0) {
        o.crewCheckIn = 42 + o.rng() * 18;
        const strained = this.npcs.find((n) => (n.fatigue || 0) >= 58);
        if (strained && !o.faults.some((f) => f.id === 'fatigue')) this.createOperationFault('fatigue');
      }
    }

    for (const def of SYSTEM_DEFS) {
      const v = sys[def.id];
      if (v < 32 && o.warned[def.id] !== 'crit') {
        o.warned[def.id] = 'crit';
        this.ui.announce(`${def.label} CRITICAL · ${Math.round(v)}%`, 'bad');
        this.emit(`${def.label} reserve critical at ${Math.round(v)}%.`, 'bad', 'STATION');
      } else if (v < 58 && !o.warned[def.id]) {
        o.warned[def.id] = 'warn';
        this.ui.announce(`${def.label} below nominal · ${Math.round(v)}%`);
        this.emit(`${def.label} below nominal at ${Math.round(v)}%.`, 'dim', 'STATION');
      } else if (v > 68) {
        o.warned[def.id] = null;
      }
    }

    o.announceIn -= dt;
    if (o.announceIn <= 0) {
      o.announceIn = 48 + o.rng() * 35;
      this.stationAnnouncement();
    }
    o.chatterIn -= dt;
    if (o.chatterIn <= 0) {
      o.chatterIn = 55 + o.rng() * 40;
      this.stationChatter();
    }
  }

  startRace() {
    const r = this.race;
    const t = this.raceTrack();
    r.active = true;
    r.next = 1;
    r.lap = 1;
    r.time = 0;
    r.last = null;
    this.scene.setRaceTrack(t.id);
    this.scene.setRaceState(1);
    // A second run after a finish needs the field put back on the grid, since
    // the flag hides it until the next start.
    if (this.rivalCount && !this.rivals.some((v) => v.group.visible)) this.deployRivals(t);
    for (const rival of this.rivals) rival.start();
    this.ui.toast(`${t.name.toUpperCase()} · GO`, 'amber');
    this.audio.blip();
  }

  finishRace() {
    const r = this.race;
    const t = this.raceTrack();
    const finish = this.racePosition(true);
    r.active = false;
    r.cooldown = 2.5;
    r.last = r.time;
    const laps = r.laps || this.raceLaps(t);
    r.lap = laps;
    const bestKey = this.raceBestKey(t);
    const best = r.bestByTrack[bestKey];
    const isBest = !best || r.time < best;
    if (isBest) r.bestByTrack[bestKey] = r.time;
    r.best = r.bestByTrack[bestKey] || null;
    this.saveRaceBests();
    const placed = finish.field > 1 ? ` · P${finish.place}/${finish.field}` : '';
    const crew = finish.ahead.length
      ? `, behind ${listNames(finish.ahead)}`
      : finish.behind.length ? `, ahead of ${listNames(finish.behind)}` : '';
    this.ui.toast(isBest
      ? `${t.name.toUpperCase()} · ${r.lap} LAPS · ${this.formatRace(r.time)}${placed} · NEW BEST`
      : `${t.name.toUpperCase()} · ${r.lap} LAPS · ${this.formatRace(r.time)}${placed} · BEST ${this.formatRace(best)}`, 'good');
    this.emit(`${t.name} closed ${r.lap} laps in ${this.formatRace(r.time)}${finish.field > 1 ? `, finishing P${finish.place} of ${finish.field}${crew}` : ''}.`, 'good', t.short === 'DECK 7' ? 'ROVER' : 'RACE');
    if (this.life && !this.life.used[t.lifeKey]) {
      this.life.used[t.lifeKey] = true;
      this.life.fitness = clamp(this.life.fitness + (t.id === 'velocity' ? 5 : 4), 0, 100);
      this.life.wellbeing = clamp(this.life.wellbeing + (t.id === 'gauntlet' ? 7 : 6), 0, 100);
      this.emit('Life: circuit racing counts for fitness and wellbeing.', 'good', 'LIFE');
      this.ui.refreshLife();
    }
    this.noteBreak();
    this.audio.seal();
    this.scene.setRaceState(-1);
    this.scene.hideRaceGates();
    this.hideRivals();
    this.ui.updateRace(r);
  }

  cancelRace(announce = false) {
    const r = this.race;
    if (!r.active) {
      this.hideRivals();
      this.scene.hideRaceGates();
      return;
    }
    r.active = false;
    r.next = 1;
    r.lap = 1;
    r.cooldown = 2.0;
    this.hideRivals();
    this.scene.setRaceState(-1);
    this.scene.hideRaceGates();
    this.ui.updateRace(r);
    if (announce && r.time > 1.2) {
      this.ui.toast(`RACE ABORTED · ${this.formatRace(r.time)}`, 'bad');
    }
  }

  formatRace(t) {
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
  }

  updateRace(dt) {
    const r = this.race;
    const t = this.raceTrack();
    r.cooldown = Math.max(0, r.cooldown - dt);
    if (this.area !== t.area) {
      if (r.active) this.cancelRace(false);
      return;
    }
    if (!this.player.inVehicle) {
      if (r.active) this.cancelRace(true);
      return;
    }
    const v = this.vehicle();
    const start = t.gates[0];
    if (!r.active) {
      // The clock only starts once the machine rolls through the start box.
      if (this.raceGateHit(start, t.startBox || RACE_START) && r.cooldown <= 0 && Math.abs(v.speed) > 0.6) this.startRace();
      else this.ui.updateRace(r);
      return;
    }
    r.time += dt;
    for (const rival of this.rivals) rival.update(dt);
    const placing = this.racePosition();
    r.place = placing.place;
    r.field = placing.field;
    const gate = t.gates[r.next];
    if (gate && this.raceGateHit(gate, t.gateBox || RACE_GATE)) {
      const crossedStart = r.next === 0;
      this.scene.flashRaceGate(r.next);
      this.audio.blip();
      r.next += 1;
      if (r.next >= t.gates.length) {
        const laps = r.laps || this.raceLaps(t);
        if (r.lap >= laps) {
          this.finishRace();
          return;
        }
        r.lap += 1;
        r.next = 0;
        this.ui.toast(`LAP ${r.lap}/${laps} · CROSS THE START LINE`, 'amber');
        this.scene.setRaceState(0);
      } else if (crossedStart) {
        this.ui.toast(`LAP ${r.lap}/${r.laps || this.raceLaps(t)} · GO`, 'dim');
        this.scene.setRaceState(r.next);
      } else {
        this.ui.toast(`CHECKPOINT ${r.next - 1}/${t.gates.length - 1}`, 'dim');
        this.scene.setRaceState(r.next);
      }
    }
    this.ui.updateRace(r);
  }

  // A checkpoint is an oriented box under the arch, not a tiny dot at its
  // centre. It is wider than the gate and has depth along the direction of
  // travel, so clipping a post or passing slightly off-centre at speed counts.
  raceGateHit(gate, box = RACE_GATE) {
    const v = this.vehicle();
    const dx = v.x - gate.x;
    const dz = v.z - gate.z;
    const rot = gate.rot || 0;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    return Math.abs(lx) < box.halfWidth && Math.abs(lz) < box.halfDepth;
  }

  near(t, r) {
    const p = this.player;
    return Math.hypot(p.x - t.x, p.z - t.z) < r;
  }

  nearTask(t, r) {
    const p = this.player;
    return Math.hypot(p.x - t.x, p.z - t.z) < (r || t.radius || 3.0) && Math.abs(p.y - (t.y || 0)) < 1.9;
  }

  optionalTask(kind) {
    return this.plan.optionals.find((t) => t.kind === kind) || null;
  }

  isTaskDone(t) {
    if (!t) return true;
    const s = this.state;
    if (t.kind === 'comms') return s.comms;
    if (t.kind === 'clamp') return s.clamp;
    if (t.kind === 'seal') return s.sealed;
    return s.tasks.has(t.id);
  }

  allOptionalsDone() {
    return this.plan.optionals.every((t) => this.isTaskDone(t));
  }

  stageFor(t) {
    const stages = t.stages && t.stages.length ? t.stages : [{ label: t.label, hold: t.hold }];
    const index = Math.min(stages.length - 1, this.taskStages.get(t.id) || 0);
    return { index, count: stages.length, label: stages[index].label, hold: stages[index].hold };
  }

  // Returns true when this was the closing stage of the contract. Before that
  // the rig moves to its half-open state and the player has to work it again.
  advanceTask(t) {
    const st = this.stageFor(t);
    if (st.index >= st.count - 1) return true;
    this.taskStages.set(t.id, st.index + 1);
    this.scene.setTaskStage(t.id, st.index + 1);
    const next = t.stages[st.index + 1];
    this.audio.servo(0.55);
    this.emit(`${t.name}: ${next.label.toLowerCase()}.`, 'dim', 'ENG');
    this.ui.toast(`${t.name} · STEP ${st.index + 2}/${st.count}`, 'amber');
    return false;
  }

  failDirective(id) {
    const d = this.directives.find((x) => x.id === id && x.ok);
    if (!d) return;
    d.ok = false;
    this.audio.directive();
    this.emit(`Standing order lost: ${d.label.toLowerCase()}.`, 'bad', 'OPS');
    this.ui.toast(`ORDER LOST · ${d.label.toUpperCase()}`, 'bad');
  }

  updateDirectives() {
    if (!this.directives.length) return;
    const elapsed = this.missionDef.limit - this.mission.timeLeft;
    const powered = this.state.power && this.state.breakers.size === 3;
    if (powered && this.powerElapsed === null) this.powerElapsed = elapsed;
    if (powered ? this.powerElapsed > 120 : elapsed > 120) this.failDirective('quickboot');
    if (this.state.suit < 35) this.failDirective('reserve');
  }

  doorPowered() {
    return this.state.power && this.state.breakers.size === 3
      && (this.operations?.systems.power ?? 100) > 20;
  }

  doorLockdown() {
    const o = this.operations;
    return !!o && (o.faults.some((f) => f.system === 'security') || o.systems.security < 25);
  }

  doorFocus() {
    if (this.area !== 'promenade' || this.player.inVehicle || this.player.y > 1.9) return null;
    const p = this.player;
    for (const d of this.doors || []) {
      if (Math.abs(p.x - d.x) > d.w / 2 + 0.9) continue;
      if (p.z < d.z || p.z > d.z + 2.8) continue;
      return d;
    }
    return null;
  }

  doorPrompt(d) {
    if (!this.doorPowered()) return 'Module door · no power · fail-safe open';
    if (this.doorLockdown()) return 'Module door · security lockdown';
    return d.manualLock ? 'Module door · locked · tap to unlock' : 'Module door · unlocked · tap to lock';
  }

  doorObstructed(d) {
    const half = d.w / 2;
    const inAperture = (x, z, y = 0) => y < 2.8 && Math.abs(x - d.x) < half
      && z > d.z + 0.05 && z < d.z + 1.35;
    if (inAperture(this.player.x, this.player.z, this.player.y)) return true;
    for (const n of this.npcs) {
      if ((n.def.area || 'promenade') === 'promenade' && inAperture(n.x, n.z)) return true;
    }
    if (this.rover && inAperture(this.rover.x, this.rover.z)) return true;
    return false;
  }

  updateDoors(dt) {
    if (this.area !== 'promenade' || !this.doors) return;
    const powered = this.doorPowered();
    const lockdown = this.doorLockdown();
    const p = this.player;
    for (const d of this.doors) {
      const obstructed = this.doorObstructed(d);
      const wasObstructed = d.obstructed;
      d.obstructed = obstructed;
      let target;
      if (!powered) {
        // Fail-safe: loss of bus power releases every module door.
        target = 1;
      } else if (obstructed) {
        target = 1;
      } else if (lockdown || d.manualLock) {
        target = 0;
      } else {
        const near = Math.hypot(p.x - d.x, p.z - (d.z + 0.8)) < 2.9;
        if (near) d.closeDelay = 0.8;
        else d.closeDelay = Math.max(0, d.closeDelay - dt);
        target = near || d.closeDelay > 0 ? 1 : 0;
      }
      if (target !== d.lastTarget) {
        this.audio.servo(target ? 0.58 : 0.46);
        d.lastTarget = target;
      }
      d.target = target;
      d.open = clamp(d.open + (target - d.open) * (1 - Math.exp(-7 * dt)), 0, 1);
      const status = !powered ? 'power' : (lockdown || d.manualLock) ? 'lock' : obstructed ? 'obstruct' : 'ok';
      this.scene.setDoorState(d.id, d.open, status);
      if (obstructed && !wasObstructed && (lockdown || d.manualLock)) {
        this.emit(`${d.label} doorway obstructed. Door held open.`, 'bad', 'DOORS');
        this.audio.servo(0.85);
      }
    }
  }

  careerFocusFor() {
    const c = this.career;
    if (!c) return null;
    const p = this.player;
    const here = this.area;
    const em = c.emergency;
    if (em && !em.resolved && em.area === here && p.y < 1.6 && this.near(em, 3.4)) {
      return {
        act: 'emergency', id: em.id, label: `EMERGENCY · ${em.work}`,
        hold: em.hold, enabled: true, x: em.x, z: em.z, y: 0.04,
      };
    }
    const call = c.call;
    if (call && !call.resolved && call.area === here && p.y < 1.6 && this.near(call, 3.4)) {
      return {
        act: 'call', id: call.id, label: `CREW CALL · ${call.work}`,
        hold: call.hold, enabled: true, x: call.x, z: call.z, y: 0.04,
      };
    }
    const duty = c.duties.find((d) => !d.done && d.area === here && this.near(d, 3.2));
    if (duty) {
      return {
        act: 'duty', id: duty.id, label: `${duty.work} · ${duty.title}`,
        hold: duty.hold, enabled: true, x: duty.x, z: duty.z, y: 0.04,
      };
    }
    return null;
  }

  // ---------- EVA: suit prep, open-space work and the transport link ----------
  near3(x, y, z, radius) {
    const p = this.player;
    return Math.hypot(p.x - x, p.z - z) < radius && Math.abs(p.y - (y || 0)) < 3.8;
  }

  startEVA() {
    if (this.area !== 'promenade' || this.travel) return;
    this.eva.suitOn = true;
    this.eva.oxygen = 100;
    this.eva.done.clear();
    this.player.setEVA(true);
    this.ui.setEVA(true);
    this.lifeGuideId = null;
    this.audio.airlock();
    this.ui.toast('EVA SUIT SEALED · PORT AIRLOCK', 'amber');
    this.emit('Pressure suit sealed. Tether and oxygen checked. Welcome outside.', 'dim', 'EVA');
    this.travelTo('exterior');
  }

  endEVA() {
    if (this.area !== 'exterior' || this.travel) return;
    this.eva.suitOn = false;
    this.player.setEVA(false);
    this.ui.setEVA(false);
    this.audio.airlock();
    this.ui.toast('SUIT SECURED · RETURNING TO DECK 7', 'amber');
    this.emit('Airlock repressurised. EVA suit stowed.', 'dim', 'EVA');
    this.travelTo('promenade', {
      x: EVA_PREP.x, z: EVA_PREP.z + 2.45, yaw: 0, y: 0,
    });
  }

  boardEVAShip() {
    if (this.area !== 'exterior' || this.travel) return;
    this.eva.suitOn = false;
    this.player.setEVA(false);
    this.ui.setEVA(false);
    this.audio.airlock();
    this.ui.toast('TRANSPORT CLAMP RELEASED · DOCKING AT HANGAR', 'amber');
    this.emit('Civilian transport secured. Docking at the hangar bay.', 'dim', 'EVA');
    this.travelTo('hangar');
  }

  evaFocusFor() {
    const p = this.player;
    for (const t of EVA_TASKS) {
      if (this.eva.done.has(t.id)) continue;
      const s = EVA_SITES[t.site];
      if (!s || !this.near3(s.x, s.y, s.z, 3.15)) continue;
      return {
        act: 'eva-task', id: t.id, label: `${t.label} · +${t.reward} CR`,
        hold: t.hold, enabled: true, x: s.x, z: s.z, y: s.y,
      };
    }
    const ship = EVA_SITES.ship;
    if (ship && this.near3(ship.x, ship.y, ship.z, 3.2)) {
      return { act: 'eva-ship', label: 'Board the docked transport · Hangar Bay', hold: 0, enabled: true, x: ship.x, z: ship.z, y: ship.y };
    }
    if (this.near3(EVA_RETURN.x, EVA_RETURN.y, EVA_RETURN.z, 3.25)) {
      return { act: 'eva-return', label: 'Return to the port airlock · secure suit', hold: 1.3, enabled: true, x: EVA_RETURN.x, z: EVA_RETURN.z, y: EVA_RETURN.y };
    }
    return null;
  }

  updateEVA(dt) {
    if (this.area !== 'exterior' || !this.eva.suitOn) return;
    this.eva.oxygen = Math.max(0, this.eva.oxygen - dt * 0.12);
    if (this.eva.oxygen <= 0) {
      this.ui.toast('EVA OXYGEN DEPLETED · AUTO RETURN', 'bad');
      this.emit('Suit oxygen depleted. Emergency tether reel engaged.', 'bad', 'EVA');
      this.endEVA();
    }
    this.ui.updateEVA?.(this.eva);
  }

  completeEVATask(id, clean = false) {
    const t = EVA_TASKS.find((x) => x.id === id);
    if (!t || this.eva.done.has(id)) return;
    this.eva.done.add(id);
    const cleanBonus = clean ? 10 : 0;
    this.jobBoard.credits += t.reward + cleanBonus;
    this.saveCredits();
    this.boostStation(t.boostArea || 'promenade', 2, t.system || null, t.amount || 2);
    if (this.life) {
      this.life.wellbeing = clamp(this.life.wellbeing + 2, 0, 100);
      this.life.energy = Math.max(0, this.life.energy - 2);
      this.ui.refreshLife();
    }
    this.audio.seal();
    this.ui.toast(clean ? `${t.toast} · CLEAN +10 CR` : t.toast, 'good');
    this.emit(clean ? `${t.doneText} Clean work, no wasted motion.` : t.doneText, 'good', 'EVA');
    this.ui.updateEVA?.(this.eva);
  }

  focusFor() {
    const p = this.player;
    const s = this.state;
    const here = this.area;

    if (p.inVehicle) {
      const v = this.vehicle();
      return { act: 'exit', label: `Leave the ${v.spec?.name || 'vehicle'}`, hold: 0, enabled: true, x: v.x, z: v.z, y: 0 };
    }
    if (this.range.active) {
      return { act: 'range-exit', label: 'End range session · targets reset', hold: 0, enabled: true, x: p.x, z: p.z, y: 0.04 };
    }
    if (this.training.active) {
      return { act: 'training-exit', label: 'End training run', hold: 0, enabled: true, x: p.x, z: p.z, y: 0.04 };
    }
    // A seated player gets one prompt, and it is the way out of the chair.
    if (p.seat) {
      return { act: 'stand', label: 'Stand up · move to walk away', hold: 0, enabled: true, x: p.seat.x, z: p.seat.z, y: 0.04 };
    }
    if (here === 'promenade' && p.y < 1.05 && this.near(this.rover, 3.0)) {
      return { act: 'rover', label: 'Board the deck rover', hold: 0, enabled: true, x: this.rover.x, z: this.rover.z, y: 0 };
    }
    if (here === 'circuit' && p.y < 1.05 && this.raceVehicle && this.near(this.raceVehicle, 3.2)) {
      return {
        act: 'rover', label: `Board the ${this.raceVehicle.spec?.name || 'race vehicle'}`, hold: 0, enabled: true,
        x: this.raceVehicle.x, z: this.raceVehicle.z, y: 0,
      };
    }
    if (here === 'rec' && p.y < 1.2 && this.near(REC_RANGE.console, 3.2)) {
      return {
        act: 'range', label: 'Long range · four weapons · LMB fire', hold: 0, enabled: true,
        x: REC_RANGE.console.x, z: REC_RANGE.console.z, y: 0.04,
      };
    }
    if (here === 'rec' && p.y < 1.2 && this.near(TRAINING.console, 4.0)) {
      return {
        act: 'training', label: `Training course · ${TRAINING.energyCost} energy`, hold: 0, enabled: true,
        x: TRAINING.console.x, z: TRAINING.console.z, y: 0.04,
      };
    }

    if (here === 'exterior') return this.evaFocusFor();

    if (this.career) {
      const careerFocus = this.careerFocusFor();
      if (careerFocus) return careerFocus;
    }

    // A tracked side contract always wins the prompt at its work site. The
    // first hold diagnoses the report; the second hold performs the repair.
    const job = this.jobBoard && this.jobBoard.active;
    if (job && job.area === here && Math.abs(p.y - (job.y || 0)) < 1.6 && Math.hypot(p.x - job.x, p.z - job.z) < 3.0) {
      if (!job.investigated) {
        return {
          act: 'job', id: job.id, label: `Investigate · ${job.title}`,
          hold: this.investigationHold(), enabled: true, x: job.x, z: job.z, y: 0.04,
        };
      }
      const part = PARTS[job.requiredPart];
      if (!this.hasPart(job.requiredPart)) {
        return {
          act: 'job', id: job.id, label: `${job.work} · ${part.label} required`,
          hold: 0, enabled: false, x: job.x, z: job.z, y: 0.04,
        };
      }
      return {
        act: 'job', id: job.id, label: `${job.work} · ${part.label} · +${job.reward + (this.gear.drone ? 10 : 0)} CR`,
        hold: this.repairHold(job.hold), enabled: true, x: job.x, z: job.z, y: 0.04,
      };
    }

    if (this.life) {
      const lifeFocus = this.lifeFocusFor();
      if (lifeFocus) return lifeFocus;
    }

    if (here === 'promenade' && p.y < 1.2 && this.near(SUPPLY_STORE, 3.2)) {
      return {
        act: 'supplies', label: 'Field stores · parts & tools', hold: 0, enabled: true,
        x: SUPPLY_STORE.x, z: SUPPLY_STORE.z, y: 0.04,
      };
    }

    if (here === 'promenade' && p.y < 1.2 && this.near(WARDROBE, 3.0)) {
      return {
        act: 'wardrobe', label: 'Crew locker · wardrobe', hold: 0, enabled: true,
        x: WARDROBE.x, z: WARDROBE.z, y: 0.04,
      };
    }

    if (this.career && here === 'promenade' && this.near(CONSOLE, 3.6)) {
      return { act: 'jobboard', label: 'Career board · duties, pay & review', hold: 0, enabled: true, x: CONSOLE.x, z: CONSOLE.z, y: 0.04 };
    }

    // The split riser sits a stride from the med bay health station. Standing
    // at the riser must offer the repair, not the charger on the same wall.
    const atRiser = here === 'promenade' && !s.sealed && !!this.optionalTask('seal') && p.y < 1.6 && this.near(LEAK, 3.1);

    // Wall stations: hold to pour from whatever is left in the reserve.
    for (const c of CHARGERS) {
      if ((c.area || 'promenade') !== here) continue;
      if (atRiser) break;
      if (p.y > 1.0 || !this.near(c, 3.0)) continue;
      const st = this.chargers[c.id];
      const health = c.kind === 'health';
      const full = health ? this.state.health >= 99 : this.state.suit >= 99;
      const label = health ? 'Health station' : 'Suit charger';
      if (st.reserve <= 0.4) return { act: 'charge', id: c.id, label: `${label} · depleted`, hold: 0, enabled: false, x: c.x, z: c.z, y: 0.02 };
      if (full) return { act: 'charge', id: c.id, label: `${label} · ${health ? 'vitals' : 'suit'} full`, hold: 0, enabled: false, x: c.x, z: c.z, y: 0.02 };
      return { act: 'charge', id: c.id, label: `${label} · hold to recharge · ${Math.round(st.reserve)} in reserve`, hold: 0, enabled: true, x: c.x, z: c.z, y: 0.02 };
    }

    // The coolant cell waits on the Deck 6 bench and is installed on Deck 8.
    const cellTask = (this.plan.optionals || []).find((t) => t.needsCell && !this.isTaskDone(t));
    if (cellTask && !s.cell && here === 'cargo' && p.y < 1.4 && this.near(CELL, 2.9)) {
      return { act: 'cell', id: 'cell', label: 'Take the coolant cell', hold: HOLD.pickup, enabled: true, x: CELL.x, z: CELL.z, y: 0.06 };
    }

    // The sealant contract is a two-part job: find the canister, then the leak.
    const sealTask = here === 'promenade' ? this.optionalTask('seal') : null;
    if (sealTask && !s.sealed) {
      if (!s.carrying && p.y < 1.6 && this.near(CANISTER, 2.7)) {
        return { act: 'pickup', id: 'seal', label: 'Take the sealant canister', hold: HOLD.pickup, enabled: true, x: CANISTER.x, z: CANISTER.z, y: 0.06 };
      }
      // The riser is a deck fixture: standing on the catwalk above it is not
      // close enough to work on it.
      if (p.y < 1.6 && this.near(LEAK, 3.1)) {
        if (!s.carrying) {
          return { act: 'seal', id: 'seal', label: 'Coolant riser split — sealant required', hold: HOLD.seal, enabled: false, x: LEAK.x, z: LEAK.z, y: 0.04 };
        }
        return { act: 'seal', id: 'seal', label: sealTask.label, hold: sealTask.hold, enabled: true, x: LEAK.x, z: LEAK.z, y: 0.04 };
      }
    }

    const powered = s.power && s.breakers.size === 3;
    if (!this.career) for (const t of this.plan.optionals) {
      if (this.isTaskDone(t) || t.kind === 'seal') continue;
      if ((t.area || 'promenade') !== here) continue;
      if (!this.nearTask(t)) continue;
      const stage = this.stageFor(t);
      if (t.needsCell && !s.cell) {
        return { act: t.kind, id: t.id, label: `${t.name} — coolant cell required`, hold: stage.hold, enabled: false, x: t.x, z: t.z, y: 0.04 };
      }
      if (!powered) {
        return { act: t.kind, id: t.id, label: `${t.name} — no bus power`, hold: stage.hold, enabled: false, x: t.x, z: t.z, y: 0.04 };
      }
      const step = stage.count > 1 ? ` · ${stage.index + 1}/${stage.count}` : '';
      return { act: t.kind, id: t.id, label: `${stage.label}${step}`, hold: stage.hold, enabled: true, x: t.x, z: t.z, y: 0.04 };
    }

    if (here === 'promenade') {
      if (this.near(CONSOLE, 3.6)) {
        if (!s.power) return { act: 'console', label: 'Boot the operations console', hold: HOLD.console, enabled: true, x: CONSOLE.x, z: CONSOLE.z, y: 0.04 };
        return { act: 'jobboard', label: 'Station job board · contracts', hold: 0, enabled: true, x: CONSOLE.x, z: CONSOLE.z, y: 0.04 };
      }

      for (const b of BREAKERS) {
        if (!this.near(b, 2.8)) continue;
        if (s.breakers.has(b.id)) {
          return { act: 'online', id: b.id, label: `Breaker ${b.id} · online`, hold: 0, enabled: false, x: b.x, z: b.z, y: 0.04 };
        }
        if (!s.power) {
          return { act: 'breaker', id: b.id, label: `Breaker ${b.id} · no bus power`, hold: HOLD.breaker, enabled: false, x: b.x, z: b.z, y: 0.04 };
        }
        return { act: 'breaker', id: b.id, label: `Reset breaker ${b.id}`, hold: HOLD.breaker, enabled: true, x: b.x, z: b.z, y: 0.04 };
      }

      // Module doors sit on the same bulkhead as the breakers. Once every
      // fixture prompt has had its chance, the door takes focus in its frame.
      const door = this.doorFocus();
      if (door) {
        const powered = this.doorPowered();
        const lockdown = this.doorLockdown();
        return {
          act: 'door', id: door.id, label: this.doorPrompt(door), hold: 0,
          enabled: powered && !lockdown, x: door.x, z: door.z + 1.8, y: 0.04,
        };
      }

      if (p.y < 1.3 && this.near(EVA_PREP, 3.2)) {
        return {
          act: 'eva-suit', label: 'EVA prep · put on spacesuit', hold: 2.2, enabled: true,
          x: EVA_PREP.x, z: EVA_PREP.z + 0.9, y: 0.04,
        };
      }

      if (this.near(AIRLOCK, 3.8)) {
        if (s.airlock) return { act: 'airlock', label: 'Airlock cycling', hold: HOLD.airlock, enabled: false, x: AIRLOCK.x, z: AIRLOCK.z, y: 0.04 };
        const ready = s.power && s.breakers.size === 3 && this.allOptionalsDone();
        if (!ready) {
          const pending = this.plan.optionals.find((t) => !this.isTaskDone(t));
          const missing = !s.power ? 'power'
            : s.breakers.size < 3 ? 'breakers'
            : pending ? `the ${pending.name.toLowerCase()}`
            : 'the docking clamp';
          return { act: 'airlock', label: `Airlock locked — ${missing}`, hold: HOLD.airlock, enabled: false, x: AIRLOCK.x, z: AIRLOCK.z, y: 0.04 };
        }
        return { act: 'airlock', label: 'Cycle the docking airlock', hold: HOLD.airlock, enabled: true, x: AIRLOCK.x, z: AIRLOCK.z, y: 0.04 };
      }
    }

    // Transit is reachable from either lift lobby on the larger decks, so a
    // player does not have to cross the whole deck just to change levels.
    const lift = [this.areaDef.lift, this.areaDef.liftB]
      .filter(Boolean)
      .find((l) => p.y < 1.2 && Math.hypot(p.x - l.route.x, p.z - l.route.z) < 3.0);
    if (lift) {
      const bank = lift.bank || 'A';
      return { act: 'lift', label: `Transit lift ${bank} · choose area`, hold: 0, enabled: true, x: lift.route.x, z: lift.route.z, y: 0.04 };
    }

    // Crew are the last prompt in the chain: a workstation always wins, but a
    // crew member standing beside it can still be greeted from a step away.
    const crew = (this.npcs || []).find((n) => (n.def.area || 'promenade') === here
      && Math.abs(p.y) < 1.4
      && Math.hypot(p.x - n.x, p.z - n.z) < 2.6);
    if (crew) {
      return {
        act: 'talk', id: crew.def.id, label: `Talk · ${crew.name} · ${crew.def.role.toUpperCase()}`,
        hold: 0, enabled: true, x: crew.x, z: crew.z, y: 0.04,
      };
    }

    // Seats are the last prompt: work, crew and the lift all matter more than
    // a chair, but a chair should never be the one thing a player cannot use.
    const seat = this.seatFocusFor();
    if (seat) return seat;

    return null;
  }

  // Seats come from the same prop lists as their colliders, so the chair a
  // player sits in is the one they had to walk around. A seat facing a table or
  // a workbench is desk seating: same pose, but the prompt says why.
  seatSpots() {
    const area = this.area;
    if (!this._seatCache) this._seatCache = {};
    if (this._seatCache[area]) return this._seatCache[area];
    const spots = [];
    const add = (x, z, yaw, kind, desk) => spots.push({
      key: `${area}:${kind}:${x.toFixed(1)}:${z.toFixed(1)}`,
      x, z, yaw: yaw || 0, kind, desk: !!desk, drop: 0.4,
      label: desk ? (kind === 'bench' ? 'Sit at the table' : 'Sit at the desk') : kind === 'bench' ? 'Take a seat' : 'Sit down',
    });
    const props = AREA_PROPS[area] || [];
    const desks = props.filter((p) => p.type === 'table' || p.type === 'workbench');
    for (const p of props) {
      if (p.type !== 'chair' && p.type !== 'bench') continue;
      let desk = null;
      let best = 1.3;
      for (const d of desks) {
        const edge = Math.hypot(d.x - p.x, d.z - p.z) - Math.max(d.w, d.d) / 2;
        if (edge < best) {
          best = edge;
          desk = d;
        }
      }
      add(p.x, p.z, desk ? Math.atan2(desk.x - p.x, desk.z - p.z) : (p.rot || 0), p.type, !!desk);
    }
    // Promenade and cargo build their furniture outside the prop list.
    if (area === 'promenade') for (const b of BENCHES) add(b.x, b.z, Math.PI, 'bench', false);
    if (area === 'cargo') add(CELL_BENCH.x, CELL_BENCH.z, 0, 'bench', false);
    this._seatCache[area] = spots;
    return spots;
  }

  seatFocusFor() {
    const p = this.player;
    if (p.y > 1.15) return null;
    let best = null;
    let bestDist = 2.1;
    for (const s of this.seatSpots()) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    if (!best) return null;
    return {
      act: 'sit', id: best.key, seat: best,
      label: `${best.label} · ${AREAS[this.area].short}`,
      hold: 0, enabled: true, x: best.x, z: best.z, y: 0.04,
    };
  }

  sitAt(seat) {
    if (!seat || this.player.inVehicle) return;
    this.player.setSeated(seat);
    this.look.yaw = seat.yaw;
    this.look.pitch = clamp(this.look.pitch, -0.3, 0.2);
    this.keys.clear();
    this.mouseDown = false;
    this.dragLook = false;
    this.audio.blip();
    this.ui.toast(`SEATED · ${AREAS[this.area].short}`, 'dim');
  }

  standUp() {
    const p = this.player;
    const seat = p.seat;
    if (!seat) return;
    // Stand behind the seat where there is room, then fall back to the sides and
    // finally the front, so a bench against a bulkhead does not trap anyone.
    const colliders = this.playerColliders();
    const back = seat.yaw + Math.PI;
    const dirs = [back, back + Math.PI / 2, back - Math.PI / 2, seat.yaw];
    let spot = null;
    for (const a of dirs) {
      for (const d of [1.05, 1.45, 2.0, 0.8]) {
        const x = seat.x + Math.sin(a) * d;
        const z = seat.z + Math.cos(a) * d;
        if (!blocked(x, z, 0.34, colliders, seat.y)) {
          spot = { x, z };
          break;
        }
      }
      if (spot) break;
    }
    p.standFromSeat();
    p.placeAt(spot ? spot.x : seat.x, spot ? spot.z : seat.z, this.look.yaw, seat.y);
    this.audio.blip();
  }

  objectives() {
    if (this.career) {
      const c = this.career;
      const rows = c.duties.map((d, i) => ({
        id: d.id,
        label: `${AREAS[d.area].short} · ${d.title}`,
        done: d.done,
        active: !d.done && !c.duties.slice(0, i).some((x) => !x.done),
      }));
      if (c.emergency && !c.emergency.resolved) {
        rows.unshift({
          id: 'emergency', label: `EMERGENCY · ${c.emergency.title}`, done: false, active: true,
        });
      }
      if (c.call && !c.call.resolved) {
        rows.splice(rows[0]?.id === 'emergency' ? 1 : 0, 0, {
          id: 'call',
          label: `CREW CALL · ${c.call.title} · ${jobClock(c.call.timeLeft)}`,
          done: false, active: true,
        });
      }
      if (c.duties.every((d) => d.done)) {
        rows.push({
          id: 'end-day',
          label: `${AREAS.promenade.short} · All duties complete · return to the ops console`,
          done: false, active: true,
        });
      }
      return rows;
    }
    const s = this.state;
    const powered = s.power && s.breakers.size === 3;
    const rows = [
      { id: 'power', label: 'Boot the operations console', done: s.power, active: !s.power },
      {
        id: 'breakers',
        label: `Reset the deck breakers  ${s.breakers.size}/3`,
        done: s.breakers.size === 3,
        active: s.power && s.breakers.size < 3,
      },
    ];
    const next = powered ? this.nextOptional() : null;
    for (const t of this.plan.optionals) {
      const done = this.isTaskDone(t);
      const active = !!next && next.task.id === t.id;
      const deck = (t.area || 'promenade') !== this.area ? `${AREAS[t.area || 'promenade'].short} · ` : '';
      const gantry = (t.y || 0) > 0.5 ? 'Gantry · ' : '';
      let label = `${deck}${gantry}${t.label}`;
      if (t.kind === 'seal' && !s.sealed) {
        label = `${deck}${s.carrying ? 'Seal the coolant riser' : 'Find sealant · seal the coolant riser'}`;
      }
      if (!done && t.needsCell && !s.cell) label = `${AREAS.cargo.short} · Find the coolant cell`;
      const st = this.stageFor(t);
      const step = !done && st.count > 1 && !(t.needsCell && !s.cell) ? ` · ${st.index + 1}/${st.count}` : '';
      rows.push({ id: t.id, label: `${label}${step}`, done, active });
    }
    rows.push({
      id: 'airlock',
      label: 'Cycle the docking airlock',
      done: s.airlock,
      active: powered && this.allOptionalsDone() && !s.airlock,
    });
    return rows;
  }

  // Nearest open contract, with a small surcharge for jobs up on the gantry so
  // two of them get done in one climb instead of two.
  nextOptional() {
    const s = this.state;
    const p = this.player;
    let best = null;
    for (const t of this.plan.optionals) {
      if (this.isTaskDone(t)) continue;
      const area = t.area || 'promenade';
      let cellArea = null;
      let x = t.x;
      let z = t.z;
      let y = (t.y || 0) + (t.kind === 'comms' ? 2.3 : 1.75);
      let name = t.name;
      let baseY = t.y || 0;
      if (t.kind === 'seal') {
        if (!s.carrying) { x = CANISTER.x; z = CANISTER.z; y = 1.35; name = 'SEALANT'; baseY = 0; }
        else { x = LEAK.x; z = LEAK.z; y = 1.8; name = 'COOLANT LEAK'; baseY = 0; }
      }
      if (t.needsCell && !s.cell) {
        x = CELL.x; z = CELL.z; y = 1.4; name = 'COOLANT CELL'; baseY = 0;
        // the cell lives on the cargo deck, whatever deck the rig is on
        cellArea = 'cargo';
      }
      const climb = baseY > 0.5 && p.y < 0.5 ? 14 : 0;
      const deckPenalty = (cellArea || area) !== this.area ? 26 : 0;
      // Standing at a rig whose prerequisite is missing: lead the player to
      // the part instead of another job that happens to be closer.
      const atRig = t.needsCell && !s.cell && Math.hypot(p.x - t.x, p.z - t.z) < 8;
      const prereq = atRig ? -84 : 0;
      const d = Math.hypot(p.x - x, p.z - z) + climb + deckPenalty + prereq;
      const useArea = cellArea || area;
      if (!best || d < best.d) best = { task: t, x, y, z, name, baseY, d, area: useArea };
    }
    return best;
  }

  // One place for the guide target of an accepted side job. A diagnosed job
  // with no part sends the player to the field stores; a fresh job sends them
  // to its site. Fault responses use this too, so a warning has a real route.
  sideJobWaypoint(job) {
    if (!job) return null;
    if (job.investigated && !this.hasPart(job.requiredPart)) {
      const part = PARTS[job.requiredPart];
      return {
        x: SUPPLY_STORE.x, y: 1.85, z: SUPPLY_STORE.z + 2.2,
        name: `FIELD STORES · ${part ? part.label.toUpperCase() : 'PART'}`, baseY: 0, area: 'promenade',
      };
    }
    return {
      x: job.x, y: 1.88, z: job.z, name: `JOB · ${job.location}`,
      baseY: job.y || 0, area: job.area, job: true,
    };
  }

  waypointFor() {
    // The range uses the crosshair and lane markings. Deck-duty arrows only
    // cover the targets, so suppress the normal waypoint during a session.
    if (this.range.active) return null;
    // Outside the hull the deck duties and transit labels are meaningless.
    // Point at the next EVA work site, then at the port hatch to go home.
    if (this.area === 'exterior') {
      const task = EVA_TASKS.find((t) => !this.eva.done.has(t.id));
      if (task) {
        const s = EVA_SITES[task.site];
        if (s) return { x: s.x, y: s.y, z: s.z, name: `EVA · ${s.name}`, area: 'exterior' };
      }
      return { x: EVA_RETURN.x, y: EVA_RETURN.y, z: EVA_RETURN.z, name: 'EVA · PORT AIRLOCK', area: 'exterior' };
    }
    // A route set from the deck map is the player's explicit choice; updateWaypoint
    // turns a cross-deck target into the lift step on its own.
    if (this.manualWaypoint) return this.manualWaypoint;
    if (this.career) {
      const c = this.career;
      if (c.emergency && !c.emergency.resolved) {
        const e = c.emergency;
        return { x: e.x, y: 1.85, z: e.z, name: `EMERGENCY · ${e.title}`, area: e.area };
      }
      if (c.call && !c.call.resolved) {
        const call = c.call;
        return { x: call.x, y: 1.85, z: call.z, name: `CREW CALL · ${call.title}`, area: call.area };
      }
      const lifeWp = this.lifeWaypoint();
      if (lifeWp) return lifeWp;
      // A station fault response is a priority. Once the player accepts it from
      // the warning, the guide must stay on the repair site, then the stores if
      // the required part is missing. Duties wait behind it.
      const fixJob = this.jobBoard && this.jobBoard.active;
      if (fixJob && fixJob.faultId) {
        const fixWp = this.sideJobWaypoint(fixJob);
        if (fixWp) return fixWp;
      }
      const duty = c.duties.find((d) => !d.done);
      if (duty) {
        return { x: duty.x, y: 1.85, z: duty.z, name: `DUTY · ${duty.title}`, area: duty.area };
      }
      return { x: CONSOLE.x, y: 1.85, z: CONSOLE.z, name: `END DAY · OPS CONSOLE · ${AREAS.promenade.short}`, area: 'promenade' };
    }
    const lifeWp = this.lifeWaypoint();
    if (lifeWp) return lifeWp;
    const job = this.jobBoard && this.jobBoard.active;
    if (job) return this.sideJobWaypoint(job);
    const s = this.state;
    if (!s.power) return { x: CONSOLE.x, y: 1.85, z: CONSOLE.z + 1.7, name: 'OPS CONSOLE', area: 'promenade' };
    if (s.breakers.size < 3) {
      const missing = BREAKERS.filter((b) => !s.breakers.has(b.id));
      const p = this.player;
      const b = missing.reduce((best, cur) =>
        Math.hypot(p.x - cur.x, p.z - cur.z) < Math.hypot(p.x - best.x, p.z - best.z) ? cur : best);
      return { x: b.x, y: 2.0, z: b.z + 0.7, name: `BREAKER ${b.id}`, area: 'promenade' };
    }
    const next = this.nextOptional();
    if (next) return { x: next.x, y: next.y, z: next.z, name: next.name, baseY: next.baseY, area: next.area };
    if (!s.airlock) return { x: AIRLOCK.x + 1.4, y: 2.9, z: AIRLOCK.z, name: 'AIRLOCK', area: 'promenade' };
    return null;
  }

  markers() {
    const out = [];
    if (this.waypoint) out.push({ kind: 'objective', x: this.waypoint.x, z: this.waypoint.z });
    if (this.area === 'promenade') {
      out.push({ kind: 'rover', x: this.rover.x, z: this.rover.z });
      out.push({ kind: 'airlock', x: AIRLOCK.x, z: AIRLOCK.z });
    } else if (this.area === 'circuit' && this.raceVehicle) {
      out.push({ kind: 'rover', x: this.raceVehicle.x, z: this.raceVehicle.z });
    }
    // While a reading is low, the compass carries the station on this deck.
    // An off-deck station is a lift trip, so the vitals card names it instead
    // of drawing a bearing across the hull.
    const lowHealth = this.state.health <= 32;
    const lowSuit = this.state.suit <= 32;
    if (!this.player.inVehicle && (lowHealth || lowSuit)) {
      const kind = lowHealth ? 'health' : 'suit';
      const r = this.nearestStation(kind);
      if (r && r.sameArea) out.push({ kind: 'recovery', x: r.def.x, z: r.def.z, glyph: kind === 'health' ? '✚' : '⚡' });
    }
    return out;
  }

  nextObjective() {
    const o = this.objectives().find((x) => !x.done);
    return o ? o.label : 'All objectives complete';
  }

  // ---------- decks, lifts and routes ----------
  enterArea(id, spawn = null) {
    const def = areaOf(id);
    const fromVehicle = this.player.inVehicle ? this.vehicle() : null;
    this.area = id;
    this.areaDef = def;
    this.colliders = this.collidersByArea[id];
    this.cancelRace(false);
    this.scene.hideRaceGates();
    if (this.range.active) this.endRange();
    if (this.training.active) this.endTraining();
    const sp = spawn || def.lift.spawn;
    if (fromVehicle) fromVehicle.exit();
    this.player.inVehicle = false;
    this.player.placeAt(sp.x, sp.z, sp.yaw, sp.y || 0);
    const isEVA = id === 'exterior';
    if (isEVA) {
      this.eva.suitOn = true;
      this.eva.oxygen = 100;
      this.eva.done.clear();
    } else {
      this.eva.suitOn = false;
    }
    this.player.setEVA(isEVA);
    this.ui.setEVA(isEVA);
    this.player.camInit = false;
    this.look.yaw = sp.yaw;
    this.look.pitch = -0.04;
    this.look.offset = 0;
    this.scene.setArea(id);
    this.ui.setArea(def);
    this.rover.group.visible = id === 'promenade';
    for (const n of this.npcs) n.group.visible = (n.def.area || 'promenade') === id;
    this.lastPos = { x: sp.x, z: sp.z };
    // A route that only walked you to the lift has done its job once you ride.
    if (this.manualWaypoint?.lift && this.manualWaypoint.area !== id) this.manualWaypoint = null;
    this.waypoint = null;
    this.routePoints = [];
    this.routeTimer = 0;
    this.scene.clearWaypoint();
    this.scene.setRoute(null);
    this.focus = null;
    this.holdT = 0;
    this.holdKey = null;
    this.audio.blip();

    const pendingRace = this.pendingRace && TRACK_BY_ID[this.pendingRace];
    if (pendingRace && pendingRace.area === id) {
      this.pendingRace = null;
      this.deployRace(pendingRace);
      return;
    }
    if (this.pendingArena && id === 'rec') {
      const mode = this.pendingArena;
      this.pendingArena = null;
      if (mode === 'range') this.startRange();
      else this.startTraining();
    }
  }

  travelTo(id, spawn = null) {
    if (!AREAS[id] || id === this.area || this.travel) return;
    if (this.range.active) this.endRange();
    if (this.training.active) this.endTraining();
    this.closeTransit();
    this.travel = { to: id, t: 0, swapped: false, spawn };
    this.keys.clear();
    this.mouseDown = false;
    this.dragLook = false;
    this.audio.servo(0.4);
    this.ui.fade(true);
  }

  // A deck swap should end with a name, not a silent cut. The HUD already
  // carries the next objective, so this is one line and nothing else.
  confirmArrival() {
    const area = AREAS[this.area];
    if (!area) return;
    const name = area.name.split('· ')[1] || area.short;
    this.ui.toast(`${area.short} · ${name}`.toUpperCase(), 'amber');
    this.emit(`${area.role || area.zone}.`, 'dim', area.short);
  }

  openTransit() {
    if (this.travel) return;
    this.transitOpen = true;
    this.keys.clear();
    this.mouseDown = false;
    this.ui.showTransit(true);
    document.exitPointerLock?.();
  }

  closeTransit() {
    if (!this.transitOpen) return;
    this.transitOpen = false;
    this.ui.showTransit(false);
  }

  openJobBoard(tab = this.career ? 'duties' : 'jobs') {
    if (!this.started || this.mission.status !== 'running' || this.paused || this.dying > 0 || this.ui.modalOpen || this.ui.dayReviewOpen || this.ui.boardOpen || this.ui.wardrobeOpen || this.transitOpen || this.travel) return;
    if (this.range.active) this.endRange();
    if (this.training.active) this.endTraining();
    this.ui.showJobs(true, tab);
    this.keys.clear();
    this.mouseDown = false;
    this.dragLook = false;
    this.audio.blip();
    document.exitPointerLock?.();
  }

  closeJobBoard() {
    if (!this.ui.boardOpen) return;
    this.ui.showJobs(false);
    this.requestLock();
  }

  openWardrobe() {
    if (!this.started || this.mission.status !== 'running' || this.paused || this.dying > 0
      || this.ui.modalOpen || this.ui.dayReviewOpen || this.ui.boardOpen || this.ui.wardrobeOpen || this.transitOpen || this.travel) return;
    this.ui.showWardrobe(true);
    this.keys.clear();
    this.mouseDown = false;
    this.dragLook = false;
    this.audio.blip();
    document.exitPointerLock?.();
  }

  closeWardrobe() {
    if (!this.ui.wardrobeOpen) return;
    this.ui.showWardrobe(false);
    this.requestLock();
  }

  selectWardrobeItem(slotId, itemId) {
    const item = WARDROBE_ITEMS[itemId];
    if (!item || item.slot !== slotId) return;
    this.ui.wardrobeSel = { slot: slotId, item: itemId };
    this.audio.blip();
    this.ui.renderWardrobe();
  }

  commitWardrobe() {
    const sel = this.ui.wardrobeSel;
    if (sel) this.buyWardrobeItem(sel.slot, sel.item);
  }

  buyWardrobeItem(slotId, itemId) {
    const slot = WARDROBE_SLOTS.find((s) => s.id === slotId);
    const item = WARDROBE_ITEMS[itemId];
    if (!slot || !item || item.slot !== slotId) return;
    const w = this.wardrobe;
    const owned = w.owned[slotId].includes(itemId);
    if (!owned) {
      if (this.jobBoard.credits < item.cost) {
        const short = item.cost - this.jobBoard.credits;
        this.ui.toast(`NOT ENOUGH CREDITS · NEED ${short} MORE CR FOR ${item.name.toUpperCase()}`, 'bad');
        this.audio.blip();
        this.ui.renderWardrobe();
        return;
      }
      this.jobBoard.credits -= item.cost;
      w.owned[slotId].push(itemId);
      this.saveCredits();
      this.audio.pickup();
      this.ui.toast(`${item.name.toUpperCase()} ACQUIRED · −${item.cost} CR`, 'good');
      this.emit(`${item.name} added to the crew locker. ${slot.label.toLowerCase()} slot outfitted.`, 'good', 'LOCKER');
    } else {
      this.audio.blip();
      this.ui.toast(`${item.name.toUpperCase()} EQUIPPED`, 'amber');
    }
    w.equipped[slotId] = itemId;
    this.ui.wardrobeSel = { slot: slotId, item: itemId };
    this.saveWardrobe();
    this.player.applyWardrobe(w);
    this.ui.renderWardrobe();
  }

  // The walk-to-the-lift hint and the map's lift route both mean the nearer
  // car on this deck, so they measure it the same way.
  nearestCar() {
    const lifts = [this.areaDef.lift, this.areaDef.liftB].filter(Boolean);
    if (!lifts.length) return null;
    return lifts.reduce((best, cur) => (
      Math.hypot(cur.route.x - this.player.x, cur.route.z - this.player.z)
        < Math.hypot(best.route.x - this.player.x, best.route.z - this.player.z) ? cur : best
    ), lifts[0]);
  }

  // Point the destination marker and the floating guide arrow at the next
  // objective. On another deck both point at the local lift instead.
  updateWaypoint(dt) {
    // A room route ends when the player actually reaches it. The short arm
    // delay stops a route to the room you are standing in from blinking away.
    const manual = this.manualWaypoint;
    if (manual) {
      manual.wait = (manual.wait || 0) + dt;
      if (manual.wait > 1.2 && manual.area === this.area
        && Math.hypot(manual.x - this.player.x, manual.z - this.player.z) < 2.6) {
        this.manualWaypoint = null;
        this.emit(`${manual.name.replace('ROUTE · ', '')} reached.`, 'good', 'MAP');
      }
    }
    const raw = this.waypointFor();
    if (!raw) {
      this.waypoint = null;
      this.scene.clearWaypoint();
      this.routePoints = [];
      this.routeKey = '';
      return;
    }
    const area = raw.area || 'promenade';
    let wp = raw;
    if (area !== this.area) {
      const l = this.nearestCar();
      if (l) {
        const via = `LIFT ${l.bank || 'A'} · ${AREAS[area].short}`;
        wp = { x: l.route.x, y: 2.0, z: l.route.z, name: raw.job ? `JOB · ${via}` : via, baseY: 0, via: area, area };
      }
    }
    this.waypoint = wp;
    this.updateGuideRoute(wp);
    const near = Math.hypot(wp.x - this.player.x, wp.z - this.player.z) < 3.0;
    this.scene.setWaypoint(wp.x, wp.y, wp.z, wp.name, wp.baseY || 0, near);
  }

  // The floating guide arrow follows the same walkable lattice the deck plan
  // uses, so it points around a bulkhead instead of through it. A* only runs
  // when the destination changes or the player has walked far enough that the
  // next bend is stale; walking itself stays cheap.
  updateGuideRoute(wp) {
    if (!wp) {
      this.routePoints = [];
      this.routeKey = '';
      return;
    }
    const key = `${wp.area || 'promenade'}|${Math.round(wp.x * 2)}|${Math.round(wp.z * 2)}`;
    const moved = Math.hypot(this.player.x - this.routeFrom.x, this.player.z - this.routeFrom.z);
    if (key === this.routeKey && moved < 2.2) return;
    this.routeKey = key;
    this.routeFrom.x = this.player.x;
    this.routeFrom.z = this.player.z;
    const nav = this.nav[this.area];
    this.routePoints = nav
      ? (nav.route(this.player.x, this.player.z, this.player.y, wp.x, wp.z, wp.baseY || 0) || [])
      : [];
  }

  // Clicking a room on the deck map sets a real waypoint. On another deck the
  // usual waypoint logic points at the nearest lift first, so the walk still
  // happens; it never teleports the player.
  routeToRoom(roomId) {
    const anchor = ROOM_ANCHORS[roomId];
    const room = STATION_ROOMS.find((r) => r.id === roomId);
    if (!anchor || !room || !AREAS[anchor.area]) return null;
    this.manualWaypoint = {
      x: anchor.x, y: 1.85, z: anchor.z, area: anchor.area, baseY: 0,
      name: `ROUTE · ${room.name}`, room: roomId, wait: 0,
    };
    this.audio.blip();
    this.ui.toast(`${room.name} · ROUTE SET`, 'amber');
    this.emit(anchor.area === this.area
      ? `${room.name} marked. Guide arrow updated.`
      : `${room.name} marked. Transit lift · ${AREAS[anchor.area].short}.`, 'dim', 'MAP');
    return this.manualWaypoint;
  }

  // The map's "walk to lift" button heads for the nearer car on the player's
  // own deck. Standing at it already there is nothing to add, but a route the
  // player already set is theirs to keep.
  routeToLift() {
    const car = this.nearestCar();
    if (!car) return null;
    const bank = car.bank || 'A';
    const dist = Math.hypot(car.route.x - this.player.x, car.route.z - this.player.z);
    this.audio.blip();
    if (dist < 3) {
      this.ui.toast(`LIFT ${bank} · PRESS E TO RIDE`, 'amber');
      this.emit(`Lift ${bank} is here. Press E to choose a deck.`, 'dim', 'TRANSIT');
      return null;
    }
    this.manualWaypoint = {
      x: car.route.x, y: 1.9, z: car.route.z, area: this.area, baseY: 0,
      name: `ROUTE · LIFT ${bank}`, lift: true, wait: 0,
    };
    this.ui.toast(`LIFT ${bank} · ROUTE SET`, 'amber');
    this.emit(`Lift ${bank} marked · ${Math.round(dist)} m. Take it to change deck.`, 'dim', 'TRANSIT');
    return this.manualWaypoint;
  }

  // The supply screen can be read from any deck, but the parts live behind the
  // promenade counter. This points a real route at the store and closes the
  // slate so the guide arrow can take over.
  routeToSupplies() {
    this.manualWaypoint = {
      x: SUPPLY_STORE.x, y: 1.85, z: SUPPLY_STORE.z + 1.6, area: 'promenade', baseY: 0,
      name: 'ROUTE · FIELD STORES', wait: 0,
    };
    this.audio.blip();
    this.ui.toast('FIELD STORES · ROUTE SET', 'amber');
    this.emit(this.area === 'promenade'
      ? 'Field stores marked. Guide arrow updated.'
      : `Field stores marked. Transit lift · ${AREAS.promenade.short}.`, 'dim', 'MAP');
    if (this.ui.boardOpen) this.ui.showJobs(false);
    return this.manualWaypoint;
  }

  clearRoute() {
    if (!this.manualWaypoint) return;
    this.manualWaypoint = null;
    this.audio.blip();
    this.ui.toast('ROUTE CLEARED', 'dim');
  }

  // ---------- interaction ----------
  interact(f, clean = false) {
    if (!f || !f.enabled) return;
    switch (f.act) {
      case 'rover': {
        const v = this.vehicle();
        if (!this.usedRover && this.area === 'promenade') {
          this.usedRover = true;
          this.failDirective('onfoot');
          if (this.career) {
            this.career.usedRover = true;
            if (this.career.order?.id === 'own-two-feet' && !this.career.order.failed) {
              this.career.order.failed = true;
              this.ui.toast('SHIFT ORDER LOST · ROVER USED', 'bad');
              this.emit('Own Two Feet: the deck rover was used. The order is lost for this shift.', 'bad', 'CAREER');
              this.saveCareer();
              this.ui.refreshDuties();
            }
          }
        }
        this.lifeGuideId = null;
        this.player.inVehicle = true;
        v.enter();
        this.look.yaw = v.heading;
        this.audio.blip();
        this.emit(`${v.spec?.name || 'Vehicle'} powered. W/S drive, A/D steer, Space brake, E to step out.`, 'dim', 'VEHICLE');
        const t = this.raceTrack();
        if (!this.race.active && Math.hypot(v.x - t.gates[0].x, v.z - t.gates[0].z) < 6.0) {
          const modeBest = this.raceBest(t);
          const best = modeBest ? ` · BEST ${this.formatRace(modeBest)}` : '';
          this.ui.toast(`${t.name.toUpperCase()} READY${best} · ROLL THROUGH THE START GATE`, 'amber');
        }
        break;
      }
      case 'range':
        this.startRange();
        break;
      case 'range-exit':
        this.endRange();
        break;
      case 'training':
        this.startTraining();
        break;
      case 'training-exit':
        this.endTraining();
        break;
      case 'lift':
        this.openTransit();
        break;
      case 'door': {
        const d = this.doors.find((x) => x.id === f.id);
        if (!d) return;
        if (!this.doorPowered()) {
          this.ui.toast('MODULE DOOR · NO POWER', 'bad');
          this.audio.blip();
          return;
        }
        if (this.doorLockdown()) {
          this.ui.toast('SECURITY LOCKDOWN · DOOR OVERRIDE DENIED', 'bad');
          this.audio.directive();
          return;
        }
        d.manualLock = !d.manualLock;
        d.target = d.manualLock ? 0 : 1;
        d.closeDelay = d.manualLock ? 0 : 0.8;
        this.ui.toast(d.manualLock ? 'MODULE DOOR LOCKED' : 'MODULE DOOR UNLOCKED', d.manualLock ? 'amber' : 'good');
        this.emit(`${d.label} module door ${d.manualLock ? 'locked' : 'unlocked'}.`, 'dim', 'DOORS');
        break;
      }
      case 'jobboard':
        this.openJobBoard();
        break;
      case 'supplies':
        this.openJobBoard('supplies');
        break;
      case 'wardrobe':
        this.openWardrobe();
        break;
      case 'duty':
        this.completeDuty(f.id, clean);
        break;
      case 'call':
        this.resolveCrewCall(clean);
        break;
      case 'talk':
        this.talkTo(f.id);
        break;
      case 'sit':
        this.sitAt(f.seat);
        break;
      case 'stand':
        this.standUp();
        break;
      case 'emergency':
        this.resolveEmergency(clean);
        break;
      case 'life':
        this.doLifeActivity(f.id);
        break;
      case 'job':
        this.workJob(f.id, clean);
        break;
      case 'cell':
        this.state.cell = true;
        this.scene.setCell(false);
        this.audio.pickup();
        this.emit('Coolant cell in hand. The purge rig is two decks up.', 'good', 'SUIT');
        this.ui.toast('COOLANT CELL ACQUIRED', 'good');
        break;
      case 'exit': {
        const v = this.vehicle();
        this.player.inVehicle = false;
        v.exit();
        // Step out to whichever side is clear instead of forcing the player
        // into a bulkhead or a crate when the vehicle is parked tight.
        const bounds = this.areaDef || DECK;
        const spots = [v.heading + Math.PI / 2, v.heading - Math.PI / 2, v.heading + Math.PI].map((a, i) => {
          const dist = i === 2 ? 2.5 : 2.0;
          return {
            x: clamp(v.x + Math.sin(a) * dist, bounds.minX + 1.4, bounds.maxX - 1.4),
            z: clamp(v.z + Math.cos(a) * dist, bounds.minZ + 1.3, bounds.maxZ - 1.3),
          };
        });
        const spot = spots.find((s) => !blocked(s.x, s.z, 0.52, this.colliders)) || spots[0];
        this.player.placeAt(spot.x, spot.z, v.heading);
        this.audio.blip();
        break;
      }
      case 'pickup':
        this.state.carrying = true;
        this.scene.setCanister(false);
        this.audio.pickup();
        this.emit('Sealant canister in hand. The med bay riser is west of here.', 'good', 'SUIT');
        this.ui.toast('SEALANT ACQUIRED', 'good');
        break;
      case 'console':
        this.state.power = true;
        this.boostStation('engineering', 6, 'power', 4);
        this.scene.setAux(true);
        this.audio.power();
        this.ui.setPhase('MAIN BUS');
        this.emit('Auxiliary bus online. Console is yours.', 'good', 'OPS');
        this.emit('Three breakers tripped: habitat, life support, docking.', 'dim', 'OPS');
        this.npcSay('ito', 'I see the console from here. Bring the sections up one at a time.');
        break;
      case 'status':
        this.audio.blip();
        this.emit(`Next: ${this.nextObjective()}.`, 'dim', 'OPS');
        break;
      case 'breaker': {
        const b = BREAKERS.find((x) => x.id === f.id);
        if (!b) return;
        this.state.breakers.add(b.id);
        this.boostStation('engineering', 2, 'power', 1);
        this.scene.setSection(sectionAt(b.x), true);
        this.audio.breaker();
        this.emit(`Breaker ${b.id} closed — ${b.label.split('· ')[1]} live.`, 'good', 'POWER');
        if (this.state.breakers.size === 3) {
          this.emit('All three sections live. Only the coolant riser is still open.', 'good', 'POWER');
          this.npcSay('voss', "Deck's coming up. I can see it from the lock.");
          this.ui.toast('DECK 7 FULLY POWERED', 'good');
        }
        break;
      }
      case 'comms': {
        const t = this.plan.optionals.find((x) => x.kind === 'comms');
        if (t && !this.advanceTask(t)) break;
        this.state.comms = true;
        this.state.tasks.add('comms');
        this.boostStation('command', 5, 'security', 3);
        this.scene.setComms(true);
        this.audio.comms();
        this.emit('Comms mast realigned. The tug has a clear channel.', 'good', 'OPS');
        this.npcSay('voss', 'I have you on the short range now. Keep going.');
        this.ui.toast('COMMS RESTORED', 'good');
        break;
      }
      case 'clamp': {
        const t = this.plan.optionals.find((x) => x.kind === 'clamp');
        if (t && !this.advanceTask(t)) break;
        this.state.clamp = true;
        this.state.tasks.add('clamp');
        this.boostStation('hangar', 5, 'security', 3);
        this.scene.setClamp(true);
        this.audio.clamp();
        this.emit('Docking clamp released. The collar is free.', 'good', 'DOCK');
        this.ui.toast('DOCKING CLAMP RELEASED', 'good');
        break;
      }
      case 'seal':
        this.state.sealed = true;
        this.state.carrying = false;
        this.state.tasks.add('seal');
        this.boostStation('promenade', 5, 'oxygen', 3);
        this.scene.sealLeak();
        this.audio.seal();
        this.emit('Riser sealed. Med bay pressure is holding.', 'good', 'SUIT');
        this.npcSay('ito', 'Line is green on my board. Airlock is the last item.');
        break;
      case 'scrubber':
      case 'latch':
      case 'crane':
      case 'gyro':
      case 'relay':
      case 'valve':
      case 'purge':
      case 'pump':
      case 'beacon': {
        const t = this.plan.optionals.find((x) => x.id === f.id);
        if (!t) return;
        if (!this.advanceTask(t)) return;
        this.state.tasks.add(t.id);
        this.boostStation(t.area || this.area, 3);
        if (t.needsCell) {
          this.state.cell = false;
          this.scene.setCell(false);
        }
        this.scene.setTaskDone(t.id);
        if (t.kind === 'scrubber') this.audio.servo(0.8);
        else if (t.kind === 'latch') this.audio.clamp();
        else if (t.kind === 'crane') this.audio.clamp();
        else if (t.kind === 'purge') this.audio.seal();
        else if (t.kind === 'gyro') this.audio.power();
        else if (t.kind === 'valve') this.audio.servo(0.6);
        else if (t.kind === 'pump') this.audio.servo(1.1);
        else if (t.kind === 'beacon') this.audio.power();
        else this.audio.comms();
        this.emit(t.doneText, 'good', 'ENG');
        this.ui.toast(t.toast, 'good');
        break;
      }
      case 'eva-suit':
        this.startEVA();
        break;
      case 'eva-return':
        this.endEVA();
        break;
      case 'eva-task':
        this.completeEVATask(f.id, clean);
        break;
      case 'eva-ship':
        this.boardEVAShip();
        break;
      case 'airlock':
        this.state.airlock = true;
        this.boostStation('promenade', 4, 'morale', 2);
        this.scene.openAirlock();
        this.audio.airlock();
        this.emit('Airlock cycling. The docking tug is alongside.', 'good', 'DOCK');
        this.complete();
        break;
      default:
        break;
    }
  }

  actionHeld() {
    return this.keys.has('e') || this.mouseDown;
  }

  updateHold(dt) {
    if (this.holdLock) {
      if (!this.actionHeld()) this.holdLock = false;
      this.holdHeld = false;
      return;
    }
    const f = this.focus;
    if (!f || !f.enabled || !(f.hold > 0)) {
      this.holdT = 0;
      this.holdHeld = false;
      return;
    }
    const key = `${f.act}:${f.id || ''}`;
    const held = this.actionHeld();
    if (!held) {
      // Releasing inside the band is clean work. Releasing after the band but
      // before the end still finishes the job, so a late hand is never wasted.
      if (this.holdHeld && this.holdT > 0 && this.isCleanAct(f)) {
        const ratio = this.holdT / f.hold;
        const band = this.cleanBand();
        const clean = ratio >= band.min && ratio <= band.max;
        if (clean || ratio > band.max) {
          this.holdT = 0;
          this.holdLock = true;
          this.holdHeld = false;
          this.interact(f, clean);
          return;
        }
      }
      this.holdHeld = false;
      this.holdT = Math.max(0, this.holdT - dt * 4);
      this.holdKey = key;
      return;
    }
    this.holdHeld = true;
    if (key !== this.holdKey) {
      this.holdKey = key;
      this.holdT = 0;
    }
    this.holdT += dt;
    // Teach the clean band once, on the first real work hold, not on every
    // panel or station. The shift order also points at it on day one.
    if (!this.cleanHinted && this.isCleanAct(f) && this.holdT > 0.25) {
      this.cleanHinted = true;
      this.ui.toast('CLEAN WORK · RELEASE INSIDE THE GREEN BAND', 'amber');
    }
    if (this.holdT >= f.hold) {
      this.holdT = 0;
      this.holdLock = true;
      this.holdHeld = false;
      this.interact(f, false);
    }
  }

  // ---------- suit, hazards, chapters ----------
  suitSay(text) {
    this.emit(text, 'bad', 'SUIT');
    this.audio.suit();
    this.ui.suitLine(text);
  }

  // A low reading needs a destination, not just a warning. Stations are
  // per-deck, so an off-deck answer is costed through the lift instead of
  // measured straight through the hull. Dry stations are a last resort: the
  // player is still pointed the right way, but a stocked deck is preferred.
  nearestStation(kind) {
    const p = this.player;
    const lift = this.areaDef && this.areaDef.lift ? this.areaDef.lift.route : null;
    let best = null;
    for (const def of CHARGERS) {
      if (def.kind !== kind) continue;
      const st = this.chargers[def.id];
      const dry = !st || st.reserve <= 0.4;
      const area = def.area || 'promenade';
      const sameArea = area === this.area;
      let dist;
      if (sameArea) {
        dist = Math.hypot(def.x - p.x, def.z - p.z);
      } else {
        const there = areaOf(area).lift;
        const toLift = lift ? Math.hypot(lift.x - p.x, lift.z - p.z) : 0;
        const afterLift = there ? Math.hypot(def.x - there.route.x, def.z - there.route.z) : 0;
        // A ride between decks costs a walk even when both cars are close.
        dist = toLift + 24 + afterLift;
      }
      const cand = { def, area, sameArea, dist, dry, reserve: st ? st.reserve : 0 };
      if (!best || (best.dry && !dry) || (best.dry === dry && dist < best.dist)) best = cand;
    }
    return best;
  }

  // Cardinal bearing that matches the compass strip's tick labels, so the HUD
  // hint and the bearing marker never disagree about which way is north.
  bearingTo(x, z) {
    const dx = x - this.player.x;
    const dz = z - this.player.z;
    const deg = ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360;
    return { deg, card: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8] };
  }

  // Wording shared by the two low-vitals calls.
  stationAdvice(kind, lead) {
    const r = this.nearestStation(kind);
    if (!r) return lead;
    const what = kind === 'health' ? 'health station' : 'suit charger';
    if (!r.sameArea) return `${lead} Nearest ${what} is on ${AREAS[r.area].short} — take the lift.`;
    const dir = this.bearingTo(r.def.x, r.def.z);
    const glyph = kind === 'health' ? '✚' : '⚡';
    return `${lead} Nearest ${what} ${Math.round(r.dist)} m ${dir.card} — follow the ${glyph} bearing.`;
  }

  updateVitals(dt) {
    const s = this.state;
    const p = this.player;
    this.hurt = Math.max(0, this.hurt - dt * 2.2);
    let breached = false;

    const hz = p.inVehicle ? null : this.scene.hazardAt(p.x, p.z, p.y);
    if (hz) {
      // Sixty percent lands on the suit, the rest reaches the body. Both
      // pools are part of the same mistake, so both need topping up after.
      const amount = hz.dps * dt;
      const toSuit = Math.min(s.suit, amount * 0.6);
      s.suit -= toSuit;
      s.health -= amount - toSuit;
      this.hurt = Math.min(1, this.hurt + dt * 3.6);
      this.addShake(dt * (hz.kind === 'arc' ? 0.55 : 0.42));
      if (s.suit <= 0 && !this.suitBreach) {
        this.suitBreach = true;
        breached = true;
        // The breach line already says more than "suit low"; do not let the
        // one-shot warning replace it a moment later.
        this.vitalsWarn.suit = true;
        const r = this.nearestStation('suit');
        this.suitSay(r && !r.sameArea
          ? `Suit power depleted — damage is reaching the body. Suit charger: ${AREAS[r.area].short}, via lift.`
          : 'Suit power depleted — damage is reaching the body. Find a suit charger.');
      }
      this.hazardSoundT -= dt;
      if (this.hazardSoundT <= 0) {
        this.hazardSoundT = hz.kind === 'arc' ? 0.55 : 0.8;
        if (hz.kind === 'arc') this.audio.zap();
        else this.audio.hiss();
      }
      // The breach line is the important one; the periodic warning must not
      // overwrite it on the same frame.
      if (!breached && this.hazardWarnT <= 0) {
        this.hazardWarnT = 7;
        this.audio.hurt();
        const suitRate = Math.round(hz.dps * 0.6);
        const hpRate = Math.max(0, Math.round(hz.dps) - suitRate);
        this.suitSay(`Warning: ${hz.label.toLowerCase()}. Suit -${suitRate}/s, health -${hpRate}/s. Clear the area.`);
      }
      if (!this.tookHazard) {
        this.tookHazard = true;
        this.failDirective('contact');
      }
    } else if (s.suit > 5) {
      this.suitBreach = false;
    }
    this.hazardWarnT = Math.max(0, this.hazardWarnT - dt);

    // Hold E or LMB at a wall station to pour from its reserve.
    const f = this.focus;
    const def = f && f.act === 'charge' ? CHARGERS.find((c) => c.id === f.id) : null;
    if (def && this.actionHeld()) {
      const st = this.chargers[def.id];
      const health = def.kind === 'health';
      const value = health ? s.health : s.suit;
      if (st && st.reserve > 0 && value < 100) {
        const give = Math.min(32 * dt, st.reserve, 100 - value);
        st.reserve = Math.max(0, st.reserve - give);
        if (give > 0 && !this.usedCharger) {
          this.usedCharger = true;
          this.failDirective('selfreliant');
        }
        if (health) s.health += give;
        else s.suit += give;
        this.chargeSoundT -= dt;
        if (this.chargeSoundT <= 0) {
          this.chargeSoundT = 0.28;
          this.audio.chargeTick(health);
        }
        if (st.reserve <= 0.4 && !st.announced) {
          st.announced = true;
          this.suitSay(`${def.label} is dry.`);
        }
      }
    } else {
      this.chargeSoundT = 0;
    }

    if (s.suit <= 30 && !this.vitalsWarn.suit) {
      this.vitalsWarn.suit = true;
      this.suitSay(this.stationAdvice('suit', 'Suit power low.'));
    }
    if (s.health <= 30 && !this.vitalsWarn.health) {
      this.vitalsWarn.health = true;
      this.suitSay(this.stationAdvice('health', 'Vital signs critical.'));
    }
    if (s.suit > 45) this.vitalsWarn.suit = false;
    if (s.health > 45) this.vitalsWarn.health = false;

    // The MedBay is a real recovery room, not just a contract site. Its
    // recovery rate follows habitat condition and oxygen reserve.
    if (this.area === 'habitat' && s.health > 0 && s.health < 100 && !p.inVehicle
      && Math.hypot(p.x - MEDBAY.x, p.z - MEDBAY.z) < MEDBAY.r) {
      const o = this.operations;
      const quality = o ? (o.rooms.habitat * 0.6 + o.systems.oxygen * 0.4) / 100 : 0.7;
      s.health = Math.min(100, s.health + dt * (0.9 + quality * 2.6));
      if (!this.medbayNotice) {
        this.medbayNotice = true;
        this.emit('Med bay scanners online. Treatment rate follows deck condition and oxygen reserve.', 'good', 'MED');
      }
    }

    if (s.health <= 0) this.suitFailure();
  }

  suitFailure() {
    if (this.dying > 0) return;
    this.state.health = 0;
    this.dying = 2.6;
    this.mission.timeLeft = Math.max(0.4, this.mission.timeLeft - 12);
    this.keys.clear();
    this.mouseDown = false;
    this.holdT = 0;
    this.hurt = 1;
    this.audio.failure();
    this.ui.suitFailure(true);
    this.emit('Suit integrity failed. Emergency revival — twelve seconds off the window.', 'bad', 'SUIT');
  }

  revive() {
    this.dying = 0;
    this.state.health = 50;
    this.state.suit = 35;
    this.vitalsWarn = { suit: false, health: false };
    this.hurt = 0;
    this.holdT = 0;
    this.holdKey = null;
    if (this.player.inVehicle) {
      this.player.inVehicle = false;
      this.vehicle().exit();
    }
    if (this.range.active) this.endRange();
    if (this.training.active) this.endTraining();
    const sp = this.areaDef.lift.respawn;
    this.player.placeAt(sp.x, sp.z, sp.yaw);
    this.look.yaw = sp.yaw;
    this.look.pitch = -0.04;
    this.ui.suitFailure(false);
    this.audio.suit();
    this.emit('Suit rebooted. Vitals at fifty percent. The clock never stopped.', 'dim', 'SUIT');
    this.ui.toast('EMERGENCY REVIVAL · MED BAY', 'amber');
  }

  advanceChapter() {
    const s = this.state;
    const stage = s.airlock ? 5 : this.allOptionalsDone() ? 4 : s.breakers.size === 3 ? 3 : s.power ? 2 : 1;
    if (stage <= this.chapter) return;
    this.chapter = stage;
    if (stage === 2) {
      this.ui.chapter('CHAPTER 02', 'THREE SECTIONS', 'POWER DISTRIBUTION · DECK 7');
    } else if (stage === 3) {
      this.ui.chapter('CHAPTER 03', 'PRESSURE DROP', 'COOLANT MAIN · PROMENADE');
      // Only the cold start opens with the coolant main letting go.
      if (this.missionDef.id === 'coldstart') this.incidentTimer = 1.1;
    } else if (stage === 4) {
      this.ui.chapter('CHAPTER 04', 'THE LOCK', 'DOCKING COLLAR · PORT SIDE');
      this.npcSay('voss', 'Collar release is the last item. I have the tug holding.');
    }
  }

  startIncident() {
    this.scene.triggerIncident();
    this.incidentSeen = true;
    this.audio.steamBurst();
    this.audio.alarm();
    this.addShake(0.55);
    this.emit('Pressure loss on the promenade. The coolant main has let go.', 'bad', 'ENG');
    this.ui.toast('PRESSURE LOSS · COOLANT MAIN', 'bad');
    this.suitSay('Warning: coolant main rupture. Clear the area.');
    this.npcSay('voss', 'I felt that through the hull. Get clear of it!');
  }

  // ---------- mission ----------
  rating() {
    const left = this.mission.timeLeft;
    let tier = left >= 240 ? 3 : left >= 150 ? 2 : left >= 75 ? 1 : 0;
    if (this.directives.length && this.directives.every((d) => d.ok)) tier = Math.min(3, tier + 1);
    return ['C', 'B', 'A', 'S'][tier];
  }

  result(ok) {
    return {
      ok,
      rating: this.mission.rating,
      used: Math.max(0, this.missionDef.limit - this.mission.timeLeft),
      left: Math.max(0, this.mission.timeLeft),
      walked: this.walked,
      status: this.mission.status,
      directives: this.directives.map((d) => ({ label: d.label, ok: d.ok })),
      bonus: this.directives.length > 0 && this.directives.every((d) => d.ok),
    };
  }

  complete() {
    if (this.career) return;
    if (this.state.done) return;
    this.state.done = true;
    this.mission.status = 'done';
    this.mission.rating = this.rating();
    this.audio.complete();
    this.audio.finish();
    this.emit('Shift objectives complete. All decks are secured.', 'good', 'LOG');
    this.npcSay('voss', 'Lock is green. Bringing the tug alongside — good shift.', 'good');
    this.ui.toast('STATION SECURE', 'good');
    const met = this.directives.filter((d) => d.ok).length;
    if (this.directives.length) {
      const all = met === this.directives.length;
      this.emit(`Standing orders: ${met}/${this.directives.length} met${all ? ' — rating lifted one tier.' : '.'}`, all ? 'good' : 'dim', 'OPS');
    }
    this.scene.clearWaypoint();
    this.waypoint = null;
    if (this.jobBoard) this.jobBoard.active = null;
    this.ui.refreshJobs();
    setTimeout(() => this.ui.showShiftEnd(this.result(true)), 2400);
  }

  fail() {
    if (this.career) return;
    if (this.mission.status !== 'running') return;
    this.mission.status = 'failed';
    this.mission.rating = '—';
    this.scene.departTug();
    this.audio.alarm();
    this.audio.finish();
    this.emit('Docking window closed. The tug is burning off station.', 'bad', 'DOCK');
    this.ui.toast('TUG DEPARTED · WINDOW LOST', 'bad');
    this.waypoint = null;
    this.scene.clearWaypoint();
    if (this.jobBoard) this.jobBoard.active = null;
    this.ui.refreshJobs();
    setTimeout(() => this.ui.showShiftEnd(this.result(false)), 2600);
  }

  npcSay(id, text, tone = 'dim') {
    const npc = this.npcs.find((n) => n.def.id === id);
    this.emit(text, tone, npc ? npc.name : 'COMMS');
  }

  // Face-to-face crew dialogue. The crew member stops walking, turns to the
  // player and answers from the deck's current state, so a conversation is
  // also a way to find out where the fault is.
  talkTo(id) {
    const n = this.npcs.find((x) => x.def.id === id);
    if (!n) return;
    // One line per second: a double click, or a click during the spoken bark,
    // must not stack a second reply on top of the first.
    if (this.talkCooldown > 0) return;
    this.talkCooldown = 1;
    n.talking = 5;
    n.yaw = Math.atan2(this.player.x - n.x, this.player.z - n.z);
    const line = n.reply();
    this.npcSay(n.def.id, line);
    this.ui.toast(`${n.name} · ${n.def.role.toUpperCase()}`, 'amber');
    let seed = 0;
    for (const ch of n.def.name) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
    this.audio.voice(seed);
  }

  // ---------- loop ----------
  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0);
    this.last = now;
    this.update(dt);
    this.scene.update(dt);
    this.scene.render();
    this.ui.update(dt);
    requestAnimationFrame((t) => this.frame(t));
  }

  update(dt) {
    if (!this.started) return;
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.talkCooldown = Math.max(0, this.talkCooldown - dt);
    if (this.paused) {
      this.pendingClick = null;
      return;
    }
    if (this.ui.modalOpen || this.ui.dayReviewOpen) {
      this.keys.clear();
      this.mouseDown = false;
      return;
    }
    if (this.ui.boardOpen || this.ui.wardrobeOpen) {
      this.keys.clear();
      this.mouseDown = false;
      this.pendingClick = null;
      return;
    }

    // A held left click only resolves once the run chord has had its grace
    // period; RMB cancels it outright.
    if (this.pendingClick && performance.now() >= this.pendingClick.at) {
      const p = this.pendingClick;
      this.pendingClick = null;
      if (!this.dragLook) {
        if (p.crew) {
          if (p.crew.far) this.ui.toast(`${p.crew.npc.name} · TOO FAR — STEP CLOSER`, 'dim');
          else this.talkTo(p.crew.npc.def.id);
        } else if (p.f && p.f.enabled && !(p.f.hold > 0)) {
          this.interact(p.f);
        }
      }
    }

    // Suit failure blacks the deck out for a moment. The shift clock is held
    // during revival, then the twelve-second penalty is already off it.
    if (this.dying > 0) {
      this.dying -= dt;
      this.hurt = Math.max(0.55, this.hurt - dt * 0.2);
      if (this.dying <= 0) this.revive();
      return;
    }

    this.clockMinutes += dt * 0.34;
    this.cinematic = Math.max(0, this.cinematic - dt);
    if (this.career) this.updateCareer(dt);
    this.updateRange(dt);
    this.updateTraining(dt);

    if (!this.career && this.mission.status === 'running') {
      this.mission.timeLeft -= dt;
      if (this.mission.timeLeft <= 0) this.fail();
    }
    this.updateOperations(dt);
    this.updateJobs(dt);
    this.updateMarket(dt);
    this.updateEVA(dt);

    // The lift: fade down, swap the deck at the black, fade back up. The shift
    // clock keeps running through the ride.
    if (this.travel) {
      this.travel.t += dt;
      if (this.travel.t >= 0.45 && !this.travel.swapped) {
        this.travel.swapped = true;
        this.enterArea(this.travel.to, this.travel.spawn);
      }
      if (this.travel.t >= 0.95) {
        this.travel = null;
        this.ui.fade(false);
        this.confirmArrival();
      }
      return;
    }

    if (this.transitOpen) {
      this.keys.clear();
      this.mouseDown = false;
      this.player.update(dt, { x: 0, z: 0, sprint: false, jump: false });
      this.focus = null;
      this.scene.setFocus(null);
      return;
    }

    if (this.player.inVehicle) {
      const v = this.vehicle();
      const drive = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
      const steer = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
      v.update(dt, { throttle: drive, steer, brake: this.keys.has(' ') });
      this.updateRace(dt);
      this.look.yaw = v.heading + this.look.offset;
      this.look.offset *= Math.pow(0.4, dt);
      // Keep the driver in the seat, scaled to the machine, so the chase
      // camera follows a crewed vehicle instead of an empty chassis.
      const seatY = 0.4 + ((v.spec?.scale || 1) - 1);
      if (!this.player.seat || this.player.seat.kind !== 'vehicle') {
        this.player.seat = { x: v.x, z: v.z, y: seatY, yaw: v.heading, drop: 0.4, kind: 'vehicle' };
        this.player.postureDrop = 0.4;
      } else {
        this.player.seat.x = v.x;
        this.player.seat.z = v.z;
        this.player.seat.y = seatY;
        this.player.seat.yaw = v.heading;
      }
      this.player.x = v.x;
      this.player.z = v.z;
      this.player.update(dt, { x: 0, z: 0, sprint: false, jump: false });
    } else {
      // Standing up is the first thing a seated player means when they press a
      // direction, so the chair never becomes a trap.
      if (this.player.seat && ((this.mouseDown && this.dragLook)
        || ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].some((k) => this.keys.has(k)))) {
        this.standUp();
      }
      // Mouse turns the view; W/S walk the facing. A/D either strafes or
      // turns the body, depending on the control scheme chosen in settings.
      // Holding both mouse buttons runs forward, so one hand aims and moves:
      // a keyboard direction still wins when it is given, and S pulls out of it.
      const mouseRun = this.mouseDown && this.dragLook;
      const keyMove = (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0);
      const move = keyMove !== 0 ? keyMove : (mouseRun ? 1 : 0);
      const side = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
      const turnMode = this.settings.mode === 'turn';
      if (turnMode) this.look.yaw -= side * 2.0 * dt;
      const strafe = turnMode ? 0 : side;
      // Left-drag look is an orbit around the body. Walking or taking the
      // right button eases the view back behind the facing.
      const orbiting = this.lmbLook && !this.dragLook;
      if (!orbiting && (move !== 0 || side !== 0 || this.dragLook)) {
        this.look.orbit *= Math.pow(0.0015, dt);
        if (Math.abs(this.look.orbit) < 0.001) this.look.orbit = 0;
      }
      const fx = Math.sin(this.look.yaw);
      const fz = Math.cos(this.look.yaw);
      this.player.update(dt, {
        x: fx * move - fz * strafe,
        z: fz * move + fx * strafe,
        forward: move,
        strafe,
        sprint: (this.keys.has('shift') || mouseRun) && this.area !== 'exterior',
        jump: this.keys.has(' '),
        climb: move,
        ascend: this.area === 'exterior' && this.keys.has(' '),
        descend: this.area === 'exterior' && this.keys.has('shift'),
      });
      const moved = Math.hypot(this.player.x - this.lastPos.x, this.player.z - this.lastPos.z);
      this.walked += moved;
      this.lastPos.x = this.player.x;
      this.lastPos.z = this.player.z;
    }

    this.updateDoors(dt);
    this.focus = this.focusFor();
    this.updateHold(dt);
    this.focus = this.focusFor();
    this.scene.setFocus(this.focus);
    this.updateVitals(dt);
    if (!this.career) {
      this.updateDirectives();
      this.advanceChapter();
    }

    // Feed the held interaction into the rig, so the wheel, mast or pump visibly
    // responds while the panel is being worked.
    const working = this.focus;
    this.scene.setTaskProgress(
      working && working.id ? working.id : null,
      working && working.hold > 0 && this.actionHeld() ? Math.min(1, this.holdT / working.hold) : 0,
    );

    if (this.incidentTimer > 0) {
      this.incidentTimer -= dt;
      if (this.incidentTimer <= 0) this.startIncident();
    }
    if (this.incidentSeen && this.scene.incident && !this.scene.incident.active) {
      this.incidentSeen = false;
      this.suitSay('Pressure isolated. Hazard clear.');
      this.npcSay('ito', 'Main reads flat on my board now. Good thing you were not under it.');
    }

    this.updateWaypoint(dt);

    for (const n of this.npcs) {
      n.updateNeeds(dt);
      n.update(dt);
    }
  }

  // ---------- input ----------
  requestLock() {
    if (document.pointerLockElement === this.canvas) return;
    if (this.ui.modalOpen || this.ui.dayReviewOpen || this.ui.boardOpen || this.ui.wardrobeOpen || this.paused) return;
    try {
      const req = this.canvas.requestPointerLock?.();
      if (req && req.catch) req.catch(() => {});
    } catch {
      // some frames refuse pointer lock; RMB drag look still works there
    }
  }

  // Clicking a crew member is a conversation, not a use. With the pointer
  // captured the ray comes from the crosshair; otherwise from the cursor.
  crewAtPointer(e) {
    const here = (this.npcs || []).filter((n) => (n.def.area || 'promenade') === this.area);
    if (!here.length) return null;
    const canvas = this.canvas;
    const locked = document.pointerLockElement === canvas;
    const rect = canvas.getBoundingClientRect();
    const x = locked ? 0 : ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = locked ? 0 : -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const id = this.scene.pickCrew(x, y, here);
    if (!id) return null;
    const npc = here.find((n) => n.def.id === id);
    if (!npc) return null;
    return { npc, far: Math.hypot(npc.x - this.player.x, npc.z - this.player.z) > 9.5 };
  }

  bindInput() {
    const canvas = this.canvas;

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.started || this.paused) return;
      this.player.zoom(e.deltaY * 0.0022);
    }, { passive: false });

    canvas.addEventListener('click', () => {
      // The click that ends a look drag must not also capture the pointer.
      if (this.suppressClick) {
        this.suppressClick = false;
        return;
      }
      if (!this.started || this.paused || this.ui.modalOpen || this.ui.dayReviewOpen || this.ui.boardOpen || this.ui.wardrobeOpen) return;
      this.requestLock();
    });

    canvas.addEventListener('mousedown', (e) => {
      if (!this.started || this.paused || this.ui.modalOpen || this.ui.dayReviewOpen || this.ui.boardOpen || this.ui.wardrobeOpen) return;
      if (e.button === 0) {
        this.mouseDown = true;
        this.lmbOrigin = { x: e.clientX, y: e.clientY };
        this.lmbLook = false;
        this.suppressClick = false;
        if (this.range.active) {
          this.fireRange();
          return;
        }
        // LMB+RMB is the mouse-run chord. A real chord lands within a few
        // milliseconds, but LMB often arrives first, so hold the click for a
        // beat and let an arriving RMB cancel it instead of reaching for the
        // panel or the crew member under the crosshair.
        if (this.dragLook) {
          this.pendingClick = null;
          return;
        }
        // A crew member under the click answers before any panel does.
        const crew = this.crewAtPointer(e);
        const f = this.focus;
        this.pendingClick = { crew, f, at: performance.now() + 150 };
      } else if (e.button === 2) {
        this.dragLook = true;
        this.pendingClick = null;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) {
        this.mouseDown = false;
        if (this.lmbLook) this.suppressClick = true;
        this.lmbLook = false;
        this.lmbOrigin = null;
      }
      if (e.button === 2) this.dragLook = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    document.addEventListener('mousemove', (e) => {
      // A button released outside the window never sends its mouseup here. Any
      // later move with no buttons down is proof the run should have stopped.
      if (e.buttons === 0 && (this.mouseDown || this.dragLook || this.lmbLook)) {
        this.mouseDown = false;
        this.dragLook = false;
        this.lmbLook = false;
        this.lmbOrigin = null;
      }
      if (!this.started || this.paused || this.ui.modalOpen || this.ui.dayReviewOpen || this.ui.boardOpen || this.ui.wardrobeOpen) return;
      const locked = document.pointerLockElement === canvas;
      // A left press that moves is a look drag, not a click. The 5 px threshold
      // keeps a hand tremor from cancelling a use.
      if (!locked && !this.lmbLook && this.mouseDown && this.lmbOrigin) {
        const moved = Math.hypot(e.clientX - this.lmbOrigin.x, e.clientY - this.lmbOrigin.y);
        if (moved > 5) {
          this.lmbLook = true;
          this.pendingClick = null;
        }
      }
      // Captured pointer: free look. Otherwise drag with either button.
      if (!locked && !this.dragLook && !this.lmbLook) return;
      const s = 0.0016 * this.settings.sens;
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      if (this.player.inVehicle) {
        this.look.offset = clamp(this.look.offset - dx * s, -1.6, 1.6);
      } else if (this.dragLook) {
        // RMB turns the body; the camera follows it.
        this.look.yaw -= dx * s;
      } else {
        // LMB alone orbits the view around the body without turning it.
        this.look.orbit = clamp(this.look.orbit - dx * s, -2.7, 2.7);
      }
      const pitchDir = this.settings.invertY ? 1 : -1;
      this.look.pitch = clamp(this.look.pitch + pitchDir * dy * s, -0.6, 0.4);
    });

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      // Before a shift these keys belong to the briefing, which scrolls; holding
      // them back would leave a short window's content unreachable.
      if (this.started && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) e.preventDefault();
      if (!this.started) return;

      if (this.ui.dayReviewOpen) return;

      if (this.ui.modalOpen) {
        if (k === 'escape' || k === 'enter') this.ui.closeModal();
        return;
      }

      if (this.ui.wardrobeOpen) {
        if (k === 'escape' || k === 'c') this.closeWardrobe();
        return;
      }

      if (this.ui.boardOpen) {
        if (k === 'escape' || k === 'tab') this.closeJobBoard();
        else if (k === 'j') {
          if (this.ui.jobTab !== 'jobs') this.ui.setOpsTab('jobs');
          else this.closeJobBoard();
        } else if (k === 'r') {
          this.ui.setOpsTab('life');
        } else if (k === 't') {
          this.ui.setOpsTab('status');
        } else if (k === 'l') {
          this.ui.setOpsTab('directory');
        } else if (k === 's') {
          this.ui.setOpsTab('supplies');
        }
        return;
      }

      if (this.transitOpen) {
        if (k === 'escape' || k === 'shift') this.closeTransit();
        const deckKey = TRANSIT_KEYS[k];
        if (deckKey) this.travelTo(deckKey);
        return;
      }

      // The field slate is the mouse/keyboard front door to every ops screen.
      // Tab opens it where it was left; Esc and P stay the pause keys.
      if (k === 'tab') {
        this.openJobBoard(this.ui.jobTab || (this.career ? 'duties' : 'jobs'));
        return;
      }
      if (k === 'escape' || k === 'p') {
        // The Esc that releases the pointer must not also un-pause the shift.
        if (k === 'escape' && performance.now() < this.escapeGuard) return;
        this.togglePause();
        return;
      }
      if (this.paused) return;
      if (k === 'j') {
        this.openJobBoard(this.career ? 'duties' : 'jobs');
        return;
      }
      if (k === 'r') {
        this.openJobBoard('life');
        return;
      }
      if (k === 't') {
        this.openJobBoard('status');
        return;
      }
      if (k === 'l') {
        this.openJobBoard('directory');
        return;
      }
      if (k === 'm') {
        this.audio.setMuted(!this.audio.muted);
        this.ui.syncSettings();
        this.ui.toast(this.audio.muted ? 'AUDIO MUTED' : 'AUDIO ON');
        return;
      }

      if (this.range.active) {
        const slot = /^[1-4]$/.test(k) ? Number(k) - 1 : -1;
        if (slot >= 0) {
          this.selectRangeWeapon(RANGE_WEAPONS[slot].id);
          return;
        }
        if (k === 'q') {
          this.cycleRangeWeapon(1);
          return;
        }
      }

      // Deck 11 circuits are one bracket press apart, so switching tracks does
      // not mean leaving the cockpit for the life panel mid-session.
      if ((k === '[' || k === ']') && this.area === 'circuit' && this.player.inVehicle && !this.race.active) {
        this.cycleTrack(k === ']' ? 1 : -1);
        return;
      }

      this.keys.add(k);
      if (e.repeat) return;
      if (k === 'e') {
        const f = this.focus;
        if (f && f.enabled && !(f.hold > 0)) this.interact(f);
      }
    });

    // Capture phase, so a UI handler that stops propagation cannot swallow the
    // release and leave a movement key held down forever.
    const releaseKey = (e) => this.keys.delete(e.key.toLowerCase());
    window.addEventListener('keyup', releaseKey, true);
    document.addEventListener('keyup', releaseKey, true);
    const dropHeldInput = () => {
      this.keys.clear();
      this.mouseDown = false;
      this.dragLook = false;
      this.lmbLook = false;
      this.lmbOrigin = null;
    };
    // A window switch also abandons a click that has not resolved yet; a
    // pointer-lock change must not, because the click that locks the pointer
    // is usually also the click that reaches for the panel.
    const dropAllInput = () => {
      dropHeldInput();
      this.pendingClick = null;
    };
    window.addEventListener('blur', dropAllInput);
    // Coming back from another window or from the browser chrome: never resume
    // with keys or buttons the page never saw released.
    window.addEventListener('focus', dropAllInput);
    document.addEventListener('mouseleave', dropAllInput);
    document.addEventListener('pointercancel', dropAllInput);
    document.addEventListener('visibilitychange', () => {
      // A held run must not survive a tab switch, or the crew member comes
      // back to the deck already jogging at a bulkhead.
      if (document.hidden) dropAllInput();
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      const wasLocked = this.ui.locked;
      // Acquiring or losing the pointer changes who receives releases. Drop any
      // held input rather than trusting a keyup/mouseup that may never arrive.
      dropHeldInput();
      this.ui.setLocked(locked);
      // Opening the lift panel deliberately drops the pointer lock; that is
      // not an escape, so don't throw the pause overlay up behind it.
      if (!locked && wasLocked && this.started && !this.paused && !this.ui.modalOpen && !this.ui.dayReviewOpen && !this.ui.boardOpen && !this.ui.wardrobeOpen && !this.transitOpen) {
        this.escapeGuard = performance.now() + 350;
        this.togglePause();
      }
    });
  }

  loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('helix.settings') || '{}');
      return {
        sens: clamp(Number(saved.sens) || DEFAULT_SETTINGS.sens, 0.35, 2.5),
        // A/D strafe by default. Only keep a saved turn mode when the player
        // actually picked a mode; older saves do not carry that flag.
        mode: saved.modeChosen === true && saved.mode === 'turn' ? 'turn' : 'strafe',
        invertY: !!saved.invertY,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  setSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    this.settings.sens = clamp(Number(this.settings.sens) || 1, 0.35, 2.5);
    if (Object.prototype.hasOwnProperty.call(patch, 'mode')) this.settings.modeChosen = true;
    this.settings.mode = this.settings.mode === 'turn' ? 'turn' : 'strafe';
    try {
      localStorage.setItem('helix.settings', JSON.stringify(this.settings));
    } catch {
      // private mode: settings still apply for this session
    }
    this.ui.syncSettings();
  }

  togglePause() {
    if (!this.started || this.ui.modalOpen || this.ui.boardOpen || this.ui.wardrobeOpen || this.ui.dayReviewOpen) return;
    this.paused = !this.paused;
    this.keys.clear();
    this.mouseDown = false;
    this.dragLook = false;
    this.pendingClick = null;
    this.audio.setPaused(this.paused);
    this.ui.showPause(this.paused);
    if (this.paused) document.exitPointerLock?.();
    else this.requestLock();
  }

  addShake(v) {
    this.shake = Math.min(1, this.shake + v);
  }

  onFootstep(run) {
    this.audio.step(run);
  }

  onJump() {
    this.audio.jump();
  }

  onLand(impact) {
    this.audio.land(impact > 6);
    this.addShake(Math.min(0.4, impact * 0.03));
  }

  onBump(impact) {
    this.audio.bump(impact);
    this.addShake(Math.min(0.6, impact * 0.05));
  }

  emit(text, tone = 'dim', who = 'LOG') {
    this.feed.unshift({ text, tone, who });
    if (this.feed.length > 5) this.feed.pop();
    this.feedVersion++;
  }

  start(resume = false) {
    if (this.started) return;
    const resumed = resume && this.resumeCareer();
    if (!resumed) this.beginCareer();
    this.started = true;
    this.mission.status = 'running';
    this.cinematic = resumed ? 1.2 : 3.0;
    this.chapter = 3;
    this.audio.start();
    const role = this.careerRole();
    const c = this.career;
    this.ui.showCareer(true);
    this.ui.setTheme(this.plan.theme);
    this.ui.refreshDuties();
    this.ui.refreshLife();
    this.lastPos = { x: this.player.x, z: this.player.z };
    this.ui.setPhase('ON SHIFT');

    if (resumed) {
      const open = c.duties.filter((d) => !d.done).length;
      this.ui.chapter(`DAY ${String(c.day).padStart(2, '0')}`, role.title.toUpperCase(), `${role.dept.toUpperCase()} · RESUMED`);
      this.ui.toast(`DAY ${c.day} RESUMED · ${role.title.toUpperCase()}`, 'amber');
      this.emit(`Day ${c.day} resumed: ${open} of ${c.duties.length} duties still open.`, 'dim', 'CAREER');
      if (c.ending && c.lastReview) {
        // The shift ended between sessions; reopen the review instead of
        // silently starting the next day without its pay or its consequence.
        this.ui.showDayReview(c.lastReview);
        document.exitPointerLock?.();
      } else {
        this.npcSay('voss', `Back on the board, ${role.title.toLowerCase()}. ${open} left on the list.`, 'dim');
        this.saveCareer();
      }
      return;
    }

    this.ui.chapter('DAY 01', role.title.toUpperCase(), `${role.dept.toUpperCase()} · PAY ${role.pay} CR ON A FULL DAY`);
    this.emit(`Career logged: ${role.title}, ${role.dept} department. Day 1, 06:00.`, 'dim', 'CAREER');
    this.emit(`Daily duties: ${c.duties.map((d) => d.title).join(' · ')}.`, 'dim', 'CAREER');
    this.emit('The day clock is not a countdown. Only emergency calls carry a response timer.', 'dim', 'CAREER');
    this.npcSay('voss', `Good to have you on the roster, ${role.title.toLowerCase()}. The board is yours.`, 'dim');
    this.ui.toast(`DAY 01 · ${role.title.toUpperCase()}`, 'amber');
    this.ui.announce(`Day 1 on shift. ${role.title}. Three duties posted.`, '');
    this.saveCareer();
  }
}
