import type * as THREE from 'three';

export type Team = 'player' | 'enemy';

export type GameMode = 'bunker' | 'raid';

export type SectorId = 'zona_cero' | 'aduana_bajamar' | 'poligono_sal' | 'jlab_tormenta';

export type BajamarConfigId = 'normal' | 'hoist_maintenance';

export type DoorConfigId = 'A' | 'B' | 'C';

export type TimeOfDayId = 'dawn' | 'dusk' | 'night';

export type ChallengeModifierId = 'melee_only' | 'altered_routes' | 'night_watch' | 'glass_cannon';

export type OutpostState = 'default' | 'fortified' | 'abandoned';

export type EscortOutcome = 'pending' | 'rescued' | 'declined' | 'failed';

export type BraulioStage = 'present' | 'warned' | 'helped' | 'departed';

export type RefugeRoutineId = 'radio_watch' | 'teo_nap' | 'platform_argument';

export type BajamarPowerMode = 'none' | 'hoist' | 'pump';

export type FrequencyRecipient = 'teo' | 'baliceros';

export type Level2Stage = 'locked' | 'available' | 'accepted' | 'tape_secured' | 'completed';

export type OutOfServiceStage =
  | 'locked'
  | 'available'
  | 'accepted'
  | 'data_exterior'
  | 'data_cabin'
  | 'completed';

export type PoligonoStage =
  | 'locked'
  | 'available'
  | 'accepted'
  | 'corsa_checked'
  | 'rodrigo_down'
  | 'completed';

export type JLabStage =
  | 'locked'
  | 'available'
  | 'accepted'
  | 'core_shutdown'
  | 'boss_down'
  | 'completed';

export interface BaseUpgrades {
  miningLevel: number; // 0..3
  medStationLevel: number; // 0..2
  gymLevel: number; // 0..2
  blackMarketLevel?: number; // 0..2
  showcaseLevel?: number; // 0..2
}

export type DifficultyId = 'explorador' | 'estandar' | 'veterano' | 'furia';

export type AmmoTypeId = 'std' | 'ap' | 'inc' | 'hp';

export type WeightTier = 'agil' | 'normal' | 'pesado' | 'sobrepeso';

export type TotemId =
  | 'totem_aegis'
  | 'totem_assault'
  | 'totem_marathon'
  | 'totem_edge'
  | 'totem_vulture'
  | 'totem_hemostat'
  | 'totem_sniper'
  | 'totem_storm';

export type BackpackId =
  | 'bp_courier'
  | 'bp_scav'
  | 'bp_lightwing'
  | 'bp_expedition'
  | 'bp_storm';

export interface TotemDef {
  id: TotemId;
  name: string;
  tier: 'Común' | 'Táctico' | 'Reliquia';
  shortTag: string;
  description: string;
  pros: string[];
  cons: string[];
  icon: string;
  price: number;
  armorBonus?: number;
  bleedDurationMult?: number;
  speedMult?: number;
  damageMult?: number;
  moveScatterMult?: number;
  staminaMult?: number;
  dashCostMult?: number;
  dashCooldownMult?: number;
  meleeDamageMult?: number;
  meleeKillHeal?: number;
  maxWeightBonusKg?: number;
  sellValueMult?: number;
  searchSpeedMult?: number;
  fractureImmune?: boolean;
  healSpeedMult?: number;
  outOfCombatRegenPerSec?: number;
  rangeMult?: number;
  farCritBonus?: number;
  stormResistBonus?: number;
  reloadSpeedBonus?: number;
}

export interface BackpackDef {
  id: BackpackId;
  name: string;
  description: string;
  icon: string;
  price: number;
  extraSlots: number;
  maxWeightKg: number;
  speedMult: number;
  dashCostMult: number;
  armorBonus: number;
  stormProtection: number;
}

export interface BlackMarketOffer {
  id: string;
  itemId: string;
  kind: LootKind | 'totem' | 'backpack_gear' | 'blueprint' | 'mod';
  name: string;
  description: string;
  icon: string;
  cashPrice: number;
  barterItemId?: string;
  barterItemLabel?: string;
  barterCount?: number;
  stock: number;
  quality: number;
  payloadKey: string;
}

