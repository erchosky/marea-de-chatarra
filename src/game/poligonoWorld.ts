import * as THREE from 'three';
import { ObstacleIndex } from './obstacleQueries';
import type { AssetLibrary, ModelKey } from '../core/assets';
import {
  createCorsaKeyItem,
  rollContainerLoot,
  type GameDatabase,
} from '../data/catalog';
import {
  createCoffeeMachineItem,
  createPayrollHddItem,
} from '../data/campaign';
import type {
  ContainerType,
  ExtractionPoint,
  LootContainer,
  ObstacleBox,
  PoiZone,
  SectorId,
  ShortcutBeacon,
  SurfaceType,
  WeaponKey,
} from './types';
import type {
  BajamarResetOptions,
  IRaidWorld,
  MinimapArea,
  MinimapSegment,
  MinimapStairMarker,
  WorldInteractable,
  WorldInteractableKind,
} from './worldTypes';

export const POLIGONO_SPAWN_POS = new THREE.Vector3(-36, 0, 40);

/**
 * Sector 03: El Polígono de la Sal · Gestoría Central.
 * - Sur: Apeadero Sur y Rotonda inundada del Opel Corsa (llave VIP + +350 ¤)
 * - Oeste: Desguace Oeste con Rack Minero Salcoin #1 y bidones
 * - Este: Subestación Eléctrica (corta la barrera láser de Gestoría) + Rack Minero Salcoin #2
 * - Centro-Norte (elevado y=1.4): Gestoría Central (Disco Duro de Nóminas, Compulsadora 303-Z, Cafetera Nuclear)
 * - Noreste: Nave 4 · Sala de Juntas (Boss Don Rodrigo «El Moderador» + Helipuerto VIP)
 */
export class PoligonoWorld implements IRaidWorld {
  public readonly sectorId: SectorId = 'poligono_sal';
  public readonly root = new THREE.Group();
  public readonly obstacles: ObstacleBox[] = [];
  private _obstacleIndex: ObstacleIndex | null = null;
  private get obstacleIndex(): ObstacleIndex {
    return (this._obstacleIndex ??= new ObstacleIndex(this.obstacles, this.arenaHalfSize));
  }
  public readonly arenaHalfSize = 52;
  public readonly spawnPos = POLIGONO_SPAWN_POS.clone();
  public readonly interactables: WorldInteractable[] = [];
  public readonly minimapBackdropColor = '#1e2124';

  public readonly minimapAreas: MinimapArea[] = [
    { minX: -48, maxX: 48, minZ: 34, maxZ: 48, color: '#262b30', label: 'Apeadero' },
    { minX: -12, maxX: 12, minZ: 12, maxZ: 32, color: '#133142', label: 'Rotonda' },
    { minX: -46, maxX: -20, minZ: -14, maxZ: 14, color: '#2d2823', label: 'Desguace' },
    { minX: 20, maxX: 46, minZ: -6, maxZ: 20, color: '#263038', label: 'Subestación' },
    { minX: -16, maxX: 8, minZ: -32, maxZ: -12, color: '#39414a', elevated: true, label: 'Gestoría' },
    { minX: 12, maxX: 44, minZ: -44, maxZ: -12, color: '#2b2429', label: 'Nave 4' },
  ];

  public readonly minimapRoads: MinimapSegment[] = [
    { points: [[-36, 40], [-14, 34], [0, 22], [18, 22], [32, 8]], widthM: 5.2, color: '#414950' },
    { points: [[-10, 22], [-28, 12], [-30, -2], [-36, -38]], widthM: 4.8, color: '#414950' },
    { points: [[-4, 12], [-4, -12]], widthM: 4.6, color: '#4e5862' },
    { points: [[-23, -22], [-16, -22]], widthM: 4.0, color: '#4e5862' },
    { points: [[30, 6], [28, -16], [22, -26], [38, -38]], widthM: 4.8, color: '#414950' },
  ];

  public readonly minimapStairs: MinimapStairMarker[] = [
    { x: -4, z: -8.5, label: 'Rampa Sur Gestoría', dir: 'up' },
    { x: -19.5, z: -22, label: 'Puerta VIP Corsa', dir: 'up' },
  ];

  public readonly barrelSpots: [number, number][] = [
    [-25, 4],
    [-35, -7],
    [-8, 15],
    [12, 16],
    [25, 2],
    [35, 13],
    [18, -18],
    [28, -28],
    [-19, -28],
    [-32, -25],
  ];

  public readonly pois: PoiZone[] = [
    { id: 'spawn', name: 'Apeadero Sur', x: -36, z: 40, radius: 12, danger: 'safe' },
    { id: 'rotonda_corsa', name: 'Rotonda del Opel Corsa', x: 0, z: 22, radius: 12, danger: 'low' },
    { id: 'desguace_oeste', name: 'Desguace Oeste (Salcoin #1)', x: -30, z: -2, radius: 14, danger: 'medium' },
    { id: 'subestacion_este', name: 'Subestación Eléctrica', x: 30, z: 6, radius: 13, danger: 'high' },
    { id: 'gestoria_central', name: 'Gestoría Central (Planta Alta)', x: -4, z: -22, radius: 14, danger: 'high' },
    { id: 'nave4_juntas', name: 'Nave 4 · Sala de Juntas', x: 22, z: -26, radius: 15, danger: 'boss' },
  ];

  public readonly extractions: ExtractionPoint[] = [
    {
      id: 'ext_poligono_oeste',
      name: 'Vía de Servicio Oeste',
      center: new THREE.Vector3(-36, 0, -38),
      radius: 4.3,
      requiredSeconds: 4.4,
    },
    {
      id: 'ext_poligono_heli',
      name: 'Helipuerto VIP · Gestoría',
      center: new THREE.Vector3(38, 0, -38),
      radius: 4.5,
      requiredSeconds: 4.4,
    },
  ];

  public readonly shortcutBeacon: ShortcutBeacon = {
    id: 'poligono_shortcut_beacon',
    label: 'Baliza de Salida Rápida (Vía Oeste 2,2 s · Alerta)',
    position: new THREE.Vector3(-25, 0, -33),
    activated: false,
    targetExtractionId: 'ext_poligono_oeste',
    reducedSeconds: 2.2,
    alertRadius: 30,
  };

