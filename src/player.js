// The player: a crew member in a utility suit, plus the chase camera.

import * as THREE from '../vendor/three.module.js';
import { clamp, lerp, damp, blocked } from './util.js';
import { DECK, GANTRY, ladderAt } from './world.js';
import { WARDROBE_ITEMS } from './wardrobe.js';

const SKIN = new THREE.MeshStandardMaterial({ color: 0xb98a68, roughness: 0.75 });
const SUIT = new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.8, metalness: 0.05 });
const SUIT_DARK = new THREE.MeshStandardMaterial({ color: 0x1e2833, roughness: 0.85 });
const HIVIS = new THREE.MeshStandardMaterial({ color: 0xd97a2b, roughness: 0.7, emissive: 0x2a1204, emissiveIntensity: 0.6 });
const BOOT = new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.9 });
const HAIR = new THREE.MeshStandardMaterial({ color: 0x2b211c, roughness: 0.95 });
const KIT = new THREE.MeshStandardMaterial({ color: 0x6d7a86, roughness: 0.6, metalness: 0.4 });

const WALK = 3.4;
const RUN = 6.3;
const GRAVITY = 17.5;
const JUMP = 5.5;

export class Player {
  constructor(game) {
    this.game = game;
    this.x = 0;
    this.z = 0;
    this.y = 0;
    this.vy = 0;
    this.vx = 0;
    this.vz = 0;
    this.heading = Math.PI / 2;
    this.bodyYaw = Math.PI / 2;
    this.speed = 0;
    this.grounded = true;
    this.stride = 0;
    this.stepDistance = 0;
    this.inVehicle = false;
    this.seat = null;
    this.postureDrop = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.landDip = 0;
    this.breath = 0;
    this.plantY = 0;
    this.climbing = false;
    this.climbLadder = null;
    this.climbPhase = 0;
    this.bank = 0;

    this.camDist = 3.5;
    this.camDistTarget = 3.5;
    this.fov = 62;
    this.camPos = new THREE.Vector3(-28, 2.6, 4);
    this.camLook = new THREE.Vector3();
    this.camInit = false;

    this.group = new THREE.Group();
    this.build();
    game.scene.scene.add(this.group);
    this.buildContactShadow();

    this.camera = game.scene.camera;
  }

  build() {
    const g = this.group;
    const add = (mesh, x, y, z) => {
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const bx = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

    // Every garment owns its material. That lets the locker re-colour one
    // slot without changing NPCs, props, or the rest of the suit.
    const m = this.mat = {
      skin: SKIN.clone(),
      hair: HAIR.clone(),
      jacket: SUIT.clone(),
      jacketDark: SUIT_DARK.clone(),
      jacketAccent: HIVIS.clone(),
      trousers: SUIT_DARK.clone(),
      trouserAccent: HIVIS.clone(),
      gloves: BOOT.clone(),
      gloveAccent: HIVIS.clone(),
      boots: BOOT.clone(),
      bootAccent: SUIT_DARK.clone(),
      vest: HIVIS.clone(),
      vestTrim: HIVIS.clone(),
      helmetTrim: HIVIS.clone(),
      kit: KIT.clone(),
      helmet: new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.55, metalness: 0.15 }),
      visor: new THREE.MeshStandardMaterial({ color: 0x07151a, emissive: 0x62e6ff, emissiveIntensity: 0.9, roughness: 0.35 }),
    };