export type AppPhase =
  | 'boot'
  | 'menu'
  | 'prologue_signal'
  | 'prologue_dock'
  | 'hideout'
  | 'raid'
  | 'paused'
  | 'results'
  | 'error';

export type PrologueStage =
  | 'signal'
  | 'pickup_radio'
  | 'gear_choice'
  | 'ready_to_deploy'
  | 'done';

export type StarterKitId = 'courier_light' | 'service_route';

export type QualityPreset = 'low' | 'medium' | 'high';

export type KeyActionId =
  | 'interact'
  | 'reload'
  | 'dash'
  | 'crouch'
  | 'map'
  | 'inventory'
  | 'journal'
  | 'melee'
  | 'grenade'
  | 'ap_ammo'
  | 'flashlight'
  | 'mark_crate';

export type KeyBindings = Record<KeyActionId, string>;

export type ColorblindMode = 'none' | 'deuteranopia' | 'protanopia' | 'tritanopia';

export type LocaleId = 'es' | 'en';

export interface GameSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  quality: QualityPreset;
  reducedCameraMotion: boolean;
  uiScale: number; // 1 | 1.15 | 1.25
  renderScale: number; // 0.65 | 0.85 | 1.0
  mapMode: 'toggle' | 'hold';
  keyBindings: KeyBindings;
  hudlessMode?: boolean;
  subtitlesEnabled?: boolean;
  difficulty?: DifficultyId;
  autoPauseOnBlur?: boolean;
  colorblindMarkers?: boolean;
  colorblindMode?: ColorblindMode;
  locale?: LocaleId;
}

/** Stable internal weapon keys (preserved for v2 save compatibility). */
export type WeaponKey =
  | 'gun_glick'
  | 'gun_ak47'
  | 'gun_mp155'
  | 'gun_m14'
  | 'gun_rotomartillo'
  | 'gun_aug'
  | 'gun_sv98';

export type WeaponModId =
  | 'silencer'
  | 'holo_scope'
  | 'ext_mag'
  | 'compensator'
  | 'tac_stock'
  | 'heavy_barrel'
  | 'laser_grip'
  | 'thermal_optic';

export interface WeaponModDef {
  id: WeaponModId;
  name: string;
  slotLabel: string;
  description: string;
  statsSummary: string;
  icon: string;
  price: number;
}

export type EnemyArchetype = 'scav' | 'shotgun_scav' | 'melee_scav' | 'merc' | 'storm_guard' | 'boss';

export type BunkerStationId =
  | 'deploy_gate'
  | 'stash'
  | 'xavier_shop'
  | 'workbench'
  | 'atm_perks'
  | 'jeff_quests'
  | 'prologue_radio'
  | 'mara_radio'
  | 'teo_bench'
  | 'braulio_camp'
  | 'lina_corner';

export interface GunStats {
  id: number;
  itemId: string;
  name: string;
  description: string;
  icon: string;
  modelKey: WeaponKey;
  audioType: 'pistol' | 'rifle' | 'shotgun' | 'marksman' | 'smg' | 'sniper';
  automatic: boolean;
  price: number;
  damage: number;
  dmgOverDistance: number;
  shootSpeed: number;
  capacity: number;
  reloadTime: number;
  bulletSpeed: number;
  bulletDistance: number;
  penetrate: number;
  critRate: number;
  critDamageFactor: number;
  armorPiercing: number;
  armorBreak: number;
  shotCount: number;
  shotAngle: number;
  soundRange: number;
  adsTime: number;
  moveSpeedMultiplier: number;
  adsWalkSpeedMultiplier: number;
  defaultScatter: number;
  maxScatter: number;
  scatterGrow: number;
  scatterRecover: number;
  defaultScatterADS: number;
  maxScatterADS: number;
  scatterGrowADS: number;
  scatterRecoverADS: number;
  scatterFactor: number;
  scatterFactorADS: number;
  recoilVMin: number;
  recoilVMax: number;
  recoilHMin: number;
  recoilHMax: number;
  recoilScaleV: number;
  recoilScaleH: number;
  recoilRecover: number;
  silenced?: boolean;
  installedMods?: WeaponModId[];
}

