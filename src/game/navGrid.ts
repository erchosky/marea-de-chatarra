import * as THREE from 'three';
import type { IRaidWorld } from './worldTypes';

export interface NavGridOptions {
  cellSize?: number;
  agentRadius?: number;
}

class MinHeap {
  private items: { idx: number; f: number }[] = [];

  public get size(): number {
    return this.items.length;
  }

  public push(idx: number, f: number): void {
    this.items.push({ idx, f });
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].f <= this.items[i].f) break;
      const tmp = this.items[p];
      this.items[p] = this.items[i];
      this.items[i] = tmp;
      i = p;
    }
  }

  public pop(): number {
    const top = this.items[0].idx;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      const n = this.items.length;
      while (true) {
        let best = i;
        const l = i * 2 + 1;
        const r = l + 1;
        if (l < n && this.items[l].f < this.items[best].f) best = l;
        if (r < n && this.items[r].f < this.items[best].f) best = r;
        if (best === i) break;
        const tmp = this.items[i];
        this.items[i] = this.items[best];
        this.items[best] = tmp;
        i = best;
      }
    }
    return top;
  }
}

/**
 * 2D + height-aware A* navigation grid for IRaidWorld arenas.
 * Evaluates static obstacles, active dynamic doors/gates, elevation steps,
 * and Bajamar high-tide flooded/swimmable cells so enemies route around buildings.
 */
export class RaidNavGrid {
  private readonly world: IRaidWorld;
  public readonly cellSize: number;
  public readonly gridDim: number;
  public readonly halfSize: number;
  private blocked: Uint8Array;
  private groundY: Float32Array;
  private lastTideKey = '';
  private lastBarrierState = false;
  private lastObstacleCount = -1;
  private readonly agentRadius: number;

  constructor(world: IRaidWorld, opts: NavGridOptions = {}) {
    this.world = world;
    this.cellSize = opts.cellSize ?? 2.0;
    this.halfSize = Math.max(20, world.arenaHalfSize - 1);
    this.gridDim = Math.max(12, Math.floor((this.halfSize * 2) / this.cellSize));
    const total = this.gridDim * this.gridDim;
    this.blocked = new Uint8Array(total);
    this.groundY = new Float32Array(total);
    // Remembered so dynamic rebuilds (tide/barrier changes) keep the same clearance as the first build.
    this.agentRadius = opts.agentRadius ?? 0.55;
    this.rebuild();
  }

  public rebuild(agentRadius = this.agentRadius): void {
    const r = Math.max(0.35, agentRadius);
    const dim = this.gridDim;
    const cs = (this.halfSize * 2) / dim;

    for (let gz = 0; gz < dim; gz++) {
      for (let gx = 0; gx < dim; gx++) {
        const idx = gz * dim + gx;
        const wx = this.cellToWorldX(gx);
        const wz = this.cellToWorldZ(gz);
        this.groundY[idx] = this.world.getGroundHeight(wx, wz);
        this.blocked[idx] = this.world.isSwimmableWater?.(wx, wz) ? 1 : 0;
      }
    }

    // Rasterize each obstacle onto the cells whose centre falls inside it (expanded by the agent radius).
    // Same result as testing every cell against every obstacle, but O(obstacles × covered cells), so
    // mid-raid rebuilds on tide/barrier changes no longer cause a frame hitch.
    for (const box of this.world.obstacles) {
      if (box.active === false || box.height < 0.7) continue;
      const gx0 = Math.max(0, Math.ceil((box.minX - r + this.halfSize) / cs - 0.5));
      const gx1 = Math.min(dim - 1, Math.floor((box.maxX + r + this.halfSize) / cs - 0.5));
      const gz0 = Math.max(0, Math.ceil((box.minZ - r + this.halfSize) / cs - 0.5));
      const gz1 = Math.min(dim - 1, Math.floor((box.maxZ + r + this.halfSize) / cs - 0.5));
      for (let gz = gz0; gz <= gz1; gz++) {
        const row = gz * dim;
        for (let gx = gx0; gx <= gx1; gx++) this.blocked[row + gx] = 1;
      }
    }
    this.lastObstacleCount = this.world.obstacles.length;
    this.lastBarrierState = this.world.isLaserBarrierActive?.() ?? false;
    const tide = this.world.getTideSnapshot?.(this.world.spawnPos);
    this.lastTideKey = tide ? `${tide.phase}:${tide.pumpActive ? 1 : 0}` : '';
  }

  public refreshDynamicIfNeeded(): void {
    const tide = this.world.getTideSnapshot?.(this.world.spawnPos);
    const tideKey = tide ? `${tide.phase}:${tide.pumpActive ? 1 : 0}` : '';
    const barrier = this.world.isLaserBarrierActive?.() ?? false;
    const obsCount = this.world.obstacles.length;
    if (
      tideKey !== this.lastTideKey ||
      barrier !== this.lastBarrierState ||
      obsCount !== this.lastObstacleCount
    ) {
      this.rebuild();
    }
  }

  public isCellPassable(gx: number, gz: number): boolean {
    if (gx < 0 || gz < 0 || gx >= this.gridDim || gz >= this.gridDim) return false;
    return this.blocked[gz * this.gridDim + gx] === 0;
  }

  private worldToCellX(wx: number): number {
    const norm = (wx + this.halfSize) / (this.halfSize * 2);
    return Math.max(0, Math.min(this.gridDim - 1, Math.floor(norm * this.gridDim)));
  }

