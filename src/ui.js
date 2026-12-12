// HUD: compass, shift timer, objectives, prompt with hold bar, comms log.

import { AREAS, AREA_ORDER, ROOM_ANCHORS, TRANSIT_KEYS } from './world.js';
import { jobClock, jobTier, PARTS, SUPPLY_ORDER } from './jobs.js';
import { WARDROBE_SLOTS, WARDROBE_ITEMS } from './wardrobe.js';
import { LIFE_ACTIVITIES } from './life.js';
import { DUTY_REWARD, PROMOTION_SCORE, ROLE_BY_ID } from './career.js';
import { fieldNames } from './rivals.js';
import {
  RACE_MODES, REC_RANGE, TRACK_BY_ID, TRACK_LIST, TRAINING,
  TRAINING_GATES, VEHICLE_BY_ID, VEHICLE_LIST,
} from './racing.js';
import {
  SYSTEM_DEFS, SYSTEM_BY_ID, ROOM_DEFS, ROOM_BY_ID, STATION_ROOMS, STATION_DECK_ORDER,
  stationRoomCondition, stationRoomFault, systemTone,
} from './operations.js';

const RANGE = 80; // degrees of compass visible either side of centre

// Deck plans are schematic, not survey-accurate: rooms are split around a
// central corridor so the map reads as a place rather than a card list.
function mapPlanBoxes(count) {
  if (count <= 1) return [{ x: 0, y: 0, w: 100, h: 100 }];
  if (count === 2) return [{ x: 0, y: 0, w: 45, h: 100 }, { x: 55, y: 0, w: 45, h: 100 }];
  if (count === 3) return [
    { x: 0, y: 0, w: 45, h: 100 },
    { x: 55, y: 0, w: 45, h: 46 },
    { x: 55, y: 54, w: 45, h: 46 },
  ];
  return [
    { x: 0, y: 0, w: 45, h: 46 },
    { x: 55, y: 0, w: 45, h: 46 },
    { x: 0, y: 54, w: 45, h: 46 },
    { x: 55, y: 54, w: 45, h: 46 },
  ];
}

const clampPct = (value) => Math.max(0, Math.min(100, Math.round(value)));

// Deck 9's two halls share the number 9, so rank on the number and then read
// 9A before 9B instead of relying on a numeric cast that would produce NaN.
const deckRank = (id) => parseInt(AREAS[id].code, 10) || 0;
const MAP_DECK_ORDER = [...AREA_ORDER].sort((a, b) => deckRank(b) - deckRank(a)
  || String(AREAS[a].code).localeCompare(String(AREAS[b].code)));