export interface ArmorEquip {
  id: number;
  itemId?: string;
  name: string;
  icon: string;
  slot: 'body' | 'head';
  armorRating: number;
  durability: number;
  maxDurability: number;
  price: number;
  stormProtection?: number;
}

export interface CharacterBaseStats {
  walkSpeed: number;
  runSpeed: number;
  aimTurnSpeed: number;
  turnSpeed: number;
  walkAcc: number;
  runAcc: number;
  maxHealth: number;
  stamina: number;
  staminaDrainRate: number;
  staminaRecoverRate: number;
  staminaRecoverTime: number;
  dashSpeed: number;
  bodyArmor: number;
  headArmor: number;
  gunDamageMultiplier: number;
  gunDistanceMultiplier: number;
  gunShootSpeedMultiplier: number;
  gunCritRateGain: number;
  gunCritDamageGain: number;
  gunScatterMultiplier: number;
  recoilControl: number;
  reloadSpeedGain: number;
  bulletSpeedMultiplier: number;
}

export interface EnemyPresetRaw {
  preset: string;
  clave: string;
  nombre: string;
  jefe: boolean;
  bando: string;
  vida: number;
  exp: number;
  mult_dano: number;
  extra_crit: number;
  vista_dist: number;
  vista_angulo: number;
  reaccion: number;
  oido: number;
  dispersion: number;
  velocidad: number;
  dinero: [number, number];
}

export type LootKind =
  | 'cash'
  | 'ammo'
  | 'ammo_ap'
  | 'ammo_inc'
  | 'ammo_hp'
  | 'medkit'
  | 'medkit_big'
  | 'bandage'
  | 'splint'
  | 'painkiller'
  | 'drink'
  | 'food'
  | 'grenade'
  | 'weapon'
  | 'armor'
  | 'helmet'
  | 'material'
  | 'valuable'
  | 'contraband'
  | 'quest'
  | 'keycard'
  | 'totem'
  | 'backpack_gear'
  | 'blueprint'
  | 'injector_heal'
  | 'injector_armor'
  | 'injector_stamina'
  | 'injector_storm';

export interface LootItem {
  uid: string;
  /** Stable canonical item identifier unaffected by renames/translations */
  itemId: string;
  /** Legacy numeric ID for migration compatibility */
  id: number;
  name: string;
  description: string;
  icon: string;
  value: number;
  weight: number;
  quality: number;
  kind: LootKind;
  amount: number;
  weaponKey?: WeaponKey;
  armorRating?: number;
  durability?: number;
  stormProtection?: number;
  totemId?: TotemId;
  backpackId?: BackpackId;
  blueprintId?: string;
  foundInRaid?: boolean;
  isQuestItem?: boolean;
  questKey?: string;
  /** Pinned items are protected from bulk-sell actions */
  pinned?: boolean;
}

export type ContainerType = 'chest' | 'bluebox' | 'medbox' | 'bossbox' | 'bag' | 'archive';

export interface LootContainer {
  id: string;
  label: string;
  type: ContainerType;
  position: THREE.Vector3;
  mesh: THREE.Object3D;
  halo: THREE.Mesh;
  items: LootItem[];
  opened: boolean;
  searchDuration: number;
  noteText?: string;
  marked?: boolean;
}

export interface ObstacleBox {
  id?: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  blocksBullets: boolean;
  colorHint?: string;
  /** Optional dynamic flag so gates/hoist walls can open cleanly */
  active?: boolean;
  /** Optional occlusion fade mesh ref */
  fadeMesh?: THREE.Mesh;
}

export interface PoiZone {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  danger: 'safe' | 'low' | 'medium' | 'high' | 'boss';
}

export interface ExtractionPoint {
  id: string;
  name: string;
  center: THREE.Vector3;
  radius: number;
  requiredSeconds: number;
}

export interface ShortcutBeacon {
  id: string;
  label: string;
  position: THREE.Vector3;
  activated: boolean;
  targetExtractionId: string;
  reducedSeconds: number;
  alertRadius: number;
  mesh?: THREE.Object3D;
  light?: THREE.PointLight;
}

export type QuestStatus = 'active' | 'completed_unclaimed' | 'claimed';

export interface QuestRecord {
  id: string;
  status: QuestStatus;
  progress: number;
  target: number;
  completedAt?: string;
  claimedAt?: string;
  attemptId?: string;
  bonusFailed?: boolean;
  routeUsed?: string;
}