  private worldToCellZ(wz: number): number {
    const norm = (wz + this.halfSize) / (this.halfSize * 2);
    return Math.max(0, Math.min(this.gridDim - 1, Math.floor(norm * this.gridDim)));
  }

  private cellToWorldX(gx: number): number {
    return -this.halfSize + ((gx + 0.5) / this.gridDim) * (this.halfSize * 2);
  }

  private cellToWorldZ(gz: number): number {
    return -this.halfSize + ((gz + 0.5) / this.gridDim) * (this.halfSize * 2);
  }

  private findNearestPassable(gx: number, gz: number): [number, number] | null {
    if (this.isCellPassable(gx, gz)) return [gx, gz];
    for (let rad = 1; rad <= 3; rad++) {
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const nx = gx + dx;
          const nz = gz + dz;
          if (this.isCellPassable(nx, nz)) return [nx, nz];
        }
      }
    }
    return null;
  }

  /**
   * Computes a waypoint list from `from` to `to` (excluding start cell).
   * Returns empty array if unreachable within `maxExpansions`.
   */
  public findPath(from: THREE.Vector3, to: THREE.Vector3, maxExpansions = 480): THREE.Vector3[] {
    const startRawX = this.worldToCellX(from.x);
    const startRawZ = this.worldToCellZ(from.z);
    const goalRawX = this.worldToCellX(to.x);
    const goalRawZ = this.worldToCellZ(to.z);

    const startCell = this.findNearestPassable(startRawX, startRawZ);
    const goalCell = this.findNearestPassable(goalRawX, goalRawZ);
    if (!startCell || !goalCell) return [];

    const [sx, sz] = startCell;
    const [gx, gz] = goalCell;
    if (sx === gx && sz === gz) return [to.clone()];

    const dim = this.gridDim;
    const total = dim * dim;
    const startIdx = sz * dim + sx;
    const goalIdx = gz * dim + gx;

    const gScore = new Float32Array(total);
    gScore.fill(1e9);
    const cameFrom = new Int32Array(total);
    cameFrom.fill(-1);
    const closed = new Uint8Array(total);

    const octile = (ax: number, az: number, bx: number, bz: number) => {
      const dx = Math.abs(ax - bx);
      const dz = Math.abs(az - bz);
      return dx + dz + (1.41421356 - 2) * Math.min(dx, dz);
    };

    const open = new MinHeap();
    gScore[startIdx] = 0;
    open.push(startIdx, octile(sx, sz, gx, gz));

    const dirs: [number, number, number][] = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, 1.41421356],
      [-1, 1, 1.41421356],
      [1, -1, 1.41421356],
      [-1, -1, 1.41421356],
    ];

    let expansions = 0;
    let found = false;

    while (open.size > 0 && expansions < maxExpansions) {
      const cur = open.pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goalIdx) {
        found = true;
        break;
      }
      expansions++;

      const cx = cur % dim;
      const cz = Math.floor(cur / dim);
      const cy = this.groundY[cur];
      const curG = gScore[cur];

      for (let i = 0; i < dirs.length; i++) {
        const [dx, dz, cost] = dirs[i];
        const nx = cx + dx;
        const nz = cz + dz;
        if (!this.isCellPassable(nx, nz)) continue;

        // Prevent diagonal clipping through solid corners
        if (dx !== 0 && dz !== 0) {
          if (!this.isCellPassable(cx + dx, cz) || !this.isCellPassable(cx, cz + dz)) {
            continue;
          }
        }

        const nIdx = nz * dim + nx;
        if (closed[nIdx]) continue;
        if (Math.abs(this.groundY[nIdx] - cy) > 0.9) continue;

        const tentativeG = curG + cost;
        if (tentativeG < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tentativeG;
          open.push(nIdx, tentativeG + octile(nx, nz, gx, gz) * 1.08);
        }
      }
    }

    if (!found) return [];

    const cells: number[] = [];
    let trace = goalIdx;
    while (trace !== -1 && trace !== startIdx) {
      cells.push(trace);
      trace = cameFrom[trace];
    }
    cells.reverse();
    if (cells.length === 0) return [to.clone()];

    // Skip collinear intermediate grid cells for smoother turning
    const waypoints: THREE.Vector3[] = [];
    let prevDx = 999;
    let prevDz = 999;
    let prevCx = sx;
    let prevCz = sz;

    for (let i = 0; i < cells.length; i++) {
      const cIdx = cells[i];
      const cx = cIdx % dim;
      const cz = Math.floor(cIdx / dim);
      const stepDx = cx - prevCx;
      const stepDz = cz - prevCz;
      const isLast = i === cells.length - 1;
      if (isLast || stepDx !== prevDx || stepDz !== prevDz) {
        if (!isLast && waypoints.length > 0 && stepDx === prevDx && stepDz === prevDz) {
          // continue collapsing
        } else {
          const wx = isLast ? to.x : this.cellToWorldX(cx);
          const wz = isLast ? to.z : this.cellToWorldZ(cz);
          waypoints.push(new THREE.Vector3(wx, this.world.getGroundHeight(wx, wz), wz));
        }
      } else {
        // Update trailing collinear point in place
        const wx = this.cellToWorldX(cx);
        const wz = this.cellToWorldZ(cz);
        waypoints[waypoints.length - 1].set(wx, this.world.getGroundHeight(wx, wz), wz);
      }
      prevDx = stepDx;
      prevDz = stepDz;
      prevCx = cx;
      prevCz = cz;
    }

    return waypoints;
  }
}
