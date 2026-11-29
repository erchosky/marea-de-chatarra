import * as THREE from 'three';
import type { AssetLibrary } from '../core/assets';
import { animateDuckRig, type DuckRig } from './duckAnimation';
import {
  buildDrain,
  buildExtinguisher,
  buildFuseBox,
  buildLockers,
  buildPallet,
  buildSandbagWall,
  buildShelf,
  buildSofa,
  buildStringLights,
  buildWallLamp,
  corkBoardTexture,
  doorTexture,
  edgeShadeTexture,
  floorDecal,
  floorPaint,
  glowMat,
  hazardTexture,
  laneTexture,
  rugTexture,
  softBlobTexture,
  stainTexture,
  stationRingTexture,
  stdMat,
  stencilTexture,
} from './bunkerDressing';
import type { BajamarWorldPersistentState, BunkerStationId, ObstacleBox, RefugeRoutineId } from './types';

export interface BunkerStation {
  id: BunkerStationId;
  label: string;
  subtitle: string;
  position: THREE.Vector3;
  interactRadius: number;
  ring: THREE.Mesh;
}

export interface PracticeDummy {
  id: string;
  position: THREE.Vector3;
  radius: number;
  armored: boolean;
  mesh: THREE.Group;
  hitTimer: number;
}

export const BUNKER_SPAWN_POS = new THREE.Vector3(0, 0, 1.5);

export class BunkerWorld {
  public readonly root = new THREE.Group();
  public readonly stations: BunkerStation[] = [];
  public readonly obstacles: ObstacleBox[] = [];
  public readonly practiceDummies: PracticeDummy[] = [];
  public readonly halfW = 12.2;
  public readonly halfD = 9.4;

  // Practice corner bounds (Polish #11 — East-Center shooting bay!)
  public readonly practiceZone = { minX: 4.0, maxX: 11.4, minZ: -1.4, maxZ: 2.6 };

  private npcPivots: Array<{ group: THREE.Group; rig: DuckRig }> = [];
  private gateLight!: THREE.PointLight;
  private gateStrip!: THREE.Mesh;
  private gateFloorGlow!: THREE.Mesh;
  private fuseLamp: THREE.Mesh | null = null;
  private radioLed!: THREE.Mesh;
  private maraGroup!: THREE.Group;
  private teoGroup!: THREE.Group;
  private maraMarker!: THREE.Mesh;
  private maraTapeDeckGlow!: THREE.Mesh;
  private teoUpgradeVisuals!: THREE.Group;
  private teoPhotoVisuals!: THREE.Group;
  private linaGroup!: THREE.Group;
  private linaStation!: BunkerStation;
  private braulioGroup!: THREE.Group;
  private braulioFarewellNote!: THREE.Group;
  private braulioStation!: BunkerStation;
  private braulioRepairedBeacon!: THREE.Mesh;
  private coffeeMachineVisual!: THREE.Group;
  private rodrigoTrophyVisual!: THREE.Group;
  private miningVisual!: THREE.Group;
  private miningCoinVisual!: THREE.Object3D;
  private medStationVisual!: THREE.Group;
  private currentRoutine: RefugeRoutineId = 'radio_watch';

  constructor(private assets: AssetLibrary) {
    this.buildBunkerGeometry();
    this.buildStations();
    this.buildPracticeCorner();
  }

  private buildBunkerGeometry(): void {
    const W = this.halfW;
    const D = this.halfD;

    // ── Floor: large poured slabs instead of a fine paver grid ──
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 2 + 2, D * 2 + 2),
      new THREE.MeshStandardMaterial({
        color: 0x8a8d86,
        map: this.assets.getTiledTexture('concrete_c', 4.5, 3.5),
        normalMap: this.assets.getTiledNormalTexture('concrete_c', 4.5, 3.5),
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 0.82,
        metalness: 0.08,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Central platform walkway (Andén 6): dark asphalt with painted safety edges
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 15.5),
      new THREE.MeshStandardMaterial({
        color: 0x56605a,
        map: this.assets.getTiledTexture('asphalt_c', 1.2, 5),
        normalMap: this.assets.getTiledNormalTexture('asphalt_c', 1.2, 5),
        roughness: 0.9,
      })
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.012, -0.8);
    runner.receiveShadow = true;
    this.root.add(runner);
    for (const x of [-1.62, 1.62]) {
      const edge = floorPaint(0.12, 15.5, null, 0xd9a21f, 0.02, 0.7);
      edge.position.x = x;
      edge.position.z = -0.8;
      this.root.add(edge);
    }
    // Tactile warning bands just inside the painted edges, like a real platform
    for (const x of [-1.32, 1.32]) {
      const band = floorPaint(0.34, 15.3, null, 0x8f8a62, 0.019, 0.95);
      band.position.set(x, 0.019, -0.8);
      this.root.add(band);
    }

