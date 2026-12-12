// Helix Station renderer: prefab modules, raised pavements, car parks, signage.

import * as THREE from '../vendor/three.module.js';
import { GeoBuilder, carGeometry, characterGeometry, sample } from './geom.js';
import { SHOP_CATEGORIES, QUALITY, DISTRICT } from './config.js';
import { SignAtlas } from './signs.js';

const PLATE = 0x2b353d;      // road deck
const PLATE_ALT = 0x27313a;
const PLATE_PAINT = 0xdfe9ee;
const LIGHT_STRIP = 0x3f9fb8;
const WALK = 0x47535f;       // pavement platform
const WALK_TOP = 0x515f6b;
const KERB = 0x64737f;
const RAIL = 0x53616c;
const METAL_DARK = 0x232b32;

export class Scene3D {
  constructor(game, canvas) {
    this.game = game;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(66, 1, 0.12, 3000);
    this.scene.fog = new THREE.Fog(0x070d14, 180, 900);
    this.cameraYaw = 0;
    this.camDist = 3.6;

    this.skyDome = this.makeSkyDome();
    this.scene.add(this.skyDome);
    this.starField = this.makeStars();
    this.scene.add(this.starField);
    this.makePlanet();

    this.hemi = new THREE.HemisphereLight(0x9fc6e6, 0x1a2024, 0.55);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x35485c, 0.45);
    this.scene.add(this.ambient);

    this.key = new THREE.DirectionalLight(0xdfeaff, 1.35);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    const d = 95;
    this.key.shadow.camera.left = -d;
    this.key.shadow.camera.right = d;
    this.key.shadow.camera.top = d;
    this.key.shadow.camera.bottom = -d;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 460;
    this.key.shadow.bias = -0.0009;
    this.scene.add(this.key);
    this.scene.add(this.key.target);

    // cool bounce from the planet, no shadows
    this.rim = new THREE.DirectionalLight(0x5b86c8, 0.55);
    this.rim.position.set(-260, 120, 300);
    this.scene.add(this.rim);
    this.rimTarget = new THREE.Object3D();
    this.scene.add(this.rimTarget);
    this.rim.target = this.rimTarget;

