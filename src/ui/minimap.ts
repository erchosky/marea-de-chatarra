import type { EnemyDuck } from '../game/enemy';
import type { LootContainer, SoundPing } from '../game/types';
import type { IRaidWorld, TideSnapshot } from '../game/worldTypes';

export interface MapFilterState {
  showLoot: boolean;
  showEnemies: boolean;
  showBeacons: boolean;
}

export interface FullMapViewState {
  zoom: number; // 1.0 .. 2.4
  panX: number; // world-space offset
  panZ: number;
}

export class MinimapRenderer {
  private bgCache = new Map<string, HTMLCanvasElement>();
  public lastRenderMs = 0;

  public filters: MapFilterState = {
    showLoot: true,
    showEnemies: true,
    showBeacons: true,
  };

  public fullView: FullMapViewState = {
    zoom: 1,
    panX: 0,
    panZ: 0,
  };

  public invalidateCache(): void {
    this.bgCache.clear();
  }

  public resetFullView(): void {
    this.fullView.zoom = 1;
    this.fullView.panX = 0;
    this.fullView.panZ = 0;
  }

  public centerOn(wx: number, wz: number): void {
    this.fullView.panX = wx;
    this.fullView.panZ = wz;
  }

  public adjustZoom(delta: number): void {
    this.fullView.zoom = Math.max(1, Math.min(2.5, Math.round((this.fullView.zoom + delta) * 10) / 10));
    if (this.fullView.zoom <= 1.01) {
      this.fullView.panX = 0;
      this.fullView.panZ = 0;
    }
  }

  private getOrBakeStaticLayer(
    w: number,
    h: number,
    world: IRaidWorld,
    isFullMap: boolean,
    dpr = 1
  ): HTMLCanvasElement {
    const key = `${world.sectorId}-${w}x${h}@${dpr}-${isFullMap ? 'full' : 'mini'}`;
    const cached = this.bgCache.get(key);
    if (cached) return cached;

    // Baked at physical resolution, drawn in logical (CSS) units, so it stays sharp on HiDPI screens.
    const off = document.createElement('canvas');
    off.width = Math.round(w * dpr);
    off.height = Math.round(h * dpr);
    const ctx = off.getContext('2d')!;
    ctx.scale(dpr, dpr);

    const half = world.arenaHalfSize;
    const toPx = (wx: number) => ((wx + half) / (half * 2)) * w;
    const toPy = (wz: number) => ((wz + half) / (half * 2)) * h;
    const scale = w / (half * 2);

    ctx.fillStyle = world.minimapBackdropColor;
    ctx.fillRect(0, 0, w, h);

    // Structural areas (canal vs elevated catwalks & platforms — Polish #40)
    for (const area of world.minimapAreas) {
      const rx = toPx(area.minX);
      const ry = toPy(area.minZ);
      const rw = (area.maxX - area.minX) * scale;
      const rh = (area.maxZ - area.minZ) * scale;
      ctx.fillStyle = area.color;
      ctx.fillRect(rx, ry, rw, rh);

      if (area.elevated) {
        // Elevated catwalk/deck border so high paths read clearly even in grayscale!
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = isFullMap ? 2 : 1;
        ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      }
    }

    // Tactical grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const step = w / 8;
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(w, i * step);
      ctx.stroke();
    }

