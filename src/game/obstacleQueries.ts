import type { ObstacleBox } from './types';

/**
 * Hot-path obstacle queries shared by every raid world.
 *
 * Each enemy runs ~20 segment tests per frame (steering feelers, sight, shooting) and every bullet one
 * per step, all against the full obstacle list. This keeps the exact slab-test semantics of the old
 * per-world copies, but rejects boxes outside the segment's bounding box first (4 comparisons instead
 * of 2 divisions + array-allocating swaps) and never allocates.
 *
 * Returns the parametric distance t ∈ [0, 1] of the first bullet-blocking box along from→to, or 2 when
 * nothing is hit. `skipInactive` mirrors worlds that ignore `active === false` boxes (opened gates).
 */
export function firstBlockingHitT(
  obstacles: readonly ObstacleBox[],
  fromX: number,
  fromY: number,
  fromZ: number,
  toX: number,
  toY: number,
  toZ: number,
  skipInactive: boolean
): number {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const segMinX = dx < 0 ? toX : fromX;
  const segMaxX = dx < 0 ? fromX : toX;
  const segMinZ = dz < 0 ? toZ : fromZ;
  const segMaxZ = dz < 0 ? fromZ : toZ;
  const parallelX = Math.abs(dx) < 1e-6;
  const parallelZ = Math.abs(dz) < 1e-6;
  const invDx = parallelX ? 0 : 1 / dx;
  const invDz = parallelZ ? 0 : 1 / dz;
  let closestT = 2;

  for (let i = 0; i < obstacles.length; i++) {
    const box = obstacles[i];
    // Cheap, exact rejection: a box outside the segment's AABB can't be crossed in [0, 1].
    if (box.maxX < segMinX || box.minX > segMaxX || box.maxZ < segMinZ || box.minZ > segMaxZ) continue;
    if (!box.blocksBullets) continue;
    if (skipInactive && box.active === false) continue;
    if (fromY > box.height + 0.15 && toY > box.height + 0.15) continue;

    let tMin = 0;
    let tMax = 1;
    if (parallelX) {
      if (fromX < box.minX || fromX > box.maxX) continue;
    } else {
      const a = (box.minX - fromX) * invDx;
      const b = (box.maxX - fromX) * invDx;
      if (a < b) {
        if (a > tMin) tMin = a;
        if (b < tMax) tMax = b;
      } else {
        if (b > tMin) tMin = b;
        if (a < tMax) tMax = a;
      }
      if (tMin > tMax) continue;
    }
    if (parallelZ) {
      if (fromZ < box.minZ || fromZ > box.maxZ) continue;
    } else {
      const a = (box.minZ - fromZ) * invDz;
      const b = (box.maxZ - fromZ) * invDz;
      if (a < b) {
        if (a > tMin) tMin = a;
        if (b < tMax) tMax = b;
      } else {
        if (b > tMin) tMin = b;
        if (a < tMax) tMax = a;
      }
      if (tMin > tMax) continue;
    }
    if (tMin >= 0 && tMin <= 1 && tMin < closestT) closestT = tMin;
  }
  return closestT;
}

/** True when a circle of `radius` at (x, z) can't touch the box (exact pre-check for circle pushes). */
export function circleMissesBox(box: ObstacleBox, x: number, z: number, radius: number): boolean {
  return x + radius <= box.minX || x - radius >= box.maxX || z + radius <= box.minZ || z - radius >= box.maxZ;
}

const INDEX_CELL_SIZE = 6;
/** How often (ms) the index re-checks box bounds; sliding gates are picked up within one frame. */
const INDEX_REVALIDATE_MS = 4;

/**
 * Uniform-grid broadphase over a world's obstacle array (≈10× fewer box tests than a linear scan).
 * It keeps a reference to the live array and transparently rebuilds when boxes are added or their
 * bounds change (e.g. the Bajamar sliding gate), so callers never have to notify it.
 */
export class ObstacleIndex {
  private readonly obstacles: readonly ObstacleBox[];
  private readonly half: number;
  private readonly dim: number;
  private cells: number[][] = [];
  private snapshot = new Float64Array(0);
  private builtCount = -1;
  /** Largest half of a box's thinner side: the most a "dead-centre" push can teleport a circle. */
  private maxMinorHalfExtent = 0;
  private lastValidateAt = -Infinity;
  private stamp = new Uint32Array(0);
  private queryId = 0;
  private readonly segScratch: ObstacleBox[] = [];
  private readonly circleScratch: number[] = [];
  private readonly circleBoxes: ObstacleBox[] = [];