    this.windowMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      emissive: new THREE.Color(0x9fd8f0),
      emissiveIntensity: 0.5,
    });
    this.signMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    this.carMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.characterMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.poolMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.carMeshes = new Map();
    this.npcMeshes = new Map();
    this.sites = new Map();
    this.dynamicSignQuads = [];

    this.buildPlayerRig();
    this.buildCockpitProto();
  }

  // ---------- backdrop ----------
  makeStars() {
    const count = 2600;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const b = Math.acos(2 * Math.random() - 1);
      const r = 2100 + Math.random() * 600;
      pos[i * 3] = Math.sin(b) * Math.cos(a) * r;
      pos[i * 3 + 1] = Math.cos(b) * r;
      pos[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r;
      const t = 0.6 + Math.random() * 0.4;
      col[i * 3] = t;
      col[i * 3 + 1] = t * (0.92 + Math.random() * 0.08);
      col[i * 3 + 2] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size: 3.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9 });
    return new THREE.Points(geo, mat);
  }

  makePlanet() {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(880, 48, 32),
      new THREE.ShaderMaterial({
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(0x6fa8d8) },
          bottom: { value: new THREE.Color(0x0d2036) },
        },
        vertexShader: 'varying vec3 vN; varying vec2 vUv; void main(){ vN = normalize(normalMatrix * normal); vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vN; varying vec2 vUv; void main(){ float l = clamp(dot(vN, normalize(vec3(-0.5,0.4,0.75))), 0.0, 1.0); float band = 0.5 + 0.5*sin(vUv.y*48.0); vec3 base = mix(bottom, top, l*0.85 + band*0.12); gl_FragColor = vec4(base, 1.0); }',
      }),
    );
    planet.position.set(1900, 120, -2500);
    this.scene.add(planet);

    const band = new THREE.Mesh(
      new THREE.RingGeometry(1080, 1560, 96),
      new THREE.MeshBasicMaterial({ color: 0xa8d2ee, transparent: true, opacity: 0.22, side: THREE.DoubleSide, fog: false }),
    );
    band.position.copy(planet.position);
    band.rotation.x = -1.28;
    band.rotation.z = 0.32;
    this.scene.add(band);
    this.planet = planet;

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(940, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0x3f7fb0, transparent: true, opacity: 0.1, side: THREE.BackSide, fog: false }),
    );
    glow.position.copy(planet.position);
    this.scene.add(glow);

    // distant orbital ring habitat catching the light
    const farRing = new THREE.Mesh(
      new THREE.TorusGeometry(2300, 26, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x2b4a63, fog: false }),
    );
    farRing.position.set(-900, 540, -2100);
    farRing.rotation.x = 1.1;
    farRing.rotation.y = 0.4;
    this.scene.add(farRing);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- player rig ----------
  buildPlayerRig() {
    const g = new THREE.Group();
    const mat = (hex) => new THREE.MeshLambertMaterial({ color: hex });
    const jacket = mat(0x2f9fb8);
    const pants = mat(0x243040);
    const skin = mat(0xc79a76);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.3), jacket);
    torso.position.y = 1.16;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skin);
    head.position.y = 1.63;
    const hips = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.28), pants);
    hips.position.y = 0.79;

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.66, 0.2), pants);
    legL.position.set(-0.12, 0.44, 0);
    const legR = legL.clone();
    legR.position.x = 0.12;

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.6, 0.18), jacket);
    armL.position.set(-0.33, 1.2, 0);
    const armR = armL.clone();
    armR.position.x = 0.33;

    const weapon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.75), mat(0x8a9096));
    weapon.position.set(0, 1.1, 0.45);
    weapon.visible = false;

    for (const m of [torso, head, hips, legL, legR, armL, armR, weapon]) {
      m.castShadow = true;
      g.add(m);
    }
    this.playerRig = { group: g, torso, head, hips, legL, legR, armL, armR, weapon, swing: 0 };
    this.scene.add(g);
  }

  buildCockpitProto() {
    const g = new THREE.Group();
    const dark = new THREE.MeshLambertMaterial({ color: 0x151a1f });
    const soft = new THREE.MeshLambertMaterial({ color: 0x242c33 });
    const glow = new THREE.MeshBasicMaterial({ color: 0x59d7f0, toneMapped: false });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.5), soft);
    dash.position.set(0, 0.78, 0.62);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.03), glow);
    screen.position.set(-0.3, 0.95, 0.42);
    screen.rotation.x = -0.4;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20), dark);
    wheel.position.set(-0.33, 1.0, 0.34);
    wheel.rotation.x = -0.5;
    const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.1), dark);
    pillarL.position.set(-0.7, 1.3, 0.45);
    pillarL.rotation.z = 0.22;
    const pillarR = pillarL.clone();
    pillarR.position.x = 0.7;
    pillarR.rotation.z = -0.22;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.5), dark);
    roof.position.set(0, 1.72, 0.2);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.9), soft);
    hood.position.set(0, 0.82, 1.55);
    for (const m of [dash, screen, wheel, pillarL, pillarR, roof, hood]) g.add(m);
    this.cockpitProto = { group: g, wheel };
    g.visible = false;
    this.scene.add(g);
  }

  // ---------- static world ----------
  build(net, city) {
    this.net = net;
    this.city = city;

    // ---------- station hull ----------
    const hullR = (net.extent || 900) + 160;
    const hullB = new GeoBuilder();
    hullB.disc(0, 0, -0.09, hullR, 96, 0x151e26);
    hullB.ring(0, 0, -0.05, hullR - 46, hullR - 8, 96, 0x1b242b);
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const nx = -sa * 0.9;
      const nz = ca * 0.9;
      hullB.quad(
        [ca * 64 - nx, -0.04, sa * 64 - nz],
        [ca * 64 + nx, -0.04, sa * 64 + nz],
        [ca * (hullR - 8) + nx, -0.04, sa * (hullR - 8) + nz],
        [ca * (hullR - 8) - nx, -0.04, sa * (hullR - 8) - nz],
        i % 3 === 0 ? 0x1a232a : 0x141c22,
      );
    }
    for (const rr of [hullR * 0.3, hullR * 0.52, hullR * 0.74]) {
      hullB.ring(0, 0, 0.0, rr - 0.9, rr + 0.9, 96, 0x1c3d4a);
      hullB.ring(0, 0, -0.02, rr + 0.9, rr + 3.4, 96, 0x18222a);
    }
    hullB.ring(0, 0, 0.005, 56, 58.5, 64, 0x2a5566);
    // hull rim wall
    const rimPts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      rimPts.push({ x: Math.cos(a) * (hullR - 8), z: Math.sin(a) * (hullR - 8) });
    }
    wallRibbon(hullB, rimPts, -14, -0.05, 0x1d262d, 0);
    const hullMesh = new THREE.Mesh(hullB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    hullMesh.receiveShadow = true;
    this.scene.add(hullMesh);

    const roadB = new GeoBuilder();
    const paintB = new GeoBuilder();
    const walkB = new GeoBuilder();
    const kerbB = new GeoBuilder();
    const structB = new GeoBuilder();
    const windowB = new GeoBuilder();
    const propB = new GeoBuilder();
    const poolB = new GeoBuilder();
    this.signs = new SignAtlas();
    this.dynSigns = new SignAtlas();

    // ---------- decks and pavements ----------
    for (const edge of net.edges) {
      const half = edge.width / 2;
      roadB.ribbon(edge.pts, half, 0.02, edge.type === 'motorway' ? PLATE_ALT : PLATE);

      const nodeA = net.nodes[edge.a];
      const nodeB = net.nodes[edge.b];
      const cutA = (nodeA.radius || 8) + 0.4;
      const cutB = (nodeB.radius || 8) + 0.4;

      if (edge.spec.pavement > 0) {
        const pw = edge.spec.pavement;
        const pts = slicePoints(edge, cutA, edge.length - cutB, 3);
        for (const side of [-1, 1]) {
          // pavement platform between junctions (no overlap on the junction itself)
          if (pts.length > 1) {
            const innerOff = half + 0.35;
            const midOff = innerOff + pw / 2;
            walkB.ribbon(pts, pw / 2, 0.19, WALK, side * midOff);
            walkB.ribbon(pts, pw / 2 - 0.22, 0.2, WALK_TOP, side * midOff);
            wallRibbon(kerbB, pts, 0, 0.2, KERB, side * innerOff);
            wallRibbon(kerbB, pts, 0.19, 0.21, 0x6b7a86, side * (innerOff - 0.05));
            // safety strip along the kerb
            paintB.ribbon(pts, 0.09, 0.215, 0xffc861, side * (innerOff + 0.28));
            paintB.ribbon(pts, 0.06, 0.215, LIGHT_STRIP, side * (innerOff + pw - 0.35));
          }
          paintB.ribbon(pts, 0.07, 0.04, PLATE_PAINT, side * (half - 0.32));
        }
      }

      if (edge.spec.median) {
        roadB.ribbon(edge.pts, 0.7, 0.17, 0x2b343c);
        paintB.ribbon(edge.pts, 0.06, 0.2, 0xd8c15a, 0.6);
        paintB.ribbon(edge.pts, 0.06, 0.2, 0xd8c15a, -0.6);
        addDashes(paintB, edge, 0, edge.width * 0.25);
        addDashes(paintB, edge, 0, -edge.width * 0.25);
      } else if (edge.oneWay) {
        addDashes(paintB, edge, 0, 0);
      } else {
        paintB.ribbon(edge.pts, 0.07, 0.04, 0xd8c15a, 0);
      }

      // guard rails along elevated decks
      if (edge.spec.rail) {
        for (const side of [-1, 1]) {
          const pts = slicePoints(edge, cutA, edge.length - cutB, 6);
          const off = side * (half + (edge.spec.pavement || 0) + 0.5);
          railRun(propB, pts, off, 1.1);
        }
      }

      // elevated maglev guideway above the transit spine
      if (edge.type === 'motorway') {
        const guide = slicePoints(edge, 2, edge.length - 2, 7);
        if (guide.length > 1) {
          structB.ribbon(guide, 1.25, 9.1, 0x2a343d);
          structB.ribbon(guide, 0.85, 9.35, 0x35414b);
          paintB.ribbon(guide, 0.16, 9.42, 0x4fd6e8);
          wallRibbon(structB, guide, 8.55, 9.1, 0x3d4a54, 1.25);
          wallRibbon(structB, guide, 8.55, 9.1, 0x3d4a54, -1.25);
          for (let i = 0; i < guide.length; i += 2) {
            const p = guide[i];
            const y0 = 8.4;
            propB.box(p.x, y0 / 2, p.z, 0.9, y0, 0.9, 0x232c34);
            propB.box(p.x, y0, p.z, 1.6, 0.4, 1.6, 0x2f3a44);
          }
        }
      }
    }

    // ---------- junctions ----------
    this.lampInstances = [];
    this.pedLamps = [];
    for (const node of net.nodes) {
      const radius = node.radius || 9;
      const pw = node.pavement || 0;
      roadB.disc(node.x, node.z, 0.03, radius, 20, PLATE);

      if (pw > 0) {
        // Corner platforms: a pavement ring with a gap at every road entry.
        const R0 = radius + 0.35;
        const R1 = radius + pw + 0.5;
        const segs = 56;
        const entries = node.links.map((link) => {
          const edge = net.edges[link.edge];
          const p = net.pointAt(link.edge, 0, link.dir === 0 ? 5 : edge.length - 5);
          return {
            ang: Math.atan2(p.z - node.z, p.x - node.x),
            half: Math.atan2(edge.width / 2 + 1.1, radius) + 0.02,
          };
        });
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI * 2;
          const a1 = ((i + 1) / segs) * Math.PI * 2;
          const mid = (a0 + a1) / 2;
          let skip = false;
          for (const e of entries) {
            const diff = Math.abs((((mid - e.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI));
            if (diff < e.half) {
              skip = true;
              break;
            }
          }
          if (skip) continue;
          const c0 = Math.cos(a0);
          const s0 = Math.sin(a0);
          const c1 = Math.cos(a1);
          const s1 = Math.sin(a1);
          const inner0 = [node.x + c0 * R0, 0.19, node.z + s0 * R0];
          const inner1 = [node.x + c1 * R0, 0.19, node.z + s1 * R0];
          const outer0 = [node.x + c0 * R1, 0.19, node.z + s0 * R1];
          const outer1 = [node.x + c1 * R1, 0.19, node.z + s1 * R1];
          walkB.quad(inner0, outer0, outer1, inner1, WALK);
          const top0 = [node.x + c0 * (R0 + 0.2), 0.2, node.z + s0 * (R0 + 0.2)];
          const top1 = [node.x + c1 * (R0 + 0.2), 0.2, node.z + s1 * (R0 + 0.2)];
          const topO0 = [node.x + c0 * (R1 - 0.25), 0.2, node.z + s0 * (R1 - 0.25)];
          const topO1 = [node.x + c1 * (R1 - 0.25), 0.2, node.z + s1 * (R1 - 0.25)];
          walkB.quad(top0, topO0, topO1, top1, WALK_TOP);
          // kerb face down to the deck
          kerbB.quad(
            [node.x + c0 * R0, 0.02, node.z + s0 * R0],
            [node.x + c1 * R0, 0.02, node.z + s1 * R0],
            [node.x + c1 * R0, 0.19, node.z + s1 * R0],
            [node.x + c0 * R0, 0.19, node.z + s0 * R0],
            KERB,
          );
          // light strip around the outer lip
          paintB.quad(
            [node.x + c0 * (R1 - 0.28), 0.205, node.z + s0 * (R1 - 0.28)],
            [node.x + c1 * (R1 - 0.28), 0.205, node.z + s1 * (R1 - 0.28)],
            [node.x + c1 * R1, 0.205, node.z + s1 * R1],
            [node.x + c0 * R1, 0.205, node.z + s0 * R1],
            LIGHT_STRIP,
          );
        }
      }

      for (const link of node.links) {
        const edge = net.edges[link.edge];
        const approach = 1 - link.dir;
        const start = approach === 0 ? 0 : edge.length;
        const p = net.pointAt(link.edge, approach, start);
        const rx = p.tz;
        const rz = -p.tx;
        const axis = Math.abs(p.tx) >= Math.abs(p.tz) ? 'ew' : 'ns';

        // zebra across this approach
        if (edge.spec.pavement > 0) {
          const cross = net.crossingAt(node, link.edge, approach);
          const d = cross.distance;
          if (d > 2 && d < edge.length - 2) {
            const s = net.pointAt(link.edge, approach, d);
            const bars = Math.floor(edge.width / 1.35);
            for (let k = 0; k < bars; k++) {
              const off = -edge.width / 2 + 0.7 + k * 1.35;
              paintB.plate(s.x + s.tz * off, 0.045, s.z - s.tx * off, 1.0, 0.55, PLATE_PAINT, Math.atan2(s.tx, s.tz) + Math.PI / 2);
            }
            // pedestrian signal poles on both kerbs
            for (const side of [1, -1]) {
              const px = s.x + s.tz * side * (edge.width / 2 + edge.spec.pavement * 0.52);
              const pz = s.z - s.tx * side * (edge.width / 2 + edge.spec.pavement * 0.52);
              propB.cylinderY(px, 0, pz, 0.09, 3.0, 6, 0x39424b);
              this.pedLamps.push({ x: px, y: 3.05, z: pz, node, axis });
            }
          }
        }

        // vehicle signals
        if (node.lights) {
          const px = node.x + rx * (radius + 1.4);
          const pz = node.z + rz * (radius + 1.4);
          propB.cylinderY(px, 0, pz, 0.13, 4.2, 6, 0x39424b);
          propB.box(px, 4.3, pz, 0.36, 0.8, 0.36, 0x1d2429);
          this.lampInstances.push({ x: px, y: 4.55, z: pz, node, axis });
        }
      }

      // deck name board
      const nameEdge = node.links.length ? net.edges[node.links[0].edge] : null;
      if (nameEdge && nameEdge.spec.pavement > 0) {
        const ang = node.id * 1.7;
        const px = node.x + Math.cos(ang) * (radius + 2.2);
        const pz = node.z + Math.sin(ang) * (radius + 2.2);
        propB.cylinderY(px, 0.2, pz, 0.06, 3.1, 5, 0x39424b);
        const fr = frameAt(px, 3.35, pz, ang + Math.PI / 2, 2.4, 0.75);
        const nm = nameEdge.name.replace(' (one way)', '');
        this.signs.quad(fr.corners, nm.toUpperCase(), nameEdge.spec.label.toUpperCase(), '#4fd6e8');
        fr.back.forEach((c) => propB.box(c[0], c[1], c[2], 0.1, 0.1, 0.1, 0x2a3238));
      }
    }

    // ---------- station pylon at the core ----------
    const coreNode = net.nodes.reduce((best, n) => (Math.hypot(n.x, n.z) < Math.hypot(best.x, best.z) ? n : best), net.nodes[0]);
    const pylonAngle = 0.8;
    const px = coreNode.x + Math.cos(pylonAngle) * 46;
    const pz = coreNode.z + Math.sin(pylonAngle) * 46;
    propB.box(px, 6, pz, 1.2, 12, 1.2, 0x2b343b);
    propB.box(px, 0.4, pz, 6, 0.8, 6, 0x1d242a);
    const pylonSign = frameAt(px, 9.4, pz, pylonAngle + Math.PI / 2, 7.2, 3.6);
    this.signs.quad(pylonSign.corners, 'HELIX STATION', 'ORBITAL HABITAT · L2', '#e8b04b');
    const pylonSign2 = frameAt(px, 12.4, pz, pylonAngle + Math.PI / 2, 7.2, 1.8);
    this.signs.quad(pylonSign2.corners, 'ALL DECKS', 'POPULATION ' + '—', '#4fd6e8');
    this.pylonSignMesh = pylonSign;

    // rotating holographic ring above the station pylon
    const holo = new THREE.Mesh(
      new THREE.TorusGeometry(15, 0.3, 8, 72),
      new THREE.MeshBasicMaterial({ color: 0x4fd6e8, transparent: true, opacity: 0.5, fog: false, toneMapped: false }),
    );
    holo.position.set(px, 32, pz);
    holo.rotation.x = Math.PI / 2;
    this.scene.add(holo);
    const holo2 = new THREE.Mesh(
      new THREE.TorusGeometry(9, 0.18, 6, 48),
      new THREE.MeshBasicMaterial({ color: 0xe8b04b, transparent: true, opacity: 0.4, fog: false, toneMapped: false }),
    );
    holo2.position.set(px, 36, pz);
    holo2.rotation.x = Math.PI / 2.4;
    this.scene.add(holo2);
    this.holo = { a: holo, b: holo2, base: 32 };

    // ---------- modules ----------
    for (const b of city.buildings) buildModule(b, structB, windowB, paintB, propB, this.signs);

    // ---------- car parks ----------
    for (const lot of city.parkings) buildParking(lot, structB, paintB, propB, this.signs, poolB);

    // ---------- construction plots (static pads, one shared rig) ----------
    for (const plot of city.plots) {
      structB.box(plot.x, 0.12, plot.z, plot.w, 0.24, plot.d, 0x1d252b, plot.rot);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cos = Math.cos(plot.rot);
          const sin = Math.sin(plot.rot);
          const cx = plot.x + (sx * plot.w) / 2 * cos + (sz * plot.d) / 2 * sin;
          const cz = plot.z - (sx * plot.w) / 2 * sin + (sz * plot.d) / 2 * cos;
          propB.box(cx, 0.7, cz, 0.3, 1.4, 0.3, 0xc9962f);
        }
      }
      const fr = frameAt(plot.x, 0.9, plot.z, plot.rot, plot.w * 0.6, 0.7);
      this.signs.quad(fr.corners, plot.label, 'CONSTRUCTION PLOT', '#c9962f');
      paintB.box(plot.x, 0.26, plot.z, plot.w * 0.94, 0.04, 0.22, 0xc9962f, plot.rot);
    }
    this.buildRig();

    // ---------- street furniture along pavements ----------
    for (const edge of net.edges) {
      if (edge.spec.pavement <= 0) continue;
      const step = 40;
      let flip = false;
      for (let d = 20; d < edge.length - 20; d += step) {
        flip = !flip;
        const side = flip ? 1 : -1;
        const p = sample(edge.pts, edge.cum, d);
        const q = sample(edge.pts, edge.cum, Math.min(edge.length, d + 0.6));
        const tx = q.x - p.x;
        const tz = q.z - p.z;
        const l = Math.hypot(tx, tz) || 1;
        const rx = (tz / l) * side;
        const rz = (-tx / l) * side;
        const off = edge.width / 2 + edge.spec.pavement * 0.85;
        const lx = p.x + rx * off;
        const lz = p.z + rz * off;
        propB.cylinderY(lx, 0.2, lz, 0.08, 6.2, 5, 0x3d464e);
        propB.box(lx - rx * 0.5, 6.35, lz - rz * 0.5, 1.0, 0.14, 0.34, 0xd8f0ff);
        poolB.disc(lx - rx * 1.1, 0.06, lz - rz * 1.1, 6.2, 10, 0x8fd7f0);
      }
    }

    this.addStaticMesh(roadB, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true);
    this.addStaticMesh(walkB, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true);
    this.addStaticMesh(kerbB, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true);
    this.paintMesh = this.addStaticMesh(paintB, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), false, true);
    this.structMesh = this.addStaticMesh(structB, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true);
    this.addStaticMesh(windowB, this.windowMat, false);
    this.addStaticMesh(propB, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), true);
    this.poolMesh = this.addStaticMesh(poolB, this.poolMat, false);

    const signMesh = this.signs.build();
    this.scene.add(signMesh);
    this.signMesh = signMesh;
    this.dynSignMesh = this.dynSigns.build();
    this.scene.add(this.dynSignMesh);

    // traffic light lamps
    const geo = new THREE.SphereGeometry(0.19, 8, 6);
    this.tlMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), Math.max(1, this.lampInstances.length));
    this.tlMesh.count = this.lampInstances.length;
    this.tlDummy = new THREE.Object3D();
    this.tlColor = new THREE.Color();
    this.scene.add(this.tlMesh);

    this.pedMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), Math.max(1, this.pedLamps.length));
    this.pedMesh.count = this.pedLamps.length;
    this.scene.add(this.pedMesh);

    this.buildMonorail(net);
    this.updateTrafficLights(true);
  }

  // ---------- maglev train on the transit spine ----------
  buildMonorail(net) {
    const path = [];
    const edges = net.edges.filter((e) => e.type === 'motorway');
    for (const e of edges) {
      e.pts.forEach((p, i) => {
        if (path.length && i === 0) return;
        path.push({ x: p.x, z: p.z });
      });
    }
    if (path.length < 4) return;
    const cum = [0];
    for (let i = 1; i < path.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
    }
    this.guide = { path, cum, len: cum[cum.length - 1] };

    const b = new GeoBuilder();
    b.box(0, 1.5, 0, 2.4, 2.0, 15, 0xd8e4ec, 0, 0x9fb6c4);
    b.box(0, 2.7, 0, 2.0, 0.5, 12, 0x1c242b);
    b.box(0, 1.1, 0, 2.5, 0.35, 15.2, 0x2f7f96);
    for (const sz of [-1, 1]) {
      b.box(0, 1.6, sz * 7.6, 2.0, 1.4, 0.6, 0x20363f);
    }
    const geo = b.build();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.pods = [];
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.pods.push({ mesh, d: (this.guide.len / 3) * i + 20 });
    }
  }

  updateMonorail(dt) {
    if (!this.pods || !this.guide) return;
    const { path, cum, len } = this.guide;
    for (const pod of this.pods) {
      pod.d = (pod.d + dt * 26) % len;
      let lo = 0;
      let hi = cum.length - 1;
      while (lo < hi - 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] <= pod.d) lo = mid;
        else hi = mid;
      }
      const segLen = cum[hi] - cum[lo] || 1;
      const t = (pod.d - cum[lo]) / segLen;
      const a = path[lo];
      const b = path[hi];
      pod.mesh.position.set(a.x + (b.x - a.x) * t, 9.45, a.z + (b.z - a.z) * t);
      pod.mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    }
  }

  addStaticMesh(builder, material, shadow = false, noCast = true) {
    if (builder.empty) return null;
    const mesh = new THREE.Mesh(builder.build(), material);
    if (shadow) mesh.receiveShadow = true;
    if (shadow && !noCast) mesh.castShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  updateTrafficLights(force = false) {
    if (!this.tlMesh) return;
    const t = performance.now();
    if (!force && t - (this.lastTlUpdate || 0) < 120) return;
    this.lastTlUpdate = t;
    const net = this.net;
    for (let i = 0; i < this.lampInstances.length; i++) {
      const l = this.lampInstances[i];
      const green = net.isGreen(l.node, l.axis);
      this.tlDummy.position.set(l.x, l.y, l.z);
      this.tlDummy.updateMatrix();
      this.tlMesh.setMatrixAt(i, this.tlDummy.matrix);
      this.tlColor.setHex(green ? 0x35d06c : 0xd0342a);
      this.tlMesh.setColorAt(i, this.tlColor);
    }
    this.tlMesh.instanceMatrix.needsUpdate = true;
    if (this.tlMesh.instanceColor) this.tlMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < this.pedLamps.length; i++) {
      const l = this.pedLamps[i];
      const walk = net.pedClear(l.node, l.axis);
      this.tlDummy.position.set(l.x, l.y, l.z);
      this.tlDummy.updateMatrix();
      this.pedMesh.setMatrixAt(i, this.tlDummy.matrix);
      this.tlColor.setHex(walk ? 0x7dffb2 : 0xe8564a);
      this.pedMesh.setColorAt(i, this.tlColor);
    }
    this.pedMesh.instanceMatrix.needsUpdate = true;
    if (this.pedMesh.instanceColor) this.pedMesh.instanceColor.needsUpdate = true;
  }

  // ---------- construction rig (one shared, moved to the active build) ----------
  buildRig() {
    const g = new THREE.Group();
    const frameMat = new THREE.MeshLambertMaterial({ color: 0x9c752f });
    const barMat = new THREE.MeshLambertMaterial({ color: 0xd8a63a });
    const frame = new THREE.Group();
    const h = 4.2;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, h, 0.26), frameMat);
        post.position.set(sx * 8, h / 2, sz * 6);
        post.castShadow = true;
        frame.add(post);
      }
    }
    for (const sy of [1.6, 3.2]) {
      for (const sz of [-1, 1]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, 0.14), barMat);
        beam.position.set(0, sy, sz * 6);
        frame.add(beam);
      }
    }
    g.add(frame);

    const crane = new THREE.Mesh(new THREE.BoxGeometry(0.34, 14, 0.34), new THREE.MeshLambertMaterial({ color: 0xd8a63a }));
    crane.position.set(8.5, 7, -6.5);
    g.add(crane);
    const jib = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 0.3), new THREE.MeshLambertMaterial({ color: 0xd8a63a }));
    jib.position.set(4.5, 13.6, -6.5);
    g.add(jib);

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false }),
    );
    beacon.position.set(8.5, 14.2, -6.5);
    g.add(beacon);

    g.visible = false;
    this.scene.add(g);
    this.rig = { group: g, frame, beacon, lotId: null };
  }

  updateSites() {
    const st = this.game.station;
    if (!st || !this.rig) return;
    const active = st.builds[0];
    if (!active) {
      this.rig.group.visible = false;
      return;
    }
    const lot = (this.city.plots || []).find((p) => p.id === active.lotId);
    if (!lot) {
      this.rig.group.visible = false;
      return;
    }
    this.rig.group.visible = true;
    this.rig.group.position.set(lot.x, 0, lot.z);
    this.rig.group.rotation.y = lot.rot;
    this.rig.frame.scale.y = 0.25 + Math.min(1, active.progress) * 1.4;
    this.rig.beacon.material.color.setHex(active.progress > 0.85 ? 0x7dffb2 : 0xffb347);
  }

  // ---------- dynamic modules (built while playing) ----------
  addBuilding(b) {
    const structB = new GeoBuilder();
    const windowB = new GeoBuilder();
    const paintB = new GeoBuilder();
    const propB = new GeoBuilder();
    const quads = [];
    buildModule(b, structB, windowB, paintB, propB, this.signs, quads, true);

    if (!structB.empty) {
      const mesh = new THREE.Mesh(structB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      b.mesh = mesh;
    }
    if (!windowB.empty) this.scene.add(new THREE.Mesh(windowB.build(), this.windowMat));
    if (!paintB.empty) this.scene.add(new THREE.Mesh(paintB.build(), this.signMat));
    if (!propB.empty) this.scene.add(new THREE.Mesh(propB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));

    for (const q of quads) this.dynamicSignQuads.push(q);
    this.rebuildDynamicSigns();
  }

  addParking(lot) {
    const structB = new GeoBuilder();
    const paintB = new GeoBuilder();
    const propB = new GeoBuilder();
    const poolB = new GeoBuilder();
    const proxy = {
      quad: (corners, text, sub, tone) => this.dynamicSignQuads.push({ corners, text, sub, tone }),
    };
    buildParking(lot, structB, paintB, propB, proxy, poolB);
    if (!structB.empty) {
      const m = new THREE.Mesh(structB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
    }
    if (!paintB.empty) this.scene.add(new THREE.Mesh(paintB.build(), this.signMat));
    if (!propB.empty) {
      const m = new THREE.Mesh(propB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
      m.castShadow = true;
      this.scene.add(m);
    }
    if (!poolB.empty) this.scene.add(new THREE.Mesh(poolB.build(), this.poolMat));
    this.rebuildDynamicSigns();
  }

  rebuildDynamicSigns() {
    const atlas = this.dynSigns;
    atlas.pos = [];
    atlas.uv = [];
    atlas.norm = [];
    for (const q of this.dynamicSignQuads) atlas.quad(q.corners, q.text, q.sub, q.tone);
    if (this.dynSignMesh) {
      this.scene.remove(this.dynSignMesh);
      this.dynSignMesh.geometry.dispose();
    }
    this.dynSignMesh = atlas.build();
    this.scene.add(this.dynSignMesh);
  }

  // ---------- entities ----------
  ensureVehicle(v) {
    let mesh = this.carMeshes.get(v.id);
    if (!mesh) {
      const geo = carGeometry(v.spec, v.color, v.owner === 'police');
      mesh = new THREE.Mesh(geo, this.carMat);
      mesh.castShadow = true;
      mesh.position.set(v.x, 0, v.z);
      mesh.rotation.y = v.heading;
      this.scene.add(mesh);
      this.carMeshes.set(v.id, mesh);
    }
    return mesh;
  }

  ensureNPC(npc) {
    let mesh = this.npcMeshes.get(npc.id);
    if (!mesh) {
      const geo = characterGeometry(npc.shirt, npc.pants, npc.skin);
      mesh = new THREE.Mesh(geo, this.characterMat);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.npcMeshes.set(npc.id, mesh);
    }
    return mesh;
  }

  update(dt) {
    const g = this.game;
    const p = g.player;

    this.updateTrafficLights();
    this.updateSites();
    this.updateSky(g.clockMinutes);
    this.updateMonorail(dt);
    if (this.holo) {
      this.holo.a.rotation.z += dt * 0.18;
      this.holo.b.rotation.z -= dt * 0.26;
      this.holo.a.position.y = this.holo.base + Math.sin(performance.now() * 0.0004) * 1.4;
    }

    const driving = !!p.vehicle;
    this.playerRig.group.visible = !driving;
    if (!driving) {
      const rig = this.playerRig;
      rig.group.position.set(p.x, p.groundY ?? 0.19, p.z);
      rig.group.rotation.y = p.heading;
      rig.swing += dt * (p.moving ? 9 : 2);
      const amp = p.moving ? 0.55 : 0.06;
      rig.legL.rotation.x = Math.sin(rig.swing) * amp;
      rig.legR.rotation.x = -Math.sin(rig.swing) * amp;
      rig.armL.rotation.x = -Math.sin(rig.swing) * amp * 0.8;
      rig.armR.rotation.x = Math.sin(rig.swing) * amp * 0.8;
      rig.weapon.visible = !!g.equipped;
      if (g.equipped) {
        const item = g.itemDef(g.equipped);
        const len = item && item.melee ? 0.85 : 0.5;
        rig.weapon.scale.z = len;
        rig.weapon.position.set(0.3, 1.05, 0.35);
        rig.weapon.rotation.set(g.attackAnim > 0 ? -1.1 * Math.min(1, g.attackAnim * 3) : 0, 0, 0);
      }
    }

    const seen = new Set();
    for (const v of g.vehicles) {
      seen.add(v.id);
      const mesh = this.ensureVehicle(v);
      mesh.position.set(v.x, 0, v.z);
      mesh.rotation.y = v.heading;
      mesh.visible = !(driving && p.vehicle === v);
    }
    for (const [id, mesh] of this.carMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(mesh);
        mesh.geometry.dispose();
        this.carMeshes.delete(id);
      }
    }

    if (this.trafficMeshes && this.trafficMeshes.length === g.traffic.length) {
      g.traffic.forEach((car, i) => {
        const mesh = this.trafficMeshes[i];
        mesh.position.set(car.x, 0, car.z);
        mesh.rotation.y = car.heading;
      });
    }

    const npcSeen = new Set();
    for (const npc of g.npcs) {
      npcSeen.add(npc.id);
      const mesh = this.ensureNPC(npc);
      mesh.visible = !npc.building;
      if (!npc.building) {
        mesh.position.set(npc.x, npc.down ? 0.3 : 0.19, npc.z);
        mesh.rotation.y = npc.heading;
        mesh.rotation.x = npc.down ? -Math.PI / 2 : 0;
        if (!npc.down) {
          const bob = npc.moving === false ? 0 : 0.03;
          mesh.position.y = 0.19 + Math.abs(Math.sin(performance.now() * 0.006 + npc.id)) * bob;
        }
      }
    }

    if (driving) {
      const v = p.vehicle;
      this.cockpitProto.group.visible = true;
      const cos = Math.cos(v.heading);
      const sin = Math.sin(v.heading);
      const localX = -0.34;
      const localZ = -0.1;
      const vx = v.x + localX * cos + localZ * sin;
      const vz = v.z - localX * sin + localZ * cos;
      this.cockpitProto.group.position.set(vx, 0, vz);
      this.cockpitProto.group.rotation.y = v.heading;
      this.cockpitProto.wheel.rotation.z = g.steerVisual * 2.2;
    } else {
      this.cockpitProto.group.visible = false;
    }

    this.updateCamera(dt);
  }

  // Camera always sits behind the facing direction and looks forward along it.
  updateCamera(dt) {
    const g = this.game;
    const p = g.player;

    if (p.vehicle) {
      const v = p.vehicle;
      const cos = Math.cos(v.heading);
      const sin = Math.sin(v.heading);
      const localX = -0.34;
      const localZ = -0.12;
      const cx = v.x + localX * cos + localZ * sin;
      const cz = v.z - localX * sin + localZ * cos;
      this.camera.position.set(cx, 1.14, cz);
      const yaw = v.heading + g.look.offset;
      const target = new THREE.Vector3(cx + Math.sin(yaw) * 12, 1.14 + Math.tan(g.look.pitch) * 12, cz + Math.cos(yaw) * 12);
      this.camera.lookAt(target);
      this.camera.fov = 74;
      this.camera.updateProjectionMatrix();
      this.camDist = 0;
      return;
    }

    // Yaw is locked forward (limited glance), never behind the player.
    const yaw = p.heading + g.look.glance;
    const base = p.groundY ?? 0.19;
    const head = new THREE.Vector3(p.x, base + 1.5, p.z);
    let back = 3.5;
    let cx = head.x - Math.sin(yaw) * back;
    let cz = head.z - Math.cos(yaw) * back;
    let cy = base + 2.05 + Math.sin(g.look.pitch) * 1.5;

    // keep the camera out of geometry
    const blocked = this.cameraBlocked(cx, cz);
    if (blocked) {
      back = 1.1;
      cx = head.x - Math.sin(yaw) * back;
      cz = head.z - Math.cos(yaw) * back;
      cy = base + 1.9;
    }
    this.camDist = back;
    this.camera.position.set(cx, Math.max(0.9, cy), cz);
    const target = new THREE.Vector3(
      cx + Math.sin(yaw) * 16,
      Math.max(0.9, cy) - 0.55 + Math.tan(g.look.pitch) * 14,
      cz + Math.cos(yaw) * 16,
    );
    this.camera.lookAt(target);
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();
  }

  cameraBlocked(x, z) {
    const list = this.city ? this.city.buildings : [];
    for (const b of list) {
      if (b.built === false) continue;
      if (Math.abs(x - b.x) > b.w + b.d + 2 || Math.abs(z - b.z) > b.w + b.d + 2) continue;
      const dx = x - b.x;
      const dz = z - b.z;
      const cos = Math.cos(b.rot);
      const sin = Math.sin(b.rot);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < b.w / 2 + 0.5 && Math.abs(lz) < b.d / 2 + 0.5) return b;
    }
    return null;
  }

  updateSky(minutes) {
    // Stations do not have weather; the floodlights follow the shift clock.
    const t = (minutes / 1440) * Math.PI * 2;
    const day = Math.max(0, Math.min(1, Math.sin(t - Math.PI / 2) * 1.6 + 0.55));
    const night = 1 - day;
    this.key.intensity = 0.7 + 1.1 * day;
    this.hemi.intensity = 0.4 + 0.4 * day;
    if (this.rim) this.rim.intensity = 0.3 + 0.45 * day;
    this.key.color.setRGB(0.86 + 0.1 * day, 0.92 + 0.06 * day, 1);
    this.hemi.color.setRGB(0.5 + 0.12 * day, 0.66 + 0.14 * day, 0.9);
    this.windowMat.emissiveIntensity = 0.35 + night * 1.15;
    this.signMat.color.setScalar(0.72 + 0.28 * day);
    this.poolMat.opacity = 0.08 + night * 0.2;

    const p = this.game.player;
    this.key.position.set(p.x + 150, 260, p.z - 120);
    this.key.target.position.set(p.x, 0, p.z);
    this.key.target.updateMatrixWorld();
    if (this.starField) this.starField.material.opacity = 0.55 + night * 0.45;
  }

  // Depth-only backdrop: a dark zenith that warms to a teal glow at the rim.
  makeSkyDome() {
    const geo = new THREE.SphereGeometry(1800, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x05080d) },
        bottom: { value: new THREE.Color(0x0a141d) },
        glow: { value: new THREE.Color(0x2a6f8a) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 top;
        uniform vec3 bottom;
        uniform vec3 glow;
        varying vec3 vPos;
        void main() {
          float h = normalize(vPos).y;
          vec3 col = mix(bottom, top, smoothstep(-0.06, 0.8, h));
          col += glow * exp(-abs(h) * 7.5) * 0.5;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = -3;
    return mesh;
  }

  createTrafficMeshes(traffic) {
    this.trafficMeshes = traffic.map((car) => {
      const geo = carGeometry(car.spec, car.color, false);
      const mesh = new THREE.Mesh(geo, this.carMat);
      mesh.castShadow = true;
      this.scene.add(mesh);
      return mesh;
    });
  }

  showRoute(points) {
    this.clearRoute();
    if (!points || points.length < 2) return;
    const b = new GeoBuilder();
    for (let i = 0; i < points.length - 1; i++) {
      b.ribbon([points[i], points[i + 1]], 0.55, 0.1, 0x39d8ef);
    }
    const beam = points[points.length - 1];
    b.cylinderY(beam.x, 0, beam.z, 0.6, 26, 8, 0x39d8ef);
    const mesh = new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    mesh.material.transparent = true;
    mesh.material.opacity = 0.72;
    this.routeMesh = mesh;
    this.scene.add(mesh);
  }

  clearRoute() {
    if (!this.routeMesh) return;
    this.scene.remove(this.routeMesh);
    this.routeMesh.geometry.dispose();
    this.routeMesh.material.dispose();
    this.routeMesh = null;
  }

  tracer(x, z, dx, dz, len) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, 1.35, z),
      new THREE.Vector3(x + dx * len, 1.35, z + dz * len),
    ]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0.9 }));
    this.scene.add(line);
    setTimeout(() => {
      this.scene.remove(line);
      geo.dispose();
    }, 70);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

