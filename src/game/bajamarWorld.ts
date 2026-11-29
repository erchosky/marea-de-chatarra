import * as THREE from 'three';
import { ObstacleIndex } from './obstacleQueries';
import type { AssetLibrary, ModelKey } from '../core/assets';
import { rollContainerLoot, type GameDatabase } from '../data/catalog';
import type {
  BajamarConfigId,
  BajamarPowerMode,
  BajamarWorldPersistentState,
  ContainerType,
  DoorConfigId,
  ExtractionPoint,
  FrequencyRecipient,
  GraffitiMark,
  LootContainer,
  ObstacleBox,
  OutpostState,
  PoiZone,
  PreDeployRumor,
  SectorId,
  SurfaceType,
  TimeOfDayId,
  WeaponKey,
} from './types';
import type {
  BajamarResetOptions,
  IRaidWorld,
  MinimapArea,
  MinimapSegment,
  MinimapStairMarker,
  TideSnapshot,
  WorldInteractable,
} from './worldTypes';

export interface VaultFenceDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  axis: 'z' | 'x'; // 'z' means fence runs along X, player vaults across Z
  label: string;
}

export interface LadderMountDef {
  id: string;
  label: string;
  from: THREE.Vector3;
  to: THREE.Vector3;
  deployed: boolean;
  ghostGroup: THREE.Group;
  solidGroup: THREE.Group;
}

export interface GraffitiSurfaceDef {
  surfaceId: string;
  label: string;
  pos: THREE.Vector3;
  rotY: number;
  mesh: THREE.Mesh;
}

export const BAJAMAR_SPAWN_POS = new THREE.Vector3(-28, 0, 35);

/**
 * Sector 02 — La Aduana de Bajamar
 * Soporta tanto «Firme aquí si sigue vivo» (Cinta) como «Fuera de servicio» (Antena).
 *
 * Incluye:
 * - Patio de servicio tranquilo con único Cuadro de Corriente (Montacargas vs Bomba del canal)
 * - Comprobación exterior de antena + Cabina de señalización elevada (con plan de respaldo si falla)
 * - Canal bajo con subida de marea progresiva, sirena, señales visuales y escaleras de escape
 * - Dos configuraciones del mismo sector: Servicio normal y Montacargas en mantenimiento
 * - Consecuencia persistente de Los Baliceros (balizas luminosas de ruta segura)
 * - Almacén opcional cerrado con Credencial de Aduana
 * - Carteles de humor ambiental
 */
export class BajamarWorld implements IRaidWorld {
  public readonly sectorId: SectorId = 'aduana_bajamar';
  public readonly root = new THREE.Group();
  public readonly obstacles: ObstacleBox[] = [];
  private _obstacleIndex: ObstacleIndex | null = null;
  private get obstacleIndex(): ObstacleIndex {
    return (this._obstacleIndex ??= new ObstacleIndex(this.obstacles, this.arenaHalfSize));
  }
  public readonly arenaHalfSize = 44;
  public readonly spawnPos = BAJAMAR_SPAWN_POS.clone();

  public readonly pois: PoiZone[] = [
    { id: 'bajamar_entry', name: 'Acceso Sur · Bajamar', x: -28, z: 35, radius: 11, danger: 'safe' },
    { id: 'bajamar_patio', name: 'Patio de Servicio · Cuadro', x: -12, z: 22, radius: 12, danger: 'low' },
    { id: 'bajamar_dock', name: 'Muelle de Carga', x: 8, z: 12, radius: 14, danger: 'medium' },
    { id: 'bajamar_detour', name: 'Anexo Este · Repuestos', x: 32, z: 10, radius: 12, danger: 'high' },
    { id: 'bajamar_canal', name: 'Canal de Inspección', x: -25, z: 0, radius: 18, danger: 'low' },
    { id: 'bajamar_archive', name: 'Cabina y Archivo Elevado', x: 0, z: -27, radius: 17, danger: 'medium' },
    { id: 'bajamar_ramp', name: 'Rampa de Inspección', x: 34, z: -28, radius: 11, danger: 'low' },
  ];

  public readonly extractions: ExtractionPoint[] = [
    {
      id: 'extract-rampa',
      name: 'Rampa de Inspección',
      center: new THREE.Vector3(34, 0, -28),
      radius: 4.5,
      requiredSeconds: 4.2,
    },
  ];

  public readonly interactables: WorldInteractable[] = [];

  public readonly minimapBackdropColor = '#141e26';
  public readonly minimapAreas: MinimapArea[] = [
    // Canal bajo inundable (west inner channel x: -25.5..-17.5, z: -19.5..+19.5)
    { minX: -25.8, maxX: -17.4, minZ: -20, maxZ: 20, color: '#0d2e42', label: 'Canal bajo' },
    // Canal exterior water west of catwalk
    { minX: -43, maxX: -33.2, minZ: -21, maxZ: 21, color: '#091f2e' },
    // Elevated outer stealth catwalk (always dry!)
    { minX: -33.2, maxX: -26.4, minZ: -26, maxZ: 24, color: '#3b4e5c', elevated: true, label: 'Pasarela alta' },
    // Service stairs
    { minX: -26.5, maxX: -16, minZ: -26, maxZ: -20, color: '#506778', elevated: true },
    // Elevated archive & signal cabin platform
    { minX: -16, maxX: 16, minZ: -38, maxZ: -16, color: '#2e3f4d', elevated: true, label: 'Cabina elevada' },
    // Hoist platform ramp (center-west x: -10..-3, z: -16..-6)
    { minX: -10, maxX: -3, minZ: -16, maxZ: -6, color: '#544a32', elevated: true, label: 'Montacargas' },
    // East descent ramp
    { minX: 16, maxX: 22.5, minZ: -32, maxZ: -24, color: '#506778', elevated: true },
    // South dock ramp to archive
    { minX: 2, maxX: 10, minZ: -16, maxZ: -10, color: '#506778', elevated: true },
  ];

  public readonly minimapRoads: MinimapSegment[] = [
    // Entry -> Service Patio -> Dock -> Gate -> Archive
    { points: [[-28, 35], [-14, 26], [6, 18], [6, -5], [6, -16]], widthM: 4.8, color: '#39444d' },
    // Patio -> Hoist -> Cabin
    { points: [[-13, 24], [-6.5, 8], [-6.5, -16]], widthM: 3.4, color: '#4d4636', elevated: true },
    // Loading Dock -> East Annex
    { points: [[6, 14], [24, 12], [35, 11]], widthM: 4.0, color: '#47423a' },
    // Entry -> Elevated Catwalk (exterior route) -> Service stairs -> Cabin
    { points: [[-28, 35], [-30, 24], [-30, -23], [-16, -23]], widthM: 3.2, color: '#425b6b', elevated: true },
    // Low Canal bypass (pump-controlled)
    { points: [[-21.5, 22], [-21.5, -20], [-21.5, -23]], widthM: 3.4, color: '#1b475d' },
    // Archive -> East vantage -> Rampa de Inspección
    { points: [[14, -28], [24, -28], [34, -28]], widthM: 4.2, color: '#344c44' },
  ];

  public readonly minimapStairs: MinimapStairMarker[] = [
    { x: -29.8, z: 22, label: '▲ SUBIR PASARELA', dir: 'up' },
    { x: -21.5, z: -23, label: '▲ ESCALERA SERVICIO', dir: 'up' },
    { x: -6.5, z: -11, label: '▲ MONTACARGAS', dir: 'up' },
    { x: 6, z: -13, label: '▲ RAMPA MUELLE', dir: 'up' },
    { x: 19, z: -28, label: '▼ SALIDA RAMPA', dir: 'down' },
    { x: -25.8, z: 8, label: 'ESCALERA CANAL', dir: 'ladder' },
    { x: -25.8, z: -8, label: 'ESCALERA CANAL', dir: 'ladder' },
  ];

  public readonly barrelSpots: [number, number][] = [
    [2, 16],
    [13, 8],
    [27, 15],
    [34, 4],
    [25, 2],
    [-2, 4],
  ];

  private staticGroup = new THREE.Group();
  private baliceroBeaconsGroup = new THREE.Group();
  private hoistMaintenanceSignGroup = new THREE.Group();
  private nightBeaconsGroup = new THREE.Group();
  private outpostFortifiedGroup = new THREE.Group();
  private outpostAbandonedGroup = new THREE.Group();
  private doorConfigBGroup = new THREE.Group();
  private doorConfigCGroup = new THREE.Group();
  private extractVisuals: Array<{ ring: THREE.Mesh; beacon: THREE.Mesh; light: THREE.PointLight }> = [];

  // Dynamic Cargo Gate
  private gateMesh!: THREE.Group;
  private gateObstacle!: ObstacleBox;
  private gateClosedX = 6;
  private gateOpenX = 15.8;
  private gateOpening = false;
  private gateOpenProgress = 0;
  private gateControlLed!: THREE.Mesh;

  // Ideas 2 & 8: Destructible Archive Window & Annex Service Door
  private archiveWindowGlassMesh!: THREE.Mesh;
  private archiveWindowShardsGroup = new THREE.Group();
  private archiveWindowObstacle!: ObstacleBox;
  public archiveWindowBroken = false;

  private annexDoorMesh!: THREE.Mesh;
  private annexDoorObstacle!: ObstacleBox;
  public annexDoorOpen = false;
  public annexDoorBreachedThisRaid = false;

  // Idea 5: Permanent Exterior Staircase
  private extLadderHatchMesh!: THREE.Mesh;
  private extLadderRailsGroup = new THREE.Group();
  private extLadderObstacle!: ObstacleBox;
  public exteriorLadderUnlocked = false;

  // Idea 6: Reactive Outpost obstacles
  private outpostFortifiedObstacle!: ObstacleBox;
  private outpostState: OutpostState = 'default';

  // Idea 7: Graffiti wall surfaces
  public readonly graffitiSurfaces: GraffitiSurfaceDef[] = [];

  // Idea 14: Vaultable low fences
  public readonly vaultFences: VaultFenceDef[] = [];

  // Idea 15: Portable ladder mounts
  public readonly ladderMounts: LadderMountDef[] = [];

  // Idea 25 & 26: Door configs & Time of day
  private doorConfig: DoorConfigId = 'A';
  private timeOfDay: TimeOfDayId = 'dawn';
  private doorConfigBObstacle!: ObstacleBox;
  private doorConfigCObstacle!: ObstacleBox;
  private activeRumor: PreDeployRumor | null = null;
  private alteredRoutes = false;

  // Idea 10: False rumor explanation sign
  private rumorClueText = '';

  // Dynamic Hoist (Montacargas) & Canal Pump (Bomba)
  private configId: BajamarConfigId = 'normal';
  private powerMode: BajamarPowerMode = 'none';
  private cabinConsoleFaulty = false;
  private frequencyRecipient: FrequencyRecipient | null = null;

  private hoistDeckMesh!: THREE.Mesh;
  private hoistBarrierMesh!: THREE.Group;
  private hoistBarrierObstacle!: ObstacleBox;
  private pumpIndicatorMesh!: THREE.Mesh;
  private powerPanelLed!: THREE.Mesh;
  private tideBeacons: THREE.Mesh[] = [];

  // Locked Storage Room (Polish #22 — Credencial de Almacén)
  private lockedDoorMesh!: THREE.Mesh;
  private lockedDoorObstacle!: ObstacleBox;

  // Dynamic Tide State (Section 3)
  private waterMesh!: THREE.Mesh;
  private canalWaterMesh!: THREE.Mesh;
  private tideElapsed = 0;
  private tidePhase: TideSnapshot['phase'] = 'low';
  private tideSirenFired = false;
  private tideHighFired = false;
  public onTideWarning?: () => void;
  public onTideHigh?: () => void;

  // Materials
  private wallMat!: THREE.MeshStandardMaterial;
  private concreteMat!: THREE.MeshStandardMaterial;
  private metalMat!: THREE.MeshStandardMaterial;
  private steelDeckMat!: THREE.MeshStandardMaterial;
  private hazardMat!: THREE.MeshStandardMaterial;

  constructor(private assets: AssetLibrary) {
    this.root.add(this.staticGroup);
    this.root.add(this.baliceroBeaconsGroup);
    this.root.add(this.hoistMaintenanceSignGroup);
    this.root.add(this.nightBeaconsGroup);
    this.root.add(this.outpostFortifiedGroup);
    this.root.add(this.outpostAbandonedGroup);
    this.root.add(this.doorConfigBGroup);
    this.root.add(this.doorConfigCGroup);
    this.root.add(this.archiveWindowShardsGroup);
    this.root.add(this.extLadderRailsGroup);
    this.initMaterials();
    this.buildBajamarGeometry();
    this.buildDynamicCargoGate();
    this.buildHoistAndPumpMachinery();
    this.buildLockedStorageDoor();
    this.buildBaliceroBeacons();
    this.buildTandaFeaturesGeometry();
    this.buildInteractables();
    this.buildExtractionZones();
    this.freezeStaticGroup();
    this.applyPowerAndConfigRules();
  }

