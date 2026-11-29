import * as THREE from 'three';
import type { AssetLibrary } from '../core/assets';
import { animateDuckRig, type DuckRig } from './duckAnimation';
import type { IRaidWorld } from './worldTypes';

export type EscortState = 'waiting' | 'following' | 'rescued' | 'dead' | 'declined';

export interface EscortUpdateResult {
  noiseEmitted: boolean;
  noisePos: THREE.Vector3;
  noiseRadius: number;
  rescuedNow: boolean;
  diedNow: boolean;
}

/**
 * Idea 4: Superviviente que pide escolta (Lina).
 * - Ritmo propio (más lento que Nueve corriendo)
 * - Ruido predecible cada 7 s con cuenta atrás visible en HUD
 * - Recuperación de atascos hacia un punto cercano transitable sin atravesar puertas cerradas (hasLineOfSight)
 */
export class EscortSurvivor {
  public readonly root = new THREE.Group();
  public readonly visualPivot = new THREE.Group();
  public readonly name = 'Lina';
  public readonly radius = 0.44;
  public readonly speed = 3.15;

  public state: EscortState = 'waiting';
  public health = 80;
  public maxHealth = 80;
  public noiseCountdown = 7.0;
  public readonly noiseInterval = 7.0;
  public readonly noiseRadius = 15.0;

  private stuckTimer = 0;
  private lastCheckPos = new THREE.Vector3();
  private walkCycle = 0;
  private rig: DuckRig;
  private velX = 0;
  private velZ = 0;
  private hpFillMesh!: THREE.Mesh;
  private haloMesh!: THREE.Mesh;
  private noiseRingMesh!: THREE.Mesh;
  private noiseRingLife = 0;

