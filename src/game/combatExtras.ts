import * as THREE from 'three';
import type { AssetLibrary } from '../core/assets';
import type { DuckovAudio } from '../core/audio';
import type { Team } from './types';
import type { VfxSystem } from './vfx';
import type { IRaidWorld } from './worldTypes';

export interface ActiveGrenade {
  mesh: THREE.Object3D;
  dangerRing: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  fuse: number;
  maxFuse: number;
  team: Team;
  blastRadius: number;
  maxDamage: number;
  bounces: number;
}

export interface ExplosiveBarrel {
  id: string;
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  hp: number;
  radius: number;
  exploded: boolean;
}

export interface SoundRipple {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export interface ExplosionEvent {
  pos: THREE.Vector3;
  radius: number;
  maxDamage: number;
  sourceTeam: Team;
  sourceKind: 'grenade' | 'barrel';
}

/**
 * Manages authentic Escape from Duckov tactical combat extras:
 * 1. Throwable Frag Grenades [G] with live parabolic trajectory preview & bouncing physics
 * 2. Destructible Explosive Red Oil Barrels across POIs (chain-detonatable!)
 * 3. 3D Acoustic Sound Ripples (expanding rings through fog/cover when enemies shoot or run)
 */
export class CombatExtrasSystem {
  public readonly root = new THREE.Group();

  private grenades: ActiveGrenade[] = [];
  public barrels: ExplosiveBarrel[] = [];
  private ripples: SoundRipple[] = [];
  private scorches: THREE.Mesh[] = [];
  /**
   * Fixed pool of blast flash lights that always stay in the scene (intensity 0 when idle).
   * Adding/removing a light changes the scene's light count, which forces three.js to recompile
   * every lit material: a ~300 ms freeze on each explosion.
   */
  private blastLights: Array<{ light: THREE.PointLight; life: number }> = [];
  private static readonly BLAST_LIGHT_POOL = 2;
  private pendingDetonations: Array<{ barrel: ExplosiveBarrel; delay: number; team: Team }> = [];

  // Live grenade aim preview (parabolic arc dots + landing blast ring)
  private aimArcGroup = new THREE.Group();
  private arcDots: THREE.Mesh[] = [];
  private aimBlastRing: THREE.Mesh;
  private aimCenterDot: THREE.Mesh;

