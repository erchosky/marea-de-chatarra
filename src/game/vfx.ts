import * as THREE from 'three';

interface ShellCasing {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  active: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  startScale: number;
  active: boolean;
}

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
  expandRate: number;
}

const MAX_PARTICLES = 160;
const MAX_SHELLS = 48;

export class VfxSystem {
  public readonly root = new THREE.Group();

  private shells: ShellCasing[] = [];
  private particles: Particle[] = [];
  private rings: ShockRing[] = [];
  private muzzleStar: THREE.Mesh;
  private muzzleTimer = 0;

  // ADS tactical volumetric laser sight beam
  private laserBeam: THREE.Mesh;
  private laserDot: THREE.Mesh;

  // Ambient drifting dust motes
  private dustPoints: THREE.Points;

  // Shared geometries & materials (zero per-event GPU allocations!)
  private shellGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.075, 6);
  private shellMat = new THREE.MeshStandardMaterial({
    color: 0xf5c542,
    metalness: 0.9,
    roughness: 0.22,
  });

  private particleGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
  private ringGeo = new THREE.RingGeometry(0.14, 0.24, 24);
  private meleeSlashGeo = new THREE.RingGeometry(0.85, 1.85, 18, 1, -Math.PI * 0.42, Math.PI * 0.84);

  // Scratch vectors to avoid per-frame GC allocations
  private _right = new THREE.Vector3();
  private _tempPos = new THREE.Vector3();

  constructor() {
    // Pre-allocate object pools for particles & brass shells
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        gravity: 9.8,
        startScale: 1,
        active: false,
      });
    }

    for (let i = 0; i < MAX_SHELLS; i++) {
      const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
      mesh.visible = false;
      this.root.add(mesh);
      this.shells.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        active: false,
      });
    }

    const starGeo = new THREE.OctahedronGeometry(0.24, 0);
    const starMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.2, 2.2, 0.7),
      transparent: true,
      opacity: 0.95,
    });
    this.muzzleStar = new THREE.Mesh(starGeo, starMat);
    this.muzzleStar.visible = false;
    this.root.add(this.muzzleStar);

    const laserGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 6);
    laserGeo.rotateX(Math.PI / 2);
    const laserMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.8, 0.22, 0.22),
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.laserBeam = new THREE.Mesh(laserGeo, laserMat);
    this.laserBeam.visible = false;
    this.root.add(this.laserBeam);

    this.laserDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 0.35, 0.35) })
    );
    this.laserDot.visible = false;
    this.root.add(this.laserDot);

    const moteCount = 240;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 96;
      positions[i * 3 + 1] = 0.6 + Math.random() * 5.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 96;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xfff4d6,
      size: 0.14,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.root.add(this.dustPoints);
  }

  public clear(): void {
    for (const s of this.shells) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const r of this.rings) {
      this.root.remove(r.mesh);
      r.mat.dispose();
    }
    this.rings = [];
    this.muzzleStar.visible = false;
    this.laserBeam.visible = false;
    this.laserDot.visible = false;
  }

  public spawnMuzzleFlash(pos: THREE.Vector3, dir: THREE.Vector3, silenced = false): void {
    if (!silenced) {
      this.muzzleStar.position.copy(pos);
      this.muzzleStar.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.muzzleStar.scale.set(0.9, 0.9, 1.5);
      this.muzzleStar.visible = true;
      this.muzzleTimer = 0.055;
    }

    // Acquire pooled brass shell casing
    const shell = this.shells.find((s) => !s.active);
    if (shell) {
      this._right.set(-dir.z, 0, dir.x).normalize();
      shell.active = true;
      shell.life = 1.6;
      shell.mesh.visible = true;
      shell.mesh.position.copy(pos).addScaledVector(dir, -0.35);
      shell.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const sideSpeed = 1.8 + Math.random() * 1.1;
      shell.vel.set(
        this._right.x * sideSpeed + (Math.random() - 0.5) * 0.6,
        2.2 + Math.random() * 0.9,
        this._right.z * sideSpeed + (Math.random() - 0.5) * 0.6
      );
      shell.rotVel.set(10 + Math.random() * 10, 8 + Math.random() * 8, 12);
    }

    this.spawnBurst(pos, silenced ? 2 : 3, 0xd8dce0, 1.4, 0.32, -0.8, 1.2);
  }

  public spawnImpact(pos: THREE.Vector3, kind: 'wall' | 'organic' | 'crit'): void {
    if (kind === 'wall') {
      this.spawnBurst(pos, 7, 0xffd166, 4.2, 0.28, 9.5, 0.9);
      this.spawnBurst(pos, 4, 0xcbd5e1, 2.0, 0.36, -0.5, 1.4);
    } else if (kind === 'crit') {
      this.spawnBurst(pos, 11, 0xfacc15, 5.2, 0.34, 8.0, 1.15);
      this.spawnBurst(pos, 6, 0xef4444, 3.6, 0.32, 7.5, 1.0);
      this.spawnCritRing(pos);
    } else {
      this.spawnBurst(pos, 7, 0xef4444, 3.4, 0.28, 8.5, 0.95);
    }
  }

  public spawnDashPuff(pos: THREE.Vector3): void {
    this._tempPos.set(pos.x, 0.25, pos.z);
    this.spawnBurst(this._tempPos, 10, 0xd6d3c4, 2.9, 0.36, -0.4, 1.7);
  }

  public spawnCoverDeflect(pos: THREE.Vector3): void {
    this._tempPos.set(pos.x, pos.y + 0.72, pos.z);
    this.spawnBurst(this._tempPos, 9, 0x7dd3fc, 4.6, 0.26, 8.5, 0.95);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.6, 2.2, 3.0),
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(pos.x, pos.y + 0.5, pos.z);
    mesh.rotation.x = -Math.PI / 2;
    this.root.add(mesh);
    this.rings.push({ mesh, mat, life: 0.2, maxLife: 0.2, baseScale: 0.9, expandRate: 2.8 });
  }

  public spawnExplosion(pos: THREE.Vector3, scale = 1): void {
    this.spawnBurst(pos, 18, 0xffd166, 8.5 * scale, 0.42, 6.5, 2.1 * scale);
    this.spawnBurst(pos, 14, 0xf97316, 6.2 * scale, 0.55, 4.0, 2.6 * scale);
    this.spawnBurst(pos, 10, 0x334155, 3.4 * scale, 0.85, -1.8, 3.2 * scale);

    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.2, 1.4, 0.25),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(pos.x, 0.16, pos.z);
    mesh.rotation.x = -Math.PI / 2;
    this.root.add(mesh);
    this.rings.push({ mesh, mat, life: 0.36, maxLife: 0.36, baseScale: 2.2 * scale, expandRate: 14 * scale });
  }

  public spawnMeleeSlash(pos: THREE.Vector3, dir: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 2.6, 3.2),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.meleeSlashGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.atan2(dir.x, dir.z) - Math.PI / 2;
    mesh.position.set(pos.x + dir.x * 0.45, 0.88, pos.z + dir.z * 0.45);
    this.root.add(mesh);
    this.rings.push({ mesh, mat, life: 0.16, maxLife: 0.16, baseScale: 1, expandRate: 0.5 });
  }

  private spawnBurst(
    pos: THREE.Vector3,
    count: number,
    colorHex: number,
    speed: number,
    life: number,
    gravity: number,
    scale: number
  ): void {
    let spawned = 0;
    const isHdrSpark = colorHex === 0xfacc15 || colorHex === 0xffd166;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;

      p.active = true;
      p.mesh.visible = true;
      p.mesh.position.copy(pos);
      p.mesh.scale.setScalar(scale);
      p.mat.color.setHex(colorHex);
      if (isHdrSpark) p.mat.color.multiplyScalar(1.8);
      p.mat.opacity = 0.95;

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      p.vel.set(
        Math.cos(angle) * spd,
        (0.5 + Math.random() * 1.1) * speed * 0.55,
        Math.sin(angle) * spd
      );
      p.life = life * (0.7 + Math.random() * 0.5);
      p.maxLife = life;
      p.gravity = gravity;
      p.startScale = scale;
      spawned++;
    }
  }

  private spawnCritRing(pos: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.9, 0.3),
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(pos);
    mesh.rotation.x = -Math.PI / 2;
    this.root.add(mesh);
    this.rings.push({ mesh, mat, life: 0.24, maxLife: 0.24, baseScale: 1, expandRate: 3.2 });
  }

  public updateLaser(visible: boolean, from?: THREE.Vector3, to?: THREE.Vector3): void {
    this.laserBeam.visible = visible;
    this.laserDot.visible = visible;
    if (!visible || !from || !to) return;

    const dist = Math.max(0.05, from.distanceTo(to));
    this.laserBeam.position.copy(from).lerp(to, 0.5);
    this.laserBeam.scale.set(1, 1, dist);
    this.laserBeam.lookAt(to);
    this.laserDot.position.copy(to);
  }

  public update(dt: number, elapsed: number): void {
    this.dustPoints.position.x = Math.sin(elapsed * 0.25) * 1.2;
    this.dustPoints.position.y = Math.cos(elapsed * 0.35) * 0.25;

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) this.muzzleStar.visible = false;
    }

    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.vel.y -= 13.5 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.mesh.position.y <= 0.03) {
        s.mesh.position.y = 0.03;
        s.vel.y = Math.abs(s.vel.y) * 0.35;
        s.vel.x *= 0.6;
        s.vel.z *= 0.6;
        s.rotVel.multiplyScalar(0.5);
      } else {
        s.mesh.rotation.x += s.rotVel.x * dt;
        s.mesh.rotation.y += s.rotVel.y * dt;
        s.mesh.rotation.z += s.rotVel.z * dt;
      }
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const t = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.setScalar(p.startScale * (0.4 + 0.6 * t));
      p.mat.opacity = t;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.root.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(r.baseScale + progress * r.expandRate);
      r.mat.opacity = 1 - progress;
    }
  }
}