// ==================== helpers ====================

function slicePoints(edge, from, to, step) {
  const out = [];
  const a = Math.max(0, from);
  const b = Math.min(edge.length, to);
  if (b <= a) return out;
  for (let d = a; d <= b; d += step) {
    const s = sample(edge.pts, edge.cum, d);
    const s2 = sample(edge.pts, edge.cum, Math.min(edge.length, d + 0.5));
    out.push({ x: s.x, z: s.z, tx: s2.x - s.x, tz: s2.z - s.z });
  }
  return out;
}

function wallRibbon(builder, pts, y0, y1, hex, offset) {
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i];
    const q = pts[i + 1];
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l;
    const nz = dx / l;
    const a = [p.x + nx * offset, y0, p.z + nz * offset];
    const b = [q.x + nx * offset, y0, q.z + nz * offset];
    const c = [q.x + nx * offset, y1, q.z + nz * offset];
    const d = [p.x + nx * offset, y1, p.z + nz * offset];
    builder.quad(a, b, c, d, hex);
  }
}

function railRun(builder, pts, offset, height) {
  if (pts.length < 2) return;
  for (const y of [height * 0.55, height]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l;
      const nz = dx / l;
      const a = [p.x + nx * offset, y, p.z + nz * offset];
      const b = [q.x + nx * offset, y, q.z + nz * offset];
      builder.quad(a, b, [b[0], y + 0.07, b[2]], [a[0], y + 0.07, a[2]], RAIL);
    }
  }
  for (let i = 0; i < pts.length; i += 2) {
    const p = pts[i];
    const dx = (pts[i + 1] ? pts[i + 1].x : p.x) - p.x;
    const dz = (pts[i + 1] ? pts[i + 1].z : p.z) - p.z;
    const l = Math.hypot(dx, dz) || 1;
    builder.box(p.x + (-dz / l) * offset, height * 0.5, p.z + (dx / l) * offset, 0.12, height, 0.12, RAIL);
  }
}