    // Roads (dashed stroke on elevated roads vs solid on ground roads)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const seg of world.minimapRoads) {
      ctx.strokeStyle = seg.color;
      ctx.lineWidth = Math.max(2, seg.widthM * scale);
      ctx.setLineDash(seg.elevated ? [6, 4] : []);
      ctx.beginPath();
      seg.points.forEach(([x, z], i) => {
        if (i === 0) ctx.moveTo(toPx(x), toPy(z));
        else ctx.lineTo(toPx(x), toPy(z));
      });
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Static obstacles (drawn directly from world.obstacles — single spatial truth, Polish #36!)
    for (const obs of world.obstacles) {
      if (obs.id === 'cargo_gate_obstacle' || obs.id === 'hoist_gate_obstacle' || obs.id === 'locked_storage_door_obs') {
        continue; // Rendered dynamically below to reflect live open/closed state!
      }
      if (!obs.blocksBullets && obs.colorHint === '#0c2738') continue;
      const rx = toPx(obs.minX);
      const ry = toPy(obs.minZ);
      const rw = Math.max(1.5, (obs.maxX - obs.minX) * scale);
      const rh = Math.max(1.5, (obs.maxZ - obs.minZ) * scale);
      ctx.fillStyle = obs.colorHint || '#64748b';
      ctx.fillRect(rx, ry, rw, rh);
    }

    // Stair & elevation transition arrows (Polish #40)
    if (isFullMap && world.minimapStairs) {
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      for (const st of world.minimapStairs) {
        const sx = toPx(st.x);
        const sy = toPy(st.z);
        ctx.fillStyle = st.dir === 'ladder' ? '#38bdf8' : '#fef08a';
        ctx.fillText(st.label, sx, sy);
      }
    }

    // POI labels on full map
    if (isFullMap) {
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const poi of world.pois) {
        const px = toPx(poi.x);
        const py = toPy(poi.z);
        ctx.fillStyle = 'rgba(10, 15, 19, 0.72)';
        const tw = ctx.measureText(poi.name).width + 8;
        ctx.fillRect(px - tw / 2, py - 11, tw, 15);
        ctx.fillStyle = poi.danger === 'boss' ? '#facc15' : 'rgba(241, 245, 249, 0.95)';
        ctx.fillText(poi.name, px, py);
      }
    }