  private staticGroup = new THREE.Group();
  private dynamicGroup = new THREE.Group();

  private wallMat!: THREE.MeshStandardMaterial;
  private metalMat!: THREE.MeshStandardMaterial;
  private concreteDeckMat!: THREE.MeshStandardMaterial;
  private dirtMat!: THREE.MeshStandardMaterial;
  private trimMat!: THREE.MeshStandardMaterial;
  private hazardYellowMat!: THREE.MeshStandardMaterial;

  private extractVisuals: Array<{
    ring: THREE.Mesh;
    beacon: THREE.Mesh;
    light: THREE.PointLight;
  }> = [];

  private laserGateObs!: ObstacleBox;
  private laserBeamGroup = new THREE.Group();
  private laserBarrierActive = true;

  private vipDoorObs!: ObstacleBox;
  private vipDoorMesh!: THREE.Mesh;
  private vipDoorUnlocked = false;

  private corsaHazardLights: THREE.Mesh[] = [];
  private beaconRing!: THREE.Mesh;
  private armorRumorChestSpot: [number, number] = [-10, -16];

  constructor(private assets: AssetLibrary) {
    this.root.add(this.staticGroup, this.dynamicGroup);
    this.initMaterials();
    this.buildTerrain();
    this.buildRoundaboutCorsa();
    this.buildScrapyardAndSubstation();
    this.buildElevatedGestoriaAndNave4();
    this.buildExtractionZones();
    this.buildInteractables();
    this.freezeStaticGroup();
  }