    // legs: hip, knee and ankle joints, so the gait bends at the joint instead
    // of swinging a straight stick. The ankle counter-rotates to keep the sole
    // flat through the stride.
    this.legs = [];
    this.knees = [];
    this.feet = [];
    this.trouserMeshes = [];
    this.kneeMeshes = [];
    this.bootMeshes = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.115, 0.9, 0);
      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.084, 0.2, 5, 12), m.trousers);
      thigh.position.y = -0.21;
      hip.add(thigh);
      const hipPad = bx(0.16, 0.12, 0.2, m.jacketDark);
      hipPad.position.set(0, -0.015, 0.01);
      hip.add(hipPad);

      const knee = new THREE.Group();
      knee.position.y = -0.435;
      // A padded joint fills the hinge, so a deep bend reads as a knee rather
      // than two capsule ends meeting at a corner.
      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), m.trousers);
      knee.add(kneeJoint);
      const kneePad = bx(0.155, 0.12, 0.19, m.trouserAccent);
      kneePad.position.set(0, 0, 0.028);
      knee.add(kneePad);
      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.16, 5, 12), m.trousers);
      shin.position.y = -0.19;
      knee.add(shin);

      const ankle = new THREE.Group();
      ankle.position.y = -0.345;
      const boot = bx(0.17, 0.13, 0.29, m.boots);
      boot.position.set(0, -0.04, 0.045);
      ankle.add(boot);
      const toe = bx(0.155, 0.09, 0.11, m.bootAccent);
      toe.position.set(0, -0.06, 0.19);
      ankle.add(toe);
      const sole = bx(0.185, 0.035, 0.34, m.bootAccent);
      sole.position.set(0, -0.105, 0.05);
      ankle.add(sole);
      const cuff = bx(0.165, 0.07, 0.18, m.bootAccent);
      cuff.position.set(0, 0.04, 0.01);
      ankle.add(cuff);
      // Heel block and pull tab, so the boot has a shape from behind too.
      const heel = bx(0.145, 0.06, 0.08, m.bootAccent);
      heel.position.set(0, -0.08, -0.115);
      ankle.add(heel);
      const pull = bx(0.05, 0.055, 0.025, m.vestTrim);
      pull.position.set(0, 0.085, -0.055);
      ankle.add(pull);
      knee.add(ankle);
      hip.add(knee);
      hip.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(hip);
      this.legs.push(hip);
      this.knees.push(knee);
      this.feet.push(ankle);
      this.trouserMeshes.push(thigh, shin, kneeJoint);
      this.kneeMeshes.push(kneePad);
      this.bootMeshes.push(boot);
    }

    // torso: a tapered shell reads as a body rather than a crate, with a
    // harness, belt and pouches giving the silhouette its working details.
    this.torso = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.168, 0.56, 14), m.jacket);
    this.torso.position.set(0, 1.24, 0);
    this.torso.scale.z = 0.74;
    this.torso.castShadow = true;
    this.torso.receiveShadow = true;
    g.add(this.torso);
    add(bx(0.32, 0.16, 0.23, m.trousers), 0, 0.97, 0);        // pelvis
    add(bx(0.36, 0.075, 0.26, m.kit), 0, 1.015, 0);           // belt
    for (const x of [-0.135, 0, 0.135]) add(bx(0.085, 0.1, 0.07, m.jacketDark), x, 0.995, 0.15);
    for (const side of [-1, 1]) {
      const strap = bx(0.055, 0.46, 0.035, m.kit);
      strap.position.set(side * 0.075, 1.3, 0.155);
      strap.rotation.z = side * 0.26;
      strap.castShadow = true;
      g.add(strap);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), m.jacket);
      pad.scale.y = 0.78;
      pad.position.set(side * 0.235, 1.47, 0);
      pad.castShadow = true;
      g.add(pad);
    }
    this.vestBand = add(bx(0.42, 0.16, 0.27, m.vest), 0, 1.32, 0);
    this.vestPlate = add(bx(0.34, 0.26, 0.06, m.vest), 0, 1.27, 0.155);
    this.jacketCollar = add(bx(0.4, 0.075, 0.08, m.jacketAccent), 0, 1.5, -0.075);
    add(bx(0.34, 0.36, 0.16, m.kit), 0, 1.26, -0.19);         // backpack
    // The chase camera sits behind this rig for the whole shift, so the lower
    // back carries its own working detail: a tool roll and two hip pouches.
    const roll = add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 8), m.kit), 0, 1.03, -0.175);
    roll.rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) add(bx(0.1, 0.11, 0.07, m.jacketDark), side * 0.16, 1.02, -0.17);
    add(bx(0.09, 0.09, 0.05, m.vestTrim), 0.185, 1.4, 0.135); // chest light
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.11, 10), m.jacketDark), 0, 1.53, 0); // neck seal

    // Armoured vest plates. The locker swaps these in for the armoured item;
    // every other vest leaves the field jacket clean.
    this.armorPlates = new THREE.Group();
    const plateMat = this.mat.vest;
    for (const side of [-1, 1]) {
      const shoulderPlate = bx(0.16, 0.05, 0.2, plateMat);
      shoulderPlate.position.set(side * 0.235, 1.5, 0);
      this.armorPlates.add(shoulderPlate);
    }
    const chestPlate = bx(0.3, 0.2, 0.05, plateMat);
    chestPlate.position.set(0, 1.3, 0.19);
    this.armorPlates.add(chestPlate);
    this.armorPlates.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.armorPlates.visible = false;
    g.add(this.armorPlates);

    // arms: shoulder, elbow and wrist, with a capped shoulder for silhouette.
    this.arms = [];
    this.elbows = [];
    this.gloveMeshes = [];
    for (const side of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.265, 1.43, 0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.093, 12, 8), m.jacket);
      cap.scale.y = 0.8;
      shoulder.add(cap);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.13, 4, 10), m.jacket);
      upper.position.y = -0.16;
      shoulder.add(upper);
      const band = bx(0.13, 0.055, 0.145, m.vestTrim);
      band.position.y = -0.21;
      shoulder.add(band);

      const elbow = new THREE.Group();
      elbow.position.y = -0.305;
      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), m.jacketDark);
      elbow.add(elbowJoint);
      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 4, 10), m.jacketDark);
      fore.position.y = -0.135;
      elbow.add(fore);
      const cuff = bx(0.115, 0.04, 0.13, m.gloveAccent);
      cuff.position.y = -0.245;
      elbow.add(cuff);
      const glove = bx(0.1, 0.13, 0.115, m.gloves);
      glove.position.y = -0.315;
      elbow.add(glove);
      const thumb = bx(0.04, 0.07, 0.05, m.gloves);
      thumb.position.set(-side * 0.058, -0.3, 0.02);
      elbow.add(thumb);
      shoulder.add(elbow);

      shoulder.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(shoulder);
      this.arms.push(shoulder);
      this.elbows.push(elbow);
      this.gloveMeshes.push(glove, thumb);
    }

    // Pulse pistol for the Deck 13 range. It stays hidden during normal
    // duties, so the utility suit still reads as a work rig elsewhere.
    this.rangeTool = new THREE.Group();
    this.rangeTool.position.set(0, -0.63, 0.06);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.09), m.jacketDark);
    grip.position.y = -0.04;
    this.rangeTool.add(grip);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.34), m.kit);
    receiver.position.set(0, 0.04, 0.14);
    this.rangeTool.add(receiver);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.34, 10), m.gloveAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.05, 0.38);
    this.rangeTool.add(barrel);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.1), m.vestTrim);
    sight.position.set(0, 0.12, 0.16);
    this.rangeTool.add(sight);
    this.rangeTool.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.rangeTool.visible = false;
    this.rangeGun = { grip, receiver, barrel, sight };
    // Each range weapon gets its own material instance so swapping guns can
    // change the muzzle/sight colour without tinting every crew uniform.
    this.rangeGun.barrel.material = this.rangeGun.barrel.material.clone();
    this.rangeGun.sight.material = this.rangeGun.sight.material.clone();
    this.arms[1].add(this.rangeTool);

    // head
    const head = new THREE.Group();
    head.position.set(0, 1.62, 0);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.12, 10), m.skin);
    neck.position.y = -0.09;
    head.add(neck);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), m.skin);
    skull.scale.set(0.95, 1.1, 1);
    skull.castShadow = true;
    head.add(skull);
    const jaw = bx(0.13, 0.07, 0.1, m.skin);
    jaw.position.set(0, -0.08, 0.05);
    head.add(jaw);
    const nose = bx(0.03, 0.045, 0.04, m.skin);
    nose.position.set(0, -0.015, 0.115);
    head.add(nose);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), m.hair);
    hair.scale.set(0.97, 1.06, 1);
    hair.position.y = 0.012;
    head.add(hair);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.012, 6, 18, Math.PI), m.kit);
    band.rotation.y = Math.PI / 2;
    band.position.y = 0.03;
    head.add(band);
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), m.vestTrim);
    bud.position.set(0.115, 0.0, 0);
    head.add(bud);

    // Helmet shell and visor are the readable silhouette of the helmet slot.
    const helmet = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.132, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64), m.helmet);
    shell.scale.set(0.98, 1.04, 1);
    shell.position.y = 0.018;
    helmet.add(shell);
    const visor = bx(0.205, 0.075, 0.045, m.visor);
    visor.position.set(0, 0.022, 0.112);
    helmet.add(visor);
    const crest = bx(0.035, 0.07, 0.16, m.helmetTrim);
    crest.position.set(0, 0.115, -0.005);
    helmet.add(crest);
    // Rear neck guard: the part of the head the chase camera actually sees.
    const guard = bx(0.19, 0.06, 0.07, m.helmet);
    guard.position.set(0, -0.03, -0.122);
    helmet.add(guard);
    this.helmetVisor = visor;
    this.helmetCrest = crest;
    helmet.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    head.add(helmet);
    g.add(head);
    this.head = head;
    this.helmet = helmet;

    // Suit lamp: a short warm throw so the deck is readable in the dark
    // corners without lifting the whole scene's black level.
    this.lamp = new THREE.PointLight(0xffe8cf, 7, 18, 2);
    this.lamp.position.set(0, 1.45, 0.45);
    g.add(this.lamp);

    // EVA kit sits over the normal utility suit: a hard backpack, two gas
    // bottles and a tether ring. It is hidden indoors so the locker look
    // stays clean until the player actually seals a pressure suit.
    this.evaGear = new THREE.Group();
    const packMat = new THREE.MeshStandardMaterial({ color: 0x53646d, roughness: 0.56, metalness: 0.32 });
    const tankMat = new THREE.MeshStandardMaterial({ color: 0x9eabb1, roughness: 0.42, metalness: 0.55 });
    const sealMat = new THREE.MeshStandardMaterial({ color: 0x1d352f, emissive: 0x8fe8c8, emissiveIntensity: 0.8, roughness: 0.5 });
    const pack = bx(0.4, 0.54, 0.18, packMat);
    pack.position.set(0, 1.25, -0.33);
    this.evaGear.add(pack);
    for (const side of [-1, 1]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.46, 10), tankMat);
      tank.position.set(side * 0.12, 1.25, -0.45);
      this.evaGear.add(tank);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), sealMat);
      cap.position.set(side * 0.12, 1.49, -0.45);
      this.evaGear.add(cap);
    }
    const tether = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12), sealMat);
    tether.position.set(0, 1.0, -0.4);
    this.evaGear.add(tether);
    this.evaGear.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.evaGear.visible = false;
    g.add(this.evaGear);

    this.applyWardrobe(this.game.wardrobe);
  }

  // Contact darkening directly under the boots, for the practical-lit decks
  // where the star never reaches the floor. It is deliberately tighter and
  // lighter than a cast shadow so it cannot read as a second sun shadow.
  buildContactShadow() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0,0,0,0.6)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.26)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    this.shadowMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), this.shadowMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    this.contactShadow = mesh;
    this.game.scene.scene.add(mesh);
  }

  // It stays the same size and only fades with height, so a jump lifts the body
  // off a patch of floor instead of stretching a second shadow under it.
  updateContactShadow() {
    const mesh = this.contactShadow;
    if (!mesh) return;
    const g = this.game;
    if (this.inVehicle || this.seat || g.area === 'exterior') {
      mesh.visible = false;
      return;
    }
    const ground = g.groundAt(this.x, this.z, this.y);
    const fade = clamp(1 - Math.max(0, this.y - ground) / 1.8, 0, 1);
    mesh.visible = fade > 0.02;
    if (!mesh.visible) return;
    mesh.position.set(this.x, ground + 0.02, this.z);
    this.shadowMat.opacity = 0.36 * fade;
  }

  setRangeTool(on) {
    if (this.rangeTool) this.rangeTool.visible = !!on;
  }

  setRangeWeapon(spec) {
    const gun = this.rangeGun;
    if (!gun || !spec) return;
    const bore = spec.bore || 1;
    const length = spec.barrel || 0.34;
    const bodyLength = spec.bodyLength || 1;
    const bodyHeight = spec.body || 1;
    gun.barrel.scale.set(bore, length / 0.34, bore);
    gun.barrel.position.z = 0.21 + length / 2;
    gun.barrel.material.color.setHex(spec.color || 0x62e6ff);
    gun.receiver.scale.set(1, bodyHeight, bodyLength);
    gun.receiver.position.z = 0.14 + (bodyLength - 1) * 0.1;
    gun.sight.scale.set(1, bodyHeight, 1);
    gun.sight.position.y = 0.12 * bodyHeight;
    gun.sight.position.z = 0.16 + (bodyLength - 1) * 0.09;
    gun.sight.material.color.setHex(spec.color || 0xffc45a);
  }

  setEVA(on) {
    this.evaGear.visible = !!on;
    if (this.mat?.visor) this.mat.visor.emissiveIntensity = on ? 1.9 : 0.95;
    if (this.lamp) this.lamp.color.setHex(on ? 0xbfe8ff : 0xffe8cf);
    if (this.lamp) this.lamp.intensity = on ? 9 : 7;
  }

  applyWardrobe(wardrobe) {
    if (!wardrobe || !wardrobe.equipped) return;
    const equipped = wardrobe.equipped;
    const jacket = WARDROBE_ITEMS[equipped.jacket];
    const trousers = WARDROBE_ITEMS[equipped.trousers];
    const gloves = WARDROBE_ITEMS[equipped.gloves];
    const boots = WARDROBE_ITEMS[equipped.boots];
    const vest = WARDROBE_ITEMS[equipped.vest];
    const helmet = WARDROBE_ITEMS[equipped.helmet];
    const m = this.mat;
    if (!m) return;

    if (jacket) {
      m.jacket.color.set(jacket.color);
      m.jacketDark.color.set(jacket.color).multiplyScalar(0.8);
      m.jacketAccent.color.set(jacket.accent);
      m.jacketAccent.emissive.set(jacket.accent);
      m.jacketAccent.emissiveIntensity = 0.18;
    }
    if (trousers) {
      for (const mesh of this.trouserMeshes) mesh.material.color.set(trousers.color);
      for (const mesh of this.kneeMeshes) mesh.material.color.set(trousers.accent);
      m.trouserAccent.color.set(trousers.accent);
      m.trouserAccent.emissive.set(trousers.accent);
      m.trouserAccent.emissiveIntensity = 0.16;
    }
    if (gloves) {
      for (const mesh of this.gloveMeshes) mesh.material.color.set(gloves.color);
      m.gloveAccent.color.set(gloves.accent);
      m.gloveAccent.emissive.set(gloves.accent);
      m.gloveAccent.emissiveIntensity = 0.16;
    }
    if (boots) {
      for (const mesh of this.bootMeshes) mesh.material.color.set(boots.color);
      m.bootAccent.color.set(boots.accent);
    }
    if (vest) {
      m.vest.color.set(vest.color);
      m.vest.emissive.set(vest.accent);
      m.vest.emissiveIntensity = 0.22;
      m.vestTrim.color.set(vest.accent);
      m.vestTrim.emissive.set(vest.accent);
      m.vestTrim.emissiveIntensity = 0.35;
      if (this.armorPlates) this.armorPlates.visible = vest.variant === 'armored';
    }
    if (helmet) {
      m.helmet.color.set(helmet.color);
      m.helmetTrim.color.set(helmet.accent);
      m.helmetTrim.emissive.set(helmet.accent);
      m.helmetTrim.emissiveIntensity = 0.18;
      m.visor.emissive.set(helmet.accent);
      m.visor.emissiveIntensity = 0.95;
      // Each helmet in the locker changes the silhouette, not just the paint.
      if (this.helmetVisor) {
        const wide = helmet.variant === 'survey';
        const tall = helmet.variant === 'command';
        this.helmetVisor.scale.set(wide ? 1.28 : 1, tall ? 0.86 : 1, 1);
        this.helmetVisor.position.z = wide ? 0.122 : 0.112;
        this.helmetCrest.scale.y = tall ? 1.9 : wide ? 0.55 : 1;
        this.helmetCrest.position.z = tall ? -0.02 : -0.005;
      }
    }
  }

  // ---------- seating ----------
  // Sitting pins the rig to the seat and folds the legs: thighs forward off
  // the hips, shins down to the deck, hands resting near the knees. The body
  // also drops by the seat height, so the chase camera looks out from a chair
  // instead of hovering at standing eye level.
  setSeated(seat) {
    if (!seat) return;
    this.seat = {
      x: seat.x, z: seat.z, y: seat.y || 0,
      yaw: seat.yaw || 0, drop: seat.drop ?? 0.4, kind: seat.kind || 'chair',
    };
    this.x = this.seat.x;
    this.z = this.seat.z;
    this.y = this.seat.y;
    this.vx = this.vy = this.vz = 0;
    this.speed = 0;
    this.grounded = true;
    this.heading = this.seat.yaw;
    this.bodyYaw = this.seat.yaw;
    this.jumpBuffer = 0;
    this.coyote = 0;
    this.bank = 0;
  }

  standFromSeat() {
    this.seat = null;
  }

  updateSeated(dt) {
    const g = this.game;
    const seat = this.seat;
    this.x = seat.x;
    this.z = seat.z;
    this.y = seat.y;
    this.vx = this.vy = this.vz = 0;
    this.speed = 0;
    this.grounded = true;
    this.heading = g.look.yaw;
    this.bodyYaw = dampAngle(this.bodyYaw, seat.yaw, 9, dt);
    this.postureDrop = damp(this.postureDrop, seat.drop, 10, dt);

    const settle = 1 - Math.exp(-11 * dt);
    this.legs[0].rotation.x += (-1.52 - this.legs[0].rotation.x) * settle;
    this.legs[1].rotation.x += (-1.52 - this.legs[1].rotation.x) * settle;
    for (const knee of this.knees) knee.rotation.x += (1.5 - knee.rotation.x) * settle;
    for (const foot of this.feet) foot.rotation.x += (0.02 - foot.rotation.x) * settle;
    this.arms[0].rotation.x += (-0.55 - this.arms[0].rotation.x) * settle;
    this.arms[1].rotation.x += (-0.55 - this.arms[1].rotation.x) * settle;
    this.arms[0].rotation.z += (0.1 - this.arms[0].rotation.z) * settle;
    this.arms[1].rotation.z += (-0.1 - this.arms[1].rotation.z) * settle;
    for (const elbow of this.elbows) elbow.rotation.x += (-0.55 - elbow.rotation.x) * settle;

    this.plantY = 0;
    this.group.position.set(this.x, this.y - this.postureDrop, this.z);
    this.group.rotation.y = this.bodyYaw;
    this.group.rotation.x = 0;
    this.group.rotation.z = 0;
    this.head.rotation.x = clamp(-g.look.pitch * 0.3, -0.22, 0.22);
    // A vehicle seat is the one seated pose that has to stay visible: the
    // chase camera otherwise follows an empty machine.
    this.group.visible = !this.inVehicle || this.seat.kind === 'vehicle';
    this.updateCamera(dt);
  }

  placeAt(x, z, yaw, y = 0) {
    this.x = x;
    this.z = z;
    this.y = y;
    this.vy = 0;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.seat = null;
    this.postureDrop = 0;
    this.heading = yaw;
    this.bodyYaw = yaw;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.landDip = 0;
    this.bank = 0;
    this.plantY = 0;
    this.camInit = false;
    this.climbing = false;
    this.climbLadder = null;
    this.game.look.orbit = 0;
    this.camLook.set(x + Math.sin(yaw) * 2.1, y + 1.58, z + Math.cos(yaw) * 2.1);
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
  }

  zoom(delta) {
    this.camDistTarget = clamp(this.camDistTarget + delta, 2.1, 5.8);
  }

  update(dt, input) {
    const g = this.game;
    // A seated crew member stays pinned to the seat until they ask to move.
    // The camera still turns, so a chair is a place to look around from.
    if (this.seat) {
      this.updateSeated(dt);
      return;
    }
    if (g.area === 'exterior') {
      this.updateEVA(dt, input);
      return;
    }
    if (this.climbing) {
      this.updateClimb(dt, input);
      return;
    }
    const sprinting = input.sprint && !this.inVehicle;
    const max = (sprinting ? RUN : WALK) * (this.game?.lifeSpeedBoost?.() || 1);

    let ix = input.x;
    let iz = input.z;
    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }

    const moving = len > 0.02;
    const tvx = moving ? ix * max : 0;
    const tvz = moving ? iz * max : 0;
    const dvx = tvx - this.vx;
    const dvz = tvz - this.vz;
    // Boots grip. Ground acceleration ramps into the run, braking is firmer
    // than acceleration, and a reversal bites harder still, so the body has
    // weight without the controls turning sluggish.
    const braking = moving && (dvx * this.vx + dvz * this.vz) < -0.01;
    const grip = this.grounded ? (moving ? 19 : 27) : 6;
    const accel = (braking ? grip * 1.8 : grip) * dt;
    const dLen = Math.hypot(dvx, dvz);
    if (dLen > accel && dLen > 0.0001) {
      this.vx += (dvx / dLen) * accel;
      this.vz += (dvz / dLen) * accel;
    } else {
      this.vx = tvx;
      this.vz = tvz;
    }

    this.speed = Math.hypot(this.vx, this.vz);

    // Tank-style: the body faces the rig's forward axis, even when backing up.
    // The torso catches up to the camera a beat behind, so a mouse flick turns
    // the shoulders instead of snapping the whole model.
    this.heading = g.look.yaw;
    this.bodyYaw = dampAngle(this.bodyYaw, this.heading, 18, dt);

    // collide per axis so we slide along bulkheads instead of sticking
    const colliders = g.playerColliders();
    const nx = this.x + this.vx * dt;
    const nz = this.z + this.vz * dt;
    if (!blocked(nx, this.z, 0.34, colliders, this.y)) this.x = nx;
    else this.vx *= -0.05;
    if (!blocked(this.x, nz, 0.34, colliders, this.y)) this.z = nz;
    else this.vz *= -0.05;

    const bounds = g.areaDef || DECK;
    this.x = clamp(this.x, bounds.minX + 1.2, bounds.maxX - 1.2);
    this.z = clamp(this.z, bounds.minZ + 1.1, bounds.maxZ - 1.1);

    // ladders: W climbs, S descends. Dismount onto the gantry at the top.
    const ladder = g.area === 'promenade' ? ladderAt(this.x, this.z, this.y > GANTRY.y - 0.45) : null;
    if (ladder) {
      const nearTop = Math.abs(this.y - ladder.top) < 0.35;
      if ((this.y < 0.22 && input.climb > 0.2) || (nearTop && input.climb < -0.2)) {
        this.beginClimb(ladder);
        this.updateClimb(dt, input);
        return;
      }
    }

    // walkable surface (deck, gantry, stair ramps); walk off an edge to fall
    let ground = g.groundAt(this.x, this.z, this.y);
    if (this.grounded) {
      if (this.y - ground > 0.55) {
        this.grounded = false;
        this.vy = Math.min(this.vy, 0);
      } else {
        this.y = ground;
      }
    }

    // jump with coyote time and a small input buffer
    if (input.jump) this.jumpBuffer = 0.15;
    else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.grounded ? 0.11 : Math.max(0, this.coyote - dt);

    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.vy = JUMP;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      g.onJump();
    }

    if (!this.grounded) {
      // Releasing jump cuts the ascent short; falling is heavier than rising,
      // which is what makes a jump read as weight instead of a float.
      const gravity = this.vy > 0 ? (input.jump ? GRAVITY : GRAVITY * 2.3) : GRAVITY * 1.32;
      this.vy -= gravity * dt;
      this.y += this.vy * dt;
      ground = g.groundAt(this.x, this.z, this.y);
      if (this.y <= ground) {
        if (this.vy < -4) {
          this.landDip = clamp(-this.vy / 9, 0.2, 1);
          g.onLand(-this.vy);
        }
        this.y = ground;
        this.vy = 0;
        this.grounded = true;
      }
    }

    this.landDip = Math.max(0, this.landDip - dt * 3.2);
    this.postureDrop = damp(this.postureDrop, 0, 14, dt);

    // animation: stride, lean, bob, footfalls. The gait only advances while
    // actually moving, so standing still is a still pose, not walking in place.
    const movingNow = this.grounded && this.speed > 0.35;
    if (movingNow) {
      this.stride += dt * (2.1 + this.speed * 1.65);
      this.stepDistance += this.speed * dt;
      const stepLen = this.speed > 5 ? 2.0 : 2.35;
      if (this.stepDistance > stepLen) {
        this.stepDistance = 0;
        g.onFootstep(this.speed > 5);
      }
    } else if (this.grounded) {
      this.stepDistance = 0;
    }

    const ratio = clamp(this.speed / RUN, 0, 1);
    const gait = clamp((this.speed - 0.2) / 1.1, 0, 1);
    const swing = Math.sin(this.stride) * (0.12 + ratio * 0.72) * gait;
    const armSwing = swing * 0.85;
    // In the air the gait stops: the legs tuck and the arms come up, so a jump
    // reads as a jump instead of a walk cycle frozen mid-stride.
    const airborne = !this.grounded;
    const legTarget = airborne ? [0.46, -0.18] : [swing, -swing];
    const armTarget = airborne ? [-0.72, -0.5] : [-armSwing - 0.1, armSwing - 0.1];
    const settle = 1 - Math.exp(-16 * dt);
    const knees = this.knees;
    const feet = this.feet;
    const elbows = this.elbows;
    for (let i = 0; i < 2; i++) {
      this.legs[i].rotation.x += (legTarget[i] - this.legs[i].rotation.x) * settle;
      this.arms[i].rotation.x += (armTarget[i] - this.arms[i].rotation.x) * settle;
      // Knees only bend on the forward half of the stride, plus a shared dip
      // when the boots take a landing.
      const kneeBend = airborne ? 1.0
        : Math.max(0, -legTarget[i]) * 1.15 + this.landDip * 0.85 + gait * 0.06;
      if (knees[i]) knees[i].rotation.x += (kneeBend - knees[i].rotation.x) * settle;
      if (feet[i]) feet[i].rotation.x += (-(knees[i]?.rotation.x || 0) * 0.85 - this.legs[i].rotation.x * 0.45 - feet[i].rotation.x) * settle;
      if (elbows[i]) {
        const elbowBend = -0.22 - Math.max(0, -armTarget[i] - 0.1) * 1.1 - ratio * 0.25;
        elbows[i].rotation.x += (elbowBend - elbows[i].rotation.x) * settle;
      }
    }
    this.arms[0].rotation.z = 0.05 + ratio * 0.12;
    this.arms[1].rotation.z = -0.05 - ratio * 0.12;

    // Lean into the momentum: the body tips with acceleration along its facing.
    const fx = Math.sin(this.bodyYaw);
    const fz = Math.cos(this.bodyYaw);
    const forwardSpeed = this.vx * fx + this.vz * fz;
    const leanTarget = clamp(forwardSpeed / RUN, -0.6, 1) * 0.055;
    this.group.rotation.x += (leanTarget - this.group.rotation.x) * (1 - Math.exp(-9 * dt));

    // Bank into sideways movement. Sliding across the deck upright reads as a
    // model being translated; the body leans into the step.
    const lateral = -this.vx * Math.cos(this.bodyYaw) + this.vz * Math.sin(this.bodyYaw);
    const bankTarget = clamp(lateral / RUN, -1, 1) * 0.075;
    this.bank = damp(this.bank, bankTarget, 9, dt);

    // Idle life: standing still is a slow breath, not a statue.
    const idle = this.grounded && !movingNow;
    if (idle) this.breath += dt * 1.55;
    const breathBob = idle ? Math.sin(this.breath) * 0.007 : 0;

    // Keep the lower boot on the deck. A leg swung off vertical is shorter, so
    // the rig would hover between steps; drop it by exactly what the stance leg
    // lost. The sole is a 0.34 m plate, so heel and toe take turns being low.
    let plant = 0;
    if (this.grounded) {
      let low = Infinity;
      for (let i = 0; i < 2; i++) {
        const L = this.legs[i].rotation.x;
        const K = knees[i].rotation.x;
        const A = L + K + feet[i].rotation.x;
        const ankle = 0.9 - Math.cos(L) * 0.435 - Math.cos(L + K) * 0.345;
        const sole = -Math.cos(A) * 0.1225 + Math.min(-Math.sin(A) * 0.22, Math.sin(A) * 0.12);
        low = Math.min(low, ankle + sole);
      }
      plant = clamp(-low, -0.16, 0.03);
    }
    this.plantY = damp(this.plantY, plant, 24, dt);
    this.group.position.set(this.x, this.y + this.plantY + breathBob - this.landDip * 0.1 - this.postureDrop, this.z);
    this.group.rotation.y = this.bodyYaw;
    this.group.rotation.z = this.bank;
    this.head.rotation.x = clamp(-g.look.pitch * 0.3, -0.22, 0.22);
    this.group.visible = !this.inVehicle;

    this.updateCamera(dt);
  }

  // Six-degree-of-freedom-ish EVA. W/S follow the camera pitch, A/D strafe,
  // Space rises and Shift falls. There is no ground and no gravity outside the
  // hull, so this deliberately bypasses the deck walk/fall path.
  updateEVA(dt, input) {
    const g = this.game;
    const speed = 5.6;
    const yaw = g.look.yaw;
    const pitch = clamp(g.look.pitch, -0.6, 0.4);
    const cp = Math.cos(pitch);
    const fwd = input.forward || 0;
    const side = input.strafe ?? 0;
    let tvx = (Math.sin(yaw) * cp * fwd - Math.cos(yaw) * side) * speed;
    let tvz = (Math.cos(yaw) * cp * fwd + Math.sin(yaw) * side) * speed;
    let tvy = (Math.sin(pitch) * fwd + (input.ascend ? 1 : 0) - (input.descend ? 1 : 0)) * speed * 0.78;

    const k = 1 - Math.exp(-7.5 * dt);
    this.vx += (tvx - this.vx) * k;
    this.vz += (tvz - this.vz) * k;
    this.vy += (tvy - this.vy) * k;

    const colliders = g.playerColliders();
    const nx = this.x + this.vx * dt;
    const nz = this.z + this.vz * dt;
    if (!blocked(nx, this.z, 0.38, colliders, this.y)) this.x = nx;
    else this.vx *= -0.08;
    if (!blocked(this.x, nz, 0.38, colliders, this.y)) this.z = nz;
    else this.vz *= -0.08;

    const bounds = g.areaDef || DECK;
    this.x = clamp(this.x, bounds.minX + 1.4, bounds.maxX - 1.4);
    this.z = clamp(this.z, bounds.minZ + 1.4, bounds.maxZ - 1.4);
    this.y = clamp(this.y + this.vy * dt, 0.7, (bounds.height || 40) - 8);
    this.grounded = false;
    this.speed = Math.hypot(this.vx, this.vz, this.vy);
    this.heading = yaw;
    this.bodyYaw = yaw;

    this.stride += dt * (1.2 + this.speed * 0.55);
    const swim = Math.sin(this.stride) * (0.1 + Math.min(0.3, this.speed * 0.035));
    const settle = 1 - Math.exp(-8 * dt);
    this.legs[0].rotation.x += ((-0.18 + swim) - this.legs[0].rotation.x) * settle;
    this.legs[1].rotation.x += ((0.18 - swim) - this.legs[1].rotation.x) * settle;
    this.arms[0].rotation.x += ((-0.34 - swim) - this.arms[0].rotation.x) * settle;
    this.arms[1].rotation.x += ((-0.34 + swim) - this.arms[1].rotation.x) * settle;
    for (const knee of this.knees || []) knee.rotation.x += ((0.18 + Math.max(0, swim) * 0.6) - knee.rotation.x) * settle;
    for (const elbow of this.elbows || []) elbow.rotation.x += (-0.38 - elbow.rotation.x) * settle;
    for (const foot of this.feet || []) foot.rotation.x += (0 - foot.rotation.x) * settle;
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.bodyYaw;
    this.group.rotation.x = 0;
    this.group.rotation.z = -this.vx * 0.012;
    this.head.rotation.x = clamp(-pitch * 0.35, -0.25, 0.25);
    this.group.visible = !this.inVehicle;
    this.updateCamera(dt);
  }

  beginClimb(ladder) {
    this.climbing = true;
    this.climbLadder = ladder;
    this.climbPhase = 0;
    this.grounded = false;
    this.vy = 0;
    this.vx = 0;
    this.vz = 0;
    this.bank = 0;
    this.game.audio?.blip?.();
  }

  updateClimb(dt, input) {
    const l = this.climbLadder;
    if (!l) {
      this.climbing = false;
      return;
    }
    const dir = input.climb || 0;
    this.climbPhase += Math.abs(dir) * dt * 5.2;
    this.x += (l.x - this.x) * (1 - Math.exp(-16 * dt));
    // Hang off the rungs. Snapping to the ladder's own plane put the rungs
    // through the chest and the pack.
    this.z += ((l.z + 0.26) - this.z) * (1 - Math.exp(-16 * dt));
    this.y += dir * 2.05 * dt;
    this.vy = 0;
    this.vx = 0;
    this.vz = 0;
    this.speed = Math.abs(dir) * 2.05;
    this.grounded = false;

    if (input.jump) {
      this.climbing = false;
      this.vy = 2.2;
      this.grounded = false;
      this.game.onJump();
    } else if (this.y >= l.top) {
      this.y = l.top;
      this.z = l.topZ;
      this.x = l.x;
      this.climbing = false;
      this.grounded = true;
      this.speed = 0;
      // Step off along the catwalk. Facing the wall here means the next step
      // forward walks straight off the open inboard edge.
      const span = GANTRY.spans.find((s) => l.x >= s.x0 && l.x <= s.x1);
      if (span && Math.abs(Math.cos(this.game.look.yaw)) > 0.7) {
        const east = Math.abs(span.x1 - l.x) >= Math.abs(l.x - span.x0);
        this.game.look.yaw = east ? Math.PI / 2 : -Math.PI / 2;
      }
    } else if (this.y <= 0) {
      this.y = 0;
      this.z = l.z + 0.75;
      this.x = l.x;
      this.climbing = false;
      this.grounded = true;
      this.speed = 0;
    }

    // climbing pose: opposite hands and feet, body close to the rungs
    const c = Math.sin(this.climbPhase);
    const k = 1 - Math.exp(-18 * dt);
    // The body faces the wall (-z), so the rig's local +z is the ladder side
    // and negative limb rotations are the ones that reach the rungs.
    this.legs[0].rotation.x += ((-0.55 + c * 0.42) - this.legs[0].rotation.x) * k;
    this.legs[1].rotation.x += ((-0.55 - c * 0.42) - this.legs[1].rotation.x) * k;
    this.arms[0].rotation.x += ((-2.55 - c * 0.3) - this.arms[0].rotation.x) * k;
    this.arms[1].rotation.x += ((-2.55 + c * 0.3) - this.arms[1].rotation.x) * k;
    for (const elbow of this.elbows || []) elbow.rotation.x += (-0.25 - elbow.rotation.x) * k;
    (this.knees || []).forEach((knee, i) => {
      const bend = 0.55 + (i === 0 ? c : -c) * 0.16;
      knee.rotation.x += (bend - knee.rotation.x) * k;
    });
    for (const foot of this.feet || []) foot.rotation.x += (-0.2 - foot.rotation.x) * k;
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = Math.atan2(l.x - this.x, l.z - this.z) || Math.PI;
    this.group.rotation.x = 0;
    this.group.rotation.z = 0;
    this.head.rotation.x = 0.2;
    this.updateCamera(dt);
  }

  updateCamera(dt) {
    const g = this.game;
    const inVeh = this.inVehicle;
    // Left-drag look orbits the camera around the body without changing the
    // body facing. EVA and vehicles keep their own look.
    const orbit = !inVeh && !g.eva.suitOn ? g.look.orbit : 0;
    const yaw = g.look.yaw + orbit;
    const pitch = g.look.pitch;
    const distTarget = inVeh ? 7.2 : this.camDistTarget;
    this.camDist = damp(this.camDist, distTarget, 6, dt);

    // On Deck 11 the active machine is raceVehicle, not the promenade rover.
    // Follow game.vehicle() so the chase camera stays with the car on every
    // track instead of looking back across the station.
    const drive = inVeh ? g.vehicle() : null;
    const baseX = drive ? drive.x : this.x;
    const baseZ = drive ? drive.z : this.z;
    const baseY = inVeh ? 1.25 : this.y + 1.58 - this.postureDrop - this.landDip * 0.16;

    const cosP = Math.cos(pitch);
    const dirX = Math.sin(yaw) * cosP;
    const dirY = Math.sin(pitch);
    const dirZ = Math.cos(yaw) * cosP;
    const dist = this.camDist;

    // Rigid chase camera: directly behind the facing, always looking forward.
    let px = baseX - dirX * dist;
    let py = baseY - dirY * dist + (inVeh ? 0.55 : 0.22);
    let pz = baseZ - dirZ * dist;

    // spring arm: never put the camera inside geometry
    const colliders = g.playerColliders();
    const bounds = g.areaDef || DECK;
    let shorten = 1;
    const anchorX = baseX;
    const anchorZ = baseZ;
    for (let i = 2; i <= 9; i++) {
      const t = i / 9;
      const sx = lerp(anchorX, px, t);
      const sy = lerp(baseY + 0.1, py, t);
      const sz = lerp(anchorZ, pz, t);
      const outside =
        sx < bounds.minX + 0.55 || sx > bounds.maxX - 0.55 ||
        sz < bounds.minZ + 0.55 || sz > bounds.maxZ - 0.55;
      if (outside || pointSolid(sx, sy, sz, 0.26, colliders) || (g.area === 'promenade' && gantrySlab(sx, sy, sz))) {
        shorten = Math.max(0.16, (i - 1) / 9 - 0.06);
        break;
      }
    }
    if (shorten < 1) {
      px = lerp(anchorX, px, shorten);
      pz = lerp(anchorZ, pz, shorten);
      py = lerp(baseY + 0.1, py, shorten);
    }
    py = clamp(py, 0.55, (bounds.height || DECK.height) - 0.6);

    // opening sweep: start high by the windows, settle into the chase camera
    if (g.cinematic > 0) {
      const k = 1 - clamp(g.cinematic / 3.0, 0, 1);
      const e = k * k * (3 - 2 * k);
      const sx = this.x - 7.0;
      const sy = 4.1;
      const sz = clamp(this.z + 6.4, bounds.minZ + 1.5, bounds.maxZ - 1.2);
      px = lerp(sx, px, e);
      py = lerp(sy, py, e);
      pz = lerp(sz, pz, e);
    }

    if (!this.camInit) {
      this.camPos.set(px, py, pz);
      this.camInit = true;
    }
    const k = 1 - Math.exp(-(inVeh ? 9 : 13) * dt);
    this.camPos.x += (px - this.camPos.x) * k;
    this.camPos.y += (py - this.camPos.y) * k;
    this.camPos.z += (pz - this.camPos.z) * k;

    const lookAhead = inVeh ? 4.2 : 2.1;
    const targetY = baseY + (inVeh ? 0.35 : 0.0);
    const tx = baseX + dirX * lookAhead;
    const ty = targetY + dirY * lookAhead;
    const tz = baseZ + dirZ * lookAhead;
    const lk = 1 - Math.exp(-18 * dt);
    this.camLook.x += (tx - this.camLook.x) * lk;
    this.camLook.y += (ty - this.camLook.y) * lk;
    this.camLook.z += (tz - this.camLook.z) * lk;

    this.camera.position.copy(this.camPos);
    if (g.shake > 0.0005) {
      const s = g.shake;
      this.camera.position.x += (Math.random() - 0.5) * s * 0.22;
      this.camera.position.y += (Math.random() - 0.5) * s * 0.22;
      this.camera.position.z += (Math.random() - 0.5) * s * 0.22;
    }
    this.camera.lookAt(this.camLook);
    this.updateContactShadow();

    const speedBoost = !inVeh && this.speed > 4.4 ? (this.speed - 4.4) * 2.6 : 0;
    const wantFov = (inVeh ? 72 : 62) + Math.min(9, speedBoost);
    if (Math.abs(wantFov - this.fov) > 0.02) {
      this.fov = damp(this.fov, wantFov, 5, dt);
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}

export { blocked };

function pointSolid(x, y, z, r, colliders) {
  for (const c of colliders) {
    const h = c.h === undefined ? 2 : c.h;
    const base = c.base || 0;
    if (y < base - 0.08 || y > base + h + 0.08) continue;
    const hw = (c.w || c.width) / 2;
    const hd = (c.d || c.depth) / 2;
    const rot = c.rot || 0;
    const cos = Math.cos(-rot);
    const sin = Math.sin(-rot);
    const dx = x - c.x;
    const dz = z - c.z;
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) < hw + r && Math.abs(lz) < hd + r) return true;
  }
  return false;
}

function gantrySlab(x, y, z) {
  if (Math.abs(y - GANTRY.y) > 0.28) return false;
  if (z < GANTRY.zMin || z > GANTRY.zMax) return false;
  for (const s of GANTRY.spans) if (x >= s.x0 && x <= s.x1) return true;
  return false;
}

export function dampAngle(a, b, k, dt) {
  let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + d * (1 - Math.exp(-k * dt));
}