export class UI {
  constructor(game) {
    this.game = game;
    this.modalOpen = false;
    this.boardOpen = false;
    this.wardrobeOpen = false;
    this.wardrobeSel = null;
    this.dayReviewOpen = false;
    this.careerOpen = false;
    this.jobTab = 'jobs';
    this.mapDeck = null;
    this.mapRoom = null;
    this.locked = false;
    this.lastGoal = '';
    this.lastDirs = null;
    this.lastPrompt = '';
    this.lastFeed = -1;
    this.routeSuit = false;
    this.routeHealth = false;

    const $ = (id) => document.getElementById(id);
    this.el = {
      clock: $('hud-clock'),
      phase: $('hud-phase'),
      deck: $('hud-deck'),
      orbit: $('hud-orbit'),
      route: $('route'),
      routeVia: $('route-via'),
      pips: $('powerpips'),
      timer: $('timer'),
      timerbar: $('timerbar'),
      goals: $('goals'),
      directives: $('directives'),
      dirCount: $('dir-count'),
      ticks: $('compass-ticks'),
      markers: $('compass-markers'),
      wpName: $('wp-name'),
      wpDist: $('wp-dist'),
      prompt: $('prompt'),
      promptText: $('prompt-text'),
      promptBar: $('prompt-bar'),
      promptBand: $('prompt-band'),
      shiftOrder: $('shift-order'),
      hudOrderTitle: $('hud-order-title'),
      hudOrderGoal: $('hud-order-goal'),
      dutyStation: $('duty-station'),
      dutyStationUp: $('duty-station-up'),
      dutyStationBar: $('duty-station-bar'),
      lifeBonus: $('life-bonus'),
      feed: $('feed'),
      vitals: $('vitals'),
      vitalHealth: $('vital-health'),
      vitalSuit: $('vital-suit'),
      vitalState: $('vital-state'),
      routeSuit: $('vital-route-suit'),
      routeHealth: $('vital-route-health'),
      carry: $('vital-carry'),
      healthVal: $('health-val'),
      suitVal: $('suit-val'),
      healthBar: $('health-bar'),
      suitBar: $('suit-bar'),
      hurt: $('hurt'),
      chapter: $('chapter'),
      chapterKicker: $('chapter-kicker'),
      chapterTitle: $('chapter-title'),
      chapterSub: $('chapter-sub'),
      suitline: $('suitline'),
      failure: $('failure'),
      speed: $('speed'),
      toast: $('toast'),
      lockhint: $('lockhint'),
      pause: $('pause'),
      pauseNext: $('pause-next'),
      pauseTime: $('pause-time'),
      pauseTimeLabel: $('pause-time-label'),
      pauseResume: $('pause-resume'),
      pauseRestart: $('pause-restart'),
      sens: $('set-sens'),
      sensVal: $('set-sens-value'),
      modeStrafe: $('set-mode-strafe'),
      modeTurn: $('set-mode-turn'),
      invert: $('set-invert'),
      mute: $('set-mute'),
      pauseAd: $('pause-ad'),
      modal: $('modal'),
      modalKicker: $('modal-kicker'),
      modalTitle: $('modal-title'),
      modalText: $('modal-text'),
      modalStats: $('modal-stats'),
      modalOk: $('modal-ok'),
      modalRetry: $('modal-retry'),
      transit: $('transit'),
      transitKicker: $('transit-kicker'),
      transitDecks: $('transit-decks'),
      fade: $('fade'),
      race: $('race'),
      raceKicker: $('race-kicker'),
      raceTime: $('race-time'),
      raceGate: $('race-gate'),
      range: $('range'),
      eva: $('eva'),
      evaKicker: $('eva-kicker'),
      evaO2: $('eva-o2'),
      evaO2Bar: $('eva-o2bar'),
      evaControls: $('eva-controls'),
      rangeKicker: $('range-kicker'),
      rangeTime: $('range-time'),
      rangeScore: $('range-score'),
      rangeAcc: $('range-acc'),
      rangeHint: $('range-hint'),
      crosshair: $('crosshair'),
      credits: $('hud-credits'),
      careerMeta: $('career-meta'),
      careerRole: $('career-role'),
      careerDay: $('career-day'),
      careerPerf: $('career-perf'),
      emergency: $('emergency'),
      emergencyTitle: $('emergency-title'),
      emergencyTime: $('emergency-time'),
      duties: $('ops-duties'),
      lifeMeta: $('life-meta'),
      lifeHudFit: $('life-hud-fit'),
      lifeHudWell: $('life-hud-well'),
      lifeHudEnergy: $('life-hud-energy'),
      opsLife: $('ops-life'),
      lifeFitness: $('life-fitness'),
      lifeWellbeing: $('life-wellbeing'),
      lifeEnergy: $('life-energy'),
      lifeFitnessBar: $('life-fitness-bar'),
      lifeWellbeingBar: $('life-wellbeing-bar'),
      lifeEnergyBar: $('life-energy-bar'),
      lifeList: $('life-list'),
      lifeGarage: $('life-garage'),
      lifeGarageLabel: $('life-garage-label'),
      lifeTracks: $('life-tracks'),
      lifeRaceMode: $('life-race-mode'),
      lifeRivals: $('life-rivals'),
      lifeArena: $('life-arena'),
      dutyRole: $('duty-role'),
      dutyDay: $('duty-day'),
      dutyPay: $('duty-pay'),
      dutyPerf: $('duty-perf'),
      dutyPerfBar: $('duty-perf-bar'),
      dutyList: $('duty-list'),
      dutiesFoot: $('duties-foot'),
      endDay: $('end-day'),
      dayReview: $('dayreview'),
      dayReviewKicker: $('dayreview-kicker'),
      dayReviewTitle: $('dayreview-title'),
      dayReviewText: $('dayreview-text'),
      dayReviewStats: $('dayreview-stats'),
      dayReviewPay: $('dayreview-pay'),
      dayReviewCareer: $('dayreview-career'),
      dayReviewNext: $('dayreview-next'),
      dayReviewQuit: $('dayreview-quit'),
      hudJob: $('hud-job'),
      hudJobName: $('hud-job-name'),
      hudJobPart: $('hud-job-part'),
      hudJobTime: $('hud-job-time'),
      jobs: $('jobs'),
      jobCredits: $('job-credits'),
      jobNext: $('job-next'),
      jobOpen: $('job-open'),
      jobShift: $('job-shift'),
      jobActive: $('job-active'),
      jobList: $('job-list'),
      jobClose: $('job-close'),
      opsTitle: $('ops-title'),
      opsJobs: $('ops-jobs'),
      opsDuties: $('ops-duties'),
      opsStatus: $('ops-status'),
      opsDirectory: $('ops-directory'),
      opsSupplies: $('ops-supplies'),
      dirMap: $('dir-map'),
      dirGroups: $('dir-groups'),
      supplyCash: $('supply-cash'),
      supplyGear: $('supply-gear'),
      supplyParts: $('supply-parts'),
      supplyRemote: $('supply-remote'),
      supplyLog: $('supply-log'),
      supplyTrust: $('supply-trust'),
      statusVerdict: $('status-verdict'),
      statusSummary: $('status-summary'),
      statusDecks: $('status-decks'),
      statusCrew: $('status-crew'),
      statusSystems: $('status-systems'),
      statusRooms: $('status-rooms'),
      statusFaults: $('status-faults'),
      stationAlert: $('station-alert'),
      stationAlertText: $('station-alert-text'),
      intercom: $('intercom'),
      intercomText: $('intercom-text'),
      directivesBlock: document.querySelector('.directives'),
      wardrobe: $('wardrobe'),
      wardrobeCredits: $('wardrobe-credits'),
      wardrobeOutfit: $('wardrobe-outfit'),
      wardrobeMannequin: $('wardrobe-mannequin'),
      wardrobeList: $('wardrobe-list'),
      wardrobeClose: $('wardrobe-close'),
      wardrobeSelSlot: $('wardrobe-sel-slot'),
      wardrobeSelName: $('wardrobe-sel-name'),
      wardrobeSelState: $('wardrobe-sel-state'),
      wardrobeAction: $('wardrobe-action'),
      slate: $('slate'),
      slateDeck: $('slate-deck'),
      slateObjective: $('slate-objective'),
      slateClock: $('slate-clock'),
      slateCredits: $('slate-credits'),
      slateEnergy: $('slate-energy'),
      slateHere: $('slate-here'),
      opsControls: $('ops-controls'),
      ctlPause: $('ctl-pause'),
    };

    this.buildTransit();

    this.pips = [...this.el.pips.children];
    this.buildCompass();

    this.el.modalOk.addEventListener('click', () => this.closeModal());
    this.el.modalRetry.addEventListener('click', () => window.location.reload());
    if (this.el.jobs) {
      this.el.jobs.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-ops-tab]');
        if (tab) {
          this.setOpsTab(tab.dataset.opsTab);
          return;
        }
        const mapDeck = e.target.closest('[data-map-deck]');
        if (mapDeck) {
          this.mapDeck = mapDeck.dataset.mapDeck;
          this.mapRoom = null;
          this.renderDirectory();
          return;
        }
        const mapHere = e.target.closest('[data-map-here]');
        if (mapHere) {
          this.mapDeck = this.game.area;
          this.mapRoom = null;
          this.renderDirectory();
          return;
        }
        const mapLift = e.target.closest('[data-map-lift]');
        if (mapLift) {
          this.game.routeToLift();
          this.game.closeJobBoard();
          return;
        }
        const clearRoute = e.target.closest('[data-map-route-clear]');
        if (clearRoute) {
          this.game.clearRoute();
          this.renderDirectory();
          return;
        }
        const mapRoom = e.target.closest('[data-map-room]');
        if (mapRoom) {
          this.mapRoom = mapRoom.dataset.mapRoom;
          this.game.routeToRoom(mapRoom.dataset.mapRoom);
          this.renderDirectory();
          return;
        }
        const fix = e.target.closest('[data-fix-fault]');
        if (fix) {
          this.game.fixFault(fix.dataset.fixFault);
          return;
        }
        const accept = e.target.closest('[data-job-accept]');
        if (accept) {
          this.game.acceptJob(accept.dataset.jobAccept);
          return;
        }
        const abandon = e.target.closest('[data-job-abandon]');
        if (abandon) this.game.abandonJob();
        const visit = e.target.closest('[data-supply-visit]');
        if (visit) {
          this.game.routeToSupplies();
          return;
        }
        const buy = e.target.closest('[data-buy-part]');
        if (buy) this.game.buyPart(buy.dataset.buyPart);
        const lifeGuide = e.target.closest('[data-life-guide]');
        if (lifeGuide) {
          this.game.guideLifeActivity(lifeGuide.dataset.lifeGuide);
          return;
        }
        const vehicle = e.target.closest('[data-vehicle]');
        if (vehicle) {
          this.game.selectRaceVehicle(vehicle.dataset.vehicle);
          return;
        }
        const raceMode = e.target.closest('[data-race-mode]');
        if (raceMode) {
          this.game.setRaceMode(raceMode.dataset.raceMode);
          return;
        }
        const track = e.target.closest('[data-track]');
        if (track) {
          this.game.enterTrack(track.dataset.track);
          return;
        }
        const rivals = e.target.closest('[data-rivals]');
        if (rivals) {
          this.game.setRivalCount(Number(rivals.dataset.rivals));
          return;
        }
        const arena = e.target.closest('[data-arena]');
        if (arena) {
          this.game.enterArena(arena.dataset.arena);
          return;
        }
      });
    }
    if (this.el.jobClose) this.el.jobClose.addEventListener('click', () => this.game.closeJobBoard());
    if (this.el.slate) {
      this.el.slate.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-slate-tab]');
        if (btn) this.game.openJobBoard(btn.dataset.slateTab);
      });
    }
    if (this.el.ctlPause) {
      this.el.ctlPause.addEventListener('click', () => {
        this.game.closeJobBoard();
        this.game.togglePause();
      });
    }
    if (this.el.endDay) this.el.endDay.addEventListener('click', () => this.game.endDay());
    if (this.el.dayReviewNext) this.el.dayReviewNext.addEventListener('click', () => this.game.nextDay());
    if (this.el.dayReviewQuit) this.el.dayReviewQuit.addEventListener('click', () => this.game.quitCareer());
    if (this.el.wardrobeClose) this.el.wardrobeClose.addEventListener('click', () => this.game.closeWardrobe());
    if (this.el.wardrobeList) {
      this.el.wardrobeList.addEventListener('click', (e) => {
        const card = e.target.closest('[data-witem]');
        if (card) this.game.selectWardrobeItem(card.dataset.wslot, card.dataset.witem);
      });
    }
    if (this.el.wardrobeAction) this.el.wardrobeAction.addEventListener('click', () => this.game.commitWardrobe());
    this.el.pauseResume.addEventListener('click', () => this.game.togglePause());
    this.el.pauseRestart.addEventListener('click', () => window.location.reload());
    this.bindSettings();
    this.syncSettings();
  }

  buildTransit() {
    if (!this.el.transitDecks) return;
    this.el.transitDecks.innerHTML = AREA_ORDER.map((id) => {
      const a = AREAS[id];
      const name = a.name.split('· ')[1] || a.name;
      const bank = a.lift?.bank || 'A';
      const hotkey = Object.entries(TRANSIT_KEYS).find(([, area]) => area === id)?.[0] || '';
      const key = hotkey ? `KEY ${hotkey.toUpperCase()} · ` : '';
      return `<button class="deck-btn" type="button" data-deck="${id}"><em class="deck-tag">TASK</em><b>${a.short}</b><span>${name}</span><i>${key}LIFT ${bank} · ${a.zone || 'STATION'}</i></button>`;
    }).join('');
    this.el.transitDecks.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-deck]');
      if (btn) this.game.travelTo(btn.dataset.deck);
    });
  }

  updateRace(r) {
    if (!this.el.race) return;
    this.el.race.classList.toggle('on', !!(r && r.active));
    if (!r || !r.active) return;
    const track = TRACK_BY_ID[r.trackId] || TRACK_LIST[0];
    const best = this.game.raceBest(track);
    const laps = r.laps || this.game.raceLaps(track);
    this.el.raceTime.textContent = this.game.formatRace(r.time);
    this.el.raceGate.textContent = `LAP ${r.lap || 1}/${laps} · CP ${Math.max(0, r.next - 1)}/${track.gates.length - 1}`;
    // Keep the lap HUD inside the centre gap between the deck cards. Best
    // times remain on the Life cards and the finish toast.
    const field = r.field > 1 ? ` · P${r.place}/${r.field}` : '';
    this.el.raceKicker.textContent = `${track.short} · ${this.game.raceMode.toUpperCase()} · ${laps} LAPS${field}`;
  }

  updateRange(r) {
    if (!this.el.range) return;
    const active = !!(r && r.active);
    this.el.range.classList.toggle('hidden', !active);
    if (this.el.crosshair) this.el.crosshair.classList.toggle('hidden', !active);
    if (!active) return;
    const spec = this.game.rangeWeapon?.();
    const acc = r.shots ? Math.round((r.hits / r.shots) * 100) : 100;
    this.el.rangeTime.textContent = this.game.formatRace(r.time);
    this.el.rangeScore.textContent = `${r.hits}/${r.total}`;
    this.el.rangeAcc.textContent = `ACC ${acc}%`;
    const best = r.best ? ` · BEST ${this.game.formatRace(r.best)}` : '';
    this.el.rangeKicker.textContent = spec
      ? `${spec.short}${best}`
      : `LONG RANGE${best}`;
    if (this.el.rangeHint) this.el.rangeHint.textContent ='AIM ASSIST · 1-4 GUNS · Q SWAP';
  }

  rangeHit(hit) {
    const c = this.el.crosshair;
    if (!c) return;
    c.classList.remove('hit', 'miss');
    // Force the short marker animation to restart on rapid SMG hits.
    void c.offsetWidth;
    c.classList.add(hit ? 'hit' : 'miss');
    clearTimeout(this.rangeHitTimer);
    this.rangeHitTimer = setTimeout(() => c.classList.remove('hit', 'miss'), 260);
  }

  updateTraining(t) {
    if (!this.el.race) return;
    if (!t || !t.active) {
      if (!this.game.range.active) this.updateRace(this.game.race);
      return;
    }
    this.el.race.classList.add('on');
    this.el.raceTime.textContent = this.game.formatRace(t.time);
    this.el.raceGate.textContent = `CP ${t.next}/${TRAINING_GATES.length}`;
    this.el.raceKicker.textContent = t.best
      ? `TRAINING COURSE · BEST ${this.game.formatRace(t.best)}`
      : 'TRAINING COURSE · JUMP PADS';
  }

  setArea(def) {
    if (!def) return;
    this.area = def;
    if (this.el.deck) this.el.deck.textContent = def.name;
    if (this.el.chapterSub) this.el.chapterSub.textContent = def.name;
    document.body.dataset.deck = def.id;
    if (this.el.transitKicker) this.el.transitKicker.textContent = def.id === 'exterior'
      ? 'EVA · PORT AIRLOCK'
      : `TRANSIT LIFT · ${def.short}`;
  }

  setEVA(on) {
    if (!this.el.eva) return;
    this.el.eva.classList.toggle('hidden', !on);
    if (on) this.el.eva.classList.add('on');
    else this.el.eva.classList.remove('on');
    if (on) this.updateEVA(this.game.eva);
  }

  updateEVA(eva) {
    if (!this.el.eva) return;
    const o2 = Math.max(0, Math.round(eva?.oxygen ?? 100));
    if (this.el.evaKicker) this.el.evaKicker.textContent = eva?.done?.size
      ? `EVA · OUTSIDE HULL · ${eva.done.size}/4 SITES`
      : 'EVA · OUTSIDE HULL';
    if (this.el.evaO2) this.el.evaO2.textContent = `O2 ${o2}%`;
    if (this.el.evaO2Bar) this.el.evaO2Bar.style.width = `${o2}%`;
    if (this.el.evaControls) this.el.evaControls.textContent = 'JETPACK · W/S FOLLOW LOOK · SPACE RISE · SHIFT FALL';
  }

  showTransit(on) {
    if (!this.el.transit) return;
    this.transitOpen = !!on;
    this.el.transit.classList.toggle('hidden', !on);
    if (on) {
      // The lift is the one place the player commits to a deck, so name the
      // deck the current route is pointing at instead of making them reopen
      // the map to remember it. Cross-deck waypoints carry the destination in
      // `via`; before the first update frame they still carry their own area.
      const wp = this.game.waypoint;
      const target = wp?.via || (wp && wp.area !== this.game.area ? wp.area : null);
      for (const b of this.el.transitDecks.querySelectorAll('[data-deck]')) {
        b.classList.toggle('current', b.dataset.deck === this.game.area);
        b.classList.toggle('target', b.dataset.deck === target);
        b.disabled = b.dataset.deck === this.game.area;
      }
      this.setLocked(false);
    }
  }

  showJobs(on, tab = this.game.career ? 'duties' : 'jobs') {
    if (!this.el.jobs) return;
    this.boardOpen = !!on;
    this.el.jobs.classList.toggle('hidden', !on);
    if (on) {
      if (tab === 'directory' && AREAS[this.game.area]) {
        // Open on the deck the shift is pointing at, not just where you stand.
        const wp = this.game.manualWaypoint || this.game.waypointFor?.() || this.game.waypoint || null;
        const deck = wp?.area && AREAS[wp.area] ? wp.area : this.game.area;
        this.mapDeck = deck;
        this.mapRoom = this.roomForWaypoint(wp, deck);
      }
      this.setOpsTab(tab);
      this.setLocked(false);
    }
  }

  // Which room the current route is heading for, so the plan can open on it
  // and the block can carry a ROUTE tag.
  roomForWaypoint(wp, deck) {
    if (!wp) return null;
    const rooms = STATION_ROOMS.filter((r) => r.deck === deck);
    if (!rooms.length) return null;
    if (wp.room && rooms.some((r) => r.id === wp.room)) return wp.room;
    let best = null;
    let bestD = 14;
    for (const room of rooms) {
      const a = ROOM_ANCHORS[room.id];
      if (!a || a.area !== deck) continue;
      const d = Math.hypot(a.x - wp.x, a.z - wp.z);
      if (d < bestD) { best = room.id; bestD = d; }
    }
    return best;
  }

  showCareer(on) {
    this.careerOpen = !!on;
    document.body.classList.toggle('career', !!on);
    if (this.el.careerMeta) this.el.careerMeta.classList.toggle('hidden', !on);
    if (!on) {
      if (this.el.emergency) this.el.emergency.classList.add('hidden');
      return;
    }
    this.renderCareerMeta();
    this.renderDuties();
  }

  renderCareerMeta() {
    const g = this.game;
    const c = g.career;
    if (!c) return;
    const role = g.careerRole();
    const done = c.duties.filter((d) => d.done).length;
    if (this.el.careerRole) this.el.careerRole.textContent = role.title.toUpperCase();
    if (this.el.careerDay) this.el.careerDay.textContent = `DAY ${c.day} · ${done}/${c.duties.length}`;
    if (this.el.careerPerf) this.el.careerPerf.style.width = `${Math.round(c.performance)}%`;
  }

  renderDuties() {
    const g = this.game;
    const c = g.career;
    if (!c || !this.el.dutyList) return;
    const role = g.careerRole();
    const done = c.duties.filter((d) => d.done).length;
    if (this.el.dutyRole) this.el.dutyRole.textContent = role.title.toUpperCase();
    if (this.el.dutyDay) this.el.dutyDay.textContent = `DAY ${c.day} · ${role.dept.toUpperCase()}`;
    if (this.el.dutyPay) this.el.dutyPay.textContent = `${role.pay} CR`;
    if (this.el.dutyPerf) this.el.dutyPerf.textContent = `${Math.round(c.performance)}%`;
    if (this.el.dutyPerfBar) this.el.dutyPerfBar.style.width = `${Math.round(c.performance)}%`;
    if (this.el.dutiesFoot) {
      this.el.dutiesFoot.textContent = c.day <= 1
        ? 'Day one: your role sets all three core duties'
        : 'Two core duties from your role, one station rotation from your department, next post or deck';
    }

    const emergency = c.emergency && !c.emergency.resolved
      ? `<div class="duty-emergency"><span>EMERGENCY · TIMED</span><b>${c.emergency.title}</b><em>${c.emergency.location}</em></div>`
      : '';
    const order = g.shiftOrderProgress();
    const orderHtml = order ? `
      <article class="shiftorder${order.done ? ' done' : ''}${order.failed ? ' failed' : ''}">
        <div class="shiftorderhead"><span>SHIFT ORDER</span><b>${order.done ? 'COMPLETE' : order.failed ? 'LOST' : 'OPEN'}</b></div>
        <h3>${order.def.title}</h3>
        <p>${order.def.goal} · ${order.def.detail}</p>
        <div class="orderfoot"><span>${order.done ? 'REWARD PAID' : order.failed ? 'ORDER LOST' : order.text}</span><em>+${order.def.reward.credits} CR · +${order.def.reward.performance} PERF</em></div>
        <div class="orderbar"><i style="width:${Math.round(order.pct * 100)}%"></i></div>
      </article>` : '';
    const call = c.call;
    const callHtml = call ? `
      <article class="crewall${call.done ? ' done' : ''}${call.missed ? ' missed' : ''}">
        <div class="crewalltop"><span>CREW CALL · ${call.done ? 'LOGGED' : call.missed ? 'CLOSED' : jobClock(call.timeLeft)}</span><b>${call.crew.toUpperCase()}</b></div>
        <h3>${call.title}</h3>
        <p>${call.blurb}</p>
        <div class="callloc"><span>${AREAS[call.area].short} · ${call.location}</span><em>${call.done ? 'FAVOUR LOGGED' : call.missed ? 'NO PENALTY' : `+${call.reward} CR · +1.5 PERF · +1 ${call.trust.slice(0, 3).toUpperCase()} TRUST`}</em></div>
      </article>` : '';
    // FOOD is a station service, not a duty. When it is critical, put the next
    // action on the duties screen: clear the posted food fault, or buy the
    // galley meal that now adds station food directly.
    const food = Math.round(g.operations?.systems?.food ?? 100);
    const foodFault = g.operations?.faults?.find((f) => f.system === 'food');
    const mealUsed = !!g.life?.used?.['galley-meal'];
    const jobBoard = g.jobBoard;
    const foodJob = foodFault
      ? [...(jobBoard?.available || []), ...(jobBoard?.active ? [jobBoard.active] : [])]
        .find((j) => j.faultId === foodFault.id)
      : null;
    const foodRoom = foodFault ? (ROOM_BY_ID[foodFault.room]?.name || foodFault.room.toUpperCase()) : '';
    const foodJobActive = !!foodJob && jobBoard?.active?.id === foodJob.id;
    const otherActive = !!jobBoard?.active && !foodJobActive;
    const foodAction = foodFault
      ? foodJobActive
        ? `<button class="btn" type="button" data-fix-fault="${foodFault.id}">FIX · RESUME JOB</button>`
        : otherActive
          ? '<button class="btn" type="button" data-ops-tab="jobs">OPEN JOB BOARD</button>'
          : foodJob
            ? `<button class="btn" type="button" data-fix-fault="${foodFault.id}">FIX · ACCEPT JOB</button>`
            : '<button class="btn" type="button" data-ops-tab="jobs">OPEN JOB BOARD</button>'
      : mealUsed
        ? '<button class="btn" type="button" data-ops-tab="status">STATION STATUS</button>'
        : '<button class="btn" type="button" data-ops-tab="life">OPEN LIFE · GALLEY MEAL</button>';
    const foodHtml = foodFault || food < 35 ? `
      <article class="foodalert">
        <div class="foodalerttop"><span>STATION · FOOD</span><b>${food}% · ${foodFault ? 'FAULT ACTIVE' : 'CRITICAL'}</b></div>
        <h3>${foodFault ? `${foodFault.label} · ${foodRoom}` : 'FOOD RESERVE LOW'}</h3>
        <p>${foodFault
          ? `${foodJob ? `Priority job: ${foodJob.title}.` : 'The job board has no response yet.'} ${otherActive ? 'Finish your active contract first.' : foodJobActive ? 'Resume it at the site.' : 'Take it, inspect the site, then repair with the part shown.'} ${mealUsed ? 'Galley meal logged today.' : 'A galley meal adds +10 food now.'}`
          : mealUsed
            ? 'Galley meal logged today. The reserve is recovering; next meal tomorrow.'
            : 'A galley hot meal adds +10 food now.'}</p>
        <div class="foodalertfoot"><span>${foodFault ? 'CLEAR THE FAULT' : mealUsed ? 'RECOVERING' : 'QUICK FIX'}</span>${foodAction}</div>
      </article>` : '';
    const firstOpen = c.duties.findIndex((d) => !d.done);
    this.el.dutyList.innerHTML = orderHtml + emergency + callHtml + foodHtml + c.duties.map((d, i) => `
      <article class="dutycard ${d.done ? 'done' : ''}${d.clean ? ' clean' : ''}${d.rotation ? ' rotation' : ''}${i === firstOpen ? ' tracked' : ''}">
        <div class="dutycardtop"><span>${d.rotation ? 'STATION ROTATION' : `DUTY ${i + 1}`} · ${AREAS[d.area].short}</span><b>${d.done ? (d.clean ? 'CLEAN' : 'COMPLETE') : i === firstOpen ? 'TRACKED' : 'POSTED'}</b></div>
        <h3>${d.title}</h3>
        <p>${d.blurb}</p>
        <div class="dutyloc"><span>${d.location}</span><em>${d.work}</em></div>
        <div class="dutyreward"><span>ON CLOSE</span><em>${d.done ? (d.clean ? 'CLEAN WORK LOGGED' : 'LOGGED') : `+${DUTY_REWARD.performance} PERF · +${DUTY_REWARD.credits} CR (REVIEW) · DECK +${DUTY_REWARD.deck} · SYS +${DUTY_REWARD.system}`}</em></div>
      </article>`).join('');
    this.renderStation();
    if (this.el.endDay) {
      this.el.endDay.textContent = done === c.duties.length
        ? 'ALL DUTIES COMPLETE · REQUEST REVIEW'
        : 'END DAY EARLY · REQUEST REVIEW';
      this.el.endDay.classList.toggle('primary', done === c.duties.length);
    }
    this.renderCareerMeta();
    this.renderStation();
    this.renderShiftOrderHud();
  }

  renderStation() {
    const g = this.game;
    const c = g.career;
    if (!c || !this.el.dutyStation) return;
    const now = Math.round(g.stationCondition());
    const up = g.stationUplift();
    this.el.dutyStation.textContent = `${now}%`;
    if (this.el.dutyStationUp) {
      this.el.dutyStationUp.textContent = `UPLIFT ${up >= 0 ? '+' : ''}${up.toFixed(1)}%`;
      this.el.dutyStationUp.style.color = up > 0 ? 'var(--green)' : up < 0 ? 'var(--red)' : '';
    }
    if (this.el.dutyStationBar) this.el.dutyStationBar.style.width = `${now}%`;
  }

  renderShiftOrderHud() {
    const g = this.game;
    const order = g.shiftOrderProgress();
    if (!this.el.shiftOrder) return;
    const show = !!order && !!g.career;
    this.el.shiftOrder.classList.toggle('hidden', !show);
    if (!show) return;
    this.el.shiftOrder.classList.toggle('done', order.done);
    this.el.shiftOrder.classList.toggle('failed', order.failed);
    this.el.hudOrderTitle.textContent = order.def.title.toUpperCase();
    this.el.hudOrderGoal.textContent = order.done ? 'COMPLETE' : order.failed ? 'LOST' : order.text;
  }

  refreshDuties() {
    this.renderDuties();
    if (this.boardOpen && this.jobTab === 'duties') this.renderDuties();
  }

  updateLifeMeta() {
    const g = this.game;
    const l = g.life;
    if (!this.el.lifeMeta || !l) return;
    this.el.lifeMeta.classList.toggle('hidden', !g.career);
    if (this.el.lifeHudFit) this.el.lifeHudFit.textContent = `FIT ${Math.round(l.fitness)}`;
    if (this.el.lifeHudWell) this.el.lifeHudWell.textContent = `WELL ${Math.round(l.wellbeing)}`;
    if (this.el.lifeHudEnergy) this.el.lifeHudEnergy.textContent = `NRG ${Math.round(l.energy)}`;
  }

  renderLife() {
    const g = this.game;
    const l = g.life;
    if (!l || !this.el.lifeList) return;
    if (this.el.lifeFitness) this.el.lifeFitness.textContent = `${Math.round(l.fitness)}%`;
    if (this.el.lifeWellbeing) this.el.lifeWellbeing.textContent = `${Math.round(l.wellbeing)}%`;
    if (this.el.lifeEnergy) this.el.lifeEnergy.textContent = `${Math.round(l.energy)}%`;
    if (this.el.lifeFitnessBar) this.el.lifeFitnessBar.style.width = `${Math.round(l.fitness)}%`;
    if (this.el.lifeWellbeingBar) this.el.lifeWellbeingBar.style.width = `${Math.round(l.wellbeing)}%`;
    if (this.el.lifeEnergyBar) this.el.lifeEnergyBar.style.width = `${Math.round(l.energy)}%`;
    // The life stats now feed back into the body. Show the exact effect so a
    // meal, a bench or a race has a visible reason beyond the number.
    if (this.el.lifeBonus) {
      const sprint = Math.round((g.lifeSpeedBoost() - 1) * 100);
      const clean = Math.round(g.cleanWindow() * 100);
      this.el.lifeBonus.innerHTML = `<b>FITNESS</b> WALK/SPRINT +${sprint}% · <b>WELLBEING</b> CLEAN BAND ${clean}% · <b>ENERGY</b> TRAINING FUEL`;
    }
    this.renderRaceComplex();

    this.el.lifeList.innerHTML = LIFE_ACTIVITIES.map((a) => {
      const used = !!l.used[a.id];
      const status = used ? 'DONE TODAY' : a.kind === 'eva' && g.eva?.suitOn ? 'OUTSIDE' : 'AVAILABLE';
      let action = '';
      if (!used) {
        action = `<button type="button" class="life-btn" data-life-guide="${a.id}">GUIDE</button>`;
      }
      return `
        <article class="lifecard ${used ? 'done' : ''}">
          <div class="lifecardtop"><span>${a.kind === 'eva' ? 'EVA' : 'RECREATION'}</span><b>${status}</b></div>
          <h3>${a.title}</h3>
          <p>${a.blurb}</p>
          <div class="lifefoot">
            <span>${a.location}${a.size ? ` · ${a.size}` : ''} · ${a.reward}</span>
            ${action}
          </div>
        </article>`;
    }).join('');
    this.updateLifeMeta();
  }

  renderRaceComplex() {
    const g = this.game;
    const selected = VEHICLE_BY_ID[g.raceVehicleId] || VEHICLE_LIST[0];
    if (this.el.lifeGarageLabel) this.el.lifeGarageLabel.textContent = `MACHINE · ${selected.name.toUpperCase()}`;
    if (this.el.lifeGarage) {
      this.el.lifeGarage.innerHTML = VEHICLE_LIST.map((v) => `
        <button type="button" class="vehcard${v.id === g.raceVehicleId ? ' selected' : ''}" data-vehicle="${v.id}">
          <span>${v.role}</span><b>${v.name}</b>
          <i>${Math.round(v.maxSpeed * 3.6)} KM/H · ACCEL ${v.accel}</i>
        </button>`).join('');
    }
    if (this.el.lifeRivals) {
      const field = g.rivalCount || 0;
      this.el.lifeRivals.innerHTML = [0, 1, 2, 3].map((n) => `
        <button type="button" class="vehcard${n === field ? ' selected' : ''}" data-rivals="${n}">
          <span>FIELD</span><b>${n === 0 ? 'SOLO' : `${n} RIVAL${n > 1 ? 'S' : ''}`}</b>
          <i>${n === 0 ? 'CLEAR TRACK' : fieldNames(n).join(' · ')}</i>
        </button>`).join('');
    }
    if (this.el.lifeRaceMode) {
      this.el.lifeRaceMode.innerHTML = RACE_MODES.map((m) => `
        <button type="button" class="racemode${g.raceMode === m.id ? ' selected' : ''}" data-race-mode="${m.id}">
          <b>${m.label}</b><span>${m.detail}</span>
        </button>`).join('');
    }
    if (this.el.lifeTracks) {
      this.el.lifeTracks.innerHTML = TRACK_LIST.map((t) => {
        const best = g.raceBest(t);
        const laps = g.raceLaps(t);
        const used = !!g.life?.used?.[t.lifeKey];
        const live = g.race.active && g.race.trackId === t.id;
        return `<article class="trackcard${live ? ' live' : ''}">
          <div class="tracktop"><span>${t.short} · ${g.raceMode.toUpperCase()}</span><b>${live ? 'LIVE' : best ? `BEST ${g.formatRace(best)}` : 'NO TIME'}</b></div>
          <h3>${t.name}</h3>
          <p>${t.blurb}</p>
          <div class="trackfoot">
            <span>${laps} laps · ${t.gates.length - 1} gates · ${t.reward}${used ? ' · logged today' : ''}</span>
            <button type="button" class="life-btn primary" data-track="${t.id}">${live ? 'RESET' : used ? 'RACE AGAIN' : 'RACE'}</button>
          </div>
        </article>`;
      }).join('');
    }
    if (this.el.lifeArena) {
      const rangeBest = g.range.best ? `BEST ${g.formatRace(g.range.best)}` : 'NO TIME';
      const trainBest = g.training.best ? `BEST ${g.formatRace(g.training.best)}` : 'NO TIME';
      const rangeUsed = !!g.life?.used?.[REC_RANGE.lifeKey];
      const trainUsed = !!g.life?.used?.[TRAINING.lifeKey];
      const lowEnergy = (g.life?.energy || 0) < TRAINING.energyCost;
      this.el.lifeArena.innerHTML = `
        <article class="arenacard">
          <div class="tracktop"><span>${AREAS.rec.short} · WEAPON RANGE</span><b>${rangeBest}</b></div>
          <h3>Long-range target range</h3>
          <p>Four guns on a 35 m lane: Pulse Pistol, Scatter Blaster, Rail Carbine and Burst SMG. Aim assist is always on; use 1-4 or Q to swap and LMB to fire.</p>
          <div class="trackfoot"><span>${REC_RANGE.reward}${rangeUsed ? ' · logged today' : ''}</span><button type="button" class="life-btn primary" data-arena="range">${rangeUsed ? 'RANGE AGAIN' : 'ENTER RANGE'}</button></div>
        </article>
        <article class="arenacard${lowEnergy ? ' done' : ''}">
          <div class="tracktop"><span>${AREAS.rec.short} · MOVEMENT COURSE</span><b>${trainBest}</b></div>
          <h3>Training gauntlet</h3>
          <p>Seven pads across the training wing, including two raised jump gates. Run it clean; the clock and your best time stay on the board.</p>
          <div class="trackfoot"><span>${TRAINING.reward}${trainUsed ? ' · logged today' : ''}</span><button type="button" class="life-btn primary" data-arena="training" ${lowEnergy ? 'disabled' : ''}>${lowEnergy ? `NEED ${TRAINING.energyCost} ENERGY` : trainUsed ? 'TRAIN AGAIN' : 'START TRAINING'}</button></div>
        </article>`;
    }
  }

  refreshLife() {
    this.renderLife();
    if (this.boardOpen && this.jobTab === 'life') this.renderLife();
    this.updateLifeMeta();
  }

  updateLife(life) {
    this.updateLifeMeta();
    if (!life) return;
    if (this.game.range.active) {
      if (this.el.race) this.el.race.classList.remove('on');
      return;
    }
    if (this.game.training.active) {
      this.updateTraining(this.game.training);
      return;
    }
    if (!this.game.player.inVehicle) this.updateRace(this.game.race);
  }

  showDayReview(review) {
    if (!this.el.dayReview) return;
    // The review is the topmost decision. A stale board must not cover it or
    // steal the click that was meant to reopen it.
    this.showJobs(false);
    this.dayReviewOpen = true;
    const title = review.outcome === 'sacked' ? 'CONTRACT ENDED'
      : review.outcome === 'promotion' ? 'PROMOTION APPROVED'
      : review.outcome === 'demotion' ? 'IMPROVEMENT PLAN'
      : review.outcome === 'warning' ? 'FORMAL WARNING'
      : 'DAY CLOSED';
    this.el.dayReview.classList.remove('hidden');
    this.el.dayReviewKicker.textContent = `END OF DAY ${review.day} · ${review.role.title.toUpperCase()}`;
    this.el.dayReviewTitle.textContent = title;
    this.el.dayReviewText.textContent = review.message;
    this.el.dayReviewStats.innerHTML = `
      <div class="stat"><b>${review.done}/${review.total}</b><span>DUTIES</span></div>
      <div class="stat"><b>${review.score}%</b><span>PERFORMANCE</span></div>
      <div class="stat"><b>${review.pay} CR</b><span>PAYROLL</span></div>
      <div class="stat"><b>${review.faults}</b><span>OPEN FAULTS</span></div>`;
    // A short shift is a sum of parts, so the line under the total spells them
    // out. A review saved before the split existed has no parts to show.
    const split = review.payBase == null ? ''
      : `BASE ${review.payBase}/${review.role.pay} CR · DUTIES +${review.payDuties} CR` +
        (review.payEmergency ? ` · EMERGENCY +${review.payEmergency} CR` : '');
    const uplift = Number(review.stationUplift) || 0;
    const stationLine = review.station == null ? ''
      : `STATION ${review.station}% · UPLIFT ${uplift >= 0 ? '+' : ''}${uplift}% · ` +
        (review.stationBonus ? `+${review.stationBonus} CR` : 'NO DIVIDEND');
    if (this.el.dayReviewPay) {
      this.el.dayReviewPay.textContent = [split, stationLine].filter(Boolean).join(' · ');
      this.el.dayReviewPay.classList.toggle('hidden', !split && !stationLine);
    }
    // The target is the next grade above the role the player holds tomorrow, with
    // the conditions it asks for. At the top of a ladder the same conditions buy
    // a grade instead of a title.
    const after = review.nextRole || review.role;
    const targetRole = after.next ? ROLE_BY_ID[after.next] : null;
    const target = review.fired ? '—' : targetRole ? targetRole.title : 'GRADE +1';
    const ask = review.fired ? ''
      : `<em>all ${review.total} duties · ${PROMOTION_SCORE}% score</em>`;
    const order = review.order;
    this.el.dayReviewCareer.innerHTML = `
      <div><span>ROLE</span><b>${review.role.title}</b></div>
      <div><span>TARGET</span><b>${target}</b>${ask}</div>
      <div><span>WARNINGS</span><b>${review.warnings}</b></div>
      <div><span>ORDER</span><b>${order ? order.title : '—'}</b><em>${order ? (order.done ? 'COMPLETE' : order.failed ? 'LOST' : 'MISSED') : 'NO ORDER'}</em></div>`;
    this.el.dayReviewNext.classList.toggle('hidden', review.fired);
    this.el.dayReviewNext.textContent = `START DAY ${review.day + 1}`;
    this.el.dayReviewQuit.textContent = review.fired ? 'RETURN TO JOB CENTRE' : 'QUIT TO JOB CENTRE';
    this.setLocked(false);
    document.exitPointerLock?.();
  }

  hideDayReview() {
    if (!this.el.dayReview) return;
    this.el.dayReview.classList.add('hidden');
    this.dayReviewOpen = false;
  }

  showWardrobe(on) {
    if (!this.el.wardrobe) return;
    this.wardrobeOpen = !!on;
    this.el.wardrobe.classList.toggle('hidden', !on);
    if (on) {
      this.renderWardrobe();
      this.setLocked(false);
    }
  }

  renderWardrobe() {
    const w = this.game.wardrobe;
    if (!w || !this.el.wardrobeList) return;
    const credits = this.game.jobBoard.credits;
    if (this.el.wardrobeCredits) this.el.wardrobeCredits.textContent = credits.toLocaleString('en-US');

    // Selection previews. Nothing is bought until the action button is pressed,
    // so browsing the locker can never cost credits.
    let sel = this.wardrobeSel;
    if (!sel || !WARDROBE_ITEMS[sel.item] || WARDROBE_ITEMS[sel.item].slot !== sel.slot) {
      const first = WARDROBE_SLOTS[0];
      sel = { slot: first.id, item: w.equipped[first.id] || first.items[0].id };
      this.wardrobeSel = sel;
    }
    const selSlot = WARDROBE_SLOTS.find((s) => s.id === sel.slot);
    const selItem = WARDROBE_ITEMS[sel.item];
    const preview = { ...w.equipped, [sel.slot]: sel.item };

    for (const slot of WARDROBE_SLOTS) {
      const item = WARDROBE_ITEMS[preview[slot.id]] || slot.items[0];
      const nodes = this.el.wardrobeMannequin?.querySelectorAll(`[data-wslot="${slot.id}"]`) || [];
      for (const node of nodes) {
        node.style.background = item.color;
        node.style.borderColor = item.accent;
        node.style.boxShadow = `inset 0 0 0 2px ${item.accent}22`;
      }
    }

    const custom = WARDROBE_SLOTS.some((slot) => w.equipped[slot.id] !== slot.items[0].id);
    const previewing = w.equipped[sel.slot] !== sel.item;
    if (this.el.wardrobeOutfit) {
      this.el.wardrobeOutfit.textContent = previewing
        ? `PREVIEW · ${selItem.name.toUpperCase()}`
        : custom ? 'CUSTOM FIELD KIT' : 'STANDARD FIELD KIT';
    }

    const owned = w.owned[sel.slot].includes(sel.item);
    const worn = w.equipped[sel.slot] === sel.item;
    const short = Math.max(0, selItem.cost - credits);
    if (this.el.wardrobeSelSlot) this.el.wardrobeSelSlot.textContent = `${selSlot.label} · SELECTED`;
    if (this.el.wardrobeSelName) this.el.wardrobeSelName.textContent = selItem.name;
    if (this.el.wardrobeSelState) {
      this.el.wardrobeSelState.textContent = worn ? 'CURRENTLY WORN'
        : owned ? 'OWNED · READY TO WEAR'
          : short > 0 ? `SHORT ${short.toLocaleString('en-US')} CR`
            : `${selItem.cost} CR · IN CREDITS`;
    }
    if (this.el.wardrobeAction) {
      this.el.wardrobeAction.textContent = worn ? 'EQUIPPED' : owned ? 'WEAR THIS' : `ACQUIRE · ${selItem.cost} CR`;
      this.el.wardrobeAction.disabled = worn || (!owned && short > 0);
    }

    this.el.wardrobeList.innerHTML = WARDROBE_SLOTS.map((slot) => {
      const equipped = WARDROBE_ITEMS[w.equipped[slot.id]];
      const cards = slot.items.map((item) => {
        const has = w.owned[slot.id].includes(item.id);
        const isEquipped = w.equipped[slot.id] === item.id;
        const isSelected = sel.item === item.id;
        const state = isEquipped ? 'EQUIPPED' : has ? 'EQUIP' : `${item.cost} CR`;
        return `<button type="button" class="witem${isEquipped ? ' equipped' : ''}${has ? '' : ' locked'}${isSelected ? ' selected' : ''}"
          data-wslot="${slot.id}" data-witem="${item.id}">
          <i style="--wc:${item.color};--wa:${item.accent}"></i>
          <span><b>${item.name}</b><p>${item.story}</p></span>
          <em>${state}</em>
        </button>`;
      }).join('');
      return `<section class="wslot">
        <div class="wslothead"><b>${slot.label}</b><span>${equipped.name}</span></div>
        <div class="wgrid">${cards}</div>
      </section>`;
    }).join('');
  }

  setOpsTab(tab) {
    this.jobTab = ['duties', 'life', 'jobs', 'status', 'directory', 'supplies', 'controls'].includes(tab) ? tab : (this.game.career ? 'duties' : 'jobs');
    const titles = {
      duties: 'MY DUTIES · CAREER BOARD', life: 'LIFE & RECREATION',
      status: 'STATION OPERATIONS', directory: 'STATION MAP & DIRECTORY', supplies: 'STATION SUPPLY STORE', jobs: 'STATION JOB BOARD',
      controls: 'FIELD SLATE · CONTROLS',
    };
    if (this.el.opsTitle) this.el.opsTitle.textContent = titles[this.jobTab];
    if (this.el.opsLife) this.el.opsLife.classList.toggle('hidden', this.jobTab !== 'life');
    if (this.el.opsDuties) this.el.opsDuties.classList.toggle('hidden', this.jobTab !== 'duties');
    if (this.el.opsJobs) this.el.opsJobs.classList.toggle('hidden', this.jobTab !== 'jobs');
    if (this.el.opsStatus) this.el.opsStatus.classList.toggle('hidden', this.jobTab !== 'status');
    if (this.el.opsDirectory) this.el.opsDirectory.classList.toggle('hidden', this.jobTab !== 'directory');
    if (this.el.opsSupplies) this.el.opsSupplies.classList.toggle('hidden', this.jobTab !== 'supplies');
    if (this.el.opsControls) this.el.opsControls.classList.toggle('hidden', this.jobTab !== 'controls');
    if (this.el.jobs) {
      for (const b of this.el.jobs.querySelectorAll('[data-ops-tab]')) {
        b.classList.toggle('active', b.dataset.opsTab === this.jobTab);
      }
    }
    if (this.jobTab === 'life') this.renderLife();
    else if (this.jobTab === 'duties') this.renderDuties();
    else if (this.jobTab === 'status') this.renderStatus();
    else if (this.jobTab === 'directory') this.renderDirectory();
    else if (this.jobTab === 'supplies') this.renderSupplies();
    else if (this.jobTab === 'controls') this.syncSettings();
    else this.renderJobs();
  }

  refreshJobs() {
    if (!this.boardOpen) return;
    if (this.jobTab === 'life') this.renderLife();
    else if (this.jobTab === 'duties') this.renderDuties();
    else if (this.jobTab === 'status') this.renderStatus();
    else if (this.jobTab === 'directory') this.renderDirectory();
    else if (this.jobTab === 'supplies') this.renderSupplies();
    else this.renderJobs();
  }

  renderJobs() {
    const b = this.game.jobBoard;
    if (!this.el.jobs || !b) return;
    this.el.jobCredits.textContent = b.credits.toLocaleString('en-US');
    this.el.jobNext.textContent = `NEW POSTING IN ${jobClock(b.nextIn)}`;
    this.el.jobOpen.textContent = `${b.available.length} OPEN`;
    this.el.jobShift.textContent = `SHIFT · ${this.game.nextObjective()}`;

    const a = b.active;
    this.el.jobActive.classList.toggle('hidden', !a);
    if (a) {
      const activeTier = jobTier(a).toLowerCase();
      const part = PARTS[a.requiredPart];
      const diagnosis = a.investigated
        ? `DIAGNOSIS · ${a.cause.label.toUpperCase()} · PART ${part.label.toUpperCase()} (${this.game.partCount(a.requiredPart)})`
        : 'CAUSE UNKNOWN · INVESTIGATE AT THE SITE';
      this.el.jobActive.innerHTML = `
        <div class="jobtop"><span class="jobcat tier-${activeTier}${a.urgent ? ' priority' : ''}">${a.generatedByEvent ? 'EVENT · ' : ''}${a.workaround ? 'WORKAROUND · ' : a.urgent ? 'PRIORITY · ' : ''}${jobTier(a)} · ACTIVE CONTRACT</span><span class="jobreward">+${a.reward} CR</span></div>
        <h3>${a.title}</h3>
        <p>${a.work} · ${a.blurb}</p>
        <div class="jobdiag${a.investigated ? '' : ' unknown'}">${diagnosis}</div>
        <div class="jobloc"><span>${AREAS[a.area].short} · ${a.location}</span><span data-job-active-time>${jobClock(a.timeLeft)}</span></div>
        <button class="btn jobbtn" type="button" data-job-abandon="1">ABANDON</button>`;
    } else {
      this.el.jobActive.innerHTML = '';
    }

    if (!b.available.length) {
      this.el.jobList.innerHTML = '<div class="jobs-empty">NO OPEN POSTINGS · CHECK BACK SHORTLY</div>';
      return;
    }
    // A priority event job must be the first card, not the last one under the
    // scroll. The station is asking for that repair now.
    const jobs = [...b.available].sort((x, y) =>
      Number(!!y.urgent) - Number(!!x.urgent) || (x.expiresIn || 0) - (y.expiresIn || 0));
    this.el.jobList.innerHTML = jobs.map((j) => {
      const street = `${AREAS[j.area].short} · ${j.location}`;
      const locked = !!a;
      const tier = jobTier(j);
      return `
        <article class="jobcard">
          <div class="jobtop"><span class="jobcat tier-${tier.toLowerCase()}${j.urgent ? ' priority' : ''}">${j.generatedByEvent ? 'EVENT · ' : ''}${j.workaround ? 'WORKAROUND · ' : j.urgent ? 'PRIORITY · ' : ''}${tier} · ${j.category}</span><span class="jobreward">+${j.reward} CR</span></div>
          <h3>${j.title}</h3>
          <p>${j.blurb}</p>
          <div class="jobdiag unknown">REPORTED · CAUSE UNCONFIRMED</div>
          <div class="jobloc"><span>${street}</span><span data-job-exp="${j.id}">${j.urgent ? 'AWAITING CREW' : `EXPIRES ${jobClock(j.expiresIn)}`}</span></div>
          <button class="btn jobbtn" type="button" data-job-accept="${j.id}" ${locked ? 'disabled' : ''}>${locked ? 'ACTIVE' : 'ACCEPT'}</button>
        </article>`;
    }).join('');
  }

  renderStatus() {
    const o = this.game.operations;
    if (!this.el.opsStatus || !o) return;
    const values = SYSTEM_DEFS.map((s) => ({ ...s, value: o.systems[s.id] || 0 }));
    const worst = values.reduce((a, b) => (b.value < a.value ? b : a), values[0]);
    const faults = o.faults || [];
    const tone = faults.length || worst.value < 35 ? 'crit' : worst.value < 60 ? 'warn' : 'ok';
    const verdict = tone === 'crit' ? 'CRITICAL' : tone === 'warn' ? 'WATCH' : 'NOMINAL';
    if (this.el.statusVerdict) {
      this.el.statusVerdict.textContent = verdict;
      this.el.statusVerdict.className = `status-verdict ${tone}`;
    }
    if (this.el.statusSummary) {
      this.el.statusSummary.textContent = faults.length
        ? `${faults[0].label} · ${ROOM_BY_ID[faults[0].room].name}${faults[0].system === 'food' ? ' · PRIORITY JOB (J)' : ''}`
        : tone === 'crit'
          ? `${worst.label} critical at ${Math.round(worst.value)}%${worst.id === 'food' ? ' · GALLEY MEAL (R)' : ''}`
          : tone === 'warn'
            ? `${worst.label} below nominal at ${Math.round(worst.value)}%`
            : 'All decks within operating limits.';
    }
    if (this.el.statusDecks) {
      const crewCount = o.crewCount || (this.game.npcs || []).length;
      const decks = new Set(AREA_ORDER.map((id) => String(AREAS[id].code).slice(0, 2))).size;
      this.el.statusDecks.textContent = `${crewCount} CREW · ${AREA_ORDER.length} AREAS · ${decks} DECKS MONITORED`;
    }
    if (this.el.statusCrew) {
      const crew = this.game.npcs || [];
      const avg = (key) => crew.length ? Math.round(crew.reduce((sum, n) => sum + (n[key] || 0), 0) / crew.length) : 0;
      const strained = crew.filter((n) => (n.fatigue || 0) >= 58 || (n.mood || 0) < 38);
      this.el.statusCrew.innerHTML = `<span>CREW WELLBEING</span><b>${avg('mood')}% MOOD · ${avg('fatigue')}% FATIGUE</b><i>${strained.length ? `${strained.length} NEED ATTENTION` : 'SHIFT STABLE'}</i>`;
    }
    this.el.statusSystems.innerHTML = values.map((s) => {
      const v = Math.max(0, Math.min(100, s.value));
      return `<div class="sysrow ${systemTone(v)}"><span>${s.label}</span><div class="sysbar"><i style="width:${v}%"></i></div><b>${Math.round(v)}%</b></div>`;
    }).join('');
    this.el.statusRooms.innerHTML = ROOM_DEFS.map((r) => {
      const c = Math.max(0, Math.min(100, o.rooms[r.id] || 0));
      return `<div class="roomrow">
        <div class="roomhead"><b>${r.name}</b><span>${r.role}</span></div>
        <div class="roombar ${systemTone(c)}"><i style="width:${c}%"></i></div>
        <p><b>${Math.round(c)}%</b> · ${r.effect}</p>
      </div>`;
    }).join('');
    this.el.statusFaults.innerHTML = faults.length
      ? faults.map((f) => {
        const b = this.game.jobBoard;
        const posted = [...b.available, ...(b.active ? [b.active] : [])];
        const responses = posted.filter((j) => j.faultId === f.id).length;
        const fixJob = posted.find((j) => j.faultId === f.id);
        const activeThis = b.active?.faultId === f.id;
        const chain = f.escalatedTo ? ` · CHAIN → ${f.escalatedTo.toUpperCase()}` : '';
        const fix = activeThis
          ? `<button class="btn faultfix" type="button" data-fix-fault="${f.id}">FIX · RESUME</button>`
          : fixJob && !b.active
            ? `<button class="btn faultfix" type="button" data-fix-fault="${f.id}">FIX · ACCEPT</button>`
            : `<button class="btn faultfix" type="button" data-ops-tab="jobs">${fixJob ? 'JOB BOARD · BUSY' : 'JOB BOARD'}</button>`;
        return `<div class="faultrow"><span>${(f.severity || 'medium').toUpperCase()}</span><b>${f.label}</b><em>${ROOM_BY_ID[f.room].name} · ${(f.type || 'event').toUpperCase()} · STAGE ${Math.min(3, (f.stage || 0) + 1)} · ${responses || 1} response${responses === 1 ? '' : 's'} posted${chain}</em>${fix}</div>`;
      }).join('')
      : '<div class="none good">NO ACTIVE FAULTS · PRIORITY QUEUE CLEAR</div>';
  }

  // Both lift cars land at the ends of the same deck spine. A room's access
  // line names the nearer car and the walk from it, so a same-deck room reads
  // as a walk rather than a second lift ride.
  liftLandings(area) {
    const out = [];
    for (const key of ['lift', 'liftB']) {
      const l = area[key];
      if (!l) continue;
      const p = l.route || l.spawn || l;
      out.push({ bank: l.bank || 'A', x: p.x, z: p.z });
    }
    return out;
  }

  roomAccess(room, area, deckId) {
    const anchor = ROOM_ANCHORS[room.id];
    if (!anchor) return 'WALK · from the nearest lift';
    let best = null;
    for (const l of this.liftLandings(area)) {
      const d = Math.hypot(anchor.x - l.x, anchor.z - l.z);
      if (!best || d < best.d) best = { d, bank: l.bank };
    }
    if (!best) return 'WALK · from the lift';
    const metres = Math.max(1, Math.round(best.d));
    return deckId === this.game.area
      ? `WALK · ${metres} M FROM LIFT ${best.bank}`
      : `LIFT ${best.bank} → ${metres} M WALK`;
  }

  // Nearest car on a deck, measured from the body, for the map's route button.
  nearestLift(area) {
    const p = this.game.player;
    if (!area || !p) return null;
    let best = null;
    for (const l of this.liftLandings(area)) {
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (!best || d < best.d) best = { ...l, d };
    }
    return best;
  }

  renderStationMap() {
    const o = this.game.operations;
    if (!this.el.dirMap || !o) return;
    const currentDeck = AREAS[this.game.area] ? this.game.area : null;
    if (!this.mapDeck || !AREAS[this.mapDeck] || !STATION_DECK_ORDER.includes(this.mapDeck)) {
      this.mapDeck = currentDeck || 'promenade';
    }
    const deckId = this.mapDeck;
    const area = AREAS[deckId];
    const rooms = STATION_ROOMS.filter((r) => r.deck === deckId);
    const deckScore = rooms.length
      ? Math.round(rooms.reduce((sum, r) => sum + stationRoomCondition(r, o), 0) / rooms.length)
      : 0;
    // A room route set from this map outranks duties, then the live waypoint;
    // ask the route planner directly so the map knows before the first frame.
    const manual = this.game.manualWaypoint;
    const liveWaypoint = manual || this.game.waypointFor?.() || this.game.waypoint || null;
    const taskArea = liveWaypoint?.area || null;
    const taskDeck = taskArea && AREAS[taskArea] ? AREAS[taskArea] : null;
    const taskLabel = manual ? manual.name.replace('ROUTE · ', '') : this.game.nextObjective();
    const footprint = `${Math.round(area.maxX - area.minX)} × ${Math.round(area.maxZ - area.minZ)} M`;
    const landings = this.liftLandings(area);
    // Put both cars at the ends of the spine instead of dropping one badge in
    // the middle of the deck, where it read as the only way into each room.
    // A single-room deck has no corridor to draw: its block fills the plan,
    // so lift chips inside it read as room labels. The footer still names
    // both banks.
    const liftChips = rooms.length > 1
      ? landings.slice(0, 2).map((l, i) => `<span class="map-lift" style="left:50%;top:${i ? 95 : 5}%;">LIFT ${l.bank}</span>`).join('')
      : '';
    const spine = rooms.length > 1
      ? '<span class="map-spine" aria-hidden="true">WALK</span>'
      : '';
    // Looking at another deck, the two steps that get a body there are worth a
    // button each: back to the deck you are on, or walk to its lift. On your own
    // deck the footer confirms the cars, and offers the lift when the task is
    // elsewhere.
    const hereArea = currentDeck ? AREAS[currentDeck] : null;
    const hereLift = hereArea ? this.nearestLift(hereArea) : null;
    const offDeck = !!hereArea && deckId !== currentDeck;
    const footLeft = offDeck
      ? `<button type="button" class="map-footbtn" data-map-here>YOU ARE HERE · ${hereArea.short}</button>`
      : `<span>${deckId === currentDeck ? 'YOU ARE HERE' : `SELECTED · ${area.short}`} · ${landings.length ? landings.map((l) => `LIFT ${l.bank}`).join(' + ') : 'LIFT A'}</span>`;
    // The tracked task can be on another deck while the map shows this one.
    // Getting to the car is the next step either way, so offer it here too.
    const footRight = hereLift && (offDeck || (taskArea && taskArea !== currentDeck))
      ? `<button type="button" class="map-footbtn amber" data-map-lift>WALK TO LIFT ${hereLift.bank} · ${Math.max(1, Math.round(hereLift.d))} M</button>`
      : '';

    const rail = MAP_DECK_ORDER.map((id) => {
      const a = AREAS[id];
      const rs = STATION_ROOMS.filter((r) => r.deck === id);
      const score = rs.length
        ? Math.round(rs.reduce((sum, r) => sum + stationRoomCondition(r, o), 0) / rs.length)
        : 0;
      const name = a.name.split('· ')[1] || a.name;
      return `<button type="button" class="map-deckbtn${id === deckId ? ' active' : ''}${id === currentDeck ? ' current' : ''}${id === taskArea ? ' target' : ''}" data-map-deck="${id}">
        <b>${a.code}</b><span>${name}</span><em>${score}%</em>
      </button>`;
    }).join('');

    const boxes = mapPlanBoxes(rooms.length);
    const selected = rooms.find((r) => r.id === this.mapRoom)
      || rooms.find((r) => stationRoomFault(r, o))
      || rooms[0] || null;
    const blocks = rooms.map((room, i) => {
      const value = clampPct(stationRoomCondition(room, o));
      const fault = stationRoomFault(room, o);
      const routed = manual?.room === room.id;
      const box = boxes[i] || boxes[0];
      const tone = systemTone(value);
      const flags = [routed ? 'ROUTE' : null, fault ? 'PRIORITY' : null].filter(Boolean).join(' · ');
      return `<button type="button" class="map-block ${tone}${fault ? ' faulted' : ''}${routed ? ' routed' : ''}${room.id === selected?.id ? ' selected' : ''}"
        data-map-room="${room.id}"
        aria-label="${room.name} · ${value}%${fault ? ' · priority fault' : ''}"
        style="left:${box.x}%;top:${box.y}%;width:${box.w}%;height:${box.h}%;">
        <span class="map-blockhead"><b>${room.name}</b><em>${value}%</em></span>
        <span class="mapbar"><i style="width:${value}%"></i></span>
        ${flags ? `<span class="map-blockflag${routed ? ' routed' : ''}">${flags}</span>` : ''}
      </button>`;
    }).join('');
    this.el.dirMap.innerHTML = `
      <div class="map-rail">
        <span class="map-railtitle">DECK STACK · TOP TO BOTTOM</span>
        ${rail}
      </div>
      <div class="map-plan${deckId === currentDeck ? ' current' : ''}">
        <div class="map-taskbar">
          <div><span>ACTIVE TASK</span><b>${taskLabel}</b></div>
          <em>${manual ? (taskArea === this.game.area ? 'ROUTE SET · WALK THIS DECK' : `ROUTE SET · LIFT TO ${taskDeck.short}`) : taskDeck ? (taskArea === deckId ? 'TASK ON THIS DECK' : `NEXT STOP · ${taskDeck.short} · ${taskDeck.zone}`) : taskLabel.startsWith('All objectives') ? 'SHIFT COMPLETE' : 'ROUTE UPDATING'}</em>
        </div>
        <div class="map-planhead">
          <div><b>${area.short} · ${area.name.split('· ')[1]}</b><span>${area.zone}</span></div>
          <em>${deckScore}% DECK QUALITY</em>
        </div>
        <p class="map-areadesc"><span>${area.role || area.zone}</span> · ${footprint} · ${area.facilities || ''}</p>
        <div class="map-canvas" role="group" aria-label="${area.short} deck plan">
          ${blocks}
          ${spine}
          ${liftChips}
        </div>
        ${selected ? this.mapRoomDetail(selected, area, o, deckId) : ''}
        <div class="map-planfoot">
          ${footLeft}
          ${footRight}
        </div>
      </div>`;
  }

  mapRoomDetail(room, area, o, deckId) {
    const value = clampPct(stationRoomCondition(room, o));
    const fault = stationRoomFault(room, o);
    const routed = this.game.manualWaypoint?.room === room.id;
    const sameDeck = deckId === this.game.area;
    const anchor = ROOM_ANCHORS[room.id];
    const walkNow = anchor && sameDeck && this.game.player
      ? Math.max(1, Math.round(Math.hypot(anchor.x - this.game.player.x, anchor.z - this.game.player.z)))
      : null;
    const systems = (room.systems || []).map((id) => SYSTEM_BY_ID[id]?.label || id.toUpperCase()).join(' · ');
    const board = this.game.jobBoard;
    const jobs = (board?.available || []).filter((j) => j.area === deckId);
    const active = board?.active?.area === deckId ? board.active : null;
    const crew = (this.game.npcs || [])
      .filter((n) => (n.def.area || 'promenade') === deckId)
      .map((n) => n.name);
    const contracts = jobs.length || active
      ? `${jobs.length + (active ? 1 : 0)} posted${active ? ' · 1 active' : ''} on ${area.short}`
      : `none posted on ${area.short}`;
    return `<div class="map-detail ${systemTone(value)}${fault ? ' faulted' : ''}">
      <div class="map-detailhead">
        <div><b>${room.name}</b><span>${area.short} · ${systems || room.deck.toUpperCase()}</span></div>
        <em>${value}%</em>
      </div>
      <p>${room.purpose}</p>
      <span class="mapbar"><i style="width:${value}%"></i></span>
      <div class="map-route${routed ? ' on' : ''}">
        <span>${routed
          ? (sameDeck
            ? `ROUTE SET · ${walkNow ? `WALK ${walkNow} M · ` : ''}NO LIFT`
            : `ROUTE SET · VIA LIFT → ${area.short}`)
          : 'CLICK THE ROOM TO ROUTE HERE'}</span>
        ${routed ? '<button type="button" data-map-route-clear>Clear route</button>' : ''}
      </div>
      <dl class="map-facts">
        <div><dt>EFFECT</dt><dd>${fault ? `PRIORITY · ${fault.label}` : room.effect}</dd></div>
        <div><dt>CONTRACTS</dt><dd>${contracts}</dd></div>
        <div><dt>CREW</dt><dd>${crew.length ? crew.slice(0, 5).join(' · ') : 'none stationed on this deck'}</dd></div>
        <div><dt>ACCESS</dt><dd>${this.roomAccess(room, area, deckId)}</dd></div>
      </dl>
    </div>`;
  }

  renderDirectory() {
    const o = this.game.operations;
    if (!this.el.dirGroups || !o) return;
    this.renderStationMap();
    this.el.dirGroups.innerHTML = MAP_DECK_ORDER.map((deck) => {
      const rooms = STATION_ROOMS.filter((r) => r.deck === deck);
      if (!rooms.length) return '';
      const area = AREAS[deck];
      return `<section class="dirgroup">
        <div class="dirhead"><b>${area.short} · ${area.name.split('· ')[1]}</b><span>${area.zone}</span></div>
        <div class="dirrooms">${rooms.map((room) => {
          const value = Math.max(0, Math.min(100, stationRoomCondition(room, o)));
          const fault = stationRoomFault(room, o);
          return `<div class="dirroom${fault ? ' faulted' : ''}">
            <div class="dirroomtop"><b>${room.name}</b><span>${Math.round(value)}%</span></div>
            <div class="dirbar ${systemTone(value)}"><i style="width:${value}%"></i></div>
            <p>${room.purpose} · <em>${fault ? `PRIORITY · ${fault.label}` : room.effect}</em></p>
          </div>`;
        }).join('')}</div>
      </section>`;
    }).join('');
  }

  renderSupplies() {
    const g = this.game;
    if (!this.el.supplyParts) return;
    const credits = g.jobBoard.credits;
    const local = g.atSupplyStore();
    if (this.el.supplyCash) this.el.supplyCash.textContent = `${credits.toLocaleString('en-US')} CR`;
    if (this.el.supplyRemote) {
      this.el.supplyRemote.classList.toggle('hidden', local);
      this.el.supplyRemote.innerHTML = local ? ''
        : '<span>REMOTE VIEW · PARTS ARE SOLD AT THE PROMENADE FIELD STORES</span>'
          + '<button class="btn supplybtn" type="button" data-supply-visit>ROUTE TO STORE</button>';
    }
    if (this.el.supplyGear) {
      const gear = [
        ['SCANNER', g.gear.scanner],
        ['TOOLKIT', g.gear.toolkit],
        ['MULTI-TOOL', g.gear.multitool],
        ['REPAIR DRONE', g.gear.drone],
      ];
      this.el.supplyGear.innerHTML = gear.map(([name, on]) =>
        `<span class="gearbadge${on ? ' on' : ''}">${name}</span>`).join('');
    }
    const market = g.market;
    const freight = market ? jobClock(market.freightIn) : '--:--';
    this.el.supplyParts.innerHTML = SUPPLY_ORDER.map((id) => {
      const p = PARTS[id];
      const count = g.partCount(id);
      const stock = market ? market.stock[id] || 0 : 1;
      const price = g.partPrice ? g.partPrice(id) : p.cost;
      const delta = Math.round(((price - p.cost) / p.cost) * 100);
      const demand = !!(market && market.demand[id]);
      const label = !local ? 'VISIT STORE'
        : stock <= 0 ? 'OUT OF STOCK'
          : credits < price ? `NEED ${price - credits} CR`
            : `BUY · ${price} CR`;
      const action = local ? `data-buy-part="${id}"` : 'data-supply-visit';
      const move = delta === 0 ? 'base' : delta > 0 ? 'up' : 'down';
      return `<article class="supplycard${stock ? '' : ' empty'}">
        <div class="supplytop"><b>${p.label}</b><span>${stock} IN STOCK</span></div>
        <p>${p.blurb}</p>
        <div class="supplymeta">
          <span class="supplyprice">${price} CR<em class="${move}">${delta === 0 ? 'BASE' : `${delta > 0 ? '+' : ''}${delta}%`}</em></span>
          ${demand ? '<i class="supplydemand">DEMAND</i>' : ''}
          <span class="supplykit">${count} in kit${stock ? '' : ` · freight ${freight}`}</span>
        </div>
        <button class="btn supplybtn" type="button" ${action}>${label}</button>
      </article>`;
    }).join('');
    if (this.el.supplyLog) {
      const entries = market ? market.log.slice(-4).reverse() : [];
      this.el.supplyLog.innerHTML = entries.length
        ? entries.map((e) => `<div class="supplylog ${e.tone}"><b>STORES</b><span>${e.text}</span></div>`).join('')
        : '<div class="supplylog"><b>STORES</b><span>No activity recorded this shift.</span></div>';
    }
    const labels = { engineering: 'ENGINEERING', medical: 'MEDICAL', security: 'SECURITY' };
    this.el.supplyTrust.innerHTML = ['engineering', 'medical', 'security'].map((id) => {
      const v = g.trust[id] || 0;
      const next = v >= 6 ? 'FIELD CERTIFIED' : v >= 3 ? 'NEXT PERK AT 6' : 'NEXT PERK AT 3';
      return `<div class="trustrow"><span>${labels[id]}</span><div class="trustbar"><i style="width:${Math.min(100, (v / 6) * 100)}%"></i></div><b>${v}</b><em>${next}</em></div>`;
    }).join('');
  }

  updateJobs() {
    const b = this.game.jobBoard;
    if (!b) return;
    if (this.el.credits) this.el.credits.textContent = b.credits.toLocaleString('en-US');
    const a = b.active;
    if (this.el.hudJob) {
      this.el.hudJob.classList.toggle('hidden', !a);
      if (a) {
        this.el.hudJobName.textContent = a.title;
        this.el.hudJobTime.textContent = jobClock(a.timeLeft);
        if (this.el.hudJobPart) {
          const part = PARTS[a.requiredPart];
          const missing = a.investigated && !this.game.hasPart(a.requiredPart);
          this.el.hudJobPart.textContent = !a.investigated
            ? 'SCAN'
            : part ? `${part.label.toUpperCase()} ×${this.game.partCount(a.requiredPart)}` : '';
          this.el.hudJobPart.classList.toggle('need', missing);
        }
      } else if (this.el.hudJobPart) {
        this.el.hudJobPart.textContent = '';
        this.el.hudJobPart.classList.remove('need');
      }
    }
    if (!this.boardOpen) return;
    if (this.el.jobCredits) this.el.jobCredits.textContent = b.credits.toLocaleString('en-US');
    if (this.el.jobNext) this.el.jobNext.textContent = `NEW POSTING IN ${jobClock(b.nextIn)}`;
    if (this.el.jobShift) this.el.jobShift.textContent = `SHIFT · ${this.game.nextObjective()}`;
    for (const el of this.el.jobList.querySelectorAll('[data-job-exp]')) {
      const job = b.available.find((j) => j.id === el.dataset.jobExp);
      if (job && !job.urgent) el.textContent = `EXPIRES ${jobClock(job.expiresIn)}`;
    }
    const at = this.el.jobActive.querySelector('[data-job-active-time]');
    if (at && a) at.textContent = jobClock(a.timeLeft);
  }

  updateOperations() {
    const o = this.game.operations;
    if (!o || !this.el.stationAlert) return;
    const values = SYSTEM_DEFS.map((s) => ({ ...s, value: o.systems[s.id] || 0 }));
    const worst = values.reduce((a, b) => (b.value < a.value ? b : a), values[0]);
    const fault = o.faults[0];
    let alert = fault
      ? `${fault.label} · ${ROOM_BY_ID[fault.room].name}`
      : worst.value < 35 ? `${worst.label} LOW · ${Math.round(worst.value)}%` : '';
    if (fault && fault.system === 'food') alert += ' · JOB BOARD (J)';
    else if (!fault && worst.id === 'food' && worst.value < 35) alert += ' · GALLEY MEAL (R)';
    this.el.stationAlert.classList.toggle('hidden', !alert);
    if (alert) this.el.stationAlertText.textContent = alert;
  }

  announce(text, tone = '') {
    if (!this.el.intercom) return;
    this.el.intercomText.textContent = text;
    this.el.intercom.className = `intercom ${tone}`.trim();
    this.el.intercom.classList.remove('hidden');
    clearTimeout(this.intercomTimer);
    this.intercomTimer = setTimeout(() => this.el.intercom.classList.add('hidden'), 4800);
  }

  fade(on) {
    if (this.el.fade) this.el.fade.classList.toggle('show', !!on);
  }

  bindSettings() {
    this.el.sens.addEventListener('input', () => {
      this.game.setSettings({ sens: Number(this.el.sens.value) });
    });
    this.el.modeStrafe.addEventListener('click', () => this.game.setSettings({ mode: 'strafe' }));
    this.el.modeTurn.addEventListener('click', () => this.game.setSettings({ mode: 'turn' }));
    this.el.invert.addEventListener('change', () => this.game.setSettings({ invertY: this.el.invert.checked }));
    this.el.mute.addEventListener('change', () => {
      this.game.audio.setMuted(this.el.mute.checked);
      this.el.mute.checked = !!this.game.audio?.muted;
    });
  }

  syncSettings() {
    const s = this.game.settings;
    if (!s) return;
    this.el.sens.value = s.sens.toFixed(2);
    this.el.sensVal.textContent = `${s.sens.toFixed(2)}×`;
    this.el.modeStrafe.classList.toggle('active', s.mode === 'strafe');
    this.el.modeTurn.classList.toggle('active', s.mode === 'turn');
    this.el.invert.checked = !!s.invertY;
    if (this.el.mute) this.el.mute.checked = !!this.game.audio?.muted;
    if (this.el.pauseAd) this.el.pauseAd.textContent = s.mode === 'turn' ? 'Turn left · right' : 'Strafe left · right';
  }

  buildCompass() {
    const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    this.ticks = [];
    for (let deg = 0; deg < 360; deg += 15) {
      const el = document.createElement('i');
      const major = deg % 45 === 0;
      el.className = major ? 'ctick major' : 'ctick';
      if (major) el.innerHTML = `<b>${labels[deg / 45]}</b>`;
      this.el.ticks.appendChild(el);
      this.ticks.push({ el, deg });
    }
    this.cmarkers = {};
    this.cglyph = {};
    const defs = [
      ['objective', 'm-objective', '◆'],
      ['rover', 'm-rover', '◇'],
      ['airlock', 'm-airlock', '◇'],
      ['recovery', 'm-recovery', ''],
    ];
    for (const [kind, cls, glyph] of defs) {
      const el = document.createElement('div');
      el.className = `cmarker ${cls}`;
      el.innerHTML = `<span class="glyph">${glyph}</span><span class="clabel"></span>`;
      this.el.markers.appendChild(el);
      this.cmarkers[kind] = el;
      this.cglyph[kind] = glyph;
    }
  }

  // The on-screen field slate: deck, next objective, money and energy, plus
  // what is actually posted on the deck the player is standing on. It is the
  // mouse entry point into every ops screen (the keys stay as shortcuts).
  updateSlate(goals) {
    const g = this.game;
    if (!this.el.slate) return;
    const area = AREAS[g.area];
    const deck = area ? area.short : 'EVA';
    if (this.el.slateDeck && this.el.slateDeck.textContent !== deck) this.el.slateDeck.textContent = deck;

    const next = (goals || []).find((o) => !o.done);
    const label = next ? next.label : 'ALL ASSIGNED WORK COMPLETE';
    if (label !== this.lastSlateObj && this.el.slateObjective) {
      this.lastSlateObj = label;
      const cut = label.indexOf(' · ');
      this.el.slateObjective.innerHTML = cut > 0
        ? `<em>${label.slice(0, cut)}</em> · ${label.slice(cut + 3)}`
        : label;
    }

    if (this.el.slateClock) this.el.slateClock.textContent = this.el.clock?.textContent || '';
    const credits = g.jobBoard ? g.jobBoard.credits : 0;
    if (this.el.slateCredits) this.el.slateCredits.textContent = `${credits} CR`;
    if (this.el.slateEnergy) this.el.slateEnergy.textContent = `NRG ${Math.round(g.life?.energy ?? 100)}`;

    if (this.el.slateHere) {
      const parts = [];
      const duties = g.career ? g.career.duties.filter((d) => d.area === g.area) : [];
      if (duties.length) parts.push(`${duties.filter((d) => !d.done).length}/${duties.length} DUTIES HERE`);
      if (g.area === 'circuit') parts.push('RACE BAY · TRACK [ ]');
      if (g.area === 'rec') parts.push('RANGE · TRAINING COURSE');
      const openJobs = (g.jobBoard?.available || []).filter((j) => j.area === g.area).length;
      if (openJobs) parts.push(`${openJobs} CONTRACT${openJobs > 1 ? 'S' : ''} HERE`);
      if (g.jobBoard?.active && g.jobBoard.active.area === g.area) parts.push('ACTIVE CONTRACT');
      // Every deck has a job even when nothing is posted on it today; name the
      // deck's own purpose instead of telling the player it is empty.
      if (!parts.length) {
        const role = String(area?.role || 'station deck').toUpperCase();
        parts.push(`NO WORK POSTED · ${role}`);
      }
      const here = parts.join(' · ');
      if (here !== this.lastSlateHere) {
        this.lastSlateHere = here;
        this.el.slateHere.textContent = here;
      }
    }
  }

  setPhase(text) {
    this.el.phase.textContent = text;
  }

  setTheme(theme) {
    if (!theme) return;
    if (this.el.orbit) this.el.orbit.textContent = theme.name;
    document.body.dataset.orbit = theme.id;
  }

  setLocked(on) {
    this.locked = on;
    document.body.classList.toggle('locked', on);
  }

  update() {
    const g = this.game;
    const mins = Math.floor(g.clockMinutes) % 1440;
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');
    this.el.clock.textContent = `${hh}:${mm}`;

    // Career day clock. The only countdown is the separate emergency card.
    if (g.career) {
      const c = g.career;
      const ratio = Math.min(1, c.elapsed / c.daySeconds);
      const mins = Math.floor(6 * 60 + ratio * 12 * 60);
      const hh = String(Math.floor(mins / 60) % 24).padStart(2, '0');
      const mm = String(mins % 60).padStart(2, '0');
      this.el.timer.textContent = `DAY ${c.day} · ${hh}:${mm}`;
      this.el.timer.classList.remove('warn', 'crit');
      this.el.timerbar.style.width = `${ratio * 100}%`;
      this.el.timerbar.classList.remove('crit');
      this.renderCareerMeta();
      if (this.el.directivesBlock) this.el.directivesBlock.classList.add('hidden');
      const em = c.emergency && !c.emergency.resolved ? c.emergency : null;
      if (this.el.emergency) this.el.emergency.classList.toggle('hidden', !em);
      if (em) {
        if (this.el.emergencyTitle) this.el.emergencyTitle.textContent = em.title;
        if (this.el.emergencyTime) this.el.emergencyTime.textContent = jobClock(em.timeLeft);
      }
    } else {
      const left = Math.max(0, g.mission.timeLeft);
      const tm = Math.floor(left / 60);
      const ts = Math.floor(left % 60);
      this.el.timer.textContent = `${String(tm).padStart(2, '0')}:${String(ts).padStart(2, '0')}`;
      this.el.timer.classList.toggle('warn', left < 100 && left >= 40);
      this.el.timer.classList.toggle('crit', left < 40);
      this.el.timerbar.style.width = `${(left / (g.mission.limit || 360)) * 100}%`;
      this.el.timerbar.classList.toggle('crit', left < 40);
      if (this.el.emergency) this.el.emergency.classList.add('hidden');
      if (this.el.directivesBlock) this.el.directivesBlock.classList.remove('hidden');
    }

    // power pips
    const sections = g.scene.states.sections;
    for (let i = 0; i < 3; i++) this.pips[i].classList.toggle('on', !!sections[i]);

    // objectives
    const goals = g.objectives();
    const key = goals.map((o) => `${o.done ? 1 : 0}${o.active ? 1 : 0}${o.label}`).join('|');
    if (key !== this.lastGoal) {
      this.lastGoal = key;
      this.el.goals.innerHTML = goals.map((o, i) => `<li class="${o.done ? 'done' : o.active ? 'active' : ''}">
        <span class="num">${o.done ? '&#10003;' : i + 1}</span><span>${o.label}</span></li>`).join('');
    }

    // standing orders for this rotation
    const dirs = g.directives || [];
    const dkey = dirs.map((d) => `${d.ok ? 1 : 0}${d.label}`).join('|');
    if (dkey !== this.lastDirs) {
      this.lastDirs = dkey;
      this.el.dirCount.textContent = `${dirs.filter((d) => d.ok).length}/${dirs.length}`;
      this.el.directives.innerHTML = dirs.map((d) =>
        `<li class="${d.ok ? '' : 'lost'}"><span>${d.ok ? '&#10003;' : '&#10007;'}</span>${d.label}</li>`).join('');
    }

    // prompt
    const f = g.focus;
    const label = f ? f.label : '';
    const band = f && g.isCleanAct(f) ? g.cleanBand() : null;
    if (this.el.promptBand) {
      this.el.promptBand.classList.toggle('hidden', !band);
      if (band) {
        this.el.promptBand.style.left = `${band.min * 100}%`;
        this.el.promptBand.style.width = `${band.width * 100}%`;
      }
    }
    const promptKey = f ? `${label}|${f.enabled ? 1 : 0}|${f.hold || 0}` : '';
    if (promptKey !== this.lastPrompt) {
      this.lastPrompt = promptKey;
      if (f) {
        this.el.promptText.textContent = label;
        this.el.prompt.classList.toggle('disabled', !f.enabled);
        this.el.prompt.classList.remove('hidden');
      } else {
        this.el.prompt.classList.add('hidden');
      }
    }
    if (f && f.hold > 0) {
      const pct = Math.min(1, g.holdT / f.hold);
      this.el.promptBar.style.width = `${pct * 100}%`;
      this.el.promptBar.parentElement.classList.toggle('filling', pct > 0.01);
      this.el.prompt.classList.toggle('clean', !!band && pct >= band.min && pct <= band.max);
    } else if (this.el.promptBar) {
      this.el.promptBar.style.width = '0%';
      this.el.promptBar.parentElement.classList.remove('filling');
      this.el.prompt.classList.remove('clean');
    }

    // comms
    if (this.lastFeed !== g.feedVersion) {
      this.lastFeed = g.feedVersion;
      this.el.feed.innerHTML = g.feed.map((f2, i) =>
        `<li class="${f2.tone}" style="opacity:${1 - i * 0.16}"><b>${f2.who}</b>${f2.text}</li>`).join('');
    }

    // speed
    const inVehicle = g.player.inVehicle;
    const vehicle = g.vehicle();
    this.el.speed.textContent = inVehicle ? `${Math.round(Math.abs(vehicle.speed) * 3.6)} KM/H` : '';
    this.el.speed.classList.toggle('on', inVehicle);

    this.updateVitals(g);
    this.updateCompass(g);
    this.updateJobs();
    this.updateLife(g.life);
    this.updateRange(g.range);
    this.updateEVA(g.eva);
    this.updateSlate(goals);
    this.updateOperations();
    this.renderStation();
    this.renderShiftOrderHud();

    const showHint = g.started && !this.locked && !g.paused && !this.modalOpen && !this.boardOpen
      && !this.wardrobeOpen && !this.dayReviewOpen && !g.player.inVehicle;
    this.el.lockhint.classList.toggle('hidden', !showHint);
  }

  updateVitals(g) {
    const hp = Math.max(0, Math.round(g.state.health));
    const sp = Math.max(0, Math.round(g.state.suit));
    this.el.healthVal.textContent = String(hp);
    this.el.suitVal.textContent = String(sp);
    this.el.healthBar.style.width = `${hp}%`;
    this.el.suitBar.style.width = `${sp}%`;
    this.el.vitalHealth.classList.toggle('warn', hp <= 50 && hp > 28);
    this.el.vitalHealth.classList.toggle('crit', hp <= 28);
    this.el.vitalSuit.classList.toggle('warn', sp <= 45 && sp > 25);
    this.el.vitalSuit.classList.toggle('crit', sp <= 25);

    // A vehicle's hull takes the hit, so the alarm belongs to the suit walk.
    const hz = g.player.inVehicle ? null : g.scene.hazardAt(g.player.x, g.player.z, g.player.y);
    this.el.vitals.classList.toggle('alarm', !!hz);
    this.el.vitalState.textContent = hz
      ? `HAZARD · ${hz.label.toUpperCase()}`
      : hp <= 28 ? 'VITALS CRITICAL'
      : sp <= 25 ? 'SUIT POWER LOW'
      : 'SUIT NOMINAL';
    this.el.vitalState.classList.toggle('danger', !!hz || hp <= 28);
    this.updateRecovery(g, hp, sp);

    const carry = g.state.cell ? 'COOLANT CELL' : g.state.carrying ? 'SEALANT CANISTER' : '';
    if (this.el.carry) {
      this.el.carry.textContent = carry ? `CARRY · ${carry}` : '';
      this.el.carry.classList.toggle('on', !!carry);
    }

    const pulse = hp > 0 && hp <= 28 ? 0.12 + Math.sin(performance.now() / 240) * 0.05 : 0;
    this.el.hurt.style.opacity = String(Math.min(0.92, g.hurt * 0.85 + pulse));
  }

  // Low vitals name the nearest matching station and the way to it. The
  // reading has to sink to 32 before a route appears and climb back past 45
  // before it clears, so a value resting on the threshold cannot strobe.
  updateRecovery(g, hp, sp) {
    this.routeSuit = sp <= 32 || (this.routeSuit && sp < 45);
    this.routeHealth = hp <= 32 || (this.routeHealth && hp < 45);
    const names = { suit: 'SUIT CHARGER', health: 'HEALTH STATION' };
    const rows = { suit: this.el.routeSuit, health: this.el.routeHealth };
    for (const kind of ['suit', 'health']) {
      const el = rows[kind];
      if (!el) continue;
      const on = kind === 'suit' ? this.routeSuit : this.routeHealth;
      if (!on || !g.started || g.dying > 0) {
        el.classList.remove('on');
        continue;
      }
      const r = g.nearestStation(kind);
      if (!r) {
        el.classList.remove('on');
        continue;
      }
      let text;
      if (!r.sameArea) text = `${names[kind]} · LIFT → ${AREAS[r.area].short}`;
      else if (r.dist < 2.5) text = `${names[kind]} · HERE`;
      else text = `${names[kind]} · ${Math.round(r.dist)} M ${g.bearingTo(r.def.x, r.def.z).card}`;
      if (r.dry) text += ' · DRY';
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle('dry', r.dry);
      el.classList.add('on');
    }
  }

  chapter(kicker, title, sub) {
    this.el.chapterKicker.textContent = kicker;
    this.el.chapterTitle.textContent = title;
    this.el.chapterSub.textContent = sub;
    this.el.chapter.classList.remove('show');
    void this.el.chapter.offsetWidth;
    this.el.chapter.classList.add('show');
    clearTimeout(this.chapterTimer);
    this.chapterTimer = setTimeout(() => this.el.chapter.classList.remove('show'), 4200);
  }

  suitLine(text) {
    this.el.suitline.textContent = text;
    this.el.suitline.classList.add('show');
    clearTimeout(this.suitTimer);
    this.suitTimer = setTimeout(() => this.el.suitline.classList.remove('show'), 3400);
  }

  suitFailure(on) {
    this.el.failure.classList.toggle('show', on);
  }

  updateCompass(g) {
    const facing = (((g.look.yaw * 180) / Math.PI) % 360 + 360) % 360;
    for (const t of this.ticks) {
      const rel = (((t.deg - facing + 540) % 360) - 180);
      if (Math.abs(rel) > RANGE + 8) {
        t.el.style.display = 'none';
        continue;
      }
      t.el.style.display = '';
      t.el.style.left = `${50 + (rel / RANGE) * 50}%`;
    }

    const marks = g.markers();
    const p = g.player;
    for (const kind of ['objective', 'recovery', 'rover', 'airlock']) {
      const el = this.cmarkers[kind];
      const m = marks.find((x) => x.kind === kind);
      if (!m) {
        el.style.display = 'none';
        continue;
      }
      const dx = m.x - p.x;
      const dz = m.z - p.z;
      const dist = Math.hypot(dx, dz);
      const bearing = ((Math.atan2(dx, dz) * 180) / Math.PI + 360) % 360;
      const rel = ((bearing - facing + 540) % 360) - 180;
      // Past the visible arc the marker parks on the near edge as a chevron:
      // the marker comes back into the arc as soon as the player turns, so the
      // only number worth carrying is the distance.
      const edge = Math.abs(rel) > RANGE;
      el.style.display = 'flex';
      el.classList.toggle('edge', edge);
      el.style.left = edge ? (rel < 0 ? '6%' : '94%') : `${50 + (rel / RANGE) * 50}%`;
      el.querySelector('.glyph').textContent = edge
        ? (rel < 0 ? '◀' : '▶')
        : (m.glyph || this.cglyph[kind]);
      el.querySelector('.clabel').textContent = `${Math.round(dist)}m`;
    }

    if (g.waypoint) {
      const dist = Math.hypot(g.waypoint.x - p.x, g.waypoint.z - p.z);
      this.el.wpName.textContent = g.waypoint.name;
      this.el.wpDist.textContent = `${Math.round(dist)} M`;
      if (this.el.route) this.el.route.textContent = `ROUTE · ${Math.round(dist)} M`;
      if (this.el.routeVia) {
        this.el.routeVia.textContent = g.waypoint.via
          ? `VIA LIFT → ${AREAS[g.waypoint.via].short}`
          : (g.waypoint.baseY || 0) > 0.5 ? 'VIA LADDER' : 'GUIDE ARROW';
      }
    } else {
      this.el.wpName.textContent = g.mission.status === 'done' ? 'SHIFT COMPLETE' : 'NO ACTIVE TASK';
      this.el.wpDist.textContent = '';
      if (this.el.route) this.el.route.textContent = '';
      if (this.el.routeVia) this.el.routeVia.textContent = '';
    }
  }

  toast(text, tone = '') {
    this.el.toast.textContent = text;
    this.el.toast.className = `toast ${tone} hidden`;
    // force a frame so the animation restarts
    void this.el.toast.offsetWidth;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.el.toast.classList.add('hidden'), 3000);
  }

  showPause(on) {
    this.el.pause.classList.toggle('hidden', !on);
    if (on) {
      const g = this.game;
      this.el.pauseNext.textContent = g.nextObjective();
      if (g.career) {
        const c = g.career;
        const ratio = Math.min(1, c.elapsed / c.daySeconds);
        const mins = Math.floor(6 * 60 + ratio * 12 * 60);
        if (this.el.pauseTimeLabel) this.el.pauseTimeLabel.textContent = 'DAY CLOCK';
        this.el.pauseTime.textContent = `DAY ${c.day} · ${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
      } else {
        const left = Math.max(0, g.mission.timeLeft);
        if (this.el.pauseTimeLabel) this.el.pauseTimeLabel.textContent = 'WINDOW LEFT';
        this.el.pauseTime.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      }
      this.setLocked(false);
    }
  }

  showShiftEnd(r) {
    const g = this.game;
    const mm = Math.floor(r.used / 60);
    const ss = Math.floor(r.used % 60);
    const leftM = Math.floor(r.left / 60);
    const leftS = Math.floor(r.left % 60);
    this.el.modalKicker.textContent = r.ok
      ? `SHIFT COMPLETE · RATING ${r.rating}${r.bonus ? ' · ORDERS HELD' : ''}`
      : 'SHIFT FAILED · WINDOW LOST';
    this.el.modalTitle.textContent = r.ok ? 'STATION SECURE' : 'THE TUG HAS DEPARTED';
    const base = r.ok
      ? 'Every job on this rotation is closed out: the contracted systems are green across the decks, the airlock ' +
        'is open and Voss has the line. The tug is coming alongside.'
      : 'The docking window closed before the contracted work was finished. Read the objective board, follow the ' +
        'guide arrow above your helmet, use the ladders for the gantry and the transit lift when the next job is on another deck.';
    const dirs = r.directives || [];
    const dirLines = dirs.length
      ? `<div class="dirresult"><b>STANDING ORDERS ${dirs.filter((d) => d.ok).length}/${dirs.length}</b>${
        dirs.map((d) => `<span class="${d.ok ? 'ok' : 'bad'}">${d.ok ? '&#10003;' : '&#10007;'} ${d.label}</span>`).join('')
      }${r.bonus ? '<em>All orders held · rating lifted one tier.</em>' : ''}</div>`
      : '';
    this.el.modalText.innerHTML = base + dirLines;
    this.el.modalStats.innerHTML = `
      <div class="stat"><b>${mm}:${String(ss).padStart(2, '0')}</b><span>SHIFT TIME</span></div>
      <div class="stat"><b>${leftM}:${String(leftS).padStart(2, '0')}</b><span>TIME LEFT</span></div>
      <div class="stat"><b>${Math.round(r.walked)} m</b><span>DISTANCE</span></div>
      <div class="stat rating rating-${r.ok ? String(r.rating).toLowerCase() : 'x'}"><b>${r.ok ? r.rating : '—'}</b><span>RATING</span></div>`;
    this.el.modalRetry.textContent = r.ok ? 'REPLAY SHIFT' : 'TRY AGAIN';
    this.el.modalOk.classList.toggle('hidden', !r.ok);
    this.el.modal.classList.remove('hidden');
    this.modalOpen = true;
    document.exitPointerLock?.();
    this.setLocked(false);
    if (!r.ok) g.paused = false;
  }

  closeModal() {
    this.el.modal.classList.add('hidden');
    this.modalOpen = false;
    this.game.requestLock();
  }
}