// A rectangular sign frame: corners in order BL, BR, TR, TL.
function frameAt(cx, cy, cz, rotY, w, h) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const ux = cos;
  const uz = -sin;
  const hw = w / 2;
  const hh = h / 2;
  const P = (u, v) => [cx + ux * u, cy + v, cz + uz * u];
  return {
    corners: [P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh)],
    back: [P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh)],
  };
}

function addDashes(builder, edge, y, offset) {
  const total = edge.length;
  const dash = 3;
  const gap = 6.5;
  for (let d = 0; d < total - dash; d += dash + gap) {
    const seg = [];
    for (let t = 0; t <= dash; t += 1.5) seg.push(sample(edge.pts, edge.cum, d + t));
    if (seg.length > 1) builder.ribbon(seg, 0.07, y + 0.02, PLATE_PAINT, offset);
  }
}

function faceBasis(b, side) {
  const cos = Math.cos(b.rot);
  const sin = Math.sin(b.rot);
  if (side === 0) return { ox: cos, oz: -sin, ux: sin, uz: cos, half: b.d / 2, w: b.d };
  if (side === 1) return { ox: -cos, oz: sin, ux: -sin, uz: -cos, half: b.d / 2, w: b.d };
  if (side === 2) return { ox: sin, oz: cos, ux: -cos, uz: sin, half: b.w / 2, w: b.w };
  return { ox: -sin, oz: -cos, ux: cos, uz: -sin, half: b.w / 2, w: b.w };
}