    // ── Walls: two-tone institutional paint, a yellow trim line and lit caps ──
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x9a9789,
      map: this.assets.getTiledTexture('wall_c', 6, 1.5),
      normalMap: this.assets.getTiledNormalTexture('wall_c', 6, 1.5),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.85,
    });
    // [x, z, width, depth, height]. The south wall faces the camera, so it is a low
    // parapet: at full height it hid Nueve completely when walking near it.
    const walls: [number, number, number, number, number][] = [
      [0, -D - 0.5, W * 2 + 2, 1.0, 3.6],
      [0, D + 0.5, W * 2 + 2, 1.0, 0.6],
      [-W - 0.5, 0, 1.0, D * 2 + 2, 3.6],
      [W + 0.5, 0, 1.0, D * 2 + 2, 3.6],
    ];
    const capMat = stdMat(0x5a6260, 0.6, 0.45);
    for (const [x, z, w, d, h] of walls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      m.position.set(x, h / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.root.add(m);
      // Metal cap so the wall tops read as a clean frame from the overhead camera
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08), capMat);
      cap.position.set(x, h + 0.06, z);
      cap.receiveShadow = true;
      this.root.add(cap);
    }

    // Lower wall band (dado) in faded green with a yellow line, on the three tall walls
    const dadoMat = stdMat(0x3f5a50, 0.75, 0.1);
    const trimMat = stdMat(0xd9a21f, 0.6, 0.05);
    const dadoH = 1.15;
    const north = new THREE.Group();
    north.add(new THREE.Mesh(new THREE.BoxGeometry(W * 2, dadoH, 0.04), dadoMat));
    const nTrim = new THREE.Mesh(new THREE.BoxGeometry(W * 2, 0.07, 0.05), trimMat);
    nTrim.position.y = dadoH / 2;
    north.add(nTrim);
    north.position.set(0, dadoH / 2, -D + 0.02);
    this.root.add(north);
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, dadoH, D * 2), dadoMat));
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, D * 2), trimMat);
      t.position.y = dadoH / 2;
      g.add(t);
      g.position.set(side * (W - 0.02), dadoH / 2, 0);
      g.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));
      this.root.add(g);
    }
    north.traverse((o) => ((o as THREE.Mesh).receiveShadow = true));

    // Fake contact shadow where floor meets wall
    const edgeTex = edgeShadeTexture();
    const shade = (len: number, x: number, z: number, angle: number) => {
      const s = floorDecal(len, 1.3, edgeTex, 0x000000, 0.45, 0.015);
      s.rotation.set(-Math.PI / 2, 0, angle);
      s.position.set(x, 0.015, z);
      this.root.add(s);
    };
    shade(W * 2, 0, -D + 0.65, 0);
    shade(D * 2, -W + 0.65, 0, Math.PI / 2);
    shade(D * 2, W - 0.65, 0, -Math.PI / 2);

    // Concrete pillars with hazard-striped feet, conduit runs along the walls
    const pipeMat = stdMat(0x4b5a5c, 0.5, 0.55);
    const pillarMat = stdMat(0x8d8b80, 0.85, 0.05);
    const hazardMat = new THREE.MeshStandardMaterial({ map: hazardTexture() ?? null, color: 0xffffff, roughness: 0.7 });
    for (const py of [2.35, 2.75]) {
      const nPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, W * 2, 8), pipeMat);
      nPipe.rotation.z = Math.PI / 2;
      nPipe.position.set(0, py, -D + 0.14);
      const wPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, D * 2, 8), pipeMat);
      wPipe.rotation.x = Math.PI / 2;
      wPipe.position.set(-W + 0.14, py, 0);
      const ePipe = wPipe.clone();
      ePipe.position.x = W - 0.14;
      this.root.add(nPipe, wPipe, ePipe);
    }
    for (const px of [-8.5, -4.5, 4.5, 8.5]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.6, 0.45), pillarMat);
      pil.position.set(px, 1.8, -D + 0.22);
      pil.castShadow = true;
      pil.receiveShadow = true;
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.55, 0.48), hazardMat);
      foot.position.set(px, 0.275, -D + 0.22);
      this.root.add(pil, foot);
    }
    // Pillar ribs down the side walls
    for (const pz of [-4.4, 5.0]) {
      for (const side of [-1, 1]) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.6, 0.5), pillarMat);
        rib.position.set(side * (W - 0.2), 1.8, pz);
        rib.castShadow = true;
        rib.receiveShadow = true;
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.55, 0.53), hazardMat);
        foot.position.set(side * (W - 0.2), 0.275, pz);
        this.root.add(rib, foot);
      }
    }

    // Corner supply crates & drums tucked along unused edges
    for (const [bx, bz, key, h] of [
      [-10.6, -7.8, 'prop_box', 1.25],
      [10.6, -7.8, 'prop_box', 1.25],
      [-10.4, 7.8, 'prop_oil_barrel', 1.05],
      [10.5, 7.8, 'prop_box', 1.15],
    ] as const) {
      const c = this.assets.instantiateNormalized(key, h, { groundY: true, centerXZ: true });
      c.position.set(bx, 0, bz);
      this.root.add(c);
    }

    // Ceiling lamp pools. Same count as before (no extra shader cost); warmer and better placed.
    for (const [lx, lz, col, intensity] of [
      [-6.5, -3.0, 0xffcf8a, 8],
      [6.5, -3.0, 0xffcf8a, 8],
      [-6.5, 4.5, 0xffbe70, 7.5],
      [7.0, 3.8, 0xbfe8ff, 6],
      [0, 5.2, 0xffd59a, 8],
    ] as [number, number, number, number][]) {
      const pt = new THREE.PointLight(col, intensity, 15, 1.6);
      pt.position.set(lx, 4.2, lz);
      this.root.add(pt);
    }

    this.buildDressing();
  }

  /** Set dressing that makes the refuge feel lived in: shelving, lockers, notices, lights, stains. */
  private buildDressing(): void {
    const W = this.halfW;
    const D = this.halfD;

    // ── North wall ──
    // Big stencilled sector name either side of the blast door
    const signMat = (text: string) =>
      new THREE.MeshStandardMaterial({
        map: stencilTexture(text, '#e8e0c8', { w: 512, h: 128 }) ?? null,
        transparent: true,
        roughness: 0.9,
        depthWrite: false,
      });
    const andenSign = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.78), signMat('ANDÉN 6'));
    andenSign.position.set(-6.5, 3.05, -D + 0.03);
    this.root.add(andenSign);
    const juncoSign = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.78), signMat('P. JUNCO'));
    juncoSign.position.set(6.5, 3.05, -D + 0.03);
    this.root.add(juncoSign);

    // Stocked shelving between the pillars
    for (const [x, seed] of [
      [-6.5, 3],
      [6.5, 8],
    ] as const) {
      const shelf = buildShelf(2.6, seed);
      shelf.position.set(x, 0, -D + 0.34);
      this.root.add(shelf);
      this.registerObstacle(x, -D + 0.34, 2.6, 0.6);
    }

    // Notice boards flanking the door
    const cork = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.0, 0.05),
      new THREE.MeshStandardMaterial({ map: corkBoardTexture() ?? null, roughness: 0.95 })
    );
    cork.position.set(-3.1, 1.75, -D + 0.05);
    this.root.add(cork);
    const ext = buildExtinguisher();
    ext.position.set(3.0, 0.75, -D);
    this.root.add(ext);
    const fuse = buildFuseBox();
    fuse.position.set(3.75, 1.6, -D);
    this.root.add(fuse);
    this.fuseLamp = fuse.userData.lamp as THREE.Mesh;

    // Caged wall lamps (bloom, no light cost)
    for (const x of [-2.6, 2.6, -10.6, 10.6]) {
      const lamp = buildWallLamp();
      lamp.position.set(x, 2.95, -D);
      this.root.add(lamp);
    }
    for (const z of [-2.0, 3.2]) {
      const l = buildWallLamp();
      l.rotation.y = Math.PI / 2;
      l.position.set(-W, 2.95, z);
      this.root.add(l);
      const r = buildWallLamp(0xd8f0ff);
      r.rotation.y = -Math.PI / 2;
      r.position.set(W, 2.95, z);
      this.root.add(r);
    }

    // Festoon of warm bulbs strung pillar to pillar along the back wall
    const yTop = 3.3;
    const zLights = -D + 0.5;
    const bulbPalette = [0xffc06a, 0xffd89a, 0xffb050, 0xffe2b0, 0xff9a4a];
    for (const xs of [
      [-11.6, -8.5, -4.5, -2.3],
      [2.3, 4.5, 8.5, 11.6],
    ]) {
      const festoon = buildStringLights(xs.map((x) => new THREE.Vector3(x, yTop, zLights)), 0.32, 0.42, bulbPalette);
      this.root.add(festoon);
    }

    // ── West wall: row of lockers between the stash and the workbench ──
    const lockers = buildLockers(6, 4);
    lockers.rotation.y = Math.PI / 2;
    lockers.position.set(-W + 0.3, 0, -0.9);
    this.root.add(lockers);
    this.registerObstacle(-W + 0.3, -0.9, 0.6, 3.8);
    const westBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.6),
      signMat('TAQUILLAS')
    );
    westBoard.rotation.y = Math.PI / 2;
    westBoard.position.set(-W + 0.03, 2.55, -0.9);
    this.root.add(westBoard);

    // ── East wall: hazard backboard behind the shooting lane, fuse box near the terminal ──
    const backboard = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 0.4),
      new THREE.MeshStandardMaterial({ map: hazardTexture() ?? null, roughness: 0.7 })
    );
    backboard.rotation.y = -Math.PI / 2;
    backboard.position.set(W - 0.03, 2.0, 0.6);
    this.root.add(backboard);
    const eastFuse = buildFuseBox();
    eastFuse.rotation.y = -Math.PI / 2;
    eastFuse.position.set(W, 1.5, 3.4);
    this.root.add(eastFuse);

    // ── Lounge by the contracts table: rug and a sagging sofa ──
    const rug = floorPaint(4.4, 3.2, rugTexture(), 0xffffff, 0.025, 0.95);
    rug.position.set(0, 0.025, 7.0);
    this.root.add(rug);
    const sofa = buildSofa();
    sofa.rotation.y = -Math.PI * 0.08;
    sofa.position.set(3.9, 0, 8.35);
    this.root.add(sofa);
    this.registerObstacle(3.9, 8.35, 2.3, 1.0);
    const sideCrate = this.assets.instantiateNormalized('prop_box', 0.6, { groundY: true, centerXZ: true });
    sideCrate.position.set(5.5, 0, 8.4);
    this.root.add(sideCrate);
    const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.22, 12, 1, true), glowMat(0xffb35c, 1.6));
    lampShade.position.set(5.5, 0.95, 8.4);
    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), stdMat(0x2b2b2b, 0.5, 0.6));
    lampPole.position.set(5.5, 0.72, 8.4);
    this.root.add(lampShade, lampPole);
    const lampPool = floorDecal(2.4, 2.4, softBlobTexture(), 0xffa040, 0.16, 0.03, THREE.AdditiveBlending);
    lampPool.position.set(5.2, 0.03, 8.0);
    this.root.add(lampPool);

    // ── Pallet of supplies in the empty south-east pocket ──
    const pallet = buildPallet(5);
    pallet.rotation.y = 0.1;
    pallet.position.set(8.0, 0, 8.4);
    this.root.add(pallet);
    this.registerObstacle(8.0, 8.4, 1.3, 1.2);
    const drums: [number, number][] = [
      [11.5, -6.6],
      [11.5, -5.9],
      [-11.5, 6.9],
    ];
    for (const [x, z] of drums) {
      const drum = this.assets.instantiateNormalized('prop_oil_barrel', 0.95, { groundY: true, centerXZ: true });
      drum.position.set(x, 0, z);
      drum.rotation.y = x * 0.7;
      this.root.add(drum);
    }
    this.registerObstacle(11.5, -6.25, 0.9, 1.6);
    this.registerObstacle(-11.5, 6.9, 0.9, 0.9);

    // ── Floor storytelling: drains, damp and oil stains, hazard strip at the door ──
    for (const [x, z] of [
      [-3.0, 3.2],
      [3.0, -3.4],
      [-6.0, -7.4],
    ] as const) {
      const drain = buildDrain();
      drain.position.set(x, 0, z);
      this.root.add(drain);
      const damp = floorDecal(2.2, 2.2, stainTexture(Math.round(x * 10 + z)), 0x0b1214, 0.55, 0.016);
      damp.position.set(x, 0.016, z);
      this.root.add(damp);
    }
    for (const [x, z, s, seed] of [
      [-8.0, 6.6, 1.8, 41],
      [8.6, -2.5, 1.4, 42],
      [-5.6, -5.6, 1.2, 43],
      [5.4, 6.2, 1.5, 44],
      [10.4, 7.0, 1.6, 45],
    ] as const) {
      const oil = floorDecal(s, s, stainTexture(seed), 0x050605, 0.5, 0.017);
      oil.position.set(x, 0.017, z);
      oil.rotation.z = seed;
      this.root.add(oil);
    }
  }

  private addStationRing(x: number, z: number, color: THREE.Color, radius = 1.45): THREE.Mesh {
    // Painted floor marker: faint fill, crisp rim with four notches and a short glow
    const muted = color.clone().multiplyScalar(0.5);
    const ring = new THREE.Mesh(
      new THREE.CircleGeometry(radius * 1.06, 48),
      new THREE.MeshBasicMaterial({
        color: muted,
        map: stationRingTexture() ?? null,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.028, z);
    ring.renderOrder = 2;
    this.root.add(ring);
    return ring;
  }

  private registerObstacle(x: number, z: number, w: number, d: number): void {
    this.obstacles.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      height: 2.2,
      blocksBullets: true,
      active: true,
    });
  }

  private buildStations(): void {
    // 1. NORTH BLAST DOOR: Deploy Selector
    this.buildBlastDoor();

    this.gateLight = new THREE.PointLight(0x4ade80, 6.5, 12);
    this.gateLight.position.set(0, 2.2, -7.6);
    this.root.add(this.gateLight);

    this.stations.push({
      id: 'deploy_gate',
      label: 'Compuerta Norte · Salir a Saquear',
      subtitle: 'Compuerta del Andén 6',
      position: new THREE.Vector3(0, 0, -7.2),
      interactRadius: 3.1,
      ring: this.addStationRing(0, -7.2, new THREE.Color(0.35, 2.2, 0.85), 1.65),
    });

    // 2. WEST-NORTH: Taquilla / Almacén
    const chest = this.assets.instantiateNormalized('loot_chest', 0.95);
    chest.position.set(-9.2, 0, -3.5);
    this.root.add(chest);
    const rack = this.assets.instantiateNormalized('bunker_gunrack', 2.2, { rotateY: Math.PI / 2 });
    rack.position.set(-10.2, 0, -5.8);
    this.root.add(rack);
    this.registerObstacle(-9.4, -4.4, 2.4, 3.6);

    this.stations.push({
      id: 'stash',
      label: 'Taquilla y Caja Segura Anti-Hacienda',
      subtitle: 'Organizar equipo y botín',
      position: new THREE.Vector3(-7.2, 0, -3.5),
      interactRadius: 2.6,
      ring: this.addStationRing(-7.2, -3.5, new THREE.Color(2.2, 1.75, 0.3), 1.35),
    });

    // 3. EAST-NORTH: Puesto Balicero (Mercado y Armería)
    const market = this.assets.instantiateNormalized('bunker_market', 2.3, { rotateY: -Math.PI / 2 });
    market.position.set(9.4, 0, -4.4);
    this.root.add(market);
    this.registerObstacle(9.4, -4.4, 2.6, 3.2);

    const xavierBuilt = this.assets.buildDuckCharacter('scav');
    const xavier = xavierBuilt.group;
    xavier.position.set(8.2, 0, -4.3);
    xavier.rotation.y = -Math.PI / 2;
    this.root.add(xavier);
    this.npcPivots.push({ group: xavier, rig: xavierBuilt.rig });

    this.stations.push({
      id: 'xavier_shop',
      label: 'Xavier · Bazar & Trapicheo',
      subtitle: 'Armería y suministros',
      position: new THREE.Vector3(6.8, 0, -4.3),
      interactRadius: 2.6,
      ring: this.addStationRing(6.8, -4.3, new THREE.Color(2.3, 1.4, 0.25), 1.35),
    });

    // 4. WEST-SOUTH: Taller de Teo (with visible upgrade attachments — Polish #8!)
    const wb = this.assets.instantiateNormalized('prop_workbench', 1.65, { rotateY: Math.PI / 2 });
    wb.position.set(-9.2, 0, 4.4);
    this.root.add(wb);
    this.registerObstacle(-9.2, 4.4, 2.2, 2.8);

    this.teoUpgradeVisuals = new THREE.Group();
    this.teoUpgradeVisuals.position.set(-9.2, 0, 4.4);
    const calScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.55, 0.72),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 2.5) })
    );
    calScreen.position.set(0.38, 1.45, 0);
    this.teoUpgradeVisuals.add(calScreen);
    const calLight = new THREE.PointLight(0x38bdf8, 5.2, 8);
    calLight.position.set(0.8, 1.8, 0);
    this.teoUpgradeVisuals.add(calLight);
    const brassGear = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.06, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.75, roughness: 0.25 })
    );
    brassGear.position.set(0.1, 1.25, -0.58);
    this.teoUpgradeVisuals.add(brassGear);
    this.teoUpgradeVisuals.visible = false;
    this.root.add(this.teoUpgradeVisuals);

    this.stations.push({
      id: 'workbench',
      label: 'Taller Cuñado de Teo · Banco',
      subtitle: 'Fabricar, mods y reparar blindaje',
      position: new THREE.Vector3(-7.2, 0, 4.4),
      interactRadius: 2.6,
      ring: this.addStationRing(-7.2, 4.4, new THREE.Color(0.45, 1.55, 2.3), 1.35),
    });

    // 5. CENTER-SOUTH: Mesa de Encargos y Descanso
    const table = this.assets.instantiateNormalized('bunker_table', 1.3);
    table.position.set(0, 0, 6.8);
    this.root.add(table);
    this.registerObstacle(0, 6.8, 2.6, 1.8);

    this.stations.push({
      id: 'jeff_quests',
      label: 'Mesa de Marrones, Encargos y Siesta',
      subtitle: 'Cobrar contratos y recuperar 100 %',
      position: new THREE.Vector3(0, 0, 4.8),
      interactRadius: 2.6,
      ring: this.addStationRing(0, 4.8, new THREE.Color(0.55, 2.1, 1.1), 1.45),
    });

    // 6. EAST-SOUTH: Terminal ATM & Mejoras
    const atm = this.assets.instantiateNormalized('bunker_atm', 2.0, { rotateY: -Math.PI / 2 });
    atm.position.set(9.4, 0, 5.4);
    this.root.add(atm);
    this.registerObstacle(9.4, 5.4, 2.0, 2.0);

    this.stations.push({
      id: 'atm_perks',
      label: 'Terminal · Chanchullos y Mejoras',
      subtitle: 'Vitalidad, mochila, daño y recarga',
      position: new THREE.Vector3(7.4, 0, 5.4),
      interactRadius: 2.6,
      ring: this.addStationRing(7.4, 5.4, new THREE.Color(1.4, 0.85, 2.3), 1.35),
    });

    // 7. CENTER-WEST: Mara beside Andén 6 Radio Console + Tape Player (Polish #27!)
    const radioGroup = new THREE.Group();
    radioGroup.position.set(-4.3, 0, -0.5);
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.86, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.45 })
    );
    desk.position.y = 0.43;
    desk.castShadow = true;
    radioGroup.add(desk);

    const transceiver = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.46, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.55 })
    );
    transceiver.position.set(-0.15, 1.09, 0);
    radioGroup.add(transceiver);

    this.maraTapeDeckGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.16, 0.34),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 0.3) })
    );
    this.maraTapeDeckGlow.position.set(0.42, 0.96, 0.08);
    this.maraTapeDeckGlow.visible = false;
    radioGroup.add(this.maraTapeDeckGlow);

    // Trophy unlocked after defeating Don Rodrigo & delivering the Official Seal
    this.rodrigoTrophyVisual = new THREE.Group();
    this.rodrigoTrophyVisual.position.set(-0.52, 0.92, 0.12);
    const sealMesh = this.assets.instantiateNormalized('prop_stamp_desk', 0.55, { groundY: true, centerXZ: true });
    const trophyGlow = new THREE.PointLight(0xfacc15, 2.8, 5);
    trophyGlow.position.set(0, 0.7, 0.2);
    this.rodrigoTrophyVisual.add(sealMesh, trophyGlow);
    this.rodrigoTrophyVisual.visible = false;
    radioGroup.add(this.rodrigoTrophyVisual);

    // Base Upgrade: Minero de Bitcoin beside ATM
    this.miningVisual = new THREE.Group();
    this.miningVisual.position.set(8.6, 0, 2.7);
    const minerRig = this.assets.instantiateNormalized('prop_printer', 1.25, { groundY: true, centerXZ: true });
    this.miningCoinVisual = this.assets.instantiateNormalized('prop_bitcoin', 0.45, { groundY: false, centerXZ: true });
    this.miningCoinVisual.position.set(0, 1.48, 0);
    const miningLight = new THREE.PointLight(0xf59e0b, 2.6, 5);
    miningLight.position.set(0, 1.5, 0.25);
    this.miningVisual.add(minerRig, this.miningCoinVisual, miningLight);
    this.miningVisual.visible = false;
    this.root.add(this.miningVisual);

    // Base Upgrade: Estación Médica beside Teo/Mara
    this.medStationVisual = new THREE.Group();
    this.medStationVisual.position.set(-7.6, 0, -3.8);
    const medMesh = this.assets.instantiateNormalized('prop_med_station', 1.55, { groundY: true, centerXZ: true });
    const medLight = new THREE.PointLight(0x22c55e, 2.5, 5.5);
    medLight.position.set(0.3, 1.35, 0.2);
    this.medStationVisual.add(medMesh, medLight);
    this.medStationVisual.visible = false;
    this.root.add(this.medStationVisual);

    this.radioLed = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 10, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 0.45, 0.3) })
    );
    this.radioLed.position.set(-0.46, 2.1, -0.1);
    radioGroup.add(this.radioLed);

    const radioLight = new THREE.PointLight(0x38bdf8, 4.0, 9);
    radioLight.position.set(0.2, 2.0, 0.4);
    radioGroup.add(radioLight);
    this.root.add(radioGroup);
    this.registerObstacle(-4.3, -0.5, 1.6, 1.1);

    const maraBuilt = this.assets.buildDuckCharacter('mara');
    const mara = maraBuilt.group;
    mara.position.set(-3.1, 0, -0.45);
    mara.rotation.y = Math.PI * 0.45;
    this.root.add(mara);
    this.maraGroup = mara;
    this.npcPivots.push({ group: mara, rig: maraBuilt.rig });

    this.maraMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.0, 0.35) })
    );
    this.maraMarker.position.set(-3.1, 2.35, -0.45);
    this.maraMarker.visible = false;
    this.root.add(this.maraMarker);

    this.stations.push({
      id: 'mara_radio',
      label: 'Mara · Radio',
      subtitle: 'Encargos principales del Andén 6',
      position: new THREE.Vector3(-2.3, 0, -0.2),
      interactRadius: 2.75,
      ring: this.addStationRing(-2.3, -0.2, new THREE.Color(0.35, 2.1, 2.4), 1.4),
    });

    // 8. WEST-MID: Teo beside the Workbench + Personal Photo Frame & Warm Lamp (Idea 18)
    const teoBuilt = this.assets.buildDuckCharacter('teo');
    const teo = teoBuilt.group;
    teo.position.set(-7.6, 0, 2.0);
    teo.rotation.y = Math.PI * 0.38;
    this.root.add(teo);
    this.teoGroup = teo;
    this.npcPivots.push({ group: teo, rig: teoBuilt.rig });

    this.teoPhotoVisuals = new THREE.Group();
    this.teoPhotoVisuals.position.set(-9.0, 1.05, 5.25);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.44, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.45, metalness: 0.3 })
    );
    this.teoPhotoVisuals.add(frame);
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.36),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
    );
    pic.position.set(0.065, 0, 0);
    pic.rotation.y = Math.PI / 2;
    this.teoPhotoVisuals.add(pic);
    const warmLamp = new THREE.PointLight(0xffd28a, 4.5, 6);
    warmLamp.position.set(0.45, 0.65, 0);
    this.teoPhotoVisuals.add(warmLamp);
    this.teoPhotoVisuals.visible = false;
    this.root.add(this.teoPhotoVisuals);

    // Cafetera Nuclear de Salas VIP (visible beside Teo's bench once rescued from Gestoría!)
    this.coffeeMachineVisual = new THREE.Group();
    this.coffeeMachineVisual.position.set(-6.9, 0.96, 4.95);
    const coffeeMesh = this.assets.instantiateNormalized('prop_coffee_machine', 0.72, { groundY: true, centerXZ: true });
    const coffeeLight = new THREE.PointLight(0x4ade80, 3.6, 5.5);
    coffeeLight.position.set(0, 0.65, 0.1);
    this.coffeeMachineVisual.add(coffeeMesh, coffeeLight);
    this.coffeeMachineVisual.visible = false;
    this.root.add(this.coffeeMachineVisual);

    this.stations.push({
      id: 'teo_bench',
      label: 'Teo · Mecánico',
      subtitle: 'Charlar, favor personal y taller',
      position: new THREE.Vector3(-6.1, 0, 2.0),
      interactRadius: 2.5,
      ring: this.addStationRing(-6.1, 2.0, new THREE.Color(2.4, 1.45, 0.3), 1.25),
    });

    // 9. SOUTH-WEST CORNER: Braulio & Farewell Note (Idea 20)
    const braulioCrate = this.assets.instantiateNormalized('prop_box', 0.9, { groundY: true, centerXZ: true });
    braulioCrate.position.set(-5.2, 0, 7.6);
    this.root.add(braulioCrate);
    this.registerObstacle(-5.2, 7.6, 1.2, 1.2);

    const braulioBuilt = this.assets.buildDuckCharacter('braulio');
    this.braulioGroup = braulioBuilt.group;
    this.braulioGroup.position.set(-4.1, 0, 7.2);
    this.braulioGroup.rotation.y = Math.PI * 0.75;
    this.root.add(this.braulioGroup);
    this.npcPivots.push({ group: this.braulioGroup, rig: braulioBuilt.rig });

    this.braulioFarewellNote = new THREE.Group();
    this.braulioFarewellNote.position.set(-5.2, 0.94, 7.6);
    const notePaper = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.04, 0.34),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    this.braulioFarewellNote.add(notePaper);
    const noteLight = new THREE.PointLight(0xfacc15, 2.6, 4.5);
    noteLight.position.set(0, 0.45, 0);
    this.braulioFarewellNote.add(noteLight);
    this.braulioFarewellNote.visible = false;
    this.root.add(this.braulioFarewellNote);

    this.braulioRepairedBeacon = this.assets.instantiateNormalized('prop_beacon', 1.25, { groundY: true, centerXZ: true }) as unknown as THREE.Mesh;
    this.braulioRepairedBeacon.position.set(-5.2, 0.92, 7.6);
    this.braulioRepairedBeacon.visible = false;
    this.root.add(this.braulioRepairedBeacon);

    this.braulioStation = {
      id: 'braulio_camp',
      label: 'Braulio · Boyas',
      subtitle: 'Técnico de boyas · Estación Sur',
      position: new THREE.Vector3(-3.8, 0, 6.2),
      interactRadius: 2.4,
      ring: this.addStationRing(-3.8, 6.2, new THREE.Color(2.1, 1.85, 0.4), 1.15),
    };
    this.stations.push(this.braulioStation);

    // 10. NORTH-EAST CORNER: Rescued Lina Corner (Idea 4 — visible only when rescued!)
    this.linaGroup = new THREE.Group();
    const linaDuckBuilt = this.assets.buildDuckCharacter('survivor');
    const linaDuck = linaDuckBuilt.group;
    linaDuck.position.set(3.8, 0, -6.2);
    linaDuck.rotation.y = -Math.PI * 0.35;
    this.linaGroup.add(linaDuck);
    this.npcPivots.push({ group: linaDuck, rig: linaDuckBuilt.rig });
    const linaLantern = new THREE.PointLight(0x4ade80, 3.8, 6);
    linaLantern.position.set(3.8, 1.6, -6.2);
    this.linaGroup.add(linaLantern);
    this.linaGroup.visible = false;
    this.root.add(this.linaGroup);

    this.linaStation = {
      id: 'lina_corner',
      label: 'Lina · Balicera',
      subtitle: 'Rescatada de Bajamar',
      position: new THREE.Vector3(3.4, 0, -5.1),
      interactRadius: 0, // Enabled when rescued!
      ring: this.addStationRing(3.4, -5.1, new THREE.Color(0.45, 2.2, 1.3), 1.1),
    };
    this.linaStation.ring.visible = false;
    this.stations.push(this.linaStation);
  }

  /** North blast door (deploy gate): hazard-striped jambs, ribbed steel slab, lit exit sign. */
  private buildBlastDoor(): void {
    const D = this.halfD;
    const wallZ = -D;

    const recess = new THREE.Mesh(new THREE.BoxGeometry(3.5, 3.0, 0.1), stdMat(0x0d1110, 0.95, 0));
    recess.position.set(0, 1.5, wallZ + 0.03);
    this.root.add(recess);

    const slabTex = doorTexture();
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(3.3, 2.85, 0.16),
      new THREE.MeshStandardMaterial({ map: slabTex ?? null, color: 0xc8cfcc, roughness: 0.55, metalness: 0.55 })
    );
    slab.position.set(0, 1.45, wallZ + 0.14);
    slab.castShadow = true;
    slab.receiveShadow = true;
    this.root.add(slab);
    // Locking wheel
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 20), stdMat(0xa8a08a, 0.4, 0.8));
    wheel.position.set(0, 0.95, wallZ + 0.25);
    this.root.add(wheel);

    const baseHazard = hazardTexture();
    const jambTex = baseHazard ? baseHazard.clone() : null;
    if (jambTex) {
      jambTex.repeat.set(1, 5);
      jambTex.rotation = Math.PI / 2;
      jambTex.needsUpdate = true;
    }
    const jambMat = new THREE.MeshStandardMaterial({ map: jambTex ?? null, roughness: 0.65, metalness: 0.2 });
    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.1, 0.62), jambMat);
      jamb.position.set(sx * 1.9, 1.55, wallZ + 0.31);
      jamb.castShadow = true;
      jamb.receiveShadow = true;
      this.root.add(jamb);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.5, 0.7), stdMat(0x3b4442, 0.55, 0.6));
    header.position.set(0, 3.32, wallZ + 0.35);
    header.castShadow = true;
    this.root.add(header);

    // Lit exit sign on the header
    const signTex = stencilTexture('SALIDA', '#06200f', { w: 256, h: 64, bg: '#7cf0a6', worn: false });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.36),
      new THREE.MeshBasicMaterial({ map: signTex ?? null, color: new THREE.Color(1.8, 1.8, 1.8) })
    );
    sign.position.set(0, 3.32, wallZ + 0.71);
    this.root.add(sign);

    // Green light leaking under the door and a status bar across the header
    this.gateStrip = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.05, 0.04), glowMat(0x4ade80, 2.6));
    this.gateStrip.position.set(0, 0.04, wallZ + 0.24);
    this.root.add(this.gateStrip);
    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.05, 0.03), glowMat(0x4ade80, 2.0));
    statusBar.position.set(0, 3.06, wallZ + 0.71);
    this.root.add(statusBar);

    // Painted threshold and a soft green pool on the floor
    const thTex = baseHazard ? baseHazard.clone() : null;
    if (thTex) {
      thTex.repeat.set(5, 1);
      thTex.needsUpdate = true;
    }
    const threshold = floorPaint(4.3, 0.42, thTex, 0xffffff, 0.024, 0.7);
    threshold.position.set(0, 0.024, wallZ + 0.85);
    this.root.add(threshold);
    this.gateFloorGlow = floorDecal(4.6, 3.4, softBlobTexture(), 0x4ade80, 0.22, 0.032, THREE.AdditiveBlending);
    this.gateFloorGlow.position.set(0, 0.032, wallZ + 1.4);
    this.root.add(this.gateFloorGlow);
  }

  /** Polish #11: Practice Corner in the Refuge with 2 targets (unarmored & armored)! */
  private buildPracticeCorner(): void {
    const pad = floorPaint(7.0, 4.0, laneTexture(), 0xffffff, 0.024, 0.9);
    pad.position.set(7.6, 0.024, 0.6);
    this.root.add(pad);

    // Yellow firing line stripe
    const line = floorPaint(0.18, 3.8, null, 0xfacc15, 0.03, 0.6);
    line.position.set(4.3, 0.03, 0.6);
    this.root.add(line);
    const laneLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.55),
      new THREE.MeshBasicMaterial({
        map: stencilTexture('POLÍGONO', '#e8e0c8', { w: 512, h: 128 }) ?? null,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      })
    );
    laneLabel.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    laneLabel.position.set(4.75, 0.034, 0.6);
    this.root.add(laneLabel);

    // Sandbag backstop behind the targets
    const backstop = buildSandbagWall(4.0, 3, 17);
    backstop.rotation.y = Math.PI / 2;
    backstop.position.set(11.75, 0, 0.6);
    this.root.add(backstop);
    this.registerObstacle(11.75, 0.6, 0.5, 4.0);

    const wood = stdMat(0x9a7448, 0.85, 0.02);
    const makeDummy = (id: string, x: number, z: number, armored: boolean) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.14, 12), stdMat(0x2b3436, 0.6, 0.5));
      base.position.y = 0.07;
      g.add(base);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), stdMat(0x3b4442, 0.5, 0.6));
      post.position.y = 0.38;
      g.add(post);

      // Plywood duck silhouette facing the firing line (-X)
      const torso = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.85, 0.66),
        armored ? stdMat(0x4f7f96, 0.4, 0.65) : wood
      );
      torso.position.y = 0.98;
      torso.castShadow = true;
      g.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), wood);
      head.scale.set(0.75, 1, 1);
      head.position.y = 1.58;
      head.castShadow = true;
      g.add(head);
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.16), stdMat(0xe07a1f, 0.6, 0.05));
      beak.position.set(-0.22, 1.55, 0);
      g.add(beak);
      if (armored) {
        const helmet = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
          stdMat(0x3c5a68, 0.35, 0.7)
        );
        helmet.position.y = 1.62;
        g.add(helmet);
      }

      const bullseye = new THREE.Mesh(
        new THREE.RingGeometry(0.06, 0.2, 20),
        new THREE.MeshBasicMaterial({ color: armored ? 0xf59e0b : 0xef4444, side: THREE.DoubleSide })
      );
      bullseye.position.set(-0.085, 1.0, 0);
      bullseye.rotation.y = -Math.PI / 2;
      g.add(bullseye);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.035, 12), new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide }));
      dot.position.set(-0.086, 1.0, 0);
      dot.rotation.y = -Math.PI / 2;
      g.add(dot);

      g.position.set(x, 0, z);
      this.root.add(g);
      this.registerObstacle(x, z, 0.7, 0.7);
      this.practiceDummies.push({
        id,
        position: new THREE.Vector3(x, 0, z),
        radius: 0.55,
        armored,
        mesh: g,
        hitTimer: 0,
      });
    };

    makeDummy('dummy_unarmored', 10.6, -0.45, false);
    makeDummy('dummy_armored', 10.6, 1.65, true);
  }

  public isInPracticeZone(pos: THREE.Vector3): boolean {
    return (
      pos.x >= this.practiceZone.minX &&
      pos.x <= this.practiceZone.maxX &&
      pos.z >= this.practiceZone.minZ &&
      pos.z <= this.practiceZone.maxZ
    );
  }

  public setMaraAttention(active: boolean): void {
    if (this.maraMarker) this.maraMarker.visible = active;
  }

  public setMaraTapeReady(ready: boolean): void {
    if (this.maraTapeDeckGlow) this.maraTapeDeckGlow.visible = ready;
  }

  public setTeoBenchUpgraded(upgraded: boolean): void {
    if (this.teoUpgradeVisuals) this.teoUpgradeVisuals.visible = upgraded;
  }

  /** Syncs Refuge Routines (Idea 19) and persistent Andén 6 consequences (Ideas 4, 18, 20 & Sectors 03-04). */
  public applyRefugeConsequences(
    routine: RefugeRoutineId,
    ws: BajamarWorldPersistentState,
    extra?: {
      coffeeInstalled?: boolean;
      rodrigoDefeated?: boolean;
      miningLevel?: number;
      medStationLevel?: number;
    }
  ): void {
    this.currentRoutine = routine;

    // Idea 18: Teo's framed photo & warm lamp
    if (this.teoPhotoVisuals) {
      this.teoPhotoVisuals.visible = ws.teoPhotoStage === 'delivered';
    }
    if (this.coffeeMachineVisual) {
      this.coffeeMachineVisual.visible = Boolean(extra?.coffeeInstalled);
    }
    if (this.rodrigoTrophyVisual) {
      this.rodrigoTrophyVisual.visible = Boolean(extra?.rodrigoDefeated);
    }
    if (this.miningVisual) {
      this.miningVisual.visible = (extra?.miningLevel ?? 0) > 0;
    }
    if (this.medStationVisual) {
      this.medStationVisual.visible = (extra?.medStationLevel ?? 0) > 0;
    }

    // Idea 4: Lina rescued corner
    const linaRescued = ws.linaEscortOutcome === 'rescued';
    if (this.linaGroup) this.linaGroup.visible = linaRescued;
    if (this.linaStation) {
      this.linaStation.ring.visible = linaRescued;
      this.linaStation.interactRadius = linaRescued ? 2.45 : 0;
    }

    // Idea 20: Braulio present vs departed (leaves farewell note)
    const braulioGone = ws.braulioStage === 'departed';
    if (this.braulioGroup) this.braulioGroup.visible = !braulioGone;
    if (this.braulioFarewellNote) this.braulioFarewellNote.visible = braulioGone;
    if (this.braulioRepairedBeacon) {
      this.braulioRepairedBeacon.visible = ws.braulioStage === 'helped';
    }
    if (this.braulioStation) {
      this.braulioStation.label = braulioGone ? 'Nota de Braulio' : 'Braulio · Boyas';
      this.braulioStation.subtitle = braulioGone
        ? 'Nota de despedida en la caja'
        : ws.braulioStage === 'warned'
          ? `Se marcha en ${ws.braulioWarningRaidsRemaining} salidas`
          : ws.braulioStage === 'helped'
            ? 'Baliza activa (-25 % tiempo de extracción)'
            : 'Técnico de boyas · Estación Sur';
    }

    // Idea 19: Refuge routines — Mara & Teo move cleanly while keeping all essential quests accessible!
    const maraSt = this.stations.find((s) => s.id === 'mara_radio');
    const teoSt = this.stations.find((s) => s.id === 'teo_bench');
    if (routine === 'radio_watch') {
      this.maraGroup.position.set(-3.1, 0, -0.45);
      this.maraGroup.rotation.y = Math.PI * 0.45;
      this.teoGroup.position.set(-7.6, 0, 2.0);
      this.teoGroup.rotation.y = Math.PI * 0.38;
      this.teoGroup.rotation.z = 0;
      if (maraSt) {
        maraSt.position.set(-2.3, 0, -0.2);
        maraSt.ring.position.set(-2.3, 0.035, -0.2);
        maraSt.subtitle = 'Escuchando la radio · Encargos';
      }
      if (teoSt) {
        teoSt.position.set(-6.1, 0, 2.0);
        teoSt.ring.position.set(-6.1, 0.035, 2.0);
        teoSt.subtitle = 'En el taller · Charlar y mejoras';
      }
    } else if (routine === 'teo_nap') {
      this.maraGroup.position.set(-3.1, 0, -0.45);
      this.maraGroup.rotation.y = Math.PI * 0.45;
      this.teoGroup.position.set(-6.5, 0, 4.9);
      this.teoGroup.rotation.y = Math.PI * 0.25;
      this.teoGroup.rotation.z = 0.22; // Leaning drowsily by the workbench
      if (maraSt) {
        maraSt.position.set(-2.3, 0, -0.2);
        maraSt.ring.position.set(-2.3, 0.035, -0.2);
        maraSt.subtitle = 'Turno de escucha · Encargos';
      }
      if (teoSt) {
        teoSt.position.set(-5.3, 0, 4.7);
        teoSt.ring.position.set(-5.3, 0.035, 4.7);
        teoSt.subtitle = 'Cabeceando junto al banco (accesible)';
      }
    } else {
      // platform_argument: Mara & Teo debating in the central platform aisle!
      this.maraGroup.position.set(-1.35, 0, 1.8);
      this.maraGroup.rotation.y = Math.PI * 0.5;
      this.teoGroup.position.set(1.25, 0, 1.8);
      this.teoGroup.rotation.y = -Math.PI * 0.5;
      this.teoGroup.rotation.z = 0;
      if (maraSt) {
        maraSt.position.set(-1.35, 0, 0.5);
        maraSt.ring.position.set(-1.35, 0.035, 0.5);
        maraSt.subtitle = 'Discutiendo con Teo · Encargos';
      }
      if (teoSt) {
        teoSt.position.set(1.25, 0, 0.5);
        teoSt.ring.position.set(1.25, 0.035, 0.5);
        teoSt.subtitle = 'Discutiendo con Mara · Taller';
      }
    }
    if (this.maraMarker) {
      this.maraMarker.position.x = this.maraGroup.position.x;
      this.maraMarker.position.z = this.maraGroup.position.z;
    }
  }

  public getCurrentRoutine(): RefugeRoutineId {
    return this.currentRoutine;
  }

  public findNearestStation(pos: THREE.Vector3): BunkerStation | null {
    let best: BunkerStation | null = null;
    let bestD = Infinity;
    for (const s of this.stations) {
      const d = s.position.distanceTo(pos);
      if (d <= s.interactRadius && d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  public resolveCollision(pos: THREE.Vector3, radius: number): void {
    pos.x = Math.max(-this.halfW + radius, Math.min(this.halfW - radius, pos.x));
    pos.z = Math.max(-this.halfD + radius, Math.min(this.halfD - radius, pos.z));
    for (let pass = 0; pass < 2; pass++) {
      for (const box of this.obstacles) {
        if (box.active === false) continue;
        const cx = Math.max(box.minX, Math.min(pos.x, box.maxX));
        const cz = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < radius * radius) {
          const d = Math.sqrt(dSq);
          if (d > 0.001) {
            pos.x += (dx / d) * (radius - d);
            pos.z += (dz / d) * (radius - d);
          }
        }
      }
    }
  }

  public update(elapsed: number, dt = 0.016): void {
    const gatePulse = Math.sin(elapsed * 3.5);
    this.gateLight.intensity = 5.5 + gatePulse * 1.4;
    if (this.gateFloorGlow) {
      (this.gateFloorGlow.material as THREE.MeshBasicMaterial).opacity = 0.2 + gatePulse * 0.06;
    }
    if (this.fuseLamp) this.fuseLamp.visible = Math.sin(elapsed * 2.2) > 0.1;
    if (this.radioLed) {
      this.radioLed.visible = Math.sin(elapsed * 4.2) > -0.2;
    }
    if (this.maraMarker && this.maraMarker.visible) {
      this.maraMarker.position.y = 2.38 + Math.sin(elapsed * 4.0) * 0.12;
      this.maraMarker.rotation.y = elapsed * 2.0;
    }
    for (let i = 0; i < this.npcPivots.length; i++) {
      const npc = this.npcPivots[i];
      if (!npc.group.visible) continue;
      animateDuckRig(npc.rig, {
        dt,
        elapsed: elapsed + i * 1.15,
        vx: 0,
        vz: 0,
        facingYaw: npc.group.rotation.y,
        walkPhase: 0,
        idleScanYaw: Math.sin(elapsed * 0.85 + i * 2.1) * 0.24,
      });
    }
    for (let i = 0; i < this.stations.length; i++) {
      const pulse = 1 + Math.sin(elapsed * 3 + i) * 0.04;
      this.stations[i].ring.scale.setScalar(pulse);
    }
    for (const d of this.practiceDummies) {
      if (d.hitTimer > 0) {
        d.hitTimer = Math.max(0, d.hitTimer - dt);
        d.mesh.rotation.z = -Math.sin((d.hitTimer / 0.25) * Math.PI) * 0.32;
      } else {
        d.mesh.rotation.z = 0;
      }
    }
  }
}
