import * as THREE from 'three';
import { ObstacleIndex } from './obstacleQueries';
import type { AssetLibrary, ModelKey } from '../core/assets';
import {
  createInjectorItem,
  createJlabRedKeycardItem,
  rollContainerLoot,
  type GameDatabase,
} from '../data/catalog';
import type {
  ContainerType,
  ExtractionPoint,
  LootContainer,
  ObstacleBox,
  PoiZone,
  SectorId,
  SurfaceType,
  WeaponKey,
} from './types';
import type {
  BajamarResetOptions,
  IRaidWorld,
  MinimapArea,
  MinimapSegment,
  WorldInteractable,
  WorldInteractableKind,
} from './worldTypes';

export const JLAB_SPAWN_POS = new THREE.Vector3(-34, 0, 38);
export const JLAB_CORE_CENTER = new THREE.Vector3(0, 0, -18);

/**
 * Sector 04 · Endgame: Laboratorio J · Núcleo de Tormenta (03:17).
 * - Sur: Esclusa Sur de Contención + Estación Médica de campaña + Conducto de Emergencia SE
 * - Ala Oeste: Sala de Servidores con Tarjeta Roja J-Lab y Pilón Estabilizador Oeste
 * - Bóveda Este: Puerta de Tarjeta Roja J-Lab con Pilón Este, AUG-A3 y Casco Tormenta Nv.5
 * - Centro-Norte: Cámara del Reactor (campo de Tormenta Espacial, Núcleo 03:17, Jefe Final «Koko Tormenta»)
 * - Norte: Teletransportador de Extracción rápida
 */
export class JLabWorld implements IRaidWorld {
  public readonly sectorId: SectorId = 'jlab_tormenta';
  public readonly root = new THREE.Group();
  public readonly obstacles: ObstacleBox[] = [];
  private _obstacleIndex: ObstacleIndex | null = null;
  private get obstacleIndex(): ObstacleIndex {
    return (this._obstacleIndex ??= new ObstacleIndex(this.obstacles, this.arenaHalfSize));
  }
  public readonly arenaHalfSize = 50;
  public readonly spawnPos = JLAB_SPAWN_POS.clone();
  public readonly interactables: WorldInteractable[] = [];
  public readonly minimapBackdropColor = '#0c101b';

  public readonly minimapAreas: MinimapArea[] = [
    { minX: -46, maxX: -20, minZ: 26, maxZ: 46, color: '#1a2334', label: 'Esclusa Sur' },
    { minX: -44, maxX: -14, minZ: -16, maxZ: 18, color: '#1e1b36', label: 'Servidores' },
    { minX: 16, maxX: 44, minZ: -14, maxZ: 20, color: '#2b1929', label: 'Bóveda Roja' },
    { minX: -16, maxX: 16, minZ: -32, maxZ: -2, color: '#2e1640', label: 'Núcleo 03:17' },
    { minX: -12, maxX: 12, minZ: -47, maxZ: -34, color: '#13313a', label: 'Teletransporte' },
    { minX: 26, maxX: 45, minZ: 26, maxZ: 45, color: '#1b2b28', label: 'Conducto SE' },
  ];

  public readonly minimapRoads: MinimapSegment[] = [
    { points: [[-34, 38], [-28, 18], [-28, 2], [-18, -14], [0, -18]], widthM: 4.6, color: '#2b3648' },
    { points: [[-26, 26], [0, 20], [20, 6], [30, 6]], widthM: 4.4, color: '#2b3648' },
    { points: [[0, 20], [0, -2], [0, -40]], widthM: 5.0, color: '#372a4f' },
    { points: [[20, 18], [36, 36]], widthM: 4.0, color: '#263834' },
  ];

  public readonly barrelSpots: [number, number][] = [
    [-22, 24],
    [-36, 12],
    [-19, -4],
    [13, 18],
    [35, 16],
    [14, -10],
    [-12, -26],
    [12, -26],
    [-4, -33],
    [24, -22],
  ];

