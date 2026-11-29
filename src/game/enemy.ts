import * as THREE from 'three';
import type { AssetLibrary, DuckVariant } from '../core/assets';
import type { DuckovAudio, SoundKey } from '../core/audio';
import { BossPhaseController, type BossPhaseConfig } from './bossPhases';
import { animateDuckRig, type DuckRig } from './duckAnimation';
import type { RaidNavGrid } from './navGrid';
import type { EnemyArchetype, EnemyPresetRaw, GunStats } from './types';
import type { IRaidWorld } from './worldTypes';

export type EnemyAIState = 'patrol' | 'investigate' | 'alert' | 'combat' | 'dead';

export interface EnemyShotRequest {
  origin: THREE.Vector3;
  direction: THREE.Vector3;
  gun: GunStats;
  damageMultiplier: number;
  extraCrit: number;
}

export interface EnemyMeleeHit {
  damage: number;
  bleedChance: number;
}

export class EnemyDuck {
  public readonly id: string;
  public readonly root = new THREE.Group();
  public readonly visualPivot = new THREE.Group();
  public readonly weaponMount = new THREE.Group();
  public readonly muzzlePoint = new THREE.Object3D();
  public readonly radius: number;

  public health: number;
  public maxHealth: number;
  public bodyArmor: number;
  public headArmor: number;
  public state: EnemyAIState = 'patrol';
  public isDead = false;
  public lootDropped = false;
  public readonly isBoss: boolean;
  public readonly isMelee: boolean;

  // Idea 9: Binocular tagging state
  public markedTimer = 0;
  public isMarkedLive = false;
  public lastMarkedPos = new THREE.Vector3();

  // Idea 21: Optional night patrol flashlight
  private nightLight: THREE.SpotLight | null = null;
  private nightLightTarget: THREE.Object3D | null = null;
  private nightLightEnabled = false;
  /**
   * Holds the night SpotLight outside `root`: `root.visible` flips with the player's line of sight,
   * and a light hidden with it changes the scene's light count, recompiling every lit shader (~300 ms).
   * The rig follows the duck and the light is dimmed (intensity 0) instead of hidden.
   */
  private readonly lightRig = new THREE.Group();
  private nightConeMesh: THREE.Mesh | null = null;

  private patrolPoints: THREE.Vector3[];
  private patrolIndex = 0;
  private patrolWaitTimer = 0;
  private investigateTarget = new THREE.Vector3();
  private investigatePauseTimer = 0;
  private investigateLabel: string | null = null;

  private reactionTimer = 0;
  private shootCooldown = 0;
  private burstRemaining = 0;
  private burstDelay = 0;
  private magAmmo: number;
  private reloadTimer = 0;
  private strafeSign = 1;
  private strafeTimer = 1.4;
  private dashCooldown = 3.5;
  private dashTimer = 0;
  private meleeCooldown = 0;
  // Polish #12: Readable melee telegraph (windup -> strike -> recovery)
  private meleeWindupTimer = 0;
  private meleeRecoveryTimer = 0;
  private meleeTelegraphRing!: THREE.Mesh;
  private grenadeCooldown = 7.5;
  private healCharges: number;
  private healTimer = 0;
  private stepRippleAccum = 0;
  private barkCooldown = 0;
  private spottedAlpha = 1;
  private walkCycle = 0;
  private hitFlashTimer = 0;
  private lastKnownPlayerPos = new THREE.Vector3();
  private flashMaterials: THREE.MeshStandardMaterial[] = [];
  private rig: DuckRig;
  private velocity = new THREE.Vector3();
  private knockbackVel = new THREE.Vector3();
  private trackedAimPos = new THREE.Vector3();
  private hasTrackedAim = false;
  private animElapsed = Math.random() * 10;
  private hitFlinch = 0;
  private staggerTimer = 0;
  private recoilKick = 0;
  private steerSideBias: 1 | -1 = Math.random() > 0.5 ? 1 : -1;
  private steerBiasTimer = 0;
  private stuckCheckPos = new THREE.Vector3();
  private stuckAccum = 0;
  private isCrouchingBehindCover = false;
  private justAlertedPos: THREE.Vector3 | null = null;
  private weaveSeed = Math.random() * Math.PI * 2;
  private navPath: THREE.Vector3[] = [];
  private navPathTimer = 0;

  private hpBarGroup = new THREE.Group();
  private hpFillMesh!: THREE.Mesh;
  private alertMesh!: THREE.Mesh;
  private alertRingMesh!: THREE.Mesh;
  private reloadBadgeMesh!: THREE.Mesh;
  private sniperSightLine!: THREE.Mesh;

  private bossPhases: BossPhaseController | null = null;
  private burnTimer = 0;
  private burnDps = 0;
  private bleedDoTTimer = 0;
  private bleedDps = 0;
  private dotAccum = 0;
  public lastDamagedByBurn = false;
  public difficultyReactionMult = 1.0;
  public difficultySpreadMult = 1.0;
  public colorblindMarkers = true;

  private _toPlayer = new THREE.Vector3();
  private _forward = new THREE.Vector3();
  private _dirToPlayer = new THREE.Vector3();
  private _eyeFrom = new THREE.Vector3();
  private _eyeTo = new THREE.Vector3();
  private _moveVec = new THREE.Vector3();
  private _perp = new THREE.Vector3();
  private _toTarget = new THREE.Vector3();
  private _yAxis = new THREE.Vector3(0, 1, 0);
  private _probeFrom = new THREE.Vector3();
  private _probeTo = new THREE.Vector3();
  private _steeredDir = new THREE.Vector3();

  constructor(
    id: string,
    public readonly archetype: EnemyArchetype,
    public readonly preset: EnemyPresetRaw,
    public readonly gun: GunStats,
    spawnPos: THREE.Vector3,
    patrolOffsets: [number, number][],
    assets: AssetLibrary,
    private audio: DuckovAudio
  ) {
    this.id = id;
    this.isBoss = archetype === 'boss';
    this.isMelee = archetype === 'melee_scav';
    this.bossPhases = this.isBoss ? new BossPhaseController(preset) : null;
    this.radius = this.isBoss ? 0.62 : 0.48;
    this.maxHealth = preset.vida;
    this.health = preset.vida;
    this.bodyArmor =
      preset.clave === 'koko_tormenta'
        ? 4.5
        : this.isBoss
          ? 3.0
          : archetype === 'storm_guard'
            ? 3.5
            : archetype === 'merc'
              ? 2.0
              : archetype === 'shotgun_scav'
                ? 1.0
                : 0;
    this.headArmor =
      preset.clave === 'koko_tormenta'
        ? 4.0
        : this.isBoss
          ? 2.5
          : archetype === 'storm_guard'
            ? 3.0
            : archetype === 'merc'
              ? 1.5
              : 0;
    this.magAmmo = gun.capacity;
    this.healCharges = this.isBoss ? 2 : archetype === 'merc' || archetype === 'storm_guard' ? 1 : 0;
    this.grenadeCooldown = this.isBoss ? 6.0 : 9.0;
    this.strafeSign = Math.random() > 0.5 ? 1 : -1;

    this.root.position.copy(spawnPos);
    this.stuckCheckPos.copy(spawnPos);
    this.patrolPoints = patrolOffsets.map(([ox, oz]) =>
      new THREE.Vector3(spawnPos.x + ox, 0, spawnPos.z + oz)
    );

    this.root.add(this.visualPivot);

    const variant: DuckVariant =
      preset.clave === 'koko_tormenta'
        ? 'koko_boss'
        : preset.clave === 'don_rodrigo'
          ? 'rodrigo'
          : preset.clave === 'becario_sin_pagar'
            ? 'becario'
            : archetype === 'boss'
              ? 'boss'
              : archetype === 'storm_guard'
                ? 'storm_guard'
                : archetype === 'merc'
                  ? 'merc'
                  : archetype === 'melee_scav'
                    ? 'melee'
                    : 'scav';

    const built = assets.buildDuckCharacter(variant);
    this.rig = built.rig;
    this.flashMaterials.push(...built.flashMaterials);
    this.visualPivot.add(built.group);

    // Grounded contact shadow disc (only Boss gets a subtle thin gold command marker)
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(this.radius + 0.08, 20),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    this.root.add(shadowDisc);

    if (this.isBoss) {
      const bossRing = new THREE.Mesh(
        new THREE.RingGeometry(this.radius + 0.06, this.radius + 0.13, 28),
        new THREE.MeshBasicMaterial({
          color: 0xeab308,
          transparent: true,
          opacity: 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      bossRing.rotation.x = -Math.PI / 2;
      bossRing.position.y = 0.032;
      this.root.add(bossRing);
    }

    this.weaponMount.position.set(this.isBoss ? 0.5 : 0.42, this.isBoss ? 0.82 : 0.66, 0.28);
    this.visualPivot.add(this.weaponMount);

    if (this.isMelee) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.14, 0.72),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 })
      );
      blade.position.set(0, 0.05, 0.34);
      this.weaponMount.add(blade);

