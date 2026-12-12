// Deck 7 of Helix Station: geometry, lighting and the view outside.

import * as THREE from '../vendor/three.module.js';
import { deckTexture, hullTexture, screenTexture, planetTexture, glowTexture } from './textures.js';
import {
  DECK, MODULES, BREAKERS, CRATES, BENCHES, PLANTERS, CONSOLE, SUPPLY_STORE, WARDROBE, AIRLOCK,
  LEAK, WORKBENCH, CART, COMMS, CLAMP, GANTRY, CHARGERS, HAZARDS, INCIDENT,
  AREAS, areaOf, CARGO_STACKS, CARGO_CRANE, CORE_HOUSING, CORE_PYLONS, CORE_PIPES,
  CELL_BENCH, AREA_PROPS, REC_PROPS, CIRCUIT_PROPS,
} from './world.js';
import { EVA_PREP, EVA_SITES } from './eva.js';
import { RACE_TRACKS, REC_RANGE, TRAINING_GATES } from './racing.js';
import { THEMES } from './contracts.js';

const MAT = {};
const DECK_W = DECK.maxX - DECK.minX;
const DECK_CX = (DECK.minX + DECK.maxX) / 2;
const SECTION_W = DECK_W / 3;

function box(w, h, d, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  return m;
}

function chevronTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 96);
  g.strokeStyle = 'rgba(170,248,255,1)';
  g.lineWidth = 14;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(26, 72);
  g.lineTo(64, 26);
  g.lineTo(102, 72);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function labelTexture(title, sub) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#101820';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = 'rgba(120,190,210,0.5)';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 504, 120);
  g.fillStyle = '#dceaf2';
  g.font = 'bold 40px Segoe UI, Arial, sans-serif';
  g.fillText(title, 24, 62);
  g.fillStyle = '#5fa9bd';
  g.font = '22px ui-monospace, Consolas, monospace';
  g.fillText(sub, 24, 98);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Station3D {
  constructor(game, canvas, plan = null) {
    this.game = game;
    this.canvas = canvas;
    this.plan = plan;
    this.taskProps = new Map();
    // A small set of local set pieces (pumps, dish, printer arms) breathe so
    // the new service decks do not feel like static prop rooms.
    this.sceneryAnim = [];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.7;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x02060c);
    this.camera = new THREE.PerspectiveCamera(64, 1, 0.08, 6000);
    this.camera.position.set(-28, 2.4, 4);

    this.clock = 0;
    this.states = { aux: false, sections: [false, false, false], airlock: false };
    this.doorOpen = 0;
    this.area = 'promenade';
    this.lifts = {};
    this.moduleDoors = {};
    // All decks exist up front, stacked in the same local space. Only the
    // active one is visible, so fixtures built during the promenade pass can
    // still register themselves on their own deck.
    this.areas = {
      arrivals: new THREE.Group(),
      environment: new THREE.Group(),
      fabrication: new THREE.Group(),
      promenade: new THREE.Group(),
      cargo: new THREE.Group(),
      core: new THREE.Group(),
      engineering: new THREE.Group(),
      hangar: new THREE.Group(),
      habitat: new THREE.Group(),
      arboretum: new THREE.Group(),
      command: new THREE.Group(),
      circuit: new THREE.Group(),
      rec: new THREE.Group(),
      observation: new THREE.Group(),
      exterior: new THREE.Group(),
    };
    this.raceSets = {};
    for (const [k, g] of Object.entries(this.areas)) g.name = k;
    this.areas.promenade.name = 'promenade';
    this.root = this.areas.promenade;
    for (const g of Object.values(this.areas)) this.scene.add(g);

    this.buildSpace();
    this.buildDeck();
    this.buildArrivals();
    this.buildEnvironment();
    this.buildFabrication();
    this.buildCargo();
    this.buildCore();
    this.buildEngineering();
    this.buildHangar();
    this.buildHabitat();
    this.buildArboretum();
    this.buildCommand();
    this.buildCircuit();
    this.buildRec();
    this.buildObservation();
    this.buildExterior();
    this.buildRaceGates();
    this.buildLights();
    this.buildRoute();
    this.buildGuideArrow();
    this.buildFocusRing();
    if (this.plan) {
      this.buildTaskProps(this.plan.props || []);
      this.buildObstacles(this.plan.obstacles || []);
      this.applyTheme(this.plan.theme || THEMES[0]);
    }
    this.setArea(this.plan ? this.plan.startArea : 'promenade');
    this.resize();
  }

  // ---------- lighting ----------
  buildLights() {
    this.ambient = new THREE.AmbientLight(0x8398ac, 2.2);
    this.scene.add(this.ambient);

    this.hemi = new THREE.HemisphereLight(0x6d90ad, 0x3a434b, 2.1);
    this.scene.add(this.hemi);

    // The star, raking in through the window wall.
    this.sun = new THREE.DirectionalLight(0xfff0dc, 3.4);
    this.sun.position.set(26, 34, 46);
    this.sun.target.position.set(-4, 0, -4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const s = this.sun.shadow.camera;
    s.left = -58;
    s.right = 58;
    s.top = 40;
    s.bottom = -40;
    s.near = 1;
    s.far = 170;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // Cool bounce from the planet below.
    this.planetLight = new THREE.DirectionalLight(0x5f93c8, 1.1);
    this.planetLight.position.set(-20, -18, 30);
    this.scene.add(this.planetLight);

    // Emergency work lights: always on, soft pools down the promenade. The
    // fittings are visible so the pools read as lamps, not a global fill.
    this.workLights = [];
    for (const x of [-38, 0, 38]) {
      const l = new THREE.PointLight(0xffc79a, 20, 40, 1.8);
      l.position.set(x, 6.0, 2.4);
      this.workLights.push(l);
      this.root.add(l);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x1c2228, emissive: 0xffcb92, emissiveIntensity: 1.25, roughness: 0.5,
      });
      this.root.add(box(2.4, 0.16, 0.5, mat, x, 7.0, 2.4));
      this.root.add(box(2.6, 0.05, 0.66, MAT.metal, x, 7.1, 2.4));
    }

    // Practicals: two per deck section, dead until the breaker is reset.
    this.sectionLights = [];
    this.sectionLightIndex = [0, 1, 2];
    for (let i = 0; i < 3; i++) {
      const pair = [];
      const cx = DECK.minX + (i + 0.5) * SECTION_W;
      for (const dx of [-8.5, 8.5]) {
        const l = new THREE.PointLight(0xdcefff, 0, 46, 2);
        l.position.set(cx + dx, 6.9, 0);
        this.root.add(l);
        pair.push(this.sectionLights.length);
        this.sectionLights.push(l);
      }
      this.sectionLightIndex[i] = pair;
    }
    this.consoleGlow = new THREE.PointLight(0x5fd6e8, 0, 10, 2);
    this.consoleGlow.position.set(CONSOLE.x - 0.4, 1.7, CONSOLE.z + 0.6);
    this.root.add(this.consoleGlow);

    // Warm sconces on the module wall: emissive fittings with a little spill,
    // so the bulkhead has shape instead of going black between lamps.
    this.sconceMat = new THREE.MeshStandardMaterial({
      color: 0x1b2127, emissive: 0xffcf94, emissiveIntensity: 1.35, roughness: 0.5,
    });
    for (const x of [-34, -19, 9, 25, 39]) {
      this.root.add(box(1.5, 0.14, 0.26, this.sconceMat, x, 5.15, DECK.minZ + 0.66));
      this.root.add(box(1.7, 0.07, 0.32, MAT.metal, x, 5.26, DECK.minZ + 0.6));
    }
    for (const x of [-27, 17]) {
      const wash = new THREE.PointLight(0xffd7a8, 4.5, 20, 2);
      wash.position.set(x, 4.4, DECK.minZ + 2.4);
      this.root.add(wash);
    }

    // Ceiling coves: always faintly lit, so the roof reads as structure
    // instead of a black band above the practicals.
    const coveMat = new THREE.MeshStandardMaterial({
      color: 0x161c22, emissive: 0x8fb6d0, emissiveIntensity: 0.85, roughness: 0.6,
    });
    for (let x = DECK.minX + 5; x < DECK.maxX; x += 10) {
      for (const z of [-7.4, 7.4]) {
        this.root.add(box(4.6, 0.07, 0.2, coveMat, x, 7.54, z));
      }
    }
  }

  // Swap decks. Only the active hull is rendered, and the star is dimmed for
  // the enclosed decks so the lights inside do the work.
  setArea(id) {
    const def = areaOf(id);
    this.area = id;
    for (const [k, g] of Object.entries(this.areas)) g.visible = k === id;

    const base = this.theme ? this.theme.sunIntensity : 3.4;
    this.sun.intensity = base * (def.sun === undefined ? 1 : def.sun);
    this.planetLight.intensity = id === 'promenade' || id === 'exterior' || id === 'observation' ? 1.1 : 0.3;
    this.areaAmbient = (this.baseAmbient || 2.2) * (def.ambient || 1);
    this.ambient.intensity = this.areaAmbient;
    this.hemi.intensity = 2.1;

    if (this.routeChevrons) this.setRoute(null);
    if (this.focusRing) this.focusRing.visible = false;
    if (this.waypoint) this.waypoint.visible = false;
    if (this.waypointFloor) this.waypointFloor.visible = false;
    if (this.lifts[id]) this.lifts[id].flash = 1.4;
  }

  // ---------- space ----------
  buildSpace() {
    // stars
    const N = 3000;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * Math.PI * 2;
      const v = Math.acos(2 * Math.random() - 1);
      const r = 2400 + Math.random() * 900;
      pos[i * 3] = Math.sin(v) * Math.cos(u) * r;
      pos[i * 3 + 1] = Math.cos(v) * r;
      pos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * r;
      const t = 0.55 + Math.random() * 0.45;
      col[i * 3] = t;
      col[i * 3 + 1] = t;
      col[i * 3 + 2] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 3.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false,
    }));
    this.scene.add(this.stars);

    // the planet: huge, low, turning slowly
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(820, 64, 40),
      new THREE.MeshStandardMaterial({ map: planetTexture(), roughness: 1, metalness: 0, emissive: 0x0a1622, emissiveIntensity: 0.35 }),
    );
    planet.position.set(70, -760, 980);
    this.planet = planet;
    this.scene.add(planet);

    // atmosphere rim
    const atmoMat = new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { glow: { value: new THREE.Color(0x4f9fd8) } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 glow; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.6); gl_FragColor = vec4(glow * f * 0.9, f * 0.55); }',
    });
    this.atmoMat = atmoMat;
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(852, 48, 32), atmoMat);
    atmo.position.copy(planet.position);
    this.scene.add(atmo);

    // the star itself
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(255,250,235,1)', 'rgba(255,220,170,0)'),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: 0xfff4e2,
      opacity: 0.95,
    }));
    sunSprite.position.set(900, 620, 2100);
    sunSprite.scale.setScalar(320);
    this.scene.add(sunSprite);

    // a neighbour: slow orbital ring, far off
    const ringGroup = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x6b7883, roughness: 0.75, metalness: 0.5 });
    const torus = new THREE.Mesh(new THREE.TorusGeometry(120, 7, 12, 48), hullMat);
    torus.rotation.x = Math.PI / 2.35;
    ringGroup.add(torus);
    const truss = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 250, 8), hullMat);
    truss.rotation.z = Math.PI / 2.35;
    ringGroup.add(truss);
    for (let i = 0; i < 10; i++) {
      const w = new THREE.Mesh(new THREE.SphereGeometry(1.4, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
      const a = (i / 10) * Math.PI * 2;
      w.position.set(Math.cos(a) * 120, Math.sin(a) * 47, Math.sin(a) * 111);
      ringGroup.add(w);
    }
    ringGroup.position.set(-380, 170, 1150);
    this.ringGroup = ringGroup;
    this.scene.add(ringGroup);

    // a tug parked off the airlock (only seen once the door opens)
    const tug = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 9, 14), hullMat);
    body.rotation.z = Math.PI / 2;
    tug.add(body);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), hullMat);
    nose.rotation.z = -Math.PI / 2;
    nose.position.x = 4.5;
    tug.add(nose);
    for (const s of [-1, 1]) {
      const wing = box(3.2, 0.4, 5.4, hullMat, -1.6, 0, s * 3.4);
      tug.add(wing);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff6a4a }));
    lamp.position.set(3.4, 1.6, 1.4);
    tug.add(lamp);
    tug.position.set(-64, 2.7, 3);
    tug.rotation.y = 0.35;
    this.tug = tug;
    this.scene.add(tug);

    this.buildExteriorExtras();
  }

  // ---------- the deck ----------
  buildDeck() {
    const rnd = this.renderer;
    const floorTex = deckTexture(18, 6);
    floorTex.anisotropy = rnd.capabilities.getMaxAnisotropy();
    MAT.floor = new THREE.MeshStandardMaterial({ map: floorTex, color: 0xffffff, roughness: 0.66, metalness: 0.2 });
    MAT.hull = new THREE.MeshStandardMaterial({ map: hullTexture(9, 2), color: 0xe8eef3, roughness: 0.7, metalness: 0.3 });
    MAT.hullDark = new THREE.MeshStandardMaterial({ map: hullTexture(4, 1), color: 0xb6c0c9, roughness: 0.8, metalness: 0.3 });
    // Metal without an environment map goes black at high metalness. Keep the
    // roughness/metal balance plausible but low enough to catch practicals.
    MAT.metal = new THREE.MeshStandardMaterial({ color: 0x5d6873, roughness: 0.48, metalness: 0.4 });
    MAT.metalLight = new THREE.MeshStandardMaterial({ color: 0x96a2ac, roughness: 0.44, metalness: 0.35 });
    MAT.rubber = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.95 });
    MAT.paint = new THREE.MeshStandardMaterial({ color: 0xd8b13c, roughness: 0.7 });
    MAT.glass = new THREE.MeshStandardMaterial({
      color: 0x8fc6e8, transparent: true, opacity: 0.09, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide,
    });
    MAT.crate = new THREE.MeshStandardMaterial({ color: 0x6d6355, roughness: 0.85, metalness: 0.15 });
    MAT.green = new THREE.MeshStandardMaterial({ color: 0x4a7a4a, roughness: 0.9 });
    MAT.screen = new THREE.MeshStandardMaterial({
      map: screenTexture('ops'), emissiveMap: screenTexture('ops'), emissive: 0x9fe8ff, emissiveIntensity: 0.9, roughness: 0.4,
    });
    MAT.stripOff = new THREE.MeshStandardMaterial({ color: 0x20262c, emissive: 0x1b2228, emissiveIntensity: 0.6 });
    MAT.stripOn = new THREE.MeshStandardMaterial({ color: 0xdfefff, emissive: 0xbfe6ff, emissiveIntensity: 3.2 });

    const root = this.root;
    this.areas.promenade = root;

    // floor + ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(DECK_W, 24), MAT.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.x = DECK_CX;
    floor.receiveShadow = true;
    root.add(floor);

    const ceil = box(DECK_W, 0.5, 24, MAT.hullDark, DECK_CX, DECK.height + 0.25, 0);
    ceil.castShadow = true;
    ceil.receiveShadow = true;
    root.add(ceil);

    // ceiling beams and cable trays
    for (let x = DECK.minX + 3; x <= DECK.maxX - 3; x += 6) {
      const beam = box(0.4, 0.55, 24, MAT.metal, x, 7.6, 0);
      root.add(beam);
    }
    for (const z of [-8.6, -3, 2.6, 8.2]) {
      const tray = box(DECK_W, 0.16, 0.7, MAT.metal, DECK_CX, 7.35, z);
      root.add(tray);
    }

    this.buildWindowWall(root);
    this.buildModuleWall(root);
    this.buildEnds(root);
    this.buildFloorMarks(root);
    // Zone boards over the module wall. The promenade runs 92 m, so the three
    // working ends each get a name above the shopfront doors. Keep the shops
    // and ops boards clear of the 2.2 m wall vents at x=20 and x=32; the vent
    // fronts sit in front of the sign plane and hide the left edge of a title.
    this.sectionSign(root, 'DOCKING & EVA', 'AIRLOCK · CLAMP · SUIT PREP', -33, 5.55, DECK.minZ + 0.28, 0);
    this.sectionSign(root, 'CENTRAL HUB', 'SPINE · COMMONS · TRANSIT', 3, 5.55, DECK.minZ + 0.28, 0);
    this.sectionSign(root, 'SHOPS & SERVICES', 'STORES · CREW LOCKER · PARTS', 23.5, 5.55, DECK.minZ + 0.28, 0);
    this.sectionSign(root, 'OPS & COMMS', 'CONSOLE · MAST RELAY · WATCH', 36, 5.55, DECK.minZ + 0.28, 0);
    // Corridor blades: the promenade is one open hall, so these name the two
    // ends of the walk and turn the central spine into a readable route.
    this.hangingSign(root, [
      [Math.PI / 2, 'CENTRAL HUB ←', 'DOCKING · SHUTTLE · CLAMP'],
      [-Math.PI / 2, 'SHOPS & STORES →', 'FIELD STORES · CREW LOCKER'],
    ], 14, 4.2);
    this.hangingSign(root, [
      [Math.PI / 2, 'DOCKING & EVA ←', 'AIRLOCK · CLAMP · SUIT PREP'],
      [-Math.PI / 2, 'CENTRAL HUB →', 'SHOPS · PROMENADE SPINE'],
    ], -4, 4.2);
    this.buildProps(root);
    this.buildConsole(root);
    this.buildSupplyStore(root);
    this.buildWardrobe(root);
    this.buildEVAPrep(root);
    this.buildBreakers(root);
    this.buildLightsStrips(root);
    this.buildDressing(root);
    this.buildComms(root);
    this.buildClamp(root);
    this.buildGantry(root);
    this.buildLiftAlcove(root, 'promenade');
    this.buildLiftAlcove(root, 'promenade', AREAS.promenade.liftB, 'promenadeB');
    this.buildDrone(root);
    this.buildSteam(root);
    this.buildSuitStations(root);
    this.buildHazards(root);
    this.buildIncident();
  }

  // ---------- deck 6: cargo dock ----------
  buildCargo() {
    const B = AREAS.cargo;
    const g = this.areas.cargo;
    const W = B.maxX - B.minX;
    const D = B.maxZ - B.minZ;

    const wallMat = new THREE.MeshStandardMaterial({ map: hullTexture(10, 2), color: 0xc4b8a4, roughness: 0.82, metalness: 0.2 });
    const floorMat = new THREE.MeshStandardMaterial({ map: deckTexture(14, 8), color: 0xc8bfb2, roughness: 0.7, metalness: 0.24 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x87919a, roughness: 0.5, metalness: 0.38 });
    const amber = new THREE.MeshStandardMaterial({ color: 0x1c1206, emissive: 0xffb45a, emissiveIntensity: 1.1, roughness: 0.5 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x7b6a50, roughness: 0.86, metalness: 0.14 });
    const hazard = new THREE.MeshStandardMaterial({ color: 0x241a06, emissive: 0xe8b04b, emissiveIntensity: 0.75, roughness: 0.6 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    g.add(floor);

    const ceil = box(W, 0.5, D, MAT.hullDark, 0, B.height + 0.25, 0);
    ceil.receiveShadow = true;
    g.add(ceil);

    // perimeter bulkheads
    g.add(box(W, B.height, 0.5, wallMat, 0, B.height / 2, B.minZ + 0.25));
    g.add(box(W, B.height, 0.5, wallMat, 0, B.height / 2, B.maxZ - 0.25));
    g.add(box(0.5, B.height, D, wallMat, B.minX + 0.25, B.height / 2, 0));
    g.add(box(0.5, B.height, D, wallMat, B.maxX - 0.25, B.height / 2, 0));

    // frames, ceiling beams and the hanging floods
    for (let x = B.minX + 5; x < B.maxX - 2; x += 7) {
      g.add(box(0.34, B.height, 0.42, MAT.metal, x, B.height / 2, B.minZ + 0.5));
      g.add(box(0.34, B.height, 0.42, MAT.metal, x, B.height / 2, B.maxZ - 0.5));
    }
    for (let x = B.minX + 4.5; x <= B.maxX - 4; x += 8) {
      g.add(box(0.34, 0.46, D - 1.2, MAT.metal, x, B.height - 0.45, 0));
      for (const z of [-9, 0, 9]) {
        g.add(box(2.4, 0.22, 0.46, MAT.metal, x, B.height - 0.82, z));
        g.add(box(2.1, 0.06, 0.32, amber, x, B.height - 0.96, z));
      }
    }
    for (const [x, z] of [[-19, 3], [1, -8], [19, 6]]) {
      const l = new THREE.PointLight(0xffca8a, 9, 28, 2);
      l.position.set(x, 6.8, z);
      g.add(l);
    }
    // Task pools: the crane, the bench and the latch each get their own lamp so
    // the interactable itself is the brightest thing in its corner.
    for (const [x, z, y, i] of [[-18, 8.4, 3.6, 16], [21.4, -12.8, 3.2, 12], [27, 3.2, 3.8, 12]]) {
      const l = new THREE.PointLight(0xffd2a0, i, 13, 2);
      l.position.set(x, y, z);
      g.add(l);
      g.add(box(1.5, 0.07, 0.3, amber, x, y + 0.12, z));
    }

    // bay door on the outboard bulkhead, striped and lit
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x6b6257, roughness: 0.62, metalness: 0.55 });
    g.add(box(19, 7.4, 0.5, doorMat, 0, 3.7, B.minZ + 0.55));
    for (const x of [-8.2, 8.2]) g.add(box(0.55, 7.4, 0.7, MAT.metal, x, 3.7, B.minZ + 0.62));
    for (const y of [0.6, 7.0]) {
      for (let i = 0; i < 10; i++) {
        const stripe = box(1.4, 0.4, 0.08, hazard, -7.6 + i * 1.7, y, B.minZ + 0.88);
        stripe.rotation.z = 0.5;
        g.add(stripe);
      }
    }
    const bayLamp = new THREE.MeshStandardMaterial({ color: 0x2a0d08, emissive: 0xff4a2c, emissiveIntensity: 1.6 });
    for (const x of [-9.4, 0, 9.4]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bayLamp);
      lamp.position.set(x, 7.7, B.minZ + 0.9);
      g.add(lamp);
    }

    // overhead freight crane: rail, trolley, hook
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xa8862c, roughness: 0.55, metalness: 0.45 });
    for (const x of CARGO_CRANE.legs) {
      g.add(box(1.0, CARGO_CRANE.y, 1.0, steel, x, CARGO_CRANE.y / 2, CARGO_CRANE.z));
      g.add(box(1.7, 0.3, 1.7, craneMat, x, 0.15, CARGO_CRANE.z));
    }
    g.add(box(CARGO_CRANE.half * 2, 0.5, 0.5, craneMat, 0, CARGO_CRANE.y, CARGO_CRANE.z));
    g.add(box(CARGO_CRANE.half * 2, 0.1, 0.9, steel, 0, CARGO_CRANE.y - 0.32, CARGO_CRANE.z));
    const trolley = new THREE.Group();
    trolley.position.set(3.5, CARGO_CRANE.y - 0.62, CARGO_CRANE.z);
    trolley.add(box(1.15, 0.5, 0.95, steel, 0, 0, 0));
    trolley.add(box(0.7, 0.1, 0.75, amber, 0, -0.3, 0));
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.0, 6), MAT.rubber);
    cable.position.y = -1.25;
    trolley.add(cable);
    trolley.add(box(0.42, 0.3, 0.24, craneMat, 0, -2.35, 0));
    g.add(trolley);
    this.cargoTrolley = trolley;

    // cargo stacks, banded and stencilled
    for (const s of CARGO_STACKS) {
      const m = box(s.w, s.h, s.d, crateMat, s.x, s.h / 2, s.z, s.rot);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      for (const y of [s.h * 0.28, s.h * 0.72]) {
        g.add(box(s.w + 0.04, 0.1, s.d + 0.04, craneMat, s.x, y, s.z, s.rot));
      }
      g.add(box(0.9, 0.42, 0.02, MAT.hullDark, s.x, s.h * 0.55, s.z + s.d / 2 + 0.01, s.rot));
    }

    // painted walk lanes and tie-down rings
    for (const z of [-4.6, 4.6, 15.4]) {
      const line = box(W - 3, 0.02, 0.12, hazard, 0, 0.02, z);
      g.add(line);
    }
    for (const x of [-12, 0, 12]) {
      g.add(box(0.12, 0.02, D - 6, hazard, x, 0.02, 0));
    }
    for (let x = -24; x <= 24; x += 4) {
      for (const z of [-16, 16]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 5, 12), steel);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.03, z);
        g.add(ring);
      }
    }

    // coolant cell bench for the reactor purge
    const bench = box(CELL_BENCH.w, CELL_BENCH.h, CELL_BENCH.d, MAT.metalLight, CELL_BENCH.x, CELL_BENCH.h / 2, CELL_BENCH.z);
    bench.castShadow = true;
    bench.receiveShadow = true;
    g.add(bench);
    g.add(box(CELL_BENCH.w + 0.06, 0.07, CELL_BENCH.d + 0.06, MAT.metal, CELL_BENCH.x, CELL_BENCH.h, CELL_BENCH.z));
    for (let i = 0; i < 4; i++) {
      g.add(box(0.06, CELL_BENCH.h, 0.06, MAT.metal, CELL_BENCH.x - 1.1 + i * 0.73, CELL_BENCH.h / 2, CELL_BENCH.z + 0.42));
    }
    const cell = new THREE.Group();
    const cellMat = new THREE.MeshStandardMaterial({ color: 0x3fbfc8, emissive: 0x1f8f9c, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.4 });
    const cellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 14), cellMat);
    cellBody.position.y = 0.25;
    cellBody.castShadow = true;
    cell.add(cellBody);
    for (const y of [0.1, 0.4]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.03, 6, 16), MAT.metal);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      cell.add(band);
    }
    const cellLight = new THREE.PointLight(0x62e6ff, 1.6, 3.4, 2);
    cellLight.position.y = 0.6;
    cell.add(cellLight);
    cell.position.set(CELL_BENCH.x, CELL_BENCH.h + 0.04, CELL_BENCH.z + 0.3);
    // Only the shifts that need a coolant purge carry the cell on the bench.
    cell.visible = !!(this.plan && this.plan.cell);
    g.add(cell);
    this.cargoCell = cell;

    // Zone boards: the cell bench, the crane lane and the stow yard are three
    // separate working areas inside one long hold.
    this.sectionSign(g, 'COOLANT CELLS', 'PURGE BENCH · CELL MAGAZINE', CELL_BENCH.x, 3.6, B.minZ + 0.82, 0);
    this.sectionSign(g, 'GANTRY CRANE', 'RAIL · HOOK · TIE-DOWN BAY', B.maxX - 0.82, 3.6, CARGO_CRANE.z, -Math.PI / 2);
    this.sectionSign(g, 'FREIGHT YARD', 'STACKS · TIE-DOWN RINGS', B.minX + 0.82, 3.6, 4.0, Math.PI / 2);

    // deck board and the transit lift
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshStandardMaterial({
      map: labelTexture('DECK 6 · CARGO', 'FREIGHT · TIE-DOWN · LIFT'),
      emissiveMap: labelTexture('DECK 6 · CARGO', 'FREIGHT · TIE-DOWN · LIFT'),
      emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.6,
    }));
    sign.position.set(-3, 4.6, B.maxZ - 0.55);
    sign.rotation.y = Math.PI;
    g.add(sign);
    this.buildLiftAlcove(g, 'cargo');
    this.buildLiftAlcove(g, 'cargo', B.liftB, 'cargoB');
  }

  // ---------- deck 8: reactor core ----------
  buildCore() {
    const B = AREAS.core;
    const g = this.areas.core;
    const W = B.maxX - B.minX;
    const D = B.maxZ - B.minZ;

    const wallMat = new THREE.MeshStandardMaterial({ map: hullTexture(8, 2), color: 0xa8a29c, roughness: 0.78, metalness: 0.34 });
    const floorMat = new THREE.MeshStandardMaterial({ map: deckTexture(10, 6), color: 0x9aa0a7, roughness: 0.6, metalness: 0.35 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x7f8992, roughness: 0.5, metalness: 0.38 });
    const hot = new THREE.MeshStandardMaterial({ color: 0x2a0e06, emissive: 0xff6a3a, emissiveIntensity: 1.5, roughness: 0.45 });
    const hotDim = new THREE.MeshStandardMaterial({ color: 0x1a0a06, emissive: 0xff8a4a, emissiveIntensity: 0.6, roughness: 0.6 });
    const cold = new THREE.MeshStandardMaterial({ color: 0x101820, emissive: 0x9fd8ff, emissiveIntensity: 1.2, roughness: 0.5 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    g.add(floor);

    const ceil = box(W, 0.5, D, MAT.hullDark, 0, B.height + 0.25, 0);
    ceil.receiveShadow = true;
    g.add(ceil);

    g.add(box(W, B.height, 0.5, wallMat, 0, B.height / 2, B.minZ + 0.25));
    g.add(box(W, B.height, 0.5, wallMat, 0, B.height / 2, B.maxZ - 0.25));
    g.add(box(0.5, B.height, D, wallMat, B.minX + 0.25, B.height / 2, 0));
    g.add(box(0.5, B.height, D, wallMat, B.maxX - 0.25, B.height / 2, 0));

    // heavy containment ribs
    for (let x = B.minX + 6; x < B.maxX - 2; x += 8) {
      for (const z of [B.minZ + 0.5, B.maxZ - 0.5]) {
        g.add(box(0.7, B.height, 0.5, steel, x, B.height / 2, z));
        g.add(box(0.16, B.height - 1.6, 0.08, hotDim, x, B.height / 2, z + (z < 0 ? 0.28 : -0.28)));
      }
    }
    for (let x = B.minX + 4; x <= B.maxX - 4; x += 6.5) {
      g.add(box(0.3, 0.4, D - 1, steel, x, B.height - 0.4, 0));
    }

    // the core itself
    const core = new THREE.Group();
    core.position.set(CORE_HOUSING.x, 0, CORE_HOUSING.z);
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x6a747e, roughness: 0.45, metalness: 0.4 });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.6, 6.9, 32, 1, true), shellMat);
    shell.position.y = 3.45;
    shell.castShadow = true;
    core.add(shell);
    for (const y of [0.9, 2.3, 3.7, 5.1, 6.2]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(3.56, 0.1, 8, 40), y === 3.7 ? hot : hotDim);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      core.add(band);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rib = box(0.16, 7.0, 0.3, steel, Math.sin(a) * 3.55, 3.5, Math.cos(a) * 3.55);
      rib.rotation.y = a;
      core.add(rib);
    }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.4, 24), steel);
    cap.position.y = 6.95;
    core.add(cap);
    const coreGlow = new THREE.PointLight(0xff7a42, 15, 22, 2);
    coreGlow.position.y = 3.6;
    core.add(coreGlow);
    const halo = new THREE.Mesh(new THREE.RingGeometry(3.8, 4.2, 40), new THREE.MeshBasicMaterial({
      color: 0xff8a4a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
    }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.03;
    core.add(halo);
    this.coreGlow = coreGlow;
    g.add(core);

    // equipment pylons with working faces
    for (const p of CORE_PYLONS) {
      const py = box(1.7, 3.2, 1.7, MAT.metal, p.x, 1.6, p.z);
      py.castShadow = true;
      py.receiveShadow = true;
      g.add(py);
      g.add(box(1.3, 0.9, 0.08, MAT.hullDark, p.x, 1.9, p.z + (p.z > 0 ? -0.86 : 0.86)));
      g.add(box(1.0, 0.05, 0.1, cold, p.x, 2.55, p.z));
      g.add(box(1.8, 0.12, 1.8, steel, p.x, 3.24, p.z));
    }

    // overhead coolant runs, out of head height
    for (const run of CORE_PIPES) {
      const len = Math.hypot(run.x1 - run.x0, run.z1 - run.z0);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, len, 12), MAT.metalLight);
      pipe.rotation.z = Math.PI / 2;
      pipe.rotation.y = -Math.atan2(run.z1 - run.z0, run.x1 - run.x0);
      pipe.position.set((run.x0 + run.x1) / 2, 6.15, (run.z0 + run.z1) / 2);
      g.add(pipe);
      for (const t of [0.35, 0.62]) {
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 16), steel);
        collar.rotation.y = -Math.atan2(run.z1 - run.z0, run.x1 - run.x0) + Math.PI / 2;
        collar.position.set(run.x0 + (run.x1 - run.x0) * t, 6.15, run.z0 + (run.z1 - run.z0) * t);
        g.add(collar);
      }
    }

    // painted exclusion ring and hot-floor chevrons
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.4, 48), new THREE.MeshStandardMaterial({
      color: 0x2a1a08, emissive: 0xffa64a, emissiveIntensity: 0.35, roughness: 0.8, side: THREE.DoubleSide,
    }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    g.add(ring);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tick = box(0.5, 0.02, 0.16, hotDim, Math.sin(a) * 5.8, 0.025, Math.cos(a) * 5.8);
      tick.rotation.y = a;
      g.add(tick);
    }

    // work lighting: cold task light plus the core's own heat
    for (const [x, z] of [[-20, -12], [20, -12], [-20, 12], [20, 12]]) {
      const l = new THREE.PointLight(0xbfe0ff, 10, 26, 2);
      l.position.set(x, 8.2, z);
      g.add(l);
      g.add(box(2.2, 0.16, 0.4, cold, x, 9.0, z));
    }
    // broad overhead fill + wall coves: the core deck reads as a lit machine
    // room, not a black hangar with one hot spot.
    const fill = new THREE.PointLight(0xa8c8e8, 18, 48, 1.7);
    fill.position.set(0, 9.4, 0);
    g.add(fill);
    for (let i = 0; i < 8; i++) {
      const x = -21 + i * 6;
      for (const z of [B.minZ + 0.55, B.maxZ - 0.55]) {
        g.add(box(3.4, 0.16, 0.2, hotDim, x, 4.6, z));
        g.add(box(3.8, 0.07, 0.26, steel, x, 4.72, z));
      }
    }
    for (const z of [-11.2, 11.2]) {
      g.add(box(W - 4, 0.06, 0.14, hotDim, 0, 0.04, z));
    }
    for (let x = B.minX + 3; x <= B.maxX - 3; x += 3) {
      for (const z of [B.minZ + 0.85, B.maxZ - 0.85]) {
        g.add(box(0.7, 0.04, 0.1, hot, x, 0.03, z));
      }
    }
    this.sectionSign(g, 'REACTOR CORE', 'PRIMARY · SHIELDED', 0, 4.85, B.minZ + 0.82, 0);
    this.sectionSign(g, 'COOLANT HEADER', 'SUPPLY · RETURN · VALVES', B.minX + 0.82, 3.6, 0, Math.PI / 2);
    this.sectionSign(g, 'EXCLUSION RING', '5.4 M · CLEAR ZONE', B.maxX - 0.82, 3.6, 0, -Math.PI / 2);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshStandardMaterial({
      map: labelTexture('DECK 8 · CORE', 'REACTOR · PURGE · LIFT'),
      emissiveMap: labelTexture('DECK 8 · CORE', 'REACTOR · PURGE · LIFT'),
      emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.6,
    }));
    sign.position.set(-4, 4.6, B.maxZ - 0.55);
    sign.rotation.y = Math.PI;
    g.add(sign);
    this.buildLiftAlcove(g, 'core');
    this.buildLiftAlcove(g, 'core', B.liftB, 'coreB');
  }

  // ---------- section decks (4, 5, 9, 10) ----------
  // Shared shell: bulkheads, ceiling structure, light pools, wall bands. Each
  // section then dresses its own zones from AREA_PROPS so the layout data and
  // the collision data stay the same list.
  sectionShell(B, o = {}) {
    const g = this.areas[B.id];
    const W = B.maxX - B.minX;
    const D = B.maxZ - B.minZ;
    // Most decks are symmetric about x = 0, but the race hall runs x -32..124.
    // Anything spanning the full width has to be centred on the hull, or half
    // of it lands outside the deck (the circuit's east straight had no floor,
    // ceiling or end walls because of this).
    const CX = (B.minX + B.maxX) / 2;
    const CZ = (B.minZ + B.maxZ) / 2;
    const mats = {
      wall: new THREE.MeshStandardMaterial({ map: hullTexture(Math.round(W / 7), 2), color: o.wall || 0xb8b2a6, roughness: 0.8, metalness: 0.25 }),
      // A deck can self-light its floor a little. The two big halls have too
      // much floor area for point lights to reach the middle of it, and the
      // cheapest honest fix is a faint emissive lift that reads as bounce.
      floor: new THREE.MeshStandardMaterial({
        map: deckTexture(Math.round(W / 5), Math.round(D / 5)),
        color: o.floor || 0xaaa79e,
        emissive: o.floorGlow || 0x000000,
        roughness: 0.72,
        metalness: 0.24,
      }),
      steel: new THREE.MeshStandardMaterial({ color: o.steel || 0x97a3ad, roughness: 0.5, metalness: 0.38 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x232b31, roughness: 0.8, metalness: 0.25 }),
      paint: new THREE.MeshStandardMaterial({ color: o.paint || 0xd8b13c, roughness: 0.62, metalness: 0.2, emissive: 0x241a06, emissiveIntensity: 0.4 }),
      cream: new THREE.MeshStandardMaterial({ color: o.cream || 0xd9d2c6, roughness: 0.75, metalness: 0.12 }),
      green: new THREE.MeshStandardMaterial({ color: 0x2f7d55, roughness: 0.7, metalness: 0.1 }),
      glow: new THREE.MeshStandardMaterial({ color: 0x172028, emissive: o.accent || 0xffcf94, emissiveIntensity: 1.15, roughness: 0.55 }),
      screen: new THREE.MeshStandardMaterial({ color: 0x08202a, emissive: o.screen || 0x6fd8ff, emissiveIntensity: 1.25, roughness: 0.4 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x9fd0e8, transparent: true, opacity: 0.18, roughness: 0.12, metalness: 0.15, side: THREE.DoubleSide }),
      lightColor: o.accentLight || o.accent || 0xffcf94,
      light: o.light ?? 14,
    };

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mats.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(CX, 0, CZ);
    floor.receiveShadow = true;
    g.add(floor);
    // A deck can ask for its own ceiling colour. The shared hull-dark slab
    // disappears into shadow in a hall this large, which reads as an open roof
    // rather than a floor over the deck.
    const ceilMat = o.ceiling
      ? new THREE.MeshStandardMaterial({ color: o.ceiling, roughness: 0.84, metalness: 0.18 })
      : MAT.hullDark;
    const ceil = box(W, 0.5, D, ceilMat, CX, B.height + 0.25, CZ);
    ceil.receiveShadow = true;
    g.add(ceil);

    if (!o.windowFront) g.add(box(W, B.height, 0.5, mats.wall, CX, B.height / 2, B.minZ + 0.25));
    g.add(box(W, B.height, 0.5, mats.wall, CX, B.height / 2, B.maxZ - 0.25));
    g.add(box(0.5, B.height, D, mats.wall, B.minX + 0.25, B.height / 2, CZ));
    g.add(box(0.5, B.height, D, mats.wall, B.maxX - 0.25, B.height / 2, CZ));

    if (o.windowFront) {
      g.add(box(W, 1.0, 0.5, mats.wall, CX, 0.5, B.minZ + 0.25));
      g.add(box(W, 0.55, 0.5, mats.wall, CX, B.height - 0.3, B.minZ + 0.25));
      const pane = box(W - 1.0, B.height - 1.9, 0.1, mats.glass, CX, 0.9 + (B.height - 1.9) / 2, B.minZ + 0.32);
      pane.castShadow = false;
      pane.receiveShadow = false;
      g.add(pane);
      for (let x = B.minX + 3; x <= B.maxX - 3; x += 5.5) {
        g.add(box(0.2, B.height - 1.5, 0.34, mats.steel, x, 0.9 + (B.height - 1.5) / 2, B.minZ + 0.42));
      }
    }

    for (let x = B.minX + 5; x < B.maxX - 2; x += 7) {
      g.add(box(0.28, B.height, 0.36, mats.steel, x, B.height / 2, B.minZ + 0.56));
      g.add(box(0.28, B.height, 0.36, mats.steel, x, B.height / 2, B.maxZ - 0.56));
    }
    for (let z = B.minZ + 5; z < B.maxZ - 2; z += 7) {
      g.add(box(0.36, B.height, 0.28, mats.steel, B.minX + 0.56, B.height / 2, z));
      g.add(box(0.36, B.height, 0.28, mats.steel, B.maxX - 0.56, B.height / 2, z));
    }

    const xs = [B.minX + W * 0.22, B.minX + W * 0.5, B.minX + W * 0.78];
    const zs = [B.minZ + D * 0.28, B.maxZ - D * 0.28];
    for (const x of xs) {
      g.add(box(0.34, 0.42, D - 1.4, mats.steel, x, B.height - 0.5, CZ));
      for (const z of zs) {
        g.add(box(2.8, 0.2, 0.5, mats.glow, x, B.height - 0.78, z));
        g.add(box(3.0, 0.06, 0.66, mats.steel, x, B.height - 0.66, z));
      }
    }

    // The shared three-purlin roof was sized for the small decks. A hall the
    // size of the recreation deck gets trusses across its full width and a lit
    // cove in every bay, so the ceiling reads as one continuous roof from any
    // part of the circuit instead of ending in shadow a few metres overhead.
    if (o.wideRoof) {
      for (const f of [0.1, 0.3, 0.7, 0.9]) {
        const x = B.minX + W * f;
        g.add(box(0.26, 0.36, D - 1.2, mats.steel, x, B.height - 0.44, CZ));
      }
      for (let z = B.minZ + 7; z <= B.maxZ - 7; z += 11) {
        g.add(box(W - 0.7, 0.3, 0.26, mats.steel, CX, B.height - 0.44, z));
        g.add(box(W - 3.2, 0.05, 0.42, mats.glow, CX, B.height - 0.66, z + 5.5));
      }
    }
    for (const x of xs) for (const z of zs) {
      const l = new THREE.PointLight(mats.lightColor, mats.light, 34, 2);
      l.position.set(x, B.height - 1.9, z);
      g.add(l);
    }

    const bands = o.windowFront ? [B.maxZ - 0.54] : [B.minZ + 0.54, B.maxZ - 0.54];
    for (const z of bands) {
      g.add(box(W - 1.2, 0.08, 0.12, mats.glow, CX, 2.5, z));
    }
    for (const x of [B.minX + 0.54, B.maxX - 0.54]) {
      g.add(box(0.12, 0.08, D - 1.2, mats.glow, x, 2.5, CZ));
    }
    return { g, mats };
  }

  sectionSign(g, title, sub, x, y, z, ry = 0) {
    const tex = labelTexture(title, sub);
    const mat = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.6,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    g.add(m);
    return m;
  }

  // A two-faced corridor blade. Each face reads in the direction the player is
  // walking, so a long open deck is a route between named places rather than a
  // row of unrelated rooms.
  hangingSign(g, faces, x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    for (const [ry, title, sub] of faces) {
      const tex = labelTexture(title, sub);
      const mat = new THREE.MeshStandardMaterial({
        map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.55,
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.0), mat);
      face.position.set(Math.sin(ry) * 0.05, 5.15, Math.cos(ry) * 0.05);
      face.rotation.y = ry;
      group.add(face);
    }
    for (const y of [4.61, 5.69]) group.add(box(0.14, 0.06, 4.62, MAT.metal, 0, y, 0));
    for (const dz of [-1.78, 1.78]) group.add(box(0.05, 2.2, 0.05, MAT.metal, 0, 6.78, dz));
    g.add(group);
    return group;
  }

  buildSectionProps(g, list, M) {
    for (const p of list) g.add(this.sectionProp(p, M));
  }

  sectionProp(p, M) {
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = p.rot || 0;
    const { w, d, h } = p;
    const add = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; };
    const b = (bw, bh, bd, mat, x, y, z, ry = 0) => add(box(bw, bh, bd, mat, x, y, z, ry));
    const cyl = (r1, r2, hh, mat, x, y, z, seg = 14) => {
      const q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, hh, seg), mat);
      q.position.set(x, y, z);
      return add(q);
    };
    const ring = (rad, tube, mat, x, y, z) => {
      const q = new THREE.Mesh(new THREE.TorusGeometry(rad, tube, 6, 20), mat);
      q.rotation.x = Math.PI / 2;
      q.position.set(x, y, z);
      return add(q);
    };

    if (p.type === 'gardenbed') {
      b(w, 0.48, d, M.steel, 0, 0.24, 0);
      b(w * 0.96, 0.12, d * 0.9, M.dark, 0, 0.5, 0);
      b(w, 0.08, 0.12, M.glow, 0, 0.56, d / 2 - 0.08);
      b(w, 0.08, 0.12, M.glow, 0, 0.56, -d / 2 + 0.08);
      const cols = Math.max(4, Math.floor(w / 1.2));
      const rows = Math.max(1, Math.floor(d / 1.05));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hh = 0.36 + ((r + c) % 3) * 0.13;
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.17, hh, 6), M.green);
          leaf.position.set(-w * 0.42 + (c + 0.5) * (w * 0.84 / cols), 0.58 + hh / 2, -d * 0.31 + (r + 0.5) * (d * 0.62 / rows));
          add(leaf);
        }
      }
    } else if (p.type === 'crate') {
      b(w, h, d, M.steel, 0, h / 2, 0);
      b(w + 0.03, 0.14, d + 0.03, M.paint, 0, h * 0.62, 0);
      b(w * 0.5, 0.04, 0.03, M.dark, w * 0.2, h * 0.62, d / 2 + 0.02);
    } else if (p.type === 'rack') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b(0.08, h, 0.08, M.steel, sx * (w / 2 - 0.05), h / 2, sz * (d / 2 - 0.05));
      for (let i = 0; i < 4; i++) b(w, 0.05, d, M.dark, 0, 0.5 + i * (h - 0.7) / 3, 0);
      for (let i = 0; i < 3; i++) b(w * 0.55, 0.42, d * 0.5, i % 2 ? M.paint : M.cream, -w * 0.16, 0.78 + i * 0.62, 0);
    } else if (p.type === 'tank') {
      cyl(w / 2, w / 2, h * 0.82, M.steel, 0, h * 0.44, 0, 18);
      for (const y of [h * 0.2, h * 0.5, h * 0.78]) ring(w / 2, 0.04, M.dark, 0, y, 0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(w / 2, 16, 8), M.steel);
      cap.position.y = h * 0.86;
      add(cap);
      cyl(0.11, 0.11, h * 0.6, M.dark, w * 0.45, h * 0.5, 0);
      b(0.5, 0.3, 0.05, M.screen, -w * 0.15, h * 0.62, w / 2 - 0.02);
    } else if (p.type === 'pump') {
      b(1.1, 0.9, 0.8, M.steel, 0, 0.45, 0);
      cyl(0.26, 0.26, 0.9, M.paint, 0, 0.9, -0.1);
      b(0.5, 0.35, 0.06, M.screen, 0.2, 0.76, 0.42);
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 6, 14, Math.PI), M.dark);
      hose.rotation.y = Math.PI / 2;
      hose.position.set(-0.55, 0.6, 0.2);
      add(hose);
    } else if (p.type === 'console') {
      b(w, 0.75, d, M.steel, 0, 0.38, 0);
      b(w * 0.94, 0.08, d * 0.9, M.dark, 0, 0.79, 0);
      const scr = b(w * 0.78, 0.5, 0.06, M.screen, 0, 1.02, -d * 0.2);
      scr.rotation.x = -0.34;
      b(w * 0.9, 0.1, 0.24, M.paint, 0, 0.86, d * 0.2);
      for (const sx of [-0.3, 0, 0.3]) b(0.09, 0.05, 0.06, M.glow, w * sx, 0.66, d * 0.3);
    } else if (p.type === 'table') {
      cyl(w / 2, w / 2, 0.08, M.cream, 0, 0.76, 0, 18);
      cyl(0.09, 0.09, 0.72, M.steel, 0, 0.38, 0, 8);
      for (const sx of [-1, 1]) {
        b(0.5, 0.08, 0.5, M.dark, sx * w * 0.68, 0.45, 0);
        b(0.5, 0.48, 0.08, M.dark, sx * w * 0.68, 0.7, -0.22);
      }
    } else if (p.type === 'chair') {
      b(w * 0.85, 0.1, d * 0.85, M.dark, 0, 0.55, 0);
      b(w * 0.85, 0.72, 0.1, M.dark, 0, 0.94, -d * 0.34);
      cyl(0.11, 0.16, 0.5, M.steel, 0, 0.28, 0, 8);
      b(0.08, 0.1, 0.4, M.steel, w * 0.3, 0.72, 0);
    } else if (p.type === 'bench') {
      b(w, 0.12, d, M.dark, 0, 0.5, 0);
      b(w, 0.62, 0.1, M.dark, 0, 0.84, -d * 0.4);
      for (const sx of [-1, 1]) b(0.1, 0.5, 0.1, M.steel, sx * (w / 2 - 0.1), 0.25, 0);
    } else if (p.type === 'counter') {
      b(w, 0.95, d, M.steel, 0, 0.48, 0);
      b(w + 0.05, 0.06, d + 0.05, M.cream, 0, 0.98, 0);
      b(w * 0.9, 0.1, 0.32, M.paint, 0, 1.0, d * 0.32);
      for (let i = 0; i < 5; i++) b(0.16, 0.26, 0.16, i % 2 ? M.paint : M.cream, -w * 0.32 + i * w * 0.16, 1.17, 0);
    } else if (p.type === 'vendor') {
      b(w, h, d, M.steel, 0, h / 2, 0);
      b(w * 0.78, h * 0.58, 0.06, M.glass, 0, h * 0.55, d / 2 + 0.02);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        b(0.11, 0.19, 0.06, (r + c) % 2 ? M.paint : M.cream, -w * 0.24 + c * w * 0.24, h * 0.33 + r * 0.3, d / 2 + 0.06);
      }
      b(w * 0.78, 0.12, 0.06, M.glow, 0, h - 0.18, d / 2 + 0.03);
    } else if (p.type === 'bunk') {
      b(w, 0.14, d, M.steel, 0, 0.18, 0);
      b(w * 0.92, 0.2, d * 0.9, M.cream, 0, 0.42, 0);
      b(w * 0.92, 0.16, d * 0.9, M.cream, 0, 1.12, 0);
      b(w, 0.08, d * 0.9, M.steel, 0, 1.26, 0);
      b(0.08, 1.9, 0.08, M.steel, -w * 0.44, 1.0, d * 0.14);
      for (let i = 0; i < 4; i++) b(0.5, 0.05, 0.34, M.steel, -w * 0.44, 0.5 + i * 0.32, d * 0.14);
      b(w * 0.9, 0.05, 0.5, M.paint, 0, 1.34, -d * 0.18);
    } else if (p.type === 'locker') {
      b(w, h, d, M.steel, 0, h / 2, 0);
      for (let i = 0; i < 3; i++) b(w * 0.7, 0.05, 0.02, M.dark, 0, h * 0.58 + i * 0.16, d / 2 + 0.02);
      b(0.05, 0.18, 0.05, M.paint, w * 0.3, h * 0.5, d / 2 + 0.03);
    } else if (p.type === 'arcade') {
      b(w, h, d, M.dark, 0, h / 2, 0);
      b(w * 0.78, h * 0.4, 0.06, M.screen, 0, h * 0.66, d / 2 + 0.02);
      b(w * 0.78, 0.18, 0.06, M.paint, 0, h * 0.9, d / 2 + 0.02);
      b(0.5, 0.06, 0.3, M.steel, 0, h * 0.48, d / 2 + 0.08);
      cyl(0.04, 0.04, 0.22, M.paint, 0, h * 0.56, d / 2 + 0.08);
    } else if (p.type === 'vr') {
      cyl(w * 0.42, w * 0.46, h * 0.8, M.steel, 0, h * 0.4, 0, 18);
      cyl(w * 0.48, w * 0.48, h * 0.24, M.dark, 0, h * 0.84, 0, 18);
      ring(w * 0.47, 0.04, M.glow, 0, h * 0.96, 0);
      b(w * 0.5, h * 0.35, 0.05, M.screen, 0, h * 0.55, d * 0.44);
    } else if (p.type === 'pool') {
      b(w, 0.18, d, M.dark, 0, 0.82, 0);
      b(w * 0.9, 0.05, d * 0.86, M.green, 0, 0.93, 0);
      for (const sx of [-1, 1]) b(0.06, 0.1, d, M.steel, sx * (w / 2 - 0.05), 0.99, 0);
      for (const sz of [-1, 1]) b(w, 0.1, 0.06, M.steel, 0, 0.99, sz * (d / 2 - 0.05));
      for (let i = 0; i < 3; i++) {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), i === 0 ? M.cream : i === 1 ? M.paint : M.dark);
        ball.position.set(-0.2 + i * 0.18, 0.99, i * 0.1 - 0.1);
        add(ball);
      }
    } else if (p.type === 'medbed') {
      b(w, 0.52, d, M.steel, 0, 0.26, 0);
      b(w * 0.86, 0.16, d * 0.78, M.cream, 0, 0.6, 0);
      b(w * 0.38, 0.5, 0.08, M.dark, -w * 0.36, 0.86, -d * 0.3);
      b(w * 0.34, 0.26, 0.05, M.screen, -w * 0.36, 1.02, -d * 0.24);
      cyl(0.035, 0.035, 1.6, M.steel, w * 0.44, 0.8, -d * 0.22);
      b(0.34, 0.06, 0.1, M.steel, w * 0.34, 1.55, -d * 0.22);
    } else if (p.type === 'server') {
      b(w, h, d, M.dark, 0, h / 2, 0);
      for (let i = 0; i < 6; i++) b(w * 0.84, 0.05, 0.02, M.steel, 0, 0.3 + i * 0.3, d / 2 + 0.02);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
        b(0.04, 0.04, 0.02, (i + j) % 2 ? M.green : M.screen, -w * 0.28 + j * w * 0.16, 0.33 + i * 0.3, d / 2 + 0.04);
      }
      b(0.6, 0.06, 0.3, M.steel, 0, h - 0.08, d / 2 + 0.03);
    } else if (p.type === 'generator') {
      b(w, h * 0.75, d, M.steel, 0, h * 0.38, 0);
      for (let i = 0; i < 5; i++) b(0.08, h * 0.55, d * 0.9, M.dark, -w / 2 + 0.25 + i * (w - 0.5) / 4, h * 0.4, 0);
      b(w * 0.68, 0.5, d * 0.68, M.dark, 0, h * 0.84, 0);
      const pipe = cyl(0.15, 0.15, w * 0.7, M.steel, 0, h * 0.84, 0);
      pipe.rotation.z = Math.PI / 2;
      b(0.5, 0.3, 0.06, M.screen, w * 0.25, h * 0.56, d / 2 + 0.02);
      b(0.13, 0.13, 0.13, M.paint, -w * 0.3, h * 0.95, d * 0.2);
    } else if (p.type === 'workbench') {
      b(w, 0.1, d, M.cream, 0, 0.95, 0);
      for (const sx of [-1, 1]) b(0.1, 0.9, 0.1, M.steel, sx * (w / 2 - 0.1), 0.45, 0);
      b(w * 0.25, 0.3, d * 0.5, M.paint, -w * 0.28, 1.15, 0);
      b(w * 0.25, 0.25, 0.05, M.screen, w * 0.1, 1.2, -d * 0.18);
      for (let i = 0; i < 4; i++) b(0.06, 0.4, 0.06, M.steel, -w * 0.3 + i * 0.2, 1.1, d * 0.25);
    } else if (p.type === 'shuttle') {
      const body = cyl(1.55, 1.75, 8.8, M.cream, 0, 2.5, 0, 18);
      body.rotation.x = Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.2, 18), M.cream);
      nose.rotation.x = -Math.PI / 2;
      nose.position.set(0, 2.5, -5.0);
      add(nose);
      b(7.6, 0.22, 2.4, M.steel, 0, 2.2, 1.4);
      b(2.4, 0.18, 2.2, M.steel, 0, 2.2, 3.6);
      b(0.28, 2.4, 1.9, M.steel, 0, 4.0, 3.3);
      b(1.6, 0.9, 2.2, M.dark, 0, 3.45, -3.0);
      b(1.25, 0.55, 0.08, M.glass, 0, 3.5, -4.12);
      for (const sx of [-1, 1]) {
        b(0.06, 0.48, 1.5, M.glass, sx * 1.61, 3.45, -3.3);
        b(0.05, 0.18, 6.0, M.paint, sx * 1.72, 3.02, -0.4);
      }
      b(0.9, 0.05, 7.0, M.paint, 0, 4.16, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.14, 0.18, 1.8, M.steel, sx * 1.5, 0.9, sz * 2.4);
      const engine = cyl(0.5, 0.55, 0.3, M.glow, 0, 2.45, 4.6, 16);
      engine.rotation.x = Math.PI / 2;
    } else if (p.type === 'forklift') {
      b(1.6, 0.6, 1.1, M.paint, 0, 0.5, 0);
      b(0.55, 0.9, 0.75, M.steel, -0.2, 1.05, 0);
      b(0.12, 2.2, 0.12, M.steel, 0.6, 1.35, 0);
      b(0.9, 0.08, 0.12, M.steel, 1.0, 0.36, 0);
      for (const sx of [-0.5, 0.5]) for (const sz of [-0.42, 0.42]) {
        const wheel = cyl(0.25, 0.25, 0.16, M.dark, sx, 0.25, sz, 12);
        wheel.rotation.z = Math.PI / 2;
      }
      b(0.13, 0.13, 0.13, M.glow, 0, 1.62, 0);
    } else if (p.type === 'planter') {
      b(w, 0.5, d, M.steel, 0, 0.25, 0);
      b(w * 0.9, 0.06, d * 0.9, M.dark, 0, 0.52, 0);
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5 + (i % 3) * 0.14, 6), M.green);
        leaf.position.set(-w * 0.3 + (i % 3) * w * 0.3, 0.62 + (i % 3) * 0.16, -d * 0.18 + Math.floor(i / 3) * d * 0.36);
        add(leaf);
      }
    } else if (p.type === 'post') {
      b(w, h, d, M.steel, 0, h / 2, 0);
      b(w * 1.7, 0.14, d * 1.7, M.dark, 0, 0.07, 0);
      b(w * 1.4, 0.12, d * 1.4, M.paint, 0, h - 0.06, 0);
    } else if (p.type === 'crane') {
      b(w, 0.3, 0.35, M.steel, 0, h - 0.2, 0);
      b(1.1, 0.7, 0.9, M.dark, -w * 0.1, h - 0.9, 0);
      cyl(0.03, 0.03, 2.2, M.dark, -w * 0.1, h - 2.0, 0);
      b(0.45, 0.35, 0.3, M.paint, -w * 0.1, h - 3.2, 0);
    } else if (p.type === 'container') {
      const shell = p.tint
        ? new THREE.MeshStandardMaterial({ color: p.tint, roughness: 0.66, metalness: 0.3 })
        : M.paint;
      b(w, h, d, shell, 0, h / 2 + 0.08, 0);
      // Corrugated sides and a door end, so a container reads as freight
      // rather than another crate.
      for (let i = 0; i < 5; i++) {
        const x = -w / 2 + 0.6 + i * (w - 1.2) / 4;
        b(0.07, h * 0.82, 0.05, M.dark, x, h / 2 + 0.08, d / 2 + 0.02);
        b(0.07, h * 0.82, 0.05, M.dark, x, h / 2 + 0.08, -d / 2 - 0.02);
      }
      b(0.06, h * 0.72, 0.05, M.steel, w * 0.16, h / 2 + 0.08, -d / 2 - 0.07);
      b(0.06, h * 0.72, 0.05, M.steel, w * 0.16, h / 2 + 0.08, d / 2 + 0.07);
      b(0.06, h * 0.2, 0.04, M.glow, -w / 2 - 0.02, h * 0.74, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        b(0.22, 0.16, 0.22, M.dark, sx * (w / 2 - 0.35), 0.08, sz * (d / 2 - 0.35));
      }
    } else if (p.type === 'tyres') {
      for (let i = 0; i < 4; i++) {
        const r = Math.max(0.34, w * 0.24);
        const tyre = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.34, 8, 18), M.dark);
        tyre.rotation.x = Math.PI / 2;
        tyre.position.set((i % 2) * 0.08 - 0.04, 0.18 + i * (r * 0.7), (i % 3) * 0.06 - 0.06);
        add(tyre);
      }
      b(0.1, 1.1, 0.1, M.paint, w * 0.42, 0.55, 0);
      b(0.26, 0.1, 0.26, M.glow, w * 0.42, 1.12, 0);
    } else if (p.type === 'engine') {
      b(w, 0.16, d, M.steel, 0, 0.08, 0);
      b(w * 0.78, h * 0.62, d * 0.72, M.steel, 0, 0.16 + h * 0.31, 0);
      b(w * 0.5, h * 0.34, d * 0.5, M.dark, 0, 0.16 + h * 0.62, 0);
      for (let i = 0; i < 3; i++) {
        cyl(0.09, 0.09, h * 0.5, M.paint, -w * 0.26 + i * w * 0.26, 0.16 + h * 0.4, d * 0.34, 8);
      }
      const pipe = cyl(0.11, 0.11, w * 0.7, M.dark, 0, 0.16 + h * 0.78, 0, 8);
      pipe.rotation.z = Math.PI / 2;
      b(w * 0.34, 0.06, 0.04, M.glow, 0, 0.16 + h * 0.5, -d * 0.37);
    } else if (p.type === 'racer') {
      const shell = p.tint
        ? new THREE.MeshStandardMaterial({ color: p.tint, roughness: 0.48, metalness: 0.45 })
        : M.paint;
      // A parked circuit pod: low pan, narrow hull, canopy, side pods, a rear
      // wing on uprights and four outboard wheels, so it reads as a car from
      // the racing line rather than a crate with a stripe.
      b(w * 0.62, 0.2, d * 0.94, M.dark, 0, 0.32, 0);
      b(w * 0.56, 0.32, d * 0.6, shell, 0, 0.58, -d * 0.02);
      b(w * 0.38, 0.2, d * 0.32, M.glass, 0, 0.8, d * 0.06);
      b(w * 0.44, 0.16, d * 0.2, shell, 0, 0.46, d * 0.44);
      b(w * 0.78, 0.06, d * 0.16, shell, 0, 0.95, -d * 0.42);
      for (const sx of [-1, 1]) {
        b(0.07, 0.22, 0.07, M.steel, sx * w * 0.26, 0.82, -d * 0.42);
        b(w * 0.12, 0.2, d * 0.34, shell, sx * w * 0.34, 0.48, 0);
        for (const sz of [-1, 1]) {
          const wheel = cyl(0.3, 0.3, 0.2, M.dark, sx * w * 0.44, 0.3, sz * d * 0.29, 12);
          wheel.rotation.z = Math.PI / 2;
        }
      }
      b(0.34, 0.07, 0.06, M.glow, 0, 0.5, d * 0.52);
    } else if (p.type === 'pad') {
      for (const [rad, wid] of [[w * 0.3, 0.22], [w * 0.42, 0.08]]) {
        const r = new THREE.Mesh(new THREE.RingGeometry(rad - wid / 2, rad + wid / 2, 48), M.paint);
        r.rotation.x = -Math.PI / 2;
        r.position.y = 0.02;
        g.add(r);
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b(1.4, 0.02, 0.2, i % 2 ? M.paint : M.dark, Math.sin(a) * w * 0.36, 0.025, Math.cos(a) * w * 0.36, a);
      }
    }

    return g;
  }

  // ---------- deck 1: arrivals ----------
  buildArrivals() {
    const B = AREAS.arrivals;
    const S = this.sectionShell(B, {
      wall: 0xb9bdc0, floor: 0x9aa1a5, steel: 0x99a7b0, paint: 0xe0a23a,
      accent: 0x7fe8ff, screen: 0x62d8ff, accentLight: 0xc8f2ff, light: 16, cream: 0xe1e7e8,
      windowFront: true,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.arrivals, S.mats);

    // A proper welcome arch turns the lift side of Deck 1 into an arrival
    // point instead of an empty concourse with benches.
    for (const sx of [-1, 1]) {
      g.add(box(0.65, 5.2, 0.8, S.mats.steel, sx * 10.5, 2.6, 6.6));
      g.add(box(0.9, 0.18, 1.0, S.mats.paint, sx * 10.5, 5.2, 6.6));
    }
    g.add(box(21.6, 0.7, 0.8, S.mats.paint, 0, 5.15, 6.6));
    g.add(box(17.6, 0.44, 0.08, S.mats.screen, 0, 4.78, 6.1));
    this.sectionSign(g, 'WELCOME TO HELIX', 'DECK 1 · ARRIVALS · CUSTOMS · TRANSIT', 0, 6.5, B.maxZ - 0.82, Math.PI);

    // Baggage carousel. It is deliberately off the central aisle, so the
    // player can cut past it on the way to the lift or reception.
    const carousel = new THREE.Group();
    carousel.position.set(12, 0.58, -11.4);
    const beltMat = new THREE.MeshStandardMaterial({
      color: 0x1b242b, roughness: 0.72, metalness: 0.3,
    });
    const belt = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.24, 8, 36), beltMat);
    belt.rotation.x = -Math.PI / 2;
    carousel.add(belt);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      carousel.add(box(0.9, 0.5, 0.52, i % 2 ? S.mats.cream : S.mats.paint, Math.sin(a) * 2.35, 0.2, Math.cos(a) * 2.35, a));
    }
    for (const sx of [-1, 1]) carousel.add(box(0.16, 1.4, 0.16, S.mats.steel, sx * 2.55, -0.35, 0));
    g.add(carousel);
    this.sceneryAnim.push({ mesh: carousel, axis: 'y', speed: 0.18 });

    // Quarantine bay glass and a set of soft, amber arrival lights.
    const quarantine = new THREE.Group();
    quarantine.position.set(-20, 0, -9.2);
    quarantine.add(box(9.4, 0.18, 5.0, S.mats.dark, 0, 0.08, 0));
    for (const [x, z, w, d] of [[-4.7, 0, 0.12, 5], [4.7, 0, 0.12, 5], [0, -2.5, 9.4, 0.12]]) {
      quarantine.add(box(w, 2.4, d, S.mats.glass, x, 1.25, z));
    }
    quarantine.add(box(4.0, 0.34, 0.08, S.mats.screen, 0, 2.7, 2.44));
    g.add(quarantine);
    for (const [x, z] of [[-15, 7], [8, 7], [15, -6]]) {
      const lamp = new THREE.PointLight(0xffc98a, 5.2, 13, 2);
      lamp.position.set(x, 4.1, z);
      g.add(lamp);
    }

    // Painted wayfinding runs from the lift to reception and quarantine.
    const routeMat = new THREE.MeshStandardMaterial({ color: 0x12303a, emissive: 0x62d8ff, emissiveIntensity: 0.5, roughness: 0.7 });
    g.add(box(44, 0.02, 0.12, routeMat, 0, 0.028, 1.2));
    g.add(box(0.12, 0.02, 17, routeMat, 8.5, 0.028, 4.0));
    this.sectionSign(g, 'RECEPTION', 'CHECK-IN · CREW LOCKERS', -2, 3.8, B.maxZ - 0.82, Math.PI);
    this.sectionSign(g, 'QUARANTINE', 'MEDICAL SCREENING · ISOLATION', B.minX + 0.82, 3.6, -8.0, Math.PI / 2);
    this.sectionSign(g, 'BAGGAGE', 'RECOVERY · CUSTOMS HOLD', 12.75, 3.6, B.minZ + 0.82, 0);
    this.buildLiftAlcove(g, 'arrivals');
    this.buildLiftAlcove(g, 'arrivals', B.liftB, 'arrivalsB');
  }

  // ---------- deck 2: environmental systems ----------
  buildEnvironment() {
    const B = AREAS.environment;
    const S = this.sectionShell(B, {
      wall: 0x71878b, floor: 0x667a7d, steel: 0x8da3a8, paint: 0x5fc9c4,
      accent: 0x8fffe8, screen: 0x5fe8d0, accentLight: 0xb8fff1, light: 14, cream: 0xd5e3df,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.environment, S.mats);

    // Pipe gallery and filter wall. The pipes are overhead, so they read as
    // infrastructure without cutting the deck into narrow corridors.
    for (const z of [-10, -2, 6, 14]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 52, 10), S.mats.steel);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, 8.2, z);
      g.add(pipe);
      for (let x = -24; x <= 24; x += 8) g.add(box(0.26, 0.8, 0.46, S.mats.dark, x, 7.65, z));
    }
    for (const x of [-15, -5, 5, 15]) {
      g.add(box(4.6, 2.2, 0.7, S.mats.dark, x, 1.25, B.minZ + 1.2));
      g.add(box(3.5, 0.5, 0.06, S.mats.screen, x, 1.55, B.minZ + 1.58));
      g.add(box(0.7, 0.12, 0.1, S.mats.glow, x, 2.45, B.minZ + 1.58));
    }
    for (const [x, z] of [[-20, -6], [-20, 7], [20, -6], [20, 7]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.06, 8, 32), S.mats.screen);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 2.4, z);
      g.add(ring);
      const lamp = new THREE.PointLight(0x65ffe0, 4.4, 10, 2);
      lamp.position.set(x, 3.1, z);
      g.add(lamp);
      this.sceneryAnim.push({ light: lamp, base: 4.4, amp: 1.15, speed: 1.5, phase: x * 0.14 + z * 0.08 });
    }

    // Slow water channels make the pump hall legible from the lift.
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x0b2429, emissive: 0x1b8fa0, emissiveIntensity: 0.55, roughness: 0.32, metalness: 0.2 });
    for (const z of [-4.5, 4.5]) g.add(box(39, 0.025, 0.7, waterMat, 0, 0.03, z));
    for (const x of [-15, -7, 0, 7, 15]) g.add(box(0.12, 0.03, 9.8, waterMat, x, 0.035, 0));
    this.sceneryAnim.push({ material: waterMat, base: 0.55, amp: 0.22, speed: 1.1 });

    // ---------- working machinery ----------
    // The deck was signed as a plant room but almost nothing in it moved. Each
    // hall now runs a machine the player can read from the lift: recycler
    // drums in water reclamation, filter presses in the pump hall, scrubber
    // fans in the atmosphere bay, and a slow crawler on the overhead pipes.
    const solid = (group) => {
      group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(group);
    };

    for (const [x, z, phase] of [[-20, -1.4, 0], [-25.0, 6.4, 1.3]]) {
      const unit = new THREE.Group();
      unit.position.set(x, 0, z);
      unit.add(box(3.6, 0.22, 2.1, S.mats.dark, 0, 0.11, 0));
      for (const sx of [-1, 1]) unit.add(box(0.24, 2.0, 0.42, S.mats.steel, sx * 1.55, 1.0, 0));
      const shell = new THREE.Group();
      shell.position.y = 1.55;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 3.0, 20), S.mats.steel);
      barrel.rotation.z = Math.PI / 2;
      shell.add(barrel);
      for (const bx0 of [-1.1, 0, 1.1]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.055, 6, 20), S.mats.paint);
        band.rotation.y = Math.PI / 2;
        band.position.x = bx0;
        shell.add(band);
      }
      // One bright seam, so a slow drum still reads as turning.
      shell.add(box(2.9, 0.09, 0.09, S.mats.glow, 0, 0, 1.0));
      unit.add(shell);
      unit.add(box(0.34, 0.34, 2.2, S.mats.steel, -1.2, 2.55, 0));
      unit.add(box(0.9, 0.24, 0.08, S.mats.screen, 1.0, 2.35, 0.58));
      solid(unit);
      this.sceneryAnim.push({ mesh: shell, axis: 'x', speed: 0.6, phase });
    }

    for (const [x, z, phase] of [[24, -3.4, 0], [24, -6.8, 2.1]]) {
      const press = new THREE.Group();
      press.position.set(x, 0, z);
      press.add(box(1.9, 0.24, 1.7, S.mats.dark, 0, 0.12, 0));
      for (const sx of [-1, 1]) press.add(box(0.2, 2.7, 0.34, S.mats.steel, sx * 0.82, 1.47, 0));
      press.add(box(1.9, 0.28, 0.5, S.mats.steel, 0, 2.78, 0));
      press.add(box(1.5, 0.2, 1.0, S.mats.steel, 0, 1.2, 0));
      const ram = new THREE.Group();
      ram.add(box(1.45, 0.42, 0.86, S.mats.paint, 0, 0, 0));
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.7, 10), S.mats.steel);
      rod.position.y = 0.5;
      ram.add(rod);
      ram.add(box(1.1, 0.06, 0.1, S.mats.glow, 0, -0.24, 0.44));
      ram.position.y = 1.95;
      press.add(ram);
      solid(press);
      this.sceneryAnim.push({ mesh: ram, axis: 'y', slide: true, base: 1.95, amp: 0.34, speed: 0.9, phase });
    }

    for (const x of [-10, 10]) {
      const fan = new THREE.Group();
      fan.position.set(x, 0, B.minZ + 2.1);
      fan.add(box(2.6, 0.3, 1.2, S.mats.dark, 0, 0.15, 0));
      fan.add(box(0.5, 1.0, 0.7, S.mats.steel, 0, 0.7, -0.25));
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.8, 24, 1, true), S.mats.steel);
      housing.rotation.x = Math.PI / 2;
      housing.position.set(0, 1.9, 0);
      fan.add(housing);
      const shroud = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.07, 8, 28), S.mats.paint);
      shroud.position.set(0, 1.9, 0.42);
      fan.add(shroud);
      const blades = new THREE.Group();
      blades.position.set(0, 1.9, 0.1);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10), S.mats.cream);
      hub.rotation.x = Math.PI / 2;
      blades.add(hub);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const blade = box(0.34, 1.15, 0.06, S.mats.cream, Math.sin(a) * 0.62, Math.cos(a) * 0.62, 0.06);
        blade.rotation.z = -a;
        blades.add(blade);
      }
      fan.add(blades);
      for (const bx0 of [-0.45, 0, 0.45]) fan.add(box(0.06, 2.4, 0.06, S.mats.dark, bx0, 1.9, 0.52));
      solid(fan);
      this.sceneryAnim.push({ mesh: blades, axis: 'z', speed: 3.4 });
    }

    // Hand wheels above each circulation pump, and a slow inspection crawler
    // on the overhead pipe runs, so the motion carries up the deck height.
    for (const x of [-14, -7, 7, 14]) {
      g.add(box(0.12, 1.0, 0.12, S.mats.steel, x, 1.78, 0.5));
      const wheel = new THREE.Group();
      wheel.position.set(x, 2.25, 0.5);
      wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 6, 16), S.mats.paint));
      for (let i = 0; i < 3; i++) {
        const spoke = box(0.05, 0.56, 0.05, S.mats.steel, 0, 0, 0);
        spoke.rotation.z = (i / 3) * Math.PI;
        wheel.add(spoke);
      }
      g.add(wheel);
      this.sceneryAnim.push({ mesh: wheel, axis: 'z', speed: 0.7 });
    }
    for (const z of [-2, 6]) {
      const pod = new THREE.Group();
      pod.position.set(0, 7.95, z);
      pod.add(box(1.2, 0.4, 0.5, S.mats.paint, 0, 0, 0));
      pod.add(box(1.05, 0.06, 0.1, S.mats.glow, 0, 0.2, 0));
      g.add(pod);
      this.sceneryAnim.push({ mesh: pod, axis: 'x', slide: true, base: 0, amp: 11, speed: 0.12, phase: z });
    }

    this.sectionSign(g, 'ENVIRONMENTAL', 'AIR · WATER · THERMAL CONTROL', 0, 4.7, B.maxZ - 0.82, Math.PI);
    this.sectionSign(g, 'WATER RECLAMATION', 'RECYCLER 1-2 · RESERVE', B.minX + 0.82, 3.6, 4.0, Math.PI / 2);
    this.sectionSign(g, 'ATMOSPHERE', 'SCRUBBERS · OXYGEN RESERVE', 0, 3.6, B.minZ + 0.9, 0);
    this.sectionSign(g, 'PUMP HALL', 'CIRCULATION · FILTER GALLERY', B.maxX - 0.82, 3.6, 1.0, -Math.PI / 2);
    this.buildLiftAlcove(g, 'environment');
    this.buildLiftAlcove(g, 'environment', B.liftB, 'environmentB');
  }

  // ---------- deck 3: fabrication ----------
  buildFabrication() {
    const B = AREAS.fabrication;
    const S = this.sectionShell(B, {
      wall: 0x9b8f7d, floor: 0x827c73, steel: 0x9b9d99, paint: 0xe0a23a,
      accent: 0xffc45a, screen: 0x9fe8ff, accentLight: 0xffe2b0, light: 17, cream: 0xd8d0c2,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.fabrication, S.mats);

    // Overhead service rail and three printer cells. The cells sit behind the
    // workbenches, leaving the central aisle clear for the lift route.
    g.add(box(48, 0.34, 0.62, S.mats.steel, 0, 8.35, 3.4));
    for (const x of [-18, -6, 6, 18]) g.add(box(0.22, 7.9, 0.22, S.mats.steel, x, 4.0, 3.4));
    for (const [x, z] of [[-12, 9.0], [0, 9.0], [12, 9.0]]) {
      g.add(box(4.8, 0.22, 3.4, S.mats.dark, x, 3.2, z - 0.4));
      for (const sx of [-1, 1]) g.add(box(0.18, 2.7, 0.18, S.mats.steel, x + sx * 2.1, 1.35, z - 0.4));
      g.add(box(4.3, 0.45, 0.08, S.mats.screen, x, 2.55, z - 2.1));
      const lamp = new THREE.PointLight(0xffb45a, 3.6, 8, 2);
      lamp.position.set(x, 3.4, z - 2.55);
      g.add(lamp);
    }

    // Robot arms at the bench line: small, slow and readable, not a hazard.
    for (const x of [-12, 0, 12]) {
      const arm = new THREE.Group();
      arm.position.set(x, 1.2, 8.4);
      arm.add(box(0.36, 0.8, 0.36, S.mats.steel, 0, 0.2, 0));
      const upper = new THREE.Group();
      upper.position.y = 0.58;
      upper.rotation.z = -0.7;
      upper.add(box(0.22, 1.55, 0.22, S.mats.paint, 0.42, 0.42, 0));
      upper.add(box(0.4, 0.18, 0.18, S.mats.dark, 0.8, 0.95, 0));
      arm.add(upper);
      g.add(arm);
      this.sceneryAnim.push({ mesh: upper, axis: 'z', speed: 0.32, min: -0.95, max: -0.45, swing: true, base: -0.7 });
    }

    // Parts-store racks and a bright inspection lane make the deck feel like
    // the station's workshop rather than a corridor of empty consoles.
    const laneMat = new THREE.MeshStandardMaterial({ color: 0x271d0c, emissive: 0xffc45a, emissiveIntensity: 0.5, roughness: 0.7 });
    g.add(box(48, 0.02, 0.1, laneMat, 0, 0.03, 1.1));
    g.add(box(0.1, 0.02, 24, laneMat, 0, 0.03, 0));
    this.sectionSign(g, 'FABRICATION', 'MACHINE SHOP · PRINT BAY · DRONES', 0, 4.7, B.maxZ - 0.82, Math.PI);
    this.sectionSign(g, 'PRINT BAY', 'ADDITIVE MANUFACTURING · PARTS', B.maxX - 0.82, 3.6, 4.0, -Math.PI / 2);
    this.sectionSign(g, 'MACHINE SHOP', 'REPAIR · WELD · ASSEMBLY', 0, 3.6, B.minZ + 0.9, 0);
    this.buildLiftAlcove(g, 'fabrication');
    this.buildLiftAlcove(g, 'fabrication', B.liftB, 'fabricationB');
  }

  // ---------- deck 12: observation and signals ----------
  buildObservation() {
    const B = AREAS.observation;
    const S = this.sectionShell(B, {
      wall: 0x5f7183, floor: 0x52616d, steel: 0x8ca0ae, paint: 0xd8b13c,
      accent: 0xa8dfff, screen: 0x8fe8ff, accentLight: 0xd0f4ff, light: 12, cream: 0xd3e2ea,
      windowFront: true,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.observation, S.mats);

    // Optical telescope on the west side of the gallery.
    const scope = new THREE.Group();
    scope.position.set(-14, 1.35, 2.4);
    scope.add(box(1.2, 1.35, 1.2, S.mats.steel, 0, -0.675, 0));
    scope.add(box(3.0, 0.3, 3.0, S.mats.dark, 0, -0.15, 0));
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 5.6, 18), S.mats.steel);
    tube.rotation.z = Math.PI / 2;
    tube.rotation.y = 0.18;
    tube.position.y = 2.05;
    scope.add(tube);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.68, 24), S.mats.screen);
    lens.position.set(-2.82, 2.05, 0);
    lens.rotation.y = -Math.PI / 2;
    scope.add(lens);
    for (const sx of [-1, 1]) scope.add(box(0.24, 1.3, 0.24, S.mats.steel, sx * 1.2, 0.45, 0));
    g.add(scope);

    // The dish is the visual landmark from the lift: a large, slowly tracking
    // receiver with a cold blue rim and a warm service lamp.
    const dishPivot = new THREE.Group();
    dishPivot.position.set(14, 0, -9.6);
    dishPivot.add(box(1.4, 2.2, 1.4, S.mats.dark, 0, 1.1, 0));
    const dish = new THREE.Mesh(new THREE.SphereGeometry(2.8, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), S.mats.steel);
    dish.position.y = 3.35;
    dish.rotation.x = -0.55;
    dishPivot.add(dish);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.08, 8, 40), S.mats.screen);
    rim.position.y = 3.35;
    rim.rotation.x = Math.PI / 2 - 0.55;
    dishPivot.add(rim);
    dishPivot.add(box(0.16, 2.4, 0.16, S.mats.paint, 0, 4.4, 0));
    g.add(dishPivot);
    this.sceneryAnim.push({ mesh: dishPivot, axis: 'y', speed: 0.12 });

    // A low holo ring and star-chart table between the consoles and gallery.
    const holo = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.045, 8, 48), S.mats.screen);
    holo.rotation.x = Math.PI / 2;
    holo.position.set(0, 1.9, -2.2);
    g.add(holo);
    const chart = box(4.8, 0.06, 2.2, new THREE.MeshStandardMaterial({
      color: 0x0a2430, emissive: 0x5fd6e8, emissiveIntensity: 0.85, roughness: 0.45,
    }), 0, 0.82, -2.2);
    g.add(chart);
    for (const [x, z] of [[-16, 6], [16, 6], [-10, -4]]) {
      const lamp = new THREE.PointLight(0x9fdcff, 4.8, 13, 2);
      lamp.position.set(x, 4.3, z);
      g.add(lamp);
    }

    this.sectionSign(g, 'OBSERVATION', 'LONG-RANGE WATCH · CREW RESPITE', 0, 5.0, B.maxZ - 0.82, Math.PI);
    this.sectionSign(g, 'SIGNAL LAB', 'COMMS · TELEMETRY · WATCH', 0, 3.6, B.minZ + 0.9, 0);
    this.sectionSign(g, 'COMMS ARRAY', 'DISH CONTROL · BEACON', B.maxX - 0.82, 3.6, -2.0, -Math.PI / 2);
    this.sectionSign(g, 'GALLERY', 'PLANET WATCH · QUIET DECK', B.minX + 0.82, 3.6, 4.0, Math.PI / 2);
    this.buildLiftAlcove(g, 'observation');
    this.buildLiftAlcove(g, 'observation', B.liftB, 'observationB');
  }

  buildEngineering() {
    const B = AREAS.engineering;
    const S = this.sectionShell(B, {
      wall: 0x9aa6ac, floor: 0x8f999f, steel: 0x8e9ba6, paint: 0xe0a23a,
      accent: 0x9fe0ff, screen: 0x6fd8ff, accentLight: 0xbfe4ff, light: 15, cream: 0xc8d0d4,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.engineering, S.mats);
    for (const z of [-4, 2]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 44, 12), S.mats.steel);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, B.height - 1.4, z);
      g.add(pipe);
      for (let x = -20; x <= 20; x += 10) g.add(box(0.32, 0.72, 0.5, S.mats.dark, x, B.height - 1.8, z));
    }
    this.sectionSign(g, 'ENGINEERING', 'POWER · BUS TIE · SERVICE WORKSHOPS', 0, 4.4, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'POWER HALL', 'GENERATORS 1-3 · BUS TIE', 0, 3.6, B.minZ + 0.62, 0);
    this.sectionSign(g, 'POWER DISTRIBUTION', 'BUS TIE · BREAKER GALLERY', B.minX + 0.62, 3.6, 9, Math.PI / 2);
    this.sectionSign(g, 'SERVICE WORKSHOPS', 'REPAIRS · CALIBRATION', B.maxX - 0.62, 3.6, -4, -Math.PI / 2);
    this.buildLiftAlcove(g, 'engineering');
    this.buildLiftAlcove(g, 'engineering', B.liftB, 'engineeringB');
  }

  buildHangar() {
    const B = AREAS.hangar;
    const S = this.sectionShell(B, {
      wall: 0xb9b3a6, floor: 0xa7a49b, steel: 0x8d9aa3, paint: 0xe0a23a,
      accent: 0xffbf6a, screen: 0x9fdcff, accentLight: 0xffd2a0, light: 18, cream: 0xd8d2c6,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.hangar, S.mats);
    // Bay doors on the outboard bulkhead, with a lit operating strip.
    for (const sx of [-1, 1]) {
      g.add(box(27, 8.4, 0.4, S.mats.steel, sx * 13.8, 4.2, B.minZ + 0.62));
      for (let i = 0; i < 12; i++) {
        g.add(box(1.3, 0.5, 0.06, S.mats.paint, sx * 13.8 - 12.1 + i * 2.2, 0.65, B.minZ + 0.86));
      }
    }
    g.add(box(0.4, 8.6, 0.5, S.mats.dark, 0, 4.3, B.minZ + 0.64));
    for (const sx of [-1, 1]) {
      for (const y of [2.1, 5.9]) g.add(box(26.7, 0.3, 0.14, S.mats.dark, sx * 13.8, y, B.minZ + 0.86));
      for (const i of [-2, -1, 1, 2]) g.add(box(0.16, 8.2, 0.14, S.mats.dark, sx * 13.8 + i * 4.5, 4.2, B.minZ + 0.86));
    }
    for (const sx of [-13, 0, 13]) {
      g.add(box(0.3, 0.3, 0.3, S.mats.glow, sx, 8.9, B.minZ + 0.9));
      const lamp = new THREE.PointLight(0x8fe8b0, 2.2, 6, 2);
      lamp.position.set(sx, 8.9, B.minZ + 1.4);
      g.add(lamp);
    }
    this.sectionSign(g, 'HANGAR BAY', 'DOCKS 1-4 · FUEL · STORES', 0, 5.2, B.minZ + 0.9, 0);
    this.sectionSign(g, 'FUEL DEPOT', 'PUMPS 1-2 · NO NAKED LIGHTS', B.maxX - 0.62, 3.6, 3, -Math.PI / 2);
    this.sectionSign(g, 'CARGO STORES', 'RACKS · CONTAINERS', B.minX + 0.62, 3.6, 6, Math.PI / 2);
    this.buildLiftAlcove(g, 'hangar');
    this.buildLiftAlcove(g, 'hangar', B.liftB, 'hangarB');
  }

  buildHabitat() {
    const B = AREAS.habitat;
    const S = this.sectionShell(B, {
      wall: 0xd6cbbd, floor: 0xc9b9a6, steel: 0x9aa4a8, paint: 0xd9a743,
      accent: 0xffd9a0, screen: 0xffc98a, accentLight: 0xffe0b8, light: 16, cream: 0xe4d9c8,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.habitat, S.mats);
    // Soft zone rugs and local practicals so the ring reads as separate living
    // rooms: canteen, commons, quarters, med bay and recreation.
    for (const [x, z, w, d, color] of [
      [-18, 3, 15, 10, 0x5a4632], [0, 1, 13, 12, 0x35434c], [20, 1, 13, 10, 0x4a3547],
      [-19, 7.8, 13, 8, 0x604a34], [8, 9, 15, 8, 0x51412d], [0, -11, 15, 7, 0x35434c], [-22, -9, 10, 7, 0x42535a],
    ]) {
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(x, 0.012, z);
      rug.receiveShadow = true;
      g.add(rug);
    }
    for (const [x, z, color] of [[8, 8.2, 0xffd49a], [-19, 8, 0xffc48a], [0, -11, 0xa8c8d8], [-22, -9, 0x9fc8e8]]) {
      const lamp = new THREE.PointLight(color, 6.5, 14, 2);
      lamp.position.set(x, 4.7, z);
      g.add(lamp);
      g.add(box(1.1, 0.08, 0.24, S.mats.glow, x, 4.75, z));
    }
    this.sectionSign(g, 'HABITAT RING', 'CANTEEN · QUARTERS · ARCADE', 0, 4.4, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'GALLEY / CANTEEN', 'HOT LINE · 12 SEATS · WATER', 12, 3.6, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'CREW COMMONS', 'TABLES · SOFT SEATING · VIEWING', -18, 3.6, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'CREW QUARTERS', 'BUNKS · LOCKERS · READING TABLE', 0, 3.6, B.minZ + 0.62, 0);
    this.sectionSign(g, 'ARCADE LOUNGE', 'HOLO-ARCADE · VR · VIEWING', 18, 3.6, B.minZ + 0.62, 0);
    this.sectionSign(g, 'MED BAY', 'TREATMENT · DIAGNOSTICS', B.minX + 0.62, 3.6, -6, Math.PI / 2);
    this.sectionSign(g, 'SHOPS', 'GENERAL · SNACKS · SUPPLY', 6, 3.6, B.maxZ - 0.62, Math.PI);
    this.buildGalleyLine(g, S);
    this.buildLiftAlcove(g, 'habitat');
    this.buildLiftAlcove(g, 'habitat', B.liftB, 'habitatB');
  }

  // The galley is where Deck 9A feeds itself. A staffed pass, a hot shelf, a
  // menu that turns over and a meal cart waiting for a runner give the canteen
  // the same lived-in activity the promenade store got.
  buildGalleyLine(g, S) {
    const x0 = 6, z0 = 13;
    const steel = S.mats.steel;
    const food = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.85, emissive: 0x442410, emissiveIntensity: 0.28 });
    const trayMat = new THREE.MeshStandardMaterial({ color: 0x9aa4a8, roughness: 0.45, metalness: 0.5 });
    const lampGlow = new THREE.MeshStandardMaterial({ color: 0x3a1f08, emissive: 0xff9a4a, emissiveIntensity: 1.4, roughness: 0.5 });

    // Raised hot shelf over the pass counter: trays, food and heat lamps.
    g.add(box(7.4, 0.07, 0.9, steel, x0, 1.82, z0));
    for (const dx of [-3.4, 3.4]) g.add(box(0.07, 0.84, 0.07, steel, x0 + dx, 1.4, z0 + 0.3));
    for (const dx of [-1.8, 0, 1.8]) {
      g.add(box(1.4, 0.08, 0.66, trayMat, x0 + dx, 1.89, z0 - 0.04));
      g.add(box(1.22, 0.1, 0.5, food, x0 + dx, 1.96, z0 - 0.04));
    }
    g.add(box(7.0, 0.07, 0.14, steel, x0, 2.58, z0 - 0.06));
    for (const dx of [-3.3, 3.3]) g.add(box(0.06, 0.7, 0.06, steel, x0 + dx, 2.24, z0 - 0.06));
    for (const dx of [-1.8, 0, 1.8]) {
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 12, 1, true), steel);
      shade.position.set(x0 + dx, 2.5, z0 - 0.06);
      g.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), lampGlow);
      bulb.position.set(x0 + dx, 2.4, z0 - 0.06);
      g.add(bulb);
    }
    this.sceneryAnim.push({ material: lampGlow, base: 1.35, amp: 0.22, speed: 1.9 });

    // Plate carousel at the east end of the line, turning slowly.
    const carousel = new THREE.Group();
    carousel.position.set(x0 + 3.0, 1.92, z0 - 0.04);
    carousel.add(box(0.8, 0.05, 0.8, steel, 0, 0, 0));
    for (const [dx, dz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 12), S.mats.cream);
      plate.position.set(dx, 0.05, dz);
      carousel.add(plate);
    }
    g.add(carousel);
    this.sceneryAnim.push({ mesh: carousel, axis: 'y', speed: 0.32 });

    // Steam over the trays: three puffs on their own rise-and-fade loop.
    this.galleySteam = [];
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xdfe8ea, transparent: true, opacity: 0.16, depthWrite: false }),
      );
      puff.position.set(x0 - 1.8 + i * 1.8, 2.22, z0 - 0.04);
      g.add(puff);
      this.galleySteam.push({ mesh: puff, base: 2.22, speed: 0.22 + i * 0.03, phase: i * 0.34 });
    }

    // A loaded meal cart at the east end, waiting for a runner.
    const cart = new THREE.Group();
    cart.position.set(15.6, 0, 11.2);
    cart.add(box(1.2, 0.72, 0.72, steel, 0, 0.74, 0));
    cart.add(box(1.16, 0.06, 0.68, S.mats.cream, 0, 1.12, 0));
    cart.add(box(0.9, 0.42, 0.54, S.mats.paint, 0, 1.36, 0));
    for (const dx of [-0.46, 0.46]) for (const dz of [-0.26, 0.26]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 10), S.mats.dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(dx, 0.13, dz);
      cart.add(wheel);
    }
    const beaconMat = new THREE.MeshStandardMaterial({ color: 0x2a1a08, emissive: 0xffc46a, emissiveIntensity: 1.1, roughness: 0.5 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), beaconMat);
    beacon.position.set(0.46, 1.64, 0);
    cart.add(beacon);
    g.add(cart);
    this.sceneryAnim.push({ material: beaconMat, base: 1.05, amp: 0.5, speed: 2.4 });

    // Trays and mugs left on the mess tables so the canteen reads as in use.
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.6 });
    const mugMat = new THREE.MeshStandardMaterial({ color: 0x4a5a62, roughness: 0.7 });
    for (const [tx, tz] of [[7, 8.2], [15, 8.2]]) {
      g.add(box(0.52, 0.04, 0.38, trayMat, tx, 0.82, tz));
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.025, 14), plateMat);
      plate.position.set(tx - 0.12, 0.855, tz);
      g.add(plate);
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.12, 10), mugMat);
      mug.position.set(tx + 0.16, 0.9, tz + 0.06);
      g.add(mug);
    }

    // Menu board on the back wall, turning its specials over like a working pass.
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.galleyMenu = { canvas, ctx, tex, nextIn: 34, index: 0 };
    this.drawGalleyMenu();
    const boardMat = new THREE.MeshStandardMaterial({
      map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.7,
    });
    g.add(box(3.16, 1.66, 0.06, S.mats.dark, x0, 3.1, 17.54));
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), boardMat);
    board.position.set(x0, 3.1, 17.5);
    board.rotation.y = Math.PI;
    g.add(board);
  }

  drawGalleyMenu() {
    const m = this.galleyMenu;
    if (!m) return;
    const specials = [
      ['PROTEIN LOAF · GREENS', 'ROOT HASH · GRAVY', 'NOODLE POT · MISO'],
      ['GRILLED ROOT VEG', 'BARLEY POT · HERBS', 'CITRUS TEA · HOT'],
      ['FISH CAKE · RICE', 'BEAN STEW · BREAD', 'SYNTH COFFEE · STRONG'],
      ['CURRY · FLATBREAD', 'PICKLED GREENS', 'JUICE · CHILLED'],
    ];
    const lines = specials[m.index % specials.length];
    const ctx = m.ctx;
    ctx.fillStyle = '#0d1418';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(217, 167, 67, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(5, 5, 502, 246);
    ctx.fillStyle = '#d9a743';
    ctx.font = 'bold 28px Segoe UI, Arial, sans-serif';
    ctx.fillText('GALLEY · HOT LINE', 22, 46);
    ctx.fillStyle = '#6f8794';
    ctx.font = '16px ui-monospace, Consolas, monospace';
    ctx.fillText(`SERVICE ${String((m.index % 4) + 1).padStart(2, '0')} · DECK 9A`, 22, 74);
    ctx.fillStyle = '#e4d9c8';
    ctx.font = '21px Segoe UI, Arial, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, 22, 118 + i * 38));
    ctx.fillStyle = '#5fa9bd';
    ctx.font = '15px ui-monospace, Consolas, monospace';
    ctx.fillText('MEAL CARTS · CREW MESS · WATER', 22, 232);
    m.tex.needsUpdate = true;
  }

  // ---------- deck 9: arboretum ----------
  buildArboretum() {
    const B = AREAS.arboretum;
    const S = this.sectionShell(B, {
      wall: 0x60776a, floor: 0x66766a, steel: 0x9aa9a0, paint: 0x9bd17a,
      accent: 0x9fffc0, screen: 0x8fe8b0, accentLight: 0xc4ffd6, light: 14, cream: 0xdbe8d9,
      windowFront: true,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.arboretum, S.mats);

    // Grow lamps and overhead irrigation mains give the 9B hall its own working
    // language instead of reusing the 9A habitat ring.
    const growMat = new THREE.MeshStandardMaterial({
      color: 0x211027, emissive: 0xd879ff, emissiveIntensity: 1.15, roughness: 0.5, metalness: 0.2,
    });
    for (const [x, z] of [[-8, 1.2], [0, 1.2], [8, 1.2], [-11, -6], [11, -6], [-22, 1.2], [22, 1.2]]) {
      g.add(box(2.4, 0.08, 0.24, growMat, x, 6.7, z));
      const lamp = new THREE.PointLight(0xffb0dc, 5.5, 9, 2);
      lamp.position.set(x, 6.1, z);
      g.add(lamp);
    }
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x557066, roughness: 0.55, metalness: 0.42 });
    for (const z of [-9.5, 0, 9.5]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 52, 8), pipeMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0, 7.3, z);
      g.add(pipe);
      for (const x of [-24, -12, 0, 12, 24]) g.add(box(0.18, 0.55, 0.18, pipeMat, x, 6.95, z));
    }

    // Painted aisles and soft mist read as a working garden rather than a
    // generic prop room. Both are shallow set dressing and never block feet.
    const pathMat = new THREE.MeshStandardMaterial({ color: 0x14271d, emissive: 0x8fe8b0, emissiveIntensity: 0.42, roughness: 0.8 });
    for (const z of [5.5, -1.2, 9.2]) g.add(box(51, 0.02, 0.08, pathMat, 0, 0.03, z));
    for (const x of [-15, -7.5, 0, 7.5, 15]) {
      const mist = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture('rgba(184,255,210,0.25)', 'rgba(184,255,210,0)'),
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.7,
      }));
      mist.position.set(x, 0.9, 1.7);
      mist.scale.set(2.6, 1.05, 1);
      g.add(mist);
    }
    for (const [x, z] of [[-20, 8.8], [14.5, 8.8]]) {
      const lamp = new THREE.PointLight(0xcfe8c0, 4.0, 12, 2);
      lamp.position.set(x, 3.1, z);
      g.add(lamp);
    }

    // A shaded rest terrace at the east orchard wall gives the bench real room
    // to sit, read or eat lunch under the grow lights.
    const restDeckMat = new THREE.MeshStandardMaterial({ color: 0x6a4a31, roughness: 0.9, metalness: 0.04 });
    const restDeck = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 6.4), restDeckMat);
    restDeck.rotation.x = -Math.PI / 2;
    restDeck.position.set(12, 0.014, 9.4);
    restDeck.receiveShadow = true;
    g.add(restDeck);
    for (const [x, z] of [[7.4, 6.9], [16.6, 6.9], [7.4, 11.9], [16.6, 11.9]]) {
      g.add(box(0.16, 3.1, 0.16, MAT.metal, x, 1.55, z));
    }
    for (let x = 7.4; x <= 16.6; x += 1.15) {
      g.add(box(0.1, 0.08, 5.0, restDeckMat, x, 3.12, 9.4));
    }
    const restLamp = new THREE.PointLight(0xffd0a0, 5.0, 10, 2);
    restLamp.position.set(12, 2.9, 9.4);
    g.add(restLamp);

    // The orchard tree grows out of the central bed; the bed carries the
    // collider, so the trunk can never be walked through.
    const tree = new THREE.Group();
    tree.position.set(-2.0, 0.92, 2.0);
    const bark = new THREE.MeshStandardMaterial({ color: 0x3b2a1d, roughness: 0.9 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, 3.4, 8), bark);
    trunk.position.y = 1.7;
    trunk.castShadow = true;
    tree.add(trunk);
    const canopyMats = [0x3f7d4d, 0x4b9158, 0x2f6b43].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 }));
    for (const [x, y, z, r, i] of [[0, 3.65, 0, 1.8, 0], [-1.25, 3.35, 0.4, 1.25, 1], [1.15, 3.45, -0.25, 1.2, 2], [0.2, 4.65, 0.1, 1.15, 1]]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), canopyMats[i]);
      leaf.position.set(x, y, z);
      leaf.castShadow = true;
      tree.add(leaf);
    }
    g.add(tree);

    this.sectionSign(g, 'ARBORETUM', 'ORCHARD · NURSERY · IRRIGATION', 0, 4.8, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'ORCHARD BAYS', 'OPEN GROWTH · CREW RESPITE', -3, 3.6, B.minZ + 0.9, 0);
    this.sectionSign(g, 'PROPAGATION', 'SEED VAULT · NURSERY', 16, 3.6, B.maxZ - 0.62, Math.PI);
    this.buildLiftAlcove(g, 'arboretum');
    this.buildLiftAlcove(g, 'arboretum', B.liftB, 'arboretumB');
  }

  buildCommand() {
    const B = AREAS.command;
    const S = this.sectionShell(B, {
      wall: 0x7d8a99, floor: 0x707c88, steel: 0x93a2af, paint: 0xd8b13c,
      accent: 0x8fd6ff, screen: 0x8fe8ff, accentLight: 0xa8d8ff, light: 13, cream: 0xc9d6de,
      windowFront: true,
    });
    const g = S.g;
    this.buildSectionProps(g, AREA_PROPS.command, S.mats);
    // command dais and holo ring
    g.add(box(8, 0.12, 5.4, S.mats.dark, 0, 0.06, -6.4));
    const holo = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.04, 8, 40), new THREE.MeshStandardMaterial({
      color: 0x0a2430, emissive: 0x5fd6e8, emissiveIntensity: 1.4, roughness: 0.4,
    }));
    holo.rotation.x = Math.PI / 2;
    holo.position.set(0, 2.2, -6.4);
    g.add(holo);
    this.sectionSign(g, 'COMMAND', 'BRIDGE · SECURITY · DATA CENTRE', 0, 4.6, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'BRIDGE', 'NAV · COMMS · TACTICAL', 0, 3.6, B.maxX - 0.62, -Math.PI / 2);
    this.sectionSign(g, 'SECURITY', 'MONITORING · ARMOURY', 12, 3.6, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'DATA CENTRE', 'CORE · BACKUP', 16, 3.6, B.minZ + 0.62, 0);
    this.buildLiftAlcove(g, 'command');
  }

  // Floor paint shared by the circuit and the recreation lane.
  deckMarkMaterials() {
    return {
      line: new THREE.MeshStandardMaterial({
        color: 0x0a2028, emissive: 0x62e6ff, emissiveIntensity: 1.1, roughness: 0.45, metalness: 0.25,
      }),
      amber: new THREE.MeshStandardMaterial({
        color: 0x241a06, emissive: 0xffc45a, emissiveIntensity: 1.2, roughness: 0.5, metalness: 0.2,
      }),
      curb: new THREE.MeshStandardMaterial({
        color: 0x142028, emissive: 0x2fbfe0, emissiveIntensity: 0.65, roughness: 0.7,
      }),
    };
  }

  // ---------- deck 11: the race complex ----------
  buildCircuit() {
    const B = AREAS.circuit;
    const S = this.sectionShell(B, {
      wall: 0x93a1ac, floor: 0xffffff, ceiling: 0x56646e, steel: 0x9dabb5, paint: 0xe0a23a,
      accent: 0x62e6ff, screen: 0x7fe8ff, accentLight: 0xb8ecff, light: 46, cream: 0xdce7ec,
      floorGlow: 0x141d26,
      wideRoof: true,
    });
    const g = S.g;
    this.buildSectionProps(g, CIRCUIT_PROPS, S.mats);

    const { line, amber, curb } = this.deckMarkMaterials();

    // The north hall is the circuit; the south edge keeps the pit lane and
    // paddock. Painted boundaries trace the whole 156 x 225 m hall so the
    // track has a visible scale from the lift.
    const trackWest = B.minX + 10;
    const trackEast = B.maxX - 12;
    const trackSouth = -2;
    const trackNorth = B.minZ + 10;
    const trackW = trackEast - trackWest;
    const trackD = trackSouth - trackNorth;
    const trackMid = (trackNorth + trackSouth) / 2;
    const trackMidX = (trackWest + trackEast) / 2;
    g.add(box(trackW, 0.02, 0.18, line, trackMidX, 0.025, trackSouth));
    g.add(box(0.18, 0.02, trackD, curb, trackWest, 0.025, trackMid));
    g.add(box(0.18, 0.02, trackD, curb, trackEast, 0.025, trackMid));
    g.add(box(trackW, 0.02, 0.12, curb, trackMidX, 0.025, trackNorth));
    for (let x = trackWest + 4; x <= trackEast - 4; x += 6) {
      g.add(box(1.4, 0.02, 0.09, amber, x, 0.032, trackSouth - 0.5));
    }
    // Start grid and pit boxes. The grid sits under the start gate on the
    // north straight, and the pit boxes stay in the south pit lane.
    const startX = RACE_TRACKS.velocity.start.x;
    const startGridZ = trackNorth + 3.0;
    for (let i = 0; i < 4; i++) {
      g.add(box(0.16, 0.02, 5, line, startX - 1.2 + i * 0.9, 0.04, startGridZ));
    }
    g.add(box(7.2, 0.02, 0.2, amber, startX, 0.04, startGridZ + 2.4));
    for (const [x, z, w, d] of [[-8, 16, 6, 4], [14, 16, 6, 4], [30, 12, 5, 4]]) {
      for (const [bx, bz, bw, bd] of [
        [x - w / 2, z - d / 2, w, 0.12], [x - w / 2, z + d / 2, w, 0.12],
        [x - w / 2, z, 0.12, d], [x + w / 2, z, 0.12, d],
      ]) g.add(box(bw, 0.025, bd, curb, bx, 0.035, bz));
    }
    // Pit-lane practicals. The track lamp grid stops at the south straight, so
    // without these the pit boxes, the bays and the lift landing lit by ambient
    // alone and the floor read as black in a hall this size.
    for (let x = -26; x <= 38; x += 8) {
      const lamp = new THREE.PointLight(0xdff0ff, 22, 24, 2);
      lamp.position.set(x, 5.6, 14);
      g.add(lamp);
      g.add(box(1.7, 0.07, 0.3, line, x, 6.05, 14));
      g.add(box(0.12, 0.7, 0.12, S.mats.steel, x, 6.4, 14));
    }


    // Bend markers sit flat on the floor at the centre of each 26 m corner
    // radius, so a driver reads the arc from the straight instead of finding
    // the apex by feel. They are paint, not obstacles.
    for (const [x, z] of [[4, -28], [86, -28], [4, -169], [86, -169]]) {
      const bend = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.05, 20), curb);
      bend.position.set(x, 0.03, z);
      g.add(bend);
    }
    // Track lighting. Three feeble lamps per row left the east straight and
    // both north corners reading far darker than the pit lane, so the grid now
    // covers five columns and runs the whole 225 m hall, corners included.
    for (let z = -190; z <= -6; z += 26) {
      for (const x of [-14, 16, 46, 76, 106]) {
        const lamp = new THREE.PointLight(0xdff0ff, 125, 34, 2);
        lamp.position.set(x, 7.2, z);
        g.add(lamp);
        g.add(box(1.9, 0.08, 0.34, line, x, 7.7, z));
        g.add(box(0.1, 0.6, 0.1, S.mats.steel, x, 8.1, z));
      }
    }
    // The south strip between the last track row and the pit lane, which the
    // grid stops short of.
    for (const x of [-14, 16, 46, 76, 106]) {
      const lamp = new THREE.PointLight(0xdff0ff, 125, 34, 2);
      lamp.position.set(x, 7.2, 6);
      g.add(lamp);
      g.add(box(1.9, 0.08, 0.34, line, x, 7.7, 6));
    }
    // The four 26 m bends sit between grid columns, so they get their own
    // practicals; without them the corners read a stop darker than the straights.
    for (const [x, z] of [
      [-16, -22], [-18, -46], [0, -18], [-18, -176], [-6, -192], [14, -192],
      [86, -192], [102, -176], [102, -158], [102, -14], [84, -6], [102, -34],
    ]) {
      const lamp = new THREE.PointLight(0xdff0ff, 120, 26, 2);
      lamp.position.set(x, 6.8, z);
      g.add(lamp);
      g.add(box(1.7, 0.08, 0.32, line, x, 7.3, z));
    }
    // High-bay lamps over the infield. The straights have their own pools, but
    // the middle of a 156 x 225 m hall was lit by ambient alone, which left the
    // floor, the roof structure and the paddock reading as a black hole. These
    // are fewer and much stronger than the track lamps, because light has to
    // fall eleven metres to reach the deck.
    for (let z = trackNorth + 34; z <= trackSouth - 40; z += 52) {
      for (const x of [trackWest + 44, trackEast - 44]) {
        const lamp = new THREE.PointLight(0xcbeaff, 120, 60, 1.8);
        lamp.position.set(x, 10.6, z);
        g.add(lamp);
        g.add(box(2.6, 0.12, 0.55, line, x, 11.6, z));
        g.add(box(0.14, 1.1, 0.14, S.mats.steel, x, 12.2, z));
      }
    }
    this.sectionSign(g, 'VELOCITY RING', 'RACE COMPLEX · DECK 11', -12, 5.2, B.minZ + 0.62, 0);
    this.sectionSign(g, 'GAUNTLET', 'TECHNICAL CIRCUIT · BRAKE EARLY', 12, 5.2, B.minZ + 0.62, 0);
    this.sectionSign(g, 'RACE COMPLEX', 'VELOCITY RING · GAUNTLET · PIT LANE', 0, 4.2, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'PIT LANE', 'M-3 · VECTOR · MULE', 20, 4.2, B.maxZ - 0.62, Math.PI);
    this.sectionSign(g, 'MARSHALLING', 'GRID · SCRUTINEERING', B.minX + 0.62, 4.4, -2, Math.PI / 2);
    this.buildLiftAlcove(g, 'circuit');
    this.buildLiftAlcove(g, 'circuit', B.liftB, 'circuitB');
  }

  // ---------- deck 13: recreation, range and training ----------
  // Racing moved to its own deck, so this hall is a compact range and drill
  // space again rather than the run-off for a 225 m circuit.
  buildRec() {
    const B = AREAS.rec;
    const S = this.sectionShell(B, {
      wall: 0x93a1ac, floor: 0xdbe3e8, ceiling: 0x56646e, steel: 0x9dabb5, paint: 0xe0a23a,
      accent: 0x62e6ff, screen: 0x7fe8ff, accentLight: 0xb8ecff, light: 40, cream: 0xdce7ec,
      floorGlow: 0x232f3b,
    });
    const g = S.g;
    this.buildSectionProps(g, REC_PROPS, S.mats);
    const { line, amber, curb } = this.deckMarkMaterials();

    // Backstop and target stands for the long range. The firing line sits on
    // the east side, so the lane runs the full width of the hall.
    g.add(box(0.5, 5.8, 14, S.mats.steel, B.minX + 1.4, 2.9, 8.2));
    g.add(box(0.12, 5.5, 13.2, amber, B.minX + 1.7, 2.9, 8.2));
    const targetWall = new THREE.MeshStandardMaterial({ color: 0x111b21, roughness: 0.8, metalness: 0.3 });
    g.add(box(0.42, 2.8, 12.4, targetWall, B.minX + 1.95, 1.4, 8.2));
    g.add(box(35.6, 0.02, 0.1, curb, -9.6, 0.034, 8));
    for (const x of [-24, -12, 0, 6]) {
      g.add(box(0.12, 0.02, 8.6, line, x, 0.036, 8));
      g.add(box(0.8, 0.06, 0.18, amber, x, 0.05, 8));
      const laneLamp = new THREE.PointLight(0xbfe2ff, 34, 22, 2);
      laneLamp.position.set(x, 5.8, 8);
      g.add(laneLamp);
    }
    // Training wing and arcade wall: the range lamps only reach the lane.
    for (const x of [-20, -10, 0, 10, 20]) {
      const lamp = new THREE.PointLight(0xbfe2ff, 34, 20, 2);
      lamp.position.set(x, 5.4, 13.5);
      g.add(lamp);
      g.add(box(1.8, 0.07, 0.3, line, x, 5.85, 13.5));
    }
    this.rangeTargets = [];
    for (let i = 0; i < REC_RANGE.targets.length; i++) {
      const t = REC_RANGE.targets[i];
      const tg = new THREE.Group();
      tg.position.set(t.x, 0, t.z);
      tg.add(box(0.34, t.y - 0.38, 0.5, S.mats.steel, 0, (t.y - 0.38) / 2, 0));
      const mat = new THREE.MeshBasicMaterial({ color: 0x62e6ff, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.58, 24), mat);
      mesh.position.y = t.y;
      mesh.rotation.y = Math.PI / 2;
      mesh.userData.targetIndex = i;
      tg.add(mesh);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.045, 6, 24), amber);
      ring.position.y = t.y;
      ring.rotation.y = Math.PI / 2;
      tg.add(ring);
      const lamp = new THREE.PointLight(0x62e6ff, 2.4, 4.5, 2);
      lamp.position.set(-0.5, t.y, 0);
      tg.add(lamp);
      g.add(tg);
      this.rangeTargets.push({ group: tg, mesh, mat, lamp, down: false, index: i });
    }

    // Training pads. The raised pads are jump gates; the rest are stride gates.
    this.trainingPads = [];
    for (let i = 0; i < TRAINING_GATES.length; i++) {
      const d = TRAINING_GATES[i];
      const pg = new THREE.Group();
      pg.position.set(d.x, 0, d.z);
      const padMat = new THREE.MeshStandardMaterial({
        color: 0x0d2229, emissive: 0x2fbfe0, emissiveIntensity: 0.7, roughness: 0.55,
      });
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.08, 24), padMat);
      pad.position.y = d.jump ? 0.48 : 0.04;
      pg.add(pad);
      for (const s of [-1, 1]) {
        const post = box(0.12, d.jump ? 1.8 : 0.55, 0.12, S.mats.steel, s * 1.1, d.jump ? 0.9 : 0.28, 0);
        pg.add(post);
      }
      if (d.jump) {
        const bar = box(2.4, 0.12, 0.12, amber, 0, 1.75, 0);
        pg.add(bar);
      }
      g.add(pg);
      this.trainingPads.push({ group: pg, mat: padMat, def: d, index: i });
    }

    // Wall display for the north bulkhead: range state, crew qualification
    // and the next drill. It gives the bench across from it something to face.
    const tvCanvas = document.createElement('canvas');
    tvCanvas.width = 512; tvCanvas.height = 288;
    const tvc = tvCanvas.getContext('2d');
    tvc.fillStyle = '#0a1218';
    tvc.fillRect(0, 0, 512, 288);
    tvc.strokeStyle = 'rgba(98, 230, 255, 0.5)';
    tvc.lineWidth = 4;
    tvc.strokeRect(6, 6, 500, 276);
    tvc.fillStyle = '#e0a23a';
    tvc.font = 'bold 30px Segoe UI, Arial, sans-serif';
    tvc.fillText('RANGE CONTROL · DECK 13', 22, 46);
    tvc.fillStyle = '#62e6ff';
    tvc.font = 'bold 20px ui-monospace, Consolas, monospace';
    tvc.fillText('LANE 1  CLEAR', 22, 92);
    tvc.fillText('LANE 2  CLEAR', 22, 124);
    tvc.fillText('LANE 3  CLEAR', 22, 156);
    tvc.fillText('LANE 4  CLEAR', 22, 188);
    tvc.fillStyle = '#dce7ec';
    tvc.font = '20px Segoe UI, Arial, sans-serif';
    tvc.fillText('CREW QUALIFICATION · SECTOR 13', 22, 226);
    tvc.fillStyle = '#6f8794';
    tvc.font = '16px ui-monospace, Consolas, monospace';
    tvc.fillText('NEXT DRILL 06:00 · RANGE OFFICER ANA', 22, 258);
    const tvTex = new THREE.CanvasTexture(tvCanvas);
    tvTex.colorSpace = THREE.SRGBColorSpace;
    g.add(box(3.5, 2.0, 0.1, S.mats.dark, 21.8, 3.0, 17.54));
    const tvMat = new THREE.MeshStandardMaterial({
      map: tvTex, emissiveMap: tvTex, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.55,
    });
    const tv = new THREE.Mesh(new THREE.PlaneGeometry(3.24, 1.8), tvMat);
    tv.position.set(21.8, 3.0, 17.48);
    tv.rotation.y = Math.PI;
    g.add(tv);
    g.add(box(0.24, 0.1, 0.06, S.mats.glow, 21.8, 2.02, 17.46));
    this.sectionSign(g, 'RECREATION', 'RANGE · TRAINING · DECK 13', 0, 4.2, B.minZ + 0.62, 0);
    this.sectionSign(g, 'LONG RANGE', '35 M · 1-4 GUNS · LMB FIRE', B.minX + 0.62, 4.4, 8.2, Math.PI / 2);
    this.sectionSign(g, 'LONG RANGE CONTROL', '1-4 GUNS · Q SWAP · LMB FIRE', 8.4, 3.9, 10.9, -Math.PI / 2);
    this.sectionSign(g, 'TRAINING WING', 'RUN · JUMP · SKILL', 8, 4.2, B.maxZ - 0.62, Math.PI);
    this.buildLiftAlcove(g, 'rec');
    this.buildLiftAlcove(g, 'rec', B.liftB, 'recB');
  }

  buildGateSet(parent, gates, title, sub, opts = {}) {
    const out = [];
    for (let i = 0; i < gates.length; i++) {
      const def = gates[i];
      const g = new THREE.Group();
      g.position.set(def.x, 0, def.z);
      g.rotation.y = def.rot || 0;
      const width = def.width || opts.width || 6.1;
      const height = def.height || opts.height || 3.4;
      const postX = width / 2 - 0.12;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x13242a, emissive: 0x2fbfe0, emissiveIntensity: 0.55, roughness: 0.5, metalness: 0.3,
      });
      for (const sx of [-postX, postX]) {
        g.add(box(0.16, height, 0.16, MAT.metal, sx, height / 2, 0));
        g.add(box(0.34, 0.16, 0.34, mat, sx, height, 0));
        g.add(box(0.5, 0.08, 0.5, MAT.metal, sx, 0.04, 0));
      }
      g.add(box(width, 0.2, 0.22, mat, 0, height + 0.02, 0));
      g.add(box(width - 0.4, 0.03, 0.36, mat, 0, 0.04, 0));
      const last = i === gates.length - 1;
      const tex = labelTexture(i === 0 ? 'START' : last ? 'FINISH' : `CHECKPOINT ${i}`, last ? `${title} · FINAL GATE` : sub);
      const signMat = new THREE.MeshStandardMaterial({
        map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.75, roughness: 0.6,
      });
      const signW = Math.max(3.2, Math.min(4.6, width * 0.56));
      for (const flip of [0, Math.PI]) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signW / 4), signMat);
        sign.position.set(0, height + 0.75, flip ? -0.02 : 0.02);
        sign.rotation.y = flip;
        g.add(sign);
      }
      parent.add(g);
      out.push({ group: g, mat });
    }
    return out;
  }

  buildExterior() {
    const g = this.areas.exterior;
    const B = AREAS.exterior;
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x6f7f89, roughness: 0.74, metalness: 0.36 });
    const hullDark = new THREE.MeshStandardMaterial({ color: 0x2b363d, roughness: 0.82, metalness: 0.28 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x9aa8b1, roughness: 0.48, metalness: 0.5 });
    const amber = new THREE.MeshStandardMaterial({ color: 0x3a1b09, emissive: 0xffb25a, emissiveIntensity: 1.35, roughness: 0.5 });
    const cyan = new THREE.MeshStandardMaterial({ color: 0x082b34, emissive: 0x62e6ff, emissiveIntensity: 1.25, roughness: 0.44 });
    const tetherMat = new THREE.MeshBasicMaterial({ color: 0x9fb7b4, transparent: true, opacity: 0.62 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x4b4540, roughness: 0.96, metalness: 0.04 });
    const oreMat = new THREE.MeshStandardMaterial({ color: 0x2b1208, emissive: 0xff8a45, emissiveIntensity: 0.9, roughness: 0.55 });

    // Station hull, running away from the port hatch in both directions.
    g.add(box(4.0, 18, 64, hullMat, -46.5, 9, 0));
    for (let z = -29; z <= 29; z += 4.8) {
      g.add(box(4.15, 0.12, 0.28, hullDark, -46.5, 9, z));
      g.add(box(0.1, 1.45, 2.5, amber, -48.55, 6.2, z + 1.4));
      g.add(box(0.1, 0.18, 2.7, metal, -48.51, 7.0, z + 1.4));
    }
    g.add(box(4.4, 0.5, 64, hullDark, -46.5, 17.9, 0));
    g.add(box(4.4, 0.5, 64, hullDark, -46.5, 0.1, 0));

    // The pressure collar and the little work porch the player exits onto.
    const collar = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.28, 10, 40), metal);
    collar.rotation.y = Math.PI / 2;
    collar.position.set(-48.55, 2.35, 0);
    g.add(collar);
    g.add(box(3.1, 0.36, 7.4, metal, -50.1, 1.88, 0));
    g.add(box(3.1, 0.25, 7.4, hullDark, -50.1, 1.62, 0));
    for (const z of [-3.9, -1.3, 1.3, 3.9]) {
      g.add(box(0.1, 1.05, 0.1, metal, -51.5, 2.35, z));
      g.add(box(0.1, 0.08, 2.7, metal, -51.5, 2.88, z));
    }
    this.sectionSign(g, 'PORT AIRLOCK', 'EVA · TETHER REQUIRED', -49.9, 5.35, 0, Math.PI / 2);

    // Tethers: two loose safety lines from the porch toward the work zone.
    const tether = (a, b) => {
      const curve = new THREE.CatmullRomCurve3([a, new THREE.Vector3((a.x + b.x) / 2, a.y + 1.2, (a.z + b.z) / 2), b]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.022, 5, false), tetherMat));
    };
    tether(new THREE.Vector3(-51.4, 2.85, 2.2), new THREE.Vector3(-60.5, 2.9, 15.8));
    tether(new THREE.Vector3(-51.4, 2.85, -2.2), new THREE.Vector3(-68, 2.7, -9.8));

    // A ferrous asteroid with an ore seam on the EVA approach.
    const asteroid = new THREE.Group();
    asteroid.position.set(-84, 4.6, 8);
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(5.8, 1), rockMat);
    rock.scale.set(1.08, 0.88, 0.92);
    rock.rotation.set(0.24, 0.6, -0.36);
    asteroid.add(rock);
    for (const [x, y, z, s] of [[-3.8, 1.6, 2.8, 1.8], [3.6, -1.4, 2.2, 1.4], [2.2, 3.3, -2.8, 1.5], [-2.2, -3.0, -2.0, 1.2]]) {
      const chip = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), rockMat);
      chip.position.set(x, y, z);
      chip.rotation.set(x, y, z);
      asteroid.add(chip);
    }
    for (const [y, z, s] of [[1.8, 3.8, 0.5], [0.4, 4.2, 0.34], [3.2, 3.1, 0.28], [-1.1, 3.7, 0.24]]) {
      const vein = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), oreMat);
      vein.position.set(3.2, y, z);
      vein.rotation.set(0.4, y, 0.2);
      asteroid.add(vein);
    }
    g.add(asteroid);
    this.sectionSign(g, 'ASTEROID FIELD', 'MINING · ORE SURVEY', -82, 8.3, 8, Math.PI / 2);

    // A civilian transport, nose toward the station and cargo hatch facing EVA.
    const transport = new THREE.Group();
    transport.position.set(-68, 0, -18);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.5, 10.5, 14), metal);
    body.rotation.x = Math.PI / 2;
    body.position.y = 2.5;
    transport.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.35, 3.2, 14), metal);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 2.5, 6.8);
    transport.add(nose);
    const cockpit = box(3.0, 1.25, 2.8, cyan, 0, 3.9, 4.6);
    transport.add(cockpit);
    for (const side of [-1, 1]) {
      const wing = box(5.5, 0.32, 3.4, hullDark, side * 3.3, 2.4, -0.2);
      transport.add(wing);
      const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 1.5, 10), hullDark);
      engine.rotation.x = Math.PI / 2;
      engine.position.set(side * 2.6, 1.9, -5.9);
      transport.add(engine);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.3, 10), new THREE.MeshBasicMaterial({ color: 0x8fe8ff }));
      flame.rotation.x = -Math.PI / 2;
      flame.position.set(side * 2.6, 1.9, -6.7);
      transport.add(flame);
    }
    transport.add(box(4.2, 0.28, 4.2, amber, 0, 1.1, -1.2));
    g.add(transport);
    this.sectionSign(g, 'CIVILIAN TRANSPORT', 'CARGO · CREW ROTATION', -68, 7.0, -23.5, Math.PI);

    // Security sweep beacon with a visible scan fan.
    const beacon = new THREE.Group();
    beacon.position.set(-60.5, 0, 20);
    beacon.add(box(2.0, 5.2, 2.0, hullDark, 0, 2.6, 0));
    beacon.add(box(2.8, 0.3, 2.8, metal, 0, 0.2, 0));
    const scan = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 3.6, 7.5, 18, 1, true), new THREE.MeshBasicMaterial({
      color: 0x62e6ff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false,
    }));
    scan.position.set(0, 4.0, 0);
    beacon.add(scan);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), cyan);
    lens.position.set(0, 5.35, 0);
    beacon.add(lens);
    g.add(beacon);
    this.sectionSign(g, 'SECURITY SWEEP', 'PATROL · SENSOR BLIND SIDE', -60.5, 7.4, 20, Math.PI);

    // Hull breach survey marker, close enough to make going outside feel worth it.
    g.add(box(1.6, 4.5, 1.6, hullDark, -50.6, 2.25, -27));
    g.add(box(0.16, 3.0, 0.55, amber, -50.6, 3.0, -27));
    g.add(box(0.6, 0.12, 1.2, amber, -50.6, 4.55, -27));
    this.sectionSign(g, 'HULL BREACH', 'SCAN · ENGINEERING UPLINK', -50.6, 7.1, -27, Math.PI / 2);

    // Work rings. These are the visual anchor for each prompt and use the same
    // coordinates as EVA_TASKS in eva.js.
    const sites = [EVA_SITES.mine, EVA_SITES.security, EVA_SITES.transport, EVA_SITES.hull];
    sites.forEach((s, i) => {
      const mat = i === 0 ? amber : i === 3 ? amber : cyan;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.055, 8, 36), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(s.x, s.y, s.z);
      g.add(ring);
      g.add(box(0.08, 1.5, 0.08, metal, s.x, s.y - 0.75, s.z));
      const l = new THREE.PointLight(i === 0 ? 0xffb45a : 0x62e6ff, 2.2, 7, 2);
      l.position.set(s.x, s.y + 0.8, s.z);
      g.add(l);
    });

    // A few distant lights and a loose service gantry make the volume readable.
    for (const [x, z] of [[-92, -20], [-99, 22], [-73, 31]]) {
      const mark = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffc56a }));
      mark.position.set(x, 5.2, z);
      g.add(mark);
    }
    for (const z of [-34, 34]) g.add(box(26, 0.22, 0.22, metal, -61, 11.5, z));

    // The far side of the volume is intentionally open; the playable bounds
    // stop the player before the starfield turns into an endless swim.
    g.add(box(0.3, 0.3, 1, hullDark, B.minX + 1, 0.1, 0));
  }

  buildRaceGates() {
    this.raceSets = {
      ...this.raceSets,
      velocity: this.buildGateSet(this.areas.circuit, RACE_TRACKS.velocity.gates, 'VELOCITY RING', 'DECK 11 · RACE COMPLEX', {
        width: RACE_TRACKS.velocity.gateWidth, height: RACE_TRACKS.velocity.gateHeight,
      }),
      gauntlet: this.buildGateSet(this.areas.circuit, RACE_TRACKS.gauntlet.gates, 'GAUNTLET', 'DECK 11 · RACE COMPLEX', {
        width: RACE_TRACKS.gauntlet.gateWidth, height: RACE_TRACKS.gauntlet.gateHeight,
      }),
    };
    // Checkpoint arches belong to an event, not to the deck's everyday
    // scenery. Keep every set hidden until a race is actually deployed.
    for (const set of Object.values(this.raceSets)) for (const r of set) r.group.visible = false;
    this.raceNext = -1;
    this.raceTrack = 'velocity';
  }

  hideRaceGates() {
    for (const set of Object.values(this.raceSets || {})) {
      for (const r of set) r.group.visible = false;
    }
    this.raceNext = -1;
  }

  setRaceTrack(trackId) {
    if (!this.raceSets[trackId]) return;
    this.raceTrack = trackId;
    for (const [id, set] of Object.entries(this.raceSets)) {
      for (const r of set) r.group.visible = id === trackId;
    }
    this.setRaceState(-1);
  }

  setRaceState(next) {
    const set = this.raceSets[this.raceTrack];
    if (!set) return;
    this.raceNext = next;
    set.forEach((r, i) => {
      const col = i === next ? 0xffc45a : i < next ? 0x49ff8a : 0x2fbfe0;
      r.mat.emissive.setHex(col);
      r.mat.emissiveIntensity = i === next ? 1.4 : 0.5;
    });
  }

  flashRaceGate(i) {
    const set = this.raceSets[this.raceTrack];
    const r = set && set[i];
    if (r) r.mat.emissiveIntensity = 2.4;
  }

  resetRangeTargets() {
    for (const t of this.rangeTargets || []) {
      t.down = false;
      t.mesh.visible = true;
      t.mat.color.setHex(0x62e6ff);
      if (t.lamp) t.lamp.intensity = 2.4;
    }
  }

  raycastRange(opts = {}) {
    if (!this.rangeTargets) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const meshes = this.rangeTargets.filter((t) => !t.down).map((t) => t.mesh);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) {
      this.lastRangeHit = hit.point.clone();
      const index = hit.object.userData.targetIndex;
      return this.rangeTargets[index] || null;
    }

    // Easy aim assist: if the crosshair is merely near a target, pick the
    // screen-closest one. This is deliberately generous so a new shooter can
    // learn the lane without pixel-perfect tracking at 35 m.
    const assist = Number(opts.assist) || 0;
    if (assist > 0) {
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      let best = null;
      let bestDist = assist;
      for (const t of this.rangeTargets) {
        if (t.down) continue;
        const world = t.mesh.getWorldPosition(new THREE.Vector3());
        const dir = world.clone().sub(this.camera.position);
        if (dir.dot(forward) <= 0.2) continue;
        const ndc = world.clone().project(this.camera);
        if (Math.abs(ndc.z) > 1) continue;
        const dist = Math.hypot(ndc.x, ndc.y);
        if (dist < bestDist) {
          best = t;
          bestDist = dist;
          this.lastRangeHit = world;
        }
      }
      if (!best) this.lastRangeHit = null;
      return best;
    }

    this.lastRangeHit = null;
    return null;
  }

  // Click-to-talk: the crew rigs are the pick targets. The caller decides how
  // close the player has to be; this only reports who the pointer is over.
  pickCrew(x = 0, y = 0, npcs = []) {
    if (!npcs.length) return null;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const hit = ray.intersectObjects(npcs.map((n) => n.group), true)[0];
    if (!hit) return null;
    let o = hit.object;
    while (o && !o.userData.crewId) o = o.parent;
    return o ? o.userData.crewId : null;
  }

  rangeShotFromCamera(target, spec = {}) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const from = this.camera.position.clone();
    const reach = spec.reach || 120;
    const to = target && this.lastRangeHit ? this.lastRangeHit.clone() : ray.ray.at(reach, new THREE.Vector3());
    this.rangeShot(from, to, spec.color);
  }

  flashTrainingGate(i) {
    const p = this.trainingPads && this.trainingPads[i];
    if (p) p.mat.emissiveIntensity = 2.4;
  }

  hitRangeTarget(target) {
    if (!target) return;
    target.down = true;
    target.mesh.visible = false;
    if (target.lamp) target.lamp.intensity = 0;
  }

  rangeShot(from, to, color = 0x8fe8ff) {
    const geom = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const tracer = new THREE.Line(geom, mat);
    this.areas.rec.add(tracer);
    setTimeout(() => {
      this.areas.rec.remove(tracer);
      geom.dispose();
      mat.dispose();
    }, 80);
  }

  setTrainingState(next) {
    for (const p of this.trainingPads || []) {
      const col = p.index === next ? 0xffc45a : p.index < next ? 0x49ff8a : 0x2fbfe0;
      p.mat.emissive.setHex(col);
      p.mat.emissiveIntensity = p.index === next ? 1.5 : 0.6;
    }
  }

  buildLiftAlcove(parent, id, lift = AREAS[id].lift, key = id) {
    const def = AREAS[id];
    const g = new THREE.Group();
    g.position.set(lift.x, 0, lift.z);
    g.rotation.y = lift.rot;
    const frame = new THREE.MeshStandardMaterial({ color: 0xaeb9c2, roughness: 0.4, metalness: 0.4 });
    const panel = new THREE.MeshStandardMaterial({ color: 0x39454f, emissive: 0x10202a, emissiveIntensity: 0.8, roughness: 0.5 });
    g.add(box(3.0, 4.6, 0.18, frame, 0, 2.3, -0.72));
    for (const s of [-1, 1]) {
      g.add(box(0.18, 4.6, 1.5, frame, s * 1.5, 2.3, 0));
      g.add(box(0.1, 4.2, 1.4, panel, s * 1.42, 2.3, 0));
    }
    g.add(box(3.0, 0.3, 1.5, frame, 0, 4.55, 0));
    const doors = [];
    for (const s of [-1, 1]) {
      const d = box(1.36, 4.15, 0.1, panel, s * 0.69, 2.1, 0.72);
      g.add(d);
      doors.push({ mesh: d, s });
    }
    const bank = lift.bank || 'A';
    const signTex = labelTexture(`LIFT ${bank}`, `${def.short} · DECKS 1-12`);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.6,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), signMat);
    sign.position.set(0, 4.02, 0.83);
    g.add(sign);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x08222a, emissive: 0x62e6ff, emissiveIntensity: 1.4 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), lampMat);
    lamp.position.set(1.12, 3.3, 0.8);
    g.add(lamp);
    const light = new THREE.PointLight(0x8fd8ef, 1.1, 6, 2);
    light.position.set(0, 2.6, 1.1);
    g.add(light);
    parent.add(g);
    this.lifts[key] = { group: g, doors, open: 0, flash: 0, lampMat, light };
  }

  setDoorState(id, open, status) {
    const d = this.moduleDoors?.[id];
    if (!d) return;
    const slide = d.panelW * Math.max(0, Math.min(1, open)) * 0.96;
    d.left.position.x = d.baseLeft - slide;
    d.right.position.x = d.baseRight + slide;
    if (d.lampMat) {
      const color = status === 'ok' ? 0x49ff8a : status === 'obstruct' ? 0xffb43c : 0xff3b2f;
      d.lampMat.emissive.setHex(color);
      d.lampMat.emissiveIntensity = (status === 'power' || status === 'lock')
        ? 1.1 + Math.abs(Math.sin(this.clock * 7)) * 1.6
        : status === 'obstruct' ? 1.6 : 1.0;
    }
  }

  // ---------- route ribbon and focus ring ----------
  buildRoute() {
    const tex = chevronTexture();
    this.routeMat = new THREE.MeshBasicMaterial({
      map: tex, color: 0x8ff2ff, transparent: true, opacity: 0.8,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const geo = new THREE.PlaneGeometry(0.95, 0.68);
    geo.rotateX(-Math.PI / 2);
    this.routeChevrons = [];
    this.routeGroup = new THREE.Group();
    for (let i = 0; i < 150; i++) {
      const m = new THREE.Mesh(geo, this.routeMat);
      m.visible = false;
      this.routeGroup.add(m);
      this.routeChevrons.push(m);
    }
    this.scene.add(this.routeGroup);
  }

  setRoute() {
    // The deck-wide chevron trail was replaced by the single guide arrow above
    // the player's head. Keep this as a harmless no-op for older callers.
    for (const m of this.routeChevrons || []) m.visible = false;
  }

  buildGuideArrow() {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffc15a, emissive: 0xff9b2f, emissiveIntensity: 1.35,
      roughness: 0.32, metalness: 0.25,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0x2a1706, emissive: 0x120900, emissiveIntensity: 0.35,
      roughness: 0.7, metalness: 0.15,
    });
    this.guideMat = mat;
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';

    // A real world-space pointer: gold faces, dark extruded sides and a
    // downward slope toward the objective. Local +Z is the direction of travel,
    // so the group yaw can follow the waypoint without any screen-space flip.
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.42);
    shape.lineTo(-0.3, 0.02);
    shape.lineTo(-0.11, 0.02);
    shape.lineTo(-0.11, -0.38);
    shape.lineTo(0.11, -0.38);
    shape.lineTo(0.11, 0.02);
    shape.lineTo(0.3, 0.02);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.18, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2,
    });
    geo.center();
    geo.rotateX(Math.PI / 2);

    const arrow = new THREE.Mesh(geo, [mat, edgeMat]);
    arrow.castShadow = false;
    g.add(arrow);

    g.scale.setScalar(0.7);
    g.visible = false;
    this.scene.add(g);
    this.guideArrow = g;
    this.guideYaw = 0;

    // A compact distance card gives the marker a readable scale without
    // covering the deck. It stays screen-facing, while the arrow itself is 3D.
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    this.guideDistCanvas = c;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.guideDistTexture = tex;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false, depthTest: false,
    }));
    spr.scale.set(0.9, 0.34, 1);
    spr.visible = false;
    spr.renderOrder = 20;
    this.scene.add(spr);
    this.guideDist = spr;
    this.guideDistM = null;
    this.updateGuideDistance(0);
  }

  updateGuideDistance(dist) {
    const meters = Math.max(0, Math.round(dist));
    if (meters === this.guideDistM) return;
    this.guideDistM = meters;
    const c = this.guideDistCanvas;
    if (!c) return;
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(4,10,14,0.9)';
    g.fillRect(8, 10, 240, 72);
    g.strokeStyle = 'rgba(232,176,75,0.76)';
    g.lineWidth = 3;
    g.strokeRect(8, 10, 240, 72);
    g.fillStyle = '#ffcf7a';
    g.font = 'bold 38px ui-monospace, Consolas, monospace';
    g.fillText(`${meters} M`, 20, 53);
    g.fillStyle = '#8fb6c8';
    g.font = 'bold 15px ui-monospace, Consolas, monospace';
    g.fillText('TO OBJECTIVE', 20, 72);
    this.guideDistTexture.needsUpdate = true;
  }

  buildFocusRing() {
    this.focusMat = new THREE.MeshBasicMaterial({
      color: 0xffd27a, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide,
    });
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.74, 36), this.focusMat);
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const tick = box(0.08, 0.01, 0.26, this.focusMat, Math.sin(a) * 0.98, 0, Math.cos(a) * 0.98);
      tick.rotation.y = a;
      g.add(tick);
    }
    const glow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 0.5, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }),
    );
    glow.position.y = 0.26;
    g.add(glow);
    g.visible = false;
    this.scene.add(g);
    this.focusRing = g;
    this.focusGlow = glow;
  }

  setFocus(f) {
    if (!this.focusRing) return;
    if (!f || f.x === undefined) {
      this.focusRing.visible = false;
      return;
    }
    this.focusRing.visible = true;
    this.focusRing.position.set(f.x, (f.y || 0) + 0.04, f.z);
    this.focusMat.color.setHex(f.enabled ? 0xffd27a : 0xff6a52);
    this.focusGlow.material.color.setHex(f.enabled ? 0xffd27a : 0xff6a52);
  }

  buildWindowWall(root) {
    const z = DECK.maxZ;
    // sill, header (these cast, so sunlight only comes through the glass)
    for (const b of [box(DECK_W, 1.15, 0.5, MAT.hull, DECK_CX, 0.57, z - 0.25), box(DECK_W, 1.4, 0.5, MAT.hull, DECK_CX, 7.3, z - 0.25)]) {
      b.castShadow = true;
      root.add(b);
    }
    // ribs
    for (let x = DECK.minX; x <= DECK.maxX; x += 9) {
      const rib = box(0.55, 8, 0.6, MAT.metalLight, x, 4, z - 0.3);
      rib.castShadow = true;
      root.add(rib);
    }
    // glass panes
    for (let x = DECK.minX + 4.5; x <= DECK.maxX - 4.5; x += 9) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 5.4), MAT.glass);
      pane.position.set(x, 3.9, z - 0.12);
      pane.rotation.y = Math.PI;
      root.add(pane);
      // upper fixing bar
      root.add(box(8.2, 0.12, 0.2, MAT.metal, x, 6.62, z - 0.2));
    }
    // handrail along the glass
    root.add(box(DECK_W - 1.2, 0.09, 0.09, MAT.metalLight, DECK_CX, 1.05, z - 0.9));
    for (let x = DECK.minX + 1; x < DECK.maxX; x += 3.4) {
      root.add(box(0.09, 1.05, 0.09, MAT.metalLight, x, 0.52, z - 0.9));
    }
  }

  buildModuleWall(root) {
    const z = DECK.minZ;
    const wall = box(DECK_W, 8, 0.4, MAT.hull, DECK_CX, 4, z - 0.2);
    wall.castShadow = true;
    wall.receiveShadow = true;
    root.add(wall);
    root.add(box(DECK_W, 0.5, 0.5, MAT.metal, DECK_CX, 0.25, z + 0.25));
    root.add(box(DECK_W, 0.4, 0.5, MAT.metal, DECK_CX, 7.8, z + 0.25));

    // pipe run
    for (let i = 0; i < 3; i++) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, DECK_W, 8), MAT.metalLight);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(DECK_CX, 7.05 - i * 0.28, z + 0.55);
      root.add(pipe);
    }

    const recessMat = new THREE.MeshStandardMaterial({
      color: 0x050a0e, emissive: 0x0a2630, emissiveIntensity: 0.3, roughness: 0.85,
    });
    for (const m of MODULES) {
      // recessed doorway with a dark service vestibule behind the sliding panels
      root.add(box(m.w, 3.4, 0.35, MAT.metal, m.x, 1.7, z + 0.22));
      root.add(box(m.w - 1.5, 2.7, 0.2, recessMat, m.x, 1.35, z + 0.24));
      // frame glow: a border, not a plate, so the leaves stay visible and the
      // breakers on the same bulkhead are not covered by the door.
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x101820, emissive: 0x2f7f96, emissiveIntensity: 1.1 });
      root.add(box(m.w, 0.22, 0.12, frameMat, m.x, 2.86, z + 0.5));
      root.add(box(m.w, 0.22, 0.12, frameMat, m.x, 0.11, z + 0.5));
      root.add(box(0.22, 2.95, 0.12, frameMat, m.x - m.w / 2 + 0.35, 1.475, z + 0.5));
      root.add(box(0.22, 2.95, 0.12, frameMat, m.x + m.w / 2 - 0.35, 1.475, z + 0.5));

      // Two sliding leaves. Game owns the open fraction and access state.
      const panelW = (m.w - 1.5) / 2;
      const left = box(panelW, 2.7, 0.16, MAT.hullDark, m.x - panelW / 2, 1.35, z + 0.42);
      const right = box(panelW, 2.7, 0.16, MAT.hullDark, m.x + panelW / 2, 1.35, z + 0.42);
      left.receiveShadow = true;
      right.receiveShadow = true;
      root.add(left);
      root.add(right);

      const lampMat = new THREE.MeshStandardMaterial({
        color: 0x063016, emissive: 0x49ff8a, emissiveIntensity: 1.1, roughness: 0.5,
      });
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), lampMat);
      lamp.position.set(m.x + (m.w / 2 - 0.55), 2.75, z + 0.58);
      root.add(lamp);
      root.add(box(0.38, 0.52, 0.08, MAT.metal, m.x + (m.w / 2 - 0.55), 1.35, z + 0.58));

      this.moduleDoors[m.id] = {
        left, right, baseLeft: m.x - panelW / 2, baseRight: m.x + panelW / 2, panelW, lampMat,
      };

      // sign
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshStandardMaterial({
        map: labelTexture(m.label, 'DECK 7'), emissiveMap: labelTexture(m.label, 'DECK 7'), emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.6,
      }));
      sign.position.set(m.x, 3.65, z + 0.6);
      root.add(sign);
    }
  }

  buildEnds(root) {
    // -x: airlock bulkhead, built around the round door
    const endWalls = [
      box(0.4, 8, 9.4, MAT.hull, DECK.minX + 0.2, 4, -7.3),
      box(0.4, 8, 9.4, MAT.hull, DECK.minX + 0.2, 4, 7.3),
      box(0.4, 2.5, 5.2, MAT.hull, DECK.minX + 0.2, 6.75, 0),
      box(0.4, 0.32, 5.2, MAT.hull, DECK.minX + 0.2, 0.16, 0),
    ];
    for (const w of endWalls) {
      w.castShadow = true;
      w.receiveShadow = true;
      root.add(w);
    }
    const frame = new THREE.Mesh(new THREE.TorusGeometry(AIRLOCK.r + 0.35, 0.28, 10, 40), MAT.metalLight);
    frame.rotation.y = Math.PI / 2;
    frame.position.set(DECK.minX + 0.45, 2.9, AIRLOCK.z);
    root.add(frame);

    // door pivots on a hinge to swing inward
    const pivot = new THREE.Group();
    pivot.position.set(DECK.minX + 0.5, 2.9, AIRLOCK.z + AIRLOCK.r);
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x7a8792, roughness: 0.6, metalness: 0.5 });
    const door = new THREE.Mesh(new THREE.CylinderGeometry(AIRLOCK.r, AIRLOCK.r, 0.34, 32), doorMat);
    door.rotation.x = Math.PI / 2;
    door.position.set(0, 0, -AIRLOCK.r);
    door.castShadow = true;
    pivot.add(door);
    // hazard stripes across the door
    for (let i = -2; i <= 2; i++) {
      const stripe = box(0.5, 0.05, AIRLOCK.r * 1.6, MAT.paint, 0, 0.18, -AIRLOCK.r + i * 0.75);
      door.add(stripe);
    }
    const wheel = new THREE.Group();
    wheel.position.set(0, 0, 0.25);
    const handwheel = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 20), MAT.metal);
    wheel.add(handwheel);
    for (let i = 0; i < 3; i++) {
      const spoke = box(0.82, 0.06, 0.06, MAT.metalLight, 0, 0, 0);
      spoke.rotation.z = (i / 3) * Math.PI;
      wheel.add(spoke);
    }
    pivot.add(wheel);
    this.airlockWheel = wheel;
    const airLamp = new THREE.MeshStandardMaterial({ color: 0x2a0d08, emissive: 0xff4a2c, emissiveIntensity: 1.6 });
    const airBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), airLamp);
    airBeacon.position.set(DECK.minX + 1.3, 5.1, AIRLOCK.z + 1.5);
    root.add(airBeacon);
    this.airlockLampMat = airLamp;
    this.doorPivot = pivot;
    root.add(pivot);

    // +x: observation end
    const endWall = box(0.4, 8, 24, MAT.hull, DECK.maxX - 0.2, 4, 0);
    endWall.castShadow = true;
    endWall.receiveShadow = true;
    root.add(endWall);
    for (let z = -9; z <= 9; z += 6) {
      const rib = box(0.6, 8, 0.5, MAT.metalLight, DECK.maxX - 0.45, 4, z);
      root.add(rib);
    }
  }

  buildFloorMarks(root) {
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xd8b13c, roughness: 0.8, emissive: 0x3a2c08, emissiveIntensity: 0.4 });
    for (const z of [-9.6, 9.6]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(DECK_W - 0.6, 0.14), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(DECK_CX, 0.012, z);
      root.add(line);
    }
    // Dashed spine paint from one lift lobby to the other. The open hall now
    // has a visible corridor to follow, matching the signs and the deck plan.
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0x14323c, emissive: 0x62d8ff, emissiveIntensity: 0.55, roughness: 0.7,
    });
    for (let x = DECK.minX + 2.4; x <= DECK.maxX - 2.4; x += 3) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.12), spineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.013, 0.9);
      root.add(dash);
    }
    // Short spurs join each lift landing to the spine, so stepping out of the
    // lift gives the player a painted line to follow instead of an open hall.
    for (const lift of [AREAS.promenade.lift, AREAS.promenade.liftB]) {
      const p = lift.route || lift.spawn || lift;
      const dir = Math.sign(0.9 - p.z);
      for (let d = 1; d < Math.abs(0.9 - p.z); d += 2.8) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.6), spineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(p.x, 0.014, p.z + dir * d);
        root.add(dash);
      }
    }
    // hazard band at the airlock
    for (let i = 0; i < 8; i++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.34), lineMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.rotation.z = 0.5;
      stripe.position.set(DECK.minX + 2.2 - (i % 2) * 0.5, 0.013, -1.6 + i * 0.45);
      root.add(stripe);
    }
    // deck stencil
    const stencil = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.6), new THREE.MeshStandardMaterial({
      map: labelTexture('DECK 7', 'HELIX STATION · 0.6 G'),
      transparent: true, opacity: 0.55, roughness: 1, depthWrite: false,
    }));
    stencil.rotation.x = -Math.PI / 2;
    stencil.rotation.z = Math.PI;
    stencil.position.set(-6, 0.014, 4.5);
    root.add(stencil);
  }

  buildProps(root) {
    // crates
    for (const c of CRATES) {
      const m = box(c.w, c.h, c.d, MAT.crate, c.x, c.h / 2, c.z, c.rot);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);
      const bandMat = new THREE.MeshStandardMaterial({ color: 0xb08a3a, roughness: 0.8 });
      const band = box(c.w + 0.04, 0.12, c.d + 0.04, bandMat, c.x, c.h * 0.7, c.z, c.rot);
      root.add(band);
    }
    for (const b of BENCHES) {
      const seat = box(b.w, 0.16, b.d, MAT.metalLight, b.x, 0.46, b.z);
      seat.castShadow = true;
      seat.receiveShadow = true;
      root.add(seat);
      for (const dx of [-b.w / 2 + 0.5, 0, b.w / 2 - 0.5]) {
        root.add(box(0.12, 0.46, 0.12, MAT.metal, b.x + dx, 0.23, b.z - 0.3));
        root.add(box(0.12, 0.46, 0.12, MAT.metal, b.x + dx, 0.23, b.z + 0.3));
      }
    }
    for (const p of PLANTERS) {
      const tub = box(p.w, 0.6, p.d, MAT.metal, p.x, 0.3, p.z);
      tub.castShadow = true;
      tub.receiveShadow = true;
      root.add(tub);
      for (let i = 0; i < 5; i++) {
        const h = 0.5 + Math.random() * 0.6;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.26, h, 6), MAT.green);
        leaf.position.set(p.x - 0.7 + (i % 3) * 0.7, 0.6 + h / 2, p.z - 0.3 + Math.floor(i / 3) * 0.6);
        leaf.castShadow = true;
        root.add(leaf);
      }
    }
  }

  buildConsole(root) {
    const c = CONSOLE;
    root.add(box(3.6, 1.1, 1.4, MAT.metal, c.x, 0.55, c.z));
    const top = box(3.7, 0.1, 1.5, MAT.metalLight, c.x, 1.12, c.z);
    top.castShadow = true;
    top.receiveShadow = true;
    root.add(top);

    for (const dx of [-1.05, 0, 1.05]) {
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), MAT.screen);
      screen.position.set(c.x + dx, 1.62, c.z - 0.12);
      screen.rotation.x = -0.32;
      this.screens = this.screens || [];
      this.screens.push(screen);
      root.add(screen);
      const bezel = box(1.66, 1.0, 0.08, MAT.metal, c.x + dx, 1.6, c.z - 0.18);
      bezel.rotation.x = -0.32;
      root.add(bezel);
    }

    // holo ring above the desk
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x5fd6e8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    const holo = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.02, 6, 40), holoMat);
    holo.position.set(c.x, 2.5, c.z);
    holo.rotation.x = Math.PI / 2;
    this.holo = holo;
    root.add(holo);

    // chair
    const chairSeat = box(0.55, 0.1, 0.55, MAT.rubber, c.x + 1.6, 0.5, c.z + 0.9);
    root.add(chairSeat);
    root.add(box(0.1, 0.5, 0.1, MAT.metal, c.x + 1.6, 0.25, c.z + 0.9));
    root.add(box(0.55, 0.7, 0.1, MAT.rubber, c.x + 1.6, 0.85, c.z + 1.2));
  }

  buildSupplyStore(root) {
    const s = SUPPLY_STORE;
    const body = box(2.8, 1.0, 1.1, MAT.metal, s.x, 0.5, s.z);
    body.castShadow = true;
    body.receiveShadow = true;
    root.add(body);
    root.add(box(2.95, 0.12, 1.2, MAT.metalLight, s.x, 1.08, s.z));
    root.add(box(2.7, 2.2, 0.1, MAT.hullDark, s.x, 1.7, s.z - 0.48));

    // Parts lockers behind the counter, deliberately readable from the deck.
    for (const dx of [-0.82, 0, 0.82]) {
      root.add(box(0.56, 0.48, 0.55, MAT.metalLight, s.x + dx, 1.42, s.z - 0.3));
      root.add(box(0.4, 0.05, 0.04, MAT.paint, s.x + dx, 1.58, s.z - 0.01));
    }

    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x07151a, emissive: 0x62e6ff, emissiveIntensity: 0.55, roughness: 0.38,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.62), screenMat);
    screen.position.set(s.x, 1.78, s.z + 0.08);
    root.add(screen);
    root.add(box(1.78, 0.74, 0.06, MAT.metal, s.x, 1.78, s.z + 0.03));

    const lampMat = new THREE.MeshStandardMaterial({
      color: 0x0c2418, emissive: 0x63d18f, emissiveIntensity: 1.3, roughness: 0.5,
    });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), lampMat);
    lamp.position.set(s.x + 1.2, 1.16, s.z + 0.62);
    root.add(lamp);

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 0.54), new THREE.MeshStandardMaterial({
      map: labelTexture('FIELD STORES', 'PARTS · TOOLS'),
      emissiveMap: labelTexture('FIELD STORES', 'PARTS · TOOLS'),
      emissive: 0xffffff, emissiveIntensity: 0.62, roughness: 0.58,
    }));
    sign.position.set(s.x, 2.8, s.z - 0.34);
    root.add(sign);

    // A small amber lip on the counter catches the work lights.
    root.add(box(2.9, 0.035, 0.08, MAT.paint, s.x, 1.15, s.z + 0.58));

    // A stock drone shuttles a parts crate along the front of the kiosk. It is
    // above head height and carries no collider, so the shop is busy without
    // getting in the player's way.
    const drone = new THREE.Group();
    const droneBody = new THREE.MeshStandardMaterial({ color: 0x2b3a42, roughness: 0.6, metalness: 0.35 });
    const droneGlow = new THREE.MeshStandardMaterial({
      color: 0x0b2418, emissive: 0x63d18f, emissiveIntensity: 1.05, roughness: 0.5,
    });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x8a7a52, roughness: 0.9 });
    drone.add(box(0.42, 0.16, 0.34, droneBody, 0, 0, 0));
    drone.add(box(0.34, 0.09, 0.28, droneGlow, 0, -0.13, 0));
    for (const dx of [-0.26, 0.26]) drone.add(box(0.1, 0.045, 0.34, droneBody, dx, 0.1, 0));
    drone.add(box(0.3, 0.18, 0.24, crateMat, 0, -0.23, 0));
    drone.position.set(s.x - 1.2, 2.55, s.z + 0.85);
    root.add(drone);
    this.sceneryAnim.push({ mesh: drone, axis: 'x', slide: true, base: s.x - 1.2, amp: 1.35, speed: 0.45, phase: 0 });
    this.sceneryAnim.push({ material: droneGlow, base: 1.05, amp: 0.5, speed: 3.2 });
  }

  buildWardrobe(root) {
    const w = WARDROBE;
    root.add(box(1.9, 2.25, 0.72, MAT.hullDark, w.x, 1.12, w.z));
    root.add(box(1.74, 2.04, 0.04, MAT.metal, w.x, 1.12, w.z + 0.37));

    // Two locker doors, a narrow mirror and brass handles. The mirror is dark
    // enough to read as glass in the deck lighting instead of a flat panel.
    for (const side of [-1, 1]) {
      const dx = side * 0.42;
      root.add(box(0.76, 1.82, 0.035, MAT.metalLight, w.x + dx, 1.08, w.z + 0.4));
      root.add(box(0.46, 0.7, 0.012, new THREE.MeshStandardMaterial({
        color: 0x18313b, emissive: 0x1d4b58, emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.65,
      }), w.x + dx, 1.38, w.z + 0.422));
      root.add(box(0.035, 0.18, 0.035, MAT.paint, w.x + dx * 0.34, 1.04, w.z + 0.45));
      root.add(box(0.5, 0.025, 0.02, MAT.hullDark, w.x + dx, 0.72, w.z + 0.43));
    }

    // A low bench keeps the locker in the promenade furniture language.
    root.add(box(1.72, 0.09, 0.5, MAT.metalLight, w.x, 0.5, w.z + 0.83));
    for (const side of [-1, 1]) {
      root.add(box(0.08, 0.5, 0.08, MAT.hullDark, w.x + side * 0.66, 0.25, w.z + 0.83));
    }

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.42), new THREE.MeshStandardMaterial({
      map: labelTexture('CREW LOCKER', 'PERSONAL KIT'),
      emissiveMap: labelTexture('CREW LOCKER', 'PERSONAL KIT'),
      emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.6,
    }));
    sign.position.set(w.x, 2.47, w.z + 0.38);
    root.add(sign);

    const lockerLight = new THREE.PointLight(0xffd3a1, 2.2, 5.5, 2);
    lockerLight.position.set(w.x, 2.1, w.z + 0.9);
    root.add(lockerLight);
  }

  buildEVAPrep(root) {
    const p = EVA_PREP;
    const suitMat = new THREE.MeshStandardMaterial({ color: 0xc7d3d7, roughness: 0.72, metalness: 0.12 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0x07151a, emissive: 0x8fe8c8, emissiveIntensity: 1.15, roughness: 0.28, metalness: 0.3,
    });

    // A recessed pressure locker beside the port hatch. The two hanging suits
    // are deliberately readable from the deck so the interaction has a home.
    root.add(box(3.2, 3.15, 0.45, MAT.hullDark, p.x, 1.58, p.z - 0.42));
    for (const side of [-1, 1]) {
      const x = p.x + side * 0.8;
      root.add(box(1.25, 2.6, 0.65, MAT.metal, x, 1.3, p.z));
      root.add(box(1.1, 2.35, 0.06, MAT.metalLight, x, 1.3, p.z + 0.35));
      root.add(box(0.58, 1.0, 0.16, suitMat, x, 1.72, p.z + 0.4));
      root.add(box(0.5, 0.52, 0.15, suitMat, x, 1.05, p.z + 0.4));
      root.add(box(0.38, 0.3, 0.18, suitMat, x - 0.42, 1.45, p.z + 0.4));
      root.add(box(0.38, 0.3, 0.18, suitMat, x + 0.42, 1.45, p.z + 0.4));
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 9), suitMat);
      helmet.position.set(x, 2.58, p.z + 0.4);
      root.add(helmet);
      const visor = box(0.28, 0.1, 0.09, visorMat, x, 2.59, p.z + 0.6);
      root.add(visor);
      root.add(box(0.46, 0.035, 0.04, MAT.paint, x, 1.12, p.z + 0.61));
    }
    root.add(box(3.0, 0.12, 0.9, MAT.metalLight, p.x, 0.44, p.z + 0.85));
    for (const side of [-1, 1]) root.add(box(0.08, 0.42, 0.08, MAT.hullDark, p.x + side * 1.2, 0.22, p.z + 0.85));

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.68), new THREE.MeshStandardMaterial({
      map: labelTexture('EVA PREP', 'SUIT · O2 · TETHER'),
      emissiveMap: labelTexture('EVA PREP', 'SUIT · O2 · TETHER'),
      emissive: 0xffffff, emissiveIntensity: 0.62, roughness: 0.58,
    }));
    sign.position.set(p.x, 3.18, p.z - 0.17);
    root.add(sign);
    const lamp = new THREE.PointLight(0x9fe8d0, 3.4, 7, 2);
    lamp.position.set(p.x, 2.6, p.z + 0.8);
    root.add(lamp);
  }

  buildBreakers(root) {
    this.breakerPanels = [];
    for (const b of BREAKERS) {
      const housing = box(1.0, 1.35, 0.3, MAT.metal, b.x, 1.55, b.z + 0.15);
      housing.castShadow = true;
      root.add(housing);
      const face = box(0.9, 0.8, 0.06, MAT.hullDark, b.x, 1.72, b.z + 0.32);
      root.add(face);
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x220a0a, emissive: 0xff3b2a, emissiveIntensity: 1.4 });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), ledMat);
      led.position.set(b.x + 0.32, 1.92, b.z + 0.36);
      root.add(led);
      const lever = box(0.12, 0.42, 0.12, MAT.metalLight, b.x - 0.18, 1.62, b.z + 0.36);
      lever.rotation.x = 0.5;
      root.add(lever);
      this.breakerPanels.push({ id: b.id, led, ledMat, lever });
    }
  }

  buildLightsStrips(root) {
    this.stripMats = [];
    for (let i = 0; i < 3; i++) {
      const mat = MAT.stripOff.clone();
      this.stripMats.push(mat);
      const x0 = DECK.minX + i * SECTION_W + 1;
      for (let x = x0; x < x0 + SECTION_W - 2; x += 5) {
        for (const z of [-5.2, 5.2]) {
          const bar = box(3.6, 0.12, 0.3, mat, x, 7.35, z);
          root.add(bar);
        }
      }
    }
    // emergency floor strips, always on
    const emMat = new THREE.MeshStandardMaterial({ color: 0x140a08, emissive: 0xff5a3c, emissiveIntensity: 0.55 });
    for (const z of [-11.2, 11.2]) {
      const strip = box(DECK_W - 1, 0.06, 0.1, emMat, DECK_CX, 0.06, z);
      root.add(strip);
    }
    this.emergencyMat = emMat;
  }

  // ---------- shift theming ----------
  applyTheme(theme) {
    this.theme = theme;
    if (this.sun) {
      this.sun.color.setHex(theme.sun);
      this.sun.intensity = theme.sunIntensity;
    }
    if (this.ambient) {
      // Lift the themed fill toward neutral so a thin orbit does not turn the
      // whole deck into a brown-black silhouette.
      this.ambient.color.setHex(theme.ambient).lerp(new THREE.Color(0x9db4c8), 0.45);
      this.baseAmbient = theme.ambientIntensity * 2.1;
      this.ambient.intensity = this.baseAmbient;
    }
    if (this.hemi) {
      this.hemi.color.setHex(theme.hemiSky).lerp(new THREE.Color(0x9db4c8), 0.45);
      this.hemi.groundColor.setHex(theme.hemiGround).lerp(new THREE.Color(0x454d55), 0.6);
      this.hemi.intensity = 2.1;
    }
    if (this.planet) this.planet.material.color.setHex(theme.planet);
    if (this.atmoMat) this.atmoMat.uniforms.glow.value.setHex(theme.atmo);
    if (this.stars) this.stars.material.color.setHex(theme.star);
    if (this.planetRing) {
      this.planetRing.visible = !!theme.ring;
      this.planetRing.material.color.setHex(theme.atmo);
    }
    if (this.aurora) this.aurora.visible = !!theme.aurora;
    if (this.exteriors) {
      for (const [k, g] of Object.entries(this.exteriors)) g.visible = k === theme.exterior;
    }
    if (this.debris) {
      this.debris.children.forEach((m, i) => { m.visible = i < theme.debris; });
    }
    if (this.workLights) for (const l of this.workLights) l.color.setHex(theme.accent);
    MAT.paint.color.setHex(theme.accent);
    this.scene.background.setHex(0x02060c);
  }

  // ---------- state ----------
  setAux(on) {
    this.states.aux = on;
    for (const m of this.stripMats) m.emissiveIntensity = on ? 1.5 : 0.4;
    if (this.gantryStripMats) {
      for (const m of this.gantryStripMats) m.emissiveIntensity = on ? 1.9 : 0.7;
    }
    if (this.ceilFixtures) {
      for (let i = 0; i < 3; i++) {
        for (const m of this.ceilFixtures[i] || []) m.emissiveIntensity = on && this.states.sections[i] ? 2.0 : 0;
      }
    }
  }

  setSection(i, on) {
    this.states.sections[i] = on;
    if (this.stripMats[i]) this.stripMats[i].emissiveIntensity = on ? 3.4 : (this.states.aux ? 0.6 : 0.4);
    if (on && this.stripMats[i]) this.stripMats[i].color.setHex(0xdfefff);
    for (const idx of this.sectionLightIndex[i] || []) {
      this.sectionLights[idx].intensity = on ? 80 : 0;
    }
    if (this.ceilFixtures && this.ceilFixtures[i]) {
      for (const m of this.ceilFixtures[i]) m.emissiveIntensity = on ? 2.0 : 0;
    }
    const panel = this.breakerPanels[i];
    if (panel) {
      panel.ledMat.emissive.setHex(on ? 0x49ff8a : 0xff3b2a);
      panel.target = on ? -0.5 : 0.5;
    }
    if (i === 2 && on) this.consoleGlow.intensity = 6;
  }

  openAirlock() {
    this.states.airlock = true;
  }

  setComms(on) {
    this.commsOn = on;
    if (this.commsScreenMat) {
      this.commsScreenMat.emissive.setHex(on ? 0x49ff8a : 0x62e6ff);
      this.commsScreenMat.emissiveIntensity = on ? 1.3 : 0.35;
    }
    if (this.commsLight) this.commsLight.intensity = on ? 2.6 : 1.5;
    if (this.commsLampMat) this.commsLampMat.emissive.setHex(on ? 0x49ff8a : 0xff4a2c);
  }

  setClamp(on) {
    this.clampOn = on;
    if (this.clampLampMat) {
      this.clampLampMat.emissive.setHex(on ? 0x49ff8a : 0xff4a2c);
      this.clampLampMat.emissiveIntensity = on ? 2.0 : 1.6;
    }
    if (this.clampScreenMat) this.clampScreenMat.emissiveIntensity = on ? 1.1 : 0.45;
  }

  // ---------- dressing ----------
  buildDressing(root) {
    // recessed ceiling fixtures, one bank per section
    this.ceilFixtures = [];
    for (let i = 0; i < 3; i++) {
      const mats = [];
      const cx = DECK.minX + (i + 0.5) * SECTION_W;
      for (const z of [-6.4, 6.4]) {
        for (const dx of [-6.5, 6.5]) {
          const x = cx + dx;
          root.add(box(6.0, 0.3, 1.05, MAT.metal, x, 7.62, z));
          const mat = new THREE.MeshStandardMaterial({ color: 0x161c22, emissive: 0xbfe4ff, emissiveIntensity: 0 });
          root.add(box(5.7, 0.06, 0.84, mat, x, 7.44, z));
          mats.push(mat);
        }
      }
      this.ceilFixtures.push(mats);
    }

    // vents and cable bundles along the module wall
    for (const x of [-40, -28, -16, -4, 8, 20, 32, 40]) {
      root.add(box(2.2, 1.05, 0.12, MAT.metal, x, 5.75, DECK.minZ + 0.45));
      for (let k = 0; k < 5; k++) {
        root.add(box(1.9, 0.05, 0.06, MAT.metalLight, x, 5.42 + k * 0.15, DECK.minZ + 0.53));
      }
    }
    for (const [y, r] of [[6.55, 0.1], [6.3, 0.07]]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(r, r, DECK_W - 2, 8), MAT.metal);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(DECK_CX, y, DECK.minZ + 0.52);
      root.add(pipe);
    }

    // a cable duct crossing the floor
    const duct = box(0.9, 0.1, 23, MAT.rubber, 12.2, 0.05, 0);
    duct.receiveShadow = true;
    root.add(duct);
    root.add(box(0.9, 0.03, 0.2, MAT.paint, 12.2, 0.11, 11.2));
    root.add(box(0.9, 0.03, 0.2, MAT.paint, 12.2, 0.11, -11.2));

    // fire point between the galley and storage
    root.add(box(0.8, 1.3, 0.26, new THREE.MeshStandardMaterial({ color: 0x8c2620, roughness: 0.7 }), -8.6, 1.55, DECK.minZ + 0.55));
    root.add(box(0.66, 0.9, 0.06, new THREE.MeshStandardMaterial({ color: 0x2a0e0c, roughness: 0.35, metalness: 0.4 }), -8.6, 1.6, DECK.minZ + 0.7));
    root.add(box(0.9, 0.06, 0.3, MAT.paint, -8.6, 2.25, DECK.minZ + 0.56));

    // workbench where the sealant sits
    const wb = WORKBENCH;
    root.add(box(wb.w, 0.1, wb.d, MAT.metalLight, wb.x, wb.h, wb.z));
    root.add(box(wb.w - 0.3, 0.05, wb.d - 0.3, MAT.metal, wb.x, 0.32, wb.z));
    for (const dx of [-wb.w / 2 + 0.22, wb.w / 2 - 0.22]) {
      for (const dz of [-wb.d / 2 + 0.2, wb.d / 2 - 0.2]) {
        root.add(box(0.09, wb.h, 0.09, MAT.metal, wb.x + dx, wb.h / 2, wb.z + dz));
      }
    }
    root.add(box(wb.w, 0.95, 0.08, MAT.hullDark, wb.x, wb.h + 0.6, wb.z - wb.d / 2 + 0.05));
    for (let i = 0; i < 6; i++) {
      root.add(box(0.05, 0.3 + (i % 2) * 0.2, 0.04, MAT.metalLight, wb.x - 1.35 + i * 0.54, wb.h + 0.55, wb.z - wb.d / 2 + 0.12));
    }

    // tool cart
    const c = CART;
    root.add(box(c.w, 0.08, c.d, MAT.metalLight, c.x, c.h, c.z));
    root.add(box(c.w, 0.06, c.d, MAT.metal, c.x, 0.38, c.z));
    for (const dx of [-c.w / 2 + 0.1, c.w / 2 - 0.1]) {
      for (const dz of [-c.d / 2 + 0.1, c.d / 2 - 0.1]) {
        root.add(box(0.07, c.h, 0.07, MAT.metal, c.x + dx, c.h / 2, c.z + dz));
      }
    }
    for (const [dx, dz] of [[-0.4, 0.3], [0.4, 0.3], [-0.4, -0.3], [0.4, -0.3]]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), MAT.rubber);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(c.x + dx, 0.09, c.z + dz);
      root.add(wheel);
    }

    // hazard cones around the coolant riser
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xd96a2b, roughness: 0.75 });
    for (const [cx, cz] of [[LEAK.x - 1.5, LEAK.z + 1.9], [LEAK.x + 1.5, LEAK.z + 1.9]]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 12), coneMat);
      cone.position.set(cx, 0.32, cz);
      cone.castShadow = true;
      root.add(cone);
      root.add(box(0.5, 0.04, 0.5, MAT.rubber, cx, 0.02, cz));
      root.add(box(0.34, 0.05, 0.34, MAT.paint, cx, 0.3, cz));
    }

    this.buildCanister();
    this.buildTunnel();
    this.buildWaypoint();
    this.buildLeak();
  }

  // ---------- new task fixtures ----------
  buildComms(root) {
    const c = COMMS;
    const g = new THREE.Group();
    g.rotation.y = Math.PI / 2;
    const desk = box(2.2, 1.0, 1.0, MAT.metal, 0, 0.5, 0);
    desk.castShadow = true;
    desk.receiveShadow = true;
    g.add(desk);
    g.add(box(2.3, 0.08, 1.1, MAT.metalLight, 0, 1.04, 0));
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x0c171d, emissive: 0x62e6ff, emissiveIntensity: 0.35, roughness: 0.4,
    });
    const screen = box(1.25, 0.64, 0.06, screenMat, 0, 1.52, -0.16);
    screen.rotation.x = -0.3;
    g.add(screen);
    g.add(box(0.14, 2.8, 0.14, MAT.metalLight, 0, 1.9, -0.42));

    // worm drive and belt at the mast base
    const gear = new THREE.Group();
    gear.position.set(0, 0.46, -0.46);
    const gearDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 16), MAT.metalLight);
    gearDisc.rotation.x = Math.PI / 2;
    gear.add(gearDisc);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const tooth = box(0.07, 0.07, 0.1, MAT.metal, Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0);
      tooth.rotation.z = a;
      gear.add(tooth);
    }
    g.add(gear);
    this.commsGear = gear;
    const motor = box(0.42, 0.3, 0.32, MAT.metal, 0, 0.3, 0.4);
    g.add(motor);
    for (let i = 0; i < 4; i++) g.add(box(0.34, 0.025, 0.02, MAT.metalLight, 0, 0.2 + i * 0.06, 0.57));
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.025, 6, 24, Math.PI), MAT.rubber);
    belt.position.set(0, 0.46, -0.3);
    belt.rotation.x = Math.PI / 2;
    g.add(belt);
    this.commsBelt = belt;

    const lampMat = new THREE.MeshStandardMaterial({ color: 0x2a0d08, emissive: 0xff4a2c, emissiveIntensity: 1.3 });
    const deskLamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), lampMat);
    deskLamp.position.set(0.8, 1.24, 0.2);
    g.add(deskLamp);
    this.commsLampMat = lampMat;

    const dishPivot = new THREE.Group();
    dishPivot.position.set(0, 3.15, -0.42);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.72, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), MAT.metalLight);
    dish.rotation.x = Math.PI * 0.72;
    dish.position.y = 0.16;
    dish.castShadow = true;
    dishPivot.add(dish);
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), MAT.metal);
    feed.position.set(0, 0.34, 0.3);
    feed.rotation.x = 0.85;
    dishPivot.add(feed);
    dishPivot.rotation.y = -0.5;
    g.add(dishPivot);

    const ringMat = new THREE.MeshBasicMaterial({ color: 0x62e6ff, transparent: true, opacity: 0.5, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.025, 6, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    g.add(ring);

    const light = new THREE.PointLight(0x62e6ff, 1.5, 8, 2);
    light.position.set(0, 1.6, 0);
    g.add(light);

    g.position.set(c.x, 0, c.z);
    this.scene.add(g);
    this.commsDish = dishPivot;
    this.commsScreenMat = screenMat;
    this.commsRing = ring;
    this.commsLight = light;
    this.commsOn = false;
    this.commsSpin = 0;
  }

  buildClamp(root) {
    const c = CLAMP;
    const g = new THREE.Group();
    const desk = box(2.2, 1.1, 1.0, MAT.metal, 0, 0.55, 0);
    desk.castShadow = true;
    desk.receiveShadow = true;
    g.add(desk);
    g.add(box(2.3, 0.08, 1.1, MAT.metalLight, 0, 1.14, 0));
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x181008, emissive: 0xe8b04b, emissiveIntensity: 0.45, roughness: 0.4,
    });
    const screen = box(1.2, 0.6, 0.06, screenMat, 0, 1.58, 0.36);
    screen.rotation.x = 0.28;
    g.add(screen);

    // floor clamp jaws behind the console, driven by hydraulic rams
    const jawMat = new THREE.MeshStandardMaterial({ color: 0x6d7883, roughness: 0.5, metalness: 0.7 });
    this.clampArms = [];
    this.clampPistons = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.85, 0.28, -1.35);
      const jaw = box(0.38, 0.3, 1.2, jawMat, 0, 0, -0.45);
      jaw.castShadow = true;
      pivot.add(jaw);
      pivot.add(box(0.44, 0.12, 0.3, MAT.paint, 0, 0.2, -0.85));
      pivot.add(box(0.1, 0.14, 0.7, MAT.metalLight, 0, -0.16, -0.4));
      g.add(pivot);
      this.clampArms.push(pivot);

      const ram = new THREE.Group();
      ram.position.set(s * 0.9, 0.4, -0.95);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 10), MAT.metal);
      barrel.rotation.x = Math.PI / 2;
      ram.add(barrel);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 8), MAT.metalLight);
      rod.rotation.x = Math.PI / 2;
      rod.position.z = 0.34;
      ram.add(rod);
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 10, Math.PI * 1.2), MAT.rubber);
      hose.rotation.x = Math.PI / 2;
      hose.position.set(-s * 0.12, -0.1, -0.2);
      ram.add(hose);
      g.add(ram);
      this.clampPistons.push({ ram, rod, s });
    }
    g.add(box(1.9, 0.1, 1.1, MAT.rubber, 0, 0.05, -1.55));
    const drive = new THREE.Group();
    drive.position.set(0, 0.24, -1.62);
    drive.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14), MAT.metal));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tooth = box(0.06, 0.06, 0.11, MAT.metalLight, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0);
      tooth.rotation.z = a;
      drive.add(tooth);
    }
    drive.rotation.x = Math.PI / 2;
    g.add(drive);
    this.clampGear = drive;

    const lampMat = new THREE.MeshStandardMaterial({ color: 0x2a0d08, emissive: 0xff4a2c, emissiveIntensity: 1.6 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), lampMat);
    lamp.position.set(0.9, 1.42, 0.4);
    g.add(lamp);

    g.position.set(c.x, 0, c.z);
    this.scene.add(g);
    this.clampLampMat = lampMat;
    this.clampScreenMat = screenMat;
    this.clampOn = false;
  }

  buildGantry(root) {
    const y = GANTRY.y;
    const zMid = (GANTRY.zMin + GANTRY.zMax) / 2;
    const zW = GANTRY.zMax - GANTRY.zMin;
    const grate = new THREE.MeshStandardMaterial({ color: 0x59636c, roughness: 0.6, metalness: 0.55 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x9aa6ae, roughness: 0.4, metalness: 0.75 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0x1b1e20, emissive: 0xe8b04b, emissiveIntensity: 0.55 });

    // shared underside service strip: lit with the bus so the catwalk reads as
    // a route from deck level instead of blending into the module wall
    const stripMat = new THREE.MeshStandardMaterial({ color: 0x1a2228, emissive: 0x8fd8ef, emissiveIntensity: 0.7 });
    this.gantryStripMats = [stripMat];

    for (const s of GANTRY.spans) {
      const w = s.x1 - s.x0;
      const cx = (s.x0 + s.x1) / 2;
      const deck = box(w, 0.18, zW, grate, cx, y - 0.09, zMid);
      deck.castShadow = true;
      deck.receiveShadow = true;
      root.add(deck);
      // grated tread + edge kerbs
      for (let x = s.x0 + 0.35; x < s.x1; x += 0.42) {
        root.add(box(0.035, 0.02, zW - 0.3, MAT.metalLight, x, y + 0.01, zMid));
      }
      root.add(box(w, 0.12, 0.1, MAT.paint, cx, y + 0.03, GANTRY.zMax - 0.06));
      root.add(box(w, 0.1, 0.12, MAT.metal, cx, y - 0.2, GANTRY.zMin + 0.08));
      // structural spine + underside services
      root.add(box(w, 0.14, 0.16, MAT.metal, cx, y - 0.28, GANTRY.zMin + 0.2));
      root.add(box(w - 0.5, 0.05, 0.1, stripMat, cx, y - 0.34, zMid));
    }

    // outer handrail, broken at ladders and at the jump gap
    for (const s of GANTRY.spans) {
      const gaps = GANTRY.ladders.filter((l) => l.x > s.x0 && l.x < s.x1).map((l) => [l.x - 0.8, l.x + 0.8]);
      let start = s.x0 + 0.15;
      const segs = [];
      for (const [a, b] of gaps) {
        if (a > start) segs.push([start, a]);
        start = Math.max(start, b);
      }
      if (start < s.x1 - 0.15) segs.push([start, s.x1 - 0.15]);
      for (const [a, b] of segs) {
        const cx = (a + b) / 2;
        const w = b - a;
        root.add(box(w, 0.07, 0.07, railMat, cx, y + 1.08, -7.85));
        root.add(box(w, 0.045, 0.045, railMat, cx, y + 0.56, -7.85));
        for (let x = a + 0.4; x <= b - 0.2; x += 1.65) {
          root.add(box(0.07, 1.1, 0.07, railMat, x, y + 0.55, -7.85));
        }
        root.add(box(w, 0.16, 0.06, MAT.metal, cx, y + 0.08, -7.85));
      }
    }

    // supports and diagonal braces under the gantry
    for (const x of GANTRY.supports) {
      root.add(box(0.2, y - 0.2, 0.2, MAT.metal, x, (y - 0.2) / 2, -8.04));
      root.add(box(0.34, 0.08, 0.34, MAT.metalLight, x, 0.04, -8.04));
      root.add(box(0.1, 1.35, 0.1, MAT.metal, x + 0.55, 1.25, -8.04, 0));
      const brace = box(0.09, 1.6, 0.09, MAT.metalLight, x + 0.5, 1.55, -8.04);
      brace.rotation.z = x > 0 ? 0.55 : -0.55;
      root.add(brace);
    }

    // stairs: solid steps with stringers and a handrail
    for (const s of GANTRY.stairs) {
      const steps = 8;
      const run = (s.x1 - s.x0) / steps;
      const rise = s.top / steps;
      const z0 = s.z0 + 0.1;
      const z1 = s.z1 - 0.1;
      for (let i = 0; i < steps; i++) {
        const fromLow = s.highX === s.x1;
        const x = fromLow ? s.x0 + i * run : s.x1 - (i + 1) * run;
        const h = (i + 1) * rise;
        const step = box(run + 0.02, h, z1 - z0, grate, x + run / 2, h / 2, (z0 + z1) / 2);
        step.castShadow = true;
        step.receiveShadow = true;
        root.add(step);
        root.add(box(run + 0.04, 0.035, 0.1, MAT.paint, x + run / 2, h + 0.02, z1 - 0.05));
      }
      for (const z of [z0, z1]) {
        root.add(box(s.x1 - s.x0, 0.08, 0.09, railMat, (s.x0 + s.x1) / 2, s.top + 0.35, z));
        for (let i = 0; i <= steps; i += 2) {
          const x = s.x0 + (i + 0.5) * run;
          const h = Math.min(s.top, (i + 0.5) * rise);
          root.add(box(0.07, 0.95, 0.07, railMat, x, h + 0.45, z));
        }
      }
      const stripe = box(s.x1 - s.x0, 0.05, z1 - z0, hazardMat, (s.x0 + s.x1) / 2, 0.02, (z0 + z1) / 2);
      root.add(stripe);
    }

    // ladders up the outer face of the gantry
    for (const l of GANTRY.ladders) {
      const g = new THREE.Group();
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, l.top + 0.55, 8), railMat);
        rail.position.set(l.x + sx * 0.34, (l.top + 0.55) / 2, -7.74);
        g.add(rail);
      }
      for (let yy = 0.25; yy <= l.top + 0.35; yy += 0.28) {
        const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.72, 6), MAT.metalLight);
        rung.rotation.z = Math.PI / 2;
        rung.position.set(l.x, yy, -7.74);
        g.add(rung);
      }
      for (const yy of [1.0, 2.1]) {
        g.add(box(0.9, 0.06, 0.24, MAT.metal, l.x, yy, -7.84));
      }
      g.add(box(0.12, 0.12, 0.5, MAT.paint, l.x, l.top - 0.1, -7.7));
      root.add(g);
    }

    // hazard edging at the jump gap
    for (const [x, dir] of [[0.4, -1], [3.2, 1]]) {
      const plate = box(0.42, 0.05, zW - 0.4, hazardMat, x, y + 0.03, zMid);
      root.add(plate);
      for (let i = 0; i < 4; i++) {
        const arrow = box(0.16, 0.03, 0.5, MAT.paint, x + dir * 0.32, y + 0.06, zMid - 0.9 + i * 0.6);
        arrow.rotation.y = Math.PI / 2;
        root.add(arrow);
      }
      const lampMat = new THREE.MeshStandardMaterial({ color: 0x2a0d08, emissive: 0xff5a3c, emissiveIntensity: 1.8 });
      for (const z of [GANTRY.zMin + 0.4, GANTRY.zMax - 0.4]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), lampMat);
        lamp.position.set(x, y + 0.12, z);
        root.add(lamp);
      }
    }
    this.gantryStrips = root;
  }

  buildDrone(root) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), new THREE.MeshStandardMaterial({
      color: 0x5c6772, roughness: 0.45, metalness: 0.65,
    }));
    body.castShadow = true;
    g.add(body);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: 0x62e6ff }));
    lens.position.set(0, 0, 0.26);
    g.add(lens);
    for (const s of [-1, 1]) {
      g.add(box(0.5, 0.05, 0.05, MAT.metal, s * 0.35, 0.06, 0));
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 12), MAT.metalLight);
      rotor.position.set(s * 0.62, 0.1, 0);
      g.add(rotor);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffb45a }));
    lamp.position.set(0, -0.24, 0);
    g.add(lamp);
    g.position.set(6, 5.2, -1.5);
    this.root.add(g);
    this.drone = g;
  }

  buildSteam(root) {
    const tex = glowTexture('rgba(208,234,246,0.65)', 'rgba(208,234,246,0)');
    this.steam = [];
    for (const [x, z] of [[2.5, -11.4], [-29, 10.5]]) {
      const g = new THREE.Group();
      for (let i = 0; i < 7; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({
          map: tex, transparent: true, opacity: 0, depthWrite: false,
        }));
        s.userData.i = i;
        g.add(s);
      }
      g.position.set(x, 0.2, z);
      this.root.add(g);
      this.steam.push({ g, t: Math.random() * 5 });
    }
  }

  // ---------- suit hardware ----------
  // Wall stations with a finite reserve, a live gauge and a hose socket.
  buildSuitStations(root) {
    this.chargers = [];
    for (const def of CHARGERS) {
      const g = new THREE.Group();
      g.position.set(def.x, 0, def.z);
      (this.areas[def.area || 'promenade'] || this.root).add(g);
      const health = def.kind === 'health';
      const glowHex = health ? 0x49ff8a : 0x62e6ff;
      const trim = new THREE.MeshStandardMaterial({
        color: 0x0a1418, emissive: glowHex, emissiveIntensity: 1.0, roughness: 0.45, metalness: 0.4,
      });
      g.add(box(0.92, 1.62, 0.26, MAT.metal, 0, 1.5, 0.14));
      g.add(box(0.8, 1.46, 0.06, MAT.hullDark, 0, 1.5, 0.3));
      g.add(box(0.86, 0.05, 0.32, trim, 0, 2.28, 0.14));
      g.add(box(0.86, 0.05, 0.32, trim, 0, 0.72, 0.14));
      if (health) {
        g.add(box(0.34, 0.1, 0.04, trim, 0, 1.88, 0.34));
        g.add(box(0.1, 0.34, 0.04, trim, 0, 1.88, 0.34));
      } else {
        const top = box(0.1, 0.26, 0.04, trim, -0.03, 1.94, 0.34);
        top.rotation.z = 0.5;
        g.add(top);
        const low = box(0.1, 0.26, 0.04, trim, 0.03, 1.76, 0.34);
        low.rotation.z = 0.5;
        g.add(low);
      }

      // reserve column grows from its base
      const geom = new THREE.BoxGeometry(0.1, 0.86, 0.03);
      geom.translate(0, 0.43, 0);
      const fillMat = new THREE.MeshStandardMaterial({
        color: 0x08131a, emissive: glowHex, emissiveIntensity: 1.3, roughness: 0.35,
      });
      const fill = new THREE.Mesh(geom, fillMat);
      fill.position.set(0.27, 0.94, 0.34);
      g.add(fill);

      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.16, 10), MAT.rubber);
      socket.rotation.x = Math.PI / 2;
      socket.position.set(-0.2, 1.2, 0.38);
      g.add(socket);
      const hose = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 6, 14, Math.PI), MAT.rubber);
      hose.position.set(-0.2, 1.04, 0.47);
      g.add(hose);
      const light = new THREE.PointLight(glowHex, 0.8, 3.4, 2);
      light.position.set(0, 1.9, 0.8);
      g.add(light);
      this.chargers.push({ def, fill, fillMat, light, trim });
    }
  }

  // ---------- hazards ----------
  buildHazards(root) {
    this.hazards = [];
    const steamTex = glowTexture('rgba(214,238,250,0.7)', 'rgba(214,238,250,0)');
    for (const def of HAZARDS) {
      const g = new THREE.Group();
      g.position.set(def.x, 0, def.z);
      (this.areas[def.area || 'promenade'] || this.root).add(g);
      const rec = {
        def, area: def.area || 'promenade', group: g, danger: false,
        phase: ((def.x * 0.37 + def.z * 0.19) % 1) * 6.5, sprites: [], light: null,
      };

      if (def.kind === 'vent') {
        g.add(box(1.24, 0.06, 1.24, MAT.metal, 0, 0.03, 0));
        for (let i = 0; i < 6; i++) g.add(box(1.02, 0.03, 0.07, MAT.rubber, 0, 0.07, -0.45 + i * 0.18));
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.6, 0.18, 18), MAT.metalLight);
        collar.position.y = 0.1;
        collar.castShadow = true;
        g.add(collar);
        for (const s of [-1, 1]) g.add(box(0.26, 0.02, 0.9, MAT.paint, s * 0.8, 0.02, 0));
        // Mark the whole damage footprint, so the vent reads as a hazard even
        // between blows.
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xffa64a, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(2.02, 2.2, 44), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.025;
        g.add(ring);
        rec.ring = ring;
        rec.ringMat = ringMat;
        // A collar lamp that wakes up with the vent.
        const lampMat = new THREE.MeshStandardMaterial({ color: 0x2a1a08, emissive: 0xffb45a, emissiveIntensity: 0.35, roughness: 0.5 });
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), lampMat);
          lamp.position.set(Math.cos(a) * 0.58, 0.19, Math.sin(a) * 0.58);
          g.add(lamp);
        }
        rec.lampMat = lampMat;
        for (let i = 0; i < 14; i++) {
          const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false }));
          s.userData.i = i;
          g.add(s);
          rec.sprites.push(s);
        }
        rec.light = new THREE.PointLight(0xffd9b0, 0, 7, 2);
        rec.light.position.y = 1.4;
        g.add(rec.light);
      } else if (def.kind === 'arc') {
        const body = box(0.98, 1.7, 0.62, MAT.metal, 0, 0.85, 0);
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);
        g.add(box(1.04, 0.07, 0.66, MAT.paint, 0, 1.72, 0));
        g.add(box(0.78, 0.9, 0.06, MAT.hullDark, 0, 1.12, 0.33));
        for (const s of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8), MAT.metalLight);
          post.rotation.x = Math.PI / 2;
          post.position.set(s * 0.17, 1.12, 0.4);
          g.add(post);
        }
        const arcMat = new THREE.MeshBasicMaterial({ color: 0xe4f8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
        const arc = box(0.18, 0.12, 0.03, arcMat, 0, 1.12, 0.44);
        g.add(arc);
        rec.arc = arc;
        rec.light = new THREE.PointLight(0xbfe8ff, 0, 6, 2);
        rec.light.position.set(0, 1.35, 0.7);
        g.add(rec.light);
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.32, 32), new THREE.MeshBasicMaterial({
          color: 0x66c8ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false,
        }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.02;
        g.add(ring);
        rec.ring = ring;
      } else {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3.5, 12), MAT.metalLight);
        pipe.position.set(0, 5.4, 0);
        pipe.castShadow = true;
        g.add(pipe);
        g.add(box(0.4, 0.34, 0.4, MAT.metal, 0, 3.66, 0));
        const puddleMat = new THREE.MeshStandardMaterial({
          color: 0x0c2a24, emissive: 0x2fbf8a, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.2,
        });
        const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.15, 22), puddleMat);
        puddle.rotation.x = -Math.PI / 2;
        puddle.position.y = 0.015;
        g.add(puddle);
        rec.puddle = puddle;
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.42, 32), new THREE.MeshBasicMaterial({
          color: 0x49ff8a, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false,
        }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.02;
        g.add(ring);
        rec.ring = ring;
        for (let i = 0; i < 9; i++) {
          const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0.16, depthWrite: false }));
          s.userData.i = i;
          g.add(s);
          rec.sprites.push(s);
        }
        rec.light = new THREE.PointLight(0x49ffb0, 0.45, 3.4, 2);
        rec.light.position.y = 0.6;
        g.add(rec.light);
      }
      this.hazards.push(rec);
    }
  }

  // The set piece: a coolant main tears open on the promenade.
  buildIncident() {
    const g = new THREE.Group();
    g.position.set(INCIDENT.x, 0, INCIDENT.z);
    this.root.add(g);

    // A deck manifold, not a run of pipe: short enough to walk around and to
    // give a small, honest collider instead of something the player clips.
    const plate = box(1.5, 0.07, 1.5, MAT.metal, 0, 0.035, 0);
    plate.receiveShadow = true;
    g.add(plate);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.16, 16), MAT.metalLight);
    base.position.y = 0.12;
    base.castShadow = true;
    g.add(base);
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.8, 12), MAT.metalLight);
    stub.position.y = 0.52;
    stub.castShadow = true;
    g.add(stub);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 18), MAT.paint);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.94;
    g.add(collar);
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x0b2a2a, emissive: 0x3fd8c0, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.25,
    });
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.y = 0.02;
    g.add(puddle);

    const tex = glowTexture('rgba(224,248,255,0.8)', 'rgba(200,240,255,0)');
    const sprites = [];
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
      s.userData.i = i;
      g.add(s);
      sprites.push(s);
    }
    const light = new THREE.PointLight(0xd8f4ff, 0, 9, 2);
    light.position.set(0.1, 1.6, 0);
    g.add(light);
    g.visible = false;
    this.incident = { group: g, active: false, t: 0, sprites, light, puddle };
  }

  triggerIncident() {
    if (!this.incident || this.incident.active) return;
    this.incident.active = true;
    this.incident.t = 0;
    this.incident.group.visible = true;
  }

  hazardAt(x, z, feetY = 0) {
    if (feetY > 2.05) return null; // the catwalk is clear of deck-level hazards
    for (const h of this.hazards || []) {
      if ((h.area || 'promenade') !== this.area) continue;
      if (!h.danger) continue;
      if (Math.hypot(x - h.def.x, z - h.def.z) < h.def.radius) return h.def;
    }
    const inc = this.incident;
    if (this.area === 'promenade' && inc && inc.active && inc.t > INCIDENT.delay && inc.t < INCIDENT.duration &&
        Math.hypot(x - INCIDENT.x, z - INCIDENT.z) < INCIDENT.radius) return INCIDENT;
    return null;
  }

  buildTaskProps(props) {
    for (const p of props) this.buildTaskProp({ ...p, kind: p.visual || p.kind });
  }

  buildTaskProp(p) {
    const g = new THREE.Group();
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = p.rot || 0;
    const rec = { group: g, kind: p.kind, done: false, stage: 0, work: 0, working: 0, parts: {} };
    const host = this.areas[p.area || 'promenade'] || this.root;
    const steel = new THREE.MeshStandardMaterial({ color: 0x77838d, roughness: 0.45, metalness: 0.65 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x20272d, roughness: 0.8, metalness: 0.3 });
    const paint = new THREE.MeshStandardMaterial({ color: 0xd8b13c, roughness: 0.65, emissive: 0x2a2008, emissiveIntensity: 0.4 });
    const lampOff = new THREE.MeshStandardMaterial({ color: 0x2a0d08, emissive: 0xff4a2c, emissiveIntensity: 1.5 });
    const lampOn = new THREE.MeshStandardMaterial({ color: 0x0a2a16, emissive: 0x49ff8a, emissiveIntensity: 2.0 });
    const add = (m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };

    if (p.kind === 'scrubber') {
      add(box(1.4, 0.9, 0.86, steel, 0, 0.45, 0), 0, 0, 0);
      add(box(1.44, 0.08, 0.9, paint, 0, 0.94, 0), 0, 0, 0);
      const face = box(1.3, 0.72, 0.08, dark, 0, 0.5, 0.46);
      add(face, 0, 0, 0);
      const wheel = new THREE.Group();
      wheel.position.set(-0.32, 0.62, 0.55);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 8, 20), paint);
      wheel.add(rim);
      for (let i = 0; i < 3; i++) {
        const spoke = box(0.46, 0.04, 0.04, steel, 0, 0, 0);
        spoke.rotation.z = (i / 3) * Math.PI;
        wheel.add(spoke);
      }
      wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), steel));
      g.add(wheel);
      rec.parts.wheel = wheel;
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), new THREE.MeshStandardMaterial({ color: 0xdce8ef, roughness: 0.6 }));
      dial.position.set(0.36, 0.68, 0.51);
      g.add(dial);
      const needle = box(0.02, 0.15, 0.012, new THREE.MeshBasicMaterial({ color: 0xff5a3c }), 0.36, 0.69, 0.53);
      needle.geometry.translate(0, 0.07, 0);
      g.add(needle);
      rec.parts.needle = needle;
      for (const z of [-0.28, 0.28]) add(box(0.16, 0.55, 0.16, MAT.metal, -0.72, 0.28, z), 0, 0, 0);
      add(box(0.08, 0.09, 0.08, lampOff, 0.55, 0.84, 0.5), 0, 0, 0);
      rec.parts.lampMat = lampOff;
      rec.parts.lampOn = lampOn;
    } else if (p.kind === 'latch') {
      add(box(1.3, 0.55, 0.86, steel, 0, 0.28, 0), 0, 0, 0);
      add(box(1.34, 0.08, 0.9, paint, 0, 0.58, 0), 0, 0, 0);
      add(box(1.1, 0.3, 0.6, dark, 0, 0.74, 0), 0, 0, 0);
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.9, 0.18);
      const arm = box(0.1, 0.1, 0.62, steel, 0, 0, 0.28);
      pivot.add(arm);
      const grip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), paint);
      grip.position.z = 0.6;
      pivot.add(grip);
      pivot.rotation.x = -0.35;
      g.add(pivot);
      rec.parts.lever = pivot;
      const jaws = [];
      for (const s of [-1, 1]) {
        const jawPivot = new THREE.Group();
        jawPivot.position.set(s * 0.42, 0.66, -0.2);
        jawPivot.add(box(0.34, 0.18, 0.52, steel, 0, 0, 0.1));
        jawPivot.add(box(0.36, 0.06, 0.16, paint, 0, 0.12, 0.28));
        g.add(jawPivot);
        jaws.push(jawPivot);
      }
      rec.parts.jaws = jaws;
      add(box(0.08, 0.08, 0.08, lampOff, 0.58, 1.05, 0.2), 0, 0, 0);
      rec.parts.lampMat = lampOff;
      rec.parts.lampOn = lampOn;
    } else if (p.kind === 'gyro') {
      add(box(1.15, 0.35, 0.95, steel, 0, 0.18, 0), 0, 0, 0);
      add(box(1.2, 0.06, 1.0, paint, 0, 0.36, 0), 0, 0, 0);
      for (const s of [-1, 1]) add(box(0.12, 1.35, 0.12, MAT.metal, s * 0.5, 1.05, 0), 0, 0, 0);
      add(box(0.12, 0.12, 0.9, MAT.metal, 0.5, 1.72, 0), 0, 0, 0);
      const spin = new THREE.Group();
      spin.position.y = 1.18;
      const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 8, 30), steel);
      const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.028, 8, 26), paint);
      ringB.rotation.x = Math.PI / 2;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), MAT.metalLight);
      core.castShadow = true;
      spin.add(ringA, ringB, core);
      g.add(spin);
      rec.parts.spin = spin;
      rec.parts.ringA = ringA;
      rec.parts.ringB = ringB;
      add(box(0.07, 0.07, 0.07, lampOff, 0.42, 1.62, 0.18), 0, 0, 0);
      rec.parts.lampMat = lampOff;
      rec.parts.lampOn = lampOn;
    } else if (p.kind === 'relay') {
      add(box(1.35, 1.55, 0.78, steel, 0, 0.78, 0), 0, 0, 0);
      add(box(1.4, 0.07, 0.82, paint, 0, 1.58, 0), 0, 0, 0);
      const panel = box(1.12, 1.05, 0.06, dark, 0, 0.9, 0.4);
      g.add(panel);
      const leds = [];
      const ledMats = [];
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 4; c++) {
          const m = new THREE.MeshStandardMaterial({ color: 0x220a0a, emissive: 0xff3b2a, emissiveIntensity: 1.2 });
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.02), m);
          led.position.set(-0.34 + c * 0.16, 1.26 - r * 0.13, 0.44);
          g.add(led);
          leds.push(led);
          ledMats.push(m);
        }
      }
      rec.parts.leds = leds;
      rec.parts.ledMats = ledMats;
      const switches = [];
      for (let i = 0; i < 4; i++) {
        const sw = box(0.08, 0.16, 0.04, paint, 0.32, 0.5, 0.45);
        sw.position.y = 0.42 + i * 0.11;
        g.add(sw);
        switches.push(sw);
      }
      rec.parts.switches = switches;
      for (const x of [-0.5, 0.5]) {
        const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.4, 8), MAT.metal);
        conduit.position.set(x, 0.8, -0.43);
        g.add(conduit);
      }
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), lampOff);
      globe.position.set(0.52, 1.68, 0.2);
      g.add(globe);
      rec.parts.lampMat = lampOff;
      rec.parts.lampOn = lampOn;
    } else if (p.kind === 'valve') {
      const dialFace = new THREE.MeshStandardMaterial({ color: 0xdce8ef, roughness: 0.6 });
      const needleMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c });
      add(box(1.0, 0.72, 0.8, steel, 0, 0.36, 0), 0, 0, 0);
      add(box(1.04, 0.08, 0.84, paint, 0, 0.72, 0), 0, 0, 0);
      // manifold runs out of both sides of the body
      for (const sx of [-1, 1]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.46, 10), MAT.metalLight);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(sx * 0.72, 0.4, 0);
        pipe.castShadow = true;
        g.add(pipe);
        g.add(box(0.1, 0.3, 0.3, MAT.metal, sx * 0.52, 0.4, 0));
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12), MAT.metal);
        flange.rotation.z = Math.PI / 2;
        flange.position.set(sx * 0.95, 0.4, 0);
        g.add(flange);
      }
      // handwheel sits on top of the bonnet and spins about its own axis
      const wheel = new THREE.Group();
      wheel.position.set(0, 0.86, 0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.042, 8, 24), paint);
      rim.rotation.x = -Math.PI / 2;
      wheel.add(rim);
      for (let i = 0; i < 4; i++) {
        const spoke = box(0.5, 0.036, 0.036, steel, 0, 0, 0);
        spoke.rotation.y = (i / 4) * Math.PI;
        wheel.add(spoke);
      }
      wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.14, 10), MAT.metal));
      wheel.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      g.add(wheel);
      rec.parts.wheel = wheel;
      // pressure gauge
      const gauge = new THREE.Group();
      gauge.position.set(0.3, 0.4, 0.42);
      gauge.add(new THREE.Mesh(new THREE.CircleGeometry(0.12, 18), dialFace));
      const needle = box(0.018, 0.095, 0.012, needleMat, 0, 0.05, 0.012);
      gauge.add(needle);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 8), MAT.metal);
      hub.rotation.x = Math.PI / 2;
      gauge.add(hub);
      g.add(gauge);
      rec.parts.needle = gauge;
      add(box(0.08, 0.08, 0.08, lampOff, -0.36, 0.66, 0.36), 0, 0, 0);
      rec.parts.lampMat = lampOff;
      rec.parts.lampOn = lampOn;
    } else if (p.kind === 'pump') {
      add(box(1.3, 0.36, 0.88, steel, 0, 0.18, 0), 0, 0, 0);
      add(box(1.34, 0.07, 0.9, paint, 0, 0.37, 0), 0, 0, 0);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.64, 16), steel);
      barrel.position.set(-0.2, 0.72, 0);
      barrel.castShadow = true;
      g.add(barrel);
      for (const y of [0.52, 0.92]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.035, 6, 20), MAT.metal);
        band.rotation.x = Math.PI / 2;
        band.position.set(-0.2, y, 0);
        g.add(band);
      }
      // piston rod and gland ride the stroke
      const piston = new THREE.Group();
      piston.position.set(-0.2, 1.02, 0);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 10), MAT.metalLight);
      rod.position.y = 0.18;
      rod.castShadow = true;
      piston.add(rod);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), paint);
      cap.position.y = 0.44;
      piston.add(cap);
      g.add(piston);
      rec.parts.piston = piston;
      // flywheel and guard on the outboard side
      const flywheel = new THREE.Group();
      flywheel.position.set(0.44, 0.72, 0.48);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 20), paint);
      flywheel.add(rim);
      for (let i = 0; i < 4; i++) {
        const spoke = box(0.44, 0.035, 0.035, steel, 0, 0, 0);
        spoke.rotation.z = (i / 4) * Math.PI;
        flywheel.add(spoke);
      }
      flywheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), MAT.metal));
      g.add(flywheel);
      rec.parts.flywheel = flywheel;
      // suction and discharge pipes
      const down = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 10), MAT.metalLight);
      down.position.set(-0.62, 0.3, 0);
      g.add(down);
      add(box(0.1, 0.09, 0.34, lampOff, 0.58, 0.62, 0.2), 0, 0, 0);
      rec.parts.lampMat = lampOff;
      rec.parts.lampOn = lampOn;
    } else if (p.kind === 'crane') {
      add(box(2.3, 0.32, 1.1, steel, 0, 0.16, 0), 0, 0, 0);
      add(box(2.4, 0.07, 1.2, paint, 0, 0.34, 0), 0, 0, 0);
      add(box(1.0, 0.62, 0.78, dark, -0.35, 0.68, 0), 0, 0, 0);
      for (const sx of [-0.9, 0.9]) {
        add(box(0.15, 1.95, 0.15, MAT.metalLight, sx, 1.3, 0), 0, 0, 0);
        add(box(0.19, 0.16, 0.19, paint, sx, 1.7, 0), 0, 0, 0);
      }
      add(box(2.2, 0.17, 0.17, MAT.metalLight, 0, 2.24, 0), 0, 0, 0);
      add(box(2.24, 0.05, 0.2, paint, 0, 2.34, 0), 0, 0, 0);
      // the hook block hangs where the light can catch it
      add(box(0.52, 0.42, 0.36, paint, 0.7, 0.86, 0), 0, 0, 0);
      add(box(0.4, 0.1, 0.4, dark, 0.7, 1.08, 0), 0, 0, 0);
      const craneLamp = new THREE.PointLight(0xffd7a8, 3.2, 5.5, 2);
      craneLamp.position.set(0, 1.5, 0.7);
      g.add(craneLamp);
      const drum = new THREE.Group();
      drum.position.set(0, 1.05, 0);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.9, 14), steel);
      barrel.rotation.z = Math.PI / 2;
      drum.add(barrel);
      for (const sx of [-0.3, 0.3]) {
        const flange = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 18), paint);
        flange.rotation.y = Math.PI / 2;
        flange.position.x = sx;
        drum.add(flange);
      }
      g.add(drum);
      rec.parts.drum = drum;
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.85, 6), MAT.rubber);
      cable.position.set(0.7, 0.72, 0);
      g.add(cable);
      const hook = box(0.3, 0.24, 0.18, paint, 0.7, 0.3, 0);
      g.add(hook);
      rec.parts.hook = hook;
      add(box(0.42, 0.3, 0.06, dark, -0.72, 1.28, 0.4), 0, 0, 0);
      add(box(0.08, 0.08, 0.08, lampOff, 0.95, 2.06, 0.2), 0, 0, 0);
      rec.parts.lampMat = lampOff;
      rec.parts.lampOn = lampOn;
    } else if (p.kind === 'beacon') {
      add(box(0.76, 0.44, 0.76, steel, 0, 0.22, 0), 0, 0, 0);
      add(box(0.8, 0.06, 0.8, paint, 0, 0.46, 0), 0, 0, 0);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 6), MAT.metalLight);
          bolt.position.set(sx * 0.3, 0.46, sz * 0.3);
          g.add(bolt);
        }
      }
      const mast = new THREE.Group();
      mast.position.set(0, 0.48, 0);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.08, 1.0, 10), MAT.metalLight);
      tube.position.y = 0.5;
      tube.castShadow = true;
      mast.add(tube);
      const head = new THREE.Group();
      head.position.y = 1.0;
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 12), lampOff);
      head.add(globe);
      head.add(box(0.44, 0.035, 0.035, paint, 0, -0.1, 0));
      head.add(box(0.035, 0.035, 0.44, paint, 0, -0.1, 0));
      const beaconLight = new THREE.PointLight(0x62e6ff, 0, 7, 2);
      beaconLight.position.y = 0.1;
      head.add(beaconLight);
      mast.add(head);
      g.add(mast);
      rec.parts.mast = { tube, head };
      rec.parts.light = beaconLight;
      // control box and a conduit down the pedestal
      add(box(0.3, 0.26, 0.06, dark, 0.26, 0.26, 0.38), 0, 0, 0);
      const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.4, 8), MAT.metal);
      conduit.position.set(-0.3, 0.24, 0.34);
      g.add(conduit);
      rec.parts.lampMat = lampOff;
      rec.parts.lampOn = lampOn;
    }

    host.add(g);
    this.taskProps.set(p.id, rec);
  }

  buildObstacles(list) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x6a6155, roughness: 0.86, metalness: 0.15 });
    const strap = new THREE.MeshStandardMaterial({ color: 0xb08a3a, roughness: 0.8 });
    for (const o of list) {
      const g = new THREE.Group();
      g.position.set(o.x, 0, o.z);
      g.rotation.y = o.rot;
      const shell = box(o.w, o.h, o.d, mat, 0, o.h / 2, 0);
      shell.castShadow = true;
      shell.receiveShadow = true;
      g.add(shell);
      for (const z of [-o.d * 0.28, o.d * 0.28]) g.add(box(o.w + 0.03, 0.12, 0.12, strap, 0, o.h * 0.68, z));
      g.add(box(0.34, 0.22, 0.02, new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.6 }), -0.2, o.h * 0.62, o.d / 2 + 0.01));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffb45a }));
      lamp.position.set(o.w / 2 - 0.12, o.h + 0.06, 0);
      g.add(lamp);
      (this.areas[o.area || 'promenade'] || this.root).add(g);
    }
  }

  setTaskDone(id) {
    const p = this.taskProps.get(id);
    if (!p) return;
    p.done = true;
    if (p.parts.lampMat && p.parts.lampOn) {
      p.parts.lampMat.emissive.setHex(0x49ff8a);
      p.parts.lampMat.emissiveIntensity = 2.1;
    }
    if (p.parts.ledMats) for (const m of p.parts.ledMats) { m.emissive.setHex(0x49ff8a); m.color.setHex(0x0a2a16); }
  }

  // Half-worked rigs read as half-worked: the lamp goes amber, and each prop
  // holds its own mid-position until the second stage closes it out.
  setTaskStage(id, stage) {
    const p = this.taskProps.get(id);
    if (!p || p.done) return;
    p.stage = stage;
    if (p.parts.lampMat && p.parts.lampOn) {
      p.parts.lampMat.emissive.setHex(0xffb45a);
      p.parts.lampMat.emissiveIntensity = 1.9;
    }
    if (p.kind === 'relay' && p.parts.ledMats) {
      p.parts.ledMats.forEach((m, i) => {
        if (i % 2 === 0) { m.emissive.setHex(0x49ff8a); m.color.setHex(0x0a2a16); }
      });
    }
  }

  setTaskProgress(id, pct) {
    const p = id ? this.taskProps.get(id) : null;
    for (const rec of this.taskProps.values()) rec.working = rec === p ? pct : 0;
  }

  buildCanister() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xcaa03c, roughness: 0.55, metalness: 0.3, emissive: 0x3a2a08, emissiveIntensity: 0.55,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.42, 14), bodyMat);
    body.position.y = 0.23;
    body.castShadow = true;
    g.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 10), MAT.metal);
    cap.position.y = 0.5;
    g.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.09, 14), MAT.rubber);
    band.position.y = 0.32;
    g.add(band);
    const light = new THREE.PointLight(0xffcf6a, 1.4, 3.2, 2);
    light.position.y = 0.55;
    g.add(light);
    g.position.set(18.9, WORKBENCH.h + 0.06, WORKBENCH.z + 0.4);
    this.areas.promenade.add(g);
    this.canister = g;
  }

  buildTunnel() {
    const g = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x59636d, roughness: 0.85, metalness: 0.35, side: THREE.BackSide,
    });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 4.4, 28, 1, true), wallMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.set(DECK.minX - 2.3, 2.6, AIRLOCK.z);
    g.add(tube);
    g.add(box(4.4, 0.1, 4.4, MAT.metal, DECK.minX - 2.3, 0.03, AIRLOCK.z));
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(2.98, 0.13, 8, 26), MAT.metalLight);
      rib.rotation.y = Math.PI / 2;
      rib.position.set(DECK.minX - 0.4 - i * 1.35, 2.6, AIRLOCK.z);
      g.add(rib);
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.22, 10, 30), MAT.metalLight);
    collar.rotation.y = Math.PI / 2;
    collar.position.set(DECK.minX - 4.4, 2.6, AIRLOCK.z);
    g.add(collar);

    this.tunnelMats = [];
    for (const z of [-2.1, 2.1]) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x1a2228, emissive: 0x6fd8ff, emissiveIntensity: 0 });
      g.add(box(4.2, 0.08, 0.16, mat, DECK.minX - 2.3, 4.4, AIRLOCK.z + z));
      this.tunnelMats.push(mat);
    }
    this.scene.add(g);
  }

  buildWaypoint() {
    const mat = new THREE.MeshBasicMaterial({ color: 0x2fbfe0, transparent: true, opacity: 0.9, depthWrite: false });
    const g = new THREE.Group();
    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), mat);
    g.add(diamond);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.03, 6, 36), mat);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.016, 6, 40), mat);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = -0.32;
    g.add(ring2);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.58, 4.0, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x37b6d2, transparent: true, opacity: 0.07, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      }),
    );
    beam.position.y = -2.3;
    g.add(beam);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('rgba(60,195,225,0.75)', 'rgba(60,195,225,0)'),
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.setScalar(1.8);
    g.add(glow);
    const beaconLight = new THREE.PointLight(0x62e6ff, 1.8, 11, 2);
    g.add(beaconLight);
    this.waypointLight = beaconLight;

    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    label.scale.set(4.8, 1.2, 1);
    label.position.y = 1.2;
    g.add(label);
    this.waypointLabel = label;
    this.wpLabelCache = new Map();

    g.visible = false;
    this.scene.add(g);
    this.waypoint = g;
    this.waypointDiamond = diamond;
    this.waypointRing = ring;
    this.waypointRing2 = ring2;

    const floorMat = new THREE.MeshBasicMaterial({
      color: 0x62e6ff, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide,
    });
    const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.24, 40), floorMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.visible = false;
    this.scene.add(floorRing);
    this.waypointFloor = floorRing;
  }

  waypointLabelTexture(name) {
    if (this.wpLabelCache.has(name)) return this.wpLabelCache.get(name);
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(4,12,18,0.82)';
    g.strokeStyle = 'rgba(98,230,255,0.8)';
    g.lineWidth = 3;
    const r = 20;
    g.beginPath();
    g.moveTo(r, 4);
    g.lineTo(512 - r, 4);
    g.quadraticCurveTo(508, 4, 508, r);
    g.lineTo(508, 124 - r);
    g.quadraticCurveTo(508, 124, 508 - r, 124);
    g.lineTo(r, 124);
    g.quadraticCurveTo(4, 124, 4, 124 - r);
    g.lineTo(4, r);
    g.quadraticCurveTo(4, 4, r, 4);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#e4faff';
    let size = 42;
    g.font = `bold ${size}px Segoe UI, Arial, sans-serif`;
    while (size > 22 && g.measureText(name).width > 480) {
      size -= 2;
      g.font = `bold ${size}px Segoe UI, Arial, sans-serif`;
    }
    g.textAlign = 'center';
    g.fillText(name, 256, 66);
    g.fillStyle = '#62e6ff';
    g.font = '19px ui-monospace, Consolas, monospace';
    g.fillText('ACTIVE TASK', 256, 98);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.wpLabelCache.set(name, tex);
    return tex;
  }

  buildLeak() {
    const g = new THREE.Group();
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 12), MAT.metalLight);
    pipe.position.set(LEAK.x, 1.35, LEAK.z + 0.16);
    pipe.castShadow = true;
    g.add(pipe);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 12), MAT.metal);
    collar.position.set(LEAK.x, LEAK.y, LEAK.z + 0.16);
    g.add(collar);
    const crackMat = new THREE.MeshStandardMaterial({ color: 0x9ef0d8, emissive: 0x6fffd0, emissiveIntensity: 2.2 });
    g.add(box(0.32, 0.06, 0.06, crackMat, LEAK.x, LEAK.y, LEAK.z + 0.3));
    this.crackMat = crackMat;

    const tex = glowTexture('rgba(220,255,245,0.9)', 'rgba(180,255,230,0)');
    this.leakParticles = [];
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      s.position.set(LEAK.x, LEAK.y, LEAK.z + 0.3);
      s.scale.setScalar(0.3);
      s.userData = { t: i / 16, vx: 0, vy: 0, vz: 0 };
      g.add(s);
      this.leakParticles.push(s);
    }
    this.leakSealed = false;
    this.areas.promenade.add(g);
  }

  setCanister(visible) {
    if (this.canister) this.canister.visible = visible;
  }

  setCell(visible) {
    if (this.cargoCell) this.cargoCell.visible = visible;
  }

  sealLeak() {
    this.leakSealed = true;
    if (this.crackMat) {
      this.crackMat.emissive.setHex(0x49ff8a);
      this.crackMat.emissiveIntensity = 0.6;
      this.crackMat.color.setHex(0x2a4a3a);
    }
  }

  setWaypoint(x, y, z, name, baseY = 0, near = false) {
    if (!this.waypoint) return;
    // Within a few steps the beam fills the view and hides the fixture it
    // points at; the floor ring alone is enough there.
    this.waypoint.visible = !near;
    this.waypoint.position.set(x, y, z);
    if (name && this.waypointLabel) {
      this.waypointLabel.visible = true;
      const tex = this.waypointLabelTexture(name);
      if (this.waypointLabel.material.map !== tex) {
        this.waypointLabel.material.map = tex;
        this.waypointLabel.material.needsUpdate = true;
      }
    }
    this.waypointFloor.visible = true;
    this.waypointFloor.position.set(x, baseY + 0.05, z);
  }

  clearWaypoint() {
    if (this.waypoint) this.waypoint.visible = false;
    if (this.waypointFloor) this.waypointFloor.visible = false;
  }

  buildExteriorExtras() {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a6470, roughness: 1, metalness: 0.05 });
    const debris = new THREE.Group();
    for (let i = 0; i < 60; i++) {
      const r = 0.5 + Math.random() * 2.4;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), rockMat);
      m.position.set((Math.random() - 0.5) * 460, -30 + Math.random() * 220, 220 + Math.random() * 620);
      m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      m.userData.spin = (Math.random() - 0.5) * 0.06;
      debris.add(m);
    }
    this.debris = debris;
    this.scene.add(debris);

    // Orbit furniture: only one of these is lit per shift.
    const hull = new THREE.MeshStandardMaterial({ color: 0x707c86, roughness: 0.6, metalness: 0.55 });
    const panel = new THREE.MeshStandardMaterial({
      color: 0x1b2a44, roughness: 0.4, metalness: 0.7, emissive: 0x0a1730, emissiveIntensity: 0.55,
    });
    this.exteriors = {};
    const farm = new THREE.Group();
    const farmTruss = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 92, 8), hull);
    farmTruss.rotation.z = Math.PI / 2;
    farm.add(farmTruss);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const wing = box(26, 0.5, 10, panel, s * (20 + i * 22), 0, 0);
        wing.rotation.y = 0.16 * s;
        farm.add(wing);
      }
    }
    farm.position.set(-235, 150, 760);
    farm.rotation.y = 0.35;
    farm.visible = false;
    this.scene.add(farm);
    this.exteriors.farm = farm;

    const wheel = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(64, 4.2, 12, 64), hull);
    torus.rotation.x = Math.PI / 2.6;
    wheel.add(torus);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 60, 6), hull);
      spoke.position.set(Math.cos(a) * 31, 0, Math.sin(a) * 31);
      spoke.rotation.z = Math.PI / 2;
      spoke.rotation.y = -a;
      wheel.add(spoke);
      const win = new THREE.Mesh(new THREE.SphereGeometry(0.8, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
      win.position.set(Math.cos(a) * 62, 0, Math.sin(a) * 62);
      wheel.add(win);
    }
    wheel.position.set(210, 230, 880);
    wheel.visible = false;
    this.scene.add(wheel);
    this.exteriors.ring = wheel;

    const spine = new THREE.Group();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 190, 10), hull);
    core.rotation.z = Math.PI / 2;
    spine.add(core);
    for (let i = -3; i <= 3; i++) {
      const mod = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 12, 10), hull);
      mod.rotation.z = Math.PI / 2;
      mod.position.x = i * 28;
      spine.add(mod);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x62e6ff : 0xffb45a }));
      lamp.position.set(i * 28, 8.2, 0);
      spine.add(lamp);
    }
    spine.position.set(-40, 260, 720);
    spine.rotation.z = 0.22;
    spine.rotation.y = -0.2;
    spine.visible = false;
    this.scene.add(spine);
    this.exteriors.spine = spine;

    if (this.ringGroup) {
      const panelMat = new THREE.MeshStandardMaterial({
        color: 0x18243c, roughness: 0.45, metalness: 0.7, emissive: 0x0a1730, emissiveIntensity: 0.6,
      });
      for (const s of [-1, 1]) {
        const wing = box(64, 0.3, 18, panelMat, s * 150, 0, 0);
        wing.rotation.y = 0.15 * s;
        this.ringGroup.add(wing);
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 90, 6), MAT.metalLight);
        mast.rotation.z = Math.PI / 2;
        mast.position.set(s * 105, 0, 0);
        this.ringGroup.add(mast);
      }
    }

    // A ring system around the planet, built once and shown for ringed shifts.
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1010, 1510, 128),
      new THREE.MeshBasicMaterial({ color: 0xc9b184, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2 + 0.22;
    ring.position.copy(this.planet.position);
    ring.visible = false;
    this.planetRing = ring;
    this.scene.add(ring);

    // Aurora curtains for the magnetosphere shift.
    const tex = glowTexture('rgba(120,255,210,0.85)', 'rgba(80,200,255,0)');
    this.aurora = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, color: 0x7dffd0, transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      s.position.set(-330 + i * 130, 90 + (i % 2) * 70, 560 + (i % 3) * 90);
      s.scale.set(300, 110, 1);
      s.userData.phase = i * 0.9;
      this.aurora.add(s);
    }
    this.aurora.visible = false;
    this.scene.add(this.aurora);

    this.navLights = [];
    for (const [x, z, color] of [[-3.6, -3.2, 0xff3b2a], [-3.6, 3.2, 0x4dff8a], [4.4, 0, 0xfff2c4]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color }));
      m.position.set(x, 0.9, z);
      this.tug.add(m);
      this.navLights.push(m);
    }
  }

  departTug() {
    this.tugLeaving = true;
    this.tugLeaveSpeed = 0;
  }

  // ---------- frame ----------
  update(dt) {
    this.clock += dt;

    // Station power reaches the lights before it reaches the HUD. A brownout
    // visibly dims the deck and, under 45%, makes the fills stutter.
    const power = this.game?.operations?.systems?.power ?? 100;
    const dim = 0.66 + 0.34 * Math.min(1, Math.max(0, power / 100));
    const flicker = power < 45 && Math.sin(this.clock * 17.3) > 0.86 ? 0.55 : 1;
    if (this.hemi) this.hemi.intensity = 2.1 * dim * flicker;
    if (this.ambient) this.ambient.intensity = (this.areaAmbient || 2.2) * dim * flicker;

    // World-space guide pointer. The yaw points at the waypoint in the deck
    // itself, and the fixed pitch slopes the tip down so the gold top face is
    // readable.
    if (this.guideArrow) {
      const g = this.game;
      const p = g.player;
      const wp = g.waypoint;
      // Aim at the next bend on the walkable route rather than at the target
      // through the bulkhead between them. Within 1.5 m of a node the final
      // waypoint takes over, so the arrow does not jitter at the destination.
      let gx = wp ? wp.x : 0;
      let gz = wp ? wp.z : 0;
      const route = g.routePoints;
      if (route && route.length > 1) {
        for (let i = 1; i < route.length; i++) {
          if (Math.hypot(route[i].x - p.x, route[i].z - p.z) > 1.5) {
            gx = route[i].x;
            gz = route[i].z;
            break;
          }
        }
      }
      const dx = wp ? gx - p.x : 0;
      const dz = wp ? gz - p.z : 0;
      const dist = wp ? Math.hypot(wp.x - p.x, wp.z - p.z) : 0;
      const show = !!(g.started && wp && !p.inVehicle && !g.transitOpen && !g.travel && !g.paused && dist > 1.7);
      if (show) {
        const bob = Math.sin(this.clock * 2.3) * 0.045;
        const targetYaw = Math.atan2(dx, dz);
        if (!this.guideArrow.visible) this.guideYaw = targetYaw;
        const turn = ((targetYaw - this.guideYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        this.guideYaw += turn * (1 - Math.exp(-12 * dt));
        this.guideYaw = ((this.guideYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

        this.guideArrow.position.set(p.x, p.y + 2.38 + bob, p.z);
        this.guideArrow.rotation.set(0.42, this.guideYaw, 0, 'YXZ');
        this.guideArrow.scale.setScalar(0.7 + Math.sin(this.clock * 3.2) * 0.012);

        this.guideMat.emissiveIntensity = 1.2 + Math.sin(this.clock * 3.4) * 0.2;
        this.updateGuideDistance(dist);
        if (this.guideDist) {
          this.guideDist.position.set(p.x, p.y + 1.98 + bob * 0.5, p.z);
          this.guideDist.visible = true;
        }
      } else if (this.guideDist) {
        this.guideDist.visible = false;
      }
      this.guideArrow.visible = show;
    }

    // strips breathe a little before full power, and pulse as alert lighting
    // while a station fault or a critical service is unresolved.
    const idle = 0.85 + Math.sin(this.clock * 2.2) * 0.12;
    const ops = this.game?.operations;
    const stationAlert = !!ops && (ops.faults.length > 0 || Math.min(...Object.values(ops.systems)) < 35);
    if (!this.states.aux) this.emergencyMat.emissiveIntensity = 0.45 * idle;
    else if (stationAlert) this.emergencyMat.emissiveIntensity = 0.26 + Math.abs(Math.sin(this.clock * 5.4)) * 0.7;
    else this.emergencyMat.emissiveIntensity = 0.12;

    if (this.holo) {
      this.holo.rotation.z += dt * 0.6;
      this.holo.material.opacity = this.states.aux ? 0.4 : 0.12;
    }
    if (this.screens) {
      for (let i = 0; i < this.screens.length; i++) {
        this.screens[i].material.emissiveIntensity = this.states.aux ? 1.1 + Math.sin(this.clock * 3 + i) * 0.08 : 0.05;
      }
    }
    if (this.states.airlock && this.doorOpen < 1) {
      this.doorOpen = Math.min(1, this.doorOpen + dt / 2.6);
      this.doorPivot.rotation.y = -this.doorOpen * 1.9;
      if (this.airlockWheel) this.airlockWheel.rotation.z += dt * 4.2 * (1 - this.doorOpen * 0.5);
      if (this.airlockLampMat) this.airlockLampMat.emissiveIntensity = 1.4 + Math.abs(Math.sin(this.clock * 9)) * 2.6;
    } else if (this.states.airlock && this.airlockLampMat) {
      this.airlockLampMat.emissive.setHex(0x49ff8a);
      this.airlockLampMat.emissiveIntensity = 1.1;
    }
    if (this.planet) this.planet.rotation.y += dt * 0.004;
    if (this.ringGroup) this.ringGroup.rotation.y += dt * 0.02;
    for (const a of this.sceneryAnim) {
      if (a.mesh) {
        if (a.slide) a.mesh.position[a.axis] = a.base + Math.sin(this.clock * a.speed + (a.phase || 0)) * a.amp;
        else if (a.swing) a.mesh.rotation[a.axis] = a.base + Math.sin(this.clock * a.speed * 2.1) * 0.18;
        else a.mesh.rotation[a.axis] += dt * a.speed;
      }
      if (a.light) a.light.intensity = a.base + Math.sin(this.clock * a.speed + a.phase) * a.amp;
      if (a.material) a.material.emissiveIntensity = a.base + Math.sin(this.clock * a.speed) * a.amp;
    }
    if (this.galleySteam) {
      for (const s of this.galleySteam) {
        const t = (this.clock * s.speed + s.phase) % 1;
        s.mesh.position.y = s.base + t * 1.05;
        s.mesh.scale.setScalar(0.6 + t * 1.2);
        s.mesh.material.opacity = 0.2 * (1 - t) * Math.min(1, t * 6);
      }
    }
    if (this.galleyMenu) {
      this.galleyMenu.nextIn -= dt;
      if (this.galleyMenu.nextIn <= 0) {
        this.galleyMenu.nextIn = 34;
        this.galleyMenu.index += 1;
        this.drawGalleyMenu();
      }
    }
    if (this.tug && !this.tugLeaving) this.tug.position.y = 2.7 + Math.sin(this.clock * 0.4) * 0.15;

    if (this.waypoint && this.waypoint.visible) {
      this.waypointDiamond.rotation.y += dt * 0.9;
      this.waypointRing.rotation.z += dt * 0.45;
      if (this.waypointRing2) this.waypointRing2.rotation.z -= dt * 0.28;
      this.waypointDiamond.position.y = Math.sin(this.clock * 2.4) * 0.1;
      this.waypointFloor.material.opacity = 0.38 + Math.sin(this.clock * 3) * 0.16;
      this.waypointFloor.scale.setScalar(1 + Math.sin(this.clock * 3) * 0.08);
      if (this.waypointLabel) {
        this.waypointLabel.position.y = 1.2 + Math.sin(this.clock * 2) * 0.07;
        // Hold a steady plate size in frame: a fixed 4.8 m sprite fills the
        // whole screen once the marker is a couple of metres away.
        const d = this.camera.position.distanceTo(this.waypoint.position);
        const h = Math.max(0.34, Math.min(2.6, d * 0.085));
        this.waypointLabel.scale.set(h * 4, h, 1);
      }
      if (this.waypointLight) this.waypointLight.intensity = 1.4 + Math.sin(this.clock * 3) * 0.5;
    }

    if (this.taskProps) {
      const t = this.clock;
      for (const p of this.taskProps.values()) {
        const parts = p.parts;
        if (p.kind === 'scrubber') {
          if (parts.wheel) parts.wheel.rotation.z += dt * (p.done ? 5.2 : 0.16 + p.working * 7);
          if (parts.needle) {
            const target = p.done ? -0.55 : (Math.sin(t * 1.4) * 0.06 - 0.28);
            parts.needle.rotation.z += (target - parts.needle.rotation.z) * Math.min(1, dt * 5);
          }
        } else if (p.kind === 'latch') {
          if (parts.lever) {
            const target = p.done ? 0.78 : p.stage ? 0.42 + p.working * 0.1 : -0.35;
            parts.lever.rotation.x += (target - parts.lever.rotation.x) * Math.min(1, dt * 7);
          }
          if (parts.jaws) {
            parts.jaws.forEach((j, i) => {
              const target = p.done ? (i ? -0.55 : 0.55) : p.stage ? (i ? -0.28 : 0.28) : 0;
              j.rotation.y += (target - j.rotation.y) * Math.min(1, dt * 5.5);
            });
          }
        } else if (p.kind === 'crane') {
          if (parts.drum) parts.drum.rotation.x += dt * (p.done ? 1.1 : 0.06 + p.working * 7);
          if (parts.hook) {
            const target = p.done ? 1.35 : p.stage ? 0.8 : 0.3;
            parts.hook.position.y += (target - parts.hook.position.y) * Math.min(1, dt * 3);
          }
        } else if (p.kind === 'gyro') {
          if (parts.spin) {
            const speed = p.done ? 6.5 : 0.55 + p.working * 5 + (p.stage ? 1.2 : 0);
            parts.spin.rotation.y += dt * speed;
            if (parts.ringA) parts.ringA.rotation.x += dt * speed * 1.9;
            if (parts.ringB) parts.ringB.rotation.z += dt * speed * 1.3;
          }
        } else if (p.kind === 'relay') {
          if (parts.ledMats) {
            for (let i = 0; i < parts.ledMats.length; i++) {
              const on = p.done ? true : Math.sin(t * 2.1 + i * 0.7) > 0.35;
              parts.ledMats[i].emissiveIntensity = on ? (p.done ? 1.8 : 1.1) : 0.14;
            }
          }
          if (parts.switches && (p.done || p.stage)) {
            parts.switches.forEach((s) => { s.rotation.x += (-0.7 - s.rotation.x) * Math.min(1, dt * 5); });
          }
        } else if (p.kind === 'valve') {
          if (parts.wheel) parts.wheel.rotation.y += dt * (p.done ? 4.6 : 0.1 + p.working * 7);
          if (parts.needle) {
            const target = p.done ? -0.72 : Math.sin(t * 1.2) * 0.05 - 0.22;
            parts.needle.rotation.z += (target - parts.needle.rotation.z) * Math.min(1, dt * 5);
          }
        } else if (p.kind === 'pump') {
          if (parts.piston) {
            const stroke = p.done ? Math.sin(t * 7.5) * 0.075 : Math.sin(t * 0.9) * (0.012 + p.working * 0.05);
            parts.piston.position.y = 1.02 + stroke;
          }
          if (parts.flywheel) parts.flywheel.rotation.z += dt * (p.done ? 6.4 : 0.08 + p.working * 6);
        } else if (p.kind === 'beacon') {
          if (parts.mast) {
            const ext = p.done ? 1.5 : p.stage ? 1.22 : 1 + p.working * 0.16;
            const tube = parts.mast.tube;
            tube.scale.y += (ext - tube.scale.y) * Math.min(1, dt * 2.4);
            tube.position.y = 0.5 * tube.scale.y;
            parts.mast.head.position.y = tube.scale.y;
            if (parts.light) parts.light.intensity = p.done ? 0.9 + Math.abs(Math.sin(t * 3)) * 2.4 : 0;
          }
        }
      }
    }

    if (this.aurora && this.aurora.visible) {
      this.aurora.children.forEach((s, i) => {
        s.position.y += Math.sin(this.clock * 0.35 + s.userData.phase) * dt * 2.2;
        s.position.x += Math.cos(this.clock * 0.21 + i) * dt * 1.4;
        s.material.opacity = 0.11 + Math.abs(Math.sin(this.clock * 0.4 + i)) * 0.12;
      });
    }
    if (this.planetRing && this.planetRing.visible) this.planetRing.rotation.z += dt * 0.012;

    if (this.breakerPanels) {
      for (const panel of this.breakerPanels) {
        const target = panel.target === undefined ? 0.5 : panel.target;
        panel.lever.rotation.x += (target - panel.lever.rotation.x) * Math.min(1, dt * 7);
      }
    }
    if (this.clampPistons) {
      const t = this.clampOn ? 1 : 0;
      for (const p of this.clampPistons) {
        p.rod.position.z += ((0.18 + t * 0.28) - p.rod.position.z) * Math.min(1, dt * 4.5);
        p.ram.rotation.x += ((t * 0.18) - p.ram.rotation.x) * Math.min(1, dt * 4.5);
      }
      if (this.clampGear) this.clampGear.rotation.z += dt * (this.clampOn ? 3.2 : 0.2);
    }
    if (this.commsDish) {
      this.commsSpin += dt * (this.commsOn ? 0.9 : 0.2);
      this.commsDish.rotation.y = -0.5 + Math.sin(this.commsSpin) * (this.commsOn ? 1.05 : 0.18);
      if (this.commsGear) this.commsGear.rotation.z = this.commsSpin * (this.commsOn ? 4.2 : 0.8);
      if (this.commsBelt) this.commsBelt.material.opacity = this.commsOn ? 0.9 : 0.55;
    }
    if (this.commsRing) {
      this.commsRing.material.opacity = (this.commsOn ? 0.55 : 0.3) + Math.sin(this.clock * 2.6) * 0.1;
    }
    if (this.clampArms) {
      const target = this.clampOn ? 1 : 0;
      for (let i = 0; i < this.clampArms.length; i++) {
        const a = this.clampArms[i];
        const dir = i === 0 ? -1 : 1;
        a.rotation.y += (target * dir * 1.15 - a.rotation.y) * Math.min(1, dt * 3.2);
      }
    }
    if (this.drone) {
      const t = this.clock;
      this.drone.position.x = 4 + Math.sin(t * 0.11) * 34;
      this.drone.position.z = -1.6 + Math.sin(t * 0.23) * 2.4;
      this.drone.position.y = 5.1 + Math.sin(t * 1.7) * 0.12;
      this.drone.rotation.y = Math.cos(t * 0.11) >= 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    if (this.steam) {
      for (const v of this.steam) {
        v.t += dt;
        const cycle = (v.t % 5) / 5;
        const vent = Math.max(0, Math.sin(cycle * Math.PI));
        v.g.children.forEach((s, i) => {
          const u = (cycle + i / 7) % 1;
          s.position.set(
            Math.sin(i * 2.3 + v.t * 1.4) * 0.3 * u,
            u * 2.1,
            Math.cos(i * 1.7 + v.t * 1.1) * 0.3 * u,
          );
          s.scale.setScalar(0.3 + u * 0.85);
          s.material.opacity = Math.sin(Math.PI * u) * 0.17 * vent;
        });
      }
    }

    if (this.chargers) {
      for (const c of this.chargers) {
        const st = this.game?.chargers?.[c.def.id];
        const frac = st ? Math.max(0.03, st.reserve / st.max) : 1;
        c.fill.scale.y += (frac - c.fill.scale.y) * Math.min(1, dt * 4);
        c.fillMat.emissiveIntensity = st && st.reserve <= 0 ? 0.12 : 1.0 + Math.sin(this.clock * 2.4) * 0.15;
        c.light.intensity = st && st.reserve <= 0 ? 0.1 : 0.9;
      }
    }

    if (this.hazards) {
      for (const h of this.hazards) {
        if (h.def.kind === 'vent') {
          const cyc = ((this.clock + h.phase) % 8) / 8;
          // Steam is visibly building for about a second before the blow-off
          // can hurt anyone.
          const visible = cyc > 0.38 && cyc < 0.82;
          const burst = visible ? Math.min(1, (cyc - 0.38) / 0.1, (0.82 - cyc) / 0.06) : 0;
          h.danger = cyc > 0.5 && cyc < 0.8;
          if (cyc < 0.3) h.warned = false;
          if (!h.warned && cyc > 0.36 && cyc < 0.5) {
            h.warned = true;
            const p = this.game?.player;
            if (p && Math.hypot(p.x - h.def.x, p.z - h.def.z) < 15) this.game.audio?.hiss?.();
          }
          h.sprites.forEach((s, i) => {
            const u = (this.clock * 0.9 + i / h.sprites.length) % 1;
            s.position.set(
              Math.sin(i * 1.9 + this.clock * 2.1) * 0.8 * u,
              0.22 + u * 3.0,
              Math.cos(i * 1.5 + this.clock * 1.7) * 0.8 * u,
            );
            s.scale.setScalar(0.5 + u * 1.7);
            s.material.opacity = burst * Math.sin(Math.PI * u) * 0.72;
          });
          h.light.intensity = burst * 3.2;
          h.ringMat.color.setHex(h.danger ? 0xff6a3c : 0xffa64a);
          h.ringMat.opacity = 0.14 + burst * 0.34;
          h.lampMat.emissiveIntensity = h.danger ? 2.2 + Math.abs(Math.sin(this.clock * 9)) * 1.4 : 0.35 + burst * 1.2;
        } else if (h.def.kind === 'arc') {
          const cyc = ((this.clock + h.phase) % 6.5) / 6.5;
          const on = cyc > 0.56 && cyc < 0.71;
          h.danger = on;
          const flick = on ? (Math.sin(this.clock * 70) > 0 ? 1 : 0.2) : 0;
          h.arc.material.opacity = 0.18 + flick * 0.8;
          h.arc.scale.set(0.5 + flick, 1, 1);
          h.light.intensity = flick * 4.6;
          h.ring.material.opacity = 0.08 + flick * 0.4;
        } else {
          h.danger = true;
          h.sprites.forEach((s, i) => {
            const u = (this.clock * 0.6 + i / h.sprites.length) % 1;
            s.position.set(Math.sin(i * 2.1) * 0.2, 3.5 - u * 3.4, Math.cos(i * 1.7) * 0.2);
            s.scale.setScalar(0.12 + u * 0.32);
            s.material.opacity = (1 - u) * 0.42;
          });
          h.puddle.material.emissiveIntensity = 0.4 + Math.sin(this.clock * 1.7) * 0.12;
        }
      }
    }

    if (this.incident) {
      const inc = this.incident;
      if (inc.active) {
        inc.t += dt;
        const ramp = Math.min(1, inc.t / INCIDENT.delay);
        const fade = inc.t < INCIDENT.duration ? 1 : Math.max(0, 1 - (inc.t - INCIDENT.duration) / 2.4);
        inc.sprites.forEach((s, i) => {
          const u = (this.clock * 1.1 + i / inc.sprites.length) % 1;
          s.position.set(
            Math.sin(i * 2.4 + this.clock * 2.2) * 0.85 * u,
            1.0 + u * 4.4,
            Math.cos(i * 1.8 + this.clock * 1.6) * 0.85 * u,
          );
          s.scale.setScalar(0.55 + u * 1.9);
          s.material.opacity = ramp * fade * Math.sin(Math.PI * u) * 0.5;
        });
        inc.light.intensity = ramp * fade * (3.2 + Math.sin(this.clock * 7) * 1.2);
        inc.puddle.material.emissiveIntensity = 0.45 + ramp * fade * 0.5;
        if (inc.t > INCIDENT.duration + 2.6) {
          inc.active = false;
          inc.group.visible = false;
          inc.sprites.forEach((s) => { s.material.opacity = 0; });
          inc.light.intensity = 0;
        }
      }
    }

    if (this.leakParticles) {
      for (const s of this.leakParticles) {
        const u = s.userData;
        u.t += dt * 0.85;
        if (u.t > 1) {
          u.t = 0;
          u.vx = Math.random() * 0.8 - 0.1;
          u.vy = 0.35 + Math.random() * 0.7;
          u.vz = 0.35 + Math.random() * 0.7;
        }
        const t = u.t;
        s.position.set(LEAK.x + u.vx * t * 1.4, LEAK.y - 0.12 + u.vy * t, LEAK.z + 0.32 + u.vz * t * 1.5);
        s.scale.setScalar(0.2 + t * 0.85);
        s.material.opacity = this.leakSealed ? Math.max(0, s.material.opacity - dt * 2.2) : (1 - t) * 0.42;
      }
    }

    if (this.debris) {
      for (const m of this.debris.children) {
        m.rotation.x += m.userData.spin * dt;
        m.rotation.y += m.userData.spin * dt * 0.7;
        m.position.y += Math.sin(this.clock * 0.2 + m.position.x) * dt * 0.4;
      }
    }

    if (this.navLights) {
      const blink = Math.sin(this.clock * 3.2) > 0;
      this.navLights[0].visible = blink;
      this.navLights[1].visible = !blink;
      this.navLights[2].visible = Math.sin(this.clock * 1.1) > -0.2;
    }

    if (this.tunnelMats) {
      const on = this.doorOpen;
      for (const m of this.tunnelMats) m.emissiveIntensity = 0.05 + on * 2.4;
      if (this.tunnelEndMat) this.tunnelEndMat.emissiveIntensity = 0.35 + on * 1.4;
    }

    // lift cars breathe their doors open and shut as decks are called. The
    // collar lamps double as access status: cyan clear, amber restricted,
    // flashing red while a security fault is live.
    if (this.lifts) {
      const doorSecurity = ops ? ops.systems.security : 100;
      const lockdown = !!ops && ops.faults.some((f) => f.system === 'security');
      const doorColor = lockdown ? 0xff3b2f : doorSecurity < 42 ? 0xffb43c : 0x49ff8a;
      for (const l of Object.values(this.lifts)) {
        if (l.flash > 0) l.flash = Math.max(0, l.flash - dt);
        const target = l.flash > 0 ? 1 : 0;
        l.open += (target - l.open) * Math.min(1, dt * 3.4);
        for (const d of l.doors) d.mesh.position.x = d.s * (0.69 + l.open * 1.0);
        if (l.lampMat) {
          l.lampMat.emissive.setHex(doorColor);
          l.lampMat.emissiveIntensity = 0.85 + Math.abs(Math.sin(this.clock * 2.2)) * 0.7 + l.flash * 2
            + (lockdown ? Math.abs(Math.sin(this.clock * 7.2)) * 1.8 : 0);
        }
        if (l.light) l.light.intensity = 1.7 + l.flash * 2.6;
      }
    }

    if (this.cargoTrolley) this.cargoTrolley.position.x = 3.5 + Math.sin(this.clock * 0.16) * 13;
    if (this.coreGlow) this.coreGlow.intensity = 25 + Math.sin(this.clock * 2.1) * 5;

    if (this.routeChevrons) {
      for (let i = 0; i < this.routeChevrons.length; i++) {
        const m = this.routeChevrons[i];
        if (!m.visible) continue;
        m.scale.setScalar(0.92 + Math.sin(this.clock * 5 - i * 0.55) * 0.1);
      }
      this.routeMat.opacity = 0.68 + Math.sin(this.clock * 3.4) * 0.13;
    }
    if (this.focusRing && this.focusRing.visible) {
      // A held interaction charges in the world, not only in the HUD bar: the
      // ring swells and its glow brightens with the hold.
      const f = this.game.focus;
      const progress = f && f.hold > 0 ? Math.min(1, Math.max(0, (this.game.holdT || 0) / f.hold)) : 0;
      this.focusRing.scale.setScalar(1 + Math.sin(this.clock * 4.2) * 0.05 + progress * 0.14);
      this.focusGlow.material.opacity = 0.09 + progress * 0.26;
    }
    if (this.sconceMat) this.sconceMat.emissiveIntensity = 1.3 + Math.sin(this.clock * 13) * 0.05;

    if (this.tugLeaving) {
      this.tugLeaveSpeed = Math.min(26, (this.tugLeaveSpeed || 0) + dt * 5);
      this.tug.position.x -= this.tugLeaveSpeed * dt;
      this.tug.position.y += this.tugLeaveSpeed * dt * 0.11;
      this.tug.rotation.y += dt * 0.05;
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  // Debug helper: render one frame offscreen and report its brightness.
  sampleFrame(w = 320, h = 180) {
    const rt = new THREE.WebGLRenderTarget(w, h);
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.scene, this.camera);
    const buf = new Uint8Array(w * h * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    this.renderer.setRenderTarget(null);
    rt.dispose();
    let sum = 0;
    let max = 0;
    const colors = new Set();
    const grid = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const counts = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const l = (toSrgb(buf[i] / 255) * 0.3 + toSrgb(buf[i + 1] / 255) * 0.6 + toSrgb(buf[i + 2] / 255) * 0.1) | 0;
        sum += l;
        if (l > max) max = l;
        colors.add(`${buf[i]},${buf[i + 1]},${buf[i + 2]}`);
        const gx = Math.min(2, Math.floor((x / w) * 3));
        const gy = Math.min(2, Math.floor(((h - 1 - y) / h) * 3));
        grid[gy][gx] += l;
        counts[gy][gx]++;
      }
    }
    return {
      avg: Math.round(sum / (w * h)),
      max,
      distinct: colors.size,
      grid: grid.map((row, i) => row.map((v, j) => Math.round(v / counts[i][j]))),
    };
  }
}
