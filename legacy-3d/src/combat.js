// Melee and ranged combat.

import { ITEMS } from './config.js';
import { dist, clamp } from './util.js';

const FIST = { name: 'Fists', damage: 13, reach: 2.0, cooldown: 0.36, melee: true };

export function weaponOf(game) {
  if (!game.equipped) return FIST;
  const def = ITEMS[game.equipped];
  return def || FIST;
}

export function attack(game) {
  const now = performance.now() / 1000;
  if (now < game.nextAttackAt) return null;
  const w = weaponOf(game);
  game.nextAttackAt = now + (w.cooldown || 0.4);
  game.attackAnim = 0.35;

  if (w.ranged) return fire(game, w);

  // melee sweep in front of the player
  let hits = 0;
  for (const npc of game.npcs) {
    if (npc.down || npc.building) continue;
    const dx = npc.x - game.player.x;
    const dz = npc.z - game.player.z;
    const d = Math.hypot(dx, dz);
    if (d > (w.reach || 2)) continue;
    const facing = Math.atan2(dx, dz);
    let delta = Math.abs(((facing - game.player.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (delta > 1.15) continue;
    damageNPC(game, npc, w.damage || 12, w.name || 'fists');
    hits++;
  }
  if (hits === 0) game.emit('You swing at nothing', 'dim');
  return { kind: 'melee', hits };
}

function fire(game, w) {
  const ammoId = w.ammo;
  if (game.inventory.rounds[ammoId] <= 0) {
    game.toast('Out of ammo');
    return null;
  }
  game.inventory.rounds[ammoId] -= 1;

  const yaw = game.player.heading;
  const origin = { x: game.player.x, z: game.player.z };
  const dirX = Math.sin(yaw);
  const dirZ = Math.cos(yaw);
  const range = w.range || 50;

  let best = null;
  let bestT = Infinity;
  for (const npc of game.npcs) {
    if (npc.down || npc.building) continue;
    const rx = npc.x - origin.x;
    const rz = npc.z - origin.z;
    const t = rx * dirX + rz * dirZ;
    if (t < 0 || t > range) continue;
    const perp = Math.abs(rx * dirZ - rz * dirX);
    if (perp > 0.85 + t * (w.spread || 0.01)) continue;
    if (t < bestT) {
      bestT = t;
      best = npc;
    }
  }

  // walls stop bullets
  const wallT = game.rayWall(origin.x, origin.z, dirX, dirZ, Math.min(range, bestT));
  game.muzzleFlash(Math.min(bestT, wallT), dirX, dirZ);

  if (best && bestT <= wallT) {
    damageNPC(game, best, w.damage, w.name);
  } else {
    game.emit('A shot cracks across the street', 'crime');
    game.crime.commit('Discharging a firearm', {
      label: 'Fired a weapon in public',
      severity: 2,
      x: origin.x,
      z: origin.z,
    });
  }
  return { kind: 'shot', hit: !!best };
}

export function damageNPC(game, npc, amount, source) {
  npc.hp -= amount;
  game.emit(`${npc.name} takes a hit`, 'crime');

  if (npc.hp <= 0) {
    npc.hp = 0;
    npc.down = true;
    npc.trip = null;
    npc.building = null;
    game.emit(`${npc.name} is down`, 'crime', true);
    game.crime.commit('Grievous assault', {
      label: `Left ${npc.name} unconscious`,
      severity: 4,
      x: npc.x,
      z: npc.z,
    });
    game.player.notoriety = clamp(game.player.notoriety + 6, 0, 100);
    return;
  }

  if (npc.hp < 55 || npc.nerve < 0.5) {
    if (Math.random() < 0.55) {
      npc.fleeing = 18;
      game.crime.commit('Assault', {
        label: `Assaulted ${npc.name}`,
        severity: 2,
        x: npc.x,
        z: npc.z,
      });
    } else {
      npc.fighting = 14;
    }
  } else {
    npc.fighting = 14;
  }
}

export function distanceTo(game, npc) {
  return dist(game.player.x, game.player.z, npc.x, npc.z);
}