  constructor(startPos: THREE.Vector3, assets: AssetLibrary) {
    this.root.position.copy(startPos);
    this.lastCheckPos.copy(startPos);

    const duck = assets.buildDuckCharacter('survivor');
    this.rig = duck.rig;
    this.visualPivot.add(duck.group);
    this.root.add(this.visualPivot);

    // Subtle green escort halo
    this.haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.82, 24),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.35, 2.1, 1.3),
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    this.haloMesh.rotation.x = -Math.PI / 2;
    this.haloMesh.position.y = 0.05;
    this.root.add(this.haloMesh);

    // Expanding noise cue ring when Lina coughs / bangs gear
    this.noiseRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.75, 28),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 1.8, 0.35),
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      })
    );
    this.noiseRingMesh.rotation.x = -Math.PI / 2;
    this.noiseRingMesh.position.y = 0.08;
    this.root.add(this.noiseRingMesh);

    // Floating HP bar
    const hpGroup = new THREE.Group();
    hpGroup.position.set(0, 2.05, 0);
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpGroup.add(bg);
    this.hpFillMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.02, 0.09),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
    );
    this.hpFillMesh.position.z = 0.01;
    hpGroup.add(this.hpFillMesh);
    this.root.add(hpGroup);
  }

  public startFollowing(): void {
    this.state = 'following';
    this.noiseCountdown = this.noiseInterval;
    this.stuckTimer = 0;
    this.lastCheckPos.copy(this.root.position);
  }

  public decline(): void {
    this.state = 'declined';
    this.haloMesh.visible = false;
  }

  public takeDamage(amount: number): boolean {
    if (this.state !== 'following' && this.state !== 'waiting') return false;
    this.health = Math.max(0, this.health - amount);
    const ratio = this.health / this.maxHealth;
    this.hpFillMesh.scale.x = Math.max(0.01, ratio);
    this.hpFillMesh.position.x = -(1 - ratio) * 0.51;
    if (this.health <= 0) {
      this.state = 'dead';
      this.visualPivot.rotation.z = Math.PI / 2;
      this.haloMesh.visible = false;
      return true;
    }
    return false;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    world: IRaidWorld,
    extractionCenter: THREE.Vector3
  ): EscortUpdateResult {
    const res: EscortUpdateResult = {
      noiseEmitted: false,
      noisePos: this.root.position.clone(),
      noiseRadius: this.noiseRadius,
      rescuedNow: false,
      diedNow: false,
    };

    if (this.noiseRingLife > 0) {
      this.noiseRingLife = Math.max(0, this.noiseRingLife - dt);
      const t = 1 - this.noiseRingLife / 0.7;
      this.noiseRingMesh.scale.setScalar(1 + t * 5.2);
      (this.noiseRingMesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.75;
    }

    if (this.state === 'waiting') {
      this.haloMesh.scale.setScalar(1 + Math.sin(elapsed * 3.2) * 0.08);
      animateDuckRig(this.rig, {
        dt,
        elapsed,
        vx: 0,
        vz: 0,
        facingYaw: this.visualPivot.rotation.y,
        walkPhase: this.walkCycle,
        idleScanYaw: Math.sin(elapsed * 1.1) * 0.24,
      });
      return res;
    }

    if (this.state !== 'following') {
      if (this.state === 'dead') {
        animateDuckRig(this.rig, {
          dt,
          elapsed,
          vx: 0,
          vz: 0,
          facingYaw: this.visualPivot.rotation.y,
          walkPhase: this.walkCycle,
          isDead: true,
        });
      }
      return res;
    }

    // Check rescue arrival near extraction zone
    if (Math.hypot(this.root.position.x - extractionCenter.x, this.root.position.z - extractionCenter.z) <= 5.8) {
      this.state = 'rescued';
      this.haloMesh.visible = false;
      res.rescuedNow = true;
      return res;
    }

    // Follow player at Lina's own cautious pace with smooth inertia & obstacle-sliding
    const dx = playerPos.x - this.root.position.x;
    const dz = playerPos.z - this.root.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 2.35) {
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const targetVx = dirX * this.speed;
      const targetVz = dirZ * this.speed;
      const blend = 1 - Math.exp(-10 * dt);
      this.velX += (targetVx - this.velX) * blend;
      this.velZ += (targetVz - this.velZ) * blend;

      const candidate = this.root.position.clone();
      candidate.x += this.velX * dt;
      candidate.z += this.velZ * dt;

      world.resolveCircleCollision(candidate, this.radius);
      candidate.y = world.getGroundHeight(candidate.x, candidate.z);
      this.root.position.copy(candidate);

      const targetYaw = Math.atan2(dirX, dirZ);
      let yawDiff = targetYaw - this.visualPivot.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.visualPivot.rotation.y += yawDiff * Math.min(1, dt * 8);

      const spd = Math.hypot(this.velX, this.velZ);
      this.walkCycle += dt * spd * 2.5;
      animateDuckRig(this.rig, {
        dt,
        elapsed,
        vx: this.velX,
        vz: this.velZ,
        facingYaw: this.visualPivot.rotation.y,
        walkPhase: this.walkCycle,
        aimLeadYaw: yawDiff * 0.5,
      });

      // Predictable noise cadence while moving
      this.noiseCountdown -= dt;
      if (this.noiseCountdown <= 0) {
        this.noiseCountdown = this.noiseInterval;
        this.noiseRingLife = 0.7;
        res.noiseEmitted = true;
        res.noisePos.copy(this.root.position);
      }

      // Anti-stuck recovery: only side-step to a nearby open point WITH line of sight (never pierces closed doors!)
      const moved = Math.hypot(
        this.root.position.x - this.lastCheckPos.x,
        this.root.position.z - this.lastCheckPos.z
      );
      if (moved < 0.25) {
        this.stuckTimer += dt;
        if (this.stuckTimer >= 1.6) {
          this.stuckTimer = 0;
          const angles = [Math.PI / 2, -Math.PI / 2, Math.PI / 3, -Math.PI / 3, 0];
          const baseYaw = Math.atan2(dirX, dirZ);
          for (const a of angles) {
            const tryX = this.root.position.x + Math.sin(baseYaw + a) * 1.45;
            const tryZ = this.root.position.z + Math.cos(baseYaw + a) * 1.45;
            const probe = new THREE.Vector3(tryX, world.getGroundHeight(tryX, tryZ) + 0.8, tryZ);
            const fromEye = new THREE.Vector3(this.root.position.x, this.root.position.y + 0.8, this.root.position.z);
            if (world.hasLineOfSight(fromEye, probe) && (!world.isPositionSafe || world.isPositionSafe(probe))) {
              this.root.position.set(tryX, world.getGroundHeight(tryX, tryZ), tryZ);
              break;
            }
          }
          this.lastCheckPos.copy(this.root.position);
        }
      } else {
        this.stuckTimer = 0;
        this.lastCheckPos.copy(this.root.position);
      }
    } else {
      const decay = Math.exp(-12 * dt);
      this.velX *= decay;
      this.velZ *= decay;
      animateDuckRig(this.rig, {
        dt,
        elapsed,
        vx: this.velX,
        vz: this.velZ,
        facingYaw: this.visualPivot.rotation.y,
        walkPhase: this.walkCycle,
        idleScanYaw: Math.sin(elapsed * 1.2) * 0.18,
      });
    }

    return res;
  }
}