export interface QuestObjective {
  id: string;
  title: string;
  description: string;
  current: number;
  target: number;
  completed: boolean;
  claimed: boolean;
  status: QuestStatus;
  rewardExp: number;
  rewardCash: number;
  repeatable?: boolean;
  attemptId?: string;
  targetPos?: { x: number; z: number };
  bonusText?: string;
  bonusFailed?: boolean;
}

export interface JournalEntry {
  id: string;
  tag: 'OBJETIVO' | 'DESTINO' | 'PISTA' | 'OPCIONAL';
  title: string;
  body: string;
  done?: boolean;
}

export type RewardChoiceOptionId = 'medkit_pack' | 'armor_service' | 'backpack_upgrade';

export interface GraffitiMark {
  surfaceId: string;
  label: string;
  text: string;
  updatedAt: string;
}

export interface BajamarWorldPersistentState {
  exteriorLadderUnlocked: boolean;
  archiveWindowBroken: boolean;
  annexDoorBreached: boolean;
  outpostState: OutpostState;
  outpostTransitionApplied: boolean;
  graffitiMarks: GraffitiMark[];
  discoveredNoteIds: string[];
  linaEscortOutcome: EscortOutcome;
  teoPhotoStage: 'available' | 'accepted' | 'secured' | 'delivered';
  braulioStage: BraulioStage;
  braulioWarningRaidsRemaining: number;
}

export interface PlayerLifetimeStats {
  weaponKills: Partial<Record<WeaponKey, number>>;
  lastWeaponUsed?: WeaponKey;
  lastRouteTag?: string;
  lastOutcome?: 'extracted' | 'dead' | 'abandoned' | 'interrupted';
  lastDeathArea?: string;
  lastCommentId?: string;
  raidsSinceComment: number;
  stealthExtracts?: number;
}

export interface ChallengeRecordEntry {
  bestSec: number;
  achievedAt: string;
  rulesetLabel: string;
  code?: string;
}

export interface ChallengeRecordsState {
  personalBests: Record<string, ChallengeRecordEntry>;
  weeklyCompletedKeys: string[];
  dailyCompletedDates: string[];
}

export interface RaidRuleset {
  mode: 'campaign' | 'daily' | 'weekly' | 'custom_code';
  sectorId: SectorId;
  doorConfig: DoorConfigId;
  timeOfDay: TimeOfDayId;
  modifiers: ChallengeModifierId[];
  seed: number;
  seedLabel: string;
  rulesVersion: number;
  code?: string;
  timedEvacuation: boolean;
  difficulty?: DifficultyId;
}

export interface PreDeployRumor {
  id: string;
  source: string;
  confidence: 'alta' | 'media' | 'dudosa';
  text: string;
  isTrue: boolean;
  effectKind: 'annex_open' | 'calm_patrol' | 'stash_bonus' | 'low_tide_window';
  falseExplanation: string;
}

export interface PlaystyleTitle {
  id: string;
  label: string;
  reason: string;
}

export interface RaidPostcardData {
  sectorName: string;
  dateLabel: string;
  durationSec: number;
  outcome: 'extracted' | 'dead' | 'abandoned' | 'interrupted';
  routePoints: [number, number][];
  arenaHalfSize: number;
  quote: string;
  titles: PlaystyleTitle[];
  rulesetLabel: string;
}

export interface CampaignState {
  // Level 2: La Cinta del Turno de Noche
  l2Stage: Level2Stage;
  bajamarUnlocked: boolean;
  askedSignatureClue: boolean;
  deferredOffer: boolean;
  l2RewardClaimed: boolean;
  l2StealthBonusFailed: boolean;
  optionalPartsSecured: boolean;
  teoBenchUpgraded: boolean;
  deathsWithTape: number;
  bajamarAttempts: number;
  selectedSector: SectorId;

  // Mission 3: «Fuera de servicio»
  oosStage: OutOfServiceStage;
  oosDeferredOffer: boolean;
  oosAskedDetails: boolean;
  oosCabinConsoleFaultSeen: boolean;
  oosRewardClaimed: boolean;
  oosPendingRewardChoice: boolean;
  oosRewardChoicePicked?: RewardChoiceOptionId;
  oosDuplicatePiecePending?: boolean;
  frequencyRecipient: FrequencyRecipient | null;
  nextBajamarConfig: BajamarConfigId;