      // Polish #12: Visible ground telegraph arc during melee wind-up
      this.meleeTelegraphRing = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 1.85, 20, 1, -Math.PI * 0.38, Math.PI * 0.76),
        new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      this.meleeTelegraphRing.rotation.x = -Math.PI / 2;
      this.meleeTelegraphRing.rotation.z = Math.PI / 2;
      this.meleeTelegraphRing.position.y = 0.06;
      this.meleeTelegraphRing.visible = false;
      this.visualPivot.add(this.meleeTelegraphRing);
    } else {
      const gunHeight =
        gun.modelKey === 'gun_glick'
          ? 0.22
          : gun.modelKey === 'gun_sv98'
            ? 0.38
            : gun.modelKey === 'gun_mp155'
              ? 0.3
              : 0.34;
      const gunMesh = assets.instantiateNormalized(gun.modelKey, gunHeight, {
        groundY: false,
        centerXZ: true,
      });
      gunMesh.position.set(0, 0, gun.modelKey === 'gun_glick' ? 0.16 : gun.modelKey === 'gun_sv98' ? 0.3 : 0.26);
      this.weaponMount.add(gunMesh);
    }

    this.muzzlePoint.position.set(0, 0.04, gun.modelKey === 'gun_glick' ? 0.52 : gun.modelKey === 'gun_sv98' ? 0.96 : 0.82);
    this.weaponMount.add(this.muzzlePoint);

    // Subtle sniper/marksman pre-shot telegraph laser beam
    const sightGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6);
    sightGeo.rotateX(Math.PI / 2);
    this.sniperSightLine = new THREE.Mesh(
      sightGeo,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3.2, 0.35, 0.25),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.sniperSightLine.visible = false;
    this.root.add(this.sniperSightLine);

    this.buildOverheadUI();
  }

  private buildOverheadUI(): void {
    const barW = this.isBoss ? 1.8 : 1.16;
    this.hpBarGroup.position.set(0, this.isBoss ? 2.38 : 1.92, 0);

    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(barW + 0.08, this.isBoss ? 0.2 : 0.14),
      new THREE.MeshBasicMaterial({ color: 0x111518, side: THREE.DoubleSide })
    );
    this.hpBarGroup.add(bg);

    this.hpFillMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(barW, this.isBoss ? 0.13 : 0.085),
      new THREE.MeshBasicMaterial({
        color: this.isBoss
          ? 0xfacc15
          : this.archetype === 'storm_guard'
            ? 0xa855f7
            : this.archetype === 'merc'
              ? 0xf97316
              : 0xef4444,
        side: THREE.DoubleSide,
      })
    );
    this.hpFillMesh.position.z = 0.005;
    this.hpBarGroup.add(this.hpFillMesh);

    this.alertMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    this.alertMesh.position.set(0, 0.28, 0);
    this.alertMesh.visible = false;
    this.hpBarGroup.add(this.alertMesh);

    this.alertRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.15, 0.21, 16),
      new THREE.MeshBasicMaterial({ color: 0xf97316, side: THREE.DoubleSide })
    );
    this.alertRingMesh.position.set(0, 0.28, 0);
    this.alertRingMesh.visible = false;
    this.hpBarGroup.add(this.alertRingMesh);

    this.reloadBadgeMesh = new THREE.Mesh(
      new THREE.BoxGeometry(barW * 0.55, 0.06, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    this.reloadBadgeMesh.position.set(0, -0.15, 0.01);
    this.reloadBadgeMesh.visible = false;
    this.hpBarGroup.add(this.reloadBadgeMesh);

    // Hide overhead HP bars on undamaged patrolling enemies for a clean, retail look
    this.hpBarGroup.visible = false;
    this.root.add(this.hpBarGroup);
  }

  /** Idea 21: Night patrol flashlight cone so patrols read clearly in the dark. */
  public setNightFlashlight(enabled: boolean): void {
    if (enabled && !this.nightLight) {
      this.nightLight = new THREE.SpotLight(0xffe7a8, 12, 16, Math.PI * 0.22, 0.5, 1.3);
      this.nightLight.position.set(0, 1.05, 0.35);
      this.nightLightTarget = new THREE.Object3D();
      this.nightLightTarget.position.set(0, 0.2, 10);
      this.lightRig.add(this.nightLight);
      this.lightRig.add(this.nightLightTarget);
      (this.root.parent ?? this.root).add(this.lightRig);
      this.syncLightRig();
      this.nightLight.target = this.nightLightTarget;

      const coneGeo = new THREE.CircleGeometry(10.5, 18, -Math.PI * 0.5 - 0.36, 0.72);
      coneGeo.rotateX(-Math.PI / 2);
      this.nightConeMesh = new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
        })
      );
      this.nightConeMesh.position.y = 0.06;
      this.visualPivot.add(this.nightConeMesh);
    }
    this.nightLightEnabled = enabled;
    if (this.nightLight) {
      this.nightLight.visible = enabled;
      this.updateNightLightIntensity();
    }
    if (this.nightConeMesh) this.nightConeMesh.visible = enabled && !this.isDead;
  }

  /** Idea 11: Real patrol reassignment triggered by intercepted enemy radio. */
  public reassignPatrol(absPoints: [number, number][]): void {
    if (this.isDead || absPoints.length === 0) return;
    this.patrolPoints = absPoints.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.patrolIndex = 0;
    this.patrolWaitTimer = 0;
  }

  /** Idea 9: Mark enemy via binoculars when player has line of sight. */
  public markByBinoculars(): void {
    if (this.isDead) return;
    this.markedTimer = 12.0;
    this.isMarkedLive = true;
    this.lastMarkedPos.copy(this.root.position);
  }

  public getHeadWorldCenter(): THREE.Vector3 {
    return new THREE.Vector3(
      this.root.position.x,
      this.root.position.y + (this.isBoss ? 1.48 : 1.2),
      this.root.position.z
    );
  }

  public getBodyWorldCenter(): THREE.Vector3 {
    return new THREE.Vector3(
      this.root.position.x,
      this.root.position.y + (this.isBoss ? 0.9 : 0.72),
      this.root.position.z
    );
  }

  /**
   * Unified hearing system used by gunshots, footsteps, Archive Window break (Idea 2),
   * Shift Bell, Vaulting (Idea 14), Escort noise (Idea 4), and Decoys (Idea 13).
   * Returns true if this patrol actually heard the event!
   */
  public notifySoundHeard(
    sourcePos: THREE.Vector3,
    soundRange: number,
    options?: { investigateOnly?: boolean; barkText?: string }
  ): boolean {
    if (this.isDead) return false;
    const dist = this.root.position.distanceTo(sourcePos);
    const effectiveRange = soundRange * Math.max(0.65, this.preset.oido * 0.5);
    if (dist > effectiveRange) return false;

    this.lastKnownPlayerPos.copy(sourcePos);
    if (this.state === 'patrol' || this.state === 'investigate') {
      if (options?.investigateOnly) {
        this.state = 'investigate';
        this.investigateTarget.copy(sourcePos);
        this.investigatePauseTimer = 0;
        this.investigateLabel = options.barkText ?? '¿Qué fue ese ruido?';
      } else {
        this.state = 'alert';
        this.reactionTimer = this.preset.reaccion * 0.7;
      }
    }
    return true;
  }

  public getBossPhaseInfo(): BossPhaseConfig | null {
    return this.bossPhases?.currentPhase ?? null;
  }

  public applyBurn(durationSec: number, dps: number, attackerPos: THREE.Vector3): void {
    if (this.isDead) return;
    this.burnTimer = Math.max(this.burnTimer, durationSec);
    this.burnDps = Math.max(this.burnDps, dps);
    this.lastKnownPlayerPos.copy(attackerPos);
    if (this.state === 'patrol' || this.state === 'alert' || this.state === 'investigate') {
      this.state = 'combat';
      this.reactionTimer = 0;
    }
  }

  public applyBleed(durationSec: number, dps: number, attackerPos: THREE.Vector3): void {
    if (this.isDead) return;
    this.bleedDoTTimer = Math.max(this.bleedDoTTimer, durationSec);
    this.bleedDps = Math.max(this.bleedDps, dps);
    this.lastKnownPlayerPos.copy(attackerPos);
  }

  private refreshHpBarVisual(): void {
    const barHalf = (this.isBoss ? 1.8 : 1.16) * 0.5;
    const ratio = Math.max(0, this.health / this.maxHealth);
    this.hpFillMesh.scale.x = Math.max(0.001, ratio);
    this.hpFillMesh.position.x = -(1 - ratio) * barHalf;
    if (this.health > 0) this.hpBarGroup.visible = true;
  }

  private markAsDead(): void {
    this.isDead = true;
    this.state = 'dead';
    this.markedTimer = 0;
    this.isMarkedLive = false;
    this.burnTimer = 0;
    this.bleedDoTTimer = 0;
    this.hpBarGroup.visible = false;
    this.sniperSightLine.visible = false;
    // Dim instead of hiding: a light-count change recompiles every lit shader (~300 ms freeze per kill)
    if (this.nightLight) this.nightLight.intensity = 0;
    if (this.nightConeMesh) this.nightConeMesh.visible = false;
    this.visualPivot.rotation.x = -Math.PI * 0.48;
    this.visualPivot.position.y = 0.25;
    this.audio.play('duck_death', this.isBoss ? 0.72 : 0.45, 0.12);
  }

  public applyDamage(
    amount: number,
    attackerPos: THREE.Vector3,
    options?: { knockbackDir?: THREE.Vector3; knockbackForce?: number; isCrit?: boolean; armorPiercing?: number }
  ): boolean {
    if (this.isDead) return false;
    this.lastDamagedByBurn = false;
    this.health = Math.max(0, this.health - amount);
    this.hitFlashTimer = 0.14;
    this.hitFlinch = Math.min(1, this.hitFlinch + (options?.isCrit ? 0.95 : 0.68));
    this.staggerTimer = Math.max(this.staggerTimer, options?.isCrit ? 0.24 : 0.12);
    this.lastKnownPlayerPos.copy(attackerPos);

    // Physical knockback impulse scaled down for heavy bosses
    const kbForce = (options?.knockbackForce ?? (options?.isCrit ? 4.2 : 2.5)) * (this.isBoss ? 0.45 : 1);
    if (options?.knockbackDir) {
      this.knockbackVel.addScaledVector(options.knockbackDir, kbForce);
    } else {
      const away = this._toTarget.subVectors(this.root.position, attackerPos).setY(0);
      if (away.lengthSq() > 0.001) {
        away.normalize();
        this.knockbackVel.addScaledVector(away, kbForce);
      }
    }

    // Gradual armor chipping on sustained fire / AP hits
    const chip = 0.12 + (options?.armorPiercing ?? 0) * 0.06;
    if (options?.isCrit && this.headArmor > 0) {
      this.headArmor = Math.max(0, this.headArmor - chip);
    } else if (this.bodyArmor > 0) {
      this.bodyArmor = Math.max(0, this.bodyArmor - chip);
    }

    if (this.state === 'patrol' || this.state === 'alert' || this.state === 'investigate') {
      this.state = 'combat';
      this.reactionTimer = 0;
      this.justAlertedPos = attackerPos.clone();
    }

    this.refreshHpBarVisual();

    if (this.health <= 0) {
      this.markAsDead();
      return true;
    }
    return false;
  }

  public consumeJustAlertedPos(): THREE.Vector3 | null {
    const p = this.justAlertedPos;
    this.justAlertedPos = null;
    return p;
  }

  public setSpotted(visible: boolean, dt: number): void {
    if (this.isDead) {
      this.root.visible = true;
      return;
    }
    const show = visible || (this.markedTimer > 0 && this.isMarkedLive);
    const target = show ? 1 : 0;
    this.spottedAlpha += (target - this.spottedAlpha) * Math.min(1, dt * 14);
    this.root.visible = this.spottedAlpha > 0.14;
    if (this.nightLight) {
      this.syncLightRig();
      this.updateNightLightIntensity();
    }
  }

  private syncLightRig(): void {
    this.lightRig.position.copy(this.root.position);
    this.lightRig.rotation.y = this.visualPivot.rotation.y + this.rig.headGroup.rotation.y;
    if (this.nightConeMesh) {
      this.nightConeMesh.rotation.y = this.rig.headGroup.rotation.y;
    }
  }

  private updateNightLightIntensity(): void {
    if (!this.nightLight) return;
    this.nightLight.intensity = this.nightLightEnabled && !this.isDead && this.root.visible ? 12 : 0;
  }

  /** Removes scene objects that live outside `root` (call when despawning the enemy). */
  public detachFromScene(): void {
    this.lightRig.removeFromParent();
  }

  public forceAlertTo(pos: THREE.Vector3): void {
    if (this.isDead) return;
    this.lastKnownPlayerPos.copy(pos);
    if (this.state === 'patrol' || this.state === 'investigate') {
      this.state = 'combat';
      this.reactionTimer = 0;
    }
  }

  /**
   * Context-based obstacle & teammate avoidance steering.
   * Evaluates 9 candidate directions around `desiredDir` using short/medium LOS feelers,
   * ground elevation continuity, and directional hysteresis so ducks round corners smoothly
   * instead of walking face-first into walls.
   */
  private computeSteeredDirection(
    desiredDir: THREE.Vector3,
    world: IRaidWorld,
    allies?: EnemyDuck[]
  ): THREE.Vector3 {
    const baseLenSq = desiredDir.x * desiredDir.x + desiredDir.z * desiredDir.z;
    if (baseLenSq < 1e-4) return this._steeredDir.set(0, 0, 0);

    const dx0 = desiredDir.x;
    const dz0 = desiredDir.z;
    const curY = this.root.position.y;
    const eyeY = curY + 0.85;
    this._probeFrom.set(this.root.position.x, eyeY, this.root.position.z);

    const b = this.steerSideBias;
    const angles = [0, 0.48 * b, -0.48 * b, 0.96 * b, -0.96 * b, 1.48 * b, -1.48 * b, 2.2 * b, -2.2 * b];

    let bestScore = -Infinity;
    let bestX = dx0;
    let bestZ = dz0;
    const limit = world.arenaHalfSize - 1.2;

    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const cx = dx0 * cos - dz0 * sin;
      const cz = dx0 * sin + dz0 * cos;

      const nearX = this.root.position.x + cx * 1.65;
      const nearZ = this.root.position.z + cz * 1.65;
      const farX = this.root.position.x + cx * 3.1;
      const farZ = this.root.position.z + cz * 3.1;

      if (Math.abs(nearX) > limit || Math.abs(nearZ) > limit) continue;

      const nearGroundY = world.getGroundHeight(nearX, nearZ);
      if (Math.abs(nearGroundY - curY) > 0.85) continue;
      if (world.isSwimmableWater?.(nearX, nearZ)) continue;

      this._probeTo.set(nearX, nearGroundY + 0.85, nearZ);
      if (world.segmentHitsObstacle(this._probeFrom, this._probeTo) !== null) continue;

      this._probeTo.set(farX, world.getGroundHeight(farX, farZ) + 0.85, farZ);
      const farBlocked = world.segmentHitsObstacle(this._probeFrom, this._probeTo) !== null;

      let score = (cx * dx0 + cz * dz0) * 1.5;
      score += farBlocked ? -0.45 : 0.6;
      if (a * b > 0) score += 0.14;

      if (allies) {
        for (const ally of allies) {
          if (ally === this || ally.isDead) continue;
          const ax = ally.root.position.x - nearX;
          const az = ally.root.position.z - nearZ;
          const dSq = ax * ax + az * az;
          if (dSq < 2.2) score -= (2.2 - dSq) * 0.45;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestX = cx;
        bestZ = cz;
      }
    }

    if (bestScore === -Infinity) {
      bestX = -dz0 * b;
      bestZ = dx0 * b;
    }

    return this._steeredDir.set(bestX, 0, bestZ).normalize();
  }

  /** Resolves desired XZ direction toward `targetPos`, preferring A* waypoints around walls/water. */
  private resolvePathDirection(
    targetPos: THREE.Vector3,
    world: IRaidWorld,
    navGrid?: RaidNavGrid
  ): THREE.Vector3 {
    const dx = targetPos.x - this.root.position.x;
    const dz = targetPos.z - this.root.position.z;
    const straightDist = Math.hypot(dx, dz);
    if (straightDist < 0.05) return this._toTarget.set(0, 0, 0);

    if (navGrid) {
      this._probeFrom.set(this.root.position.x, this.root.position.y + 0.85, this.root.position.z);
      this._probeTo.set(targetPos.x, targetPos.y + 0.85, targetPos.z);
      const midX = (this.root.position.x + targetPos.x) * 0.5;
      const midZ = (this.root.position.z + targetPos.z) * 0.5;
      const directClear =
        straightDist <= 5.0 &&
        !world.isSwimmableWater?.(midX, midZ) &&
        world.segmentHitsObstacle(this._probeFrom, this._probeTo) === null;

      if (!directClear) {
        if (this.navPath.length === 0 || this.navPathTimer <= 0) {
          this.navPath = navGrid.findPath(this.root.position, targetPos);
          this.navPathTimer = 0.55;
        }
        while (
          this.navPath.length > 0 &&
          Math.hypot(this.navPath[0].x - this.root.position.x, this.navPath[0].z - this.root.position.z) < 1.35
        ) {
          this.navPath.shift();
        }
        if (this.navPath.length > 0) {
          const wp = this.navPath[0];
          this._toTarget.subVectors(wp, this.root.position);
          this._toTarget.y = 0;
          if (this._toTarget.lengthSq() > 1e-4) return this._toTarget.normalize();
        }
      } else {
        this.navPath = [];
      }
    }

    return this._toTarget.set(dx / straightDist, 0, dz / straightDist);
  }

  /** Finds a nearby obstacle point on the side opposite to `threatPos` for tactical reload/heal cover. */
  private findCoverSpot(threatPos: THREE.Vector3, world: IRaidWorld): THREE.Vector3 | null {
    const px = this.root.position.x;
    const pz = this.root.position.z;
    let bestScore = Infinity;
    let bestSpot: THREE.Vector3 | null = null;

    for (const box of world.obstacles) {
      if (box.active === false || !box.blocksBullets || box.height < 0.75) continue;
      const cx = (box.minX + box.maxX) * 0.5;
      const cz = (box.minZ + box.maxZ) * 0.5;
      const dToBox = Math.hypot(cx - px, cz - pz);
      if (dToBox > 8.5 || dToBox < 0.8) continue;

      const awayX = cx - threatPos.x;
      const awayZ = cz - threatPos.z;
      const awayLen = Math.hypot(awayX, awayZ);
      if (awayLen < 0.5) continue;
      const nx = awayX / awayLen;
      const nz = awayZ / awayLen;

      const halfW = (box.maxX - box.minX) * 0.5;
      const halfD = (box.maxZ - box.minZ) * 0.5;
      const spotX = cx + nx * (halfW + this.radius + 0.55);
      const spotZ = cz + nz * (halfD + this.radius + 0.55);
      if (Math.abs(spotX) > world.arenaHalfSize - 1 || Math.abs(spotZ) > world.arenaHalfSize - 1) continue;
      const spotY = world.getGroundHeight(spotX, spotZ);
      if (Math.abs(spotY - this.root.position.y) > 0.75) continue;

      const cand = new THREE.Vector3(spotX, spotY, spotZ);
      if (world.isPositionSafe && !world.isPositionSafe(cand)) continue;
      const threatEye = new THREE.Vector3(threatPos.x, threatPos.y + 0.95, threatPos.z);
      const spotEye = new THREE.Vector3(spotX, spotY + 0.85, spotZ);
      if (world.hasLineOfSight(threatEye, spotEye)) continue;

      const travelDist = Math.hypot(spotX - px, spotZ - pz);
      if (travelDist < bestScore) {
        bestScore = travelDist;
        bestSpot = cand;
      }
    }
    return bestSpot;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerAlive: boolean,
    playerCrouching: boolean,
    world: IRaidWorld,
    camera: THREE.Camera,
    playerSwimming = false,
    allies?: EnemyDuck[],
    navGrid?: RaidNavGrid
  ): {
    shot: EnemyShotRequest | null;
    meleeHit: EnemyMeleeHit | null;
    grenadeTarget: THREE.Vector3 | null;
    bark: string | null;
    emittedFootstep: boolean;
    bossPhaseChanged?: BossPhaseConfig | null;
    burnOrBleedKilled?: boolean;
  } {
    this.animElapsed += dt;
    this.hpBarGroup.quaternion.copy(camera.quaternion);
    if (this.hitFlinch > 0) this.hitFlinch = Math.max(0, this.hitFlinch - dt * 5.2);
    if (this.recoilKick > 0) this.recoilKick = Math.max(0, this.recoilKick - dt * 6.5);
    if (this.staggerTimer > 0) this.staggerTimer = Math.max(0, this.staggerTimer - dt);
    if (this.steerBiasTimer > 0) this.steerBiasTimer = Math.max(0, this.steerBiasTimer - dt);
    if (this.navPathTimer > 0) this.navPathTimer = Math.max(0, this.navPathTimer - dt);

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const intensity = this.hitFlashTimer > 0 ? 0.65 : 0;
      for (const m of this.flashMaterials) {
        m.emissive.setRGB(intensity, 0.08 * intensity, 0);
      }
    } else if (this.burnTimer > 0) {
      const thermalGlow = 0.28 + 0.14 * Math.sin(this.animElapsed * 18);
      for (const m of this.flashMaterials) {
        m.emissive.setRGB(thermalGlow, thermalGlow * 0.35, 0);
      }
    } else {
      for (const m of this.flashMaterials) {
        if (m.emissive.r !== 0 || m.emissive.g !== 0 || m.emissive.b !== 0) {
          m.emissive.setRGB(0, 0, 0);
        }
      }
    }

    if (this.isDead) {
      this.sniperSightLine.visible = false;
      animateDuckRig(this.rig, {
        dt,
        elapsed: this.animElapsed,
        vx: 0,
        vz: 0,
        facingYaw: this.visualPivot.rotation.y,
        walkPhase: this.walkCycle,
        isDead: true,
      });
      return { shot: null, meleeHit: null, grenadeTarget: null, bark: null, emittedFootstep: false };
    }

    let burnOrBleedKilled = false;
    if (this.burnTimer > 0 || this.bleedDoTTimer > 0) {
      this.dotAccum += dt;
      if (this.burnTimer > 0) this.burnTimer = Math.max(0, this.burnTimer - dt);
      if (this.bleedDoTTimer > 0) this.bleedDoTTimer = Math.max(0, this.bleedDoTTimer - dt);
      if (this.dotAccum >= 0.45) {
        const stepDmg =
          ((this.burnTimer > 0 ? this.burnDps : 0) + (this.bleedDoTTimer > 0 ? this.bleedDps : 0)) *
          this.dotAccum;
        this.dotAccum = 0;
        if (stepDmg > 0) {
          this.lastDamagedByBurn = this.burnTimer > 0;
          this.health = Math.max(0, this.health - stepDmg);
          this.refreshHpBarVisual();
          if (this.health <= 0) {
            this.markAsDead();
            burnOrBleedKilled = true;
            return {
              shot: null,
              meleeHit: null,
              grenadeTarget: null,
              bark: null,
              emittedFootstep: false,
              burnOrBleedKilled: true,
            };
          }
        }
      }
    }

    let bossPhaseChanged: BossPhaseConfig | null = null;
    const bossPhase = this.bossPhases
      ? (() => {
          const ev = this.bossPhases.evaluateHealthRatio(this.health / Math.max(1, this.maxHealth));
          if (ev.changed) {
            bossPhaseChanged = ev.phase;
            if (ev.phase.armorBoostOnEnter) {
              this.bodyArmor += ev.phase.armorBoostOnEnter;
              this.headArmor += ev.phase.armorBoostOnEnter * 0.6;
            }
          }
          return ev.phase;
        })()
      : null;

    if (this.shootCooldown > 0) this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.grenadeCooldown > 0) this.grenadeCooldown = Math.max(0, this.grenadeCooldown - dt);
    if (this.barkCooldown > 0) this.barkCooldown = Math.max(0, this.barkCooldown - dt);

    let bark: string | null = null;
    let grenadeTarget: THREE.Vector3 | null = null;
    let emittedFootstep = false;

    const tryBark = (msg: string, cd = 5.5) => {
      if (this.barkCooldown <= 0) {
        bark = msg;
        this.barkCooldown = cd;
      }
    };

    const pickBark = (pool: string[]): string => pool[Math.floor(Math.random() * pool.length)];
    const spotBarks =
      this.preset.clave === 'don_rodrigo'
        ? [
            '¡BANEO PREVENTIVO EN CURSO, SUBNORMAL!',
            '¡SIN EL MODELO 303-Z TE METO PLOMO POR LOS MÓVILES!',
            '¡CERRAD EL HILO Y QUEMAD LOS CONTRATOS!',
          ]
        : this.preset.clave === 'becario_sin_pagar'
          ? [
              '¡ME PAGAN EN VISIBILIDAD Y TENGO ARMAS, QUIETO!',
              '¡SI TE DEJO PASAR ME COBRAN EL CAFÉ DE MÁQUINA!',
              '¡NI ESTOY DADO DE ALTA Y YA DISPARANDO!',
            ]
          : this.isBoss
            ? ['¡NADIE TOCA MI ALMACÉN DE CHANCHULLOS!', '¡O PAGAS LA DERRAMA O TE COSO EL CULO!']
            : this.isMelee
              ? ['¡VEN PACÁ QUE TE EXPLICO EL FINIQUITO A NAVAJAZOS!', '¡CHORIZO TÁCTICO EN CAMINO!']
              : [
                  '¡OTRO PATO SIN PAPELES! ¡MATADLO!',
                  '¡TEMA SERIO! ¡ABRID FUEGO ANTES DE QUE HABLE DE SINDICATOS!',
                  '¡QUE VIENE EL QUE NO PAGA EL WIFI!',
                  '¡A 120 POR LA ROTONDA NO PASAS, PRINGAO!',
                ];
    const combatBarks =
      this.preset.clave === 'don_rodrigo'
        ? ['¡REPORTADO POR POBRE!', '¡MIS SALCOINS SON SAGRADOSSSS!', '¡A LLORAR A TU CASA DE ALQUILER!']
        : this.preset.clave === 'becario_sin_pagar'
          ? ['¡A LAS 18:01 SUELTO EL FUSIL Y ME PIRO!', '¡SOY FALSO AUTÓNOMO, NO ME DISPARES EN EL BAZO!']
          : this.isMelee
            ? ['¡QUE TE HAGO EL TEST DE ANTÍGENOS CON EL CUCHILLO!', '¡TOMA REFORMA LABORAL!']
            : ['¡LLEVA CHALECO, TIRADLE A LOS HUEVOS!', '¡PÍDELE EL NIF AL CADÁVER!', '¡TRAGA PLOMO SIN CONVENIO!'];

    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) this.magAmmo = this.gun.capacity;
    }
    this.reloadBadgeMesh.visible = this.reloadTimer > 0 || this.healTimer > 0;
    if (this.reloadBadgeMesh.visible) {
      this.reloadBadgeMesh.scale.x = 0.65 + 0.35 * Math.sin(this.animElapsed * 10);
    }

    if (this.healTimer > 0) {
      this.healTimer -= dt;
      if (this.healTimer <= 0) {
        const healAmt = this.isBoss ? 42 : 24;
        this.health = Math.min(this.maxHealth, this.health + healAmt);
        const barHalf = (this.isBoss ? 1.8 : 1.16) * 0.5;
        const ratio = Math.max(0, this.health / this.maxHealth);
        this.hpFillMesh.scale.x = Math.max(0.001, ratio);
        this.hpFillMesh.position.x = -(1 - ratio) * barHalf;
        this.audio.play('use_bandage', 0.35, 0.1);
      }
    }

    this._toPlayer.subVectors(playerPos, this.root.position);
    this._toPlayer.y = 0;
    const distToPlayer = this._toPlayer.length();

    let seesPlayer = false;
    const baseViewDist = this.isBoss ? Math.max(20, this.preset.vista_dist) : this.preset.vista_dist;
    const stealthMult = playerSwimming ? 0.52 : playerCrouching && this.state !== 'combat' ? 0.68 : 1.0;
    const viewDist = baseViewDist * stealthMult;
    this._forward.set(Math.sin(this.visualPivot.rotation.y), 0, Math.cos(this.visualPivot.rotation.y));

    if (playerAlive && distToPlayer <= viewDist) {
      if (distToPlayer > 0.0001) this._dirToPlayer.copy(this._toPlayer).divideScalar(distToPlayer);
      else this._dirToPlayer.set(0, 0, 1);

      const angleDeg = THREE.MathUtils.radToDeg(
        Math.acos(THREE.MathUtils.clamp(this._forward.dot(this._dirToPlayer), -1, 1))
      );
      const closeRadius = playerSwimming ? 2.4 : playerCrouching ? 3.1 : 5.5;
      const inCone = this.state === 'combat' || angleDeg <= this.preset.vista_angulo * 0.65 || distToPlayer < closeRadius;
      if (inCone) {
        this._eyeFrom.set(this.root.position.x, this.root.position.y + 1.0, this.root.position.z);
        this._eyeTo.set(playerPos.x, playerPos.y + 1.0, playerPos.z);
        seesPlayer = world.hasLineOfSight(this._eyeFrom, this._eyeTo);
      }
    } else if (distToPlayer > 0.0001) {
      this._dirToPlayer.copy(this._toPlayer).divideScalar(distToPlayer);
    }

    if (seesPlayer) {
      if (!this.hasTrackedAim) {
        this.trackedAimPos.copy(playerPos);
        this.hasTrackedAim = true;
      } else {
        const trackSpeed = this.isBoss ? 7.6 : this.archetype === 'merc' ? 6.2 : 4.8;
        this.trackedAimPos.lerp(playerPos, 1 - Math.exp(-trackSpeed * dt));
      }
    } else {
      this.hasTrackedAim = false;
    }

    const baseSpeed =
      (this.isMelee ? 4.4 : this.isBoss ? 3.55 : 3.15) *
      this.preset.velocidad *
      (bossPhase?.speedMult ?? 1);
    const moveSpeed = baseSpeed * (this.staggerTimer > 0 ? 0.38 : 1);
    const desiredDir = this._moveVec.set(0, 0, 0);
    let desiredSpeed = 0;
    let lookTarget: THREE.Vector3 | null = null;
    let idleScanYaw = 0;
    let shot: EnemyShotRequest | null = null;
    let meleeHit: EnemyMeleeHit | null = null;
    this.isCrouchingBehindCover = false;
    this.sniperSightLine.visible = false;

    this.alertMesh.visible = this.state === 'alert' || this.state === 'investigate';
    if (this.alertMesh.visible) {
      const isAlert = this.state === 'alert';
      (this.alertMesh.material as THREE.MeshBasicMaterial).color.setHex(
        isAlert ? 0xf97316 : 0x38bdf8
      );
      if (this.colorblindMarkers) {
        // Shape + motion distinction for colorblind accessibility (! vertical diamond vs ? flat beacon)
        this.alertMesh.scale.set(isAlert ? 0.85 : 1.25, isAlert ? 1.9 : 0.68, isAlert ? 0.85 : 1.25);
        this.alertRingMesh.visible = isAlert;
        this.alertRingMesh.scale.setScalar(0.95 + 0.16 * Math.sin(this.animElapsed * 11));
      } else {
        this.alertMesh.scale.setScalar(1);
        this.alertRingMesh.visible = false;
      }
      this.alertMesh.rotation.y += dt * (isAlert ? 5.6 : 2.6);
    } else {
      this.alertRingMesh.visible = false;
    }

    if (bossPhaseChanged) {
      bark = bossPhaseChanged.enterBark;
      this.barkCooldown = 4.5;
      this.audio.play('quack', 0.68, 0.04);
    }

    if (this.state === 'patrol') {
      if (seesPlayer) {
        this.state = 'alert';
        this.reactionTimer =
          this.preset.reaccion * this.difficultyReactionMult * (playerCrouching ? 1.32 : 1);
        this.lastKnownPlayerPos.copy(playerPos);
        this.justAlertedPos = playerPos.clone();
        tryBark(pickBark(spotBarks));
      } else if (this.patrolPoints.length > 0) {
        const wp = this.patrolPoints[this.patrolIndex];
        this._toTarget.subVectors(wp, this.root.position);
        this._toTarget.y = 0;
        if (this._toTarget.length() < 0.95) {
          this.patrolWaitTimer += dt;
          idleScanYaw = Math.sin(this.patrolWaitTimer * 1.9) * 0.45;
          if (this.patrolWaitTimer >= 1.9) {
            this.patrolWaitTimer = 0;
            this.patrolIndex = (this.patrolIndex + 1) % this.patrolPoints.length;
          }
        } else {
          desiredDir.copy(this.resolvePathDirection(wp, world, navGrid));
          desiredSpeed = moveSpeed * 0.6;
          lookTarget = wp;
        }
      }
    } else if (this.state === 'investigate') {
      if (seesPlayer) {
        this.state = 'alert';
        this.reactionTimer = this.preset.reaccion * 0.65;
        this.lastKnownPlayerPos.copy(playerPos);
        this.justAlertedPos = playerPos.clone();
        tryBark('¡Ahí estás!');
      } else {
        this._toTarget.subVectors(this.investigateTarget, this.root.position);
        this._toTarget.y = 0;
        if (this._toTarget.length() > 1.75) {
          if (this.investigateLabel) {
            tryBark(this.investigateLabel, 4.5);
            this.investigateLabel = null;
          }
          desiredDir.copy(this.resolvePathDirection(this.investigateTarget, world, navGrid));
          desiredSpeed = moveSpeed * 0.78;
          lookTarget = this.investigateTarget;
        } else {
          lookTarget = this.investigateTarget;
          this.investigatePauseTimer += dt;
          idleScanYaw = Math.sin(this.investigatePauseTimer * 2.4) * 0.56;
          if (this.investigatePauseTimer >= 3.8) {
            this.investigatePauseTimer = 0;
            this.state = 'patrol';
            tryBark('Falsa alarma… vuelvo a mi ruta.', 5.0);
          }
        }
      }
    } else if (this.state === 'alert') {
      lookTarget = seesPlayer ? this.trackedAimPos : this.lastKnownPlayerPos;
      if (seesPlayer) this.lastKnownPlayerPos.copy(playerPos);
      this.reactionTimer -= dt;
      if (this.reactionTimer <= 0) {
        this.state = 'combat';
        tryBark(pickBark(combatBarks));
      }
    } else if (this.state === 'combat') {
      if (!playerAlive) {
        this.state = 'patrol';
      } else if (this.healTimer > 0 || (this.reloadTimer > 0 && !this.isMelee)) {
        const coverSpot = this.findCoverSpot(playerPos, world);
        if (coverSpot) {
          const toCover = this._toTarget.subVectors(coverSpot, this.root.position).setY(0);
          if (toCover.length() > 0.65) {
            toCover.normalize();
            desiredDir.copy(toCover);
            desiredSpeed = moveSpeed * 1.08;
          } else {
            this.isCrouchingBehindCover = true;
          }
        } else if (distToPlayer > 0.0001) {
          desiredDir.copy(this._toPlayer).divideScalar(distToPlayer).multiplyScalar(-1);
          desiredSpeed = moveSpeed * 0.68;
        }
        lookTarget = seesPlayer ? this.trackedAimPos : this.lastKnownPlayerPos;
      } else if (this.healCharges > 0 && this.health / this.maxHealth < 0.44 && distToPlayer > 4.5) {
        this.healCharges--;
        this.healTimer = 1.85;
        tryBark('¡Me pongo un ibuprofeno de 600, cubridme!', 3.2);
      } else if (seesPlayer) {
        this.lastKnownPlayerPos.copy(playerPos);
        lookTarget = this.trackedAimPos;
        const dir = this._dirToPlayer;

        if (
          (this.isBoss || this.archetype === 'merc') &&
          this.grenadeCooldown <= 0 &&
          distToPlayer >= 5.5 &&
          distToPlayer <= 13.5
        ) {
          this.grenadeCooldown = (this.isBoss ? 8.5 : 12.5) * (bossPhase?.grenadeCooldownMult ?? 1);
          grenadeTarget = playerPos.clone().add(
            new THREE.Vector3((Math.random() - 0.5) * 1.6, 0, (Math.random() - 0.5) * 1.6)
          );
          tryBark('¡GRANADA VA!', 2.5);
        }

        if (this.isMelee) {
          if (this.meleeRecoveryTimer > 0) {
            this.meleeRecoveryTimer = Math.max(0, this.meleeRecoveryTimer - dt);
            if (this.meleeTelegraphRing) this.meleeTelegraphRing.visible = false;
          } else if (this.meleeWindupTimer > 0) {
            this.meleeWindupTimer -= dt;
            this.weaponMount.rotation.x = -0.95;
            if (this.meleeTelegraphRing) {
              this.meleeTelegraphRing.visible = true;
              const s = 0.8 + (1 - Math.max(0, this.meleeWindupTimer) / 0.42) * 0.28;
              this.meleeTelegraphRing.scale.setScalar(s);
            }
            if (this.meleeWindupTimer <= 0) {
              if (this.meleeTelegraphRing) this.meleeTelegraphRing.visible = false;
              this.weaponMount.rotation.x = 1.05;
              this.audio.play('melee_slash', 0.48 * this.distanceVolume(distToPlayer), 0.14);
              if (distToPlayer <= 2.05) {
                meleeHit = { damage: 16, bleedChance: 0.35 };
                this.meleeCooldown = 1.1;
              } else {
                this.meleeRecoveryTimer = 0.68;
                this.meleeCooldown = 0.9;
              }
            }
          } else {
            if (this.meleeTelegraphRing) this.meleeTelegraphRing.visible = false;
            if (distToPlayer > 1.45) {
              const weave = distToPlayer > 3.2 ? Math.sin(this.animElapsed * 3.8 + this.weaveSeed) * 0.52 : 0;
              this._perp.set(-dir.z * weave, 0, dir.x * weave);
              desiredDir.copy(dir).add(this._perp).normalize();
              desiredSpeed = moveSpeed;
            }
            if (distToPlayer <= 2.05 && this.meleeCooldown <= 0) {
              this.meleeWindupTimer = 0.42;
              tryBark('¡CUIDADO!', 2.2);
            }
          }
        } else {
          const preferredDist =
            this.gun.modelKey === 'gun_sv98'
              ? 16.5
              : this.gun.modelKey === 'gun_mp155'
                ? 6.2
                : this.gun.modelKey === 'gun_m14'
                  ? 13.5
                  : this.isBoss
                    ? 10.5
                    : 9.0;

          this.strafeTimer -= dt;
          if (this.strafeTimer <= 0) {
            this.strafeTimer = 1.15 + Math.random() * 1.4;
            this.strafeSign *= -1;
          }
          this._perp.set(-dir.z * this.strafeSign, 0, dir.x * this.strafeSign);

          this._probeFrom.set(this.root.position.x, this.root.position.y + 0.9, this.root.position.z);
          this._probeTo.copy(this._probeFrom).addScaledVector(this._perp, 1.8);
          if (world.segmentHitsObstacle(this._probeFrom, this._probeTo) !== null) {
            this.strafeSign *= -1;
            this._perp.negate();
          }

          if (this.isBoss && this.dashCooldown <= 0 && distToPlayer < 12) {
            this.dashCooldown = 4.2 * (bossPhase?.dashCooldownMult ?? 1);
            this.dashTimer = 0.32;
            this.audio.play('dash', 0.45 * this.distanceVolume(distToPlayer), 0.08);
            tryBark('¡Flanqueando!', 4);
          }
          let dashMult = 1;
          if (this.dashTimer > 0) {
            this.dashTimer = Math.max(0, this.dashTimer - dt);
            dashMult = 2.55;
          }

          if (distToPlayer > preferredDist + 2) {
            desiredDir.copy(dir).multiplyScalar(0.9).addScaledVector(this._perp, 0.35 * dashMult).normalize();
            desiredSpeed = moveSpeed * 0.96;
          } else if (distToPlayer < preferredDist - 2.4) {
            desiredDir.copy(dir).multiplyScalar(-0.55).addScaledVector(this._perp, 0.65 * dashMult).normalize();
            desiredSpeed = moveSpeed * 0.85;
          } else {
            desiredDir.copy(this._perp);
            desiredSpeed = moveSpeed * 0.68 * dashMult;
          }

          const toAim = this._toTarget.subVectors(this.trackedAimPos, this.root.position).setY(0);
          const aimDist = toAim.length();
          const aimDir = aimDist > 0.01 ? toAim.divideScalar(aimDist) : dir;
          const facingDot = this._forward.dot(aimDir);

          const showPreTelegraph =
            (this.archetype === 'merc' || this.archetype === 'storm_guard' || this.isBoss) &&
            this.burstRemaining === 0 &&
            this.shootCooldown > 0 &&
            this.shootCooldown <= 0.42 &&
            this.magAmmo > 0 &&
            facingDot > 0.88;
          if (showPreTelegraph && distToPlayer <= this.gun.bulletDistance * 0.95) {
            const muzzle = new THREE.Vector3();
            this.muzzlePoint.getWorldPosition(muzzle);
            const targetEye = new THREE.Vector3(this.trackedAimPos.x, playerPos.y + 0.95, this.trackedAimPos.z);
            const wallHit = world.segmentHitsObstacle(muzzle, targetEye);
            const endPt = wallHit ?? targetEye;
            const len = Math.max(0.1, muzzle.distanceTo(endPt));
            this.sniperSightLine.visible = true;
            this.sniperSightLine.position.copy(muzzle).lerp(endPt, 0.5);
            this.sniperSightLine.scale.set(1, 1, len);
            this.sniperSightLine.lookAt(endPt);
          }

          if (this.reloadTimer <= 0 && this.staggerTimer <= 0 && facingDot >= 0.88) {
            if (this.burstRemaining > 0) {
              this.burstDelay -= dt;
              if (this.burstDelay <= 0) {
                const prevMag = this.magAmmo;
                shot = this.tryCreateShot(aimDir, distToPlayer, world, playerPos.y + 0.95);
                if (prevMag > 0 && this.magAmmo === 0) {
                  tryBark('¡Recargando!', 4);
                }
                this.burstRemaining--;
                this.burstDelay =
                  this.isBoss
                    ? 0.11
                    : this.gun.modelKey === 'gun_rotomartillo'
                      ? 0.09
                      : this.gun.modelKey === 'gun_ak47' || this.gun.modelKey === 'gun_aug'
                        ? 0.15
                        : 0.25;
              }
            } else if (this.shootCooldown <= 0 && distToPlayer <= this.gun.bulletDistance * 0.95) {
              this.burstRemaining = bossPhase
                ? bossPhase.burstCount
                : this.gun.modelKey === 'gun_mp155' || this.gun.modelKey === 'gun_m14' || this.gun.modelKey === 'gun_sv98'
                  ? 1
                  : this.gun.modelKey === 'gun_rotomartillo'
                    ? 4
                    : this.gun.modelKey === 'gun_ak47' || this.gun.modelKey === 'gun_aug'
                      ? 3
                      : 2;
              this.burstDelay = 0;
              this.shootCooldown =
                ((this.isBoss ? 0.85 : 1.05) + this.preset.reaccion * 0.85 * this.difficultyReactionMult + Math.random() * 0.45) *
                (bossPhase?.shootCooldownMult ?? 1);
            }
          }
        }
      } else {
        this._toTarget.subVectors(this.lastKnownPlayerPos, this.root.position);
        this._toTarget.y = 0;
        if (this._toTarget.length() > 1.6) {
          desiredDir.copy(this.resolvePathDirection(this.lastKnownPlayerPos, world, navGrid));
          desiredSpeed = moveSpeed;
          lookTarget = this.lastKnownPlayerPos;
        } else {
          this.state = 'investigate';
          this.investigateTarget.copy(this.lastKnownPlayerPos);
          this.investigatePauseTimer = 0.6;
          this.investigateLabel = '¿A dónde se ha metido…?';
        }
      }
    }

    if (this.weaponMount.rotation.x > 0) {
      this.weaponMount.rotation.x = Math.max(0, this.weaponMount.rotation.x - dt * 4);
    }

    let targetVx = 0;
    let targetVz = 0;
    if (desiredSpeed > 0.05 && desiredDir.lengthSq() > 0.01) {
      const steered = this.computeSteeredDirection(desiredDir, world, allies);
      targetVx = steered.x * desiredSpeed;
      targetVz = steered.z * desiredSpeed;
    }

    const velBlend = 1 - Math.exp(-(desiredSpeed > 0.05 ? 11 : 14) * dt);
    this.velocity.x += (targetVx - this.velocity.x) * velBlend;
    this.velocity.z += (targetVz - this.velocity.z) * velBlend;

    const moveStepX = (this.velocity.x + this.knockbackVel.x) * dt;
    const moveStepZ = (this.velocity.z + this.knockbackVel.z) * dt;
    this.knockbackVel.multiplyScalar(Math.exp(-10 * dt));

    if (Math.abs(moveStepX) > 1e-4 || Math.abs(moveStepZ) > 1e-4) {
      this.root.position.x += moveStepX;
      this.root.position.z += moveStepZ;
      world.resolveCircleCollision(this.root.position, this.radius);
      this.root.position.y = world.getGroundHeight(this.root.position.x, this.root.position.z);
    }

    if (desiredSpeed > 0.8) {
      this.stuckAccum += dt;
      if (this.stuckAccum >= 0.45) {
        const movedDist = Math.hypot(
          this.root.position.x - this.stuckCheckPos.x,
          this.root.position.z - this.stuckCheckPos.z
        );
        if (movedDist < 0.22 && this.steerBiasTimer <= 0) {
          this.steerSideBias = this.steerSideBias === 1 ? -1 : 1;
          this.steerBiasTimer = 0.95;
        }
        this.stuckCheckPos.copy(this.root.position);
        this.stuckAccum = 0;
      }
    } else {
      this.stuckAccum = 0;
      this.stuckCheckPos.copy(this.root.position);
    }

    const spd = Math.hypot(this.velocity.x, this.velocity.z);
    if (spd > 0.25) {
      this.walkCycle += dt * spd * 2.45;
      this.stepRippleAccum += spd * dt;
      if (this.stepRippleAccum >= 2.2) {
        this.stepRippleAccum = 0;
        emittedFootstep = true;
      }
    }

    let aimLeadYaw = 0;
    if (lookTarget) {
      const dx = lookTarget.x - this.root.position.x;
      const dz = lookTarget.z - this.root.position.z;
      if (dx * dx + dz * dz > 0.01) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.visualPivot.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnRate = this.state === 'combat' || this.state === 'alert' ? 9.5 : 6.2;
        this.visualPivot.rotation.y += diff * Math.min(1, dt * turnRate);
        aimLeadYaw = diff * 0.65;
      }
    }

    this.weaponMount.position.y = (this.isBoss ? 0.82 : 0.66) + (this.isCrouchingBehindCover ? -0.16 : 0);

    animateDuckRig(this.rig, {
      dt,
      elapsed: this.animElapsed,
      vx: this.velocity.x,
      vz: this.velocity.z,
      facingYaw: this.visualPivot.rotation.y,
      walkPhase: this.walkCycle,
      aimLeadYaw,
      idleScanYaw,
      isCrouching: this.isCrouchingBehindCover,
      isDashing: this.dashTimer > 0,
      dashProgress: this.dashTimer > 0 ? 1 - this.dashTimer / 0.32 : 0,
      isReloading: this.reloadTimer > 0 || this.healTimer > 0,
      hitFlinch: this.hitFlinch,
      recoilKick: this.recoilKick,
      meleeSwing: this.meleeWindupTimer > 0 ? 0.5 : 0,
    });
    if (this.nightLight) {
      this.syncLightRig();
    }

    return {
      shot,
      meleeHit,
      grenadeTarget,
      bark,
      emittedFootstep,
      bossPhaseChanged,
      burnOrBleedKilled,
    };
  }

  private distanceVolume(dist: number): number {
    return THREE.MathUtils.clamp(1.15 - dist / 30, 0.25, 1);
  }

  public separateFrom(other: EnemyDuck): void {
    if (this.isDead || other.isDead) return;
    const dx = this.root.position.x - other.root.position.x;
    const dz = this.root.position.z - other.root.position.z;
    const minDist = this.radius + other.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist) return;
    const dist = Math.sqrt(distSq);
    const nx = dist > 1e-4 ? dx / dist : 1;
    const nz = dist > 1e-4 ? dz / dist : 0;
    const push = (minDist - dist) * 0.5;
    this.root.position.x += nx * push;
    this.root.position.z += nz * push;
    other.root.position.x -= nx * push;
    other.root.position.z -= nz * push;
  }

  private tryCreateShot(
    dirToAim: THREE.Vector3,
    distToPlayer: number,
    world: IRaidWorld,
    targetEyeY: number
  ): EnemyShotRequest | null {
    if (this.magAmmo <= 0) {
      this.reloadTimer = Math.max(1.5, this.gun.reloadTime);
      return null;
    }

    const origin = new THREE.Vector3();
    this.muzzlePoint.getWorldPosition(origin);
    const bodyEye = new THREE.Vector3(this.root.position.x, this.root.position.y + 0.9, this.root.position.z);
    if (!world.hasLineOfSight(bodyEye, origin)) {
      return null;
    }

    this.magAmmo--;
    this.recoilKick = Math.min(1, this.recoilKick + 0.65);
    if (this.magAmmo <= 0) {
      this.reloadTimer = Math.max(1.5, this.gun.reloadTime);
    }

    const spreadDeg = ((this.isBoss ? 5.2 : 6.4) + this.preset.dispersion * 14) * this.difficultySpreadMult;
    const yawJitter = THREE.MathUtils.degToRad((Math.random() - 0.5) * spreadDeg);
    const blended = dirToAim.clone().multiplyScalar(0.75).addScaledVector(this._forward, 0.25).normalize();
    const dir = blended.applyAxisAngle(this._yAxis, yawJitter).normalize();
    const yDelta = targetEyeY - origin.y;
    if (Math.abs(yDelta) > 0.25 && distToPlayer > 1.5) {
      dir.y = THREE.MathUtils.clamp(yDelta / distToPlayer, -0.25, 0.25);
      dir.normalize();
    }

    const snd: SoundKey =
      this.gun.audioType === 'sniper'
        ? 'shoot_sniper'
        : this.gun.audioType === 'rifle'
          ? 'shoot_ak47'
          : this.gun.audioType === 'shotgun'
            ? 'shoot_shotgun'
            : this.gun.audioType === 'marksman'
              ? 'shoot_m14'
              : this.gun.audioType === 'smg'
                ? 'shoot_smg'
                : 'shoot_pistol';
    this.audio.play(snd, (this.isBoss ? 0.42 : 0.3) * this.distanceVolume(distToPlayer), 0.1);

    return {
      origin,
      direction: dir,
      gun: this.gun,
      damageMultiplier: this.preset.mult_dano * (this.isBoss ? 0.62 : 0.5) * (this.bossPhases?.currentPhase.damageMult ?? 1),
      extraCrit: this.preset.extra_crit,
    };
  }
}
