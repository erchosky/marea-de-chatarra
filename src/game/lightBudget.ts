import * as THREE from 'three';

/** Layer the camera never renders: registered source lights live here so the renderer ignores them. */
const HIDDEN_LIGHT_LAYER = 31;
/** Extra margin (m) around the visible ground footprint before a light is considered off-screen. */
const SCREEN_MARGIN = 2.5;
/** Seconds to fade a light in/out when it enters/leaves the budget (hides any swap pop). */
const FADE_TIME = 0.35;

interface SourceState {
  light: THREE.PointLight;
  slot: number; // -1 = not assigned
  weight: number; // 0..1 fade
  score: number;
}

/**
 * Fixed budget of real point lights for the raid maps.
 *
 * three.js shades every pixel against every visible light, so maps with 10–20 lamps paid for all of
 * them even when most were off-screen. Here the map's own lamps become "sources" (moved to a layer
 * the camera skips) and only the `slotCount` sources that actually reach the visible ground drive a
 * constant set of real PointLights. The light count never changes during play (no shader recompiles)
 * and is identical on every raid map, so the same compiled shaders serve all of them.
 */
export class LightBudget {
  private readonly slots: THREE.PointLight[] = [];
  private readonly slotOwner: Array<SourceState | null>;
  private sources: SourceState[] = [];
  private enabled = false;

  private readonly _pos = new THREE.Vector3();
  private readonly _ndc = new THREE.Vector3();
  private readonly _dir = new THREE.Vector3();
  private readonly footprint = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };

  public readonly slotCount: number;

  constructor(scene: THREE.Scene, slotCount = 6) {
    this.slotCount = slotCount;
    this.slotOwner = new Array(slotCount).fill(null);
    for (let i = 0; i < slotCount; i++) {
      const slot = new THREE.PointLight(0xffffff, 0, 1);
      slot.visible = false;
      scene.add(slot);
      this.slots.push(slot);
    }
  }

  /** Takes over every PointLight under `root` (call once per raid world, at load). */
  public register(root: THREE.Object3D): void {
    root.traverse((o) => {
      const light = o as THREE.PointLight;
      if (!light.isPointLight || light.userData.lightBudgetSource) return;
      light.userData.lightBudgetSource = true;
      light.layers.set(HIDDEN_LIGHT_LAYER);
      this.sources.push({ light, slot: -1, weight: 0, score: Infinity });
    });
  }

  /** Raid maps use the budget; the hideout keeps its own lights. Only switch during a load. */
  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    for (const slot of this.slots) {
      slot.visible = enabled;
      slot.intensity = 0;
    }
    this.slotOwner.fill(null);
    for (const s of this.sources) {
      s.slot = -1;
      s.weight = 0;
    }
  }

  /** Snap straight to the right lights (no fade-in), e.g. right after spawning into a map. */
  public prime(camera: THREE.Camera, groundY: number): void {
    this.update(camera, groundY, 0, true);
  }

  public update(camera: THREE.Camera, groundY: number, dt: number, snap = false): void {
    if (!this.enabled) return;
    this.computeFootprint(camera, groundY);
    const fp = this.footprint;

    // Score: horizontal distance from the light to the visible ground minus its reach (< 0 = lights the screen)
    const candidates: SourceState[] = [];
    for (const s of this.sources) {
      if (!this.isEffectivelyVisible(s.light) || s.light.intensity <= 0) {
        s.score = Infinity;
        continue;
      }
      s.light.getWorldPosition(this._pos);
      const dx = Math.max(fp.minX - this._pos.x, 0, this._pos.x - fp.maxX);
      const dz = Math.max(fp.minZ - this._pos.z, 0, this._pos.z - fp.maxZ);
      const reach = s.light.distance > 0 ? s.light.distance : 1e4;
      s.score = Math.hypot(dx, dz) - reach;
      if (s.score < SCREEN_MARGIN) candidates.push(s);
    }
    candidates.sort((a, b) => a.score - b.score);
    const wanted = new Set(candidates.slice(0, this.slotCount));

    const fadeStep = snap ? 1 : dt / FADE_TIME;
    for (const s of this.sources) {
      const want = wanted.has(s);
      if (want && s.slot < 0) {
        const free = this.slotOwner.indexOf(null);
        if (free >= 0) {
          this.slotOwner[free] = s;
          s.slot = free;
          s.weight = snap ? 1 : 0;
        }
      }
      if (s.slot < 0) continue;
      s.weight = want ? Math.min(1, s.weight + fadeStep) : Math.max(0, s.weight - fadeStep);
      if (s.weight <= 0 && !want) {
        this.slots[s.slot].intensity = 0;
        this.slotOwner[s.slot] = null;
        s.slot = -1;
        continue;
      }
      const slot = this.slots[s.slot];
      const src = s.light;
      src.getWorldPosition(slot.position);
      slot.color.copy(src.color);
      slot.intensity = src.intensity * s.weight;
      slot.distance = src.distance;
      slot.decay = src.decay;
    }
  }

  /** Bounding box of the ground area the camera sees (corner rays intersected with y = groundY). */
  private computeFootprint(camera: THREE.Camera, groundY: number): void {
    const fp = this.footprint;
    fp.minX = Infinity;
    fp.maxX = -Infinity;
    fp.minZ = Infinity;
    fp.maxZ = -Infinity;
    const camPos = camera.position;
    for (let i = 0; i < 4; i++) {
      this._ndc.set(i === 0 || i === 3 ? -1 : 1, i < 2 ? -1 : 1, 0.5).unproject(camera);
      this._dir.subVectors(this._ndc, camPos).normalize();
      // Rays near/above the horizon: clamp to a far point so the box stays finite
      const t = this._dir.y < -0.05 ? (groundY - camPos.y) / this._dir.y : 80;
      const x = camPos.x + this._dir.x * t;
      const z = camPos.z + this._dir.z * t;
      fp.minX = Math.min(fp.minX, x - SCREEN_MARGIN);
      fp.maxX = Math.max(fp.maxX, x + SCREEN_MARGIN);
      fp.minZ = Math.min(fp.minZ, z - SCREEN_MARGIN);
      fp.maxZ = Math.max(fp.maxZ, z + SCREEN_MARGIN);
    }
  }

  private isEffectivelyVisible(o: THREE.Object3D): boolean {
    let p: THREE.Object3D | null = o;
    while (p) {
      if (!p.visible) return false;
      p = p.parent;
    }
    return true;
  }
}
