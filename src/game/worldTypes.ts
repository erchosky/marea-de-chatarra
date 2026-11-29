import type * as THREE from 'three';
import type { GameDatabase } from '../data/catalog';
import type {
  BajamarConfigId,
  BajamarPowerMode,
  BajamarWorldPersistentState,
  DoorConfigId,
  ExtractionPoint,
  FrequencyRecipient,
  LootContainer,
  ObstacleBox,
  PoiZone,
  PreDeployRumor,
  SectorId,
  SurfaceType,
  TimeOfDayId,
} from './types';

export type WorldInteractableKind =
  | 'gate_control'
  | 'mission_tape'
  | 'optional_parts'
  | 'power_panel'
  | 'antenna_exterior'
  | 'antenna_cabin'
  | 'locked_storage_door'
  | 'test_buoy'
  | 'humor_sign'
  | 'shortcut_beacon'
  | 'one_way_drop'
  | 'breakable_window'
  | 'exterior_ladder_latch'
  | 'annex_service_door'
  | 'graffiti_wall'
  | 'readable_note'
  | 'contraband_cache'
  | 'vault_fence'
  | 'ladder_mount'
  | 'canal_swim_entry'
  | 'escort_survivor'
  | 'teo_photo'
  | 'braulio_fuse'
  | 'rumor_clue'
  | 'dropped_backpack'
  | 'corsa_glovebox'
  | 'substation_breaker'
  | 'salcoin_miner'
  | 'payroll_server'
  | 'stamp_machine'
  | 'coffee_machine'
  | 'corsa_shortcut_door'
  | 'jlab_med_station'
  | 'jlab_red_card_desk'
  | 'jlab_vault_door'
  | 'storm_pylon'
  | 'storm_core_console'
  | 'jlab_teleporter';

export interface BajamarResetOptions {
  tapeAlreadySecured?: boolean;
  partsAlreadySecured?: boolean;
  config?: BajamarConfigId;
  frequencyRecipient?: FrequencyRecipient | null;
  oosActive?: boolean;
  cabinConsoleFaulty?: boolean;
  testMissionActive?: boolean;
  worldState?: BajamarWorldPersistentState;
  doorConfig?: DoorConfigId;
  timeOfDay?: TimeOfDayId;
  rumor?: PreDeployRumor | null;
  showTeoPhoto?: boolean;
  showBraulioFuse?: boolean;
  showLinaEscort?: boolean;
  alteredRoutes?: boolean;
  isChallengeRun?: boolean;
  corsaOpened?: boolean;
  coffeeTaken?: boolean;
  poligonoActive?: boolean;
}

export interface WorldInteractable {
  id: string;
  kind: WorldInteractableKind;
  label: string;
  warningLabel?: string;
  position: THREE.Vector3;
  radius: number;
  used: boolean;
  reusable?: boolean;
  disabled?: boolean;
  statusTag?: 'CERRADO' | 'DISPONIBLE' | 'ABIERTO' | 'MANTENIMIENTO' | 'INUNDADO';
  mesh: THREE.Object3D;
  halo: THREE.Mesh;
}

export interface MinimapSegment {
  points: [number, number][];
  widthM: number;
  color: string;
  elevated?: boolean;
}

export interface MinimapArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  color: string;
  elevated?: boolean;
  label?: string;
}

export interface MinimapStairMarker {
  x: number;
  z: number;
  label: string;
  dir: 'up' | 'down' | 'ladder';
}

export interface TideSnapshot {
  enabled: boolean;
  phase: 'low' | 'warning' | 'rising' | 'high';
  secondsToHigh: number;
  pumpActive: boolean;
  waterLevelY: number;
  playerInFloodedCanal: boolean;
}

export interface IRaidWorld {
  readonly sectorId: SectorId;
  readonly root: THREE.Group;
  readonly obstacles: ObstacleBox[];
  readonly arenaHalfSize: number;
  readonly spawnPos: THREE.Vector3;
  readonly pois: PoiZone[];
  readonly extractions: ExtractionPoint[];
  readonly interactables: WorldInteractable[];
  readonly minimapBackdropColor: string;
  readonly minimapAreas: MinimapArea[];
  readonly minimapRoads: MinimapSegment[];
  readonly minimapStairs?: MinimapStairMarker[];
  readonly barrelSpots: [number, number][];

  spawnInitialContainers(db: GameDatabase, parentScene: THREE.Scene, rng?: () => number): LootContainer[];
  getPoiAt(pos: THREE.Vector3): PoiZone | null;
  getActiveExtraction(pos: THREE.Vector3): ExtractionPoint | null;
  getGroundHeight(x: number, z: number): number;
  getSurfaceAt?(x: number, z: number): SurfaceType;
  update(dt: number, elapsed: number, activeExtractionId: string | null): void;
  resolveCircleCollision(pos: THREE.Vector3, radius: number, allowWater?: boolean): void;
  segmentHitsObstacle(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 | null;
  hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean;
  resetDynamicState?(opts?: BajamarResetOptions): void;
  triggerInteractable?(id: string): boolean;
  setPowerMode?(mode: BajamarPowerMode): { ok: boolean; reason?: string };
  getPowerMode?(): BajamarPowerMode;
  getConfigId?(): BajamarConfigId;
  getTideSnapshot?(playerPos: THREE.Vector3): TideSnapshot;
  isSwimmableWater?(x: number, z: number): boolean;
  getTideDriftZ?(x: number, z: number): number;
  isPositionSafe?(pos: THREE.Vector3): boolean;
  isLaserBarrierActive?(): boolean;
  getStormHazardAt?(pos: THREE.Vector3): { intensity: number; label: string; isCoreZone: boolean };
  isStormCoreShutdown?(): boolean;
  isJlabTeleporterUnlocked?(): boolean;
}