function doorFaceIndex(b) {
  const dx = b.door.x - b.x;
  const dz = b.door.z - b.z;
  let best = 0;
  let bestDot = -Infinity;
  for (let side = 0; side < 4; side++) {
    const f = faceBasis(b, side);
    const dot = f.ox * dx + f.oz * dz;
    if (dot > bestDot) {
      bestDot = dot;
      best = side;
    }
  }
  return best;
}

function buildModule(b, structB, windowB, paintB, propB, signs, quadSink = null, dynamic = false) {
  const q = QUALITY[b.quality] || QUALITY.standard;
  const h = b.h;
  const tone = b.landmark ? 0x4a5b66 : q.wall;
  const tone2 = b.landmark ? 0x3c4a54 : q.wall2;

  // plinth and body
  structB.box(b.x, 0.35, b.z, b.w + 1.2, 0.7, b.d + 1.2, 0x2a333a, b.rot);
  structB.box(b.x, h / 2 + 0.6, b.z, b.w, h, b.d, tone, b.rot);
  structB.box(b.x, h + 0.9, b.z, b.w + 0.5, 0.6, b.d + 0.5, tone2, b.rot);

  // panel seams around the perimeter
  const floors = Math.max(1, Math.floor(h / 4));
  for (let i = 1; i < floors; i++) {
    const y = 0.6 + (h / floors) * i;
    structB.box(b.x, y, b.z, b.w + 0.16, 0.22, b.d + 0.16, tone2, b.rot);
  }

  // corner trims, with lit service channels on better modules
  const cos = Math.cos(b.rot);
  const sin = Math.sin(b.rot);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = b.x + (sx * b.w) / 2 * cos + (sz * b.d) / 2 * sin;
      const cz = b.z - (sx * b.w) / 2 * sin + (sz * b.d) / 2 * cos;
      structB.box(cx, h / 2 + 0.6, cz, 0.5, h, 0.5, q.trim, b.rot);
      if (q.tier >= 2) {
        paintB.box(cx, h * 0.5 + 0.6, cz, 0.16, h * 0.9, 0.16, q.roof === 'dome' ? 0xffd48a : 0x8fe6ff);
      }
    }
  }

  // rooftop beacon
  paintB.box(b.x - b.w * 0.32, h + 1.25, b.z - b.d * 0.32, 0.3, 0.3, 0.3, 0xff6a5a);

  addWindows(windowB, b, q);

  // roofs by quality
  if (q.roof === 'dome') {
    structB.ring(b.x, b.z, h + 1.16, Math.min(b.w, b.d) * 0.34, Math.min(b.w, b.d) * 0.38, 18, q.trim);
    dome(windowB, b.x, h + 1.2, b.z, Math.min(b.w, b.d) * 0.34, Math.min(b.w, b.d) * 0.45, 14, 0x8fd8ea);
    propB.cylinderY(b.x, h + 1.2, b.z, 0.25, 3.2, 6, q.trim);
    paintB.cylinderY(b.x, h + 4.3, b.z, 0.34, 0.3, 6, 0xffc861);
  } else if (q.roof === 'crown') {
    structB.box(b.x, h + 1.9, b.z, b.w * 0.6, 1.6, b.d * 0.6, q.trim, b.rot);
    structB.box(b.x, h + 3.1, b.z, b.w * 0.3, 1.0, b.d * 0.3, q.wall, b.rot);
    paintB.box(b.x, h + 1.25, b.z, b.w * 0.62, 0.12, b.d * 0.62, 0x9fe8ff, b.rot);
  } else if (q.roof === 'gantry') {
    for (const sx of [-1, 1]) {
      structB.box(b.x + sx * b.w * 0.3, h + 2.2, b.z, 0.3, 2.6, 0.3, q.trim, b.rot);
    }
    structB.box(b.x, h + 3.6, b.z, b.w * 0.7, 0.4, b.d * 0.7, q.trim, b.rot);
    propB.cylinderY(b.x + b.w * 0.28, 0.6, b.z + b.d * 0.28, 2.1, 7.5, 12, 0x8a7d6a);
    propB.cylinderY(b.x - b.w * 0.3, 0.6, b.z - b.d * 0.2, 1.6, 6.0, 10, 0x7c7161);
  } else {
    // flat roof with plant
    propB.box(b.x + b.w * 0.2, h + 1.6, b.z + b.d * 0.15, b.w * 0.3, 1.4, b.d * 0.3, 0x38424a, b.rot);
    propB.cylinderY(b.x - b.w * 0.25, h + 1.2, b.z - b.d * 0.2, 0.9, 1.8, 8, 0x46525b);
    propB.cylinderY(b.x, h + 1.2, b.z, 0.1, 2.4, 4, 0xb9c6cf);
  }

  // door + signage
  const face = faceBasis(b, doorFaceIndex(b));
  const sx = b.x + face.ox * (face.half + 0.1);
  const sz = b.z + face.oz * (face.half + 0.1);
  const dw = 1.1;
  const dm = 2.7;
  const da = [sx - face.ux * dw, 0.75, sz - face.uz * dw];
  const db = [sx + face.ux * dw, 0.75, sz + face.uz * dw];
  const dc = [sx + face.ux * dw, 0.75 + dm, sz + face.uz * dm];
  const dd = [sx - face.ux * dw, 0.75 + dm, sz - face.uz * dw];
  structB.quad(da, db, dc, dd, 0x10171d);
  paintB.box(sx, 0.72, sz, dw * 2, 0.14, 0.06, 0x59d7f0, b.rot + Math.PI / 2);

  const label = b.shop ? b.shop.name : b.landmark ? b.label : b.kind === 'tower' ? b.label : null;
  if (label) {
    const marker = b.shop ? SHOP_CATEGORIES[b.shop.category].marker : 0x9fb4c7;
    const tone = '#' + new THREE.Color(marker).getHexString();
    const sub = b.shop ? SHOP_CATEGORIES[b.shop.category].label.toUpperCase() : 'STATION FACILITY';
    const signW = Math.min(face.w * 0.72, 7.2);
    const signH = signW * 0.5;
    const corners = [
      [sx - face.ux * (signW / 2), 3.9, sz - face.uz * (signW / 2)],
      [sx + face.ux * (signW / 2), 3.9, sz + face.uz * (signW / 2)],
      [sx + face.ux * (signW / 2), 3.9 + signH, sz + face.uz * (signW / 2)],
      [sx - face.ux * (signW / 2), 3.9 + signH, sz - face.uz * (signW / 2)],
    ];
    if (dynamic) quadSink.push({ corners, text: label.toUpperCase(), sub, tone });
    else signs.quad(corners, label.toUpperCase(), sub, tone);
    paintB.box(sx, 3.88, sz, signW * 0.98, 0.08, 0.1, marker, b.rot + Math.PI / 2);
  }
}

