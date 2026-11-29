import * as THREE from 'three';
import type { DuckovAudio } from '../core/audio';
import { computeDuckovDamage } from '../core/formulas';
import { SPECIAL_AMMO_SPECS } from '../data/buildSystem';
import type { EnemyDuck } from './enemy';
import type { PlayerDuck } from './player';
import type { AmmoTypeId, DamagePopEvent, GunStats, Team } from './types';
import type { VfxSystem } from './vfx';
import type { IRaidWorld } from './worldTypes';

interface ActiveProjectile {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  direction: THREE.Vector3;
  speed: number;
  maxDistance: number;
  traveledDistance: number;
  team: Team;
  gun: GunStats;
  charDamageMult: number;
  headTarget: EnemyDuck | null;
  extraCrit: number;
  ammoType: AmmoTypeId;
  penetrateRemaining: number;
  hitTargets: Set<EnemyDuck>;
  alive: boolean;
}

export class ProjectileSystem {
  public readonly root = new THREE.Group();
  private projectiles: ActiveProjectile[] = [];
  private playerMeshPool: THREE.Mesh[] = [];
  private enemyMeshPool: THREE.Mesh[] = [];

  // HDR emissive tracers that catch crisp UnrealBloom glow!
  private playerBulletGeo = new THREE.BoxGeometry(0.05, 0.05, 1.28);
  private enemyBulletGeo = new THREE.BoxGeometry(0.06, 0.06, 1.05);
  private playerBulletMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.9, 2.3, 0.65),
  });
  private enemyBulletMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(2.8, 0.68, 0.32),
  });

  // Scratch vectors to avoid per-step heap allocations
  private _nextPos = new THREE.Vector3();
  private _lookTarget = new THREE.Vector3();
  private _barrelEnd = new THREE.Vector3();

  private audio: DuckovAudio;
  private vfx: VfxSystem;

  constructor(audio: DuckovAudio, vfx: VfxSystem) {
    this.audio = audio;
    this.vfx = vfx;
  }

  private acquireMesh(isPlayer: boolean): THREE.Mesh {
    const pool = isPlayer ? this.playerMeshPool : this.enemyMeshPool;
    const reused = pool.pop();
    if (reused) {
      reused.visible = true;
      return reused;
    }
    const mesh = new THREE.Mesh(
      isPlayer ? this.playerBulletGeo : this.enemyBulletGeo,
      isPlayer ? this.playerBulletMat : this.enemyBulletMat
    );
    this.root.add(mesh);
    return mesh;
  }

  private releaseMesh(mesh: THREE.Mesh, isPlayer: boolean): void {
    mesh.visible = false;
    (isPlayer ? this.playerMeshPool : this.enemyMeshPool).push(mesh);
  }

  public clear(): void {
    for (const p of this.projectiles) {
      this.releaseMesh(p.mesh, p.team === 'player');
    }
    this.projectiles = [];
  }

  public spawn(params: {
    origin: THREE.Vector3;
    direction: THREE.Vector3;
    team: Team;
    gun: GunStats;
    speedMultiplier: number;
    distanceMultiplier: number;
    charDamageMult: number;
    headTarget: EnemyDuck | null;
    extraCrit?: number;
    ammoType?: AmmoTypeId;
  }): void {
    const isPlayer = params.team === 'player';
    const mesh = this.acquireMesh(isPlayer);
    mesh.position.copy(params.origin);
    this._lookTarget.copy(params.origin).add(params.direction);
    mesh.lookAt(this._lookTarget);

    let maxDistance = params.gun.bulletDistance * params.distanceMultiplier + 0.4;
    if (!isPlayer) maxDistance *= 1.05;

    const visualSpeed = Math.min(76, Math.max(36, params.gun.bulletSpeed * 0.68 * params.speedMultiplier));

    this.projectiles.push({
      mesh,
      position: params.origin.clone(),
      direction: params.direction.clone().normalize(),
      speed: visualSpeed,
      maxDistance,
      traveledDistance: 0,
      team: params.team,
      gun: params.gun,
      charDamageMult: params.charDamageMult,
      headTarget: params.headTarget,
      extraCrit: params.extraCrit ?? 0,
      ammoType: params.ammoType ?? 'std',
      penetrateRemaining: isPlayer ? Math.max(0, Math.floor(params.gun.penetrate ?? 0)) : 0,
      hitTargets: new Set<EnemyDuck>(),
      alive: true,
    });
  }

  public update(
    dt: number,
    world: IRaidWorld,
    player: PlayerDuck,
    enemies: EnemyDuck[],
    callbacks: {
      onDamagePop: (ev: DamagePopEvent) => void;
      onEnemyKilled: (enemy: EnemyDuck, wasCrit: boolean) => void;
      onPlayerHit: (startedBleeding: boolean, attackerOrigin: THREE.Vector3) => void;
      onPlayerKilled: () => void;
      onShotHit: (isCrit: boolean, killed: boolean) => void;
      onCheckBarrelHit?: (a: THREE.Vector3, b: THREE.Vector3, damage: number, team: Team) => boolean;
      onCoverDeflected?: () => void;
    }
  ): void {
    const clampedDt = Math.min(dt, 0.04);

    for (const p of this.projectiles) {
      if (!p.alive) continue;

      const step = Math.min(p.speed * clampedDt, p.maxDistance - p.traveledDistance);
      this._nextPos.copy(p.position).addScaledVector(p.direction, step);

      // A wall only stops the bullet if it comes BEFORE the target along this step;
      // otherwise ducks standing right against cover (or the player backed onto a wall) were unhittable.
      const wallHit = world.segmentHitsObstacle(p.position, this._nextPos);
      const wallT = wallHit ? this.segmentFractionXZ(p.position, this._nextPos, wallHit) : Infinity;

      // Explosive barrels only count up to whatever the bullet reaches first in this step (a wall, or the
      // first duck it would stop in). Before, a barrel behind a wall or behind the target blew up instead.
      let blockT = wallT;
      if (p.team === 'player') {
        if (p.penetrateRemaining <= 0) {
          for (const candidate of enemies) {
            if (candidate.isDead || p.hitTargets.has(candidate)) continue;
            const t = this.segmentHitT(p.position, this._nextPos, candidate.root.position, candidate.radius + 0.16);
            if (t !== null && t < blockT) blockT = t;
          }
        }
      } else if (!player.isDead && player.invulnTimer <= 0) {
        const t = this.segmentHitT(p.position, this._nextPos, player.root.position, player.radius + 0.1);
        if (t !== null && t < blockT) blockT = t;
      }
      this._barrelEnd.copy(p.position).lerp(this._nextPos, Math.min(1, blockT));
      if (callbacks.onCheckBarrelHit?.(p.position, this._barrelEnd, p.gun.damage, p.team)) {
        p.alive = false;
        continue;
      }

      if (p.team === 'player') {
        // Hit un-hit enemies in order along this step. A penetrating bullet (`gun.penetrate`) keeps
        // searching the SAME step, so a second enemy standing close behind the first is no longer skipped.
        while (p.alive) {
          let target: EnemyDuck | null = null;
          let bestT = Infinity;
          for (const candidate of enemies) {
            if (candidate.isDead || p.hitTargets.has(candidate)) continue;
            const t = this.segmentHitT(
              p.position,
              this._nextPos,
              candidate.root.position,
              candidate.radius + 0.16
            );
            if (t !== null && t < bestT) {
              bestT = t;
              target = candidate;
            }
          }
          if (!target || bestT > wallT) break;
          const enemy = target;
          p.hitTargets.add(enemy);
          {
            const aimingThisHead = p.headTarget === enemy;
            const ammoSpec = SPECIAL_AMMO_SPECS[p.ammoType] ?? SPECIAL_AMMO_SPECS.std;
            const playerLegacyAp = player.bonusArmorPiercing ?? 0;
            const totalApBonus =
              p.ammoType === 'ap'
                ? Math.max(ammoSpec.apBonus, playerLegacyAp)
                : playerLegacyAp + ammoSpec.apBonus;
            const totalAp = p.gun.armorPiercing + totalApBonus;
            const farCritBonus =
              p.traveledDistance + step >= 16 ? (player.buildModifiers?.farCritBonus ?? 0) : 0;

            const res = computeDuckovDamage({
              baseDamage: p.gun.damage * ammoSpec.damageMult,
              characterDamageMultiplier: p.charDamageMult,
              shotCount: p.gun.shotCount,
              traveledDistance: p.traveledDistance + step,
              maxDistance: p.maxDistance,
              dmgOverDistance: p.gun.dmgOverDistance,
              isPlayerShooter: true,
              aimingEnemyHead: aimingThisHead,
              critRate: p.gun.critRate,
              critDamageFactor: p.gun.critDamageFactor + farCritBonus,
              targetTeam: 'enemy',
              bodyArmor: enemy.bodyArmor,
              headArmor: enemy.headArmor,
              armorPiercing: totalAp,
            });

            const effectiveArmor = res.isCrit ? enemy.headArmor : enemy.bodyArmor;
            const isArmorMitigated = effectiveArmor > totalAp + 0.05;

            // Per-weapon shove for a full shot: split across pellets so a 6-pellet blast no longer
            // stacks 6× (≈2.6 m slide that could push ducks through thin walls).
            const kbForce =
              (p.gun.modelKey === 'gun_mp155'
                ? 4.4
                : p.gun.modelKey === 'gun_m14'
                  ? 3.8
                  : p.gun.modelKey === 'gun_rotomartillo'
                    ? 1.4
                    : 2.2) / Math.max(1, p.gun.shotCount);
            const killed = enemy.applyDamage(res.finalDamage, player.root.position, {
              knockbackDir: p.direction,
              knockbackForce: kbForce,
              isCrit: res.isCrit,
              armorPiercing: totalAp * ammoSpec.apBreakMult,
            });
            if (!killed) {
              if (ammoSpec.burnDurationSec > 0) {
                enemy.applyBurn?.(ammoSpec.burnDurationSec, 5.2, player.root.position);
              }
              if (ammoSpec.bleedChance > 0 && Math.random() < ammoSpec.bleedChance) {
                enemy.applyBleed?.(3.4, 4.2, player.root.position);
              }
            }
            this.vfx.spawnImpact(
              res.isCrit ? enemy.getHeadWorldCenter() : enemy.getBodyWorldCenter(),
              res.isCrit ? 'crit' : isArmorMitigated ? 'wall' : 'organic'
            );

            if (killed && res.isCrit) {
              this.audio.play('killmarker_crit', 0.65, 0.04);
            } else if (res.isCrit) {
              this.audio.play('hit_crit', 0.5, 0.06);
              this.audio.play('hitmarker', 0.5, 0.05);
            } else if (isArmorMitigated) {
              // Polish #13: Distinct metallic clank when armor mitigates the shot!
              this.audio.play('hit_armor', 0.54, 0.08);
              this.audio.play('hitmarker', 0.4, 0.06);
            } else {
              this.audio.play('hit_organic', 0.35, 0.08);
              this.audio.play('hitmarker', 0.44, 0.06);
            }

            callbacks.onShotHit(res.isCrit, killed);
            callbacks.onDamagePop({
              worldPos: enemy.getHeadWorldCenter().add(new THREE.Vector3(0, 0.4, 0)),
              amount: res.finalDamage,
              isCrit: res.isCrit,
              isFalloff: res.isFalloff,
              isArmorMitigated,
              targetTeam: 'enemy',
            });
            if (killed) callbacks.onEnemyKilled(enemy, res.isCrit);

            if (p.penetrateRemaining > 0) {
              p.penetrateRemaining--;
              p.charDamageMult *= 0.82;
            } else {
              p.alive = false;
            }
          }
        }
      } else if (!player.isDead) {
        const playerT = this.segmentHitT(p.position, this._nextPos, player.root.position, player.radius + 0.1);
        // During dash i-frames bullets fly through the player instead of being absorbed
        if (playerT !== null && playerT <= wallT && player.invulnTimer <= 0) {
          // Low-cover crouch deflection when braced against sandbags/crates/vehicles
          if (player.inLowCover && Math.random() < 0.36) {
            this.vfx.spawnCoverDeflect(player.root.position);
            this.audio.play('cover_ricochet', 0.45, 0.12);
            callbacks.onCoverDeflected?.();
            p.alive = false;
            continue;
          }
          {
            const res = computeDuckovDamage({
              baseDamage: p.gun.damage,
              characterDamageMultiplier: p.charDamageMult,
              shotCount: p.gun.shotCount,
              traveledDistance: p.traveledDistance + step,
              maxDistance: p.maxDistance,
              dmgOverDistance: p.gun.dmgOverDistance,
              isPlayerShooter: false,
              aimingEnemyHead: false,
              critRate: p.gun.critRate * 0.25 + p.extraCrit,
              critDamageFactor: p.gun.critDamageFactor,
              targetTeam: 'player',
              damageFactorToPlayer: 1.0,
              bodyArmor: player.effectiveBodyArmor,
              headArmor: player.effectiveHeadArmor,
              armorPiercing: p.gun.armorPiercing,
            });

            const { applied, died, startedBleeding } = player.applyDamage(
              res.finalDamage,
              res.isCrit,
              p.gun.armorBreak,
              0.16
            );
            if (applied) {
              this.vfx.spawnImpact(player.root.position.clone().setY(0.95), 'organic');
              this.audio.play('hit_organic', 0.45, 0.08);
              const attackerOrigin = player.root.position.clone().addScaledVector(p.direction, -8);
              callbacks.onPlayerHit(startedBleeding, attackerOrigin);
              callbacks.onDamagePop({
                worldPos: player.root.position.clone().setY(1.65),
                amount: res.finalDamage,
                isCrit: res.isCrit,
                isFalloff: res.isFalloff,
                targetTeam: 'player',
              });
              if (died) callbacks.onPlayerKilled();
            }
          }
          p.alive = false;
        }
      }

      if (!p.alive) continue;

      if (wallHit) {
        this.vfx.spawnImpact(wallHit, 'wall');
        this.audio.play('hit_solid', 0.25, 0.14);
        p.alive = false;
        continue;
      }

      p.position.copy(this._nextPos);
      p.traveledDistance += step;
      p.mesh.position.copy(p.position);

      if (p.traveledDistance >= p.maxDistance) {
        p.alive = false;
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      if (!this.projectiles[i].alive) {
        this.releaseMesh(this.projectiles[i].mesh, this.projectiles[i].team === 'player');
        this.projectiles.splice(i, 1);
      }
    }
  }

  /** Returns the 0..1 position along a→b where it passes within `radius` of p, or null if it misses. */
  private segmentHitT(a: THREE.Vector3, b: THREE.Vector3, p: THREE.Vector3, radius: number): number | null {
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / lenSq)) : 0;
    const dist = Math.hypot(p.x - (a.x + vx * t), p.z - (a.z + vz * t));
    return dist <= radius ? t : null;
  }

  /** 0..1 position of point `hit` (assumed to lie on a→b) along the segment, measured on XZ. */
  private segmentFractionXZ(a: THREE.Vector3, b: THREE.Vector3, hit: THREE.Vector3): number {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    return len > 1e-6 ? Math.hypot(hit.x - a.x, hit.z - a.z) / len : 0;
  }
}