  private initMaterials(): void {
    this.wallMat = new THREE.MeshStandardMaterial({
      color: 0x6f7c84,
      map: this.assets.getTiledTexture('wall_c', 3, 1.5),
      normalMap: this.assets.getTiledNormalTexture('wall_c', 3, 1.5),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
      metalness: 0.14,
    });

    this.concreteMat = new THREE.MeshStandardMaterial({
      color: 0x6f7a80,
      map: this.assets.getTiledTexture('concrete_c', 18, 18),
      normalMap: this.assets.getTiledNormalTexture('concrete_c', 18, 18),
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.84,
      metalness: 0.12,
    });

    this.metalMat = new THREE.MeshStandardMaterial({
      color: 0x4b5c69,
      map: this.assets.getTiledTexture('metal_c', 2, 1),
      normalMap: this.assets.getTiledNormalTexture('metal_c', 2, 1),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.5,
      metalness: 0.52,
    });

    this.steelDeckMat = new THREE.MeshStandardMaterial({
      color: 0x5c6f7c,
      map: this.assets.getTiledTexture('metal_c', 6, 6),
      normalMap: this.assets.getTiledNormalTexture('metal_c', 6, 6),
      roughness: 0.58,
      metalness: 0.45,
    });

    this.hazardMat = new THREE.MeshStandardMaterial({
      color: 0xd99a1e,
      roughness: 0.65,
      metalness: 0.2,
    });
  }

  private freezeStaticGroup(): void {
    this.staticGroup.updateMatrixWorld(true);
    this.staticGroup.traverse((o) => {
      o.matrixAutoUpdate = false;
    });
  }