function addWindows(builder, b, q) {
  if (b.h < 5) return;
  const glass = b.landmark ? 0x35434d : q.glass;
  const floors = Math.max(1, Math.floor((b.h - 3.2) / 3.6));
  for (let side = 0; side < 4; side++) {
    const f = faceBasis(b, side);
    const cx = b.x + f.ox * (f.half + 0.06);
    const cz = b.z + f.oz * (f.half + 0.06);
    const usable = f.w - 1.6;
    if (usable < 1.2) continue;

    if (q.windows === 'ribbon') {
      for (let i = 0; i < floors; i++) {
        const y = 3.2 + i * 3.6;
        if (y > b.h - 1.4) break;
        const halfW = usable / 2;
        builder.quad(
          [cx - f.ux * halfW, y, cz - f.uz * halfW],
          [cx + f.ux * halfW, y, cz + f.uz * halfW],
          [cx + f.ux * halfW, y + 1.5, cz + f.uz * halfW],
          [cx - f.ux * halfW, y + 1.5, cz - f.uz * halfW],
          glass,
        );
        // mullions break the ribbon
        const panes = Math.max(2, Math.floor(usable / 2.6));
        for (let p = 1; p < panes; p++) {
          const u = -halfW + (usable / panes) * p;
          const mx = cx + f.ux * u;
          const mz = cz + f.uz * u;
          const nx = f.ox;
          const nz = f.oz;
          builder.quad(
            [mx - nx * 0.02, y + 0.05, mz - nz * 0.02],
            [mx + nx * 0.08 + f.ux * 0.08, y + 0.05, mz + nz * 0.08 + f.uz * 0.08],
            [mx + nx * 0.08 + f.ux * 0.08, y + 1.45, mz + nz * 0.08 + f.uz * 0.08],
            [mx - nx * 0.02, y + 1.45, mz - nz * 0.02],
            q.trim,
          );
        }
      }
    } else if (q.windows === 'porthole') {
      const cols = Math.max(2, Math.floor(usable / 3.4));
      for (let i = 0; i < floors; i++) {
        const y = 3.4 + i * 3.6;
        if (y > b.h - 2) break;
        for (let c = 0; c < cols; c++) {
          const u = -usable / 2 + (usable / (cols - 1 || 1)) * c;
          const px = cx + f.ux * u;
          const pz = cz + f.uz * u;
          porthole(builder, px, y, pz, 0.62, f.ox, f.oz, glass);
        }
      }
    } else if (q.windows === 'strip') {
      for (let i = 0; i < floors; i++) {
        const y = 3.0 + i * 3.6;
        if (y > b.h - 1.2) break;
        const halfW = usable * 0.22;
        builder.quad(
          [cx - f.ux * halfW, y, cz - f.uz * halfW],
          [cx + f.ux * halfW, y, cz + f.uz * halfW],
          [cx + f.ux * halfW, y + 1.2, cz + f.uz * halfW],
          [cx - f.ux * halfW, y + 1.2, cz - f.uz * halfW],
          glass,
        );
      }
    } else {
      const cols = Math.max(2, Math.floor(usable / 2.4));
      for (let i = 0; i < floors; i++) {
        const y = 3.2 + i * 3.5;
        if (y > b.h - 1.4) break;
        for (let c = 0; c < cols; c++) {
          const u = -usable / 2 + (usable / cols) * (c + 0.5);
          const pw = usable / cols * 0.62;
          const px = cx + f.ux * u;
          const pz = cz + f.uz * u;
          builder.quad(
            [px - f.ux * pw / 2, y, pz - f.uz * pw / 2],
            [px + f.ux * pw / 2, y, pz + f.uz * pw / 2],
            [px + f.ux * pw / 2, y + 1.7, pz + f.uz * pw / 2],
            [px - f.ux * pw / 2, y + 1.7, pz - f.uz * pw / 2],
            glass,
          );
        }
      }
    }
  }
}