    this.bgCache.set(key, off);
    return off;
  }

  public render(
    canvas: HTMLCanvasElement,
    world: IRaidWorld,
    playerPos: { x: number; z: number },
    playerYaw: number,
    containers: LootContainer[],
    enemies: EnemyDuck[],
    pings: SoundPing[],
    isFullMap: boolean,
    opts?: {
      highlightExtract?: boolean;
      highlightInteractableId?: string | null;
      tide?: TideSnapshot | null;
      showBaliceros?: boolean;
      droppedBackpackPos?: { x: number; z: number } | null;
      escortPos?: { x: number; z: number } | null;
      exteriorLadderUnlocked?: boolean;
      archiveWindowBroken?: boolean;
      routeTrail?: [number, number][];
    }
  ): void {
    const t0 = performance.now();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw in the canvas' original logical size (fonts/lines are tuned for it) but back it with
    // devicePixelRatio pixels, so the minimap and full map are no longer blurry on HiDPI screens.
    if (!canvas.dataset.logicalW) {
      canvas.dataset.logicalW = String(canvas.width);
      canvas.dataset.logicalH = String(canvas.height);
    }
    const w = Number(canvas.dataset.logicalW);
    const h = Number(canvas.dataset.logicalH);
    const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
    const physW = Math.round(w * dpr);
    const physH = Math.round(h * dpr);
    if (canvas.width !== physW || canvas.height !== physH) {
      canvas.width = physW;
      canvas.height = physH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const half = world.arenaHalfSize;

    const zoom = isFullMap ? this.fullView.zoom : 1;
    const panX = isFullMap ? this.fullView.panX : 0;
    const panZ = isFullMap ? this.fullView.panZ : 0;

    const toPx = (wx: number) => ((wx + half) / (half * 2)) * w;
    const toPy = (wz: number) => ((wz + half) / (half * 2)) * h;
    const scale = w / (half * 2);

    ctx.save();
    ctx.fillStyle = world.minimapBackdropColor;
    ctx.fillRect(0, 0, w, h);

    if (isFullMap && zoom > 1) {
      const cx = toPx(panX);
      const cy = toPy(panZ);
      ctx.translate(w / 2, h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);
    }

    // 1. Pre-baked static terrain layer
    const staticLayer = this.getOrBakeStaticLayer(w, h, world, isFullMap, dpr);
    ctx.drawImage(staticLayer, 0, 0, w, h);

    // 1b. Live canal flood overlay when tide is rising/high and pump is OFF!
    if (opts?.tide?.enabled && world.sectorId === 'aduana_bajamar') {
      const rx = toPx(-25.8);
      const ry = toPy(-20);
      const rw = (-17.4 - -25.8) * scale;
      const rh = 40 * scale;
      if (opts.tide.pumpActive) {
        ctx.fillStyle = 'rgba(45, 212, 191, 0.16)';
        ctx.fillRect(rx, ry, rw, rh);
        if (isFullMap) {
          ctx.fillStyle = '#5eead4';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('BOMBA ACTIVA · SECO', rx + rw / 2, ry + rh / 2);
        }
      } else if (opts.tide.phase === 'high' || opts.tide.phase === 'rising') {
        ctx.fillStyle = opts.tide.phase === 'high' ? 'rgba(239, 68, 68, 0.38)' : 'rgba(245, 158, 11, 0.30)';
        ctx.fillRect(rx, ry, rw, rh);
        if (isFullMap) {
          ctx.fillStyle = '#fecaca';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(opts.tide.phase === 'high' ? 'CANAL INUNDADO' : 'MAREA SUBIENDO', rx + rw / 2, ry + rh / 2);
        }
      }
    }

    // 1c. Live Dynamic Gates & Hoist Status (Polish #34 & #38 — colorblind-safe text + shapes!)
    for (const obs of world.obstacles) {
      if (
        obs.id !== 'cargo_gate_obstacle' &&
        obs.id !== 'hoist_gate_obstacle' &&
        obs.id !== 'locked_storage_door_obs'
      ) {
        continue;
      }
      const rx = toPx(obs.minX);
      const ry = toPy(obs.minZ);
      const rw = Math.max(3, (obs.maxX - obs.minX) * scale);
      const rh = Math.max(3, (obs.maxZ - obs.minZ) * scale);
      const isOpen = obs.active === false;
      ctx.fillStyle = isOpen ? 'rgba(74, 222, 128, 0.35)' : '#f97316';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = isOpen ? '#86efac' : '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx, ry, rw, rh);
      if (isFullMap) {
        const tag =
          obs.id === 'hoist_gate_obstacle'
            ? world.getConfigId?.() === 'hoist_maintenance'
              ? 'MONTACARGAS: MANTENIMIENTO'
              : isOpen
                ? 'MONTACARGAS: ABIERTO'
                : 'MONTACARGAS: CERRADO'
            : obs.id === 'locked_storage_door_obs'
              ? isOpen
                ? 'ALMACÉN: ABIERTO'
                : 'ALMACÉN: CREDENCIAL'
              : isOpen
                ? 'PORTÓN: ABIERTO'
                : 'PORTÓN: CERRADO';
        ctx.fillStyle = isOpen ? '#86efac' : '#fde047';
        ctx.font = 'bold 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tag, rx + rw / 2, ry - 4);
      }
    }

    // 1d. Baliceros safe canal beacons (Section 5 persistent consequence!)
    if (opts?.showBaliceros && world.sectorId === 'aduana_bajamar' && (!isFullMap || this.filters.showBeacons)) {
      const spots: [number, number][] = [
        [-25.5, 21.5],
        [-25.2, 8.0],
        [-25.2, -8.0],
        [-23.5, -21.5],
      ];
      for (const [bx, bz] of spots) {
        const px = toPx(bx);
        const py = toPy(bz);
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.moveTo(px, py - 5);
        ctx.lineTo(px + 4.5, py);
        ctx.lineTo(px, py + 5);
        ctx.lineTo(px - 4.5, py);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 1e. Route trail (full map) + Permanent Exterior Ladder & Broken Window indicators
    if (isFullMap && opts?.routeTrail && opts.routeTrail.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      opts.routeTrail.forEach(([rx, rz], idx) => {
        const px = toPx(rx);
        const py = toPy(rz);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    if (world.sectorId === 'aduana_bajamar' && opts?.exteriorLadderUnlocked) {
      const lx = toPx(19.2);
      const ly = toPy(-5);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(lx - 4, ly - 5, 8, 10);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(lx - 4, ly - 5, 8, 10);
      if (isFullMap) {
        ctx.fillStyle = '#86efac';
        ctx.font = 'bold 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('ESCALERA EXTERIOR (ABIERTA)', lx, ly - 8);
      }
    }

    if (world.sectorId === 'aduana_bajamar' && opts?.archiveWindowBroken) {
      const wx = toPx(-12.5);
      const wy = toPy(-5);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(wx - 4, wy - 3, 8, 6);
      if (isFullMap) {
        ctx.fillStyle = '#7dd3fc';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('VENTANA ROTA (PASO)', wx, wy - 7);
      }
    }

    // 1f. Dropped Backpack Marker (Idea 3) & Escort Lina Marker (Idea 4)
    if (opts?.droppedBackpackPos) {
      const bx = toPx(opts.droppedBackpackPos.x);
      const by = toPy(opts.droppedBackpackPos.z);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(bx, by, isFullMap ? 6.5 : 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (isFullMap) {
        ctx.fillStyle = '#fde68a';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('MOCHILA SOLTADA', bx, by - 9);
      }
    }

    if (opts?.escortPos) {
      const ex = toPx(opts.escortPos.x);
      const ey = toPy(opts.escortPos.z);
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(ex, ey, isFullMap ? 5.5 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      if (isFullMap) {
        ctx.fillStyle = '#a7f3d0';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('LINA (ESCOLTA)', ex, ey - 8);
      }
    }

    // 2. Extraction Zones (ALWAYS visible regardless of filters — Polish #34 & #37!)
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
    for (const ex of world.extractions) {
      const exX = toPx(ex.center.x);
      const exY = toPy(ex.center.z);
      const exR = Math.max(5, ex.radius * scale);
      ctx.fillStyle = 'rgba(34, 197, 94, 0.28)';
      ctx.beginPath();
      ctx.arc(exX, exY, exR + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = opts?.highlightExtract ? 3 : 2;
      ctx.stroke();

      if (opts?.highlightExtract) {
        ctx.beginPath();
        ctx.arc(exX, exY, (isFullMap ? 16 : 9) + pulse * (isFullMap ? 7 : 3), 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isFullMap) {
        ctx.fillStyle = '#86efac';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`SALIDA ACTIVA · ${ex.name}`, exX, exY - exR - 7);
      }
    }

    // 3. World interactables (Mission targets ALWAYS visible; secondary obey filter)
    for (const inter of world.interactables) {
      if ((inter.used && !inter.reusable) || !inter.mesh.visible) continue;
      const isMissionTarget =
        inter.kind === 'mission_tape' ||
        inter.kind === 'antenna_exterior' ||
        inter.kind === 'antenna_cabin' ||
        inter.kind === 'power_panel' ||
        inter.kind === 'test_buoy' ||
        inter.kind === 'corsa_glovebox' ||
        inter.kind === 'substation_breaker' ||
        inter.kind === 'salcoin_miner' ||
        inter.kind === 'payroll_server' ||
        inter.kind === 'coffee_machine' ||
        inter.kind === 'stamp_machine';
      if (!isMissionTarget && isFullMap && !this.filters.showBeacons) continue;
      if (inter.kind === 'humor_sign') continue;

      const ix = toPx(inter.position.x);
      const iy = toPy(inter.position.z);
      const highlighted = opts?.highlightInteractableId === inter.id;
      const color =
        inter.kind === 'antenna_cabin' || inter.kind === 'coffee_machine'
          ? '#34d399'
          : inter.kind === 'antenna_exterior' ||
              inter.kind === 'mission_tape' ||
              inter.kind === 'payroll_server' ||
              inter.kind === 'corsa_glovebox'
            ? '#facc15'
            : inter.kind === 'power_panel' || inter.kind === 'substation_breaker'
              ? '#38bdf8'
              : inter.kind === 'salcoin_miner' || inter.kind === 'stamp_machine'
                ? '#f87171'
                : '#fb923c';

      // Distinct shapes for colorblind clarity (square for objective, triangle for power, circle for others)
      ctx.fillStyle = color;
      if (isMissionTarget) {
        const sz = isFullMap ? 5.5 : 3.5;
        ctx.fillRect(ix - sz, iy - sz, sz * 2, sz * 2);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(ix - sz, iy - sz, sz * 2, sz * 2);
      } else {
        ctx.beginPath();
        ctx.arc(ix, iy, isFullMap ? 5 : 3, 0, Math.PI * 2);
        ctx.fill();
      }

      if (highlighted) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ix, iy, (isFullMap ? 12 : 7) + pulse * 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isFullMap) {
        ctx.fillStyle = color;
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        const tag =
          inter.kind === 'antenna_exterior'
            ? 'OBJ: PANEL EXTERIOR'
            : inter.kind === 'antenna_cabin'
              ? 'OBJ: CABINA'
              : inter.kind === 'power_panel'
                ? 'CUADRO CORRIENTE'
                : inter.kind === 'mission_tape'
                  ? 'OBJ: CINTA'
                  : inter.kind === 'optional_parts'
                    ? 'REPUESTOS TEO'
                    : inter.kind === 'test_buoy'
                      ? 'BALIZA PRUEBA'
                      : inter.kind === 'locked_storage_door' || inter.kind === 'corsa_shortcut_door'
                        ? 'PUERTA VIP'
                        : inter.kind === 'corsa_glovebox'
                          ? 'OBJ: OPEL CORSA'
                          : inter.kind === 'substation_breaker'
                            ? 'CORTAR LÁSER'
                            : inter.kind === 'salcoin_miner'
                              ? 'MINERO SALCOIN'
                              : inter.kind === 'payroll_server'
                                ? 'OBJ: NÓMINAS'
                                : inter.kind === 'stamp_machine'
                                  ? 'COMPULSADORA'
                                  : inter.kind === 'coffee_machine'
                                    ? 'CAFETERA VIP'
                                    : 'PORTÓN';
        ctx.fillText(tag, ix, iy - 9);
      }
    }

    // 4. Loot containers (marked containers ALWAYS visible — Polish #24 & #25!)
    for (const c of containers) {
      if (c.items.length === 0) continue;
      if (!c.marked && isFullMap && !this.filters.showLoot) continue;
      const cx = toPx(c.position.x);
      const cy = toPy(c.position.z);
      if (c.marked) {
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6);
        ctx.lineTo(cx + 5, cy);
        ctx.lineTo(cx, cy + 6);
        ctx.lineTo(cx - 5, cy);
        ctx.closePath();
        ctx.fill();
        if (isFullMap) {
          ctx.fillStyle = '#fbcfe8';
          ctx.font = 'bold 9.5px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('★ CAJA MARCADA', cx, cy - 8);
        }
      } else {
        ctx.fillStyle = c.opened
          ? 'rgba(251, 146, 60, 0.7)'
          : c.type === 'medbox'
            ? '#ef4444'
            : c.type === 'bossbox'
              ? '#2dd4bf'
              : '#facc15';
        ctx.beginPath();
        ctx.arc(cx, cy, isFullMap ? 4.2 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Enemies (optional filter on full map)
    if (!isFullMap || this.filters.showEnemies) {
      for (const e of enemies) {
        if (e.isDead) continue;
        if (e.isBoss) {
          const bx = toPx(e.root.position.x);
          const by = toPy(e.root.position.z);
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(bx, by, isFullMap ? 6.5 : 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else if (e.state === 'combat') {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.88)';
          ctx.beginPath();
          ctx.arc(toPx(e.root.position.x), toPy(e.root.position.z), isFullMap ? 4.0 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (e.markedTimer > 0) {
          // Idea 9: Binocular live tag vs "Última vista" ghost marker
          const mx = toPx(e.isMarkedLive ? e.root.position.x : e.lastMarkedPos.x);
          const my = toPy(e.isMarkedLive ? e.root.position.z : e.lastMarkedPos.z);
          ctx.strokeStyle = e.isMarkedLive ? '#38bdf8' : 'rgba(148, 163, 184, 0.85)';
          ctx.fillStyle = e.isMarkedLive ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(mx, my, isFullMap ? 5.5 : 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (isFullMap) {
            ctx.fillStyle = e.isMarkedLive ? '#7dd3fc' : '#cbd5e1';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(e.isMarkedLive ? 'MARCADO' : 'ÚLTIMA VISTA', mx, my - 8);
          }
        }
      }
    }

    // 6. Gunfire pings
    for (const p of pings) {
      const alpha = Math.max(0, p.life / p.maxLife);
      const r = (1 - alpha) * (isFullMap ? 18 : 10) + 3;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(toPx(p.x), toPy(p.z), r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 7. Player vision cone & dot
    const px = toPx(playerPos.x);
    const py = toPy(playerPos.z);
    const angle = Math.atan2(Math.cos(playerYaw), Math.sin(playerYaw));

    ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, isFullMap ? 28 : 16, angle - 0.5, angle + 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(px, py, isFullMap ? 5.5 : 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
    this.lastRenderMs = Math.round((performance.now() - t0) * 100) / 100;
  }
}