  public readonly pois: PoiZone[] = [
    { id: 'spawn', name: 'Esclusa Sur de Contención', x: -34, z: 38, radius: 12, danger: 'safe' },
    { id: 'ala_servidores', name: 'Ala Oeste · Servidores J-Lab', x: -28, z: 2, radius: 14, danger: 'medium' },
    { id: 'boveda_roja', name: 'Bóveda Roja de Contención', x: 30, z: 6, radius: 14, danger: 'high' },
    { id: 'nucleo_tormenta', name: 'Reactor · Núcleo de Tormenta 03:17', x: 0, z: -18, radius: 16, danger: 'boss' },
    { id: 'plataforma_teleporte', name: 'Plataforma Teletransportador Norte', x: 0, z: -40, radius: 10, danger: 'medium' },
    { id: 'conducto_sur', name: 'Conducto de Emergencia Sureste', x: 36, z: 36, radius: 10, danger: 'low' },
  ];

  public readonly extractions: ExtractionPoint[] = [
    {
      id: 'ext_jlab_teleporter',
      name: 'Teletransportador J-Lab',
      center: new THREE.Vector3(0, 0, -40),
      radius: 4.5,
      requiredSeconds: 4.5,
    },
    {
      id: 'ext_jlab_emergencia',
      name: 'Conducto de Emergencia SE',
      center: new THREE.Vector3(36, 0, 36),
      radius: 4.2,
      requiredSeconds: 7.0,
    },
  ];

  private extractionVisuals = new Map<string, THREE.Mesh>();
  private keycardPropVisual: THREE.Object3D | null = null;
  private vaultDoorObs!: ObstacleBox;
  private vaultDoorVisual!: THREE.Object3D;
  private vaultUnlocked = false;
  private pylonsDisabled = 0;
  private coreShutdown = false;
  private stormRings: THREE.Mesh[] = [];
  private coreBeamMesh!: THREE.Mesh;
  private stormPylonLights: THREE.PointLight[] = [];

  constructor(private assets: AssetLibrary) {
    this.buildGeometry();
    this.buildInteractables();
    this.buildExtractionVisuals();
  }