function porthole(builder, cx, cy, cz, r, nx, nz, hex) {
  const seg = 10;
  const ux = -nz;
  const uz = nx;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const p0 = [cx + ux * Math.cos(a0) * r, cy + Math.sin(a0) * r, cz + uz * Math.cos(a0) * r];
    const p1 = [cx + ux * Math.cos(a1) * r, cy + Math.sin(a1) * r, cz + uz * Math.cos(a1) * r];
    builder.quad([cx, cy, cz], p0, p1, p1, hex);
  }
}

function dome(builder, cx, cy, cz, radius, height, segments, hex) {
  const rings = 3;
  for (let r = 0; r < rings; r++) {
    const t0 = r / rings;
    const t1 = (r + 1) / rings;
    const rad0 = radius * Math.cos(t0 * Math.PI / 2);
    const rad1 = radius * Math.cos(t1 * Math.PI / 2);
    const y0 = cy + Math.sin(t0 * Math.PI / 2) * height;
    const y1 = cy + Math.sin(t1 * Math.PI / 2) * height;
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      builder.quad(
        [cx + Math.cos(a0) * rad0, y0, cz + Math.sin(a0) * rad0],
        [cx + Math.cos(a1) * rad0, y0, cz + Math.sin(a1) * rad0],
        [cx + Math.cos(a1) * rad1, y1, cz + Math.sin(a1) * rad1],
        [cx + Math.cos(a0) * rad1, y1, cz + Math.sin(a0) * rad1],
        hex,
      );
    }
  }
}