  private rippleGeo = new THREE.RingGeometry(0.45, 0.62, 32);
  private dangerRingGeo = new THREE.RingGeometry(0.1, 1, 32);
  private scorchGeo = new THREE.CircleGeometry(2.4, 20);
  private barrelMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.45 });
  private barrelStripeGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.18, 16);
  private barrelStripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  private ledGeo = new THREE.SphereGeometry(0.09, 8, 8);
  private ledPlayerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.8, 0.25) });
  private ledEnemyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.2, 0.2) });

  constructor(
    private assets: AssetLibrary,
    private audio: DuckovAudio,
    private vfx: VfxSystem
  ) {
    for (let i = 0; i < CombatExtrasSystem.BLAST_LIGHT_POOL; i++) {
      const light = new THREE.PointLight(0xff6a1a, 0, 22);
      this.root.add(light);
      this.blastLights.push({ light, life: 0 });
    }

    // Parabolic throw trajectory preview
    const dotGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.9, 0.35),
      transparent: true,
      opacity: 0.88,
    });
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(dotGeo, dotMat);
      this.aimArcGroup.add(m);
      this.arcDots.push(m);
    }

    this.aimBlastRing = new THREE.Mesh(
      new THREE.RingGeometry(5.1, 5.45, 36),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.6, 0.5, 0.3),
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.aimBlastRing.rotation.x = -Math.PI / 2;
    this.aimBlastRing.position.y = 0.08;
    this.aimArcGroup.add(this.aimBlastRing);

    this.aimCenterDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 16),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.6, 1.2, 0.25),
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.aimCenterDot.rotation.x = -Math.PI / 2;
    this.aimCenterDot.position.y = 0.09;
    this.aimArcGroup.add(this.aimCenterDot);

    this.aimArcGroup.visible = false;
    this.root.add(this.aimArcGroup);
  }

  public clear(): void {
    for (const g of this.grenades) {
      this.root.remove(g.mesh);
      this.root.remove(g.dangerRing);
      (g.dangerRing.material as THREE.Material).dispose();
    }
    for (const b of this.barrels) this.root.remove(b.mesh);
    for (const r of this.ripples) {
      this.root.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    for (const s of this.scorches) {
      this.root.remove(s);
      (s.material as THREE.Material).dispose();
    }
    for (const bl of this.blastLights) {
      bl.light.intensity = 0;
      bl.life = 0;
    }

    this.grenades = [];
    this.barrels = [];
    this.ripples = [];
    this.scorches = [];
    this.pendingDetonations = [];
    this.aimArcGroup.visible = false;
  }

  /**
   * Spawns tactical explosive red fuel barrels across Zona Cero POIs!
   */
  public spawnRaidBarrels(spots?: [number, number][]): void {
    const barrelCoords: [number, number][] = spots ?? [
      [-6.5, 19.5], // Roadblock south
      [9.5, 15.0],  // Near crossroads
      [-19.5, -14.0], // Gas station pump
      [-14.0, -21.5], // Gas station flank
      [18.5, -15.5],  // Military camp entry
      [25.5, -21.0],  // Military camp inside
      [-3.5, -25.0],  // Boss approach
      [4.5, -31.5],   // Boss compound east
      [-8.5, -33.5],  // Boss compound west
      [26.5, 5.5],    // East road flank
    ];

    barrelCoords.forEach(([x, z], idx) => {
      const barrel = this.assets.instantiateNormalized('prop_oil_barrel', 1.18, {
        groundY: true,
        centerXZ: true,
      });

      barrel.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
          m.material = this.barrelMat;
        }
      });

      const stripe = new THREE.Mesh(this.barrelStripeGeo, this.barrelStripeMat);
      stripe.position.y = 0.62;
      barrel.add(stripe);

      const pos = new THREE.Vector3(x, 0, z);
      barrel.position.copy(pos);
      this.root.add(barrel);

      this.barrels.push({
        id: `barrel-${idx}`,
        mesh: barrel,
        pos,
        hp: 30,
        radius: 0.55,
        exploded: false,
      });
    });
  }

  public damageBarrelAtSegment(
    a: THREE.Vector3,
    b: THREE.Vector3,
    damage: number,
    attackerTeam: Team,
    onExplosion: (ev: ExplosionEvent) => void
  ): boolean {
    for (const barrel of this.barrels) {
      if (barrel.exploded) continue;
      const dist = this.distSegToPointXZ(a, b, barrel.pos);
      if (dist <= barrel.radius + 0.16) {
        barrel.hp -= damage;
        this.vfx.spawnImpact(barrel.pos.clone().setY(0.75), 'wall');
        this.audio.play('hit_solid', 0.4, 0.12);
        if (barrel.hp <= 0) {
          this.detonateBarrel(barrel, attackerTeam, onExplosion);
        }
        return true;
      }
    }
    return false;
  }

  public detonateBarrel(
    barrel: ExplosiveBarrel,
    sourceTeam: Team,
    onExplosion: (ev: ExplosionEvent) => void
  ): void {
    if (barrel.exploded) return;
    barrel.exploded = true;
    this.root.remove(barrel.mesh);

    const pos = barrel.pos.clone().setY(0.6);
    this.audio.play('explosion_fire', 0.82, 0.06);
    this.vfx.spawnExplosion(pos, 1.35);
    this.spawnScorchDecal(barrel.pos, 2.7);
    this.spawnBlastLight(pos, 0xff6a1a, 24);
    this.spawnSoundRipple(barrel.pos.x, barrel.pos.z, 18, 0xf97316);

    onExplosion({
      pos: barrel.pos.clone(),
      radius: 6.2,
      maxDamage: 150,
      sourceTeam,
      sourceKind: 'barrel',
    });

    // Chain-detonate nearby barrels safely in the game loop (cancelled on clear())
    for (const other of this.barrels) {
      if (!other.exploded && other.pos.distanceTo(barrel.pos) <= 6.2) {
        other.hp = 0;
        if (!this.pendingDetonations.some((p) => p.barrel === other)) {
          this.pendingDetonations.push({ barrel: other, delay: 0.14, team: sourceTeam });
        }
      }
    }
  }

  public updateAimPreview(visible: boolean, origin: THREE.Vector3, aimWorld: THREE.Vector3): THREE.Vector3 {
    this.aimArcGroup.visible = visible;
    const clampedTarget = aimWorld.clone();
    clampedTarget.y = 0;
    const delta = clampedTarget.clone().sub(new THREE.Vector3(origin.x, 0, origin.z));
    const maxThrowDist = 15.5;
    if (delta.length() > maxThrowDist) {
      delta.setLength(maxThrowDist);
      clampedTarget.set(origin.x + delta.x, 0, origin.z + delta.z);
    }

    if (!visible) return clampedTarget;

    const flightTime = 0.68;
    const gravity = 20;
    const startPos = new THREE.Vector3(origin.x, 1.15, origin.z);
    const vx = (clampedTarget.x - startPos.x) / flightTime;
    const vz = (clampedTarget.z - startPos.z) / flightTime;
    const vy = (0.1 - startPos.y + 0.5 * gravity * flightTime * flightTime) / flightTime;

    for (let i = 0; i < this.arcDots.length; i++) {
      const t = ((i + 1) / this.arcDots.length) * flightTime;
      const x = startPos.x + vx * t;
      const y = Math.max(0.08, startPos.y + vy * t - 0.5 * gravity * t * t);
      const z = startPos.z + vz * t;
      this.arcDots[i].position.set(x, y, z);
    }

    this.aimBlastRing.position.set(clampedTarget.x, 0.08, clampedTarget.z);
    this.aimCenterDot.position.set(clampedTarget.x, 0.09, clampedTarget.z);
    return clampedTarget;
  }

  public throwGrenade(origin: THREE.Vector3, targetWorld: THREE.Vector3, team: Team): void {
    const startPos = new THREE.Vector3(origin.x, 1.15, origin.z);
    const target = targetWorld.clone();
    target.y = 0;
    const delta = target.clone().sub(new THREE.Vector3(origin.x, 0, origin.z));
    const maxDist = team === 'player' ? 15.5 : 13.0;
    if (delta.length() > maxDist) {
      delta.setLength(maxDist);
      target.set(origin.x + delta.x, 0, origin.z + delta.z);
    }

    const flightTime = 0.68;
    const gravity = 20;
    const vel = new THREE.Vector3(
      (target.x - startPos.x) / flightTime,
      (0.12 - startPos.y + 0.5 * gravity * flightTime * flightTime) / flightTime,
      (target.z - startPos.z) / flightTime
    );

    const mesh = this.assets.instantiateNormalized('prop_grenade', 0.36, {
      groundY: false,
      centerXZ: true,
    });
    mesh.position.copy(startPos);

    const led = new THREE.Mesh(this.ledGeo, team === 'player' ? this.ledPlayerMat : this.ledEnemyMat);
    led.position.y = 0.22;
    mesh.add(led);
    this.root.add(mesh);

    const blastRadius = team === 'player' ? 5.5 : 4.5;
    const dangerRing = new THREE.Mesh(
      this.dangerRingGeo,
      new THREE.MeshBasicMaterial({
        color: team === 'player' ? 0xfacc15 : 0xef4444,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    dangerRing.rotation.x = -Math.PI / 2;
    dangerRing.position.set(startPos.x, 0.06, startPos.z);
    dangerRing.scale.setScalar(blastRadius);
    this.root.add(dangerRing);

    this.audio.play('throw_whoosh', 0.5, 0.08);
    this.grenades.push({
      mesh,
      dangerRing,
      pos: startPos,
      vel,
      fuse: team === 'player' ? 1.55 : 1.85,
      maxFuse: team === 'player' ? 1.55 : 1.85,
      team,
      blastRadius,
      maxDamage: team === 'player' ? 135 : 52,
      bounces: 0,
    });
  }

  public spawnSoundRipple(x: number, z: number, maxRadius = 6.5, colorHex = 0xef4444): void {
    if (this.ripples.length > 26) return;
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(1.6),
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.rippleGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.14, z);
    mesh.renderOrder = 20;
    this.root.add(mesh);
    this.ripples.push({
      mesh,
      life: 0.85,
      maxLife: 0.85,
      maxScale: Math.max(2.2, maxRadius * 0.45),
    });
  }

  private spawnScorchDecal(pos: THREE.Vector3, radius: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0b0b0c,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.scorchGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.04, pos.z);
    mesh.scale.setScalar(radius / 2.4);
    this.root.add(mesh);
    this.scorches.push(mesh);
  }

  private spawnBlastLight(pos: THREE.Vector3, color: number, intensity: number): void {
    // Reuse the pooled light with the least remaining life (idle ones first)
    let slot = this.blastLights[0];
    for (const bl of this.blastLights) if (bl.life < slot.life) slot = bl;
    slot.light.color.setHex(color);
    slot.light.intensity = intensity;
    slot.light.position.copy(pos).setY(2.2);
    slot.life = 0.28;
  }

  public update(
    dt: number,
    world: IRaidWorld,
    onExplosion: (ev: ExplosionEvent) => void
  ): void {
    const gravity = 20;

    // Process chain-detonating barrels
    for (let i = this.pendingDetonations.length - 1; i >= 0; i--) {
      const pending = this.pendingDetonations[i];
      pending.delay -= dt;
      if (pending.delay <= 0) {
        this.pendingDetonations.splice(i, 1);
        this.detonateBarrel(pending.barrel, pending.team, onExplosion);
      }
    }

    // Update grenades
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;

      g.vel.y -= gravity * dt;
      const prev = g.pos.clone();
      g.pos.addScaledVector(g.vel, dt);

      // Floor bounce
      if (g.pos.y <= 0.18) {
        g.pos.y = 0.18;
        if (Math.abs(g.vel.y) > 1.6) {
          g.vel.y = -g.vel.y * 0.42;
          g.vel.x *= 0.62;
          g.vel.z *= 0.62;
          if (g.bounces < 3) {
            g.bounces++;
            this.audio.play('grenade_bounce', 0.45, 0.14);
            this.spawnSoundRipple(g.pos.x, g.pos.z, 5.5, 0xfacc15);
          }
        } else {
          g.vel.y = 0;
          g.vel.x *= Math.pow(0.08, dt);
          g.vel.z *= Math.pow(0.08, dt);
        }
      }

      // Obstacle bounce
      if (world.segmentHitsObstacle(prev, g.pos)) {
        g.pos.copy(prev);
        g.vel.x *= -0.45;
        g.vel.z *= -0.45;
        if (g.bounces < 3) {
          g.bounces++;
          this.audio.play('grenade_bounce', 0.42, 0.14);
        }
      }

      g.mesh.position.copy(g.pos);
      if (g.vel.lengthSq() > 0.1) {
        g.mesh.rotation.x += dt * 8;
        g.mesh.rotation.z += dt * 6;
      }

      // Pulse danger ring faster as fuse nears 0!
      const frac = 1 - Math.max(0, g.fuse / g.maxFuse);
      g.dangerRing.position.set(g.pos.x, 0.06, g.pos.z);
      const pulse = 0.92 + Math.sin(frac * 28) * 0.08;
      g.dangerRing.scale.setScalar(g.blastRadius * pulse);
      (g.dangerRing.material as THREE.MeshBasicMaterial).opacity = 0.2 + frac * 0.35;

      if (g.fuse <= 0) {
        this.root.remove(g.mesh);
        this.root.remove(g.dangerRing);
        (g.dangerRing.material as THREE.Material).dispose();
        this.grenades.splice(i, 1);

        const blastPos = g.pos.clone();
        this.audio.play('explosion_grenade', 0.85, 0.06);
        this.vfx.spawnExplosion(blastPos.clone().setY(0.5), 1.15);
        this.spawnScorchDecal(blastPos, 2.2);
        this.spawnBlastLight(blastPos, 0xffaa33, 20);
        this.spawnSoundRipple(blastPos.x, blastPos.z, 18, 0xfacc15);

        onExplosion({
          pos: blastPos,
          radius: g.blastRadius,
          maxDamage: g.maxDamage,
          sourceTeam: g.team,
          sourceKind: 'grenade',
        });

        // Trigger barrels in blast radius!
        for (const barrel of this.barrels) {
          if (!barrel.exploded && barrel.pos.distanceTo(blastPos) <= g.blastRadius + 0.6) {
            this.detonateBarrel(barrel, g.team, onExplosion);
          }
        }
      }
    }

    // Update sound ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.root.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
      } else {
        const t = 1 - r.life / r.maxLife;
        r.mesh.scale.setScalar(0.6 + t * r.maxScale);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.72;
      }
    }

    // Update blast flash lights
    for (const bl of this.blastLights) {
      if (bl.life <= 0) continue;
      bl.life -= dt;
      if (bl.life <= 0) {
        bl.light.intensity = 0;
      } else {
        bl.light.intensity *= Math.pow(0.01, dt * 3);
      }
    }
  }

  private distSegToPointXZ(a: THREE.Vector3, b: THREE.Vector3, p: THREE.Vector3): number {
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const wx = p.x - a.x;
    const wz = p.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq)) : 0;
    return Math.hypot(p.x - (a.x + vx * t), p.z - (a.z + vz * t));
  }
}