  private initMaterials(): void {
    this.wallMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('wall_c', 3, 1.5),
      normalMap: this.assets.getTiledNormalTexture('wall_c', 3, 1.5),
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0xb6bec4,
      roughness: 0.84,
      metalness: 0.1,
    });
    this.metalMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('metal_c', 2, 1),
      normalMap: this.assets.getTiledNormalTexture('metal_c', 2, 1),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.52,
      metalness: 0.42,
    });
    this.concreteDeckMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('concrete_c', 4, 4),
      normalMap: this.assets.getTiledNormalTexture('concrete_c', 4, 4),
      normalScale: new THREE.Vector2(0.75, 0.75),
      color: 0x9aa6b2,
      roughness: 0.78,
      metalness: 0.08,
    });
    this.dirtMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('dirt_c', 4, 4),
      normalMap: this.assets.getTiledNormalTexture('dirt_c', 4, 4),
      color: 0x6f685d,
      roughness: 0.94,
      metalness: 0.03,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x262e36,
      roughness: 0.65,
      metalness: 0.35,
    });
    this.hazardYellowMat = new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.6,
      metalness: 0.22,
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
    style: 'wall' | 'container' | 'concrete' = 'wall',
    tintHex?: number,
    blocksBullets = true,
    id?: string
  ): ObstacleBox {
    const mat =
      style === 'container'
        ? this.metalMat.clone()
        : style === 'concrete'
          ? this.concreteDeckMat.clone()
          : this.wallMat.clone();
    if (tintHex !== undefined) mat.color.setHex(tintHex);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, baseY + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.staticGroup.add(mesh);

    if (style === 'wall' && h >= 1.8) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.14, d + 0.14), this.trimMat);
      cap.position.set(x, baseY + h + 0.05, z);
      this.staticGroup.add(cap);
      const span = Math.max(w, d);
      if (span >= 5.5) {
        const horiz = w >= d;
        const count = Math.max(2, Math.floor(span / 5.2) + 1);
        for (let i = 0; i < count; i++) {
          const off = -span * 0.45 + (span * 0.9 * i) / Math.max(1, count - 1);
          const pil = new THREE.Mesh(
            new THREE.BoxGeometry(horiz ? 0.34 : w + 0.2, h + 0.14, horiz ? d + 0.2 : 0.34),
            this.trimMat
          );
          pil.position.set(x + (horiz ? off : 0), baseY + h / 2 + 0.05, z + (horiz ? 0 : off));
          this.staticGroup.add(pil);
        }
      }
    } else if (style === 'container') {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.16, d + 0.12), this.trimMat);
      cap.position.set(x, baseY + h + 0.06, z);
      this.staticGroup.add(cap);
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
      fadeMesh: h >= 2.15 ? mesh : undefined,
      colorHint: style === 'container' ? '#3b6d8c' : '#64748b',
    };
    this.obstacles.push(obs);
    return obs;
  }

  private addProp(key: ModelKey, x: number, y: number, z: number, height: number, rotY = 0): THREE.Group {
    const mesh = this.assets.instantiateNormalized(key, height, { groundY: true, centerXZ: true });
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    this.staticGroup.add(mesh);
    return mesh;
  }

  private addFenceRun(x1: number, z1: number, x2: number, z2: number): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const rotY = Math.atan2(dx, dz);
    const count = Math.max(1, Math.round(len / 3.2));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const fx = x1 + dx * t;
      const fz = z1 + dz * t;
      const seg = this.assets.instantiateNormalized('prop_fence', 1.85, { rotateY: rotY + Math.PI / 2 });
      seg.position.set(fx, 0, fz);
      this.staticGroup.add(seg);
      const segW = Math.max(0.75, Math.abs(dx / count));
      const segD = Math.max(0.75, Math.abs(dz / count));
      this.obstacles.push({
        minX: fx - segW / 2,
        maxX: fx + segW / 2,
        minZ: fz - segD / 2,
        maxZ: fz + segD / 2,
        height: 1.85,
        blocksBullets: false,
        active: true,
        colorHint: '#64748b',
      });
    }
  }

  private addParkedVan(x: number, z: number, colorHex: number, rotated90 = false): void {
    const w = rotated90 ? 2.2 : 4.6;
    const d = rotated90 ? 4.6 : 2.2;
    this.addBoxObstacle(x, z, w, d, 1.75, 0, 'container', colorHex);
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(rotated90 ? w * 0.86 : w * 0.36, 0.85, rotated90 ? d * 0.36 : d * 0.86),
      this.trimMat
    );
    cab.position.set(x + (rotated90 ? 0 : w * 0.24), 2.15, z + (rotated90 ? d * 0.24 : 0));
    cab.castShadow = true;
    this.staticGroup.add(cab);
  }

  private buildTerrain(): void {
    // Concrete industrial apron
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(114, 114),
      new THREE.MeshStandardMaterial({
        map: this.assets.getTiledTexture('asphalt_c', 16, 16),
        normalMap: this.assets.getTiledNormalTexture('asphalt_c', 16, 16),
        normalScale: new THREE.Vector2(0.85, 0.85),
        color: 0x525a61,
        roughness: 0.9,
        metalness: 0.08,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.staticGroup.add(floor);

    // Asphalt & gravel industrial yard zones so the ground isn't uniform grey
    for (const [dx, dz, dw, dd] of [
      [-32, -2, 26, 26],
      [-36, 40, 22, 16],
      [30, 7, 26, 26],
      [25, -25, 32, 24],
      [-36, -38, 22, 18],
    ] as const) {
      const yard = new THREE.Mesh(new THREE.PlaneGeometry(dw, dd), dx < -20 && dz > -15 && dz < 15 ? this.dirtMat : this.concreteDeckMat);
      yard.rotation.x = -Math.PI / 2;
      yard.position.set(dx, 0.012, dz);
      yard.receiveShadow = true;
      this.staticGroup.add(yard);
    }

    // Asphalt service roads
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('concrete_c', 6, 3),
      normalMap: this.assets.getTiledNormalTexture('concrete_c', 6, 3),
      color: 0x454e56,
      roughness: 0.85,
    });
    const addSlab = (x: number, z: number, w: number, d: number, y = 0.022) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), roadMat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      this.staticGroup.add(m);
    };
    addSlab(-4, 22, 68, 6.2);
    addSlab(-4, -2, 6.5, 42);
    addSlab(26, -14, 6.0, 48);
    addSlab(-31, -10, 6.0, 56);
    addSlab(-12, 36, 44, 5.8);

    // Painted avenue center dashes & crack decals
    const dashGeo = new THREE.PlaneGeometry(1.7, 0.18);
    const dashMat = new THREE.MeshStandardMaterial({ color: 0xc29f46, roughness: 0.85 });
    const dashPts: Array<[number, number, number]> = [];
    for (let x = -34; x <= 28; x += 4.5) dashPts.push([x, 22, 0]);
    for (let z = -34; z <= 14; z += 4.5) dashPts.push([-31, z, Math.PI / 2]);
    for (let z = -34; z <= 6; z += 4.5) dashPts.push([26, z, Math.PI / 2]);
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashPts.length);
    const dummy = new THREE.Object3D();
    dashPts.forEach(([x, z, r], i) => {
      dummy.position.set(x, 0.048, z);
      dummy.rotation.set(-Math.PI / 2, 0, r);
      dummy.updateMatrix();
      dashes.setMatrixAt(i, dummy.matrix);
    });
    dashes.instanceMatrix.needsUpdate = true;
    this.staticGroup.add(dashes);

    const crackTex = this.assets.getDecalTexture('decal_crack');
    if (crackTex) {
      const crackMat = new THREE.MeshStandardMaterial({ map: crackTex, transparent: true, opacity: 0.7, depthWrite: false });
      for (const [cx, cz, r] of [
        [-22, 35, 0.3], [-14, 22, 1.1], [14, 22, 0.5], [-31, 14, 2.2], [26, -8, 0.9], [16, -24, 1.7],
      ] as const) {
        const dec = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), crackMat);
        dec.rotation.x = -Math.PI / 2;
        dec.rotation.z = r;
        dec.position.set(cx, 0.046, cz);
        this.staticGroup.add(dec);
      }
    }

    // Helipad decal at NE extraction
    const heliDecal = new THREE.Mesh(
      new THREE.PlaneGeometry(9.2, 9.2),
      new THREE.MeshBasicMaterial({
        map: this.assets.getDecalTexture('decal_heli'),
        transparent: true,
        depthWrite: false,
      })
    );
    heliDecal.rotation.x = -Math.PI / 2;
    heliDecal.position.set(38, 0.05, -38);
    this.staticGroup.add(heliDecal);

    // Outer perimeter walls
    const wallT = 2.0;
    const wallH = 3.4;
    this.addBoxObstacle(0, -53, 108, wallT, wallH, 0, 'wall', 0x475569);
    this.addBoxObstacle(0, 53, 108, wallT, wallH, 0, 'wall', 0x475569);
    this.addBoxObstacle(-53, 0, wallT, 108, wallH, 0, 'wall', 0x475569);
    this.addBoxObstacle(53, 0, wallT, 108, wallH, 0, 'wall', 0x475569);

    // Spawn area Apeadero Sur shelter, cover & yard details
    this.addBoxObstacle(-30, 36, 3.2, 1.1, 1.3, 0, 'concrete');
    this.addBoxObstacle(-40, 34, 3.4, 1.8, 2.4, 0, 'container', 0x2c526b);
    this.addBoxObstacle(-44.5, 42.5, 6.2, 1.2, 2.8, 0, 'wall', 0x475569);
    this.addProp('prop_workbench', -43, 0, 40.5, 1.45, Math.PI / 2);
    this.addBoxObstacle(-22, 43.5, 2.2, 2.2, 1.5, 0, 'container', 0x7c4a32);
    this.addProp('prop_lamp', -31, 0, 42, 4.2, Math.PI * 0.25);

    // Mid-yard parked vehicles, barriers, cargo stacks & industrial greenery across open expanses
    this.addParkedVan(-20, 29, 0x476170, false);
    this.addParkedVan(17, 35, 0x7a4b31, false);
    this.addParkedVan(42, 27, 0x3b5848, true);
    this.addParkedVan(-43, 21, 0x525e6b, true);
    this.addBoxObstacle(-15, 39, 3.4, 1.0, 1.15, 0, 'concrete');
    this.addBoxObstacle(6, 40, 5.2, 2.2, 2.4, 0, 'container', 0x386c8c);
    this.addBoxObstacle(13, 29, 3.2, 1.1, 1.2, 0, 'concrete');
    this.addBoxObstacle(-21, -39, 5.2, 2.2, 2.4, 0, 'container', 0x8a3319);
    this.addBoxObstacle(-43, -24, 2.4, 5.0, 2.4, 0, 'container', 0x4d7756);
    this.addBoxObstacle(43, -15, 2.4, 5.0, 2.4, 0, 'container', 0x334155);
    this.addFenceRun(-46, 29, -36, 29);
    this.addFenceRun(-17, 45, 2, 45);
    this.addFenceRun(19, 44, 34, 44);
    this.addFenceRun(-46, -29, -36, -29);
    this.addProp('prop_roadblock', -16, 0, 14, 1.45, 0);
    this.addProp('prop_roadblock', 14, 0, 14, 1.45, Math.PI * 0.5);
    this.addProp('prop_sandbags', 18, 0, 28, 1.25, 0.2);
    this.addProp('prop_box', -14, 0, 35, 1.4, 0.3);
    this.addProp('prop_box', 8, 0, 37.5, 1.3, -0.2);
    this.addProp('prop_box', -39, 0, -32, 1.4, 0.4);
    this.addProp('prop_lamp', 15, 0, 30, 4.2, 0);
    this.addProp('prop_lamp', -21, 0, -34, 4.2, Math.PI * 0.5);
    this.addProp('prop_lamp', 39, 0, -29, 4.2, Math.PI);

    // Industrial overgrown scrub, trees, bushes & boulders along perimeter & road verges
    for (const [tx, tz, k, h] of [
      [-46, 44, 1, 5.6], [-47, 10, 2, 5.8], [-46, -18, 1, 5.4], [-46, -44, 2, 6.0],
      [-28, -46, 1, 5.5], [-10, -45, 2, 5.6], [10, -46, 1, 5.7], [46, -45, 2, 5.9],
      [46, -22, 1, 5.5], [46, 24, 2, 5.8], [45, 42, 1, 5.6], [28, 45, 2, 5.4],
      [-4, 46, 1, 5.3], [-16, 8, 2, 4.9], [14, 4, 1, 5.0],
    ] as const) {
      this.addProp(k === 1 ? 'prop_tree_1' : 'prop_tree_2', tx, 0, tz, h, (tx + tz) * 0.25);
    }
    for (const [bx, bz] of [
      [-42, 46], [-24, 46], [2, 44], [24, 42], [41, 36], [43, 18], [43, -24],
      [-14, -41], [-30, -42], [-43, -34], [-18, 12], [13, 12], [16, -6], [-18, 26],
    ] as const) {
      this.addProp('prop_bush', bx, 0, bz, 1.5, bx * 0.4);
    }
    for (const [rx, rz] of [[-44, 30], [42, 34], [15, -42], [-15, -36], [-16, 4]] as const) {
      this.addProp('prop_rock', rx, 0, rz, 1.65, rx * 0.7);
    }
  }

  private buildRoundaboutCorsa(): void {
    // Flooded central roundabout basin
    const waterMesh = new THREE.Mesh(
      new THREE.CircleGeometry(10.5, 36),
      new THREE.MeshStandardMaterial({
        color: 0x164e63,
        roughness: 0.22,
        metalness: 0.35,
        transparent: true,
        opacity: 0.82,
      })
    );
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(0, 0.06, 22);
    waterMesh.receiveShadow = true;
    this.staticGroup.add(waterMesh);

    // Roundabout inner island kerb + low cover blocks
    const kerb = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.9, 0.38, 28),
      this.concreteDeckMat
    );
    kerb.position.set(0, 0.19, 22);
    kerb.receiveShadow = true;
    this.staticGroup.add(kerb);

    // Submerged Opel Corsa prop with tilted suspension & blinking hazards
    const corsa = this.assets.instantiateNormalized('prop_corsa_car', 1.65, { groundY: true, centerXZ: true });
    corsa.position.set(-0.4, 0.26, 22);
    corsa.rotation.set(0.05, -0.45, -0.07);
    this.staticGroup.add(corsa);

    for (const bx of [-1.2, 0.5]) {
      const blinker = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.1) })
      );
      blinker.position.set(bx, 0.95, 23.8);
      this.dynamicGroup.add(blinker);
      this.corsaHazardLights.push(blinker);
    }

    // Roundabout collider so units don't walk inside the car chassis
    this.obstacles.push({
      id: 'corsa_chassis',
      minX: -2.2,
      maxX: 1.4,
      minZ: 20.1,
      maxZ: 23.9,
      height: 1.5,
      blocksBullets: true,
      active: true,
      colorHint: '#991b1b',
    });

    // Ring concrete planters as firefight cover
    this.addBoxObstacle(-9.5, 16, 3.0, 1.1, 1.15, 0, 'concrete');
    this.addBoxObstacle(9.5, 28, 3.0, 1.1, 1.15, 0, 'concrete');
    this.addBoxObstacle(8.8, 15, 1.2, 3.0, 1.15, 0, 'concrete');
    this.addBoxObstacle(-9.2, 28.5, 1.2, 3.0, 1.15, 0, 'concrete');
  }

  private buildScrapyardAndSubstation(): void {
    // ─── DESGUACE OESTE (-30, -2) ───
    this.addBoxObstacle(-38, 4, 2.8, 6.2, 2.5, 0, 'container', 0x7c2d12);
    this.addBoxObstacle(-24, -8, 6.0, 2.6, 2.5, 0, 'container', 0x3f6212);
    this.addBoxObstacle(-35, -11, 2.8, 4.4, 2.5, 0, 'container', 0x334155);
    this.addBoxObstacle(-24, 5, 3.2, 1.1, 1.2, 0, 'concrete');
    this.addParkedVan(-43, -4, 0x854d27, true);
    this.addProp('prop_box', -36, 0, 9.5, 1.4, 0.2);
    this.addProp('prop_box', -21.5, 0, -4, 1.35, -0.3);
    this.addFenceRun(-44, 13, -24, 13);
    this.addProp('prop_lamp', -26, 0, 1, 4.2, 0);
    this.addProp('prop_rock', -40, 0, -5, 1.5, 0.5);

    // ─── SUBESTACIÓN ELÉCTRICA ESTE (30, 6) ───
    // Perimeter walls with South & North entryways
    this.addBoxObstacle(21, 6, 1.1, 12.0, 2.4, 0, 'wall', 0x475569);
    this.addBoxObstacle(40, 6, 1.1, 12.0, 2.4, 0, 'wall', 0x475569);
    this.addBoxObstacle(24.5, 13, 6.0, 1.1, 2.4, 0, 'wall', 0x475569);
    this.addBoxObstacle(36.5, 13, 6.0, 1.1, 2.4, 0, 'wall', 0x475569);
    this.addBoxObstacle(24.5, -1, 6.0, 1.1, 2.4, 0, 'wall', 0x475569);
    this.addBoxObstacle(36.5, -1, 6.0, 1.1, 2.4, 0, 'wall', 0x475569);
    this.addBoxObstacle(30.5, 6, 2.2, 2.2, 2.2, 0, 'container', 0x1e3a5f);
    this.addBoxObstacle(44, 6, 2.4, 5.2, 2.6, 0, 'container', 0x334155);
    this.addProp('prop_sandbags', 24, 0, 2.2, 1.25, 0);
    this.addProp('prop_box', 36.5, 0, 5.5, 1.4, 0.4);
    this.addProp('prop_lamp', 29.5, 0, 10, 4.2, Math.PI);
  }

  private buildElevatedGestoriaAndNave4(): void {
    // ─── GESTORÍA CENTRAL ELEVATED DECK (-16..8, -32..-12, top y = 1.4) ───
    const deckH = 1.4;
    const deckMesh = new THREE.Mesh(
      new THREE.BoxGeometry(24, deckH, 20),
      this.concreteDeckMat
    );
    deckMesh.position.set(-4, deckH / 2, -22);
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    this.staticGroup.add(deckMesh);

    // South main ramp (x: -6.5..-1.5, z: -12 (top) -> -5 (ground))
    const rampLen = 7.2;
    const southRamp = new THREE.Mesh(
      new THREE.BoxGeometry(5.0, 0.28, rampLen),
      this.concreteDeckMat
    );
    southRamp.position.set(-4, deckH / 2 - 0.14, -8.5);
    southRamp.rotation.x = Math.atan2(deckH, rampLen);
    southRamp.receiveShadow = true;
    this.staticGroup.add(southRamp);

    // West VIP ramp (x: -23 (ground) -> -16 (top), z: -24.5..-19.5)
    const westRamp = new THREE.Mesh(
      new THREE.BoxGeometry(rampLen, 0.28, 5.0),
      this.concreteDeckMat
    );
    westRamp.position.set(-19.5, deckH / 2 - 0.14, -22);
    westRamp.rotation.z = Math.atan2(deckH, rampLen);
    westRamp.receiveShadow = true;
    this.staticGroup.add(westRamp);

    // Deck perimeter walls (high enough so ground cannot bypass, parapet 0.75m above deck top)
    const totalWallH = 2.15;
    // South wall split around South Ramp (x: -6.5..-1.5)
    this.addBoxObstacle(-11.25, -12, 9.5, 0.9, totalWallH, 0, 'wall', 0x64748b);
    this.addBoxObstacle(3.25, -12, 9.5, 0.9, totalWallH, 0, 'wall', 0x64748b);
    // North wall (closed along z = -32)
    this.addBoxObstacle(-4, -32, 24, 0.9, totalWallH, 0, 'wall', 0x64748b);
    // East wall (closed along x = 8)
    this.addBoxObstacle(8, -22, 0.9, 20, totalWallH, 0, 'wall', 0x64748b);
    // West wall split around West VIP Door (z: -24.5..-19.5)
    this.addBoxObstacle(-16, -28.25, 0.9, 7.5, totalWallH, 0, 'wall', 0x64748b);
    this.addBoxObstacle(-16, -15.75, 0.9, 7.5, totalWallH, 0, 'wall', 0x64748b);

    // Laser fence blocking South Ramp entry at z = -12 (until Substation cuts power)
    this.addProp('prop_laser_post', -6.3, deckH, -12, 2.1, 0);
    this.addProp('prop_laser_post', -1.7, deckH, -12, 2.1, 0);
    for (let i = 0; i < 3; i++) {
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 4.6, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 0.25, 0.25) })
      );
      beam.rotation.z = Math.PI / 2;
      beam.position.set(-4, deckH + 0.45 + i * 0.42, -12);
      this.laserBeamGroup.add(beam);
    }
    this.dynamicGroup.add(this.laserBeamGroup);
    this.laserGateObs = {
      id: 'gestoria_laser_gate',
      minX: -6.5,
      maxX: -1.5,
      minZ: -12.6,
      maxZ: -11.4,
      height: 3.4,
      blocksBullets: false,
      active: true,
      colorHint: '#ef4444',
    };
    this.obstacles.push(this.laserGateObs);

    // West VIP Door at x = -16, z = -22 (unlocks with Corsa Key or forced)
    this.vipDoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 2.1, 4.8),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.4, metalness: 0.65 })
    );
    this.vipDoorMesh.position.set(-16, deckH + 1.05, -22);
    this.dynamicGroup.add(this.vipDoorMesh);
    this.vipDoorObs = {
      id: 'gestoria_vip_door',
      minX: -16.5,
      maxX: -15.5,
      minZ: -24.5,
      maxZ: -19.5,
      height: 3.6,
      blocksBullets: true,
      active: true,
      colorHint: '#f59e0b',
    };
    this.obstacles.push(this.vipDoorObs);

    // Interior office dividers & furnishings on top of Gestoría deck
    this.addBoxObstacle(-4, -20.5, 4.5, 0.6, 1.3, deckH, 'wall', 0x475569);
    this.addBoxObstacle(-9, -24.5, 0.6, 4.2, 1.3, deckH, 'wall', 0x475569);
    this.addProp('prop_office_desk', -13.5, deckH, -17.5, 0.95, 0);
    this.addProp('prop_office_desk', 4.8, deckH, -28.5, 0.95, Math.PI);
    this.addProp('prop_box', -13.5, deckH, -29.5, 1.25, 0.25);

    // ─── NAVE 4 · SALA DE JUNTAS (22, -26) ───
    this.addBoxObstacle(12.5, -20, 1.2, 14, 2.7, 0, 'wall', 0x3b2f35);
    this.addBoxObstacle(34.5, -20, 1.2, 14, 2.7, 0, 'wall', 0x3b2f35);
    this.addBoxObstacle(23.5, -34, 22, 1.2, 2.7, 0, 'wall', 0x3b2f35);
    // Boss boardroom sandbag cover & stacked pallet racks
    this.addBoxObstacle(19, -23, 3.6, 1.0, 1.15, 0, 'concrete', 0x7c6f64);
    this.addBoxObstacle(27, -27, 3.6, 1.0, 1.15, 0, 'concrete', 0x7c6f64);
    this.addBoxObstacle(31.2, -16.5, 2.2, 4.4, 2.2, 0, 'container', 0x6b3b2e);
    this.addProp('prop_office_desk', 23.5, 0, -31.5, 0.95, 0);
    this.addProp('prop_box', 15.2, 0, -16.2, 1.35, 0.2);
    this.addProp('prop_lamp', 23.5, 0, -25, 4.4, 0);
    for (const bx of [32.5, 43.5]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.72, 8), this.hazardYellowMat);
      bollard.position.set(bx, 0.36, -42.5);
      this.staticGroup.add(bollard);
    }
  }

  private buildExtractionZones(): void {
    for (const ex of this.extractions) {
      const group = new THREE.Group();
      group.position.copy(ex.center);

      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(ex.radius, 40),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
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
        new THREE.CylinderGeometry(ex.radius * 0.9, ex.radius * 0.9, 5.6, 32, 1, true),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.35, 1.8, 0.8),
          transparent: true,
          opacity: 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beacon.position.y = 2.8;
      group.add(beacon);

      const light = new THREE.PointLight(0x4ade80, 3.8, 18);
      light.position.set(0, 3.0, 0);
      group.add(light);

      this.root.add(group);
      this.extractVisuals.push({ ring, beacon, light });
    }
  }

  private registerInteractable(opts: {
    id: string;
    kind: WorldInteractableKind;
    label: string;
    warningLabel?: string;
    pos: [number, number, number];
    radius: number;
    modelKey: ModelKey;
    modelHeight: number;
    rotY?: number;
    haloColor?: number;
    reusable?: boolean;
  }): WorldInteractable {
    const mesh = this.assets.instantiateNormalized(opts.modelKey, opts.modelHeight, {
      groundY: true,
      centerXZ: true,
    });
    mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
    mesh.rotation.y = opts.rotY ?? 0;

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.78, 26),
      new THREE.MeshBasicMaterial({
        color: opts.haloColor ?? 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(opts.pos[0], opts.pos[1] + 0.08, opts.pos[2]);

    this.dynamicGroup.add(mesh, halo);
    const inter: WorldInteractable = {
      id: opts.id,
      kind: opts.kind,
      label: opts.label,
      warningLabel: opts.warningLabel,
      position: new THREE.Vector3(opts.pos[0], opts.pos[1], opts.pos[2]),
      radius: opts.radius,
      used: false,
      reusable: opts.reusable,
      statusTag: 'DISPONIBLE',
      mesh,
      halo,
    };
    this.interactables.push(inter);
    return inter;
  }

  private buildInteractables(): void {
    // 1. Opel Corsa Glovebox at central roundabout
    this.registerInteractable({
      id: 'poligono_corsa_glovebox',
      kind: 'corsa_glovebox',
      label: '[E] Registrar guantera del Opel Corsa de Cuenca',
      pos: [1.5, 0.2, 22],
      radius: 2.8,
      modelKey: 'prop_box',
      modelHeight: 0.72,
      haloColor: 0xf59e0b,
    });

    // 2. Salcoin Miner Rack #1 (Desguace Oeste)
    this.registerInteractable({
      id: 'poligono_miner_west',
      kind: 'salcoin_miner',
      label: '[E] Sabotear Rack Minero de Salcoin #1 (Oeste)',
      pos: [-32, 0, -4],
      radius: 2.6,
      modelKey: 'prop_server_rack',
      modelHeight: 2.0,
      rotY: 0.4,
      haloColor: 0xfacc15,
    });

    // 3. Substation Breaker (Subestación Este) -> disables Gestoría laser fence
    this.registerInteractable({
      id: 'poligono_substation_breaker',
      kind: 'substation_breaker',
      label: '[E] Bajar diferencial: Cortar barrera láser de Gestoría',
      pos: [29, 0, 4],
      radius: 2.6,
      modelKey: 'prop_radio',
      modelHeight: 1.05,
      haloColor: 0xef4444,
    });

    // 4. Salcoin Miner Rack #2 (Subestación Este)
    this.registerInteractable({
      id: 'poligono_miner_east',
      kind: 'salcoin_miner',
      label: '[E] Sabotear Rack Minero de Salcoin #2 (Este)',
      pos: [33, 0, 9.5],
      radius: 2.6,
      modelKey: 'prop_server_rack',
      modelHeight: 2.0,
      rotY: -0.6,
      haloColor: 0xfacc15,
    });

    // 5. West Corsa Shortcut Door (can unlock with Corsa Key or force)
    this.registerInteractable({
      id: 'poligono_corsa_door',
      kind: 'corsa_shortcut_door',
      label: '[E] Abrir puerta lateral VIP (Llave del Corsa o palanca)',
      pos: [-16.6, 1.4, -22],
      radius: 2.7,
      modelKey: 'prop_radio',
      modelHeight: 0.9,
      haloColor: 0xf59e0b,
    });

    // 6. Central Payroll Server inside Gestoría (y = 1.4)
    this.registerInteractable({
      id: 'poligono_payroll_server',
      kind: 'payroll_server',
      label: '[E] Descargar Disco Duro de Nóminas e Hilos +18',
      pos: [-4, 1.4, -24.5],
      radius: 2.7,
      modelKey: 'prop_server_rack',
      modelHeight: 2.1,
      haloColor: 0x38bdf8,
    });

    // 7. Stamp Machine 303-Z inside Gestoría (y = 1.4)
    this.registerInteractable({
      id: 'poligono_stamp_machine',
      kind: 'stamp_machine',
      label: '[E] Compulsar Modelo 303-Z (Baja Definitiva)',
      pos: [3.2, 1.4, -19],
      radius: 2.5,
      modelKey: 'prop_stamp_desk',
      modelHeight: 1.15,
      haloColor: 0xef4444,
    });

    // 8. Cafetera Nuclear VIP inside Gestoría (y = 1.4)
    this.registerInteractable({
      id: 'poligono_coffee_machine',
      kind: 'coffee_machine',
      label: '[E] Cargar Cafetera Nuclear de Salas VIP (para Teo)',
      pos: [-11.5, 1.4, -27.5],
      radius: 2.5,
      modelKey: 'prop_coffee_machine',
      modelHeight: 1.05,
      haloColor: 0x4ade80,
    });

    // 9. West Extraction Shortcut Beacon
    const beaconInter = this.registerInteractable({
      id: 'poligono_shortcut_beacon',
      kind: 'shortcut_beacon',
      label: '[E] Activar Baliza Rápida (Vía Oeste 2,2 s · Alerta)',
      pos: [-25, 0, -33],
      radius: 2.6,
      modelKey: 'prop_beacon',
      modelHeight: 2.2,
      haloColor: 0xf97316,
    });
    this.beaconRing = beaconInter.halo;

    // 10. Hilarious Forocoches / South Park Signs
    this.registerInteractable({
      id: 'sign_poligono_rotonda',
      kind: 'humor_sign',
      label: '[E] Leer cartel de la rotonda',
      pos: [-27, 0, 34],
      radius: 2.4,
      modelKey: 'prop_buoy',
      modelHeight: 1.25,
      haloColor: 0x94a3b8,
      reusable: true,
    });
    this.registerInteractable({
      id: 'sign_poligono_desguace',
      kind: 'humor_sign',
      label: '[E] Leer pintada del desguace',
      pos: [-26.5, 0, 1.5],
      radius: 2.4,
      modelKey: 'prop_buoy',
      modelHeight: 1.25,
      haloColor: 0x94a3b8,
      reusable: true,
    });
    this.registerInteractable({
      id: 'sign_poligono_juntas',
      kind: 'humor_sign',
      label: '[E] Leer acta de la Sala de Juntas',
      pos: [15.5, 0, -15.5],
      radius: 2.4,
      modelKey: 'prop_buoy',
      modelHeight: 1.25,
      haloColor: 0x94a3b8,
      reusable: true,
    });

    // 11. Sector 03 Lore Notes & Secondary Contraband Cache
    this.registerInteractable({
      id: 'note_ps_memo',
      kind: 'readable_note',
      label: '[E] Leer Circular Interna de Don Rodrigo',
      pos: [-28, 0, -10],
      radius: 2.5,
      modelKey: 'prop_box',
      modelHeight: 0.45,
      haloColor: 0xfacc15,
      reusable: true,
    });
    this.registerInteractable({
      id: 'note_ps_corsa',
      kind: 'readable_note',
      label: '[E] Leer Placa Conmemorativa del Corsa',
      pos: [5, 0, 26],
      radius: 2.5,
      modelKey: 'prop_box',
      modelHeight: 0.45,
      haloColor: 0x38bdf8,
      reusable: true,
    });
    this.registerInteractable({
      id: 'sec_ev_contraband_ps',
      kind: 'contraband_cache',
      label: '[E] Confiscar Maletín de Soborno (Opcional)',
      pos: [24, 0, 14],
      radius: 2.6,
      modelKey: 'loot_chest',
      modelHeight: 0.72,
      haloColor: 0xf97316,
    });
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
      noteText?: string;
    }> = [
      {
        id: 'poly-entry-box',
        label: 'Taquilla del Apeadero',
        type: 'bluebox',
        pos: [-32, 0, 37],
        noteText: 'Parte Balicero: «El Corsa lleva ahí desde 2008. Mira la guantera [E] antes de subir a Gestoría.»',
      },
      { id: 'poly-desguace-chest', label: 'Arcón del Desguace (Escopeta)', type: 'chest', pos: [-34, 0, 2], weapon: 'gun_mp155' },
      { id: 'poly-desguace-med', label: 'Botiquín del Chatarra', type: 'medbox', pos: [-26, 0, -4] },
      { id: 'poly-sub-chest', label: 'Caja Blindada de Subestación', type: 'chest', pos: [35, 0, 2], armorId: 1146 },
      { id: 'poly-sub-med', label: 'Maletín de Alta Tensión', type: 'medbox', pos: [26, 0, 9] },
      {
        id: 'poly-gestoria-arch',
        label: 'Archivador de Hilos Borrados (+prv)',
        type: 'archive',
        pos: [2, 1.4, -27],
        noteText: 'Hilo #40472: «Shurs, el Jefe ha pasado la mina de Salcoin a gasto deducible de formación.»',
      },
      {
        id: 'poly-gestoria-rumor-stash',
        label: 'Taquilla Privada de RR. HH.',
        type: 'chest',
        pos: [this.armorRumorChestSpot[0], 1.4, this.armorRumorChestSpot[1]],
        armorId: 1147,
      },
      { id: 'poly-nave4-boss', label: 'Arcón Ejecutivo de Don Rodrigo', type: 'bossbox', pos: [26, 0, -30], armorId: 35 },
      { id: 'poly-nave4-med', label: 'Maletín de Becario Estresado', type: 'medbox', pos: [16, 0, -28] },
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
          color: s.type === 'medbox' ? 0xf87171 : s.type === 'bossbox' ? 0xfacc15 : 0xf59e0b,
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
      if (s.id === 'poly-nave4-boss') {
        items.push(createCorsaKeyItem());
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
        noteText: s.noteText,
      });
    }
    return containers;
  }

  public isLaserBarrierActive(): boolean {
    return this.laserBarrierActive;
  }

  public triggerInteractable(id: string): boolean {
    const inter = this.interactables.find((i) => i.id === id);
    if (!inter) return false;
    if (inter.used && !inter.reusable) return false;

    if (id === 'poligono_substation_breaker') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      this.laserBarrierActive = false;
      this.laserGateObs.active = false;
      this.laserBeamGroup.visible = false;
      (inter.halo.material as THREE.MeshBasicMaterial).color.setHex(0x22c55e);
      return true;
    }

    if (id === 'poligono_corsa_door') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      this.vipDoorUnlocked = true;
      this.vipDoorObs.active = false;
      this.vipDoorMesh.visible = false;
      inter.halo.visible = false;
      return true;
    }

    if (id === 'poligono_shortcut_beacon') {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      this.shortcutBeacon.activated = true;
      const westEx = this.extractions.find((e) => e.id === this.shortcutBeacon.targetExtractionId);
      if (westEx) westEx.requiredSeconds = this.shortcutBeacon.reducedSeconds;
      (inter.halo.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
      return true;
    }

    if (!inter.reusable) {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      inter.halo.visible = false;
      if (id === 'poligono_coffee_machine') {
        inter.mesh.visible = false;
      }
    }
    return true;
  }

  public createMissionDropByKind(kind: 'payroll' | 'coffee'): ReturnType<typeof createPayrollHddItem> {
    return kind === 'coffee' ? createCoffeeMachineItem() : createPayrollHddItem();
  }

  public resetDynamicState(opts?: BajamarResetOptions): void {
    this.laserBarrierActive = true;
    this.laserGateObs.active = true;
    this.laserBeamGroup.visible = true;

    const autoOpenVipDoor = Boolean(opts?.corsaOpened);
    this.vipDoorUnlocked = autoOpenVipDoor;
    this.vipDoorObs.active = !autoOpenVipDoor;
    this.vipDoorMesh.visible = !autoOpenVipDoor;

    this.shortcutBeacon.activated = false;
    const westEx = this.extractions.find((e) => e.id === this.shortcutBeacon.targetExtractionId);
    if (westEx) westEx.requiredSeconds = 4.4;

    for (const inter of this.interactables) {
      inter.used = false;
      inter.disabled = false;
      inter.statusTag = 'DISPONIBLE';
      inter.mesh.visible = true;
      inter.halo.visible = true;
      if (inter.id === 'poligono_coffee_machine' && opts?.coffeeTaken) {
        inter.used = true;
        inter.halo.visible = false;
        inter.mesh.visible = false;
      }
      if (inter.id === 'poligono_corsa_door' && this.vipDoorUnlocked) {
        inter.used = true;
        inter.halo.visible = false;
      }
    }
  }

  public getGroundHeight(x: number, z: number): number {
    // Inside central Corsa puddle basin
    if (Math.hypot(x - 0, z - 22) <= 10.2) return -0.06;

    // Gestoría top platform
    if (x >= -16 && x <= 8 && z >= -32 && z <= -12) {
      return 1.4;
    }
    // South Ramp (x: -6.5..-1.5, z: -12..-5)
    if (x >= -6.6 && x <= -1.4 && z >= -12.1 && z <= -5.0) {
      const t = (-5.0 - z) / 7.0;
      return Math.max(0, Math.min(1.4, t * 1.4));
    }
    // West VIP Ramp (x: -23..-16, z: -24.5..-19.5)
    if (x >= -23.0 && x <= -15.9 && z >= -24.6 && z <= -19.4) {
      const t = (x - -23.0) / 7.0;
      return Math.max(0, Math.min(1.4, t * 1.4));
    }
    return 0;
  }

  public getSurfaceAt(x: number, z: number): SurfaceType {
    if (Math.hypot(x - 0, z - 22) <= 10.2) return 'water';
    if (x >= -16 && x <= 8 && z >= -32 && z <= -12) return 'concrete';
    if (x >= -44 && x <= -20 && z >= -12 && z <= 12) return 'dirt';
    return 'metal';
  }

  public isPositionSafe(pos: THREE.Vector3): boolean {
    if (Math.abs(pos.x) > this.arenaHalfSize - 2 || Math.abs(pos.z) > this.arenaHalfSize - 2) {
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

  public getPoiAt(pos: THREE.Vector3): PoiZone | null {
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

  public update(dt: number, elapsed: number, activeExtractionId: string | null, reducedMotion = false): void {
    this.extractions.forEach((ex, idx) => {
      const vis = this.extractVisuals[idx];
      if (!vis) return;
      const isInside = ex.id === activeExtractionId;
      const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsed * (isInside ? 8 : 3)) * 0.05;
      vis.ring.scale.setScalar(pulse);
      if (!reducedMotion) vis.beacon.rotation.y += dt * (isInside ? 1.8 : 0.45);
      (vis.beacon.material as THREE.MeshBasicMaterial).opacity = isInside ? 0.3 : 0.14;
      vis.light.intensity = isInside ? 6.0 : 3.5;
    });

    if (this.beaconRing) {
      const bp = reducedMotion ? 1 : 1 + Math.sin(elapsed * (this.shortcutBeacon.activated ? 7 : 3)) * 0.06;
      this.beaconRing.scale.setScalar(bp);
    }

    // Blinking Opel Corsa hazard lights in the roundabout
    const blinkOn = Math.sin(elapsed * 5.2) > 0;
    for (const lightMesh of this.corsaHazardLights) {
      lightMesh.visible = reducedMotion ? true : blinkOn;
    }

    // Gentle pulse on active laser barrier beams
    if (this.laserBarrierActive && !reducedMotion) {
      const s = 0.92 + Math.sin(elapsed * 14) * 0.16;
      this.laserBeamGroup.children.forEach((child) => {
        child.scale.set(s, 1, s);
      });
    }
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
