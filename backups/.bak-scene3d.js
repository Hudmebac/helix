// Three.js world: roads, pavements, buildings, lights, cameras, entities.

import * as THREE from '../vendor/three.module.js';
import { GeoBuilder, carGeometry, characterGeometry, sample } from './geom.js';
import { SHOP_CATEGORIES } from './config.js';

const ROAD_ASPHALT = 0x2c3136;
const PAINT = 0xdfe6ea;
const PAVEMENT = 0x767c82;
const KERB = 0xa2a8ad;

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
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 1, 0.1, 2600);
    this.scene.fog = new THREE.Fog(0xa9c0d2, 160, 720);

    this.skyUniforms = {
      top: { value: new THREE.Color(0x2f6ba8) },
      bottom: { value: new THREE.Color(0xc8dcea) },
      exponent: { value: 0.75 },
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1600, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.skyUniforms,
        vertexShader: 'varying vec3 vWorld; void main(){ vWorld = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 bottom; uniform float exponent; varying vec3 vWorld; void main(){ float h = clamp(normalize(vWorld).y, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, exponent)), 1.0); }',
      }),
    );
    this.scene.add(sky);

    this.hemi = new THREE.HemisphereLight(0xc3d8ea, 0x2e3129, 0.8);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const d = 95;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 420;
    this.sun.shadow.bias = -0.0009;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.windowMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      emissive: new THREE.Color(0xffcf87),
      emissiveIntensity: 0,
    });
    this.signMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.carMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.characterMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.poolMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.carMeshes = new Map();
    this.npcMeshes = new Map();
    this.cockpit = null;
    this.cockpitVehicle = null;

    this.buildPlayerRig();
    this.buildCockpitProto();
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
    const dark = new THREE.MeshLambertMaterial({ color: 0x1a1e22 });
    const soft = new THREE.MeshLambertMaterial({ color: 0x242a30 });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 0.5), soft);
    dash.position.set(0, 0.78, 0.62);
    const console3 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.3), dark);
    console3.position.set(0, 0.9, 0.5);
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
    for (const m of [dash, console3, wheel, pillarL, pillarR, roof, hood]) {
      g.add(m);
    }
    this.cockpitProto = { group: g, wheel };
    g.visible = false;
    this.scene.add(g);
  }

  // ---------- static world ----------
  build(net, city) {
    this.net = net;
    this.city = city;

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(3000, 3000, 1, 1),
      new THREE.MeshLambertMaterial({ color: 0x28311f }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const roadB = new GeoBuilder();
    const paintB = new GeoBuilder();
    const paveB = new GeoBuilder();
    const buildingB = new GeoBuilder();
    const windowB = new GeoBuilder();
    const signB = new GeoBuilder();
    const propB = new GeoBuilder();
    const poolB = new GeoBuilder();

    // ---- roads ----
    for (const edge of net.edges) {
      const half = edge.width / 2;
      roadB.ribbon(edge.pts, half, 0.02, ROAD_ASPHALT);

      if (edge.spec.pavement > 0) {
        const pw = edge.spec.pavement;
        for (const side of [-1, 1]) {
          paveB.ribbon(edge.pts, 0.2, 0.14, KERB, side * (half + 0.2));
          paveB.ribbon(edge.pts, pw / 2, 0.13, PAVEMENT, side * (half + 0.4 + pw / 2));
        }
        // lane edge lines
        for (const side of [-1, 1]) {
          paintB.ribbon(edge.pts, 0.08, 0.035, PAINT, side * (half - 0.35));
        }
      }

      if (edge.spec.median) {
        roadB.ribbon(edge.pts, 0.75, 0.16, 0x3b4045, 0);
        paintB.ribbon(edge.pts, 0.07, 0.19, 0xd8c15a, 0.62);
        paintB.ribbon(edge.pts, 0.07, 0.19, 0xd8c15a, -0.62);
        addDashes(paintB, edge, 0, edge.width * 0.25);
        addDashes(paintB, edge, 0, -edge.width * 0.25);
      } else if (edge.oneWay) {
        addDashes(paintB, edge, 0, 0);
      } else {
        paintB.ribbon(edge.pts, 0.08, 0.035, 0xd8c15a, 0);
      }
    }

    // ---- junctions, crossings, lights ----
    this.lampInstances = [];
    for (const node of net.nodes) {
      const widths = node.links.map((l) => net.edges[l.edge].width);
      const radius = Math.max(4, Math.max(...widths, 6) * 0.78 + 2);
      roadB.disc(node.x, node.z, 0.03, radius, 18, ROAD_ASPHALT);

      for (const link of node.links) {
        const edge = net.edges[link.edge];
        const approach = 1 - link.dir;
        const start = approach === 0 ? 0 : edge.length;
        const p = net.pointAt(link.edge, approach, start);
        const rx = p.tz;
        const rz = -p.tx;
        const axis = Math.abs(p.tx) >= Math.abs(p.tz) ? 'ew' : 'ns';

        // zebra crossing a few metres back from the junction
        if (edge.spec.pavement > 0) {
          const back = radius + 2.6;
          const c = approach === 0 ? back : edge.length - back;
          if (c > 2 && c < edge.length - 2) {
            const s = net.pointAt(link.edge, approach, c);
            for (let k = -3; k <= 3; k++) {
              const off = k * 1.15;
              const cx = s.x + s.tz * off;
              const cz = s.z - s.tx * off;
              if (Math.abs(off) > edge.width / 2 - 0.6) continue;
              paintB.plate(cx, 0.045, cz, 0.62, 0.9, PAINT, Math.atan2(-s.tx, s.tz) + Math.PI / 2);
            }
          }
        }

        if (node.lights) {
          const px = node.x + rx * (edge.width / 2 + 1.6);
          const pz = node.z + rz * (edge.width / 2 + 1.6);
          propB.cylinderY(px, 0, pz, 0.14, 4.4, 6, 0x3c4247);
          propB.box(px, 4.45, pz, 0.42, 0.9, 0.42, 0x22262a);
          this.lampInstances.push({
            x: px,
            y: 4.45,
            z: pz,
            node,
            axis,
          });
        }
      }
    }

    // ---- streetlights & trees ----
    for (const edge of net.edges) {
      if (edge.spec.pavement <= 0) continue;
      const step = 44;
      let flip = false;
      for (let d = 18; d < edge.length - 12; d += step) {
        flip = !flip;
        const side = flip ? 1 : -1;
        const p = sample(edge.pts, edge.cum, d);
        const q = sample(edge.pts, edge.cum, Math.min(edge.length, d + 0.6));
        const tx = q.x - p.x;
        const tz = q.z - p.z;
        const l = Math.hypot(tx, tz) || 1;
        const rx = (tz / l) * side;
        const rz = (-tx / l) * side;
        const off = edge.width / 2 + edge.spec.pavement * 0.55;
        const px = p.x + rx * off;
        const pz = p.z + rz * off;

        if (edge.type === 'motorway') continue;
        propB.cylinderY(px, 0.1, pz, 0.09, 6.4, 5, 0x4a5055);
        signB.box(px - rx * 0.6, 6.5, pz - rz * 0.6, 1.1, 0.16, 0.34, 0xfff0c0);
        poolB.disc(px - rx * 1.2, 0.05, pz - rz * 1.2, 6.5, 12, 0xffd9a0);

        if ((edge.type === 'street' || edge.type === 'oneway') && Math.sin(d * 0.7 + edge.id) > 0.45) {
          const tx2 = p.x + rx * (off + 2.2);
          const tz2 = p.z + rz * (off + 2.2);
          propB.cylinderY(tx2, 0.1, tz2, 0.22, 2.4, 5, 0x513c28);
          propB.cone(tx2, 2.3, tz2, 1.9, 4.2, 6, 0x2f5426);
        }
      }
    }

    // ---- buildings ----
    for (const b of city.buildings) {
      const tone = b.landmark ? 0x3d4650 : buildingTone(b);
      const roof = 0x2a2f34;
      buildingB.box(b.x, b.h / 2, b.z, b.w, b.h, b.d, tone, b.rot, roof);
      buildingB.box(b.x, b.h + 0.35, b.z, b.w * 0.97, 0.7, b.d * 0.97, roof, b.rot);
      addWindows(windowB, b);

      if (b.shop) {
        const cat = SHOP_CATEGORIES[b.shop.category];
        addSign(signB, b, cat.marker, b.shop.name);
      } else if (b.landmark) {
        addSign(signB, b, 0x9fb4c7, b.label);
      } else if (b.kind === 'tower') {
        addSign(signB, b, 0x6d8ba6, b.label);
      }
    }

    const roadMesh = new THREE.Mesh(roadB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    roadMesh.receiveShadow = true;
    this.scene.add(roadMesh);

    const paveMesh = new THREE.Mesh(paveB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    paveMesh.receiveShadow = true;
    this.scene.add(paveMesh);

    const paintMesh = new THREE.Mesh(paintB.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.scene.add(paintMesh);

    const buildingMesh = new THREE.Mesh(buildingB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    buildingMesh.castShadow = true;
    buildingMesh.receiveShadow = true;
    this.scene.add(buildingMesh);
    this.buildingMesh = buildingMesh;

    this.scene.add(new THREE.Mesh(windowB.build(), this.windowMat));
    this.scene.add(new THREE.Mesh(signB.build(), this.signMat));

    const propMesh = new THREE.Mesh(propB.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    propMesh.castShadow = true;
    this.scene.add(propMesh);

    this.poolMesh = new THREE.Mesh(poolB.build(), this.poolMat);
    this.scene.add(this.poolMesh);

    // instanced traffic light lamps
    const geo = new THREE.SphereGeometry(0.19, 8, 6);
    this.tlMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial(), Math.max(1, this.lampInstances.length));
    this.tlMesh.count = this.lampInstances.length;
    this.tlDummy = new THREE.Object3D();
    this.tlColor = new THREE.Color();
    this.scene.add(this.tlMesh);
    this.updateTrafficLights(true);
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
    const now = g.clockMinutes;

    this.updateTrafficLights();
    this.updateSky(now);

    // player rig / cockpit
    const driving = !!p.vehicle;
    this.playerRig.group.visible = !driving;
    if (!driving) {
      const rig = this.playerRig;
      rig.group.position.set(p.x, 0, p.z);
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

    // vehicles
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
    // ambient traffic
    if (this.trafficMeshes && this.trafficMeshes.length === g.traffic.length) {
      g.traffic.forEach((car, i) => {
        const mesh = this.trafficMeshes[i];
        mesh.position.set(car.x, 0, car.z);
        mesh.rotation.y = car.heading;
      });
    }

    // npcs
    for (const npc of g.npcs) {
      const mesh = this.ensureNPC(npc);
      mesh.visible = !npc.building;
      if (!npc.building) {
        mesh.position.set(npc.x, npc.down ? 0.3 : 0, npc.z);
        mesh.rotation.y = npc.heading;
        mesh.rotation.x = npc.down ? -Math.PI / 2 : 0;
        if (!npc.down) {
          mesh.position.y = Math.abs(Math.sin(performance.now() * 0.006 + npc.id)) * 0.05;
        }
      }
    }

    // cockpit
    if (driving) {
      const v = p.vehicle;
      this.cockpitProto.group.visible = true;
      const cos = Math.cos(v.heading);
      const sin = Math.sin(v.heading);
      const localX = -0.34;
      const localZ = -0.1;
      const px = v.x + localX * cos + localZ * sin;
      const pz = v.z - localX * sin + localZ * cos;
      this.cockpitProto.group.position.set(px, 0, pz);
      this.cockpitProto.group.rotation.y = v.heading;
      this.cockpitProto.wheel.rotation.z = g.steerVisual * 2.2;
      this.cockpitProto.group.visible = true;
    } else {
      this.cockpitProto.group.visible = false;
    }

    this.updateCamera(dt);
  }

  updateCamera(dt) {
    const g = this.game;
    const p = g.player;
    const look = g.look;

    if (p.vehicle) {
      const v = p.vehicle;
      const cos = Math.cos(v.heading);
      const sin = Math.sin(v.heading);
      const localX = -0.34;
      const localZ = -0.12;
      const cx = v.x + localX * cos + localZ * sin;
      const cz = v.z - localX * sin + localZ * cos;
      this.camera.position.set(cx, 1.14, cz);
      const yaw = v.heading + look.offset;
      const pitch = look.pitch;
      const target = new THREE.Vector3(
        cx + Math.sin(yaw) * 12,
        1.14 + Math.tan(pitch) * 12,
        cz + Math.cos(yaw) * 12,
      );
      this.camera.lookAt(target);
      this.camera.fov = 72;
    } else {
      const yaw = look.yaw;
      const pitch = look.pitch;
      const head = new THREE.Vector3(p.x, 1.55, p.z);
      const back = 3.3 + Math.abs(Math.sin(pitch)) * 0.8;
      let cx = head.x - Math.sin(yaw) * back;
      let cz = head.z - Math.cos(yaw) * back;
      let cy = head.y + 0.75 - Math.sin(pitch) * 1.4;

      // keep the camera out of buildings
      const camBuilding = this.buildingAtPoint(cx, cz);
      if (camBuilding) {
        cx = head.x - Math.sin(yaw) * 0.9;
        cz = head.z - Math.cos(yaw) * 0.9;
        cy = head.y + 0.4;
      }
      this.camera.position.set(cx, Math.max(0.7, cy), cz);
      const lookDist = 14;
      const target = new THREE.Vector3(
        cx + Math.sin(yaw) * lookDist,
        Math.max(0.7, cy) + Math.tan(pitch) * lookDist,
        cz + Math.cos(yaw) * lookDist,
      );
      this.camera.lookAt(target);
      this.camera.fov = 66;
    }
    this.camera.updateProjectionMatrix();
  }

  buildingAtPoint(x, z) {
    const list = this.city ? this.city.buildings : [];
    for (const b of list) {
      if (Math.abs(x - b.x) < b.w / 2 + 0.4 && Math.abs(z - b.z) < b.d / 2 + 0.4) return b;
    }
    return null;
  }

  updateSky(minutes) {
    const elev = Math.sin((minutes / 1440) * Math.PI * 2 - Math.PI / 2);
    const day = Math.max(0, Math.min(1, elev * 2.6 + 0.32));
    const night = 1 - day;

    const top = this.skyUniforms.top.value;
    const bottom = this.skyUniforms.bottom.value;
    top.setRGB(0.05 + 0.14 * day, 0.08 + 0.28 * day, 0.14 + 0.42 * day);
    bottom.setRGB(0.10 + 0.62 * day, 0.13 + 0.70 * day, 0.18 + 0.72 * day);

    this.scene.fog.color.setRGB(0.06 + 0.52 * day, 0.08 + 0.60 * day, 0.12 + 0.64 * day);

    this.sun.intensity = 0.06 + 1.55 * day;
    this.sun.color.setRGB(1, 0.86 + 0.1 * day, 0.66 + 0.3 * day);
    this.hemi.intensity = 0.18 + 0.75 * day;
    this.hemi.color.setRGB(0.5 + 0.3 * day, 0.6 + 0.28 * day, 0.8 + 0.2 * day);

    this.windowMat.emissiveIntensity = night * 1.15;
    this.signMat.color.setScalar(0.55 + 0.45 * day);
    this.poolMat.opacity = night * 0.22;

    const sunAngle = (minutes / 1440) * Math.PI * 2 - Math.PI / 2;
    const p = this.game.player;
    this.sun.position.set(
      p.x + Math.cos(sunAngle) * 180,
      40 + Math.max(0.05, Math.sin(sunAngle)) * 220,
      p.z + Math.sin(sunAngle) * 120,
    );
    this.sun.target.position.set(p.x, 0, p.z);
    this.sun.target.updateMatrixWorld();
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
      b.ribbon([points[i], points[i + 1]], 0.55, 0.09, 0x39d8ef);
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

function buildingTone(b) {
  const base = {
    downtown: 0x39434d,
    commercial: 0x454036,
    residential: 0x4b4438,
    industrial: 0x3f3b36,
    outskirts: 0x484336,
  }[b.district] || 0x3f464d;
  const shade = ((b.id * 37) % 12) / 100 - 0.05;
  const c = new THREE.Color(base);
  c.offsetHSL(0, 0, shade);
  return c.getHex();
}

function addDashes(builder, edge, y, offset) {
  const total = edge.length;
  const dash = 3;
  const gap = 6.5;
  for (let d = 0; d < total - dash; d += dash + gap) {
    const seg = [];
    for (let t = 0; t <= dash; t += 1.5) {
      seg.push(sample(edge.pts, edge.cum, d + t));
    }
    if (seg.length > 1) builder.ribbon(seg, 0.07, y + 0.015, PAINT, offset);
  }
}

function faceBasis(b, side) {
  // side: 0 +X, 1 -X, 2 +Z, 3 -Z
  const cos = Math.cos(b.rot);
  const sin = Math.sin(b.rot);
  if (side === 0) return { ox: cos, oz: -sin, ux: sin, uz: cos, half: b.d / 2, w: b.d };
  if (side === 1) return { ox: -cos, oz: sin, ux: -sin, uz: -cos, half: b.d / 2, w: b.d };
  if (side === 2) return { ox: sin, oz: cos, ux: -cos, uz: sin, half: b.w / 2, w: b.w };
  return { ox: -sin, oz: -cos, ux: cos, uz: -sin, half: b.w / 2, w: b.w };
}

function addWindows(builder, b) {
  if (b.h < 6) return;
  const floors = Math.floor((b.h - 3) / 3.4);
  if (floors <= 0) return;
  const glass = b.h > 30 ? 0x2b3a46 : 0x28313a;
  for (let side = 0; side < 4; side++) {
    const f = faceBasis(b, side);
    const width = f.w * 0.8;
    for (let i = 0; i < floors; i++) {
      const y = 4.2 + i * 3.4;
      if (y > b.h - 1.6) break;
      const cx = b.x + f.ox * (f.half + 0.07);
      const cz = b.z + f.oz * (f.half + 0.07);
      const halfW = width / 2;
      const a = [cx - f.ux * halfW, y, cz - f.uz * halfW];
      const bb = [cx + f.ux * halfW, y, cz + f.uz * halfW];
      const c = [cx + f.ux * halfW, y + 1.5, cz + f.uz * halfW];
      const d = [cx - f.ux * halfW, y + 1.5, cz - f.uz * halfW];
      builder.quad(a, bb, c, d, glass);
    }
  }
}

function addSign(builder, b, colorHex, text) {
  // Find the face that looks at the door.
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
  const f = faceBasis(b, best);
  const cx = b.x + f.ox * (f.half + 0.12);
  const cz = b.z + f.oz * (f.half + 0.12);
  const halfW = f.w * 0.34;
  const a = [cx - f.ux * halfW, 3.1, cz - f.uz * halfW];
  const bb = [cx + f.ux * halfW, 3.1, cz + f.uz * halfW];
  const c = [cx + f.ux * halfW, 4.5, cz + f.uz * halfW];
  const d = [cx - f.ux * halfW, 4.5, cz - f.uz * halfW];
  builder.quad(a, bb, c, d, colorHex);
  // door recess
  const dh = 1.0;
  const da = [cx - f.ux * dh, 0.02, cz - f.uz * dh];
  const db = [cx + f.ux * dh, 0.02, cz + f.uz * dh];
  const dc = [cx + f.ux * dh, 2.6, cz + f.uz * dh];
  const dd = [cx - f.ux * dh, 2.6, cz - f.uz * dh];
  builder.quad(da, db, dc, dd, 0x1b2024);
}