function buildParking(lot, structB, paintB, propB, signs, poolB) {
  const garage = lot.kind === 'garage';
  const cos = Math.cos(lot.rot);
  const sin = Math.sin(lot.rot);
  const P = (u, v, y) => [lot.x + u * cos + v * sin, y, lot.z - u * sin + v * cos];
  const hw = lot.w / 2;
  const hd = lot.d / 2;

  // deck plate
  const corners = [P(-hw, -hd, 0.06), P(hw, -hd, 0.06), P(hw, hd, 0.06), P(-hw, hd, 0.06)];
  structB.quad(corners[0], corners[1], corners[2], corners[3], 0x262f37);
  // kerb edge
  for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
    const ax = corners[a][0];
    const az = corners[a][2];
    const bx = corners[b][0];
    const bz = corners[b][2];
    wallRibbon(structB, [{ x: ax, z: az }, { x: bx, z: bz }], 0.06, 0.34, 0x55626d, 0);
  }

  // bays
  for (const bay of lot.bays) {
    const bx = bay.x;
    const bz = bay.z;
    const bc = Math.cos(bay.heading);
    const bs = Math.sin(bay.heading);
    const p1 = [bx - bs * 1.25, 0.09, bz + bc * 1.25];
    const p2 = [bx + bs * 1.25, 0.09, bz - bc * 1.25];
    paintB.ribbon([{ x: p1[0], z: p1[2] }, { x: p2[0], z: p2[2] }], 0.06, 0.09, 0xbfd6de);
    paintB.plate(bx + bc * 2.9, 0.09, bz + bs * 2.9, 2.4, 0.1, 0x8fa6b2, bay.heading);
  }

  // guard wall + entrance gap
  const railH = garage ? 2.6 : 1.0;
  for (const [u0, v0, u1, v1] of [
    [-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, -hw, hd],
  ]) {
    wallRibbon(structB, [{ x: P(u0, v0, 0)[0], z: P(u0, v0, 0)[2] }, { x: P(u1, v1, 0)[0], z: P(u1, v1, 0)[2] }], 0.34, railH, 0x39434b, 0);
  }

  if (garage) {
    // upper decks, pillars and ramp
    for (let level = 1; level < lot.levels; level++) {
      const y = 3.4 * level;
      const slab = [P(-hw, -hd, y), P(hw, -hd, y), P(hw, hd, y), P(-hw, hd, y)];
      structB.quad(slab[0], slab[1], slab[2], slab[3], 0x2c353d);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const p = P(sx * (hw - 1.2), sz * (hd - 1.2), 0);
          structB.box(p[0], y / 2, p[2], 0.6, y, 0.6, 0x4a5560, lot.rot);
        }
      }
      for (const [u0, v0, u1, v1] of [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, -hw, hd], [-hw, hd, -hw, -hd]]) {
        wallRibbon(structB, [{ x: P(u0, v0, y)[0], z: P(u0, v0, y)[2] }, { x: P(u1, v1, y)[0], z: P(u1, v1, y)[2] }], y, y + 0.9, 0x4f5d68, 0);
      }
    }
    // ramp
    const rampLen = 13;
    const ramp = new GeoBuilder();
    const start = P(hw - 2.5, hd + 1.5, 0.1);
    const end = P(hw - 2.5, hd + 1.5 + rampLen, lot.levels * 3.4);
    ramp.quad(
      [start[0] - 2.2, start[1], start[2]],
      [start[0] + 2.2, start[1], start[2]],
      [end[0] + 2.2, end[1], end[2]],
      [end[0] - 2.2, end[1], end[2]],
      0x2c353d,
    );
    propB.box((start[0] + end[0]) / 2, 1.4, (start[2] + end[2]) / 2, 0.3, 1.2, rampLen, 0x4a5560, lot.rot);
    // merge ramp quads into struct
    for (let i = 0; i < ramp.pos.length; i += 3) {
      structB.pos.push(ramp.pos[i], ramp.pos[i + 1], ramp.pos[i + 2]);
      structB.norm.push(ramp.norm[i], ramp.norm[i + 1], ramp.norm[i + 2]);
      structB.col.push(ramp.col[i], ramp.col[i + 1], ramp.col[i + 2]);
    }
  }

  // light poles
  for (const sx of [-1, 1]) {
    const p = P(sx * (hw - 2), 0, 0);
    propB.cylinderY(p[0], 0.1, p[2], 0.12, 7.2, 6, 0x3d464e);
    propB.box(p[0], 7.4, p[2], 1.6, 0.2, 0.5, 0xd8f0ff, lot.rot);
    poolB.disc(p[0], 0.08, p[2], 7.5, 12, 0x8fd7f0);
  }

  // entrance pylon with the lot name
  const entry = P(0, hd + 2.4, 0);
  propB.box(entry[0], 2.4, entry[2], 0.4, 4.8, 0.4, 0x39434b);
  const frame = frameAt(entry[0], 5.4, entry[2], lot.rot + Math.PI / 2, 4.4, 1.9);
  signs.quad(frame.corners, lot.name, garage ? 'MULTI-STOREY' : 'SHORT STAY', '#e8b04b');
  lot.signAt = { x: entry[0], z: entry[2] };
}