  constructor(obstacles: readonly ObstacleBox[], arenaHalfSize: number) {
    this.obstacles = obstacles;
    this.half = Math.max(8, arenaHalfSize + 4);
    this.dim = Math.max(1, Math.ceil((this.half * 2) / INDEX_CELL_SIZE));
  }

  private cellOf(v: number): number {
    const c = Math.floor((v + this.half) / INDEX_CELL_SIZE);
    return c < 0 ? 0 : c >= this.dim ? this.dim - 1 : c;
  }

  private rebuild(): void {
    const n = this.obstacles.length;
    this.cells = Array.from({ length: this.dim * this.dim }, () => [] as number[]);
    this.snapshot = new Float64Array(n * 4);
    if (this.stamp.length < n) this.stamp = new Uint32Array(n);
    this.maxMinorHalfExtent = 0;
    for (let i = 0; i < n; i++) {
      const b = this.obstacles[i];
      const minorHalf = Math.min(b.maxX - b.minX, b.maxZ - b.minZ) / 2;
      if (minorHalf > this.maxMinorHalfExtent) this.maxMinorHalfExtent = minorHalf;
      this.snapshot[i * 4] = b.minX;
      this.snapshot[i * 4 + 1] = b.maxX;
      this.snapshot[i * 4 + 2] = b.minZ;
      this.snapshot[i * 4 + 3] = b.maxZ;
      const x0 = this.cellOf(b.minX);
      const x1 = this.cellOf(b.maxX);
      const z0 = this.cellOf(b.minZ);
      const z1 = this.cellOf(b.maxZ);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.cells[z * this.dim + x].push(i);
    }
    this.builtCount = n;
  }

  private ensureFresh(): void {
    const n = this.obstacles.length;
    if (n !== this.builtCount) {
      this.rebuild();
      this.lastValidateAt = performance.now();
      return;
    }
    const now = performance.now();
    if (now - this.lastValidateAt < INDEX_REVALIDATE_MS) return;
    this.lastValidateAt = now;
    const s = this.snapshot;
    for (let i = 0; i < n; i++) {
      const b = this.obstacles[i];
      if (b.minX !== s[i * 4] || b.maxX !== s[i * 4 + 1] || b.minZ !== s[i * 4 + 2] || b.maxZ !== s[i * 4 + 3]) {
        this.rebuild();
        return;
      }
    }
  }

  /** Visits each obstacle index overlapping the XZ rectangle exactly once. */
  private gather(minX: number, maxX: number, minZ: number, maxZ: number, out: number[]): void {
    this.ensureFresh();
    out.length = 0;
    if (++this.queryId === 0xffffffff) {
      this.stamp.fill(0);
      this.queryId = 1;
    }
    const q = this.queryId;
    const x0 = this.cellOf(minX);
    const x1 = this.cellOf(maxX);
    const z0 = this.cellOf(minZ);
    const z1 = this.cellOf(maxZ);
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const cell = this.cells[z * this.dim + x];
        for (let k = 0; k < cell.length; k++) {
          const i = cell[k];
          if (this.stamp[i] !== q) {
            this.stamp[i] = q;
            out.push(i);
          }
        }
      }
    }
  }

  /** Same result as {@link firstBlockingHitT} over every obstacle, testing only nearby boxes. */
  public firstHitT(fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number, skipInactive: boolean): number {
    const idx = this.circleScratch;
    this.gather(Math.min(fromX, toX), Math.max(fromX, toX), Math.min(fromZ, toZ), Math.max(fromZ, toZ), idx);
    const boxes = this.segScratch;
    boxes.length = idx.length;
    for (let k = 0; k < idx.length; k++) boxes[k] = this.obstacles[idx[k]];
    return firstBlockingHitT(boxes, fromX, fromY, fromZ, toX, toY, toZ, skipInactive);
  }

  /**
   * Obstacles a circle at (x, z) could touch while being pushed (bounds padded by 2·radius), in their
   * ORIGINAL array order so iterative collision pushes resolve exactly as a full scan would.
   * The returned array is reused: consume it before the next query.
   */
  public nearCircle(x: number, z: number, radius: number): readonly ObstacleBox[] {
    this.ensureFresh();
    // Pushes move the circle by ≤ radius, or teleport it to a box edge (≤ half its thinner side).
    const pad = this.maxMinorHalfExtent + radius * 3 + 0.01;
    const idx = this.circleScratch;
    this.gather(x - pad, x + pad, z - pad, z + pad, idx);
    idx.sort((a, b) => a - b);
    const boxes = this.circleBoxes;
    boxes.length = idx.length;
    for (let k = 0; k < idx.length; k++) boxes[k] = this.obstacles[idx[k]];
    return boxes;
  }
}
