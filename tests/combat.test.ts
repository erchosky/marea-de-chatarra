import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ProjectileSystem } from '../src/game/projectile';
import { createGameDatabase } from '../src/data/catalog';

const noop = () => {};
const audio = { play: noop } as never;
const vfx = { spawnImpact: noop, spawnCoverDeflect: noop } as never;

/** World with a single wall occupying x ∈ [5, 6] across the whole lane. */
function wallWorld() {
  return {
    segmentHitsObstacle(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 | null {
      const crossesWall = (from.x <= 5 && to.x >= 5) || (from.x >= 6 && to.x <= 6);
      if (!crossesWall) return null;
      const wallX = from.x <= 5 ? 5 : 6;
      const t = (wallX - from.x) / (to.x - from.x);
      return new THREE.Vector3(wallX, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t);
    },
  } as never;
}

function fakeEnemy(x: number) {
  const enemy = {
    isDead: false,
    radius: 0.42,
    bodyArmor: 0,
    headArmor: 0,
    root: { position: new THREE.Vector3(x, 0, 0) },
    hits: 0,
    applyDamage() {
      enemy.hits++;
      return false;
    },
    getHeadWorldCenter: () => new THREE.Vector3(x, 1.2, 0),
    getBodyWorldCenter: () => new THREE.Vector3(x, 0.7, 0),
  };
  return enemy;
}

function fakePlayer(x: number) {
  const player = {
    isDead: false,
    radius: 0.4,
    invulnTimer: 0,
    inLowCover: false,
    bonusArmorPiercing: 0,
    effectiveBodyArmor: 0,
    effectiveHeadArmor: 0,
    root: { position: new THREE.Vector3(x, 0, 0) },
    hits: 0,
    applyDamage() {
      player.hits++;
      return { applied: true, died: false, startedBleeding: false };
    },
  };
  return player;
}

const callbacks = {
  onDamagePop: noop,
  onEnemyKilled: noop,
  onPlayerHit: noop,
  onPlayerKilled: noop,
  onShotHit: noop,
};

describe('Proyectiles y coberturas', () => {
  const gun = createGameDatabase().weaponsByKey.gun_glick;

  it('una bala del jugador impacta a un enemigo pegado a la pared en lugar de perderse en el muro', () => {
    const sys = new ProjectileSystem(audio, vfx);
    const enemy = fakeEnemy(4.5); // 0.5 m in front of the wall
    const player = fakePlayer(-50);
    // Start 0.7 m before the enemy so the very first step spans both the enemy and the wall
    sys.spawn({
      origin: new THREE.Vector3(3.8, 1, 0),
      direction: new THREE.Vector3(1, 0, 0),
      team: 'player',
      gun,
      speedMultiplier: 1,
      distanceMultiplier: 1,
      charDamageMult: 1,
      headTarget: null,
    });
    sys.update(0.04, wallWorld(), player as never, [enemy as never], callbacks);
    assert.equal(enemy.hits, 1);
  });

  it('la pared sigue protegiendo a un enemigo que está detrás de ella', () => {
    const sys = new ProjectileSystem(audio, vfx);
    const enemy = fakeEnemy(6.6); // behind the wall
    const player = fakePlayer(-50);
    sys.spawn({
      origin: new THREE.Vector3(4.6, 1, 0),
      direction: new THREE.Vector3(1, 0, 0),
      team: 'player',
      gun,
      speedMultiplier: 1,
      distanceMultiplier: 1,
      charDamageMult: 1,
      headTarget: null,
    });
    for (let i = 0; i < 10; i++) sys.update(0.04, wallWorld(), player as never, [enemy as never], callbacks);
    assert.equal(enemy.hits, 0);
  });

  it('una bala enemiga alcanza al jugador de espaldas a una pared', () => {
    const sys = new ProjectileSystem(audio, vfx);
    const player = fakePlayer(4.5);
    sys.spawn({
      origin: new THREE.Vector3(3.8, 1, 0),
      direction: new THREE.Vector3(1, 0, 0),
      team: 'enemy',
      gun,
      speedMultiplier: 1,
      distanceMultiplier: 1,
      charDamageMult: 1,
      headTarget: null,
    });
    sys.update(0.04, wallWorld(), player as never, [], callbacks);
    assert.equal(player.hits, 1);
  });
});