  // Small data-driven test mission («Prueba de Baliza Norte»)
  testMissionState: 'available' | 'done_unclaimed' | 'claimed';

  // Environmental/refuge narrative memory (prevents repeat triggers on walk/reload)
  lastOutcomeReactionId?: string;
  linaSupplyClaimedThisCycle?: boolean;

  // Persistent sector consequences & secondary arcs (Ideas 4-8, 12, 18, 20)
  worldState: BajamarWorldPersistentState;

  // Chapter 3 & 4: El Polígono de la Sal y Gestoría Central (Sector 03)
  poligonoUnlocked?: boolean;
  poligonoStage?: PoligonoStage;
  corsaGloveboxOpened?: boolean;
  corsaKeySecured?: boolean;
  minersSabotaged?: boolean;
  payrollExtracted?: boolean;
  rodrigoBossDefeated?: boolean;
  coffeeMachineInstalled?: boolean;
  coffeeTonicReady?: boolean;
  gestorSealApplied?: boolean;
  /** Tracks concrete base upgrades & mission trophies delivered (for bunker props & perks). */
  deliveredTrophies?: string[];

  // Chapter 4 / Endgame: Laboratorio J · Núcleo de Tormenta (Sector 04)
  jlabUnlocked?: boolean;
  jlabStage?: JLabStage;
  jlabKeycardSecured?: boolean;
  stormCoreDestroyed?: boolean;
  kokoBossDefeated?: boolean;
  endingReached?: boolean;
  baseUpgrades?: BaseUpgrades;

  journal: JournalEntry[];
}

export interface DamagePopEvent {
  worldPos: THREE.Vector3;
  amount: number;
  isCrit: boolean;
  isFalloff: boolean;
  isArmorMitigated?: boolean;
  targetTeam: Team;
}

export interface RaidStats {
  elapsedSec: number;
  kills: number;
  bossKilled: boolean;
  containersOpened: number;
  exp: number;
  lootValue: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  questRewardCash: number;
  questRewardExp: number;
  recoveredGate4Log: boolean;
  beaconActivated: boolean;
  alarmTriggered: boolean;
  oosDataKind?: 'exterior' | 'cabin' | null;
  testBuoyChecked?: boolean;
  damageTaken?: number;
  spottedCount?: number;
  decoyUsed?: boolean;
  binocMarks?: number;
  swamCanal?: boolean;
  vaultsPerformed?: number;
  portableLadderUsed?: boolean;
  droppedBackpackCount?: number;
  backpackWeightAtExtract?: number;
  meleeKills?: number;
  windowBrokenThisRaid?: boolean;
  routeTag?: string;
  corsaGloveboxLooted?: boolean;
  substationCut?: boolean;
  minersDestroyed?: number;
  payrollSecured?: boolean;
  stampVerified?: boolean;
  coffeeSecured?: boolean;
  poligonoBossKilled?: boolean;
  jlabKeycardSecured?: boolean;
  stormPylonsDisabled?: number;
  stormCoreDestroyed?: boolean;
  kokoBossKilled?: boolean;
  injectorsUsed?: number;
  ammoSpecialShots?: number;
  contrabandSecured?: number;
  secondaryEventCompleted?: boolean;
  fractureRecovered?: boolean;
  burnKills?: number;
}

