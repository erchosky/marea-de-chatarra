import * as THREE from 'three';
import { ObstacleIndex } from './obstacleQueries';
import type { AssetLibrary, ModelKey } from '../core/assets';
import { rollContainerLoot, type GameDatabase } from '../data/catalog';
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
import type { IRaidWorld, MinimapArea, MinimapSegment, WorldInteractable } from './worldTypes';

export const PLAYER_SPAWN_POS = new THREE.Vector3(-38, 0, 38);

/**
 * Sector 01: Patio de Bombas (Puerto Junco).
 * - Safe entry with Baliceros orange buoy + readable route note
 * - Two clear routes to Caseta de Báscula: short exposed Canal Central vs. longer covered West Buoy Route
 * - Optional Baliceros Shortcut Beacon near Túnel de Servicio (-40% extraction time, alerts patrols)
 */
export class GameWorld implements IRaidWorld {
  public readonly sectorId: SectorId = 'zona_cero';
  public readonly root = new THREE.Group();
  public readonly obstacles: ObstacleBox[] = [];
  private _obstacleIndex: ObstacleIndex | null = null;
  private get obstacleIndex(): ObstacleIndex {
    return (this._obstacleIndex ??= new ObstacleIndex(this.obstacles, this.arenaHalfSize));
  }
  public readonly arenaHalfSize = 52;
  public readonly spawnPos = PLAYER_SPAWN_POS.clone();
  public readonly interactables: WorldInteractable[] = [];
  public readonly minimapBackdropColor = '#17221c';
  public readonly minimapAreas: MinimapArea[] = [
    { minX: -46, maxX: -29, minZ: 30, maxZ: 46, color: '#2b3336', label: 'Andén 6' },
    { minX: -46, maxX: -34, minZ: 10, maxZ: 25, color: '#143339', label: 'Charca SW' },
    { minX: -14, maxX: 6, minZ: 15, maxZ: 29, color: '#2b3438', label: 'Canal Central' },
    { minX: -38, maxX: -14, minZ: -27, maxZ: -5, color: '#333d42', label: 'Caseta Báscula' },
    { minX: 14, maxX: 35, minZ: 0, maxZ: 20, color: '#302c25', label: 'Drenaje Este' },
    { minX: 9, maxX: 19, minZ: -11, maxZ: 4, color: '#14353a' },
    { minX: -10, maxX: 18, minZ: -41, maxZ: -20, color: '#363f47', label: 'Est. Bombeo' },
    { minX: 24, maxX: 39, minZ: 30, maxZ: 43, color: '#143339' },
    { minX: 29, maxX: 43, minZ: -43, maxZ: -29, color: '#2e383d', label: 'Muelle Norte' },
    { minX: 36, maxX: 49, minZ: 20, maxZ: 32, color: '#2d3538', label: 'Túnel' },
  ];
  public readonly minimapRoads: MinimapSegment[] = [
    { points: [[-38, 38], [-22, 24], [-6, 22], [24, 22], [42, 26]], widthM: 5.5, color: '#3c464a' },
    { points: [[-6, 22], [-6, 0], [4, -18], [4, -30], [36, -36]], widthM: 5.0, color: '#3c464a' },
    { points: [[-34, 30], [-31, 6], [-26, -12], [-24, -15], [-9, -28], [4, -30]], widthM: 4.4, color: '#45504a' },
    { points: [[10, 22], [24, 10], [36, -36]], widthM: 4.2, color: '#3c464a' },
  ];
  public readonly barrelSpots: [number, number][] = [
    [-6.5, 19.5],
    [9.5, 15.0],
    [-19.5, -14.0],
    [-14.0, -21.5],
    [18.5, -15.5],
    [25.5, -21.0],
    [-3.5, -25.0],
    [4.5, -31.5],
    [-8.5, -33.5],
    [26.5, 5.5],
  ];

  public readonly pois: PoiZone[] = [
    { id: 'spawn', name: 'Acceso Andén 6', x: -38, z: 38, radius: 13, danger: 'safe' },
    { id: 'canal_central', name: 'Canal Central (Expuesto)', x: -6, z: 22, radius: 14, danger: 'low' },
    { id: 'caseta_bascula', name: 'Caseta de Báscula', x: -24, z: -15, radius: 16, danger: 'medium' },
    { id: 'dique_este', name: 'Depósito de Drenaje', x: 24, z: 10, radius: 15, danger: 'high' },
    { id: 'estacion_norte', name: 'Estación de Bombeo Norte', x: 4, z: -30, radius: 17, danger: 'boss' },
  ];

  public readonly extractions: ExtractionPoint[] = [
    {
      id: 'extract-east',
      name: 'Túnel de Servicio',
      center: new THREE.Vector3(42, 0, 26),
      radius: 4.0,
      requiredSeconds: 3.5,
    },
    {
      id: 'extract-north',
      name: 'Muelle Norte',
      center: new THREE.Vector3(36, 0, -36),
      radius: 4.0,
      requiredSeconds: 3.5,
    },
  ];

  public readonly shortcutBeacon: ShortcutBeacon = {
    id: 'beacon-tunnel-shortcut',
    label: 'Baliza de Ruta Corta (Túnel 2,2s · Alerta Guardia)',
    position: new THREE.Vector3(19, 0, 22),
    activated: false,
    targetExtractionId: 'extract-east',
    reducedSeconds: 2.2,
    alertRadius: 30,
  };

  private arenaGroup = new THREE.Group();
  private extractVisuals: Array<{
    ring: THREE.Mesh;
    beacon: THREE.Mesh;
    light: THREE.PointLight;
  }> = [];
  private beaconRing!: THREE.Mesh;

  private wallMat!: THREE.MeshStandardMaterial;
  private sandbagMat!: THREE.MeshStandardMaterial;
  private metalMatBase!: THREE.MeshStandardMaterial;
  private dirtMat!: THREE.MeshStandardMaterial;
  private trimMat!: THREE.MeshStandardMaterial;
  private rustMat!: THREE.MeshStandardMaterial;
  private pipeYellowMat!: THREE.MeshStandardMaterial;

  constructor(private assets: AssetLibrary) {
    this.root.add(this.arenaGroup);
    this.initSharedMaterials();
    this.buildPatioDeBombas();
    this.buildExtractionZones();
    this.buildShortcutBeacon();
    this.buildEnvironmentalInteractables();
    this.freezeStaticArena();
  }