  private addBoxObstacle(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    baseY = 0,
    style: 'wall' | 'container' | 'railing' | 'rack' | 'booth' = 'wall',
    tintHex?: number,
    blocksBullets = true,
    id?: string
  ): ObstacleBox {
    let mat: THREE.MeshStandardMaterial;
    if (style === 'wall' || style === 'booth') {
      mat = tintHex !== undefined ? this.wallMat.clone() : this.wallMat.clone();
      if (tintHex !== undefined) mat.color.setHex(tintHex);
    } else if (style === 'container') {
      mat = this.metalMat.clone();
      if (tintHex !== undefined) mat.color.setHex(tintHex);
    } else if (style === 'rack') {
      mat = new THREE.MeshStandardMaterial({
        color: tintHex ?? 0x6b5c49,
        roughness: 0.72,
        metalness: 0.35,
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: tintHex ?? 0x94a3b8,
        roughness: 0.48,
        metalness: 0.65,
      });
    }

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, baseY + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.staticGroup.add(mesh);

    if (style === 'container') {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.12, 0.16, d + 0.12),
        new THREE.MeshStandardMaterial({ color: 0x182229, roughness: 0.5, metalness: 0.5 })
      );
      cap.position.set(x, baseY + h + 0.08, z);
      this.staticGroup.add(cap);
    } else if (style === 'railing') {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.12, d + 0.02), this.hazardMat);
      stripe.position.set(x, baseY + h - 0.08, z);
      this.staticGroup.add(stripe);
    }

    const obs: ObstacleBox = {
      id,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      height: baseY + h,
      blocksBullets,
      active: true,
      fadeMesh: h >= 2.1 ? mesh : undefined,
      colorHint:
        style === 'container'
          ? '#3b6d8c'
          : style === 'rack'
            ? '#7c6548'
            : style === 'railing'
              ? '#475569'
              : '#64748b',
    };
    this.obstacles.push(obs);
    return obs;
  }

  private addInvisibleCollider(minX: number, maxX: number, minZ: number, maxZ: number, id?: string): void {
    this.obstacles.push({
      id,
      minX,
      maxX,
      minZ,
      maxZ,
      height: 0.4,
      blocksBullets: false,
      active: true,
      colorHint: '#0c2738',
    });
  }

  private addProp(
    key: ModelKey,
    x: number,
    z: number,
    height: number,
    colW: number,
    colD: number,
    rotY = 0,
    baseY = 0,
    blocksBullets = true
  ): void {
    if (colW > 0 && colD > 0) {
      this.obstacles.push({
        minX: x - colW / 2,
        maxX: x + colW / 2,
        minZ: z - colD / 2,
        maxZ: z + colD / 2,
        height: baseY + height,
        blocksBullets,
        active: true,
        colorHint: '#85652a',
      });
    }
    const prop = this.assets.instantiateNormalized(key, height, { rotateY: rotY });
    prop.position.set(x, baseY, z);
    this.staticGroup.add(prop);
  }

  private addLamp(x: number, z: number, colorHex: number, intensity = 5.5, baseY = 0): void {
    const prop = this.assets.instantiateNormalized('prop_lamp', 5.2);
    prop.position.set(x, baseY, z);
    this.staticGroup.add(prop);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.4) })
    );
    bulb.position.set(x, baseY + 4.7, z);
    this.staticGroup.add(bulb);

    const light = new THREE.PointLight(colorHex, intensity, 20, 1.65);
    light.position.set(x, baseY + 4.5, z);
    this.staticGroup.add(light);
  }

  private addRampVisual(
    x1: number,
    z1: number,
    y1: number,
    x2: number,
    z2: number,
    y2: number,
    width: number,
    parent: THREE.Object3D = this.staticGroup
  ): THREE.Group {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const dy = y2 - y1;
    const horiz = Math.hypot(dx, dz);
    const len = Math.hypot(horiz, dy);
    const group = new THREE.Group();
    group.position.set((x1 + x2) / 2, (y1 + y2) / 2 - 0.14, (z1 + z2) / 2);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horiz);
    group.rotation.order = 'YXZ';
    group.rotation.y = yaw;
    group.rotation.x = pitch;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.28, len), this.steelDeckMat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    group.add(slab);

    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, len), this.hazardMat);
      strip.position.x = side * (width / 2 - 0.08);
      group.add(strip);
    }
    parent.add(group);
    return group;
  }

  private buildBajamarGeometry(): void {
    const addGroundSlab = (x: number, z: number, w: number, d: number, y = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, d), this.concreteMat);
      mesh.position.set(x, y - 0.4, z);
      mesh.receiveShadow = true;
      this.staticGroup.add(mesh);
    };

    // South entry & service patio (z: +20..+45)
    addGroundSlab(0, 32.5, 90, 25);
    // Central & East docks (x: -17.5..+45, z: -45..+20)
    addGroundSlab(13.75, -12.5, 62.5, 65);
    // North-west shore north of canal (x: -45..-17.5, z: -45..-20)
    addGroundSlab(-31.25, -32.5, 27.5, 25);

    // Sunken walkable concrete floor of the Low Canal (x: -26.4..-17.5, z: -20..+20, y = -0.35)
    const canalFloor = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.4, 41),
      new THREE.MeshStandardMaterial({ color: 0x3a4850, roughness: 0.92 })
    );
    canalFloor.position.set(-21.9, -0.55, 0);
    canalFloor.receiveShadow = true;
    this.staticGroup.add(canalFloor);

    // Smooth entry/exit ramps into the Low Canal (South at z=20->22.5, North at z=-20->-22.5)
    this.addRampVisual(-21.8, 22.8, 0, -21.8, 19.2, -0.35, 7.6);
    this.addRampVisual(-21.8, -19.2, -0.35, -21.8, -22.8, 0.75, 7.6);

    // Two emergency escape ladders/side-ramps from the Low Canal up to the elevated catwalk (z = +8 and z = -8)!
    this.addRampVisual(-24.2, 8, -0.35, -26.8, 8, 0.75, 3.0);
    this.addRampVisual(-24.2, -8, -0.35, -26.8, -8, 0.75, 3.0);

    // Outer deep tidewater west of catwalk
    const deepWaterMat = new THREE.MeshStandardMaterial({
      color: 0x0b2d3c,
      roughness: 0.25,
      metalness: 0.65,
      emissive: new THREE.Color(0x03141c),
    });
    this.waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 42), deepWaterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.set(-38.5, -0.62, 0);
    this.root.add(this.waterMesh);

    // Dynamic tidewater plane inside the Low Canal (rises visibly when tide comes in and pump is OFF!)
    const canalWaterMat = new THREE.MeshStandardMaterial({
      color: 0x11536b,
      roughness: 0.18,
      metalness: 0.55,
      transparent: true,
      opacity: 0.82,
      emissive: new THREE.Color(0x062330),
    });
    this.canalWaterMesh = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 40.5), canalWaterMat);
    this.canalWaterMesh.rotation.x = -Math.PI / 2;
    this.canalWaterMesh.position.set(-21.9, -0.78, 0);
    this.root.add(this.canalWaterMesh);

    // Tide warning light beacons along canal rim
    for (const tz of [18, 8, -8, -18]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 })
      );
      pole.position.set(-17.3, 1.1, tz);
      this.staticGroup.add(pole);

      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.9, 0.5) })
      );
      lamp.position.set(-17.3, 2.3, tz);
      this.root.add(lamp);
      this.tideBeacons.push(lamp);
    }

    // Perimeter outer walls
    const s = this.arenaHalfSize + 0.6;
    for (const [x, z, w, d] of [
      [0, -s, 90, 1.4],
      [0, s, 90, 1.4],
      [-s, 0, 1.4, 90],
      [s, 0, 1.4, 90],
    ] as [number, number, number, number][]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, d), this.wallMat);
      m.position.set(x, 1.7, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.staticGroup.add(m);
    }

    // ─── ENTRY ZONE: ACCESO SUR (-28, +35) ───
    const spawnRing = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 1.95, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 2.2), side: THREE.DoubleSide })
    );
    spawnRing.rotation.x = -Math.PI / 2;
    spawnRing.position.set(-28, 0.04, 35);
    this.staticGroup.add(spawnRing);

    this.addProp('prop_box', -23, 38.5, 1.4, 1.5, 1.5, 0.15);
    this.addProp('prop_sandbags', -21, 30.5, 1.2, 3.2, 1.2, 0);
    this.addProp('prop_box', -36, 39, 1.35, 1.4, 1.4, 0.35);
    this.addProp('prop_workbench', -37, 29, 1.5, 2.2, 1.2, Math.PI / 2);
    this.addLamp(-24, 36, 0x9bd7ff, 5.5);

    // Harbor mooring bollards & cargo yard clusters in south/east dock plazas
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0xd99a1e, roughness: 0.6, metalness: 0.28 });
    for (const [bx, bz] of [[-16.4, 18], [-16.4, 6], [-16.4, -6], [-16.4, -18], [34, -39], [41, -39]] as const) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.65, 8), bollardMat);
      b.position.set(bx, 0.325, bz);
      this.staticGroup.add(b);
    }
    this.addProp('prop_box', 2, 37, 1.45, 1.5, 1.5, 0.2);
    this.addProp('prop_sandbags', 14, 34, 1.25, 3.4, 1.2, 0);
    this.addProp('prop_box', 35, 34, 1.45, 1.5, 1.5, -0.3);
    this.addProp('prop_oil_barrel', 37.5, 32, 1.05, 0.9, 0.9, 0);
    this.addProp('prop_bush', -38, 39, 1.5, 0, 0, 0);
    this.addProp('prop_bush', 38, 38, 1.5, 0, 0, 0);
    this.addProp('prop_bush', -38, -36, 1.5, 0, 0, 0);
    const crackTex = this.assets.getDecalTexture('decal_crack');
    if (crackTex) {
      const cMat = new THREE.MeshStandardMaterial({ map: crackTex, transparent: true, opacity: 0.65, depthWrite: false });
      for (const [cx, cz, r] of [[-24, 32, 0.4], [-4, 18, 1.1], [12, 24, 2.0], [28, -22, 0.7]] as const) {
        const dec = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), cMat);
        dec.rotation.x = -Math.PI / 2;
        dec.rotation.z = r;
        dec.position.set(cx, 0.032, cz);
        this.staticGroup.add(dec);
      }
    }

    // ─── ELEVATED CATWALK (RUTA EXTERIOR — ALWAYS PASSABLE!) ───
    const catwalk = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.28, 41.2), this.steelDeckMat);
    catwalk.position.set(-29.8, 0.61, 0);
    catwalk.castShadow = true;
    catwalk.receiveShadow = true;
    this.staticGroup.add(catwalk);

    const northLanding = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.8, 6.2), this.steelDeckMat);
    northLanding.position.set(-28.0, 0.35, -23);
    northLanding.castShadow = true;
    northLanding.receiveShadow = true;
    this.staticGroup.add(northLanding);

    this.addRampVisual(-29.8, 24.4, 0, -29.8, 20.2, 0.75, 6.4);

    // Invisible boundary ONLY on far-west deep water (low canal on east is now walkable!)
    this.addInvisibleCollider(-44, -33.2, -26, 20.2, 'deep_water_west');
    // East canal wall keeping low canal distinct from dock except at north/south entrances + central marked swim steps (z = -1.8..+1.8)
    this.addBoxObstacle(-17.1, 10.2, 0.7, 16.4, 1.2, 0, 'railing', 0x475569, false, 'canal_east_rail_s');
    this.addBoxObstacle(-17.1, -10.2, 0.7, 16.4, 1.2, 0, 'railing', 0x475569, false, 'canal_east_rail_n');
    // Marked yellow swim shore steps on BOTH shores at z = 0 (Idea 16)
    this.addRampVisual(-16.2, 0, 0, -18.2, 0, -0.35, 3.2);
    this.addRampVisual(-24.2, 0, -0.35, -26.8, 0, 0.75, 3.0);

    // Catwalk east waist-high cover barriers (with clear gaps at z=+8 and z=-8 for canal escape ladders!)
    this.addBoxObstacle(-26.8, 14.5, 0.8, 4.6, 1.5, 0.75, 'container', 0x3b5868, true);
    this.addBoxObstacle(-26.8, 0, 0.8, 5.2, 1.5, 0.75, 'container', 0x455f6b, true);
    this.addBoxObstacle(-26.8, -14.5, 0.8, 4.6, 1.5, 0.75, 'container', 0x3b5868, true);
    this.addBoxObstacle(-30, -26.4, 10.6, 0.6, 1.15, 0.75, 'railing', undefined, false);
    this.addLamp(-32.5, 16, 0x7dd3fc, 4.2, 0.75);
    this.addLamp(-32.5, -16, 0x7dd3fc, 4.2, 0.75);

    // Escalera de servicio (x: -23.0 -> -15.8, z: -26..-20, y: 0.75 -> 1.6)
    this.addRampVisual(-23.0, -23, 0.75, -15.8, -23, 1.6, 5.8);
    this.addBoxObstacle(-19.5, -26.2, 7.6, 0.5, 1.15, 1.15, 'railing', undefined, false);
    this.addBoxObstacle(-19.5, -19.8, 7.6, 0.5, 1.15, 1.15, 'railing', undefined, false);

    // ─── PATIO DE SERVICIO & MUELLE DE CARGA ───
    this.addBoxObstacle(-2.5, 12, 2.2, 4.8, 2.4, 0, 'container', 0x325b78);
    this.addBoxObstacle(13.5, 16, 5.4, 2.4, 2.5, 0, 'container', 0x8a6d2f);
    this.addBoxObstacle(15.5, 3, 3.6, 3.4, 2.8, 0, 'booth', 0x5c6b73);
    this.addProp('prop_roadblock', 4, 23, 1.45, 4.0, 1.3, 0);
    this.addProp('prop_sandbags', -9, 8, 1.25, 1.4, 3.6, Math.PI / 2);
    this.addProp('prop_box', 8.5, 10.5, 1.45, 1.5, 1.5, 0.2);
    this.addLamp(-13, 24, 0xbae6fd, 5.8);
    this.addLamp(11, 2, 0xffb85c, 6.5);

    // Security bulkhead wall at z = -5 with FOUR clearly engineered openings:
    // 1) Barred decorative vent hole at x: -17.3..-14.1 (NON-traversable solid wall + bars, Idea 8)
    // 2) Destructible Archive Window at x: -14.1..-10.9 (Ideas 2 & 8)
    // 3) Hoist opening at x: -9.5..-3.5 (blocked by hoistBarrierObstacle unless hoist powered!)
    // 4) Cargo Gate opening at x: +1.0..+11.0 (blocked by gateObstacle until gate opened!)
    // 5) Permanent Exterior Staircase at x: +17.7..+20.7 (Idea 5)
    this.addBoxObstacle(-15.7, -5, 3.2, 1.2, 3.1, 0, 'wall', 0x526069, true, 'decorative_barred_vent');
    // Visual iron bars on the non-traversable decorative hole so players never mistake it for a passage!
    const ventFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.2, 1.28),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
    );
    ventFrame.position.set(-15.7, 1.55, -5);
    this.staticGroup.add(ventFrame);
    for (const bx of [-16.25, -15.88, -15.52, -15.15]) {
      const bar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 1.25, 8),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 })
      );
      bar.position.set(bx, 1.55, -5);
      this.staticGroup.add(bar);
    }

    this.addBoxObstacle(-10.2, -5, 1.4, 1.2, 3.1, 0, 'wall', 0x526069);
    this.addBoxObstacle(-1.25, -5, 4.5, 1.2, 3.1, 0, 'wall', 0x526069);
    this.addBoxObstacle(14.35, -5, 6.7, 1.2, 3.1, 0, 'wall', 0x526069);
    this.addBoxObstacle(21.6, -5, 1.8, 1.2, 3.1, 0, 'wall', 0x526069);

    const gantry = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.85, 1.5), this.hazardMat);
    gantry.position.set(6, 3.65, -5);
    this.staticGroup.add(gantry);

    // ─── ANEXO ESTE: REPUESTOS DE TEO + ALMACÉN CON CREDENCIAL ───
    this.addBoxObstacle(22, 24, 1.1, 12, 2.8, 0, 'wall', 0x55626b);
    this.addBoxObstacle(22, -1, 1.1, 8, 2.8, 0, 'wall', 0x55626b);
    this.addBoxObstacle(30, 21, 5.6, 2.4, 2.6, 0, 'container', 0x7c3b2b);
    this.addBoxObstacle(28, 3, 5.2, 2.3, 2.5, 0, 'container', 0x6b6036);
    // Locked storage vault enclosure (x: 34..43, z: 14..22) — door at x=34, z=18!
    this.addBoxObstacle(38.5, 14, 9.0, 0.9, 2.8, 0, 'wall', 0x2f4858);
    this.addBoxObstacle(38.5, 22, 9.0, 0.9, 2.8, 0, 'wall', 0x2f4858);
    this.addProp('prop_sandbags', 32, 11.5, 1.25, 3.2, 1.2, 0.15);
    this.addProp('prop_workbench', 38.5, 9.5, 1.55, 2.3, 1.3, -Math.PI / 2);
    this.addLamp(32, 9, 0xffad42, 6.2);

    // ─── CABINA Y ARCHIVO ELEVADO (x: -16..+16, z: -38..-16, y = 1.6) ───
    const archiveDeck = new THREE.Mesh(new THREE.BoxGeometry(32.2, 1.6, 22.2), this.steelDeckMat);
    archiveDeck.position.set(0, 0.8, -27);
    archiveDeck.castShadow = true;
    archiveDeck.receiveShadow = true;
    this.staticGroup.add(archiveDeck);

    // South Direct Ramp from Muelle de Carga (x: +2..+10, z: -10 -> -16)
    this.addRampVisual(6, -9.8, 0, 6, -16.1, 1.6, 7.8);
    // East Descent Ramp & quiet vantage overlooking Rampa de Inspección (x: +16 -> +22.4, z: -32..-24)
    this.addRampVisual(15.9, -28, 1.6, 22.4, -28, 0, 7.8);

    // Perimeter railings around Elevated Archive/Cabin (4 clean openings: West stairs, South Hoist, South Dock, East Exit!)
    this.addBoxObstacle(0, -38.1, 32.2, 0.55, 1.2, 1.6, 'railing', undefined, false);
    // South railings leaving gaps at x: -13.5..-10.9 (One-way drop!), x: -9.5..-3.5 (Hoist) AND x: +2..+10 (Dock Ramp)
    this.addBoxObstacle(-14.8, -15.9, 2.6, 0.55, 1.2, 1.6, 'railing', undefined, false);
    this.addBoxObstacle(-10.2, -15.9, 1.4, 0.55, 1.2, 1.6, 'railing', undefined, false);
    // One-way curb prevents walking UP from patio back onto elevated deck; player drops down cleanly via [E]
    this.addBoxObstacle(-12.2, -15.9, 2.6, 0.45, 0.35, 1.6, 'railing', 0xfacc15, false, 'one_way_drop_curb');
    // Visible landing pad painted on patio directly below one-way drop (-12.2, 0, -11.4)
    const dropPad = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    dropPad.rotation.x = -Math.PI / 2;
    dropPad.position.set(-12.2, 0.05, -11.4);
    this.staticGroup.add(dropPad);

    this.addBoxObstacle(-0.75, -15.9, 5.5, 0.55, 1.2, 1.6, 'railing', undefined, false);
    this.addBoxObstacle(13, -15.9, 6.0, 0.55, 1.2, 1.6, 'railing', undefined, false);
    // West railings (gap at z: -26..-20)
    this.addBoxObstacle(-16.1, -32, 0.55, 12.0, 1.2, 1.6, 'railing', undefined, false);
    this.addBoxObstacle(-16.1, -18, 0.55, 4.0, 1.2, 1.6, 'railing', undefined, false);
    // East railings (gap at z: -32..-24)
    this.addBoxObstacle(16.1, -35, 0.55, 6.0, 1.2, 1.6, 'railing', undefined, false);
    this.addBoxObstacle(16.1, -20, 0.55, 8.0, 1.2, 1.6, 'railing', undefined, false);

    // Interior shelves & Signal Cabin console booth
    this.addBoxObstacle(-8, -28, 1.3, 8.2, 2.2, 1.6, 'rack', 0x5c4f41, true);
    this.addBoxObstacle(1.5, -28.5, 1.3, 8.6, 2.2, 1.6, 'rack', 0x5c4f41, true);
    this.addProp('bunker_table', -3.5, -34, 1.2, 2.4, 1.3, 0, 1.6);

    // Tall Signal Antenna Tower on North edge
    const mastPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 6.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.3 })
    );
    mastPole.position.set(6.5, 1.6 + 3.2, -35.8);
    this.staticGroup.add(mastPole);
    const antennaBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.35, 0.3) })
    );
    antennaBeacon.position.set(6.5, 1.6 + 6.5, -35.8);
    this.staticGroup.add(antennaBeacon);

    this.addLamp(-10, -34, 0xbae6fd, 5.5, 1.6);
    this.addLamp(10, -22, 0xffe09c, 5.5, 1.6);

    // ─── EXTRACTION AREA: RAMPA DE INSPECCIÓN ───
    // North annex wall split at x: 27.4..30.6 for Annex Service Door (Ideas 8, 10, 12)!
    this.addBoxObstacle(25.7, -11, 3.4, 1.2, 2.8, 0, 'wall', 0x4d5d66);
    this.addBoxObstacle(34.3, -11, 7.4, 1.2, 2.8, 0, 'wall', 0x4d5d66);
    this.addBoxObstacle(26, -34.5, 4.6, 2.1, 2.2, 0, 'container', 0x2d6a4f);
    this.addProp('prop_sandbags', 27.5, -23.5, 1.25, 3.6, 1.3, 0.25);
    this.addLamp(38, -24, 0x4ade80, 5.5);
  }

  private buildDynamicCargoGate(): void {
    this.gateMesh = new THREE.Group();
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(10.0, 3.0, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x475569,
        map: this.assets.getTiledTexture('metal_c', 3, 1.2),
        roughness: 0.45,
        metalness: 0.65,
      })
    );
    panel.position.y = 1.5;
    panel.castShadow = true;
    this.gateMesh.add(panel);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(10.05, 0.42, 0.94), this.hazardMat);
    stripe.position.y = 0.55;
    this.gateMesh.add(stripe);

    this.gateMesh.position.set(this.gateClosedX, 0, -5);
    this.root.add(this.gateMesh);

    this.gateObstacle = {
      id: 'cargo_gate_obstacle',
      minX: 1.0,
      maxX: 11.0,
      minZ: -5.55,
      maxZ: -4.45,
      height: 3.1,
      blocksBullets: true,
      active: true,
      colorHint: '#f59e0b',
    };
    this.obstacles.push(this.gateObstacle);
  }

  private buildHoistAndPumpMachinery(): void {
    // Hoist ramp connecting Patio/Dock (z=-5.8, y=0) directly to Elevated Cabin Deck (z=-16, y=1.6)
    const hoistRampGroup = this.addRampVisual(-6.5, -5.8, 0, -6.5, -16.1, 1.6, 5.6, this.root);
    this.hoistDeckMesh = hoistRampGroup.children[0] as THREE.Mesh;

    // Hoist gate barrier blocking access whenever hoist is NOT powered or is in maintenance!
    this.hoistBarrierMesh = new THREE.Group();
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 2.2, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.55, metalness: 0.45 })
    );
    bar.position.y = 1.1;
    this.hoistBarrierMesh.add(bar);
    const hazard = new THREE.Mesh(new THREE.BoxGeometry(5.84, 0.36, 0.74), this.hazardMat);
    hazard.position.y = 1.45;
    this.hoistBarrierMesh.add(hazard);
    this.hoistBarrierMesh.position.set(-6.5, 0, -5.1);
    this.root.add(this.hoistBarrierMesh);

    this.hoistBarrierObstacle = {
      id: 'hoist_gate_obstacle',
      minX: -9.5,
      maxX: -3.5,
      minZ: -5.6,
      maxZ: -4.5,
      height: 2.3,
      blocksBullets: true,
      active: true,
      colorHint: '#ea580c',
    };
    this.obstacles.push(this.hoistBarrierObstacle);

    // Visual maintenance barricade cone/sign when config === 'hoist_maintenance'
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
    for (const cx of [-8.2, -4.8]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 10), coneMat);
      cone.position.set(cx, 0.45, -3.5);
      this.hoistMaintenanceSignGroup.add(cone);
    }

    // Pump housing & glowing status ring next to Low Canal south rim
    const pumpBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.5, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x1e3a4c, roughness: 0.5, metalness: 0.55 })
    );
    pumpBox.position.set(-16.2, 0.75, 21.5);
    this.staticGroup.add(pumpBox);
    this.pumpIndicatorMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 12, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.5, 0.5) })
    );
    this.pumpIndicatorMesh.position.set(-16.2, 1.8, 21.5);
    this.root.add(this.pumpIndicatorMesh);
  }

  private buildLockedStorageDoor(): void {
    this.lockedDoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 2.7, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42, metalness: 0.65 })
    );
    this.lockedDoorMesh.position.set(34.1, 1.35, 18.0);
    this.root.add(this.lockedDoorMesh);

    this.lockedDoorObstacle = {
      id: 'locked_storage_door_obs',
      minX: 33.6,
      maxX: 34.6,
      minZ: 14.3,
      maxZ: 21.7,
      height: 2.8,
      blocksBullets: true,
      active: true,
      colorHint: '#14b8a6',
    };
    this.obstacles.push(this.lockedDoorObstacle);
  }

  private buildBaliceroBeacons(): void {
    // Glowing Balicero buoys marking safe canal entries & escape ladders (shown when frequencyRecipient === 'baliceros')
    const spots: [number, number, number][] = [
      [-25.5, 0.0, 21.5],
      [-25.2, 0.75, 8.0],
      [-25.2, 0.75, -8.0],
      [-23.5, 0.75, -21.5],
    ];
    for (const [bx, by, bz] of spots) {
      const buoy = this.assets.instantiateNormalized('prop_buoy', 1.45, { groundY: true, centerXZ: true });
      buoy.position.set(bx, by, bz);
      this.baliceroBeaconsGroup.add(buoy);
      const light = new THREE.PointLight(0x2dd4bf, 4.2, 12);
      light.position.set(bx, by + 1.8, bz);
      this.baliceroBeaconsGroup.add(light);
    }
    this.baliceroBeaconsGroup.visible = false;
  }

  private createGraffitiTexture(text: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(8, 18, 240, 92);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 20, 236, 88);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 20), 128, 64, 218);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  /** Builds geometry & obstacles for Ideas 1, 2, 5, 6, 7, 8, 10, 12, 14, 15, 16, 21, 25. */
  private buildTandaFeaturesGeometry(): void {
    // 1. Destructible Archive Window at x=-12.5, z=-5 (width 3.2, Ideas 2 & 8)
    const winFrameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 1.2), winFrameMat);
    sill.position.set(-12.5, 0.175, -5);
    this.staticGroup.add(sill);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 1.2), winFrameMat);
    lintel.position.set(-12.5, 2.75, -5);
    this.staticGroup.add(lintel);

    this.archiveWindowGlassMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 2.1, 0.18),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.48,
        roughness: 0.12,
        metalness: 0.35,
      })
    );
    this.archiveWindowGlassMesh.position.set(-12.5, 1.4, -5);
    this.root.add(this.archiveWindowGlassMesh);

    const shardMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.7, roughness: 0.2 });
    for (const [sx, sz] of [[-13.4, -4.1], [-12.2, -5.8], [-11.5, -4.3], [-12.9, -5.6]]) {
      const sh = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.08, 4), shardMat);
      sh.position.set(sx, 0.04, sz);
      sh.rotation.y = sx * 1.7;
      this.archiveWindowShardsGroup.add(sh);
    }
    this.archiveWindowShardsGroup.visible = false;

    this.archiveWindowObstacle = {
      id: 'archive_window_obstacle',
      minX: -14.1,
      maxX: -10.9,
      minZ: -5.55,
      maxZ: -4.45,
      height: 2.5,
      blocksBullets: false,
      active: true,
      colorHint: '#38bdf8',
    };
    this.obstacles.push(this.archiveWindowObstacle);

    // 2. Permanent Exterior Staircase at x=19.2, z=-5 (width 3.0, Idea 5)
    const extFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 1.3), this.hazardMat);
    extFrame.position.set(19.2, 3.0, -5);
    this.staticGroup.add(extFrame);

    this.extLadderHatchMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 2.7, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.55, metalness: 0.6 })
    );
    this.extLadderHatchMesh.position.set(19.2, 1.35, -5);
    this.root.add(this.extLadderHatchMesh);

    // Green glowing exterior rails shown once permanently unlocked!
    const railMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 2.2, 1.1) });
    for (const rx of [17.95, 20.45]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.4, 3.6), railMat);
      rail.position.set(rx, 0.7, -5);
      this.extLadderRailsGroup.add(rail);
    }
    const ladderPad = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 4.2),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    );
    ladderPad.rotation.x = -Math.PI / 2;
    ladderPad.position.set(19.2, 0.05, -5);
    this.extLadderRailsGroup.add(ladderPad);
    this.extLadderRailsGroup.visible = false;

    this.extLadderObstacle = {
      id: 'exterior_ladder_obstacle',
      minX: 17.7,
      maxX: 20.7,
      minZ: -5.55,
      maxZ: -4.45,
      height: 2.8,
      blocksBullets: true,
      active: true,
      colorHint: '#ef4444',
    };
    this.obstacles.push(this.extLadderObstacle);

    // 3. Annex Service Door at x=29, z=-11 (width 3.2, Ideas 8, 10, 12)
    this.annexDoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 2.7, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.5, metalness: 0.55 })
    );
    this.annexDoorMesh.position.set(29.0, 1.35, -11);
    this.root.add(this.annexDoorMesh);

    this.annexDoorObstacle = {
      id: 'annex_service_door_obs',
      minX: 27.4,
      maxX: 30.6,
      minZ: -11.55,
      maxZ: -10.45,
      height: 2.8,
      blocksBullets: true,
      active: true,
      colorHint: '#84cc16',
    };
    this.obstacles.push(this.annexDoorObstacle);

    // 4. Reactive Customs Outpost (Idea 6 — Fortified vs Abandoned around x=19, z=4.2)
    const fortBar = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 1.4, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 })
    );
    fortBar.position.set(19.3, 0.7, 4.2);
    this.outpostFortifiedGroup.add(fortBar);
    const fortLamp = new THREE.PointLight(0xef4444, 4.2, 10);
    fortLamp.position.set(19.3, 2.6, 4.2);
    this.outpostFortifiedGroup.add(fortLamp);
    this.outpostFortifiedGroup.visible = false;

    this.outpostFortifiedObstacle = {
      id: 'outpost_fortified_barrier',
      minX: 17.1,
      maxX: 21.5,
      minZ: 3.5,
      maxZ: 4.9,
      height: 1.5,
      blocksBullets: true,
      active: false,
      colorHint: '#dc2626',
    };
    this.obstacles.push(this.outpostFortifiedObstacle);

    const abCrate = this.assets.instantiateNormalized('prop_box', 0.9, { groundY: true, centerXZ: true });
    abCrate.position.set(18.0, 0, 1.2);
    this.outpostAbandonedGroup.add(abCrate);
    const abLight = new THREE.PointLight(0x4ade80, 3.5, 9);
    abLight.position.set(18.0, 2.1, 1.2);
    this.outpostAbandonedGroup.add(abLight);
    this.outpostAbandonedGroup.visible = false;

    // 5. Door Configs B & C temporary barricades (Idea 25)
    const cfgBCont = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.4, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.6, metalness: 0.4 })
    );
    cfgBCont.position.set(10.0, 1.2, 10.5);
    this.doorConfigBGroup.add(cfgBCont);
    this.doorConfigBGroup.visible = false;
    this.doorConfigBObstacle = {
      id: 'door_cfg_b_obs',
      minX: 8.3,
      maxX: 11.7,
      minZ: 9.5,
      maxZ: 11.5,
      height: 2.4,
      blocksBullets: true,
      active: false,
    };
    this.obstacles.push(this.doorConfigBObstacle);

    const cfgCBar = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.8, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.6, metalness: 0.45 })
    );
    cfgCBar.position.set(-4.0, 0.9, 17.2);
    this.doorConfigCGroup.add(cfgCBar);
    this.doorConfigCGroup.visible = false;
    this.doorConfigCObstacle = {
      id: 'door_cfg_c_obs',
      minX: -6.3,
      maxX: -1.7,
      minZ: 16.6,
      maxZ: 17.8,
      height: 1.8,
      blocksBullets: true,
      active: false,
    };
    this.obstacles.push(this.doorConfigCObstacle);

    // 6. Idea 14: Vaultable Low Fences (explicitly designed with yellow vault chevrons)
    const fenceSpecs: VaultFenceDef[] = [
      { id: 'vault_patio_south', x: -6.0, z: 19.5, w: 4.4, d: 0.55, axis: 'z', label: 'Saltar valla del patio' },
      { id: 'vault_dock_mid', x: 4.0, z: 6.0, w: 4.2, d: 0.55, axis: 'z', label: 'Saltar valla del muelle' },
      { id: 'vault_ramp_cover', x: 26.5, z: -20.5, w: 4.2, d: 0.55, axis: 'z', label: 'Saltar valla de la rampa' },
    ];
    for (const f of fenceSpecs) {
      this.vaultFences.push(f);
      this.addBoxObstacle(f.x, f.z, f.w, f.d, 1.02, 0, 'railing', 0xeab308, false, f.id);
    }

    // 7. Idea 15: Portable Ladder Mounts (3 compatible points with ghost preview & deployed mesh)
    const ladderSpecs: Array<{ id: string; label: string; from: [number, number, number]; to: [number, number, number] }> = [
      { id: 'ladder_patio_archive', label: 'Escalera portátil · Subir al Archivo (Oeste)', from: [-13.8, 0, -12.0], to: [-13.8, 1.6, -16.8] },
      { id: 'ladder_canal_shortcut', label: 'Escalera portátil · Cruce rápido al Canal', from: [-15.8, 0, 12.0], to: [-18.8, -0.35, 12.0] },
      { id: 'ladder_annex_overlook', label: 'Escalera portátil · Subir al Archivo (Este)', from: [18.2, 0, -19.5], to: [14.4, 1.6, -19.5] },
    ];
    for (const ls of ladderSpecs) {
      const from = new THREE.Vector3(...ls.from);
      const to = new THREE.Vector3(...ls.to);
      const ghostGroup = new THREE.Group();
      const solidGroup = new THREE.Group();

      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const dy = to.y - from.y;
      const horiz = Math.hypot(dx, dz);
      const len = Math.hypot(horiz, dy);
      const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
      const yaw = Math.atan2(dx, dz);
      const pitch = -Math.atan2(dy, horiz);

      const ghostMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.35, wireframe: false });
      const gSlab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, len), ghostMat);
      gSlab.position.copy(mid);
      gSlab.rotation.order = 'YXZ';
      gSlab.rotation.y = yaw;
      gSlab.rotation.x = pitch;
      ghostGroup.add(gSlab);
      // Start & End landing rings for clear pre-confirm preview!
      for (const p of [from, to]) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.45, 0.68, 20),
          new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(p.x, p.y + 0.08, p.z);
        ghostGroup.add(ring);
      }
      ghostGroup.visible = false;
      this.root.add(ghostGroup);

      const solidMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.6 });
      const sSlab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, len), solidMat);
      sSlab.position.copy(mid);
      sSlab.rotation.order = 'YXZ';
      sSlab.rotation.y = yaw;
      sSlab.rotation.x = pitch;
      solidGroup.add(sSlab);
      solidGroup.visible = false;
      this.root.add(solidGroup);

      this.ladderMounts.push({
        id: ls.id,
        label: ls.label,
        from,
        to,
        deployed: false,
        ghostGroup,
        solidGroup,
      });
    }

    // 8. Idea 7: 6 predefined Graffiti wall surfaces
    const surfSpecs: Array<{ surfaceId: string; label: string; pos: [number, number, number]; rotY: number }> = [
      { surfaceId: 'wall_entry_south', label: 'Muro de Acceso Sur', pos: [-22.8, 1.5, 43.8], rotY: Math.PI },
      { surfaceId: 'wall_patio_bulkhead', label: 'Mamparo del Patio', pos: [-10.2, 1.5, -4.35], rotY: 0 },
      { surfaceId: 'wall_dock_booth', label: 'Garita del Muelle', pos: [15.5, 1.5, 4.78], rotY: 0 },
      { surfaceId: 'wall_archive_north', label: 'Muro del Archivo Elevado', pos: [0, 3.0, -37.7], rotY: 0 },
      { surfaceId: 'wall_annex_east', label: 'Muro del Anexo Este', pos: [21.35, 1.5, 22.0], rotY: -Math.PI / 2 },
      { surfaceId: 'wall_ramp_exit', label: 'Muro de la Rampa de Inspección', pos: [34.5, 1.5, -11.68], rotY: Math.PI },
    ];
    for (const sp of surfSpecs) {
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 1.05),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.96, side: THREE.DoubleSide })
      );
      plane.position.set(...sp.pos);
      plane.rotation.y = sp.rotY;
      plane.visible = false;
      this.root.add(plane);
      this.graffitiSurfaces.push({
        surfaceId: sp.surfaceId,
        label: sp.label,
        pos: new THREE.Vector3(...sp.pos),
        rotY: sp.rotY,
        mesh: plane,
      });
    }

    // 9. Idea 21: Night Beacons (2 altered lit routes readable in night shift!)
    const nightPts: [number, number, number, number][] = [
      [-29.8, 1.5, 10, 0x38bdf8],
      [-29.8, 1.5, -10, 0x38bdf8],
      [-12.5, 1.8, -5.0, 0xfacc15],
      [19.2, 1.8, -5.0, 0x4ade80],
      [29.0, 1.8, -11.0, 0x84cc16],
      [28.0, 1.5, -26.0, 0x4ade80],
    ];
    for (const [nx, ny, nz, hex] of nightPts) {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 10),
        new THREE.MeshBasicMaterial({ color: hex })
      );
      orb.position.set(nx, ny, nz);
      this.nightBeaconsGroup.add(orb);
      const nl = new THREE.PointLight(hex, 5.2, 15);
      nl.position.set(nx, ny + 0.3, nz);
      this.nightBeaconsGroup.add(nl);
    }
    this.nightBeaconsGroup.visible = false;
  }

  private makeTerminalInteractable(
    id: string,
    kind: WorldInteractable['kind'],
    label: string,
    pos: THREE.Vector3,
    haloColor: THREE.Color,
    radius = 3.2,
    opts?: { warningLabel?: string; reusable?: boolean; bodyColor?: number; meshOverride?: THREE.Object3D }
  ): { led: THREE.Mesh; inter: WorldInteractable } {
    const group = new THREE.Group();
    let led: THREE.Mesh;

    if (opts?.meshOverride) {
      group.add(opts.meshOverride);
      led = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        new THREE.MeshBasicMaterial({ color: haloColor.clone() })
      );
      led.position.set(0, 1.4, 0);
      group.add(led);
    } else {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 1.5, 0.6),
        new THREE.MeshStandardMaterial({ color: opts?.bodyColor ?? 0x1e293b, roughness: 0.5, metalness: 0.6 })
      );
      post.position.y = 0.75;
      post.castShadow = true;
      group.add(post);

      led = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.28, 0.08),
        new THREE.MeshBasicMaterial({ color: haloColor.clone() })
      );
      led.position.set(0, 1.18, 0.32);
      group.add(led);
    }

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.88, 28),
      new THREE.MeshBasicMaterial({
        color: haloColor,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.06;
    group.add(halo);
    group.position.copy(pos);
    this.root.add(group);

    const inter: WorldInteractable = {
      id,
      kind,
      label,
      warningLabel: opts?.warningLabel,
      position: pos.clone(),
      radius,
      used: false,
      reusable: opts?.reusable,
      statusTag: 'DISPONIBLE',
      mesh: group,
      halo,
    };
    this.interactables.push(inter);
    return { led, inter };
  }

  private buildInteractables(): void {
    // 1. Cuadro de Control del Portón (Muelle de Carga)
    const gateCtrl = this.makeTerminalInteractable(
      'bajamar_gate_control',
      'gate_control',
      'Abrir Portón de Carga',
      new THREE.Vector3(12.6, 0, -1.6),
      new THREE.Color(2.5, 1.35, 0.25),
      3.6,
      {
        warningLabel: '⚠️ Abrir Portón — AVISO: el timbre de fin de turno atraerá a la patrulla (pierdes bono sigilo)',
      }
    );
    this.gateControlLed = gateCtrl.led;

    // 2. Cuadro de Corriente del Patio de Servicio (Montacargas vs Bomba del Canal — reusable!)
    const powerCtrl = this.makeTerminalInteractable(
      'bajamar_power_panel',
      'power_panel',
      'Cuadro de Corriente (Montacargas / Bomba)',
      new THREE.Vector3(-14.2, 0, 24.5),
      new THREE.Color(0.35, 2.0, 2.6),
      3.6,
      { reusable: true, bodyColor: 0x0f2537 }
    );
    this.powerPanelLed = powerCtrl.led;

    // 3. Panel Exterior de Antena — Comprobación exterior (Patio de Servicio)
    this.makeTerminalInteractable(
      'bajamar_antenna_exterior',
      'antenna_exterior',
      'Comprobación exterior · Leer identificador de emisión',
      new THREE.Vector3(-10.8, 0, 16.5),
      new THREE.Color(2.5, 2.0, 0.35),
      3.4,
      { bodyColor: 0x263542 }
    );

    // 4. Consola de la Cabina de Señalización Elevada — Acceso a la cabina (Fragmento completo)
    this.makeTerminalInteractable(
      'bajamar_antenna_cabin',
      'antenna_cabin',
      'Consola de Cabina · Copiar fragmento de frecuencia',
      new THREE.Vector3(6.5, 1.6, -32.2),
      new THREE.Color(0.4, 2.4, 1.7),
      3.4,
      { bodyColor: 0x102a2e }
    );

    // 5. Cinta del Turno de Noche (Archivo Elevado)
    const tapeDeck = new THREE.Group();
    const deckBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.45, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 })
    );
    deckBox.position.y = 0.225;
    tapeDeck.add(deckBox);
    const reelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 2.1, 2.5) });
    for (const rx of [-0.18, 0.18]) {
      const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 16), reelMat);
      reel.position.set(rx, 0.49, 0);
      tapeDeck.add(reel);
    }
    this.makeTerminalInteractable(
      'bajamar_night_tape',
      'mission_tape',
      'Recoger Cinta del turno de noche',
      new THREE.Vector3(-3.5, 1.6, -31.8),
      new THREE.Color(2.6, 2.0, 0.35),
      3.2,
      { meshOverride: tapeDeck }
    );

    // 6. Desvío Opcional: Repuestos de Teo (Anexo Este)
    const partsMesh = this.assets.instantiateNormalized('loot_bluebox', 0.82, { groundY: true, centerXZ: true });
    this.makeTerminalInteractable(
      'bajamar_teo_parts',
      'optional_parts',
      'Recoger Repuestos de precisión (Opcional · Teo)',
      new THREE.Vector3(35, 0, 9.5),
      new THREE.Color(0.35, 1.85, 2.5),
      3.1,
      { meshOverride: partsMesh }
    );

    // 7. Puerta del Almacén Opcional (Requiere Credencial de Almacén — Polish #22)
    this.makeTerminalInteractable(
      'bajamar_locked_storage',
      'locked_storage_door',
      'Almacén Blindado (Requiere Credencial de Aduana)',
      new THREE.Vector3(32.5, 0, 18.0),
      new THREE.Color(0.25, 2.2, 1.9),
      3.2,
      { bodyColor: 0x0f4c5c }
    );

    // 8. Baliza del Espigón Norte
    const testBuoyMesh = this.assets.instantiateNormalized('prop_beacon', 1.7, { groundY: true, centerXZ: true });
    this.makeTerminalInteractable(
      'bajamar_test_buoy',
      'test_buoy',
      'Comprobar Baliza del Espigón Norte',
      new THREE.Vector3(-20.5, 0, 35.5),
      new THREE.Color(0.55, 2.1, 1.3),
      3.1,
      { meshOverride: testBuoyMesh }
    );

    // 9. Carteles de Humor Ambiental Original (Sección 5 + Polish #28)
    this.makeTerminalInteractable(
      'bajamar_sign_hoist',
      'humor_sign',
      'Leer cartel de mantenimiento del montacargas',
      new THREE.Vector3(-9.8, 0, -2.5),
      new THREE.Color(1.8, 1.5, 0.4),
      2.8,
      { reusable: true, bodyColor: 0x3f3422 }
    );
    this.makeTerminalInteractable(
      'bajamar_sign_siren',
      'humor_sign',
      'Leer placa del nivel de marea',
      new THREE.Vector3(-17.4, 0, 21.8),
      new THREE.Color(1.5, 1.8, 2.1),
      2.8,
      { reusable: true, bodyColor: 0x243442 }
    );

    // 10. Idea 1: One-Way Drop from Elevated Archive to Patio
    this.makeTerminalInteractable(
      'bajamar_one_way_drop',
      'one_way_drop',
      'Sin vuelta por aquí · Saltar al patio (↓ 1.6 m)',
      new THREE.Vector3(-12.2, 1.6, -16.2),
      new THREE.Color(2.5, 2.0, 0.25),
      2.8,
      {
        reusable: true,
        warningLabel: '⚠️ Sin vuelta por aquí — Aterrizas en el patio (-12, -11) con acceso libre al muelle y salida',
        bodyColor: 0x854d0e,
      }
    );

    // 11. Ideas 2 & 8: Breakable Archive Window
    this.makeTerminalInteractable(
      'bajamar_archive_window',
      'breakable_window',
      'Romper ventana del archivo',
      new THREE.Vector3(-12.5, 0, -3.7),
      new THREE.Color(0.35, 2.1, 2.6),
      3.1,
      {
        warningLabel: '⚠️ Entrada rápida · ruido alto — Romper cristal ahorra ~40 s pero alerta a patrullas cercanas',
        bodyColor: 0x0c4a6e,
      }
    );

    // 12. Idea 5: Permanent Exterior Staircase Latch (opened from INSIDE north side!)
    this.makeTerminalInteractable(
      'bajamar_exterior_ladder_latch',
      'exterior_ladder_latch',
      'Soltar seguro de la Escalera Exterior (Atajo permanente)',
      new THREE.Vector3(19.2, 0, -7.2),
      new THREE.Color(0.35, 2.4, 1.1),
      3.1,
      {
        warningLabel: '✓ Abrir desde dentro desbloquea este atajo para TODAS tus futuras incursiones en Bajamar',
        bodyColor: 0x14532d,
      }
    );

    // 13. Ideas 8, 10, 12: Annex Service Door (Code 4719 OR Breach)
    this.makeTerminalInteractable(
      'bajamar_annex_door',
      'annex_service_door',
      'Puerta de servicio del Anexo (Código 4719 / Forzar)',
      new THREE.Vector3(29.0, 0, -9.5),
      new THREE.Color(1.4, 2.2, 0.35),
      3.2,
      {
        warningLabel: 'Puerta de servicio · Usa el código 4719 (silencioso) o fuerza la cerradura (ruido alto, daño persistente)',
        bodyColor: 0x365314,
      }
    );

    // 14. Idea 12: Readable Notes (Code 4719 & Canal Swim Route)
    this.makeTerminalInteractable(
      'note_annex_code',
      'readable_note',
      'Leer nota de turno (Código de servicio)',
      new THREE.Vector3(13.2, 0, 4.8),
      new THREE.Color(2.4, 2.2, 0.6),
      2.6,
      { reusable: true, bodyColor: 0x422006 }
    );
    this.makeTerminalInteractable(
      'note_canal_route',
      'readable_note',
      'Leer nota húmeda del canal',
      new THREE.Vector3(-24.8, 0.75, 19.6),
      new THREE.Color(0.5, 2.1, 2.4),
      2.6,
      { reusable: true, bodyColor: 0x164e63 }
    );

    // 15. Idea 7: Graffiti Wall Spots (reusable & replaceable)
    for (const gs of this.graffitiSurfaces) {
      const offsetPos = gs.pos.clone();
      offsetPos.y = Math.max(0, this.getGroundHeight(offsetPos.x, offsetPos.z));
      this.makeTerminalInteractable(
        `graffiti_${gs.surfaceId}`,
        'graffiti_wall',
        `Dejar rastro (grafiti) · ${gs.label}`,
        offsetPos,
        new THREE.Color(2.2, 1.9, 0.35),
        2.9,
        { reusable: true, bodyColor: 0x1e293b }
      );
    }

    // 16. Idea 14: Vaultable Low Fences
    for (const f of this.vaultFences) {
      this.makeTerminalInteractable(
        `interact_${f.id}`,
        'vault_fence',
        `${f.label} (0.4 s · ruido bajo)`,
        new THREE.Vector3(f.x, 0, f.z),
        new THREE.Color(2.4, 2.0, 0.3),
        2.7,
        { reusable: true, bodyColor: 0x854d0e }
      );
    }

    // 17. Idea 15: Portable Ladder Mounts
    for (const lm of this.ladderMounts) {
      this.makeTerminalInteractable(
        `interact_${lm.id}`,
        'ladder_mount',
        `${lm.label} [1/incursión]`,
        lm.from.clone(),
        new THREE.Color(0.45, 2.3, 1.2),
        3.2,
        { reusable: true, bodyColor: 0x14532d }
      );
    }

    // 18. Idea 18: Teo's Personal Favor Photo (Cabina Elevada)
    this.makeTerminalInteractable(
      'bajamar_teo_photo',
      'teo_photo',
      'Recoger foto descolorida (Favor personal de Teo)',
      new THREE.Vector3(-1.8, 1.6, -34.2),
      new THREE.Color(2.5, 1.7, 0.7),
      2.8,
      { bodyColor: 0x78350f }
    );

    // 19. Idea 20: Braulio's Relay Fuse (Muelle de Carga)
    this.makeTerminalInteractable(
      'bajamar_braulio_fuse',
      'braulio_fuse',
      'Recoger fusible térmico de boya (Braulio)',
      new THREE.Vector3(10.5, 0, 14.5),
      new THREE.Color(2.4, 2.1, 0.35),
      2.9,
      { bodyColor: 0x713f12 }
    );

    // 20. Idea 10: False Rumor World Explanation Sign
    this.makeTerminalInteractable(
      'bajamar_rumor_clue',
      'rumor_clue',
      'Leer parte del turno anterior (Rumor desmentido)',
      new THREE.Vector3(27.0, 0, -9.2),
      new THREE.Color(2.4, 0.9, 0.4),
      2.9,
      { reusable: true, bodyColor: 0x7c2d12 }
    );

    // 21. Secondary Contraband Event Cache (Muelle de Carga)
    this.makeTerminalInteractable(
      'sec_ev_contraband_bj',
      'contraband_cache',
      'Asegurar Paquete Sellado de Contrabando (Opcional)',
      new THREE.Vector3(14.5, 0, 22.0),
      new THREE.Color(2.6, 1.4, 0.25),
      2.8,
      { bodyColor: 0x9a3412 }
    );
  }

  private buildExtractionZones(): void {
    for (const ex of this.extractions) {
      const group = new THREE.Group();
      group.position.copy(ex.center);

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(ex.radius, 40),
        new THREE.MeshBasicMaterial({
          color: 0x22c55e,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
        })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.05;
      group.add(disc);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(ex.radius - 0.25, ex.radius, 40),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.2, 0.9), side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.07;
      group.add(ring);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(ex.radius * 0.9, ex.radius * 0.9, 6.2, 32, 1, true),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.35, 1.9, 0.8),
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beacon.position.y = 3.1;
      group.add(beacon);

      const light = new THREE.PointLight(0x4ade80, 4.2, 18);
      light.position.set(0, 3.0, 0);
      group.add(light);

      this.root.add(group);
      this.extractVisuals.push({ ring, beacon, light });
    }
  }

  /** Single authoritative rule synchronizing machinery, real collisions, visuals, and map tags! */
  private applyPowerAndConfigRules(): void {
    const hoistBroken = this.configId === 'hoist_maintenance';
    if (hoistBroken && this.powerMode === 'hoist') {
      this.powerMode = 'none';
    }

    const hoistOpen = !hoistBroken && this.powerMode === 'hoist';
    this.hoistBarrierObstacle.active = !hoistOpen;
    this.hoistBarrierMesh.visible = !hoistOpen;
    this.hoistMaintenanceSignGroup.visible = hoistBroken;
    (this.hoistDeckMesh.material as THREE.MeshStandardMaterial).color.setHex(
      hoistOpen ? 0x3c7a62 : hoistBroken ? 0x6b3a2e : 0x5c6f7c
    );

    const pumpOn = this.powerMode === 'pump';
    (this.pumpIndicatorMesh.material as THREE.MeshBasicMaterial).color.setRGB(
      pumpOn ? 0.3 : 0.6,
      pumpOn ? 2.2 : 0.6,
      pumpOn ? 2.6 : 0.6
    );
    (this.powerPanelLed.material as THREE.MeshBasicMaterial).color.setRGB(
      hoistOpen ? 2.4 : pumpOn ? 0.3 : 1.6,
      hoistOpen ? 1.8 : pumpOn ? 2.2 : 1.1,
      hoistOpen ? 0.3 : pumpOn ? 2.6 : 0.4
    );

    const pCtrl = this.interactables.find((i) => i.id === 'bajamar_power_panel');
    if (pCtrl) {
      pCtrl.statusTag =
        this.powerMode === 'hoist'
          ? 'ABIERTO'
          : this.powerMode === 'pump'
            ? 'ABIERTO'
            : hoistBroken
              ? 'MANTENIMIENTO'
              : 'DISPONIBLE';
    }
  }

  public getPowerMode(): BajamarPowerMode {
    return this.powerMode;
  }

  public getConfigId(): BajamarConfigId {
    return this.configId;
  }

  public isCabinConsoleFaulty(): boolean {
    return this.cabinConsoleFaulty;
  }

  public setPowerMode(mode: BajamarPowerMode): { ok: boolean; reason?: string } {
    if (mode === 'hoist' && this.configId === 'hoist_maintenance') {
      return {
        ok: false,
        reason: 'El montacargas está en mantenimiento en esta incursión («Avería resuelta. Falta que funcione»).',
      };
    }
    this.powerMode = mode;
    this.applyPowerAndConfigRules();
    return { ok: true };
  }

  public resetDynamicState(opts?: BajamarResetOptions): void {
    this.configId = opts?.config ?? 'normal';
    this.frequencyRecipient = opts?.frequencyRecipient ?? null;
    this.cabinConsoleFaulty = opts?.cabinConsoleFaulty === true;
    this.doorConfig = opts?.doorConfig ?? 'A';
    this.timeOfDay = opts?.timeOfDay ?? 'dawn';
    this.activeRumor = opts?.rumor ?? null;
    this.alteredRoutes = opts?.alteredRoutes === true;
    this.powerMode = 'none';
    this.tideElapsed = this.alteredRoutes ? 44 : 0;
    this.tidePhase = 'low';
    this.tideSirenFired = false;
    this.tideHighFired = false;

    const ws: BajamarWorldPersistentState | undefined = opts?.worldState;

    // Reset Cargo Gate
    this.gateOpening = false;
    this.gateOpenProgress = 0;
    this.gateMesh.position.x = this.gateClosedX;
    this.gateObstacle.minX = 1.0;
    this.gateObstacle.maxX = 11.0;
    this.gateObstacle.active = true;
    (this.gateControlLed.material as THREE.MeshBasicMaterial).color.setRGB(2.6, 1.25, 0.2);

    // Reset Locked Storage Door
    this.lockedDoorMesh.visible = true;
    this.lockedDoorObstacle.active = true;

    // Ideas 2 & 8: Archive Window persistent state
    this.archiveWindowBroken = Boolean(!opts?.isChallengeRun && ws?.archiveWindowBroken);
    this.syncArchiveWindowVisuals();

    // Idea 5 & 25: Permanent Exterior Staircase (precedence over Door Config B/C in campaign!)
    this.exteriorLadderUnlocked = Boolean(!opts?.isChallengeRun && ws?.exteriorLadderUnlocked);
    this.syncExteriorLadderVisuals();

    // Ideas 8, 10, 12, 25: Annex Service Door
    const rumorOpensAnnex = Boolean(this.activeRumor?.isTrue && this.activeRumor.effectKind === 'annex_open');
    const persistedBreach = Boolean(!opts?.isChallengeRun && ws?.annexDoorBreached);
    this.annexDoorBreachedThisRaid = false;
    this.annexDoorOpen = persistedBreach || rumorOpensAnnex || this.doorConfig === 'B';
    this.syncAnnexDoorVisuals();

    // Idea 6: Reactive Outpost
    this.outpostState = !opts?.isChallengeRun && ws ? ws.outpostState : 'default';
    this.outpostFortifiedGroup.visible = this.outpostState === 'fortified';
    this.outpostFortifiedObstacle.active = this.outpostState === 'fortified';
    this.outpostAbandonedGroup.visible = this.outpostState === 'abandoned';

    // Idea 25: Door Configs B & C barricades (never block permanent exterior ladder!)
    const enableB = this.doorConfig === 'B' || this.alteredRoutes;
    const enableC = this.doorConfig === 'C' || this.alteredRoutes;
    this.doorConfigBGroup.visible = enableB;
    this.doorConfigBObstacle.active = enableB;
    this.doorConfigCGroup.visible = enableC;
    this.doorConfigCObstacle.active = enableC;

    // Idea 7: Graffiti wall marks
    this.applyGraffitiMarks(!opts?.isChallengeRun && ws ? ws.graffitiMarks : []);

    // Idea 15: Reset portable ladder mounts
    for (const lm of this.ladderMounts) {
      lm.deployed = false;
      lm.ghostGroup.visible = false;
      lm.solidGroup.visible = false;
    }

    // Idea 21: Night Beacons
    this.nightBeaconsGroup.visible = this.timeOfDay === 'night';

    // Baliceros persistent beacons (Section 5!)
    this.baliceroBeaconsGroup.visible = this.frequencyRecipient === 'baliceros';

    // Idea 10: False rumor explanation prop
    const showFalseRumor = Boolean(this.activeRumor && !this.activeRumor.isTrue);
    this.rumorClueText = showFalseRumor && this.activeRumor ? this.activeRumor.falseExplanation : '';

    const showOos = opts?.oosActive === true;
    for (const inter of this.interactables) {
      if (inter.kind === 'gate_control') {
        inter.used = false;
        inter.halo.visible = true;
        inter.statusTag = 'CERRADO';
      } else if (inter.kind === 'power_panel') {
        inter.used = false;
        inter.halo.visible = true;
      } else if (inter.kind === 'mission_tape') {
        const hide = opts?.tapeAlreadySecured === true;
        inter.used = hide;
        inter.mesh.visible = !hide;
        inter.halo.visible = !hide;
      } else if (inter.kind === 'optional_parts') {
        const hide = opts?.partsAlreadySecured === true;
        inter.used = hide;
        inter.mesh.visible = !hide;
        inter.halo.visible = !hide;
      } else if (inter.kind === 'antenna_exterior' || inter.kind === 'antenna_cabin') {
        inter.used = !showOos;
        inter.mesh.visible = showOos;
        inter.halo.visible = showOos;
        inter.statusTag = showOos ? 'DISPONIBLE' : 'CERRADO';
      } else if (inter.kind === 'locked_storage_door') {
        inter.used = false;
        inter.halo.visible = true;
        inter.statusTag = 'CERRADO';
      } else if (inter.kind === 'test_buoy') {
        const showTest = opts?.testMissionActive === true;
        inter.used = !showTest;
        inter.mesh.visible = showTest;
        inter.halo.visible = showTest;
      } else if (inter.kind === 'humor_sign' || inter.kind === 'one_way_drop' || inter.kind === 'readable_note' || inter.kind === 'graffiti_wall' || inter.kind === 'vault_fence') {
        inter.used = false;
        inter.mesh.visible = true;
        inter.halo.visible = true;
      } else if (inter.kind === 'breakable_window') {
        inter.used = this.archiveWindowBroken;
        inter.mesh.visible = !this.archiveWindowBroken;
        inter.halo.visible = !this.archiveWindowBroken;
        inter.statusTag = this.archiveWindowBroken ? 'ABIERTO' : 'CERRADO';
      } else if (inter.kind === 'exterior_ladder_latch') {
        inter.used = this.exteriorLadderUnlocked;
        inter.mesh.visible = !this.exteriorLadderUnlocked;
        inter.halo.visible = !this.exteriorLadderUnlocked;
        inter.statusTag = this.exteriorLadderUnlocked ? 'ABIERTO' : 'CERRADO';
      } else if (inter.kind === 'annex_service_door') {
        inter.used = this.annexDoorOpen;
        inter.mesh.visible = !this.annexDoorOpen;
        inter.halo.visible = !this.annexDoorOpen;
        inter.statusTag = this.annexDoorOpen ? 'ABIERTO' : 'CERRADO';
      } else if (inter.kind === 'ladder_mount') {
        inter.used = false;
        inter.mesh.visible = true;
        inter.halo.visible = true;
      } else if (inter.kind === 'teo_photo') {
        const show = opts?.showTeoPhoto === true;
        inter.used = !show;
        inter.mesh.visible = show;
        inter.halo.visible = show;
      } else if (inter.kind === 'braulio_fuse') {
        const show = opts?.showBraulioFuse === true;
        inter.used = !show;
        inter.mesh.visible = show;
        inter.halo.visible = show;
      } else if (inter.kind === 'contraband_cache') {
        inter.used = false;
        inter.mesh.visible = true;
        inter.halo.visible = true;
        inter.statusTag = 'DISPONIBLE';
      } else if (inter.kind === 'rumor_clue') {
        inter.used = !showFalseRumor;
        inter.mesh.visible = showFalseRumor;
        inter.halo.visible = showFalseRumor;
        if (this.activeRumor?.effectKind === 'low_tide_window') {
          inter.position.set(-16.5, 0, 16.5);
          inter.mesh.position.copy(inter.position);
        } else if (this.activeRumor?.effectKind === 'calm_patrol') {
          inter.position.set(14.0, 0, 5.5);
          inter.mesh.position.copy(inter.position);
        } else {
          inter.position.set(27.0, 0, -9.2);
          inter.mesh.position.copy(inter.position);
        }
      }
    }

    this.applyPowerAndConfigRules();
  }

  private syncArchiveWindowVisuals(): void {
    this.archiveWindowGlassMesh.visible = !this.archiveWindowBroken;
    this.archiveWindowShardsGroup.visible = this.archiveWindowBroken;
    this.archiveWindowObstacle.active = !this.archiveWindowBroken;
  }

  private syncExteriorLadderVisuals(): void {
    this.extLadderHatchMesh.visible = !this.exteriorLadderUnlocked;
    this.extLadderRailsGroup.visible = this.exteriorLadderUnlocked;
    this.extLadderObstacle.active = !this.exteriorLadderUnlocked;
  }

  private syncAnnexDoorVisuals(): void {
    this.annexDoorMesh.visible = !this.annexDoorOpen;
    this.annexDoorObstacle.active = !this.annexDoorOpen;
  }

  public breakArchiveWindow(): boolean {
    if (this.archiveWindowBroken) return false;
    this.archiveWindowBroken = true;
    this.syncArchiveWindowVisuals();
    const inter = this.interactables.find((i) => i.id === 'bajamar_archive_window');
    if (inter) {
      inter.used = true;
      inter.mesh.visible = false;
      inter.halo.visible = false;
      inter.statusTag = 'ABIERTO';
    }
    return true;
  }

  public unlockExteriorLadder(): boolean {
    if (this.exteriorLadderUnlocked) return false;
    this.exteriorLadderUnlocked = true;
    this.syncExteriorLadderVisuals();
    const inter = this.interactables.find((i) => i.id === 'bajamar_exterior_ladder_latch');
    if (inter) {
      inter.used = true;
      inter.mesh.visible = false;
      inter.halo.visible = false;
      inter.statusTag = 'ABIERTO';
    }
    return true;
  }

  public openAnnexServiceDoor(breached: boolean): boolean {
    if (this.annexDoorOpen) return false;
    this.annexDoorOpen = true;
    if (breached) this.annexDoorBreachedThisRaid = true;
    this.syncAnnexDoorVisuals();
    const inter = this.interactables.find((i) => i.id === 'bajamar_annex_door');
    if (inter) {
      inter.used = true;
      inter.mesh.visible = false;
      inter.halo.visible = false;
      inter.statusTag = 'ABIERTO';
    }
    return true;
  }

  public applyGraffitiMarks(marks: GraffitiMark[]): void {
    const byId = new Map(marks.map((m) => [m.surfaceId, m]));
    for (const surf of this.graffitiSurfaces) {
      const m = byId.get(surf.surfaceId);
      if (m) {
        const mat = surf.mesh.material as THREE.MeshBasicMaterial;
        if (mat.map) mat.map.dispose();
        mat.map = this.createGraffitiTexture(m.text);
        mat.needsUpdate = true;
        surf.mesh.visible = true;
      } else {
        surf.mesh.visible = false;
      }
    }
  }

  public getRumorClueText(): string {
    return this.rumorClueText;
  }

  public getDoorConfig(): DoorConfigId {
    return this.doorConfig;
  }

  public getOutpostState(): OutpostState {
    return this.outpostState;
  }

  /** Idea 14: Verifies landing space on the far side of a vaultable fence. */
  public canLandAt(x: number, z: number, radius = 0.5): boolean {
    if (Math.abs(x) > this.arenaHalfSize - radius || Math.abs(z) > this.arenaHalfSize - radius) return false;
    for (const obs of this.obstacles) {
      if (obs.active === false) continue;
      if (x + radius > obs.minX && x - radius < obs.maxX && z + radius > obs.minZ && z - radius < obs.maxZ) {
        return false;
      }
    }
    return true;
  }

  /** Idea 15: Shows ghost preview of nearest compatible ladder mount when portable ladder is available. */
  public updatePortableLadderPreview(playerPos: THREE.Vector3, hasLadderAvailable: boolean): LadderMountDef | null {
    let nearest: LadderMountDef | null = null;
    let bestD = Infinity;
    for (const lm of this.ladderMounts) {
      if (lm.deployed) {
        lm.ghostGroup.visible = false;
        continue;
      }
      const d = Math.hypot(playerPos.x - lm.from.x, playerPos.z - lm.from.z);
      const show = hasLadderAvailable && d <= 4.6;
      lm.ghostGroup.visible = show;
      if (show && d < bestD) {
        bestD = d;
        nearest = lm;
      }
    }
    return nearest;
  }

  public deployPortableLadder(mountId: string): LadderMountDef | null {
    const lm = this.ladderMounts.find((m) => m.id === mountId);
    if (!lm || lm.deployed) return null;
    lm.deployed = true;
    lm.ghostGroup.visible = false;
    lm.solidGroup.visible = true;
    const inter = this.interactables.find((i) => i.id === `interact_${mountId}`);
    if (inter) {
      inter.label = `Usar ${lm.label.replace('Escalera portátil · ', '')}`;
    }
    return lm;
  }

  /** Idea 16: Swimmable canal water detection & tide drift. */
  public isSwimmableWater(x: number, z: number): boolean {
    if (this.powerMode === 'pump') return false;
    // Center swim channel is always deep enough to swim discreetly; full canal swims on warning/rising/high tide!
    if (x >= -25.8 && x <= -17.6) {
      if (z >= -12.5 && z <= 12.5) return true;
      if (z >= -19.0 && z <= 19.0 && this.tidePhase !== 'low') return true;
    }
    return false;
  }

  public getTideDriftZ(x: number, z: number): number {
    if (!this.isSwimmableWater(x, z)) return 0;
    if (this.tidePhase === 'high') return 1.45;
    if (this.tidePhase === 'rising') return 0.9;
    if (this.tidePhase === 'warning') return 0.35;
    return 0;
  }

  public setTidePhaseForTest(phase: TideSnapshot['phase']): void {
    if (phase === 'low') this.tideElapsed = 0;
    else if (phase === 'warning') this.tideElapsed = 54;
    else if (phase === 'rising') this.tideElapsed = 74;
    else this.tideElapsed = 88;
    this.tidePhase = phase;
  }

  public triggerInteractable(id: string): boolean {
    const inter = this.interactables.find((i) => i.id === id);
    if (!inter || (inter.used && !inter.reusable)) return false;

    if (inter.kind === 'gate_control') {
      inter.used = true;
      inter.halo.visible = false;
      inter.statusTag = 'ABIERTO';
      this.gateOpening = true;
      (this.gateControlLed.material as THREE.MeshBasicMaterial).color.setRGB(0.35, 2.2, 0.85);
      return true;
    }

    if (inter.kind === 'locked_storage_door') {
      inter.used = true;
      inter.halo.visible = false;
      inter.statusTag = 'ABIERTO';
      this.lockedDoorMesh.visible = false;
      this.lockedDoorObstacle.active = false;
      return true;
    }

    if (
      inter.kind === 'mission_tape' ||
      inter.kind === 'optional_parts' ||
      inter.kind === 'test_buoy' ||
      inter.kind === 'teo_photo' ||
      inter.kind === 'braulio_fuse'
    ) {
      inter.used = true;
      inter.halo.visible = false;
      inter.mesh.visible = false;
      return true;
    }

    if (inter.kind === 'antenna_exterior' || inter.kind === 'antenna_cabin') {
      inter.used = true;
      inter.halo.visible = false;
      inter.statusTag = 'ABIERTO';
      return true;
    }

    if (inter.kind === 'contraband_cache') {
      inter.used = true;
      inter.halo.visible = false;
      inter.statusTag = 'ABIERTO';
      return true;
    }

    if (
      inter.kind === 'power_panel' ||
      inter.kind === 'humor_sign' ||
      inter.kind === 'one_way_drop' ||
      inter.kind === 'breakable_window' ||
      inter.kind === 'exterior_ladder_latch' ||
      inter.kind === 'annex_service_door' ||
      inter.kind === 'readable_note' ||
      inter.kind === 'graffiti_wall' ||
      inter.kind === 'vault_fence' ||
      inter.kind === 'ladder_mount' ||
      inter.kind === 'rumor_clue' ||
      inter.kind === 'dropped_backpack' ||
      inter.kind === 'escort_survivor'
    ) {
      return true;
    }

    return false;
  }

  public spawnInitialContainers(
    db: GameDatabase,
    parentScene: THREE.Scene,
    rng: () => number = Math.random
  ): LootContainer[] {
    // Polish #23: modest supplies on every route + variable interesting find across reachable zones!
    const variableSpots: [number, number][] = [
      [-29.5, -14], // Canal catwalk
      [11, 20], // Muelle de carga
      [8.5, -33.5], // Archivo elevado
    ];
    const specialIdx = Math.floor(rng() * variableSpots.length);

    const specs: Array<{
      id: string;
      label: string;
      type: ContainerType;
      pos: [number, number];
      weapon?: WeaponKey;
      armorId?: number;
      includeKeycard?: boolean;
    }> = [
      { id: 'bj-entry', label: 'Cajón de Taller (Entrada)', type: 'bluebox', pos: [-23.5, 32] },
      { id: 'bj-patio-med', label: 'Botiquín del Patio de Servicio', type: 'medbox', pos: [-16, 27] },
      {
        id: 'bj-dock-1',
        label: 'Caja de Suministros (Muelle)',
        type: 'chest',
        pos: [11, 20],
        includeKeycard: specialIdx === 1,
      },
      { id: 'bj-dock-med', label: 'Botiquín del Muelle', type: 'medbox', pos: [-6, 12] },
      {
        id: 'bj-canal',
        label: 'Botiquín de Pasarela',
        type: 'medbox',
        pos: [-31.5, -14],
        includeKeycard: specialIdx === 0,
      },
      { id: 'bj-detour-1', label: 'Arcón del Anexo Este', type: 'chest', pos: [35, 6], armorId: 43 },
      {
        id: 'bj-vault',
        label: 'Arcón del Almacén Blindado',
        type: 'bossbox',
        pos: [39.5, 18],
        weapon: 'gun_m14',
        armorId: 1146,
      },
      {
        id: 'bj-archive',
        label: 'Caja Fuerte del Archivo',
        type: 'chest',
        pos: [8.5, -33.5],
        includeKeycard: specialIdx === 2,
      },
    ];

    const containers: LootContainer[] = [];
    for (const s of specs) {
      const modelKey: ModelKey =
        s.type === 'bossbox'
          ? 'loot_bossbox'
          : s.type === 'chest'
            ? 'loot_chest'
            : s.type === 'medbox'
              ? 'loot_medbox'
              : 'loot_bluebox';
      const height = s.type === 'medbox' ? 0.54 : s.type === 'chest' || s.type === 'bossbox' ? 0.88 : 0.78;
      const mesh = this.assets.instantiateNormalized(modelKey, height, { groundY: true, centerXZ: true });

      const haloColor =
        s.type === 'medbox'
          ? new THREE.Color(2.4, 0.45, 0.45)
          : s.type === 'bossbox'
            ? new THREE.Color(0.35, 2.3, 1.9)
            : s.type === 'chest'
              ? new THREE.Color(2.2, 1.75, 0.3)
              : new THREE.Color(0.45, 1.45, 2.4);
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.74, 24),
        new THREE.MeshBasicMaterial({
          color: haloColor,
          transparent: true,
          opacity: 0.82,
          side: THREE.DoubleSide,
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.045;
      mesh.add(halo);

      const y = this.getGroundHeight(s.pos[0], s.pos[1]);
      const pos = new THREE.Vector3(s.pos[0], y, s.pos[1]);
      mesh.position.copy(pos);
      parentScene.add(mesh);

      containers.push({
        id: s.id,
        label: s.label,
        type: s.type,
        position: pos,
        mesh,
        halo,
        items: rollContainerLoot(db, s.type, {
          guaranteedWeapon: s.weapon,
          guaranteedArmorId: s.armorId,
          includeKeycard: s.includeKeycard,
          rng,
        }),
        opened: false,
        searchDuration: s.type === 'chest' ? 0.4 : 0.25,
      });
    }

    return containers;
  }

  public isInLowCanal(x: number, z: number): boolean {
    return x >= -26.2 && x <= -17.3 && z >= -19.5 && z <= 19.5;
  }

  public getTideSnapshot(playerPos: THREE.Vector3): TideSnapshot {
    const warnAt = this.frequencyRecipient === 'teo' ? 40 : 52;
    const riseAt = 70;
    const highAt = 82;
    const pumpActive = this.powerMode === 'pump';
    const secondsToHigh = Math.max(0, highAt - this.tideElapsed);
    const inCanal = this.isInLowCanal(playerPos.x, playerPos.z);
    const waterLevelY = this.canalWaterMesh ? this.canalWaterMesh.position.y : -0.78;
    const playerInFloodedCanal = inCanal && !pumpActive && this.tidePhase === 'high';
    void warnAt;
    void riseAt;
    return {
      enabled: true,
      phase: this.tidePhase,
      secondsToHigh,
      pumpActive,
      waterLevelY,
      playerInFloodedCanal,
    };
  }

  public getGroundHeight(x: number, z: number): number {
    // 1. Elevated Archive & Cabin deck (x: -16..+16, z: -38..-16)
    if (x >= -16 && x <= 16 && z >= -38 && z <= -16) {
      return 1.6;
    }
    // 2. Hoist Direct Ramp (x: -9.6..-3.4, z: -16..-5.8)
    if (x >= -9.6 && x <= -3.4 && z >= -16.1 && z <= -5.8) {
      const t = THREE.MathUtils.clamp((-5.8 - z) / 10.3, 0, 1);
      return t * 1.6;
    }
    // 3. South Direct Ramp from Muelle de Carga (x: +2..+10, z: -16..-9.8)
    if (x >= 1.8 && x <= 10.2 && z >= -16 && z <= -9.8) {
      const t = THREE.MathUtils.clamp((-9.8 - z) / 6.2, 0, 1);
      return t * 1.6;
    }
    // 4. East Descent Ramp toward Rampa de Inspección (x: +16..+22.4, z: -32..-24)
    if (x >= 16 && x <= 22.4 && z >= -32.2 && z <= -23.8) {
      const t = THREE.MathUtils.clamp((22.4 - x) / 6.4, 0, 1);
      return t * 1.6;
    }
    // 5. West Escalera de Servicio (x: -23.0..-16, z: -26..-20)
    if (x >= -23.2 && x <= -16 && z >= -26.2 && z <= -19.8) {
      const t = THREE.MathUtils.clamp((x - -23.2) / 7.2, 0, 1);
      return THREE.MathUtils.lerp(0.75, 1.6, t);
    }
    // 6. Canal Emergency Escape & Swim Shore Ladders (z ~ +8, 0, -8; x: -26.8..-24.0 and east shore x: -18.2..-16.2 at z ~ 0)
    if (x >= -26.8 && x <= -24.0 && (Math.abs(z - 8) <= 1.7 || Math.abs(z) <= 1.7 || Math.abs(z + 8) <= 1.7)) {
      const t = THREE.MathUtils.clamp((-24.0 - x) / 2.8, 0, 1);
      return THREE.MathUtils.lerp(-0.35, 0.75, t);
    }
    if (x >= -18.2 && x <= -16.2 && Math.abs(z) <= 1.75) {
      const t = THREE.MathUtils.clamp((x - -18.2) / 2.0, 0, 1);
      return THREE.MathUtils.lerp(-0.35, 0, t);
    }
    // 7. Elevated Catwalk & North Landing (x: -33.3..-26.3, z: -26..+20.2)
    if (x >= -33.3 && x <= -26.3 && z >= -26.2 && z <= 20.2) {
      return 0.75;
    }
    // 8. North low-canal ramp to landing (x: -26.3..-17.4, z: -23..-19.2)
    if (x >= -26.3 && x <= -17.4 && z >= -23.0 && z < -19.2) {
      const t = THREE.MathUtils.clamp((-19.2 - z) / 3.8, 0, 1);
      return THREE.MathUtils.lerp(-0.35, 0.75, t);
    }
    // 9. Low Canal floor (x: -26.3..-17.4, z: -19.2..+19.2)
    if (x >= -26.3 && x <= -17.4 && z >= -19.2 && z <= 19.2) {
      return -0.35;
    }
    // 10. South low-canal entry ramp (x: -26.3..-17.4, z: +19.2..+22.8)
    if (x >= -26.3 && x <= -17.4 && z > 19.2 && z <= 22.8) {
      const t = THREE.MathUtils.clamp((22.8 - z) / 3.6, 0, 1);
      return THREE.MathUtils.lerp(0, -0.35, t);
    }
    // 11. South Catwalk Ramp (x: -33.3..-26.3, z: +20.2..+24.4)
    if (x >= -33.3 && x <= -26.3 && z > 20.2 && z <= 24.4) {
      const t = THREE.MathUtils.clamp((24.4 - z) / 4.2, 0, 1);
      return t * 0.75;
    }
    return 0;
  }

  public getSurfaceAt(x: number, z: number): SurfaceType {
    if (this.isInLowCanal(x, z)) {
      return this.powerMode === 'pump' && this.tidePhase === 'low' ? 'concrete' : 'water';
    }
    const y = this.getGroundHeight(x, z);
    if (y >= 0.4) return 'metal';
    return 'concrete';
  }

  public getPoiAt(pos: THREE.Vector3): PoiZone | null {
    if (pos.x >= -16 && pos.x <= 16 && pos.z <= -15.5) {
      return this.pois.find((p) => p.id === 'bajamar_archive') ?? null;
    }
    if (pos.x <= -17 && pos.z >= -26 && pos.z <= 24) {
      return this.pois.find((p) => p.id === 'bajamar_canal') ?? null;
    }
    if (pos.x >= 22 && pos.z <= -12) {
      return this.pois.find((p) => p.id === 'bajamar_ramp') ?? null;
    }
    if (pos.x >= 22 && pos.z > -8 && pos.z <= 26) {
      return this.pois.find((p) => p.id === 'bajamar_detour') ?? null;
    }
    for (const poi of this.pois) {
      if (Math.hypot(pos.x - poi.x, pos.z - poi.z) <= poi.radius) return poi;
    }
    return null;
  }

  public getActiveExtraction(pos: THREE.Vector3): ExtractionPoint | null {
    for (const ex of this.extractions) {
      if (Math.hypot(pos.x - ex.center.x, pos.z - ex.center.z) <= ex.radius) return ex;
    }
    return null;
  }

  public isPositionSafe(pos: THREE.Vector3): boolean {
    if (Math.abs(pos.x) > this.arenaHalfSize - 0.6 || Math.abs(pos.z) > this.arenaHalfSize - 0.6) {
      return false;
    }
    for (const obs of this.obstacles) {
      if (obs.active === false) continue;
      if (pos.x > obs.minX && pos.x < obs.maxX && pos.z > obs.minZ && pos.z < obs.maxZ) {
        return false;
      }
    }
    return true;
  }

  /** Fast-forward tide for testing/dev verification */
  public debugAdvanceTideToWarning(): void {
    const warnAt = this.frequencyRecipient === 'teo' ? 40 : 52;
    this.tideElapsed = Math.max(this.tideElapsed, warnAt + 0.5);
  }

  public update(dt: number, elapsed: number, activeExtractionId: string | null): void {
    // 1. Sliding cargo gate
    if (this.gateOpening && this.gateOpenProgress < 1) {
      this.gateOpenProgress = Math.min(1, this.gateOpenProgress + dt * 0.65);
      this.gateMesh.position.x = THREE.MathUtils.lerp(this.gateClosedX, this.gateOpenX, this.gateOpenProgress);
      if (this.gateOpenProgress >= 0.55) {
        this.gateObstacle.minX = 11.2;
        this.gateObstacle.maxX = 21.0;
      }
    }

    // 2. Rising Tide Timer (obeys game pause because update() only runs when unpaused!)
    this.tideElapsed += dt;
    const rumorBonus = this.activeRumor?.isTrue && this.activeRumor.effectKind === 'low_tide_window' ? 25 : 0;
    const warnAt = (this.frequencyRecipient === 'teo' ? 40 : 52) + rumorBonus;
    const riseAt = 70 + rumorBonus;
    const highAt = 82 + rumorBonus;

    if (this.tideElapsed >= highAt) {
      this.tidePhase = 'high';
      if (!this.tideHighFired) {
        this.tideHighFired = true;
        this.onTideHigh?.();
      }
    } else if (this.tideElapsed >= riseAt) {
      this.tidePhase = 'rising';
    } else if (this.tideElapsed >= warnAt) {
      this.tidePhase = 'warning';
      if (!this.tideSirenFired) {
        this.tideSirenFired = true;
        this.onTideWarning?.();
      }
    } else {
      this.tidePhase = 'low';
    }

    // Target canal water level depends on BOTH tide and Canal Pump!
    const pumpOn = this.powerMode === 'pump';
    let targetCanalY = -0.32; // Swim-depth channel when pump is off
    if (!pumpOn) {
      if (this.tidePhase === 'warning') targetCanalY = -0.18;
      else if (this.tidePhase === 'rising') {
        const t = THREE.MathUtils.clamp((this.tideElapsed - riseAt) / (highAt - riseAt), 0, 1);
        targetCanalY = THREE.MathUtils.lerp(-0.18, 0.16, t);
      } else if (this.tidePhase === 'high') {
        targetCanalY = 0.18;
      }
    } else {
      // Pump keeps canal drained & walkable even at high tide!
      targetCanalY = -0.76;
    }

    this.canalWaterMesh.position.y += (targetCanalY - this.canalWaterMesh.position.y) * Math.min(1, dt * 3);
    this.waterMesh.position.y = -0.62 + Math.sin(elapsed * 1.4) * 0.04;

    // Flash canal tide warning beacons (gentle < 2 Hz to respect WCAG flash threshold!)
    const flashOn = Math.sin(elapsed * 4.5) > 0;
    for (const b of this.tideBeacons) {
      const mat = b.material as THREE.MeshBasicMaterial;
      if (pumpOn) {
        mat.color.setRGB(0.25, 2.0, 2.5);
      } else if (this.tidePhase === 'high') {
        mat.color.setRGB(2.6, 0.25, 0.2);
      } else if (this.tidePhase === 'warning' || this.tidePhase === 'rising') {
        if (flashOn) mat.color.setRGB(2.6, 1.35, 0.15);
        else mat.color.setRGB(0.45, 0.2, 0.08);
      } else {
        mat.color.setRGB(0.25, 1.5, 0.6);
      }
    }

    // Pulse interactable halos
    for (let i = 0; i < this.interactables.length; i++) {
      const inter = this.interactables[i];
      if ((!inter.used || inter.reusable) && inter.halo.visible) {
        inter.halo.scale.setScalar(1 + Math.sin(elapsed * 3.5 + i) * 0.07);
      }
    }

    this.extractions.forEach((ex, idx) => {
      const vis = this.extractVisuals[idx];
      if (!vis) return;
      const isInside = ex.id === activeExtractionId;
      const pulse = 1 + Math.sin(elapsed * (isInside ? 6 : 3)) * 0.05;
      vis.ring.scale.setScalar(pulse);
      vis.beacon.rotation.y += dt * (isInside ? 1.8 : 0.45);
      (vis.beacon.material as THREE.MeshBasicMaterial).opacity = isInside ? 0.34 : 0.16;
      vis.light.intensity = isInside ? 6.5 : 3.8;
    });
  }

  public resolveCircleCollision(pos: THREE.Vector3, radius: number): void {
    const limit = this.arenaHalfSize - radius;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));

    // Two iterative passes eliminate diagonal corner snagging (Polish #43)
    for (let pass = 0; pass < 2; pass++) {
      for (const box of this.obstacleIndex.nearCircle(pos.x, pos.z, radius)) {
        if (box.active === false) continue;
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