export interface SoundPing {
  x: number;
  z: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface PerkLevels {
  vitality: number; // +20 Max HP per level (0..3)
  reload: number; // +15% Reload speed per level (0..3)
  stamina: number; // +25 Max Stamina per level (0..3)
  firepower: number; // +10% Gun damage per level (0..3)
  backpack: number; // +4 Backpack slots per level (0..2)
}

export interface RadioLogEntry {
  id: string;
  sender: string;
  role: string;
  text: string;
  timestamp: string;
}

export interface RaidHistoryEntry {
  raidId: string;
  sectorId: SectorId;
  sectorName: string;
  timestamp: string;
  outcome: 'extracted' | 'dead' | 'abandoned' | 'interrupted';
  durationSec: number;
  kills: number;
  cashDelta: number;
  summary: string;
}

export interface QuickbarBinding {
  slot: 3 | 4 | 5;
  itemId: string;
  label: string;
}

export interface ActiveRaidSnapshot {
  raidId: string;
  startedAt: string;
  sectorId: SectorId;
  sectorName: string;
  bajamarConfig?: BajamarConfigId;
  baseRubles: number;
  baseOwnedWeapons: WeaponKey[];
  baseEquippedSlots: [WeaponKey, WeaponKey];
  baseBodyArmor: ArmorEquip | null;
  baseHeadArmor: ArmorEquip | null;
  baseApAmmoRounds: number;
  safeBox: LootItem[];
  broughtBackpackUids: string[];
  settled: boolean;
  isChallengeRun?: boolean;
  ruleset?: RaidRuleset;
}

export interface RaidSettlementReport {
  raidId: string;
  outcome: 'extracted' | 'dead' | 'abandoned' | 'interrupted';
  sectorId: SectorId;
  sectorName: string;
  elapsedSec: number;
  kills: number;
  bossKilled: boolean;
  containersOpened: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  combatExpGranted: number;
  pendingQuestExp: number;
  pendingQuestCash: number;
  pendingQuestTitles: string[];
  cashBanked: number;
  cashLost: number;
  keptItems: LootItem[];
  safeBoxItems: LootItem[];
  lostItems: LootItem[];
  droppedBackpackLostItems?: LootItem[];
  unlockedWeapons: string[];
  emergencyKitGranted: boolean;
  recoveredGate4Log: boolean;
  beaconActivated: boolean;
  extraNote?: string;
  isChallengeRun?: boolean;
  ruleset?: RaidRuleset;
  titles?: PlaystyleTitle[];
  personalBestBeaten?: boolean;
  previousBestSec?: number;
  postcard?: RaidPostcardData;
  bitcoinYield?: number;
  deathCoachTips?: string[];
  difficultyId?: DifficultyId;
}

export interface PlayerProfile {
  schemaVersion: number;
  revision: number;
  updatedAt: string;
  lastModifiedByTab?: string;
  chapter: number;
  lastSafePoint: string;
  prologueStage: PrologueStage;
  prologueCompleted: boolean;
  hasServiceRadio: boolean;
  starterKitGranted: boolean;
  chosenStarterKit?: StarterKitId;
  gate4TapePlayed: boolean;
  tutorialFlags: Record<string, boolean>;
  radioLog: RadioLogEntry[];
  rubles: number;
  totalExp: number;
  level: number;
  raidsCompleted: number;
  raidsAttempted: number;
  totalKills: number;
  bossKills: number;
  ownedWeapons: WeaponKey[];
  equippedSlots: [WeaponKey, WeaponKey];
  ownedMods: WeaponModId[];
  equippedMods: Partial<Record<WeaponKey, WeaponModId[]>>;
  bodyArmor: ArmorEquip | null;
  headArmor: ArmorEquip | null;
  apAmmoRounds: number;
  ammoType?: AmmoTypeId;
  ammoReserves?: { inc: number; hp: number };
  equippedTotems?: TotemId[];
  ownedTotems?: TotemId[];
  equippedBackpackId?: BackpackId;
  ownedBackpackIds?: BackpackId[];
  unlockedBlueprints?: string[];
  blackMarketOffers?: BlackMarketOffer[];
  blackMarketRefreshKey?: string;
  showcaseMilestones?: string[];
  backpack: LootItem[];
  safeBox: LootItem[];
  stash: LootItem[];
  perks: PerkLevels;
  claimedQuests: string[];
  questStates: Record<string, QuestRecord>;
  contractCounter: number;
  activeContractId: string | null;
  activeRaid: ActiveRaidSnapshot | null;
  campaign: CampaignState;
  stats: PlayerLifetimeStats;
  challenges: ChallengeRecordsState;
  raidHistory: RaidHistoryEntry[];
  quickbarBindings: QuickbarBinding[];
  /** Legacy flag retained only for reading v2 saves */
  raidInProgress?: boolean;
}

export type SaveUiState = 'idle' | 'saving' | 'saved' | 'error';

export type SurfaceType = 'concrete' | 'metal' | 'water' | 'dirt';