  private buildGeometry(): void {
    const floorTex = this.assets.getTiledTexture('metal_c', 22, 22);
    const floorNorm = this.assets.getTiledNormalTexture('metal_c', 22, 22);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x262e3d,
      map: floorTex,
      normalMap: floorNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.72,
      metalness: 0.32,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(102, 102), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    // Modular lab sector concrete decks & corridor walkway plates
    const deckMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('concrete_c', 8, 8),
      normalMap: this.assets.getTiledNormalTexture('concrete_c', 8, 8),
      color: 0x3b485c,
      roughness: 0.76,
      metalness: 0.18,
    });
    for (const [dx, dz, dw, dd] of [
      [-32, 36, 26, 20],
      [-30, 2, 26, 30],
      [32, 6, 24, 32],
      [0, -40, 20, 14],
      [36, 36, 18, 18],
    ] as const) {
      const deck = new THREE.Mesh(new THREE.PlaneGeometry(dw, dd), deckMat);
      deck.rotation.x = -Math.PI / 2;
      deck.position.set(dx, 0.014, dz);
      deck.receiveShadow = true;
      this.root.add(deck);
    }

    // Glowing lab power conduit strips connecting wings -> reactor -> teleporter
    const conduitMat = new THREE.MeshBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0.55 });
    for (const [cx, cz, cw, cd] of [
      [-28, 22, 0.24, 24],
      [-14, 18, 28, 0.24],
      [0, 6, 0.32, 26],
      [0, -32, 0.36, 14],
      [14, 6, 12, 0.24],
    ] as const) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.03, cd), conduitMat);
      strip.position.set(cx, 0.02, cz);
      this.root.add(strip);
    }

    // Reactor chamber sunken glowing pad
    const reactorPad = new THREE.Mesh(
      new THREE.CircleGeometry(15.5, 48),
      new THREE.MeshStandardMaterial({
        color: 0x1b122b,
        emissive: 0x4c1d95,
        emissiveIntensity: 0.45,
        roughness: 0.45,
        metalness: 0.5,
      })
    );
    reactorPad.rotation.x = -Math.PI / 2;
    reactorPad.position.set(JLAB_CORE_CENTER.x, 0.018, JLAB_CORE_CENTER.z);
    this.root.add(reactorPad);

    for (const [r, col] of [
      [15.0, 0x9333ea],
      [9.5, 0xc084fc],
      [4.5, 0xe879f9],
    ] as const) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.35, r, 48),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(JLAB_CORE_CENTER.x, 0.04, JLAB_CORE_CENTER.z);
      this.stormRings.push(ring);
      this.root.add(ring);
    }

    // Glowing vertical storm column at reactor center
    this.coreBeamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 1.35, 9.5, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.coreBeamMesh.position.set(JLAB_CORE_CENTER.x, 4.75, JLAB_CORE_CENTER.z);
    this.root.add(this.coreBeamMesh);

    const reactorLight = new THREE.PointLight(0xa855f7, 3.2, 26);
    reactorLight.position.set(JLAB_CORE_CENTER.x, 4.5, JLAB_CORE_CENTER.z);
    this.root.add(reactorLight);

    // Outer perimeter containment walls
    const wallColor = 0x334155;
    this.addWallBox(0, -50, 100, 3.4, 2, wallColor);
    this.addWallBox(0, 50, 100, 3.4, 2, wallColor);
    this.addWallBox(-50, 0, 2, 3.4, 100, wallColor);
    this.addWallBox(50, 0, 2, 3.4, 100, wallColor);

    // Modular J-Lab interior walls (keeping clear lanes)
    this.addLabWall(-20, 22, 10, 2.8, 1.4, wallColor);
    this.addLabWall(-40, 14, 10, 2.8, 1.4, wallColor);
    this.addLabWall(-15, 2, 1.4, 2.8, 12, wallColor);
    this.addLabWall(-15, -14, 1.4, 2.8, 8, wallColor);

    // East Red Vault enclosure (open doorway at [20, 6] closed by keycard door)
    this.addLabWall(20, -4, 1.4, 3.0, 14, 0x475569);
    this.addLabWall(20, 16, 1.4, 3.0, 14, 0x475569);
    this.addLabWall(32, -11, 22, 3.0, 1.4, 0x475569);
    this.addLabWall(32, 23, 22, 3.0, 1.4, 0x475569);

    // Keycard door blocking East Vault at x=20, z=6 (gaps from z=3 to z=9)
    this.vaultDoorObs = this.addWallBox(20, 6, 1.4, 3.0, 6.2, 0x991b1b, true);
    const doorVis = new THREE.Group();
    const doorGlb = this.assets.instantiateNormalized('prop_jlab_door', 2.9, { groundY: true, centerXZ: true });
    doorGlb.rotation.y = Math.PI / 2;
    doorVis.add(doorGlb);
    const lockStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.25, 5.4),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    lockStrip.position.y = 1.6;
    doorVis.add(lockStrip);
    doorVis.position.set(20, 0, 6);
    this.vaultDoorVisual = doorVis;
    this.root.add(doorVis);

    // Server Wing props (dense rack banks + consoles)
    for (const [rx, rz] of [
      [-37, -6],
      [-37, 8],
      [-23, -8],
      [-43, 8],
      [-43, -4],
      [-37, 15],
      [-23, 12],
    ] as const) {
      const rack = this.assets.instantiateNormalized('prop_server_rack', 2.2, { groundY: true, centerXZ: true });
      rack.position.set(rx, 0, rz);
      this.root.add(rack);
      this.addObstacleOnly(rx, rz, 1.4, 2.2, 1.4, true);
    }

    const desk = this.assets.instantiateNormalized('prop_office_desk', 0.95, { groundY: true, centerXZ: true });
    desk.position.set(-32, 0, 0);
    this.root.add(desk);
    this.addObstacleOnly(-32, 0, 2.0, 0.95, 1.1, false);

    // 4 Towering Reactor Cryo-Containment Pillars framing Reactor Pit
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.65 });
    const glowRingMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    for (const [px, pz] of [
      [-14.5, -6.5],
      [14.5, -6.5],
      [-14.5, -30.5],
      [14.5, -30.5],
    ] as const) {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 4.8, 12), pillarMat);
      cyl.position.set(px, 2.4, pz);
      cyl.castShadow = true;
      this.root.add(cyl);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.25, 12), glowRingMat);
      band.position.set(px, 3.2, pz);
      this.root.add(band);
      this.addObstacleOnly(px, pz, 2.0, 4.8, 2.0, true);
    }

    // South Spawn decontamination bay, SE Conduct props, East Vault shelves & mid corridor cover
    this.addLabWall(-42, 32, 8, 2.8, 1.4, 0x3b495e);
    this.addLabWall(-20, 40, 1.4, 2.8, 9, 0x3b495e);
    this.addLabWall(24, 34, 8, 2.6, 1.4, 0x3b495e);
    this.addLabWall(42, 28, 1.4, 2.6, 8, 0x3b495e);
    for (const [bx, bz, bh, key] of [
      [-41, 42, 1.45, 'prop_box'],
      [-26, 43, 1.5, 'prop_box'],
      [42, 2, 1.5, 'prop_box'],
      [42, 14, 1.9, 'prop_server_rack'],
      [28, 19, 1.45, 'prop_box'],
      [35, -7, 1.4, 'prop_workbench'],
      [12, 26, 1.5, 'prop_roadblock'],
      [-8, 30, 1.35, 'prop_sandbags'],
      [2, 18, 1.35, 'prop_box'],
      [-28, -32, 1.9, 'prop_server_rack'],
      [26, -34, 1.5, 'prop_box'],
    ] as const) {
      const p = this.assets.instantiateNormalized(key, bh, { groundY: true, centerXZ: true });
      p.position.set(bx, 0, bz);
      this.root.add(p);
      this.addObstacleOnly(bx, bz, 1.5, bh, 1.5, true);
    }

    // Cover blocks around Reactor Arena so gunfight against Koko Tormenta feels great
    for (const [cx, cz, w, h, d] of [
      [-9, -11, 2.6, 1.4, 1.2],
      [9, -11, 2.6, 1.4, 1.2],
      [-10, -25, 2.6, 1.4, 1.2],
      [10, -25, 2.6, 1.4, 1.2],
      [0, -4, 4.4, 1.35, 1.2],
      [-16, 20, 3.2, 1.5, 1.5],
      [8, 12, 3.0, 1.4, 1.5],
      [-24, -22, 3.2, 1.5, 1.4],
      [22, -22, 3.2, 1.5, 1.4],
    ] as const) {
      this.addWallBox(cx, cz, w, h, d, 0x3b495e);
    }

    // North Teleporter framing props
    const tpModel = this.assets.instantiateNormalized('prop_teleporter', 2.8, { groundY: true, centerXZ: true });
    tpModel.position.set(0, 0, -43.5);
    this.root.add(tpModel);
    const tpLight = new THREE.PointLight(0x22d3ee, 2.4, 16);
    tpLight.position.set(0, 2.6, -40);
    this.root.add(tpLight);

    // Red vault loot showcase props (Bitcoin & GPU props for visual identity)
    const btc = this.assets.instantiateNormalized('prop_bitcoin', 0.55, { groundY: true, centerXZ: true });
    btc.position.set(36, 0.05, 10);
    this.root.add(btc);
    const gpu = this.assets.instantiateNormalized('prop_gpu', 0.6, { groundY: true, centerXZ: true });
    gpu.position.set(36, 0.05, 3);
    this.root.add(gpu);

    // Explosive barrels
    for (const [bx, bz] of this.barrelSpots) {
      const barrel = this.assets.instantiateNormalized('prop_oil_barrel', 1.1, { groundY: true, centerXZ: true });
      barrel.position.set(bx, 0, bz);
      this.root.add(barrel);
      this.addObstacleOnly(bx, bz, 0.9, 1.1, 0.9, true);
    }
  }

  private addLabWall(x: number, z: number, w: number, h: number, d: number, color: number): ObstacleBox {
    const obs = this.addWallBox(x, z, w, h, d, color);
    if (this.assets.hasGlb('prop_jlab_wall')) {
      const span = Math.max(w, d);
      const horizontal = w >= d;
      const step = 3.5;
      const count = Math.max(1, Math.floor(span / step));
      const start = -span * 0.5 + step * 0.5;
      for (let i = 0; i < count; i++) {
        const offset = start + i * step;
        const panel = this.assets.instantiateNormalized('prop_jlab_wall', h * 0.96, {
          groundY: true,
          centerXZ: true,
        });
        panel.position.set(x + (horizontal ? offset : 0), 0.02, z + (horizontal ? 0 : offset));
        if (!horizontal) panel.rotation.y = Math.PI / 2;
        this.root.add(panel);
      }
    }
    return obs;
  }

  private addWallBox(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    skipVisual = false
  ): ObstacleBox {
    let mesh: THREE.Mesh | undefined;
    if (!skipVisual) {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.25 })
      );
      mesh.position.set(x, h * 0.5, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    return this.addObstacleOnly(x, z, w, h, d, true, h >= 2.1 ? mesh : undefined);
  }

  private addObstacleOnly(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    blocksBullets: boolean,
    fadeMesh?: THREE.Mesh
  ): ObstacleBox {
    const obs: ObstacleBox = {
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      height: h,
      blocksBullets,
      active: true,
      fadeMesh,
    };
    this.obstacles.push(obs);
    return obs;
  }

  private buildInteractables(): void {
    // 1. Med Station at South Containment Spawn (1x emergency heal)
    this.registerInteractable(
      'jlab_med_station',
      'jlab_med_station',
      'Estación Médica J-Lab [E] (+50 HP / corta sangrado)',
      new THREE.Vector3(-25, 0, 35),
      2.6,
      'prop_med_station',
      1.6,
      0x22c55e,
      'DISPONIBLE'
    );

    // 2. Red J-Lab Keycard on Server Wing desk
    const cardInter = this.registerInteractable(
      'jlab_red_card_desk',
      'jlab_red_card_desk',
      'Recoger Tarjeta Roja J-Lab [E]',
      new THREE.Vector3(-32, 0, 1.3),
      2.5,
      'prop_keycard',
      0.55,
      0xef4444,
      'DISPONIBLE'
    );
    cardInter.mesh.position.y = 0.98;
    this.keycardPropVisual = cardInter.mesh;

    // 3. West Storm Pylon
    this.registerInteractable(
      'storm_pylon_w',
      'storm_pylon',
      'Desactivar Pilón de Tormenta Oeste [E]',
      new THREE.Vector3(-22, 0, 6),
      2.6,
      'prop_printer',
      1.55,
      0xa855f7,
      'DISPONIBLE'
    );

    // 4. East Red Keycard Vault Door
    this.registerInteractable(
      'jlab_vault_door',
      'jlab_vault_door',
      'Abrir Bóveda Roja (Tarjeta J-Lab) [E]',
      new THREE.Vector3(17.8, 0, 6),
      2.9,
      'prop_laser_post',
      1.35,
      0xef4444,
      'CERRADO'
    );

    // 5. East Storm Pylon (inside East Vault)
    this.registerInteractable(
      'storm_pylon_e',
      'storm_pylon',
      'Desactivar Pilón de Tormenta Este [E]',
      new THREE.Vector3(33, 0, 6),
      2.6,
      'prop_printer',
      1.55,
      0xa855f7,
      'DISPONIBLE'
    );

    // 6. Central Reactor Storm Core Console
    this.registerInteractable(
      'storm_core_console',
      'storm_core_console',
      'Apagar Núcleo de Tormenta 03:17 [E]',
      new THREE.Vector3(0, 0, -18),
      3.1,
      'prop_server_rack',
      2.1,
      0xe879f9,
      'DISPONIBLE'
    );

    // 7. Environmental Lore Notes & Secondary Prototype Contraband Cache
    const noteLog = this.registerInteractable(
      'note_jl_log',
      'readable_note',
      'Leer Registro J-Lab #0317 [E]',
      new THREE.Vector3(-18, 0, 12),
      2.5,
      'prop_box',
      0.45,
      0x38bdf8,
      'DISPONIBLE'
    );
    noteLog.reusable = true;

    const noteReactor = this.registerInteractable(
      'note_jl_reactor',
      'readable_note',
      'Leer Aviso de Contención J-Lab [E]',
      new THREE.Vector3(20, 0, -12),
      2.5,
      'prop_box',
      0.45,
      0xfacc15,
      'DISPONIBLE'
    );
    noteReactor.reusable = true;

    this.registerInteractable(
      'sec_ev_contraband_jl',
      'contraband_cache',
      'Rescatar Contenedor Prototipo (Opcional) [E]',
      new THREE.Vector3(-24, 0, -18),
      2.6,
      'loot_chest',
      0.75,
      0xf97316,
      'DISPONIBLE'
    );
  }

  private registerInteractable(
    id: string,
    kind: WorldInteractableKind,
    label: string,
    position: THREE.Vector3,
    radius: number,
    modelKey: ModelKey,
    height: number,
    haloHex: number,
    statusTag: WorldInteractable['statusTag']
  ): WorldInteractable {
    const mesh = this.assets.instantiateNormalized(modelKey, height, { groundY: true, centerXZ: true });
    mesh.position.copy(position);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.95, 24),
      new THREE.MeshBasicMaterial({
        color: haloHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(position.x, position.y + 0.06, position.z);

    if (kind === 'storm_pylon') {
      const pLight = new THREE.PointLight(0xa855f7, 2.2, 12);
      pLight.position.set(position.x, 1.8, position.z);
      this.stormPylonLights.push(pLight);
      this.root.add(pLight);
    }

    this.root.add(mesh, halo);
    const item: WorldInteractable = {
      id,
      kind,
      label,
      position: position.clone(),
      radius,
      used: false,
      statusTag,
      mesh,
      halo,
    };
    this.interactables.push(item);
    return item;
  }

  private buildExtractionVisuals(): void {
    for (const ex of this.extractions) {
      const col = ex.id === 'ext_jlab_teleporter' ? 0x22d3ee : 0x4ade80;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(ex.radius - 0.35, ex.radius, 36),
        new THREE.MeshBasicMaterial({
          color: col,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(ex.center.x, 0.05, ex.center.z);
      this.root.add(ring);
      this.extractionVisuals.set(ex.id, ring);
    }
  }

  public resetDynamicState(opts?: BajamarResetOptions): void {
    this.vaultUnlocked = false;
    this.vaultDoorObs.active = true;
    this.vaultDoorVisual.visible = true;
    this.pylonsDisabled = 0;
    this.coreShutdown = false;
    this.coreBeamMesh.visible = true;
    for (const ring of this.stormRings) ring.visible = true;
    for (const light of this.stormPylonLights) light.intensity = 2.2;
    this.extractions[0].requiredSeconds = 4.5;

    for (const inter of this.interactables) {
      inter.used = false;
      inter.halo.visible = true;
      if (inter.id === 'jlab_red_card_desk' && opts?.corsaOpened) {
        // Leave desk card pickup always available in-raid so new runs can open the Red Vault cleanly
        inter.used = false;
      }
      if (inter.id === 'jlab_vault_door') {
        inter.statusTag = 'CERRADO';
        (inter.halo.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
      } else if (inter.id === 'jlab_med_station') {
        inter.statusTag = 'DISPONIBLE';
        (inter.halo.material as THREE.MeshBasicMaterial).color.setHex(0x22c55e);
      } else {
        inter.statusTag = 'DISPONIBLE';
      }
    }
    if (this.keycardPropVisual) this.keycardPropVisual.visible = true;
  }

  public triggerInteractable(id: string): boolean {
    const inter = this.interactables.find((i) => i.id === id);
    if (!inter || (inter.used && !inter.reusable)) return false;

    if (inter.kind === 'readable_note') {
      return true;
    }

    if (inter.kind === 'contraband_cache') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      inter.halo.visible = false;
      return true;
    }

    if (id === 'jlab_med_station') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      (inter.halo.material as THREE.MeshBasicMaterial).color.setHex(0x64748b);
      return true;
    }

    if (id === 'jlab_red_card_desk') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      inter.halo.visible = false;
      if (this.keycardPropVisual) this.keycardPropVisual.visible = false;
      return true;
    }

    if (id === 'jlab_vault_door') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      this.vaultUnlocked = true;
      this.vaultDoorObs.active = false;
      this.vaultDoorVisual.visible = false;
      inter.halo.visible = false;
      return true;
    }

    if (id === 'storm_pylon_w' || id === 'storm_pylon_e') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      this.pylonsDisabled = Math.min(2, this.pylonsDisabled + 1);
      (inter.halo.material as THREE.MeshBasicMaterial).color.setHex(0x22c55e);
      const idx = id === 'storm_pylon_w' ? 0 : 1;
      if (this.stormPylonLights[idx]) this.stormPylonLights[idx].intensity = 0.2;
      return true;
    }

    if (id === 'storm_core_console') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      this.coreShutdown = true;
      this.coreBeamMesh.visible = false;
      for (const ring of this.stormRings) ring.visible = false;
      (inter.halo.material as THREE.MeshBasicMaterial).color.setHex(0x22d3ee);
      this.extractions[0].requiredSeconds = 2.8;
      return true;
    }

    return false;
  }

  public isVaultUnlocked(): boolean {
    return this.vaultUnlocked;
  }

  public isStormCoreShutdown(): boolean {
    return this.coreShutdown;
  }

  public isJlabTeleporterUnlocked(): boolean {
    return true;
  }

  public getStormHazardAt(pos: THREE.Vector3): { intensity: number; label: string; isCoreZone: boolean } {
    if (this.coreShutdown) {
      return { intensity: 0, label: 'Núcleo neutralizado', isCoreZone: false };
    }
    const dist = Math.hypot(pos.x - JLAB_CORE_CENTER.x, pos.z - JLAB_CORE_CENTER.z);
    const pylonAtten = Math.max(0.45, 1 - this.pylonsDisabled * 0.25);
    if (dist <= 15.2) {
      return {
        intensity: 1.0 * pylonAtten,
        label: `Tormenta Crítica en Núcleo (${Math.round(pylonAtten * 100)}%)`,
        isCoreZone: true,
      };
    }
    if (dist <= 23.0 && this.pylonsDisabled < 2) {
      return {
        intensity: 0.4 * (1 - this.pylonsDisabled * 0.4),
        label: 'Radiación periférica de Tormenta',
        isCoreZone: false,
      };
    }
    return { intensity: 0, label: '', isCoreZone: false };
  }

  public spawnInitialContainers(
    db: GameDatabase,
    parentScene: THREE.Scene,
    rng: () => number = Math.random
  ): LootContainer[] {
    const specs: Array<{
      id: string;
      label: string;
      type: ContainerType;
      pos: [number, number, number];
      weapon?: WeaponKey;
      armorId?: number;
      includeRedCard?: boolean;
      includeStormInjectors?: boolean;
    }> = [
      {
        id: 'jlab-spawn-supply',
        label: 'Taquilla de Esclusa Sur',
        type: 'medbox',
        pos: [-39, 0, 34],
        includeStormInjectors: true,
      },
      {
        id: 'jlab-serv-archive',
        label: 'Bastidor Cifrado Oeste',
        type: 'archive',
        pos: [-32, 0, -9],
      },
      {
        id: 'jlab-serv-chest',
        label: 'Cofre de Respuesta Antitormenta',
        type: 'chest',
        pos: [-23, 0, -5],
        armorId: 885,
        includeStormInjectors: true,
      },
      {
        id: 'jlab-vault-arsenal',
        label: 'Armero Sellado AUG-A3 (Bóveda Roja)',
        type: 'chest',
        pos: [37, 0, 14],
        weapon: 'gun_aug',
        armorId: 859,
        includeStormInjectors: true,
      },
      {
        id: 'jlab-vault-crypto',
        label: 'Servidor Cuántico de Bóveda',
        type: 'bossbox',
        pos: [37, 0, -3],
        weapon: 'gun_sv98',
      },
      {
        id: 'jlab-core-cache',
        label: 'Maletín del Núcleo 03:17',
        type: 'medbox',
        pos: [12, 0, -18],
        includeStormInjectors: true,
      },
    ];

    const containers: LootContainer[] = [];
    for (const s of specs) {
      const modelKey: ModelKey =
        s.type === 'archive'
          ? 'loot_archive'
          : s.type === 'bossbox'
            ? 'loot_bossbox'
            : s.type === 'chest'
              ? 'loot_chest'
              : s.type === 'medbox'
                ? 'loot_medbox'
                : 'loot_bluebox';
      const height = s.type === 'archive' ? 1.35 : s.type === 'medbox' ? 0.56 : 0.9;
      const mesh = this.assets.instantiateNormalized(modelKey, height, { groundY: true, centerXZ: true });
      mesh.position.set(s.pos[0], s.pos[1], s.pos[2]);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.88, 24),
        new THREE.MeshBasicMaterial({
          color: s.type === 'medbox' ? 0x22c55e : s.type === 'bossbox' ? 0xa855f7 : 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(s.pos[0], s.pos[1] + 0.06, s.pos[2]);
      parentScene.add(mesh, halo);

      const items = rollContainerLoot(db, s.type, {
        guaranteedWeapon: s.weapon,
        guaranteedArmorId: s.armorId,
        rng,
      });
      if (s.includeStormInjectors) {
        items.push(createInjectorItem('injector_storm', true));
        items.push(createInjectorItem(rng() < 0.5 ? 'injector_heal' : 'injector_armor', true));
      }
      if (s.includeRedCard) {
        items.push(createJlabRedKeycardItem(true));
      }

      containers.push({
        id: s.id,
        label: s.label,
        type: s.type,
        position: new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]),
        items,
        opened: false,
        searchDuration: 0.35,
        mesh,
        halo,
      });
    }
    return containers;
  }

  public getPoiAt(pos: THREE.Vector3): PoiZone | null {
    for (const p of this.pois) {
      if (Math.hypot(pos.x - p.x, pos.z - p.z) <= p.radius) return p;
    }
    return null;
  }

  public getActiveExtraction(pos: THREE.Vector3): ExtractionPoint | null {
    for (const ex of this.extractions) {
      if (Math.hypot(pos.x - ex.center.x, pos.z - ex.center.z) <= ex.radius) return ex;
    }
    return null;
  }

  public getGroundHeight(_x: number, _z: number): number {
    return 0;
  }

  public getSurfaceAt(x: number, z: number): SurfaceType {
    if (Math.hypot(x - JLAB_CORE_CENTER.x, z - JLAB_CORE_CENTER.z) <= 15.5) return 'metal';
    return 'concrete';
  }

  public update(_dt: number, elapsed: number, activeExtractionId: string | null): void {
    if (!this.coreShutdown) {
      const pulse = 1 + Math.sin(elapsed * 4.2) * 0.04;
      this.coreBeamMesh.scale.set(pulse, 1, pulse);
      for (let i = 0; i < this.stormRings.length; i++) {
        this.stormRings[i].rotation.z = elapsed * (i % 2 === 0 ? 0.35 : -0.45);
      }
    }
    if (this.keycardPropVisual && this.keycardPropVisual.visible) {
      this.keycardPropVisual.rotation.y = elapsed * 1.8;
    }
    this.extractionVisuals.forEach((mesh, id) => {
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = activeExtractionId === id ? 0.96 : 0.62 + Math.sin(elapsed * 3.0) * 0.14;
    });
  }

  public resolveCircleCollision(pos: THREE.Vector3, radius: number): void {
    const limit = this.arenaHalfSize - radius;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));

    for (const box of this.obstacleIndex.nearCircle(pos.x, pos.z, radius)) {
      if (box.active === false) continue;
      if (box.height > 0 && pos.y >= box.height + 0.15) continue;

      const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(pos.x - box.minX);
          const penRight = Math.abs(box.maxX - pos.x);
          const penTop = Math.abs(pos.z - box.minZ);
          const penBottom = Math.abs(box.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) pos.x = box.minX - radius;
          else if (minPen === penRight) pos.x = box.maxX + radius;
          else if (minPen === penTop) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }
  }

  public segmentHitsObstacle(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 | null {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    // Broadphase grid + exact slab test (shared, allocation-free; same result as the old full scan).
    const closestT = this.obstacleIndex.firstHitT(from.x, from.y, from.z, to.x, to.y, to.z, true);

    if (closestT <= 1) {
      return new THREE.Vector3(
        from.x + dx * closestT,
        from.y + (to.y - from.y) * closestT,
        from.z + dz * closestT
      );
    }
    return null;
  }

  public hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    return this.obstacleIndex.firstHitT(from.x, from.y, from.z, to.x, to.y, to.z, true) > 1;
  }
}