  private buildEnvironmentalInteractables(): void {
    const specs: Array<{
      id: string;
      kind: WorldInteractable['kind'];
      label: string;
      pos: [number, number, number];
      modelKey: ModelKey;
      height: number;
      haloColor: number;
      reusable?: boolean;
    }> = [
      {
        id: 'note_z0_pump',
        kind: 'readable_note',
        label: '[E] Leer Nota de Bombeo Norte (03:17)',
        pos: [14, 0, -28],
        modelKey: 'prop_box',
        height: 0.45,
        haloColor: 0xfacc15,
        reusable: true,
      },
      {
        id: 'note_z0_buoy',
        kind: 'readable_note',
        label: '[E] Leer Libreta Balicera del Flanco Oeste',
        pos: [-26, 0, -8],
        modelKey: 'prop_box',
        height: 0.45,
        haloColor: 0x38bdf8,
        reusable: true,
      },
      {
        id: 'sec_ev_contraband_z0',
        kind: 'contraband_cache',
        label: '[E] Asegurar Alijo Balicero de Contrabando (Opcional)',
        pos: [29, 0, 13],
        modelKey: 'loot_chest',
        height: 0.72,
        haloColor: 0xf97316,
      },
    ];
    for (const s of specs) {
      const mKey: ModelKey = s.kind === 'contraband_cache' ? 'loot_chest' : s.modelKey;
      const mesh = this.assets.instantiateNormalized(mKey, s.height, { groundY: true, centerXZ: true });
      mesh.position.set(s.pos[0], s.pos[1], s.pos[2]);
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.75, 24),
        new THREE.MeshBasicMaterial({
          color: s.haloColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(s.pos[0], 0.06, s.pos[2]);
      this.root.add(mesh, halo);
      this.interactables.push({
        id: s.id,
        kind: s.kind,
        label: s.label,
        position: new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]),
        radius: 2.6,
        used: false,
        reusable: s.reusable,
        statusTag: 'DISPONIBLE',
        mesh,
        halo,
      });
    }
  }

  private initSharedMaterials(): void {
    this.wallMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('wall_c', 3, 1.5),
      normalMap: this.assets.getTiledNormalTexture('wall_c', 3, 1.5),
      normalScale: new THREE.Vector2(0.85, 0.85),
      color: 0xc2c8c6,
      roughness: 0.86,
      metalness: 0.08,
    });

    this.sandbagMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('sandbag_c', 2, 1),
      normalMap: this.assets.getTiledNormalTexture('sandbag_c', 2, 1),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.92,
      metalness: 0.04,
    });

    this.metalMatBase = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('metal_c', 2, 1),
      normalMap: this.assets.getTiledNormalTexture('metal_c', 2, 1),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.56,
      metalness: 0.38,
    });

    this.dirtMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('dirt_c', 6, 6),
      normalMap: this.assets.getTiledNormalTexture('dirt_c', 6, 6),
      normalScale: new THREE.Vector2(0.95, 0.95),
      color: 0x8f826c,
      roughness: 0.94,
      metalness: 0.02,
    });

    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x333c42,
      roughness: 0.72,
      metalness: 0.25,
    });

    this.rustMat = new THREE.MeshStandardMaterial({
      map: this.assets.getTiledTexture('metal_c', 2, 2),
      normalMap: this.assets.getTiledNormalTexture('metal_c', 2, 2),
      color: 0x7c4a32,
      roughness: 0.76,
      metalness: 0.36,
    });

    this.pipeYellowMat = new THREE.MeshStandardMaterial({
      color: 0xc28a26,
      roughness: 0.55,
      metalness: 0.38,
    });
  }

  private freezeStaticArena(): void {
    this.arenaGroup.updateMatrixWorld(true);
    this.arenaGroup.traverse((o) => {
      o.matrixAutoUpdate = false;
    });
  }

  private buildTerrainAndRoads(): void {
    const marshGround = new THREE.Mesh(
      new THREE.PlaneGeometry(116, 116),
      new THREE.MeshStandardMaterial({
        color: 0x5c7260,
        map: this.assets.getTiledTexture('grass_c', 26, 26),
        normalMap: this.assets.getTiledNormalTexture('grass_c', 26, 26),
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.94,
        metalness: 0.02,
      })
    );
    marshGround.rotation.x = -Math.PI / 2;
    marshGround.receiveShadow = true;
    marshGround.matrixAutoUpdate = false;
    marshGround.updateMatrix();
    this.root.add(marshGround);

    const addPad = (x: number, z: number, w: number, d: number, kind: 'concrete' | 'dirt', y = 0.018) => {
      const rx = Math.max(1, Math.round(w / 4));
      const rz = Math.max(1, Math.round(d / 4));
      const texKey = kind === 'concrete' ? 'concrete_c' : 'dirt_c';
      const mat =
        kind === 'concrete'
          ? new THREE.MeshStandardMaterial({
              map: this.assets.getTiledTexture(texKey, rx, rz),
              normalMap: this.assets.getTiledNormalTexture(texKey, rx, rz),
              normalScale: new THREE.Vector2(0.7, 0.7),
              color: 0x9aa3a0,
              roughness: 0.84,
              metalness: 0.08,
            })
          : new THREE.MeshStandardMaterial({
              map: this.assets.getTiledTexture(texKey, rx, rz),
              normalMap: this.assets.getTiledNormalTexture(texKey, rx, rz),
              normalScale: new THREE.Vector2(0.9, 0.9),
              color: 0x8a7d66,
              roughness: 0.95,
              metalness: 0.02,
            });
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(x, y, z);
      pad.receiveShadow = true;
      this.arenaGroup.add(pad);
    };

    // Dirt / gravel terrain breakups across quadrants so no bare flat grass void remains
    addPad(-40, 17.5, 16, 19, 'dirt', 0.011); // SW marsh bank
    addPad(-14, 34, 15, 11, 'dirt', 0.011); // South mud clearing
    addPad(14, -3, 14, 19, 'dirt', 0.011); // Mid-East ditch bank
    addPad(31, 36, 18, 16, 'dirt', 0.011); // SE retention bank
    addPad(-41, -35, 16, 16, 'dirt', 0.011); // NW reed pond bank
    addPad(-12, 4, 12, 12, 'dirt', 0.011); // West-mid rocky clearing
    addPad(16, -24, 14, 14, 'dirt', 0.011); // NE pump yard verge
    addPad(38, -8, 14, 22, 'dirt', 0.011); // East coastal dirt verge

    // Structural POI aprons
    addPad(-38, 38, 18, 16, 'concrete'); // Acceso Andén 6
    addPad(-5, 22, 18, 11, 'concrete'); // Canal Central bridge apron
    addPad(-24, -15, 25, 22, 'concrete'); // Caseta de Báscula
    addPad(24, 10, 22, 20, 'dirt', 0.019); // Depósito de Drenaje
    addPad(4, -30, 29, 22, 'concrete'); // Estación de Bombeo Norte
    addPad(36, -36, 15, 15, 'concrete'); // Muelle Norte
    addPad(42, 26, 14, 13, 'concrete'); // Túnel de Servicio

    // Weighbridge scale steel platform recessed cleanly inside Caseta de Báscula
    const scalePlate = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.05, 4.4),
      new THREE.MeshStandardMaterial({
        map: this.assets.getTiledTexture('metal_c', 3, 1.5),
        normalMap: this.assets.getTiledNormalTexture('metal_c', 3, 1.5),
        color: 0x5c6b73,
        roughness: 0.5,
        metalness: 0.52,
      })
    );
    scalePlate.position.set(-24, 0.025, -16);
    scalePlate.receiveShadow = true;
    this.arenaGroup.add(scalePlate);
    const scaleTrim = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.03, 4.8),
      new THREE.MeshStandardMaterial({ color: 0xb47b1e, roughness: 0.72 })
    );
    scaleTrim.position.set(-24, 0.018, -16);
    this.arenaGroup.add(scaleTrim);

    // Drenaje timber supply platform decks under tents
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.9, metalness: 0.04 });
    for (const [dx, dz] of [
      [17, 4.5],
      [31, 14.5],
    ] as const) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.08, 5.8), deckMat);
      deck.position.set(dx, 0.04, dz);
      deck.receiveShadow = true;
      this.arenaGroup.add(deck);
    }

    const extDecalTex = this.assets.getDecalTexture('decal_heli');
    if (extDecalTex) {
      for (const [exX, exZ] of [
        [36, -36],
        [42, 26],
      ] as [number, number][]) {
        const decal = new THREE.Mesh(
          new THREE.PlaneGeometry(8.2, 8.2),
          new THREE.MeshStandardMaterial({
            map: extDecalTex,
            transparent: true,
            roughness: 0.8,
            polygonOffset: true,
            polygonOffsetFactor: -2,
          })
        );
        decal.rotation.x = -Math.PI / 2;
        decal.position.set(exX, 0.036, exZ);
        decal.receiveShadow = true;
        this.arenaGroup.add(decal);
      }
    }

    const dashTransforms: THREE.Matrix4[] = [];
    const dashDummy = new THREE.Object3D();

    const addRoadSegment = (x1: number, z1: number, x2: number, z2: number, width: number) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz) + width * 0.45;
      const cx = (x1 + x2) / 2;
      const cz = (z1 + z2) / 2;
      const angle = Math.atan2(dx, dz);

      // Gravel/dirt road verge underneath asphalt so edges blend organically
      const verge = new THREE.Mesh(new THREE.PlaneGeometry(width + 2.4, len + 1.2), this.dirtMat);
      verge.rotation.x = -Math.PI / 2;
      verge.rotation.z = angle;
      verge.position.set(cx, 0.014, cz);
      verge.receiveShadow = true;
      this.arenaGroup.add(verge);

      const repLen = Math.max(1, len / 5.5);
      const roadMat = new THREE.MeshStandardMaterial({
        color: 0x525b61,
        map: this.assets.getTiledTexture('asphalt_c', 1.2, repLen),
        normalMap: this.assets.getTiledNormalTexture('asphalt_c', 1.2, repLen),
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.84,
        metalness: 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });

      const road = new THREE.Mesh(new THREE.PlaneGeometry(width, len), roadMat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = angle;
      road.position.set(cx, 0.028, cz);
      road.receiveShadow = true;
      this.arenaGroup.add(road);

      const dashCount = Math.floor(len / 4.2);
      for (let i = 0; i < dashCount; i++) {
        const frac = (i + 0.5) / dashCount - 0.5;
        const px = cx + Math.sin(angle) * frac * (len - 2.4);
        const pz = cz + Math.cos(angle) * frac * (len - 2.4);
        dashDummy.position.set(px, 0.036, pz);
        dashDummy.rotation.set(-Math.PI / 2, 0, angle);
        dashDummy.updateMatrix();
        dashTransforms.push(dashDummy.matrix.clone());
      }
    };

    // Main service road: Entry -> Canal Central -> Túnel de Servicio
    addRoadSegment(-38, 38, -22, 24, 5.8);
    addRoadSegment(-22, 24, -6, 22, 6.0);
    addRoadSegment(-6, 22, 24, 22, 6.0);
    addRoadSegment(24, 22, 42, 26, 5.6);
    // Direct exposed shortcut: Canal Central -> Estación Norte -> Muelle Norte
    addRoadSegment(-6, 22, -6, 0, 5.4);
    addRoadSegment(-6, 0, 4, -20, 5.4);
    addRoadSegment(4, -30, 36, -36, 5.0);
    // Covered West Balicero Route: Entry -> Depósitos Oeste -> Caseta de Báscula
    addRoadSegment(-34, 30, -31, 6, 4.6);
    addRoadSegment(-31, 6, -26, -12, 4.6);
    addRoadSegment(-24, -15, -9, -28, 4.6);
    // East Drainage Spur
    addRoadSegment(10, 22, 24, 10, 4.6);
    addRoadSegment(24, 10, 36, -36, 4.4);

    if (dashTransforms.length > 0) {
      const dashGeo = new THREE.PlaneGeometry(0.18, 1.75);
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xc29f46, roughness: 0.88 });
      const dashesInstanced = new THREE.InstancedMesh(dashGeo, stripeMat, dashTransforms.length);
      dashTransforms.forEach((mat, i) => dashesInstanced.setMatrixAt(i, mat));
      dashesInstanced.receiveShadow = true;
      dashesInstanced.instanceMatrix.needsUpdate = true;
      this.arenaGroup.add(dashesInstanced);
    }

    const crackTex = this.assets.getDecalTexture('decal_crack');
    if (crackTex) {
      const crackMat = new THREE.MeshStandardMaterial({
        map: crackTex,
        transparent: true,
        opacity: 0.72,
        roughness: 0.9,
        depthWrite: false,
      });
      for (const [cx, cz, rot, sz] of [
        [-31, 32, 0.6, 4.2],
        [-14, 23, 0.3, 4.8],
        [-6, 10, 1.4, 4.5],
        [-28, 10, 2.1, 4.2],
        [-22, -16, 0.8, 5.0],
        [4, -8, -0.5, 4.6],
        [16, 22, 0.9, 4.6],
        [29, 23, -1.2, 4.4],
        [27, -14, 0.4, 4.8],
        [20, -32, 1.8, 4.5],
      ] as [number, number, number, number][]) {
        const crack = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), crackMat);
        crack.rotation.x = -Math.PI / 2;
        crack.rotation.z = rot;
        crack.position.set(cx, 0.042, cz);
        this.arenaGroup.add(crack);
      }
    }
  }

  private addTexturedStructure(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    style: 'wall' | 'container' | 'sandbag' | 'tent' | 'vehicle',
    tintHex?: number
  ): void {
    this.obstacles.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      height: h,
      blocksBullets: true,
      colorHint: style === 'wall' ? '#64748b' : style === 'container' ? '#3b82f6' : '#78716c',
    });

    let mat: THREE.MeshStandardMaterial;
    if (style === 'wall') {
      const rep = Math.max(1, Math.round(Math.max(w, d) / 4));
      mat = new THREE.MeshStandardMaterial({
        map: this.assets.getTiledTexture('wall_c', rep, Math.max(1, h / 2.6)),
        normalMap: this.assets.getTiledNormalTexture('wall_c', rep, Math.max(1, h / 2.6)),
        normalScale: new THREE.Vector2(0.9, 0.9),
        color: tintHex ?? 0x9aa3a0,
        roughness: 0.85,
        metalness: 0.08,
      });
    } else if (style === 'sandbag') {
      mat = this.sandbagMat;
    } else if (style === 'container' || style === 'vehicle') {
      mat = this.metalMatBase.clone();
      if (tintHex !== undefined) mat.color.setHex(tintHex);
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: tintHex ?? 0x4f685a,
        roughness: 0.88,
      });
    }

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.arenaGroup.add(mesh);
    if (h >= 2.1) {
      this.obstacles[this.obstacles.length - 1].fadeMesh = mesh;
    }

    if (style === 'wall') {
      // Concrete parapet cap & base plinth so walls never read as plain untextured blocks
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.14, d + 0.14), this.trimMat);
      cap.position.set(x, h + 0.05, z);
      cap.castShadow = true;
      this.arenaGroup.add(cap);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.28, d + 0.1), this.trimMat);
      plinth.position.set(x, 0.14, z);
      this.arenaGroup.add(plinth);

      const span = Math.max(w, d);
      if (span >= 5.5) {
        const horiz = w >= d;
        const count = Math.max(2, Math.floor(span / 4.8) + 1);
        for (let i = 0; i < count; i++) {
          const offset = -span * 0.45 + (span * 0.9 * i) / Math.max(1, count - 1);
          const pil = new THREE.Mesh(
            new THREE.BoxGeometry(horiz ? 0.34 : w + 0.22, h + 0.16, horiz ? d + 0.22 : 0.34),
            this.trimMat
          );
          pil.position.set(x + (horiz ? offset : 0), (h + 0.16) / 2, z + (horiz ? 0 : offset));
          pil.castShadow = true;
          this.arenaGroup.add(pil);
        }
      }
    } else if (style === 'container') {
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.12, 0.18, d + 0.12),
        new THREE.MeshStandardMaterial({ color: 0x1a2026, roughness: 0.55, metalness: 0.45 })
      );
      trim.position.set(x, h + 0.06, z);
      this.arenaGroup.add(trim);
      const horiz = w >= d;
      const ribCount = Math.max(3, Math.floor(Math.max(w, d) / 0.85));
      const span = Math.max(w, d);
      for (let i = 0; i < ribCount; i++) {
        const off = -span * 0.44 + (span * 0.88 * i) / Math.max(1, ribCount - 1);
        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(horiz ? 0.14 : w + 0.1, h * 0.92, horiz ? d + 0.1 : 0.14),
          this.trimMat
        );
        rib.position.set(x + (horiz ? off : 0), h * 0.48, z + (horiz ? 0 : off));
        this.arenaGroup.add(rib);
      }
    } else if (style === 'vehicle') {
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.58, h * 0.56, d * 0.48),
        new THREE.MeshStandardMaterial({ color: 0x202a30, roughness: 0.3, metalness: 0.55 })
      );
      cab.position.set(x, h + h * 0.25, z + d * 0.1);
      cab.castShadow = true;
      this.arenaGroup.add(cab);

      const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, 0.35) });
      for (const side of [-1, 1]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.08), lampMat);
        hl.position.set(x + side * (w * 0.34), h * 0.55, z + d * 0.51);
        this.arenaGroup.add(hl);
      }
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.92 });
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10), wheelMat);
          wh.rotation.z = Math.PI / 2;
          wh.position.set(x + sx * (w * 0.48), 0.36, z + sz * (d * 0.32));
          this.arenaGroup.add(wh);
        }
      }
    } else if (style === 'tent') {
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.72, 1.45, 4),
        new THREE.MeshStandardMaterial({ color: 0xcbd5c8, roughness: 0.88 })
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.set(x, h + 0.7, z);
      roof.castShadow = true;
      this.arenaGroup.add(roof);
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.28, 0.34, d + 0.28),
        this.sandbagMat
      );
      skirt.position.set(x, 0.17, z);
      this.arenaGroup.add(skirt);
    }
  }

  private addPropObstacle(
    key: ModelKey,
    x: number,
    z: number,
    height: number,
    colW: number,
    colD: number,
    rotY = 0,
    blocksBullets = true
  ): void {
    this.obstacles.push({
      minX: x - colW / 2,
      maxX: x + colW / 2,
      minZ: z - colD / 2,
      maxZ: z + colD / 2,
      height,
      blocksBullets,
      colorHint: '#a16207',
    });

    const prop = this.assets.instantiateNormalized(key, height, { rotateY: rotY });
    prop.position.set(x, 0, z);
    this.arenaGroup.add(prop);
  }

  private addDecorProp(
    key: 'prop_tree_1' | 'prop_tree_2' | 'prop_bush' | 'prop_lamp' | 'prop_buoy',
    x: number,
    z: number,
    height: number,
    rotY = 0,
    solidRadius = 0,
    addWarmLight = false
  ): void {
    const prop = this.assets.instantiateNormalized(key, height, { rotateY: rotY });
    prop.position.set(x, 0, z);
    this.arenaGroup.add(prop);

    if (solidRadius > 0) {
      this.obstacles.push({
        minX: x - solidRadius,
        maxX: x + solidRadius,
        minZ: z - solidRadius,
        maxZ: z + solidRadius,
        height: 2.5,
        blocksBullets: true,
        colorHint: key === 'prop_buoy' ? '#f97316' : '#166534',
      });
    }

    if (addWarmLight) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.9) })
      );
      bulb.position.set(x, height * 0.9, z);
      this.arenaGroup.add(bulb);

      const light = new THREE.PointLight(0xffcb7d, 4.2, 16, 1.8);
      light.position.set(x, height * 0.88, z);
      this.arenaGroup.add(light);
    }
  }

  private addFenceRun(x1: number, z1: number, x2: number, z2: number, solid = true): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const rotY = Math.atan2(dx, dz);
    const segLen = 3.2;
    const count = Math.max(1, Math.round(len / segLen));

    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const fx = x1 + dx * t;
      const fz = z1 + dz * t;
      const seg = this.assets.instantiateNormalized('prop_fence', 1.85, { rotateY: rotY + Math.PI / 2 });
      seg.position.set(fx, 0, fz);
      this.arenaGroup.add(seg);
      if (solid) {
        const segW = Math.max(0.75, Math.abs(dx / count));
        const segD = Math.max(0.75, Math.abs(dz / count));
        this.obstacles.push({
          minX: fx - segW / 2,
          maxX: fx + segW / 2,
          minZ: fz - segD / 2,
          maxZ: fz + segD / 2,
          height: 1.85,
          blocksBullets: false,
          colorHint: '#64748b',
        });
      }
    }

    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.0, 6), this.trimMat);
      post.position.set(x1 + dx * t, 1.0, z1 + dz * t);
      post.castShadow = true;
      this.arenaGroup.add(post);
    }
  }

  private addGuardrailRun(x1: number, z1: number, x2: number, z2: number): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const rotY = Math.atan2(dx, dz);
    const count = Math.max(1, Math.round(len / 3.4));
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const rail = this.assets.instantiateNormalized('prop_guardrail', 1.05, { rotateY: rotY + Math.PI / 2 });
      rail.position.set(x1 + dx * t, 0, z1 + dz * t);
      this.arenaGroup.add(rail);
    }
    this.obstacles.push({
      minX: Math.min(x1, x2) - 0.35,
      maxX: Math.max(x1, x2) + 0.35,
      minZ: Math.min(z1, z2) - 0.35,
      maxZ: Math.max(z1, z2) + 0.35,
      height: 1.05,
      blocksBullets: false,
      colorHint: '#64748b',
    });
  }

  private addMarshPool(x: number, z: number, w: number, d: number, rotY = 0): void {
    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.52, w * 0.56, 0.04, 18),
      this.dirtMat
    );
    basin.scale.set(1, 1, d / Math.max(0.1, w));
    basin.rotation.y = rotY;
    basin.position.set(x, 0.02, z);
    basin.receiveShadow = true;
    this.arenaGroup.add(basin);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(w * 0.44, 20),
      new THREE.MeshStandardMaterial({
        color: 0x164144,
        roughness: 0.16,
        metalness: 0.45,
        transparent: true,
        opacity: 0.86,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.rotation.z = rotY;
    water.scale.set(1, d / Math.max(0.1, w), 1);
    water.position.set(x, 0.045, z);
    water.receiveShadow = true;
    this.arenaGroup.add(water);
  }

  private addPumpSilo(x: number, z: number, radius = 1.6, height = 4.4): void {
    this.obstacles.push({
      minX: x - radius,
      maxX: x + radius,
      minZ: z - radius,
      maxZ: z + radius,
      height,
      blocksBullets: true,
      colorHint: '#475569',
    });

    const tank = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.04, height, 18), this.rustMat);
    tank.position.set(x, height / 2, z);
    tank.castShadow = true;
    tank.receiveShadow = true;
    this.arenaGroup.add(tank);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      this.trimMat
    );
    dome.position.set(x, height, z);
    this.arenaGroup.add(dome);

    for (const ry of [0.9, 2.3, 3.7]) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(radius + 0.06, radius + 0.06, 0.18, 18),
        ry === 2.3 ? this.pipeYellowMat : this.trimMat
      );
      band.position.set(x, ry, z);
      this.arenaGroup.add(band);
    }
  }

  private addPipeRun(x1: number, z1: number, x2: number, z2: number, y: number, radius = 0.24, yellow = false): void {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, len, 10),
      yellow ? this.pipeYellowMat : this.rustMat
    );
    pipe.rotation.z = Math.PI / 2;
    pipe.rotation.order = 'YXZ';
    pipe.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
    pipe.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    pipe.castShadow = true;
    this.arenaGroup.add(pipe);

    const struts = Math.max(2, Math.floor(len / 4));
    for (let i = 0; i < struts; i++) {
      const t = (i + 0.5) / struts;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, y, 0.24), this.trimMat);
      post.position.set(x1 + dx * t, y / 2, z1 + dz * t);
      post.castShadow = true;
      this.arenaGroup.add(post);
    }
  }

  private addCanopyOverhang(x: number, z: number, w: number, d: number, y = 3.15): void {
    // Open slatted industrial truss overhang so isometric view never hides the player beneath it
    const rimFront = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.24), this.pipeYellowMat);
    rimFront.position.set(x, y, z + d / 2);
    this.arenaGroup.add(rimFront);
    const rimBack = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, 0.3), this.trimMat);
    rimBack.position.set(x, y, z - d / 2);
    this.arenaGroup.add(rimBack);

    const beamCount = Math.max(3, Math.floor(w / 2.2));
    for (let i = 0; i < beamCount; i++) {
      const bx = x - w * 0.46 + (w * 0.92 * i) / Math.max(1, beamCount - 1);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, d), this.metalMatBase);
      beam.position.set(bx, y + 0.04, z);
      beam.castShadow = true;
      this.arenaGroup.add(beam);
    }
  }

  private buildInstancedFoliage(pools: Array<[number, number, number, number]>): void {
    // 1. Dense Instanced Marsh Grass Tufts across all off-road grassy zones (1 draw call!)
    const bladeGeo = new THREE.ConeGeometry(0.11, 0.52, 4);
    bladeGeo.translate(0, 0.26, 0);
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
    });

    const isClearForGrass = (x: number, z: number): boolean => {
      if (Math.hypot(x - -38, z - 38) < 5.5) return false; // spawn
      // Avoid inside concrete POI courtyards
      if (x >= -38 && x <= -14 && z >= -27 && z <= -5) return false;
      if (x >= -10 && x <= 18 && z >= -41 && z <= -19) return false;
      if (x >= 30 && x <= 44 && z >= -43 && z <= -29) return false;
      if (x >= 36 && x <= 49 && z >= 20 && z <= 32) return false;
      // Avoid main road corridors
      for (const seg of this.minimapRoads) {
        for (let i = 0; i < seg.points.length - 1; i++) {
          const [x1, z1] = seg.points[i];
          const [x2, z2] = seg.points[i + 1];
          const vx = x2 - x1;
          const vz = z2 - z1;
          const lenSq = vx * vx + vz * vz;
          const t = lenSq > 0 ? Math.max(0, Math.min(1, ((x - x1) * vx + (z - z1) * vz) / lenSq)) : 0;
          const px = x1 + vx * t;
          const pz = z1 + vz * t;
          if (Math.hypot(x - px, z - pz) < seg.widthM * 0.56) return false;
        }
      }
      for (const [px, pz, pw, pd] of pools) {
        if (Math.abs(x - px) < pw * 0.44 && Math.abs(z - pz) < pd * 0.44) return false;
      }
      for (const o of this.obstacles) {
        if (x > o.minX - 0.3 && x < o.maxX + 0.3 && z > o.minZ - 0.3 && z < o.maxZ + 0.3) return false;
      }
      return true;
    };

    const grassTransforms: THREE.Matrix4[] = [];
    const grassColors: THREE.Color[] = [];
    const dummy = new THREE.Object3D();
    const palette = [0x46633f, 0x527345, 0x627c44, 0x767f48, 0x3b593c];
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 420; i++) {
      const cx = (rand() - 0.5) * 96;
      const cz = (rand() - 0.5) * 96;
      if (!isClearForGrass(cx, cz)) continue;
      const tuftBlades = 3;
      const col = new THREE.Color(palette[Math.floor(rand() * palette.length)]);
      for (let b = 0; b < tuftBlades; b++) {
        dummy.position.set(cx + (rand() - 0.5) * 0.45, 0, cz + (rand() - 0.5) * 0.45);
        dummy.rotation.set((rand() - 0.5) * 0.36, rand() * Math.PI * 2, (rand() - 0.5) * 0.36);
        const s = 0.75 + rand() * 0.85;
        dummy.scale.set(s, 0.7 + rand() * 0.75, s);
        dummy.updateMatrix();
        grassTransforms.push(dummy.matrix.clone());
        grassColors.push(col);
      }
    }

    if (grassTransforms.length > 0) {
      const inst = new THREE.InstancedMesh(bladeGeo, grassMat, grassTransforms.length);
      grassTransforms.forEach((m, i) => {
        inst.setMatrixAt(i, m);
        inst.setColorAt(i, grassColors[i]);
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.receiveShadow = true;
      this.arenaGroup.add(inst);
    }

    // 2. Tall Cattail Marsh Reeds framing every water basin shoreline
    const reedGeo = new THREE.CylinderGeometry(0.035, 0.06, 1.35, 5);
    reedGeo.translate(0, 0.675, 0);
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x4d6b3c, roughness: 0.86 });
    const reedMats: THREE.Matrix4[] = [];
    for (const [px, pz, pw, pd] of pools) {
      const cnt = 32;
      for (let k = 0; k < cnt; k++) {
        const ang = (k / cnt) * Math.PI * 2 + rand() * 0.25;
        const rScale = 0.43 + rand() * 0.1;
        const rx = px + Math.cos(ang) * pw * rScale;
        const rz = pz + Math.sin(ang) * pd * rScale;
        dummy.position.set(rx, 0, rz);
        dummy.rotation.set((rand() - 0.5) * 0.24, rand() * Math.PI * 2, (rand() - 0.5) * 0.24);
        dummy.scale.setScalar(0.8 + rand() * 0.65);
        dummy.updateMatrix();
        reedMats.push(dummy.matrix.clone());
      }
    }
    if (reedMats.length > 0) {
      const reeds = new THREE.InstancedMesh(reedGeo, reedMat, reedMats.length);
      reedMats.forEach((m, i) => reeds.setMatrixAt(i, m));
      reeds.instanceMatrix.needsUpdate = true;
      reeds.castShadow = true;
      this.arenaGroup.add(reeds);
    }
  }

  private buildPatioDeBombas(): void {
    this.buildTerrainAndRoads();

    const s = this.arenaHalfSize + 0.6;
    for (const [x, z, w, d] of [
      [0, -s, 106, 1.4],
      [0, s, 106, 1.4],
      [-s, 0, 1.4, 106],
      [s, 0, 1.4, 106],
    ] as [number, number, number, number][]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2, d), this.wallMat);
      m.position.set(x, 1.6, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.arenaGroup.add(m);
    }

    // Flooded Marshland Pools (Puerto Junco drainage basins in open off-road spaces)
    const marshPools: Array<[number, number, number, number]> = [
      [-40, 18, 9.5, 13.0],
      [-14, 34.5, 9.5, 7.0],
      [14, -3, 7.5, 13.5],
      [31, 36.5, 12.5, 9.5],
      [-41, -35, 10.5, 10.5],
    ];
    for (const [px, pz, pw, pd] of marshPools) {
      this.addMarshPool(px, pz, pw, pd, (px + pz) * 0.05);
    }
    // Timber plank bridge across the mid-east flooded ditch at z=-3
    const bridgeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.14, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x73563a, roughness: 0.9 })
    );
    bridgeDeck.position.set(14, 0.09, -3);
    bridgeDeck.receiveShadow = true;
    bridgeDeck.castShadow = true;
    this.arenaGroup.add(bridgeDeck);

    // ─── POI 1: ACCESO ANDÉN 6 (SW: -38, +38) — Safe start + Balicero Buoy ───
    const spawnPad = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.05, 36),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.55, 0.35), side: THREE.DoubleSide })
    );
    spawnPad.rotation.x = -Math.PI / 2;
    spawnPad.position.set(-38, 0.045, 38);
    this.arenaGroup.add(spawnPad);

    this.addTexturedStructure(-44.5, 43, 8.2, 4.2, 3.3, 'wall');
    this.addCanopyOverhang(-44.5, 41.2, 8.6, 2.2, 3.35);
    this.addPropObstacle('prop_box', -32.2, 43.8, 1.5, 1.6, 1.6, 0.2);
    this.addPropObstacle('prop_box', -30.4, 43.6, 1.1, 1.2, 1.2, -0.35);
    this.addPropObstacle('prop_oil_barrel', -40.2, 43.5, 1.05, 0.9, 0.9, 0.2);
    this.addPropObstacle('prop_workbench', -44.2, 37.5, 1.45, 2.2, 1.2, Math.PI / 2);
    this.addFenceRun(-47, 29.8, -36.8, 29.8, true);
    this.addDecorProp('prop_lamp', -33.5, 41.5, 5.2, 0.4, 0.3, true);

    // Orange Balicero Buoys marking the safer covered West Route to Caseta de Báscula!
    this.addDecorProp('prop_buoy', -33, 32, 1.45, 0, 0.4);
    this.addDecorProp('prop_buoy', -32, 17, 1.45, 0.4, 0.4);
    this.addDecorProp('prop_buoy', -32, 2, 1.45, 0.8, 0.4);
    this.addDecorProp('prop_buoy', -29, -5.5, 1.45, 0.2, 0.4);

    // Cover containers & cargo stacks along the West Covered Route
    this.addTexturedStructure(-26.5, 13, 2.2, 5.4, 2.4, 'container', 0x3b6c8c);
    this.addTexturedStructure(-37, 6, 2.2, 5.2, 2.4, 'container', 0x9b4534);
    this.addPropObstacle('prop_sandbags', -27, 2, 1.3, 3.2, 1.4, 0);
    this.addPropObstacle('prop_box', -26.5, 8.6, 1.35, 1.4, 1.4, 0.4);
    this.addPropObstacle('prop_oil_barrel', -35.8, 10.2, 1.05, 0.9, 0.9, 0);
    this.addFenceRun(-38.5, 1.5, -38.5, -5.0, true);

    // ─── POI 2: CANAL CENTRAL (Sur-Centro: -6, +22) — Short exposed culvert checkpoint ───
    this.addTexturedStructure(-14.2, 16.5, 4.4, 2.2, 1.75, 'vehicle', 0x456070);
    this.addTexturedStructure(1.8, 27.0, 5.2, 2.3, 2.5, 'container', 0x386c8c);
    this.addPropObstacle('prop_roadblock', -7.2, 14.5, 1.5, 4.2, 1.4, 0);
    this.addPropObstacle('prop_sandbags', -2.2, 14.8, 1.3, 3.4, 1.4, 0);
    this.addGuardrailRun(-15.5, 28.2, -5.5, 28.2);
    this.addGuardrailRun(5.5, 15.8, 14.5, 15.8);
    this.addPropObstacle('prop_box', 5.4, 27.6, 1.35, 1.4, 1.4, 0.25);
    this.addDecorProp('prop_lamp', -10.5, 14.2, 5.2, 0, 0.3, true);

    // ─── POI 3: CASETA DE BÁSCULA (NW: -24, -15) — Main Chapter 1 Landmark ───
    this.addTexturedStructure(-37, -16, 1.2, 19, 3.2, 'wall');
    this.addTexturedStructure(-26, -26, 22, 1.2, 3.2, 'wall');
    this.addTexturedStructure(-32.5, -6, 10, 1.2, 3.2, 'wall');
    this.addTexturedStructure(-18.5, -6, 7, 1.2, 3.2, 'wall');
    this.addTexturedStructure(-15, -21.5, 1.2, 9, 3.2, 'wall');
    this.addTexturedStructure(-15, -10, 1.2, 6, 3.2, 'wall');
    // Partial open truss canopy along north edge of scale-house
    this.addCanopyOverhang(-26, -24.7, 20.5, 2.2, 3.28);
    // Exterior security fence flank around scale-house yard
    this.addFenceRun(-38.5, -6.5, -38.5, -26.5, true);
    this.addFenceRun(-37, -27.5, -18, -27.5, true);
    // Interior scale-house crates & props (keeping central enemy patrol [-31..-15] clear)
    this.addTexturedStructure(-29, -18, 5.0, 2.2, 2.4, 'container', 0x9b4534);
    this.addTexturedStructure(-20.5, -12.5, 2.2, 4.4, 2.4, 'container', 0x4d7756);
    this.addPropObstacle('prop_workbench', -34, -23.5, 1.5, 2.4, 1.3, 0);
    this.addPropObstacle('prop_box', -32.2, -9.2, 1.5, 1.6, 1.6, 0.15);
    this.addPropObstacle('prop_box', -17.5, -24.0, 1.35, 1.4, 1.4, -0.3);
    this.addPropObstacle('prop_sandbags', -24, -7.8, 1.2, 3.2, 1.3, 0);
    this.addDecorProp('prop_lamp', -26, -24.2, 5.8, 0, 0.25, true);

    // Landmark amber beacon atop Caseta de Báscula
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 })
    );
    mast.position.set(-25, 3.1, -25.4);
    this.arenaGroup.add(mast);
    const mastOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 12, 12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.85, 0.35) })
    );
    mastOrb.position.set(-25, 6.4, -25.4);
    this.arenaGroup.add(mastOrb);
    const mastLight = new THREE.PointLight(0xf59e0b, 6.5, 20);
    mastLight.position.set(-25, 6.4, -25.4);
    this.arenaGroup.add(mastLight);

    // ─── POI 4: DEPÓSITO DE DRENAJE (Este-Centro: +24, +10) ───
    this.addTexturedStructure(17, 4.5, 4.4, 4.4, 2.3, 'tent', 0x5c6f59);
    this.addTexturedStructure(31, 14.5, 4.4, 4.4, 2.3, 'tent', 0x5c6f59);
    this.addTexturedStructure(24, 0.5, 5.0, 2.2, 2.5, 'container', 0x8b713d);
    this.addTexturedStructure(33.5, 20.5, 4.4, 2.2, 1.75, 'vehicle', 0x5a6850);
    this.addPropObstacle('prop_sandbags', 15, 14, 1.3, 1.4, 4.2, Math.PI / 2);
    this.addPropObstacle('prop_sandbags', 25, 19.5, 1.3, 4.2, 1.4, 0);
    this.addPropObstacle('prop_box', 28.5, 1.8, 1.45, 1.5, 1.5, 0.2);
    this.addPropObstacle('prop_oil_barrel', 30.2, 2.6, 1.05, 0.9, 0.9, 0.1);
    this.addFenceRun(35.8, 3.0, 35.8, 17.0, true);
    this.addDecorProp('prop_lamp', 14.5, 1.2, 5.2, 0.5, 0.3, true);

    // ─── POI 5: ESTACIÓN DE BOMBEO NORTE (Capitán Salmuera: +4, -30) ───
    this.addTexturedStructure(-9, -30, 1.3, 18, 3.0, 'wall');
    this.addTexturedStructure(17, -30, 1.3, 18, 3.0, 'wall');
    this.addTexturedStructure(4, -39.5, 26, 1.3, 3.0, 'wall');
    this.addTexturedStructure(-3.5, -20.5, 10, 1.3, 2.8, 'wall');
    this.addTexturedStructure(12, -20.5, 9, 1.3, 2.8, 'wall');
    // Partial open steel truss bay along north edge + twin industrial Pump Silos & Overhead Pipelines!
    this.addCanopyOverhang(4, -38.3, 24.5, 2.2, 3.12);
    this.addPumpSilo(-5.2, -36.2, 1.5, 4.5);
    this.addPumpSilo(14.6, -36.6, 1.45, 4.5);
    this.addPipeRun(-5.2, -36.2, 14.6, -36.6, 3.55, 0.28, true);
    this.addPipeRun(4.0, -36.4, 4.0, -21.2, 3.4, 0.24, false);
    this.addPipeRun(-11.5, -26, -11.5, -13.5, 0.65, 0.26, true);
    this.addTexturedStructure(-5.8, -29.8, 2.2, 4.4, 2.4, 'container', 0x8a3319);
    this.addTexturedStructure(13.6, -29.5, 2.2, 4.6, 2.4, 'container', 0x3b4c63);
    this.addPropObstacle('prop_roadblock_part', 4, -24.2, 1.4, 4.0, 1.4, 0);
    this.addPropObstacle('prop_barbedwire', -4, -17.5, 1.15, 3.6, 1.0, 0, false);
    this.addPropObstacle('prop_barbedwire', 11, -17.5, 1.15, 3.6, 1.0, 0, false);
    this.addFenceRun(-10.5, -39.5, -10.5, -21.0, true);
    this.addFenceRun(18.5, -39.5, 18.5, -21.0, true);
    this.addDecorProp('prop_lamp', -6, -24, 5.4, 0, 0.3, true);
    this.addDecorProp('prop_lamp', 14, -24, 5.4, Math.PI, 0.3, true);

    // ─── MID-MAP, JUNKYARDS & QUADRANT VIGNETTES (fill empty plains naturally!) ───
    // Mid-map derelict service van & aqueduct pipe run
    this.addTexturedStructure(1.5, -1.0, 4.6, 2.2, 1.78, 'vehicle', 0x52614c);
    this.addPropObstacle('prop_sandbags', -3.2, -3.5, 1.2, 3.2, 1.3, 0.35);
    this.addPipeRun(18.5, -9, 18.5, 2.5, 0.52, 0.26, false);

    // SE Salvage Compound & Substation Kiosk (x: 18..38, z: 28..42)
    this.addTexturedStructure(21, 33.5, 4.6, 2.2, 1.75, 'vehicle', 0x7c4a32);
    this.addTexturedStructure(27.5, 29.5, 3.0, 2.8, 2.3, 'wall', 0x64748b);
    this.addPropObstacle('prop_box', 24.5, 29.5, 1.4, 1.5, 1.5, 0.1);
    this.addPropObstacle('prop_oil_barrel', 25.2, 31.8, 1.05, 0.9, 0.9, 0);
    this.addFenceRun(19, 39.5, 29, 39.5, true);
    this.addDecorProp('prop_lamp', 28, 27, 5.0, -0.4, 0.3, true);

    // South-Center Roadside Outpost & Crates (x: -16..-2, z: 32..44)
    this.addTexturedStructure(-21, 38.5, 5.0, 2.2, 2.4, 'container', 0x4b5c6b);
    this.addPropObstacle('prop_sandbags', -17.5, 34, 1.2, 3.0, 1.2, 0.5);
    this.addPropObstacle('prop_box', -24, 41.5, 1.35, 1.4, 1.4, -0.2);

    // NW Junkyard & North Canal Rim (x: -44..-16, z: -44..-30)
    this.addTexturedStructure(-20, -37.5, 5.2, 2.2, 2.4, 'container', 0x6e473b);
    this.addPropObstacle('prop_workbench', -15.5, -35.5, 1.5, 2.3, 1.3, 0);
    this.addPropObstacle('prop_box', -23.5, -35.5, 1.45, 1.5, 1.5, 0.4);
    this.addDecorProp('prop_lamp', -18.5, -33.5, 5.2, 0, 0.3, true);

    // NE Industrial Dockyard & Muelle Norte Pier Framing (around [36, -36] & [24, -18])
    this.addTexturedStructure(43.5, -41.5, 5.0, 2.3, 2.5, 'container', 0x2b5876);
    this.addTexturedStructure(44.2, -32.0, 2.3, 4.8, 2.5, 'container', 0x7c3b2b);
    this.addPropObstacle('prop_box', 29.8, -32.2, 1.45, 1.5, 1.5, 0.3);
    this.addPropObstacle('prop_sandbags', 27.5, -38.5, 1.25, 3.2, 1.3, 0);
    this.addGuardrailRun(31, -43.5, 41, -43.5);
    // Loading gantry jib & yellow safety bollards at Muelle Norte
    for (const bx of [31.5, 40.5]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.72, 8), this.pipeYellowMat);
      bollard.position.set(bx, 0.36, -41.8);
      bollard.castShadow = true;
      this.arenaGroup.add(bollard);
    }
    const cranePost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.4, 0.45), this.pipeYellowMat);
    cranePost.position.set(42.2, 2.7, -43.2);
    cranePost.castShadow = true;
    const craneArm = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 0.34), this.pipeYellowMat);
    craneArm.position.set(39.8, 5.1, -41.5);
    craneArm.rotation.y = 0.55;
    craneArm.castShadow = true;
    this.arenaGroup.add(cranePost, craneArm);
    // Túnel de Servicio East Portal Archway (around x=47.5, z=26)
    this.addTexturedStructure(47.2, 21.8, 4.8, 1.4, 3.4, 'wall');
    this.addTexturedStructure(47.2, 30.2, 4.8, 1.4, 3.4, 'wall');
    this.addCanopyOverhang(47.2, 26.0, 5.2, 9.8, 3.45);
    this.addPropObstacle('prop_sandbags', 36.2, 21.2, 1.2, 3.0, 1.3, 0);
    this.addDecorProp('prop_lamp', 37.5, 29.8, 5.2, 0, 0.3, true);

    // Clustered Rocky Marsh Outcrops (multiple boulders + cover instead of lonely isolated pebbles!)
    for (const [rx, rz, h, rot] of [
      [-13.5, 3.5, 2.1, 0.4],
      [-11.5, 5.2, 1.4, 1.7],
      [11.5, -10.5, 2.3, 1.2],
      [9.4, -12.0, 1.5, 2.4],
      [34.5, -17.5, 2.2, 2.1],
      [36.5, -19.2, 1.45, 0.9],
      [-34.5, 22.5, 1.85, 0.6],
      [21.0, -24.5, 1.9, 1.3],
      [6.5, 35.5, 1.95, 2.0],
      [-2.5, 42.0, 1.75, 0.3],
    ] as [number, number, number, number][]) {
      this.addPropObstacle('prop_rock', rx, rz, h, h * 1.05, h * 0.95, rot);
    }

    // Coastal perimeter & interior grove tree clusters (clear of roads/spawns/enemies!)
    const treePlacements: Array<[number, number, 1 | 2, number]> = [
      // SW Marsh & Spawn Framing
      [-46.5, 25, 1, 5.8], [-47.0, 20, 2, 6.2], [-44.0, 11.5, 1, 5.1], [-46.0, 2, 2, 5.9],
      [-22.0, 44.5, 1, 5.6], [-16.0, 45.5, 2, 6.1], [-9.0, 44.5, 1, 5.4],
      // NW Groves
      [-46.0, -14, 1, 5.6], [-45.5, -24, 2, 6.0], [-46.5, -39, 1, 6.2], [-37.0, -45, 2, 5.9],
      [-31.0, -44, 1, 5.6], [-25.5, -46, 2, 6.1], [-16.0, -45, 1, 5.7],
      // Mid-Map Island Groves
      [-17.5, 4.5, 1, 5.1], [-15.2, 8.8, 2, 4.7],
      [9.5, 32.5, 2, 5.4], [12.5, 35.5, 1, 4.9],
      [20.5, -18.5, 1, 5.3], [23.8, -21.0, 2, 4.8],
      // NE & East Coastline
      [21.5, -45.5, 1, 6.0], [26.0, -44.0, 2, 5.6], [46.5, -24, 2, 5.9],
      [45.5, -14, 1, 5.5], [46.5, -4, 1, 5.7], [45.5, 6, 2, 5.4], [46.0, 14, 2, 5.6],
      // SE Marsh Thicket
      [45.5, 36, 1, 6.1], [43.5, 43.5, 2, 5.8], [36.0, 44.5, 1, 5.5], [24.0, 44.5, 2, 5.9],
      [15.5, 43.0, 1, 5.3], [3.5, 44.5, 1, 5.6],
    ];
    for (const [tx, tz, kind, h] of treePlacements) {
      this.addDecorProp(kind === 1 ? 'prop_tree_1' : 'prop_tree_2', tx, tz, h, (tx + tz) * 0.3, 0.65);
    }

    const bushPlacements: [number, number][] = [
      [-43, 28], [-35, 24], [-34, 14], [-28, 31], [-22, 30], [-18, 13], [-19, 6],
      [-11, 8], [-9, 1.5], [7, 11], [10, 4], [18, -11], [17, 29], [14, 38],
      [-34, 4], [-40, -10], [-36, -32], [-27, -38], [-12, -41], [-8, -14],
      [16, -18], [26, -24], [32, -25], [40, -18], [38, 12], [38, 35],
      [-22, -34], [30, 40], [-8, 35], [2, 37], [41, 18], [41, -8],
    ];
    for (const [bx, bz] of bushPlacements) {
      this.addDecorProp('prop_bush', bx, bz, 1.55, (bx * 0.7) % 6, 0);
    }

    // Populated 3D marsh grass & cattail reeds (2 instanced draw calls across the whole wetland!)
    this.buildInstancedFoliage(marshPools);
  }

  private buildShortcutBeacon(): void {
    const b = this.shortcutBeacon;
    const mesh = this.assets.instantiateNormalized('prop_beacon', 2.4, { groundY: true, centerXZ: true });
    mesh.position.copy(b.position);
    this.root.add(mesh);
    b.mesh = mesh;

    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.32, 28),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 1.3, 0.25),
        side: THREE.DoubleSide,
      })
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.set(b.position.x, 0.055, b.position.z);
    this.root.add(this.beaconRing);

    const light = new THREE.PointLight(0xf97316, 4.0, 14);
    light.position.set(b.position.x, 2.5, b.position.z);
    this.root.add(light);
    b.light = light;
  }

  public resetRaidDynamicState(): void {
    this.shortcutBeacon.activated = false;
    this.extractions[0].requiredSeconds = 3.5;
    this.extractions[1].requiredSeconds = 3.5;
    if (this.shortcutBeacon.light) {
      this.shortcutBeacon.light.color.setHex(0xf97316);
      this.shortcutBeacon.light.intensity = 4.0;
    }
    (this.beaconRing.material as THREE.MeshBasicMaterial).color.setRGB(2.4, 1.3, 0.25);
    for (const inter of this.interactables) {
      inter.used = false;
      inter.statusTag = 'DISPONIBLE';
      inter.halo.visible = true;
    }
  }

  public triggerInteractable(id: string): boolean {
    const inter = this.interactables.find((i) => i.id === id);
    if (!inter || (inter.used && !inter.reusable)) return false;
    if (!inter.reusable) {
      inter.used = true;
      inter.statusTag = 'ABIERTO';
      inter.halo.visible = false;
    }
    return true;
  }

  public activateShortcutBeacon(): boolean {
    if (this.shortcutBeacon.activated) return false;
    this.shortcutBeacon.activated = true;
    const targetEx = this.extractions.find((e) => e.id === this.shortcutBeacon.targetExtractionId);
    if (targetEx) {
      targetEx.requiredSeconds = this.shortcutBeacon.reducedSeconds;
    }
    if (this.shortcutBeacon.light) {
      this.shortcutBeacon.light.color.setHex(0x22c55e);
      this.shortcutBeacon.light.intensity = 8.5;
    }
    (this.beaconRing.material as THREE.MeshBasicMaterial).color.setRGB(0.35, 2.4, 0.9);
    return true;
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
          opacity: 0.22,
          side: THREE.DoubleSide,
        })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.05;
      group.add(disc);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(ex.radius - 0.25, ex.radius, 40),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(0.4, 2.2, 0.9),
          side: THREE.DoubleSide,
        })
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

  public spawnInitialContainers(
    db: GameDatabase,
    parentScene: THREE.Scene,
    rng: () => number = Math.random
  ): LootContainer[] {
    const includeGate4Log = true;
    const specs: Array<{
      id: string;
      label: string;
      type: ContainerType;
      pos: [number, number];
      weapon?: WeaponKey;
      armorId?: number;
      includeGate4Log?: boolean;
      noteText?: string;
    }> = [
      {
        id: 'c-entry-balicero',
        label: 'Caja de Servicio Balicera (Segura)',
        type: 'bluebox',
        pos: [-34, 34],
        noteText:
          'Nota de Los Baliceros: «Sigue nuestras boyas naranjas hacia el norte por el flanco oeste para llegar a la Caseta de Báscula con cobertura. El Canal Central es más corto pero la Guardia de Sal vigila cada paso.»',
      },
      { id: 'c-canal-1', label: 'Arcón de Patrulla', type: 'chest', pos: [-1, 21.5] },
      { id: 'c-canal-2', label: 'Maletín de Dique', type: 'medbox', pos: [-11.5, 22] },
      {
        id: 'c-bascula-archive',
        label: 'Archivador de Compuerta 4 (Caseta)',
        type: 'archive',
        pos: [-25.5, -22.5],
        includeGate4Log,
        noteText:
          'Registro oficial sellado por la Guardia de Sal — 03:17: «Confiscado todo listado del turno nocturno. Prohibido abrir la compuerta cuatro sin sello del Comisario.»',
      },
      {
        id: 'c-bascula-wpn',
        label: 'Arcón Portuario (Escopeta Rompeolas)',
        type: 'chest',
        pos: [-33, -21],
        weapon: 'gun_mp155',
      },
      { id: 'c-bascula-1', label: 'Caja de Báscula', type: 'bluebox', pos: [-21, -21.5] },
      { id: 'c-drenaje-1', label: 'Maletín Médico de Drenaje', type: 'medbox', pos: [21, 9] },
      { id: 'c-drenaje-2', label: 'Maletín de Campaña', type: 'medbox', pos: [27.5, 15.5] },
      { id: 'c-drenaje-gear', label: 'Cofre de Dique (Casco Portuario)', type: 'chest', pos: [25, 5], armorId: 43 },
      { id: 'c-norte-1', label: 'Arcón de Bombeo (Casco Nv.3)', type: 'chest', pos: [4, -36], armorId: 1146 },
      { id: 'c-norte-2', label: 'Caja de Munición Norte', type: 'bluebox', pos: [12, -35] },
      { id: 'c-mid', label: 'Caja Abandonada', type: 'bluebox', pos: [5.5, -2.5] },
    ];

    const containers: LootContainer[] = [];
    for (const s of specs) {
      const modelKey: ModelKey =
        s.type === 'archive'
          ? 'loot_archive'
          : s.type === 'chest'
            ? 'loot_chest'
            : s.type === 'medbox'
              ? 'loot_medbox'
              : 'loot_bluebox';
      const height =
        s.type === 'archive' ? 1.35 : s.type === 'medbox' ? 0.52 : s.type === 'chest' ? 0.85 : 0.78;
      const mesh = this.assets.instantiateNormalized(modelKey, height, { groundY: true, centerXZ: true });

      const haloColor =
        s.type === 'archive'
          ? new THREE.Color(2.6, 1.95, 0.25)
          : s.type === 'medbox'
            ? new THREE.Color(0.4, 1.5, 2.2)
            : s.type === 'chest'
              ? new THREE.Color(2.2, 1.75, 0.3)
              : new THREE.Color(0.55, 1.25, 2.2);
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.58, 0.78, 24),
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

      const pos = new THREE.Vector3(s.pos[0], 0, s.pos[1]);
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
          includeGate4Log: s.includeGate4Log,
          rng,
        }),
        opened: false,
        searchDuration: s.type === 'chest' ? 0.42 : 0.28,
        noteText: s.noteText,
      });
    }

    return containers;
  }

  public getGroundHeight(_x: number, _z: number): number {
    return 0;
  }

  public getSurfaceAt(x: number, z: number): SurfaceType {
    if (
      (x >= -47 && x <= -29 && z >= 30 && z <= 46) ||
      (x >= -39 && x <= -13 && z >= -27 && z <= -5) ||
      (x >= -10 && x <= 18 && z >= -41 && z <= -19)
    ) {
      return 'concrete';
    }
    return 'dirt';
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
      (vis.beacon.material as THREE.MeshBasicMaterial).opacity = isInside ? 0.3 : 0.13;
      vis.light.intensity = isInside ? 6.0 : 3.4;
    });

    if (this.beaconRing) {
      const bp = reducedMotion ? 1 : 1 + Math.sin(elapsed * (this.shortcutBeacon.activated ? 7 : 3)) * 0.06;
      this.beaconRing.scale.setScalar(bp);
    }
  }

  public resolveCircleCollision(pos: THREE.Vector3, radius: number): void {
    const limit = this.arenaHalfSize - radius;
    pos.x = Math.max(-limit, Math.min(limit, pos.x));
    pos.z = Math.max(-limit, Math.min(limit, pos.z));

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
    const closestT = this.obstacleIndex.firstHitT(from.x, from.y, from.z, to.x, to.y, to.z, false);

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
    return this.obstacleIndex.firstHitT(from.x, from.y, from.z, to.x, to.y, to.z, false) > 1;
  }
}
