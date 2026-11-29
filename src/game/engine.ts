import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { AssetLibrary } from '../core/assets';
import type { DuckovAudio } from '../core/audio';
import {
  aggregateBuildModifiers,
  BACKPACK_CATALOG,
  BLUEPRINT_CATALOG,
  buildDeathCoachTips,
  getDifficultyTuning,
  SPECIAL_AMMO_SPECS,
  TOTEM_CATALOG,
} from '../data/buildSystem';
import {
  ensureBlackMarketOffers,
  grantBlackMarketOffer,
} from '../data/economySystem';
import {
  buildXavierDialogue,
  FIELD_NOTES,
  getSecondaryEventForSector,
  pickSectorInterceptedRadio,
} from '../data/narrativeExpansion';
import {
  buildLinaRaidDialogue,
  createAntennaDataItem,
  createBraulioFuseItem,
  createCoffeeMachineItem,
  createNightTapeItem,
  createPayrollHddItem,
  createTeoPartsItem,
  createTeoPhotoItem,
  getActiveBunkerObjectiveText,
  getBajamarConfigLabel,
  getBunkerShopDiscountRate,
  getExtractionDurationMultiplier,
  getRefugeRoutine,
  markTrophyDelivered,
  SECTORS,
  syncCampaignJournal,
} from '../data/campaign';
import {
  createCampaignRuleset,
  createDeterministicRng,
  hashString32,
  evaluatePlaystyleTitles,
  getGameDateKey,
  TIME_OF_DAY_META,
} from '../data/rulesets';
import {
  cloneArmor,
  createCorsaKeyItem,
  createInjectorItem,
  createJlabRedKeycardItem,
  createStormCoreItem,
  getDismantleYield,
  makeLootItem,
  rollEnemyLoot,
  WEAPON_MOD_CATALOG,
  WORKBENCH_RECIPES,
  type GameDatabase,
} from '../data/catalog';
import { applyLocaleToDocument } from '../data/localization';
import { PROLOGUE_INTRO_SCRIPT, RADIO_DISPATCHES } from '../data/lore';
import { getMissionById } from '../data/missionDefs';
import {
  applySkipPrologue,
  applyStarterKitOnce,
  beginRaidSnapshot,
  computeLevelFromExp,
  createNewGameProfile,
  exportProfileJson,
  getBackpackCapacity,
  inspectImportedProfileJson,
  inspectSave,
  recoverBackupProfile,
  replaceProfileWithNew,
  resolveInterruptedRaid,
  SAFEBOX_CAPACITY,
  saveProfile,
  setActiveProfileSlot,
  settleRaidOutcome,
  STASH_CAPACITY,
} from '../data/profile';
import {
  formatKeyCodeLabel,
  loadSettings,
  saveSettings,
} from '../data/settings';
import type { HudController } from '../ui/hud';
import type { GridContext, InventoryActionCallbacks, InventoryZone } from '../ui/inventoryUI';
import { MinimapRenderer } from '../ui/minimap';
import { BajamarWorld } from './bajamarWorld';
import { BUNKER_SPAWN_POS, BunkerWorld } from './bunker';
import { BunkerService } from './bunkerService';
import { CombatExtrasSystem, type ExplosionEvent } from './combatExtras';
import { EnemyDuck } from './enemy';
import { EscortSurvivor } from './escort';
import { GamepadPoller } from './gamepad';
import { LightBudget } from './lightBudget';
import { RaidNavGrid } from './navGrid';
import { OcclusionSystem } from './occlusionSystem';
import { PlayerDuck } from './player';
import { ProjectileSystem } from './projectile';
import { TouchControls, type TouchAction } from './touchControls';
import { claimQuestWithMara, ensureProfileQuests, getDisplayQuestsForProfile, QuestTracker } from './quests';
import { RaidDirector, type RaidDirectorEventOutput } from './raidDirector';
import type {
  AmmoTypeId,
  AppPhase,
  ArmorEquip,
  BackpackId,
  BajamarConfigId,
  BajamarPowerMode,
  BunkerStationId,
  CampaignState,
  DamagePopEvent,
  EnemyArchetype,
  GameMode,
  GameSettings,
  KeyActionId,
  LootContainer,
  LootItem,
  PerkLevels,
  PlayerProfile,
  PreDeployRumor,
  QuestObjective,
  RaidPostcardData,
  RaidRuleset,
  RaidStats,
  SectorId,
  SoundPing,
  StarterKitId,
  TotemId,
  WeaponKey,
  WeaponModId,
} from './types';
import { validateSectorAndMissions, type ValidationIssue } from './validator';
import { VfxSystem } from './vfx';
import { GameWorld } from './world';
import { PoligonoWorld } from './poligonoWorld';
import { JLabWorld } from './jlabWorld';
import type { IRaidWorld, WorldInteractable } from './worldTypes';

/** Lowest automatic resolution multiplier applied on top of the user's 3D resolution setting. */
const DYN_RES_MIN = 0.6;

export class DuckovEngine {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private supportsHdr: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private viewport: DOMRect;
  private touch: TouchControls;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private phase: AppPhase = 'menu';
  private mode: GameMode = 'bunker';
  private activeSector: SectorId = 'zona_cero';
  private settings: GameSettings;
  private tabId = `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  private sessionOnlyMode = false;
  private pendingImportProfile: PlayerProfile | null = null;
  private dirtySavePending = false;
  private recentErrors: string[] = [];

  // Dev & Testing state (Sections 4, 7 & Polish #56-#60)
  private devForceConfig: BajamarConfigId | 'auto' = 'auto';
  private devCabinConsoleFaulty = false;
  private lastValidationIssues: ValidationIssue[] = [];
  private telemetry = {
    bootMs: 0,
    firstFrameMs: 0,
    peakFrameMs: 0,
    lastFrameMs: 0,
    rendersSkippedIdle: 0,
    dynResScale: 1,
    msaaSamples: 0,
  };

  // Dynamic resolution state (see updateDynamicResolution)
  private dynResScale = 1;
  private dynResSamples: number[] = [];
  private dynResLastFrameAt = 0;
  private dynResWindowStart = 0;
  private dynResGoodWindows = 0;
  private dynResFailedScale = Infinity;
  private dynResFailedAt = -Infinity;
  private dynResHoldMs = 20000;

  // Worlds
  private bunkerWorld: BunkerWorld;
  private zonaCeroWorld: GameWorld;
  private bajamarWorld: BajamarWorld;
  private poligonoWorld: PoligonoWorld;
  private jlabWorld: JLabWorld;
  private raidWorld: IRaidWorld;
  private activeWorldRoot: THREE.Group | null = null;
  private player: PlayerDuck;
  private vfx: VfxSystem;
  private extras: CombatExtrasSystem;
  private projectiles: ProjectileSystem;
  private quests = new QuestTracker();
  private minimap = new MinimapRenderer();
  private profile: PlayerProfile;

  // Entities & Raid live state (raidBackpack/raidSafeBox keep live raid items isolated until settlement!)
  private enemies: EnemyDuck[] = [];
  private bossRef: EnemyDuck | null = null;
  private containers: LootContainer[] = [];
  private activeLootContainer: LootContainer | null = null;
  private raidBackpack: LootItem[] = [];
  private raidSafeBox: LootItem[] = [];
  private soundPings: SoundPing[] = [];
  private triggeredDispatches = new Set<string>();
  private muzzleLight: THREE.PointLight;
  private muzzleFlashTimer = 0;
  private safeBoxPulseTimer = 0;

  // Camera
  private readonly raidCamOffset = new THREE.Vector3(0, 19.8, 14.6);
  private readonly bunkerCamOffset = new THREE.Vector3(0, 14.5, 11.5);
  private cameraFocus = new THREE.Vector3();
  public cameraKick = new THREE.Vector3();
  private cameraShake = 0;
  private defaultFov = 35;
  private adsFov = 28;

  // Input state
  private keys = new Set<string>();
  private pointerNdc = new THREE.Vector2(0, 0);
  private touchAimPoint = new THREE.Vector3();
  private pointerScreen = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private fireBufferTimer = 0;
  private dashBufferTimer = 0;
  private pendingReload = false;
  private pendingInteract = false;
  private pendingMelee = false;
  private crouchToggled = false;
  private aimingGrenade = false;
  private mapHoldActive = false;
  private hitstopTimer = 0;
  private evacBeepAccum = 0;
  private abortController = new AbortController();

  // Practice Corner saved state (Polish #11)
  private inPracticeBay = false;
  private savedPracticeAmmo: [number, number, number, number] | null = null;

  // Safe position recovery (Polish #44)
  private lastSafePos = new THREE.Vector3();

  // Prologue state
  private signalBeatIndex = 0;

  // Scratch vectors
  private _projVec = new THREE.Vector3();
  private _lookAhead = new THREE.Vector3();
  private _desiredFocus = new THREE.Vector3();
  private _yAxis = new THREE.Vector3(0, 1, 0);
  private _playerForward = new THREE.Vector3();
  private _playerEye = new THREE.Vector3();
  private _enemyEye = new THREE.Vector3();
  private _toEnemy = new THREE.Vector3();
  private _shotDir = new THREE.Vector3();
  private _laserDir = new THREE.Vector3();
  private _laserEnd = new THREE.Vector3();
  private _stationPos = new THREE.Vector3();
  private _camToPlayer = new THREE.Vector3();

  // Aiming
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
  private aimWorldPoint = new THREE.Vector3(0, 0.9, 0);
  private aimShotPoint = new THREE.Vector3(0, 0.9, 0);
  private aimingEnemyHead = false;
  private aimHeadTarget: EnemyDuck | null = null;
  private aimAssistTarget: EnemyDuck | null = null;

  // Focused interaction target (Polish #45)
  private focusedInteractable: WorldInteractable | null = null;
  private focusedContainer: LootContainer | null = null;

  // Raid loop state
  private raidEnded = false;
  private extractTimer = 0;
  private wasInExtraction = false;
  private hasTapeInCurrentRaid = false;
  private hasPartsInCurrentRaid = false;
  private hasTeoPhotoInCurrentRaid = false;
  private hasBraulioFuseInCurrentRaid = false;
  private minersDestroyedInCurrentRaid = 0;
  private hasCorsaKeyInCurrentRaid = false;
  private hasPayrollInCurrentRaid = false;
  private hasCoffeeInCurrentRaid = false;
  private hasRodrigoSealInCurrentRaid = false;
  private hasJlabKeycardInCurrentRaid = false;
  private hasStormCoreInCurrentRaid = false;
  private hasKokoDriveInCurrentRaid = false;
  private stormDamageAccum = 0;
  private stormWarningSent = false;
  private stormBossMusicActive = false;
  public coffeeTonicBuffActive = false;
  private loadingTransitionToken = 0;
  /** Real point lights shared by all raid maps (see LightBudget). */
  private lightBudget: LightBudget;
  private bunkerService!: BunkerService;
  private raidDirector = new RaidDirector();
  private navGrid: RaidNavGrid | null = null;
  private navRefreshAccum = 0;
  private occlusion = new OcclusionSystem();
  private gamepad = new GamepadPoller();
  private nearbyBossDuringCombat = false;
  private secondaryEventDone = false;
  private gamepadConnectedToastShown = false;
  /** While true, shaders for the new location compile in the background and frames aren't rendered. */
  private shaderWarmupPending = false;
  private shaderWarmupToken = 0;
  private oosDataInCurrentRaid: 'exterior' | 'cabin' | null = null;
  private oosHighlightInteractableId: string | null = null;
  private paJokePlayed = false;
  private currentPoiId = 'spawn';
  private currentPoiName = 'Patio de Bombas · Entrada';
  private raidStats: RaidStats = this.createEmptyStats();

  // Tandas 1-4 runtime raid state
  private activeRuleset: RaidRuleset = createCampaignRuleset('zona_cero');
  private activeRumor: PreDeployRumor | null = null;
  private droppedBackpack: {
    items: LootItem[];
    pos: THREE.Vector3;
    mesh: THREE.Group;
    interactable: WorldInteractable;
  } | null = null;
  private extractWithoutBackpackConfirmed = false;
  private extractNoBagPrompted = false;
  private escortSurvivor: EscortSurvivor | null = null;
  private linaInteractable: WorldInteractable | null = null;
  private linaDeferredBefore = false;
  private isBinoculars = false;
  private decoyCharges = 2;
  private portableLadderCharges = 1;
  private enemyRadioShiftDone = false;
  private enemyRadioShiftAt = 35;
  private lastInterceptedRadio = '';
  private outpostGuardsTotal = 0;
  private outpostGuardsKilled = 0;
  private routeTrail: [number, number][] = [];
  private routeSampleTimer = 0;
  private clock = new THREE.Clock();
  private manualTestTime = false;
  private rafId = 0;
  private frameCounter = 0;
  private contextLost = false;
  private fullscreenChanging = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private db: GameDatabase,
    private assets: AssetLibrary,
    private audio: DuckovAudio,
    private hud: HudController,
    context: WebGL2RenderingContext
  ) {
    const bootT0 = performance.now();
    this.settings = loadSettings();
    this.profile = createNewGameProfile();

    // No canvas MSAA: every frame goes through the EffectComposer, whose render targets ignore it.
    // Anti-aliasing is done with MSAA on the composer targets instead (see applyPixelRatio).
    this.viewport = canvas.getBoundingClientRect();
    this.touch = new TouchControls(document.getElementById('touch-controls')!, (action) => this.handleTouchAction(action), this.abortController.signal);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: false,
      powerPreference: 'default',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.assets.maxAnisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x131716);
    this.scene.fog = new THREE.FogExp2(0x131716, 0.008);

    this.supportsHdr = this.renderer.extensions.has('EXT_color_buffer_float') || this.renderer.extensions.has('EXT_color_buffer_half_float');
    if (this.supportsHdr) this.buildEnvironmentMap();

    this.camera = new THREE.PerspectiveCamera(
      this.defaultFov,
      Math.max(1, this.viewport.width) / Math.max(1, this.viewport.height),
      0.5,
      200
    );

    this.composer = new EffectComposer(this.renderer, this.supportsHdr ? undefined : new THREE.WebGLRenderTarget(1, 1));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.viewport.width, this.viewport.height),
      0.28,
      0.26,
      1.08
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.setupLighting();

    this.bunkerWorld = new BunkerWorld(this.assets);
    this.zonaCeroWorld = new GameWorld(this.assets);
    this.bajamarWorld = new BajamarWorld(this.assets);
    this.poligonoWorld = new PoligonoWorld(this.assets);
    this.jlabWorld = new JLabWorld(this.assets);
    this.raidWorld = this.zonaCeroWorld;

    this.setActiveWorldRoot(this.bunkerWorld.root);
    this.lightBudget = new LightBudget(this.scene, 6);
    for (const world of [this.zonaCeroWorld, this.bajamarWorld, this.poligonoWorld, this.jlabWorld]) {
      world.root.visible = false;
      this.lightBudget.register(world.root);
    }

    // Bajamar tide audio & radio alerts (Section 3)
    this.bajamarWorld.onTideWarning = () => {
      this.audio.playTideSiren();
      const extraMargin = this.campaign.frequencyRecipient === 'teo' ? ' (Aviso temprano de Teo)' : '';
      this.hud.showRadioDispatch(
        {
          id: 'bajamar-tide-warn',
          sender: 'SIRENA DE MAREA · BAJAMAR',
          role: `Canal Bajo${extraMargin}`,
          text:
            this.bajamarWorld.getPowerMode() === 'pump'
              ? 'La marea empieza a empujar, pero la Bomba del canal mantiene seco el paso bajo.'
              : '¡Sirena de marea! El canal bajo se inundará en breve. Sube por las escaleras laterales o activa la Bomba en el cuadro.',
        },
        7200,
        true
      );
      this.hud.pushToast('🌊 Sirena de marea: busca escalera o activa la Bomba del canal');
    };
    this.bajamarWorld.onTideHigh = () => {
      if (this.bajamarWorld.getPowerMode() !== 'pump') {
        this.audio.playTideSiren();
        this.hud.pushToast('🌊 Marea alta: el canal bajo está inundado (usa escaleras o pasarela alta)');
      }
    };

    this.player = new PlayerDuck(
      this.db.characterStats,
      this.db.weaponsByKey,
      this.profile.equippedSlots,
      this.assets,
      this.audio
    );
    this.scene.add(this.player.root);

    this.vfx = new VfxSystem();
    this.scene.add(this.vfx.root);
    this.extras = new CombatExtrasSystem(this.assets, this.audio, this.vfx);
    this.scene.add(this.extras.root);
    this.projectiles = new ProjectileSystem(this.audio, this.vfx);
    this.scene.add(this.projectiles.root);

    this.muzzleLight = new THREE.PointLight(0xffcf70, 0, 10);
    this.scene.add(this.muzzleLight);

    this.bunkerService = new BunkerService({
      get profile() { return selfRef.profile; },
      get campaign() { return selfRef.campaign; },
      get player() { return selfRef.player; },
      db: this.db,
      hud: this.hud,
      audio: this.audio,
      getUpcomingBajamarConfig: () => this.getUpcomingBajamarConfig(),
      persistProfile: (force) => this.persistProfile(force),
      syncBunkerCampaignUI: () => this.syncBunkerCampaignUI(),
      pushToBackpackOrStash: (item) => this.pushToBackpackOrStash(item),
      armorToLootItem: (armor) => this.armorToLootItem(armor),
      triggerRadio: (id) => this.triggerRadio(id),
      setCoffeeTonicBuff: (active) => { this.coffeeTonicBuffActive = active; },
    });
    const selfRef = this;

    // Pre-warm shaders/materials to eliminate first-frame hitches (Polish #48)
    this.applySettings(this.settings, false);
    this.renderer.compile(this.scene, this.camera);
    this.telemetry.bootMs = Math.round(performance.now() - bootT0);

    this.bindEvents();
    this.openMainMenu();
  }

  private get campaign(): CampaignState {
    return this.profile.campaign;
  }

  private get liveBackpack(): LootItem[] {
    return this.mode === 'raid' ? this.raidBackpack : this.profile.backpack;
  }

  private get liveSafeBox(): LootItem[] {
    return this.mode === 'raid' ? this.raidSafeBox : this.profile.safeBox;
  }

  private recordError(msg: string): void {
    this.recentErrors.unshift(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
    if (this.recentErrors.length > 10) this.recentErrors.pop();
  }

  private createEmptyStats(): RaidStats {
    return {
      elapsedSec: 0,
      kills: 0,
      bossKilled: false,
      containersOpened: 0,
      exp: 0,
      lootValue: 0,
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
      questRewardCash: 0,
      questRewardExp: 0,
      recoveredGate4Log: false,
      beaconActivated: false,
      alarmTriggered: false,
      oosDataKind: null,
      testBuoyChecked: false,
    };
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xbcd8f5, 0x263024, 0.52);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe7c2, 1.72);
    this.sunLight.position.set(16, 30, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 75;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  private applySettings(next: GameSettings, persist = true): void {
    // Difficulty is baked into loot value and enemy HP at deploy: switching mid-raid (Furia loot,
    // then Explorador damage/extraction) would be a free exploit, so it stays locked until the raid ends.
    if (this.mode === 'raid' && !this.raidEnded && next.difficulty !== this.settings.difficulty) {
      next = { ...next, difficulty: this.settings.difficulty };
      this.hud.pushToast('La dificultad no se puede cambiar en plena incursión. Cámbiala desde el Andén 6.');
    }
    this.settings = next;
    this.audio.applyVolumes(next.masterVolume, next.sfxVolume, next.musicVolume);
    this.hud.syncSettingsInputs(next);

    if (typeof document !== 'undefined') {
      const cbMode = next.colorblindMode && next.colorblindMode !== 'none' ? next.colorblindMode : 'none';
      document.documentElement.dataset.colorblind = cbMode;
    }
    applyLocaleToDocument(next.locale);
    for (const e of this.enemies) {
      e.colorblindMarkers = next.colorblindMarkers !== false;
    }

    // Polish #47: Independent 3D render resolution scale + quality presets!
    this.applyPixelRatio();
    this.bloomPass.enabled = this.supportsHdr && next.quality === 'high';
    this.renderer.shadowMap.enabled = next.quality !== 'low';
    this.sunLight.castShadow = next.quality !== 'low';

    if (persist) saveSettings(next);
  }

  /** Device pixel ratio for the quality preset × user render scale × automatic dynamic scale. */
  private applyPixelRatio(): void {
    const q = this.settings.quality;
    const width = Math.max(1, Math.round(this.viewport.width));
    const height = Math.max(1, Math.round(this.viewport.height));
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const baseDpr =
      q === 'low' ? 1 : q === 'medium' ? Math.min(window.devicePixelRatio, 1.5) : Math.min(window.devicePixelRatio, 2);
    const userDpr = baseDpr * this.settings.renderScale;
    const pixelBudget = coarsePointer ? 1_500_000 : 4_500_000;
    const maxDpr = Math.min(
      Math.sqrt(pixelBudget / (width * height)),
      this.renderer.capabilities.maxTextureSize / Math.max(width, height)
    );
    const cappedUserDpr = Math.min(userDpr, maxDpr);
    const effectiveDpr = Math.min(maxDpr, Math.max(0.5, cappedUserDpr * this.dynResScale));
    // MSAA 4× when the chosen resolution isn't already supersampled (1080p-class screens). Decided on the
    // user's resolution, not the dynamic one, so dynamic downscaling never switches MSAA on and costs more.
    const msaaSamples = !coarsePointer && q !== 'low' && userDpr < 1.5 && width * height <= 2_300_000 ? 4 : 0;
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      if (rt.samples !== msaaSamples) {
        rt.samples = msaaSamples;
        rt.dispose();
      }
    }
    this.telemetry.msaaSamples = msaaSamples;
    this.renderer.setPixelRatio(effectiveDpr);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(effectiveDpr);
    this.composer.setSize(width, height);
    this.telemetry.dynResScale = this.dynResScale;
  }

  /**
   * Dynamic resolution: fill rate (DPR up to 2× + bloom) is the main GPU cost, so when gameplay frames
   * stay slow the 3D resolution steps down (never below 60 % of the chosen setting) and climbs back
   * once there is headroom. Uses the median frame interval per window so one-off hitches don't count.
   */
  private updateDynamicResolution(now: number, gameplayActive: boolean): void {
    const interval = now - this.dynResLastFrameAt;
    this.dynResLastFrameAt = now;
    if (!gameplayActive) {
      this.dynResSamples.length = 0;
      this.dynResWindowStart = now;
      return;
    }
    if (interval <= 0 || interval > 1000) return;
    this.dynResSamples.push(interval);
    // Let slow devices accumulate enough samples across a longer window.
    if (now - this.dynResWindowStart < 1500 || this.dynResSamples.length < 8) return;
    this.dynResWindowStart = now;
    const sorted = this.dynResSamples.sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    this.dynResSamples = [];

    if (median > 20 && this.dynResScale > DYN_RES_MIN + 1e-3) {
      // Failing again at the same level doubles the wait before retrying it (no endless oscillation)
      const sameLevelAgain = Math.abs(this.dynResScale - this.dynResFailedScale) < 1e-3;
      this.dynResHoldMs = sameLevelAgain ? Math.min(300000, this.dynResHoldMs * 2) : 20000;
      this.dynResFailedScale = this.dynResScale;
      this.dynResFailedAt = now;
      this.dynResScale = Math.max(DYN_RES_MIN, Math.round((this.dynResScale - 0.1) * 10) / 10);
      this.dynResGoodWindows = 0;
      this.applyPixelRatio();
    } else if (median <= 17.5 && this.dynResScale < 1) {
      this.dynResGoodWindows++;
      const next = Math.min(1, Math.round((this.dynResScale + 0.1) * 10) / 10);
      const recentlyFailed = next >= this.dynResFailedScale - 1e-3 && now - this.dynResFailedAt < this.dynResHoldMs;
      if (this.dynResGoodWindows >= 4 && !recentlyFailed) {
        this.dynResScale = next;
        this.dynResGoodWindows = 0;
        this.applyPixelRatio();
      }
    } else {
      this.dynResGoodWindows = 0;
    }
  }

  /** Polish #1: Honest Save Status & safe retry without re-applying the user action! */
  private persistProfile(forceOverwrite = false): boolean {
    if (this.sessionOnlyMode) return true;
    this.hud.setSaveStatus('saving');
    const res = saveProfile(this.profile, {
      expectedRevision: forceOverwrite ? undefined : this.profile.revision,
      forceOverwrite,
      tabId: this.tabId,
    });
    if (res.ok) {
      this.dirtySavePending = false;
      this.hud.setSaveStatus('saved');
      return true;
    }
    this.dirtySavePending = true;
    if (res.reason === 'conflict') {
      this.hud.setSaveStatus('error', 'Conflicto entre pestañas');
      this.hud.openConflictModal();
    } else {
      this.recordError(res.message ?? 'Error al guardar perfil');
      this.hud.setSaveStatus('error', res.message ?? 'Error de escritura');
    }
    return false;
  }

  private retryPendingSave(): void {
    if (!this.dirtySavePending) {
      this.hud.setSaveStatus('saved');
      return;
    }
    // Never force here: if the failure was a tab conflict, the conflict modal must reopen so the
    // player decides explicitly instead of silently clobbering the other tab's newer save.
    const ok = this.persistProfile();
    if (ok) {
      this.hud.pushToast('✓ Guardado completado al reintentar (sin repetir la acción)');
    }
  }

  private setActiveWorldRoot(root: THREE.Group): void {
    if (this.activeWorldRoot === root) return;
    // Three.js updates world matrices for invisible children too.
    if (this.activeWorldRoot) {
      this.activeWorldRoot.visible = false;
      this.scene.remove(this.activeWorldRoot);
    }
    root.visible = true;
    this.scene.add(root);
    this.activeWorldRoot = root;
  }

  private openMainMenu(): void {
    this.phase = 'menu';
    this.mode = 'bunker';
    this.clearHeldInputs();
    this.setActiveWorldRoot(this.bunkerWorld.root);
    this.lightBudget.setEnabled(false);
    this.occlusion.reset();
    this.navGrid = null;
    this.player.applyLocationLighting(true);
    this.cameraFocus.copy(BUNKER_SPAWN_POS);
    this.camera.position.copy(BUNKER_SPAWN_POS).add(this.bunkerCamOffset);
    this.camera.lookAt(BUNKER_SPAWN_POS);

    // Inspect personal save when displaying Main Menu
    setActiveProfileSlot('personal');
    const inspection = inspectSave();
    this.hud.showMainMenu(inspection);
    this.audio.setAmbientMode('menu');
  }

  private startFromProfile(loadedProfile: PlayerProfile): void {
    this.profile = loadedProfile;
    ensureProfileQuests(this.profile);
    syncCampaignJournal(this.profile.campaign);
    this.hud.hideMainMenu();

    // Check interrupted raid ONCE on Continue!
    const interrupted = resolveInterruptedRaid(this.profile);
    if (interrupted) {
      this.persistProfile();
      this.hud.showGameplayHud();
      this.enterBunker(true);
      this.hud.showRaidSettlementModal(interrupted);
      return;
    }

    if (!this.profile.prologueCompleted && this.profile.prologueStage === 'signal') {
      this.startPrologueSignal();
      return;
    }

    this.hud.showGameplayHud();
    this.enterBunker(true);
  }

  private startPrologueSignal(): void {
    this.phase = 'prologue_signal';
    this.signalBeatIndex = 0;
    this.showCurrentSignalBeat();
  }

  private showCurrentSignalBeat(): void {
    const beats = PROLOGUE_INTRO_SCRIPT.beats;
    const beat = beats[this.signalBeatIndex];
    if (!beat) {
      this.finishPrologueSignal();
      return;
    }
    this.hud.showPrologueSignal({
      speaker: beat.speaker,
      channel: beat.channel,
      text: beat.text,
      showTitle: this.signalBeatIndex === beats.length - 1,
      isLast: this.signalBeatIndex === beats.length - 1,
    });
  }

  private finishPrologueSignal(): void {
    this.profile.prologueStage = 'pickup_radio';
    this.profile.lastSafePoint = 'Prólogo · Andén 6';
    this.persistProfile();
    this.hud.hidePrologueSignal();
    this.hud.showGameplayHud();
    this.enterBunker(true);
  }

  private clearHeldInputs(): void {
    this.keys.clear();
    this.touch.reset();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.fireBufferTimer = 0;
    this.dashBufferTimer = 0;
    this.pendingReload = false;
    this.pendingInteract = false;
    this.pendingMelee = false;
    this.aimingGrenade = false;
    this.player.clearBufferedReload();
    this.player.activeWeapon.clearFireInput();
    // Polish #35: Reset held map cleanly on blur/modal
    if (this.mapHoldActive && this.settings.mapMode === 'hold') {
      this.mapHoldActive = false;
      this.hud.setFullMapOpen(false);
    }
  }

  private isKeyFor(action: KeyActionId, code: string): boolean {
    return this.settings.keyBindings[action] === code;
  }

  private toggleCrouch(): void {
    this.crouchToggled = !this.crouchToggled;
    this.touch.setPressed('crouch', this.crouchToggled);
    this.hud.pushToast(this.crouchToggled ? 'Sigilo activado (-38% dispersión)' : 'Postura normal');
  }

  private toggleCrateMarker(): void {
    const container = this.focusedContainer;
    if (!container) return;
    container.marked = !container.marked;
    this.audio.play('ui_confirm', 0.4, 0.06);
    this.hud.pushToast(`${container.marked ? '★ Cajón marcado en mapa' : 'Marca quitada'}: ${container.label}`);
  }

  private handleTouchAction(action: TouchAction): void {
    if (this.hud.isAnyModalOpen() || this.raidEnded) return;
    this.audio.unlock();
    switch (action) {
      case 'interact': this.pendingInteract = true; break;
      case 'reload': this.pendingReload = true; break;
      case 'dash': this.dashBufferTimer = 0.14; break;
      case 'crouch': this.toggleCrouch(); break;
      case 'melee': this.pendingMelee = true; break;
      case 'flashlight': this.hud.pushToast(this.player.toggleFlashlight() ? 'Linterna encendida' : 'Linterna apagada'); break;
      case 'mark': this.toggleCrateMarker(); break;
    }
  }

  private setAimPointer(x: number, y: number): void {
    this.pointerScreen.x = x;
    this.pointerScreen.y = y;
    this.pointerNdc.set(
      ((x - this.viewport.left) / Math.max(1, this.viewport.width)) * 2 - 1,
      1 - ((y - this.viewport.top) / Math.max(1, this.viewport.height)) * 2
    );
  }

  private fitVerticalFov(fov: number): number {
    const scale = Math.max(1, 0.82 / this.camera.aspect);
    return Math.min(74, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * scale)));
  }

  private triggerRadio(key: string): void {
    if (this.triggeredDispatches.has(key)) return;
    const dispatch = RADIO_DISPATCHES[key];
    if (!dispatch) return;
    this.triggeredDispatches.add(key);
    this.hud.showRadioDispatch(dispatch);
    this.profile.radioLog.push({
      id: `${dispatch.id}-${Date.now()}`,
      sender: dispatch.sender,
      role: dispatch.role,
      text: dispatch.text,
      timestamp: new Date().toISOString(),
    });
    if (this.profile.radioLog.length > 40) this.profile.radioLog.shift();
  }

  private buildGridContext(): GridContext {
    // Live getters: station modals re-render with this same object after actions
    // (choosing a starter kit, crafting, buying), so it must never hold stale snapshots.
    const engine = this;
    return {
      inBunker: this.mode === 'bunker',
      profile: this.profile,
      get backpack() {
        return engine.liveBackpack;
      },
      get safeBox() {
        return engine.liveSafeBox;
      },
      get slots(): GridContext['slots'] {
        return [engine.player.weapons[0].stats, engine.player.weapons[1].stats];
      },
      get bodyArmor() {
        return engine.player.bodyArmor;
      },
      get headArmor() {
        return engine.player.headArmor;
      },
      get apAmmoRounds() {
        return engine.player.apAmmoRounds;
      },
      get container() {
        return engine.activeLootContainer;
      },
      db: this.db,
      quests: this.mode === 'raid' ? this.quests.objectives : getDisplayQuestsForProfile(this.profile),
      safeBoxPulse: this.safeBoxPulseTimer > 0,
      get currentDifficulty() {
        return engine.settings.difficulty ?? 'estandar';
      },
    };
  }

  private getInventoryCallbacks(): InventoryActionCallbacks {
    return {
      onUseItem: (zone, uid) => this.handleUseInventoryItem(zone, uid),
      onEquipItem: (zone, uid) => this.handleEquipInventoryItem(zone, uid),
      onMoveItem: (from, to, uid) => this.handleMoveInventoryItem(from, to, uid),
      onTogglePinItem: (zone, uid) => this.handleTogglePinItem(zone, uid),
      onSplitStack: (zone, uid, amt) => this.handleSplitStack(zone, uid, amt),
      onMergeStacks: (zone, itemId) => this.handleMergeStacks(zone, itemId),
      onAssignQuickbar: (slot, item) => this.handleAssignQuickbar(slot, item),
      onSellItem: (zone, uid) => this.handleSellItem(zone, uid),
      onSellAllValuables: () => this.handleSellAllValuables(),
      onDropItem: (zone, uid) => this.handleDropItem(zone, uid),
      onLootAll: () => this.handleLootAllFromContainer(),
      onToggleMarkContainer: () => this.handleToggleMarkActiveContainer(),
      onEquipRecoveryKit: () => this.handleEquipRecoveryKit(),
      onBuyWeapon: (key) => this.handleBuyWeapon(key),
      onEquipOwnedWeapon: (key, slot) => this.handleEquipOwnedWeapon(key, slot),
      onBuyArmor: (id) => this.handleBuyArmor(id),
      onBuyItem: (kind) => this.handleBuySupplyItem(kind),
      onDismantleItem: (zone, uid) => this.handleDismantleItem(zone, uid),
      onUpgradeBase: (kind) => this.handleUpgradeBase(kind),
      onToggleTotem: (tid) => this.handleToggleTotem(tid),
      onEquipBackpack: (bpId) => this.handleEquipBackpackId(bpId),
      onBuyBlackMarketOffer: (offerId, useBarter) => this.handleBuyBlackMarketOffer(offerId, useBarter),
      onTalkXavier: () => this.openXavierDialogue(),
      onSelectDifficulty: (diff) => this.applySettings({ ...this.settings, difficulty: diff }),
      onBuyMod: (modId) => this.handleBuyMod(modId),
      onToggleWeaponMod: (weaponKey, modId) => this.handleToggleWeaponMod(weaponKey, modId),
      onRepairArmor: () => this.handleRepairArmor(),
      onCraftRecipe: (recipeId) => this.handleCraftRecipe(recipeId),
      onUpgradePerk: (perk) => this.handleUpgradePerk(perk),
      onClaimQuest: (questId) => this.handleClaimQuest(questId),
      onClaimTestMission: () => this.handleClaimTestMission(),
      onRestInBunker: () => this.handleRestInBunker(),
      onDrinkRadioactiveCoffee: () => this.bunkerService.drinkRadioactiveCoffee(),
      onClaimLinaSupply: () => this.bunkerService.claimLinaSupply(),
      onChooseStarterKit: (kitId: StarterKitId) => this.handleChooseStarterKit(kitId),
      onDeploySector: (sectorId: SectorId, ruleset?: RaidRuleset, rumor?: PreDeployRumor | null) => {
        this.hud.closeAllModals();
        this.enterRaid(sectorId, ruleset, rumor ?? null);
      },
    };
  }

  private bindEvents(): void {
    const signal = this.abortController.signal;

    // Polish #52: WebGL Context Loss & Restoration!
    this.canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        this.contextLost = true;
        this.clearHeldInputs();
        this.recordError('Contexto gráfico WebGL perdido durante la sesión.');
        this.hud.openPauseModal(this.mode === 'raid');
        this.hud.pushToast('⚠️ Contexto 3D perdido: simulación pausada intentando recuperar…');
      },
      { signal }
    );
    this.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.contextLost = false;
        // The PMREM environment is GPU-rendered once: its contents die with the context, so the
        // scene would stay without image-based lighting. Re-bake it before recompiling.
        if (this.supportsHdr) this.buildEnvironmentMap();
        this.renderer.compile(this.scene, this.camera);
        this.hud.pushToast('✓ Escena 3D recuperada correctamente.');
      },
      { signal }
    );

    const shell = document.getElementById('game-shell')!;
    const fullscreenSetting = document.getElementById('fullscreen-setting')!;
    const fullscreenButton = document.getElementById('fullscreen-btn')!;
    const settingsDialog = document.querySelector<HTMLDialogElement>('#settings-modal')!;
    const pauseDialog = document.querySelector<HTMLDialogElement>('#pause-modal')!;
    fullscreenSetting.hidden = !document.fullscreenEnabled || typeof shell.requestFullscreen !== 'function';
    const toggleFullscreen = async () => {
      if (this.fullscreenChanging || (this.hud.isAnyModalOpen() && !settingsDialog.open)) return;
      this.fullscreenChanging = true;
      this.clearHeldInputs();
      const reopenSettings = settingsDialog.open;
      const reopenPause = pauseDialog.open;
      // Restore native dialogs after the fullscreen element has been placed in the top layer.
      if (reopenSettings) settingsDialog.close();
      if (reopenPause) pauseDialog.close('resume');
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await shell.requestFullscreen();
      } catch {
        this.hud.pushToast('La pantalla completa no está disponible en este navegador.');
      } finally {
        if (reopenPause) this.hud.openPauseModal(this.mode === 'raid');
        if (reopenSettings) {
          settingsDialog.showModal();
          fullscreenButton.focus();
        }
        this.fullscreenChanging = false;
      }
    };
    fullscreenButton.addEventListener('click', () => void toggleFullscreen(), { signal });

    const handleResize = () => {
      const wasPortrait = this.viewport.height > this.viewport.width;
      this.viewport = this.canvas.getBoundingClientRect();
      if (wasPortrait !== (this.viewport.height > this.viewport.width)) this.touch.reset();
      this.camera.aspect = Math.max(1, this.viewport.width) / Math.max(1, this.viewport.height);
      this.camera.fov = this.fitVerticalFov(this.mode === 'bunker' ? 34 : this.defaultFov);
      this.camera.updateProjectionMatrix();
      this.setAimPointer(this.pointerScreen.x, this.pointerScreen.y);
      this.applyPixelRatio();
      if (!this.contextLost && (this.phase === 'menu' || this.hud.isAnyModalOpen())) {
        this.composer.render();
      }
    };
    window.addEventListener('resize', handleResize, { signal });
    window.visualViewport?.addEventListener('resize', handleResize, { signal });
    const watchPixelRatio = () => {
      const displayScale = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      displayScale.addEventListener('change', () => {
        handleResize();
        watchPixelRatio();
      }, { once: true, signal });
    };
    watchPixelRatio();
    document.addEventListener('fullscreenchange', () => {
      fullscreenButton.textContent = document.fullscreenElement ? 'Salir' : 'Activar';
      handleResize();
    }, { signal });
    handleResize();

    // Full Map canvas wheel zoom + drag pan (Polish #39)
    let mapPointer: number | null = null;
    let mapDragLast = { x: 0, y: 0 };
    this.hud.fullMapCanvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.minimap.adjustZoom(e.deltaY < 0 ? 0.25 : -0.25);
        this.renderMinimapNow(true);
      },
      { signal }
    );
    this.hud.fullMapCanvas.addEventListener(
      'pointerdown',
      (e) => {
        if (mapPointer !== null || e.button !== 0) return;
        mapPointer = e.pointerId;
        this.hud.fullMapCanvas.setPointerCapture(e.pointerId);
        mapDragLast = { x: e.clientX, y: e.clientY };
      },
      { signal }
    );
    window.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType !== 'touch' && e.pointerType !== 'pen') this.setAimPointer(e.clientX, e.clientY);

        if (e.pointerId === mapPointer && this.hud.isFullMapOpen() && this.minimap.fullView.zoom > 1) {
          const dx = e.clientX - mapDragLast.x;
          const dy = e.clientY - mapDragLast.y;
          mapDragLast = { x: e.clientX, y: e.clientY };
          const mapWidth = this.hud.fullMapCanvas.getBoundingClientRect().width;
          const worldPerPx = (this.raidWorld.arenaHalfSize * 2) / (Math.max(1, mapWidth) * this.minimap.fullView.zoom);
          this.minimap.fullView.panX -= dx * worldPerPx;
          this.minimap.fullView.panZ -= dy * worldPerPx;
          this.renderMinimapNow(true);
        }
      },
      { signal }
    );
    window.addEventListener(
      'pointerup',
      (e) => {
        if (e.pointerId === mapPointer) mapPointer = null;
        if (e.pointerType === 'touch' || e.pointerType === 'pen') return;
        if (e.button === 0) this.mouseLeftDown = false;
        if (e.button === 2) this.mouseRightDown = false;
      },
      { signal }
    );
    this.hud.fullMapCanvas.addEventListener('lostpointercapture', (event) => {
      if (event.pointerId === mapPointer) mapPointer = null;
    }, { signal });

    // Keyboard Controls (Polish #31, #32, #35: custom keys, modal shortcut isolation, hold/toggle map)
    window.addEventListener(
      'keydown',
      (e) => {
        const code = e.code;

        if (e.altKey && code === 'Enter' && !e.repeat && !fullscreenSetting.hidden) {
          e.preventDefault();
          void toggleFullscreen();
          return;
        }
        if (code === 'Escape' && document.fullscreenElement && !this.hud.isAnyModalOpen()) {
          e.preventDefault();
          if (!e.repeat) void toggleFullscreen();
          return;
        }

        if (this.phase === 'menu' || this.phase === 'prologue_signal') {
          if (code === 'Escape' && this.hud.isAnyModalOpen()) {
            e.preventDefault();
            this.hud.closeTopMostDialog();
          }
          return;
        }

        // Quick Loot-All [F] ONLY when loot modal is open
        if (code === 'KeyF' && this.activeLootContainer && this.hud.isInventoryOpen()) {
          e.preventDefault();
          if (e.repeat) return;
          this.handleLootAllFromContainer();
          this.hud.refreshInventory(this.buildGridContext(), this.getInventoryCallbacks());
          return;
        }

        // Escape hierarchy: close top modal first, else open Pause (Polish #32)
        if (code === 'Escape') {
          if (e.repeat) {
            e.preventDefault();
            return;
          }
          if (this.hud.isAnyModalOpen()) {
            return; // native <dialog> handles Esc & restores focus to invoker!
          }
          e.preventDefault();
          this.clearHeldInputs();
          this.hud.openPauseModal(this.mode === 'raid');
          return;
        }

        // Block ALL gameplay shortcuts while any modal is open (except closing map/inventory/journal with their own key)!
        if (this.hud.isAnyModalOpen()) {
          if (code !== 'Tab' && (this.isKeyFor('inventory', code) || code === 'KeyI') && this.hud.isInventoryOpen()) {
            e.preventDefault();
            if (!e.repeat) this.hud.closeTopMostDialog();
          } else if (this.isKeyFor('map', code) && this.hud.isFullMapOpen() && this.settings.mapMode === 'toggle') {
            e.preventDefault();
            if (!e.repeat) this.hud.setFullMapOpen(false);
          } else if (this.isKeyFor('journal', code) && this.hud.isJournalOpen()) {
            e.preventDefault();
            if (!e.repeat) this.hud.closeTopMostDialog();
          }
          return;
        }

        if (code === 'KeyH') {
          e.preventDefault();
          if (e.repeat) return;
          this.clearHeldInputs();
          this.hud.toggleHelpModal();
          return;
        }

        if (this.isKeyFor('journal', code)) {
          e.preventDefault();
          if (e.repeat) return;
          this.clearHeldInputs();
          this.hud.openJournalModal(this.profile, getDisplayQuestsForProfile(this.profile));
          return;
        }

        if (this.isKeyFor('map', code) && this.mode === 'raid') {
          e.preventDefault();
          if (e.repeat) return;
          this.audio.unlock();
          this.clearHeldInputs();
          this.audio.play('map_open', 0.45, 0.04);
          if (this.settings.mapMode === 'hold') {
            if (!this.mapHoldActive) {
              this.mapHoldActive = true;
              this.hud.setFullMapOpen(true);
              this.renderMinimapNow(true);
            }
          } else {
            this.hud.toggleMapModal();
            if (this.hud.isFullMapOpen()) this.renderMinimapNow(true);
          }
          return;
        }

        if (this.isKeyFor('inventory', code) || code === 'KeyI') {
          e.preventDefault();
          if (e.repeat) return;
          this.audio.unlock();
          this.clearHeldInputs();
          this.activeLootContainer = null;
          this.hud.toggleInventoryModal(
            'Inventario',
            this.buildGridContext(),
            this.getInventoryCallbacks()
          );
          return;
        }

        this.audio.unlock();
        this.keys.add(code);

        if (this.isKeyFor('dash', code)) {
          e.preventDefault();
          this.dashBufferTimer = 0.14;
        } else if (this.isKeyFor('reload', code)) {
          this.pendingReload = true;
        } else if (this.isKeyFor('interact', code)) {
          this.pendingInteract = true;
        } else if (code === 'Digit1') {
          this.player.switchWeapon(0);
        } else if (code === 'Digit2') {
          this.player.switchWeapon(1);
        } else if (code === 'KeyQ' && !e.repeat) {
          this.player.toggleWeapon();
        } else if (code === 'Digit3') {
          this.quickUseBoundSlot(3);
        } else if (code === 'Digit4') {
          this.quickUseBoundSlot(4);
        } else if (code === 'Digit5') {
          this.quickUseBoundSlot(5);
        } else if (code === 'Digit6' && !e.repeat) {
          this.quickUseInjector();
        } else if (this.isKeyFor('ap_ammo', code) && this.mode === 'raid' && !e.repeat) {
          this.cyclePlayerAmmoAndNotify();
        } else if (this.isKeyFor('grenade', code) && this.mode === 'raid' && !e.repeat) {
          if (this.countCarriedGrenades() > 0) {
            this.aimingGrenade = true;
            this.fireBufferTimer = 0;
            this.player.activeWeapon.clearFireInput();
          } else {
            this.hud.pushToast('No te quedan granadas.');
          }
        } else if (this.isKeyFor('melee', code) && this.mode === 'raid' && !e.repeat) {
          this.pendingMelee = true;
        } else if (this.isKeyFor('crouch', code) && this.mode === 'raid' && !e.repeat) {
          this.toggleCrouch();
        } else if (this.isKeyFor('flashlight', code) && this.mode === 'raid' && !e.repeat) {
          const on = this.player.toggleFlashlight();
          this.hud.pushToast(on ? 'Linterna encendida' : 'Linterna apagada');
        } else if (this.isKeyFor('mark_crate', code) && this.mode === 'raid' && this.focusedContainer && !e.repeat) {
          this.toggleCrateMarker();
        } else if (code === 'F2' && !e.repeat) {
          e.preventDefault();
          this.settings.hudlessMode = !this.settings.hudlessMode;
          this.hud.setHudlessMode(this.settings.hudlessMode);
          this.hud.syncSettingsInputs(this.settings);
          saveSettings(this.settings);
          this.hud.showSubtitle(
            this.settings.hudlessMode
              ? 'Modo sin HUD activo · Pulsa [O] para consultar objetivo/salida o [F2] para restaurar'
              : 'HUD completo restaurado',
            3200
          );
        } else if (code === 'KeyO' && this.mode === 'raid' && !e.repeat) {
          const obj = getActiveBunkerObjectiveText(this.campaign);
          // Nearest exit, same rule as the HUD (it always showed extractions[0] before).
          const pPos = this.player.root.position;
          let ex = this.raidWorld.extractions[0];
          for (const cand of this.raidWorld.extractions) {
            if (pPos.distanceTo(cand.center) < pPos.distanceTo(ex.center)) ex = cand;
          }
          const d = ex ? Math.round(pPos.distanceTo(ex.center)) : 0;
          this.hud.showTemporaryPeek(obj, ex ? `${ex.name} (${d} m)` : 'Rampa');
        } else if (code === 'KeyF' && this.mode === 'raid' && !e.repeat) {
          this.toggleBinoculars();
        } else if (code === 'KeyT' && this.mode === 'raid' && !e.repeat) {
          this.deployNoiseDecoy();
        } else if (code === 'KeyY' && this.mode === 'raid' && !e.repeat) {
          this.tryDeployNearestPortableLadder();
        } else if (code === 'KeyK' && this.mode === 'raid' && !e.repeat) {
          this.requestDropBackpack();
        } else if (code === 'KeyX' && !e.repeat) {
          this.player.quack();
        }
      },
      { signal }
    );

    window.addEventListener(
      'keyup',
      (e) => {
        this.keys.delete(e.code);
        if (this.isKeyFor('map', e.code) && this.settings.mapMode === 'hold' && this.mapHoldActive) {
          this.mapHoldActive = false;
          this.hud.setFullMapOpen(false);
        }
        if (this.isKeyFor('grenade', e.code) && this.aimingGrenade && this.mode === 'raid') {
          this.aimingGrenade = false;
          this.extras.updateAimPreview(false, this.player.root.position, this.aimWorldPoint);
          this.tryThrowPlayerGrenade();
        }
      },
      { signal }
    );

    window.addEventListener(
      'blur',
      () => {
        this.clearHeldInputs();
        if (
          this.phase !== 'menu' &&
          this.phase !== 'prologue_signal' &&
          this.mode === 'raid' &&
          !this.raidEnded &&
          !this.hud.isAnyModalOpen() &&
          this.settings.autoPauseOnBlur !== false
        ) {
          this.hud.openPauseModal(true);
        }
      },
      { signal }
    );

    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) {
          this.clearHeldInputs();
          if (
            this.phase !== 'menu' &&
            this.phase !== 'prologue_signal' &&
            this.mode === 'raid' &&
            !this.raidEnded &&
            !this.hud.isAnyModalOpen() &&
            this.settings.autoPauseOnBlur !== false
          ) {
            this.hud.openPauseModal(true);
          }
        }
      },
      { signal }
    );

    this.canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (this.phase === 'menu' || this.phase === 'prologue_signal' || this.hud.isAnyModalOpen()) return;
        this.audio.unlock();
        this.setAimPointer(e.clientX, e.clientY);
        if (e.pointerType === 'touch' || e.pointerType === 'pen') {
          this.touch.aim = null;
          return;
        }
        if (e.button === 0) {
          this.mouseLeftDown = true;
          this.fireBufferTimer = 0.12;
        }
        if (e.button === 2) this.mouseRightDown = true;
      },
      { signal }
    );

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      this.touch.aim = null;
      this.setAimPointer(e.clientX, e.clientY);
    }, { signal });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.phase === 'menu' || this.hud.isAnyModalOpen()) return;
        this.player.switchWeapon(e.deltaY > 0 ? 1 : 0);
      },
      { passive: true, signal }
    );

    // ─── HUD & MENU CALLBACKS ───
    this.hud.onMenuContinue = () => {
      this.audio.unlock();
      setActiveProfileSlot('personal');
      const ins = inspectSave();
      if (ins.status === 'valid') {
        this.sessionOnlyMode = false;
        if (ins.needsMigration) {
          this.profile = ins.profile;
          this.persistProfile(true);
        }
        this.startFromProfile(ins.profile);
      }
    };
    this.hud.onMenuNewGameRequest = () => {
      this.audio.unlock();
      setActiveProfileSlot('personal');
      const ins = inspectSave();
      if (ins.status === 'missing') {
        const fresh = createNewGameProfile();
        replaceProfileWithNew(fresh, { tabId: this.tabId });
        this.startFromProfile(fresh);
      } else {
        this.hud.openNewGameConfirmModal(ins.status === 'incompatible' || ins.status === 'recoverable');
      }
    };
    this.hud.onMenuConfirmNewGame = () => {
      setActiveProfileSlot('personal');
      const fresh = createNewGameProfile();
      const res = replaceProfileWithNew(fresh, { tabId: this.tabId });
      if (!res.ok) {
        this.hud.pushToast(res.message ?? 'No se pudo iniciar nueva partida.');
        return;
      }
      this.startFromProfile(fresh);
    };
    this.hud.onMenuRecoverBackup = () => {
      setActiveProfileSlot('personal');
      const rec = recoverBackupProfile({ tabId: this.tabId });
      if (rec.ok) {
        this.startFromProfile(rec.profile);
        this.hud.pushToast('Copia de seguridad recuperada.');
      } else {
        this.hud.pushToast(rec.message);
      }
    };
    this.hud.onMenuPlayWithoutStorage = () => {
      this.sessionOnlyMode = true;
      this.startFromProfile(createNewGameProfile());
    };

    this.hud.onSignalNext = () => {
      this.audio.unlock();
      this.signalBeatIndex++;
      if (this.signalBeatIndex >= PROLOGUE_INTRO_SCRIPT.beats.length) {
        this.finishPrologueSignal();
      } else {
        this.showCurrentSignalBeat();
      }
    };
    this.hud.onSignalSkip = () => {
      this.audio.unlock();
      applySkipPrologue(this.profile, 'service_route');
      this.persistProfile();
      this.hud.hidePrologueSignal();
      this.hud.showGameplayHud();
      this.enterBunker(true);
    };

    this.hud.onSettingsChanged = (s) => this.applySettings(s, true);
    this.hud.onRetrySave = () => this.retryPendingSave();
    this.hud.onExportSave = () => {
      const json = exportProfileJson(this.profile);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `marea-chatarra-v3-${new Date().toISOString().slice(0, 10)}.json`;
      a.rel = 'noopener';
      a.style.display = 'none';
      // Safari/Firefox may cancel the download if the blob URL is revoked synchronously or the link is detached.
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 1500);
      this.hud.pushToast('✓ Partida exportada con versión de formato v3.');
    };
    this.hud.onImportFileSelected = (jsonText) => {
      const res = inspectImportedProfileJson(jsonText);
      if (res.ok) {
        this.pendingImportProfile = res.profile;
        this.hud.showImportPreview({ ok: true, summary: res.summary, exportedAt: res.exportedAt });
      } else {
        this.pendingImportProfile = null;
        this.hud.showImportPreview({ ok: false, message: res.message });
      }
    };
    this.hud.onConfirmImportSave = () => {
      if (!this.pendingImportProfile) return;
      const imported = this.pendingImportProfile;
      this.pendingImportProfile = null;
      const w = replaceProfileWithNew(imported, { tabId: this.tabId });
      if (!w.ok) {
        this.hud.pushToast(w.message ?? 'Error al importar partida.');
        return;
      }
      this.hud.closeAllModals();
      this.startFromProfile(imported);
      this.hud.pushToast('Partida importada correctamente.');
    };

    this.hud.onPauseRequested = () => {
      this.clearHeldInputs();
      this.hud.openPauseModal(this.mode === 'raid');
    };
    this.hud.onPauseResume = () => {
      this.clock.getDelta();
    };
    const openAbandon = () => this.hud.openAbandonModal(
      this.liveBackpack.length, this.liveSafeBox.length, this.droppedBackpack !== null
    );
    this.hud.onPauseAbandon = openAbandon;
    this.hud.onPauseBackToMenu = () => {
      this.persistProfile();
      this.openMainMenu();
    };
    this.hud.onConflictResolve = (choice) => {
      if (choice === 'overwrite') {
        this.persistProfile(true);
        return;
      }
      if (choice === 'dismiss') {
        this.hud.pushToast('Guardado en pausa: otra pestaña tiene cambios más recientes. Pulsa Reintentar para decidir.');
        return;
      }
      if (this.mode === 'raid' && !this.raidEnded) {
        // Swapping profiles mid-raid would drop the live raid without settling it.
        this.hud.pushToast('No se puede cargar otra versión en plena incursión. Termínala y vuelve a decidir.');
        return;
      }
      const ins = inspectSave();
      if (ins.status === 'valid') {
        this.startFromProfile(ins.profile);
      }
    };

    this.hud.onWeaponSlotSelect = (idx) => {
      this.audio.unlock();
      this.player.switchWeapon(idx);
    };
    this.hud.onUseConsumable = (kind) => {
      this.audio.unlock();
      if (kind === 'bandage') this.quickUseBoundSlot(3);
      else if (kind === 'medkit') this.quickUseBoundSlot(4);
      else if (kind === 'drink') this.quickUseBoundSlot(5);
    };
    this.hud.onUseInjectorQuick = () => {
      this.audio.unlock();
      this.quickUseInjector();
    };
    this.hud.onThrowGrenadeQuick = () => {
      if (this.mode !== 'raid' || this.hud.isAnyModalOpen()) return;
      this.audio.unlock();
      this.tryThrowPlayerGrenade();
    };
    this.hud.onToggleMute = () => this.audio.toggleMute();
    this.hud.onCycleAmmo = () => this.cyclePlayerAmmoAndNotify();
    this.hud.onOpenInventory = () => {
      this.clearHeldInputs();
      this.activeLootContainer = null;
      this.hud.toggleInventoryModal(
        'Inventario',
        this.buildGridContext(),
        this.getInventoryCallbacks()
      );
    };
    this.hud.onOpenStationQuick = (station) => {
      if (this.mode === 'bunker') this.openBunkerStation(station);
    };
    this.hud.onOpenMap = () => {
      if (this.mode !== 'raid' || this.raidEnded) return;
      this.clearHeldInputs();
      this.hud.setFullMapOpen(true);
      if (this.hud.isFullMapOpen()) this.renderMinimapNow(true);
    };
    this.hud.onOpenJournal = () => {
      this.clearHeldInputs();
      this.hud.openJournalModal(this.profile, getDisplayQuestsForProfile(this.profile));
    };
    this.hud.onReturnToBunker = () => {
      if (this.mode === 'raid' && !this.raidEnded) {
        this.clearHeldInputs();
        openAbandon();
        return;
      }
      this.hud.closeAllModals();
      this.enterBunker(false);
    };
    this.hud.onConfirmAbandon = () => this.abandonRaid();
    this.hud.onPrepareRaid = () => {
      this.hud.closeAllModals();
      this.enterBunker(false);
      this.openBunkerStation('deploy_gate');
    };
    this.hud.onInventoryClosed = () => {
      this.activeLootContainer = null;
    };
    this.hud.onMapFilterChange = (filters) => {
      this.minimap.filters = filters;
      this.renderMinimapNow(true);
    };
    this.hud.onMapZoom = (delta) => {
      this.minimap.adjustZoom(delta);
      this.renderMinimapNow(true);
    };
    this.hud.onMapCenterPlayer = () => {
      this.minimap.centerOn(this.player.root.position.x, this.player.root.position.z);
      if (this.minimap.fullView.zoom < 1.4) this.minimap.fullView.zoom = 1.6;
      this.renderMinimapNow(true);
    };
    this.hud.onPowerModeSelect = (mode: BajamarPowerMode) => {
      this.applyBajamarPowerChoice(mode);
    };
    this.hud.onToggleBinoculars = () => this.toggleBinoculars();
    this.hud.onDeployDecoy = () => this.deployNoiseDecoy();
    this.hud.onUsePortableLadder = () => this.tryDeployNearestPortableLadder();
    this.hud.onRequestDropBackpack = () => this.requestDropBackpack();
    this.hud.onConfirmDropBackpack = () => this.confirmDropBackpack();
    this.hud.onConfirmExtractWithoutBackpack = () => {
      this.extractWithoutBackpackConfirmed = true;
      this.finishRaid('extracted');
    };
    this.hud.onSelectGraffiti = (surfaceId, text) => this.applyPlayerGraffiti(surfaceId, text);
    this.hud.onAnnexDoorAction = (action) => this.handleAnnexDoorChoice(action);

    if (import.meta.env.DEV) {
      this.exposeTestBridge();
    }
  }

  private cyclePlayerAmmoAndNotify(): void {
    if (this.mode !== 'raid') return;
    const cycled = this.player.cycleAmmoType();
    const spec = SPECIAL_AMMO_SPECS[cycled.type];
    this.audio.play('ui_equip', 0.45, 0.06);
    if (cycled.type === 'std') {
      this.hud.pushToast('Munición estándar activada');
    } else {
      this.hud.pushToast(`Munición ${spec.shortLabel} (${spec.name}): ${cycled.remaining} balas · ${spec.description}`);
    }
  }

  private syncPlayerBuildLoadout(): void {
    this.player.ammoReserves = {
      inc: this.profile.ammoReserves?.inc ?? 0,
      hp: this.profile.ammoReserves?.hp ?? 0,
    };
    this.player.ammoType = this.profile.ammoType ?? 'std';
    this.player.applyBuildLoadout(
      this.profile.equippedTotems ?? [],
      this.profile.equippedBackpackId ?? 'bp_courier',
      this.liveBackpack,
      this.profile.perks,
      this.mode === 'raid' && this.activeRuleset.modifiers.includes('glass_cannon'),
      this.campaign.baseUpgrades
    );
  }

  private handleToggleTotem(tid: TotemId): void {
    if (this.mode !== 'bunker') return;
    this.profile.equippedTotems = this.profile.equippedTotems ?? [];
    const idx = this.profile.equippedTotems.indexOf(tid);
    if (idx >= 0) {
      this.profile.equippedTotems.splice(idx, 1);
    } else {
      if (this.profile.equippedTotems.length >= 2) this.profile.equippedTotems.shift();
      this.profile.equippedTotems.push(tid);
    }
    this.syncPlayerBuildLoadout();
    this.audio.play('ui_equip', 0.48, 0.04);
    this.persistProfile();
  }

  private handleEquipBackpackId(bpId: BackpackId): void {
    if (this.mode !== 'bunker') return;
    this.profile.equippedBackpackId = bpId;
    this.syncPlayerBuildLoadout();
    this.audio.play('ui_equip', 0.5, 0.04);
    this.persistProfile();
  }

  private handleBuyBlackMarketOffer(offerId: string, useBarter: boolean): void {
    if (this.mode !== 'bunker') return;
    const offers = ensureBlackMarketOffers(this.profile, getGameDateKey());
    const offer = offers.find((o) => o.id === offerId);
    if (!offer) return;
    const res = grantBlackMarketOffer(this.profile, offer, useBarter);
    if (!res.ok) {
      this.hud.pushToast(res.msg);
      return;
    }
    this.syncPlayerBuildLoadout();
    this.audio.play('shop_buy', 0.58, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
    this.hud.pushToast(`✓ ${res.msg}`);
  }

  private openXavierDialogue(): void {
    this.hud.openDialogue(buildXavierDialogue(this.campaign), {
      onChoice: (choiceId) => {
        if (choiceId === 'open_shop' || choiceId === 'open_black_market') {
          this.openBunkerStation('xavier_shop', choiceId === 'open_black_market' ? 'market' : 'guns');
        }
      },
      onComplete: () => {},
      onDismiss: () => {},
    });
  }

  private syncBunkerCampaignUI(): void {
    const c = this.campaign;
    syncCampaignJournal(c);
    this.hud.setPrologueObjective(getActiveBunkerObjectiveText(c));
    const maraNeedsTalk =
      c.l2Stage === 'available' ||
      c.l2Stage === 'tape_secured' ||
      (c.l2Stage === 'completed' &&
        (c.oosStage === 'available' ||
          c.oosStage === 'data_exterior' ||
          c.oosStage === 'data_cabin' ||
          c.oosPendingRewardChoice ||
          c.oosDuplicatePiecePending)) ||
      (c.oosStage === 'completed' &&
        ((!c.poligonoUnlocked || c.poligonoStage === 'available') ||
          ((c.poligonoStage === 'accepted' || c.poligonoStage === 'corsa_checked') && Boolean(c.payrollExtracted)) ||
          (c.poligonoStage === 'rodrigo_down' && Boolean(c.rodrigoBossDefeated)))) ||
      (c.poligonoStage === 'completed' &&
        ((!c.jlabUnlocked || c.jlabStage === 'available') ||
          (c.jlabStage !== 'completed' && Boolean(c.stormCoreDestroyed && c.kokoBossDefeated))));
    this.bunkerWorld.setMaraAttention(Boolean(maraNeedsTalk));
    this.bunkerWorld.setMaraTapeReady(c.l2Stage === 'tape_secured');
    this.bunkerWorld.setTeoBenchUpgraded(c.teoBenchUpgraded);
    this.bunkerWorld.applyRefugeConsequences(getRefugeRoutine(this.profile), c.worldState, {
      coffeeInstalled: c.coffeeMachineInstalled,
      rodrigoDefeated: c.rodrigoBossDefeated || c.poligonoStage === 'completed',
      miningLevel: c.baseUpgrades?.miningLevel ?? 0,
      medStationLevel: c.baseUpgrades?.medStationLevel ?? 0,
    });
  }

  private openBunkerStation(station: BunkerStationId, section?: 'market' | 'guns'): void {
    this.clearHeldInputs();
    if (station === 'mara_radio') {
      this.bunkerService.talkToMara();
      return;
    }
    if (station === 'teo_bench') {
      this.bunkerService.talkToTeo();
      return;
    }
    if (station === 'braulio_camp') {
      this.bunkerService.talkToBraulio();
      return;
    }
    if (station === 'lina_corner') {
      this.bunkerService.talkToLina();
      return;
    }
    this.audio.play('open_chest', 0.42, 0.05);
    const titles: Record<BunkerStationId, string> = {
      deploy_gate: 'Despliegue',
      stash: 'Taquilla del Andén 6',
      xavier_shop: 'Puesto Balicero',
      workbench: 'Taller de Teo',
      atm_perks: 'Terminal de mejoras',
      jeff_quests: 'Mesa de servicio',
      prologue_radio: 'Radio de Servicio',
      mara_radio: 'Mara · Radio del Andén 6',
      teo_bench: 'Teo · Taller',
      braulio_camp: 'Braulio · Puesto de Caza',
      lina_corner: 'Lina · Rincón de Radio',
    };
    this.hud.openStationModal(station, titles[station], this.buildGridContext(), this.getInventoryCallbacks(), section);
  }

  // ─── INVENTORY, PINNING, SPLITTING, ATOMIC LOOT-ALL & RECOVERY KIT ───

  private getZoneList(zone: InventoryZone): LootItem[] {
    if (zone === 'backpack') return this.liveBackpack;
    if (zone === 'safebox') return this.liveSafeBox;
    if (zone === 'stash') return this.profile.stash;
    return this.activeLootContainer?.items ?? [];
  }

  private getZoneCapacity(zone: InventoryZone): number {
    if (zone === 'backpack') return getBackpackCapacity(this.profile);
    if (zone === 'safebox') return SAFEBOX_CAPACITY;
    if (zone === 'stash') return STASH_CAPACITY;
    return 99;
  }

  /** Polish #3: Use quickbar bound slot; empty slots stay empty and NEVER refill on load! */
  private quickUseBoundSlot(slot: 3 | 4 | 5): void {
    const binding = this.profile.quickbarBindings?.find((b) => b.slot === slot);
    const fallbackKinds: Record<3 | 4 | 5, LootItem['kind'][]> = {
      3: ['bandage'],
      4: ['medkit_big', 'medkit'],
      5: ['drink', 'food'],
    };
    for (const zone of ['backpack', 'safebox'] as const) {
      const list = this.getZoneList(zone);
      if (binding) {
        const exact = list.find((it) => it.itemId === binding.itemId);
        if (exact) {
          this.handleUseInventoryItem(zone, exact.uid);
          return;
        }
      }
      for (const k of fallbackKinds[slot]) {
        const found = list.find((it) => it.kind === k);
        if (found) {
          this.handleUseInventoryItem(zone, found.uid);
          return;
        }
      }
    }
    this.hud.pushToast(`Ranura [${slot}] vacía (${binding?.label ?? 'sin unidades'}).`);
  }

  private quickUseInjector(): void {
    const priorityOrder: LootItem['kind'][] =
      this.activeSector === 'jlab_tormenta'
        ? ['injector_storm', 'injector_heal', 'injector_armor', 'injector_stamina']
        : ['injector_heal', 'injector_armor', 'injector_stamina', 'injector_storm'];
    for (const kind of priorityOrder) {
      for (const zone of ['backpack', 'safebox'] as const) {
        const list = this.getZoneList(zone);
        const found = list.find((it) => it.kind === kind);
        if (found) {
          this.handleUseInventoryItem(zone, found.uid);
          return;
        }
      }
    }
    this.hud.pushToast('No llevas ningún inyector en Mochila ni Caja Segura [6].');
  }

  private handleAssignQuickbar(slot: 3 | 4 | 5, item: LootItem): void {
    if (!Array.isArray(this.profile.quickbarBindings)) this.profile.quickbarBindings = [];
    const idx = this.profile.quickbarBindings.findIndex((b) => b.slot === slot);
    const next = { slot, itemId: item.itemId, label: item.name };
    if (idx >= 0) this.profile.quickbarBindings[idx] = next;
    else this.profile.quickbarBindings.push(next);
    this.persistProfile();
    this.hud.pushToast(`✓ [${slot}] asignado a ${item.name} (se recuerda al recargar).`);
  }

  private handleTogglePinItem(zone: 'backpack' | 'stash' | 'safebox', uid: string): void {
    const list = this.getZoneList(zone);
    const item = list.find((i) => i.uid === uid);
    if (!item) return;
    item.pinned = !item.pinned;
    this.audio.play('ui_confirm', 0.38, 0.06);
    this.persistProfile();
    this.hud.pushToast(item.pinned ? `★ ${item.name} fijado (protegido al vender)` : `${item.name} desfijado`);
  }

  /** Polish #17: Split stack keeping exact total conserved, safe when destination is full! */
  private handleSplitStack(zone: InventoryZone, uid: string, splitAmount: number): void {
    const list = this.getZoneList(zone);
    const cap = this.getZoneCapacity(zone);
    const idx = list.findIndex((i) => i.uid === uid);
    if (idx < 0) return;
    const item = list[idx];
    if (item.amount <= 1 || splitAmount <= 0 || splitAmount >= item.amount) return;
    if (list.length >= cap) {
      this.hud.pushToast('No hay hueco libre en esta zona para dividir la pila (total conservado).');
      return;
    }
    // Conserve the exact total value: rounding each half up to ≥1 let split+merge loops inflate sell value.
    const totalValue = item.value;
    const cloneValue = Math.round((totalValue * splitAmount) / item.amount);
    const remain = item.amount - splitAmount;
    item.amount = remain;
    item.value = totalValue - cloneValue;
    item.name = `${item.name.replace(/\s*\(×\d+\)/, '')} (×${remain})`;

    const clone = makeLootItem(item.kind, {
      itemId: item.itemId,
      id: item.id,
      name: `${item.name.replace(/\s*\(×\d+\)/, '')} (×${splitAmount})`,
      description: item.description,
      value: cloneValue,
      weight: item.weight,
      quality: item.quality,
      amount: splitAmount,
      icon: item.icon,
      foundInRaid: item.foundInRaid,
    });
    list.splice(idx + 1, 0, clone);
    this.audio.play('ui_equip', 0.4, 0.06);
    this.persistProfile();
    this.hud.pushToast(`Pila dividida: ×${remain} y ×${splitAmount} (total ${remain + splitAmount}).`);
  }

  private handleMergeStacks(zone: InventoryZone, itemId: string): void {
    const list = this.getZoneList(zone);
    // Only plain ammo stacks merge (same rule as the UI button); never armor, quest items or tracked pieces.
    const STACKABLE_KINDS: LootItem['kind'][] = ['ammo', 'ammo_ap', 'ammo_inc', 'ammo_hp'];
    const matches = list.filter(
      (i) => i.itemId === itemId && STACKABLE_KINDS.includes(i.kind) && !i.isQuestItem && i.durability === undefined
    );
    if (matches.length < 2) return;
    const target = matches[0];
    const mergeUids = new Set(matches.map((m) => m.uid));
    let totalAmount = 0;
    let totalVal = 0;
    for (const m of matches) {
      totalAmount += m.amount;
      totalVal += m.value;
    }
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].uid !== target.uid && mergeUids.has(list[i].uid)) list.splice(i, 1);
    }
    target.amount = totalAmount;
    target.value = totalVal;
    // Keep protections: pinned if any piece was pinned; «found in raid» only if every piece was.
    target.pinned = matches.some((m) => m.pinned) || undefined;
    target.foundInRaid = matches.every((m) => m.foundInRaid === true);
    target.name = `${target.name.replace(/\s*\(×\d+\)/, '')} (×${totalAmount})`;
    this.audio.play('ui_confirm', 0.42, 0.06);
    this.persistProfile();
    this.hud.pushToast(`Pilas reunidas: ×${totalAmount} en un solo hueco.`);
  }

  /** Polish #20: Equip basic recovery kit from Stash into Backpack (moves items once!) */
  private handleEquipRecoveryKit(): void {
    if (this.mode !== 'bunker') return;
    const cap = getBackpackCapacity(this.profile);
    const wantedKinds: LootItem['kind'][][] = [['bandage'], ['medkit_big', 'medkit'], ['drink', 'food']];
    let moved = 0;
    for (const group of wantedKinds) {
      if (this.profile.backpack.length >= cap) break;
      const idx = this.profile.stash.findIndex((i) => group.includes(i.kind));
      if (idx >= 0) {
        const [item] = this.profile.stash.splice(idx, 1);
        this.profile.backpack.push(item);
        moved++;
      }
    }
    if (moved > 0) {
      this.audio.play('ui_equip', 0.5, 0.05);
      this.persistProfile();
      this.hud.pushToast(`✓ Kit de recuperación equipado: ${moved} piezas movidas desde la Taquilla.`);
    } else {
      this.hud.pushToast('No hay piezas de recuperación disponibles en la Taquilla o la Mochila está llena.');
    }
  }

  private handleUseInventoryItem(zone: 'backpack' | 'safebox', uid: string): void {
    const list = this.getZoneList(zone);
    const idx = list.findIndex((it) => it.uid === uid);
    if (idx < 0) return;
    const item = list[idx];

    if (item.kind === 'cash' && this.mode === 'bunker') {
      this.profile.rubles += item.amount || item.value;
      list.splice(idx, 1);
      this.audio.play('shop_sell', 0.48, 0.06);
      this.persistProfile();
      this.hud.updateProfileHeader(this.profile);
      this.hud.pushToast(`+${item.amount || item.value} ¤ ingresados en cuenta`);
      return;
    }

    if (item.kind === 'ammo') {
      if (this.mode === 'bunker') {
        this.hud.pushToast('Lleva la munición en la Mochila para cargarla durante la incursión.');
        return;
      }
      this.player.activeWeapon.addReserveAmmo(item.amount || 18);
      list.splice(idx, 1);
      if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
      this.audio.play('pickup_ammo', 0.5, 0.06);
      this.hud.pushToast(`+${item.amount || 18} balas añadidas a reserva`);
      return;
    }

    if (item.kind === 'ammo_ap') {
      this.player.apAmmoRounds += item.amount || 20;
      if (this.mode === 'bunker') this.profile.apAmmoRounds = this.player.apAmmoRounds;
      this.player.ammoType = 'ap';
      this.player.useApAmmo = true;
      list.splice(idx, 1);
      if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
      this.player.updateCarryWeight(this.liveBackpack);
      this.audio.play('pickup_ammo', 0.52, 0.05);
      if (this.mode === 'bunker') this.persistProfile();
      this.hud.pushToast(`+${item.amount || 20} balas AP cargadas`);
      return;
    }

    if (item.kind === 'ammo_inc' || item.kind === 'ammo_hp') {
      const amt = item.amount || 20;
      const isInc = item.kind === 'ammo_inc';
      if (isInc) this.player.ammoReserves.inc += amt;
      else this.player.ammoReserves.hp += amt;
      this.player.ammoType = isInc ? 'inc' : 'hp';
      this.player.useApAmmo = false;
      if (this.mode === 'bunker') {
        this.profile.ammoReserves = { ...this.player.ammoReserves };
        this.profile.ammoType = this.player.ammoType;
      }
      list.splice(idx, 1);
      if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
      this.player.updateCarryWeight(this.liveBackpack);
      this.audio.play('pickup_ammo', 0.52, 0.05);
      if (this.mode === 'bunker') this.persistProfile();
      this.hud.pushToast(`+${amt} balas ${isInc ? 'Incendiarias (INC)' : 'Punta Hueca (HP)'} cargadas`);
      return;
    }

    if (item.kind === 'blueprint' && item.blueprintId) {
      this.profile.unlockedBlueprints = this.profile.unlockedBlueprints ?? [];
      if (!this.profile.unlockedBlueprints.includes(item.blueprintId)) {
        this.profile.unlockedBlueprints.push(item.blueprintId);
      }
      list.splice(idx, 1);
      if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
      this.player.updateCarryWeight(this.liveBackpack);
      this.audio.play('quest_complete', 0.55, 0.04);
      this.persistProfile();
      this.hud.pushToast(`📐 Plano aprendido: ${BLUEPRINT_CATALOG[item.blueprintId]?.name ?? item.name}`);
      return;
    }

    if (item.kind === 'totem' && item.totemId) {
      this.profile.ownedTotems = this.profile.ownedTotems ?? [];
      if (!this.profile.ownedTotems.includes(item.totemId)) {
        this.profile.ownedTotems.push(item.totemId);
      }
      this.profile.equippedTotems = this.profile.equippedTotems ?? [];
      if (this.profile.equippedTotems.length < 2 && !this.profile.equippedTotems.includes(item.totemId)) {
        this.profile.equippedTotems.push(item.totemId);
      }
      list.splice(idx, 1);
      if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
      this.syncPlayerBuildLoadout();
      this.audio.play('ui_equip', 0.55, 0.04);
      this.persistProfile();
      this.hud.pushToast(`🗿 Tótem registrado: ${TOTEM_CATALOG[item.totemId]?.name ?? item.name}`);
      return;
    }

    if (item.kind === 'backpack_gear' && item.backpackId) {
      this.profile.ownedBackpackIds = this.profile.ownedBackpackIds ?? ['bp_courier'];
      if (!this.profile.ownedBackpackIds.includes(item.backpackId)) {
        this.profile.ownedBackpackIds.push(item.backpackId);
      }
      this.profile.equippedBackpackId = item.backpackId;
      list.splice(idx, 1);
      if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
      this.syncPlayerBuildLoadout();
      this.audio.play('ui_equip', 0.55, 0.04);
      this.persistProfile();
      this.hud.pushToast(`🎒 Mochila equipada: ${BACKPACK_CATALOG[item.backpackId]?.name ?? item.name}`);
      return;
    }

    const ok = this.player.consumeItem(
      item,
      () => {
        const curIdx = list.findIndex((it) => it.uid === uid);
        if (curIdx >= 0) list.splice(curIdx, 1);
        this.player.updateCarryWeight(this.liveBackpack);
        if (this.mode === 'bunker') this.persistProfile();
        else if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
      },
      (msg) => this.hud.pushToast(msg)
    );
    if (ok && this.hud.isInventoryOpen()) this.hud.closeAllModals();
  }

  private handleEquipInventoryItem(zone: InventoryZone, uid: string): void {
    const list = this.getZoneList(zone);
    const idx = list.findIndex((it) => it.uid === uid);
    if (idx < 0) return;
    const item = list[idx];

    if (item.kind === 'weapon' && item.weaponKey) {
      const key = item.weaponKey;
      const slot: 0 | 1 = this.player.activeWeaponIndex === 0 ? 0 : 1;
      this.player.equipWeaponInSlot(slot, key, 4, this.profile.equippedMods[key] ?? []);
      this.hud.updateWeaponSlotLabels(this.player.weapons[0].stats.name, this.player.weapons[1].stats.name);
      if (this.mode === 'bunker') {
        this.profile.equippedSlots = [this.player.weapons[0].stats.modelKey, this.player.weapons[1].stats.modelKey];
        if (!this.profile.ownedWeapons.includes(key)) this.profile.ownedWeapons.push(key);
      }
      list.splice(idx, 1);
      this.hud.pushToast(`Equipada ${item.name} en Ranura ${slot + 1}`);
    } else if (item.kind === 'armor' || item.kind === 'helmet') {
      const arm = cloneArmor(this.db, item.id);
      if (arm) {
        if (typeof item.durability === 'number') {
          arm.durability = Math.max(0, Math.min(arm.maxDurability, item.durability));
        }
        const isBody = arm.slot === 'body';
        const previous = isBody ? this.player.bodyArmor : this.player.headArmor;
        if (isBody) {
          this.player.bodyArmor = arm;
          if (this.mode === 'bunker') this.profile.bodyArmor = arm;
        } else {
          this.player.headArmor = arm;
          if (this.mode === 'bunker') this.profile.headArmor = arm;
        }
        this.player.syncArmorVisuals();
        if (previous) list.splice(idx, 1, this.armorToLootItem(previous));
        else list.splice(idx, 1);
        this.audio.play('ui_equip', 0.5, 0.04);
        this.hud.pushToast(`Equipado: ${arm.name}`);
      }
    }
    this.syncLootContainerState();
    if (this.mode === 'bunker') this.persistProfile();
    else if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
  }

  private armorToLootItem(arm: ArmorEquip): LootItem {
    const wear = arm.maxDurability > 0 ? arm.durability / arm.maxDurability : 0;
    const item = makeLootItem(arm.slot === 'body' ? 'armor' : 'helmet', {
      itemId: arm.itemId,
      id: arm.id,
      name: arm.name,
      description: `Blindaje Nv.${arm.armorRating} · Durabilidad ${Math.round(arm.durability)}/${arm.maxDurability}`,
      value: Math.max(10, Math.round(arm.price * 0.5 * wear)),
      weight: arm.slot === 'body' ? 3 : 1.2,
      quality: Math.max(1, Math.min(6, Math.round(arm.armorRating))),
      icon: arm.icon,
      armorRating: arm.armorRating,
    });
    item.durability = arm.durability;
    return item;
  }

  /**
   * Keeps the interrupted-raid snapshot of the Safe Box in step with the live raid Safe Box.
   * Without this, items taken out of / used from the Safe Box mid-raid came back if the tab was closed.
   */
  private syncRaidSafeBoxSnapshot(): void {
    if (this.mode !== 'raid' || !this.profile.activeRaid) return;
    this.profile.activeRaid.safeBox = this.raidSafeBox.map((i) => ({ ...i }));
    this.persistProfile();
  }

  private handleMoveInventoryItem(from: InventoryZone, to: InventoryZone, uid: string): void {
    if (from === to) return;
    const src = this.getZoneList(from);
    const dst = this.getZoneList(to);
    const idx = src.findIndex((it) => it.uid === uid);
    if (idx < 0) return;
    const item = src[idx];

    if (item.isQuestItem && to === 'safebox') {
      this.hud.pushToast('⚠️ Los objetos de misión viajan en la Mochila y no entran en la Caja Segura.');
      return;
    }
    if (dst.length >= this.getZoneCapacity(to)) {
      this.hud.pushToast(to === 'safebox' ? 'Caja Segura llena (4/4).' : 'Mochila o Taquilla llena.');
      return;
    }

    src.splice(idx, 1);
    dst.push(item);

    // Track Gate 4 logbook pickup
    if (from === 'container' && item.itemId === 'item_logbook_gate4') {
      this.raidStats.recoveredGate4Log = true;
      this.quests.recordGate4LogCollected();
      this.updateRaidObjectivesHud();
      this.triggerRadio('logbook_picked');
    }

    if (to === 'safebox') {
      // Polish #29: Safe Box lock confirmation audio & visual pulse!
      this.audio.play('safebox_lock', 0.48, 0.04);
      this.safeBoxPulseTimer = 0.5;
    } else {
      this.audio.play('pickup_item', 0.44, 0.08);
    }
    if (to === 'safebox' || from === 'safebox') this.syncRaidSafeBoxSnapshot();

    this.player.updateCarryWeight(this.liveBackpack);
    this.syncLootContainerState();
    if (this.mode === 'bunker') this.persistProfile();
  }

  /** Polish #5: Atomic "Recoger todo" calculated upfront & persisted with ONE coherent write! */
  private handleLootAllFromContainer(): void {
    const c = this.activeLootContainer;
    if (!c || c.items.length === 0) return;

    const bpCap = getBackpackCapacity(this.profile);
    const plannedBp: LootItem[] = [];
    const plannedSafe: LootItem[] = [];
    const remaining: LootItem[] = [];

    let bpFree = Math.max(0, bpCap - this.liveBackpack.length);
    let safeFree = Math.max(0, SAFEBOX_CAPACITY - this.liveSafeBox.length);

    for (const item of c.items) {
      if (!item.isQuestItem && item.quality >= 5 && safeFree > 0) {
        plannedSafe.push(item);
        safeFree--;
      } else if (bpFree > 0) {
        plannedBp.push(item);
        bpFree--;
      } else {
        remaining.push(item);
      }
    }

    const totalMoved = plannedBp.length + plannedSafe.length;
    if (totalMoved === 0) {
      this.hud.pushToast('Mochila llena: no se pudo recoger ningún objeto.');
      return;
    }

    // Apply all planned transfers atomically in memory
    this.liveBackpack.push(...plannedBp);
    this.liveSafeBox.push(...plannedSafe);
    c.items = remaining;

    if (plannedBp.some((i) => i.itemId === 'item_logbook_gate4')) {
      this.raidStats.recoveredGate4Log = true;
      this.quests.recordGate4LogCollected();
      this.updateRaidObjectivesHud();
      this.triggerRadio('logbook_picked');
    }

    if (plannedSafe.length > 0) {
      this.audio.play('safebox_lock', 0.48, 0.04);
      this.safeBoxPulseTimer = 0.5;
    } else {
      this.audio.play('pickup_item', 0.45, 0.06);
    }

    if (this.mode === 'raid' && this.profile.activeRaid) {
      this.profile.activeRaid.safeBox = this.raidSafeBox.map((i) => ({ ...i }));
    }

    // Looting everything at once must apply the weight tier (overweight slowdown) like single pickups do.
    this.player.updateCarryWeight(this.liveBackpack);
    this.syncLootContainerState();
    const saved = this.persistProfile();
    this.hud.pushToast(
      `Recogidos ${totalMoved} objetos (${remaining.length} quedaron en la caja)${saved ? '' : ' · Guardado pendiente (pulsa Reintentar)'}`
    );
  }

  private handleToggleMarkActiveContainer(): void {
    if (!this.activeLootContainer) return;
    this.activeLootContainer.marked = !this.activeLootContainer.marked;
    this.audio.play('ui_confirm', 0.42, 0.06);
    this.hud.pushToast(
      this.activeLootContainer.marked ? '★ Cajón marcado en el mapa para esta incursión' : 'Marca de cajón quitada'
    );
  }

  /** Polish #25: Three clear visual states (unopened / opened with remaining / empty) */
  private syncLootContainerState(): void {
    const c = this.activeLootContainer;
    if (!c) return;
    if (!c.opened) {
      c.opened = true;
      if (c.type !== 'bag') {
        this.raidStats.containersOpened++;
        this.quests.recordContainerOpened();
        this.updateRaidObjectivesHud();
      }
    }
    if (c.items.length === 0) {
      c.halo.visible = false;
      c.marked = false;
      if (c.type === 'bag') {
        this.scene.remove(c.mesh);
      } else {
        c.mesh.scale.setScalar(0.88);
      }
    } else {
      // Opened with remaining items -> dimmed amber halo
      c.halo.visible = true;
      const mat = c.halo.material as THREE.MeshBasicMaterial;
      mat.color.setRGB(1.4, 0.85, 0.25);
      mat.opacity = 0.52;
    }
  }

  private handleSellItem(zone: 'backpack' | 'stash', uid: string): void {
    const list = this.getZoneList(zone);
    const idx = list.findIndex((it) => it.uid === uid);
    if (idx < 0 || list[idx].isQuestItem) return;
    const [item] = list.splice(idx, 1);
    const mods = aggregateBuildModifiers(this.profile.equippedTotems, this.profile.equippedBackpackId);
    const gain = Math.round(item.value * mods.sellValueMult);
    this.profile.rubles += gain;
    this.player.updateCarryWeight(this.liveBackpack);
    this.audio.play('shop_sell', 0.55, 0.05);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
    this.hud.pushToast(`Vendido ${item.name} por +${gain} ¤`);
  }

  /** Polish #16: Respects pinned items during bulk sell! */
  private handleSellAllValuables(): void {
    let earned = 0;
    let count = 0;
    const mods = aggregateBuildModifiers(this.profile.equippedTotems, this.profile.equippedBackpackId);
    for (const list of [this.profile.backpack, this.profile.stash]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i];
        if ((it.kind === 'valuable' || it.kind === 'cash') && !it.isQuestItem && !it.pinned) {
          earned += Math.round(it.value * mods.sellValueMult);
          list.splice(i, 1);
          count++;
        }
      }
    }
    if (count > 0) {
      this.profile.rubles += earned;
      this.player.updateCarryWeight(this.liveBackpack);
      this.audio.play('shop_sell', 0.6, 0.04);
      this.persistProfile();
      this.hud.updateProfileHeader(this.profile);
      this.hud.pushToast(`Vendidos ${count} objetos sin fijar por +${earned} ¤`);
    }
  }

  private handleDropItem(zone: 'backpack' | 'safebox', uid: string): void {
    const list = this.getZoneList(zone);
    const idx = list.findIndex((it) => it.uid === uid);
    if (idx < 0 || list[idx].isQuestItem) return;
    const [removed] = list.splice(idx, 1);
    if (zone === 'backpack') this.player.updateCarryWeight(this.liveBackpack);
    if (this.mode === 'bunker') this.persistProfile();
    else if (zone === 'safebox') this.syncRaidSafeBoxSnapshot();
    this.hud.pushToast(`Descartado: ${removed.name}`);
  }

  private handleBuyWeapon(key: WeaponKey): void {
    const gun = this.db.weaponsByKey[key];
    const discMult = 1 - getBunkerShopDiscountRate(this.profile);
    const cost = Math.max(100, Math.round(gun.price * 0.65 * discMult));
    if (this.profile.ownedWeapons.includes(key) || this.profile.rubles < cost) return;
    this.profile.rubles -= cost;
    this.profile.ownedWeapons.push(key);
    this.player.equipWeaponInSlot(1, key, 4, this.profile.equippedMods[key] ?? []);
    this.profile.equippedSlots = [this.player.weapons[0].stats.modelKey, this.player.weapons[1].stats.modelKey];
    this.hud.updateWeaponSlotLabels(this.player.weapons[0].stats.name, this.player.weapons[1].stats.name);
    this.audio.play('shop_buy', 0.55, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
  }

  private handleEquipOwnedWeapon(key: WeaponKey, slot: 0 | 1): void {
    if (!this.profile.ownedWeapons.includes(key)) return;
    this.player.equipWeaponInSlot(slot, key, 4, this.profile.equippedMods[key] ?? []);
    this.profile.equippedSlots = [this.player.weapons[0].stats.modelKey, this.player.weapons[1].stats.modelKey];
    this.hud.updateWeaponSlotLabels(this.player.weapons[0].stats.name, this.player.weapons[1].stats.name);
    this.persistProfile();
  }

  private handleBuyMod(modId: WeaponModId): void {
    const mod = WEAPON_MOD_CATALOG.find((m) => m.id === modId);
    const discMult = 1 - getBunkerShopDiscountRate(this.profile);
    const cost = mod ? Math.round(mod.price * discMult) : 0;
    if (!mod || this.profile.ownedMods.includes(modId) || this.profile.rubles < cost) return;
    this.profile.rubles -= cost;
    this.profile.ownedMods.push(modId);
    const primary = this.profile.equippedSlots[0];
    const cur = this.profile.equippedMods[primary] ?? [];
    if (!cur.includes(modId)) this.profile.equippedMods[primary] = [...cur, modId];
    this.player.refreshEquippedWeaponMods(this.profile.equippedMods);
    this.audio.play('shop_buy', 0.55, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
  }

  private handleToggleWeaponMod(weaponKey: WeaponKey, modId: WeaponModId): void {
    if (!this.profile.ownedMods.includes(modId)) return;
    const cur = this.profile.equippedMods[weaponKey] ?? [];
    const has = cur.includes(modId);
    this.profile.equippedMods[weaponKey] = has ? cur.filter((m) => m !== modId) : [...cur, modId];
    this.player.refreshEquippedWeaponMods(this.profile.equippedMods);
    this.audio.play('ui_equip', 0.5, 0.05);
    this.persistProfile();
  }

  private handleBuyArmor(id: number): void {
    const arm = cloneArmor(this.db, id);
    if (!arm) return;
    const discMult = 1 - getBunkerShopDiscountRate(this.profile);
    const cost = Math.max(150, Math.round(arm.price * 0.6 * discMult));
    if (this.profile.rubles < cost) return;
    this.profile.rubles -= cost;
    const previous = arm.slot === 'body' ? this.profile.bodyArmor : this.profile.headArmor;
    if (previous && previous.durability > 0) this.pushToBackpackOrStash(this.armorToLootItem(previous));
    if (arm.slot === 'body') {
      this.profile.bodyArmor = arm;
      this.player.bodyArmor = arm;
    } else {
      this.profile.headArmor = arm;
      this.player.headArmor = arm;
    }
    this.player.syncArmorVisuals();
    this.audio.play('shop_buy', 0.55, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
  }

  private handleBuySupplyItem(
    kind:
      | 'bandage'
      | 'medkit'
      | 'medkit_big'
      | 'splint'
      | 'painkiller'
      | 'drink'
      | 'food'
      | 'ammo_ap'
      | 'ammo_inc'
      | 'ammo_hp'
      | 'grenade'
      | 'injector_heal'
      | 'injector_armor'
      | 'injector_stamina'
      | 'injector_storm'
  ): void {
    const discMult = 1 - getBunkerShopDiscountRate(this.profile);
    if (
      kind === 'injector_heal' ||
      kind === 'injector_armor' ||
      kind === 'injector_stamina' ||
      kind === 'injector_storm'
    ) {
      const inj = createInjectorItem(kind, false);
      const cost = Math.round(inj.value * discMult);
      if (this.profile.rubles < cost) return;
      if (!this.pushToBackpackOrStash(inj)) {
        this.hud.pushToast('Mochila y Taquilla llenas.');
        return;
      }
      this.profile.rubles -= cost;
      this.audio.play('shop_buy', 0.55, 0.04);
      this.persistProfile();
      this.hud.updateProfileHeader(this.profile);
      return;
    }
    const catalog = {
      bandage: { cost: Math.round(80 * discMult), id: 10, itemId: 'item_bandage', name: 'Venda estanca', desc: 'Detiene hemorragias y cura +14 HP.', w: 0.15, q: 1 },
      medkit: { cost: Math.round(210 * discMult), id: 17, itemId: 'item_medkit_s', name: 'Botiquín de andén', desc: 'Restaura +50 HP y cura fractura.', w: 0.35, q: 2 },
      medkit_big: { cost: Math.round(480 * discMult), id: 15, itemId: 'item_medkit_l', name: 'Botiquín (G)', desc: 'Restaura +85 HP y cura fractura.', w: 0.6, q: 3 },
      splint: { cost: Math.round(130 * discMult), id: 568, itemId: 'item_splint', name: 'Férula de Dique', desc: 'Corrige fracturas al instante (+6 HP).', w: 0.25, q: 2 },
      painkiller: { cost: Math.round(180 * discMult), id: 567, itemId: 'item_painkiller', name: 'Pastillas de Calma', desc: 'Anula penalización por fractura 45s.', w: 0.1, q: 2 },
      drink: { cost: Math.round(160 * discMult), id: 20, itemId: 'item_drink_saline', name: 'Tónico de muelle', desc: '+45 Hidratación + 18s Impulso.', w: 0.25, q: 2 },
      food: { cost: Math.round(110 * discMult), id: 88, itemId: 'item_ration_crackers', name: 'Galletas de muelle', desc: '+40 Energía y +10 Salud.', w: 0.2, q: 1 },
      ammo_ap: { cost: Math.round(300 * discMult), id: 9002, itemId: 'item_ammo_ap', name: 'Balas AP ×20', desc: '+2.5 Perforación contra armadura.', w: 0.3, q: 4 },
      ammo_inc: { cost: Math.round(340 * discMult), id: 9003, itemId: 'item_ammo_inc', name: 'Incendiaria ×20', desc: 'Prende enemigos 3.6 s.', w: 0.3, q: 4 },
      ammo_hp: { cost: Math.round(290 * discMult), id: 9004, itemId: 'item_ammo_hp', name: 'Punta Hueca ×20', desc: '+24% daño y sangrado.', w: 0.3, q: 3 },
      grenade: { cost: Math.round(240 * discMult), id: 610, itemId: 'item_grenade_frag', name: 'Granada de taller', desc: 'Mantén [G] para apuntar.', w: 0.45, q: 3 },
    }[kind];

    if (this.profile.rubles < catalog.cost) return;
    if (kind === 'ammo_ap' || kind === 'ammo_inc' || kind === 'ammo_hp') {
      this.profile.rubles -= catalog.cost;
      if (kind === 'ammo_ap') {
        this.player.apAmmoRounds += 20;
        this.profile.apAmmoRounds = this.player.apAmmoRounds;
      } else if (kind === 'ammo_inc') {
        this.player.ammoReserves.inc += 20;
        this.profile.ammoReserves = { ...this.player.ammoReserves };
      } else {
        this.player.ammoReserves.hp += 20;
        this.profile.ammoReserves = { ...this.player.ammoReserves };
      }
      this.audio.play('shop_buy', 0.55, 0.04);
      this.persistProfile();
      this.hud.updateProfileHeader(this.profile);
      return;
    }

    const item = makeLootItem(kind, {
      itemId: catalog.itemId,
      id: catalog.id,
      name: catalog.name,
      description: catalog.desc,
      value: catalog.cost,
      weight: catalog.w,
      quality: catalog.q,
    });
    if (!this.pushToBackpackOrStash(item)) {
      this.hud.pushToast('Mochila y Taquilla llenas.');
      return;
    }
    this.profile.rubles -= catalog.cost;
    this.audio.play('shop_buy', 0.55, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
  }

  private handleRepairArmor(): void {
    const bLoss = this.profile.bodyArmor ? this.profile.bodyArmor.maxDurability - this.profile.bodyArmor.durability : 0;
    const hLoss = this.profile.headArmor ? this.profile.headArmor.maxDurability - this.profile.headArmor.durability : 0;
    const rate = this.campaign.teoBenchUpgraded ? 2.5 : 5;
    const cost = Math.round((bLoss + hLoss) * rate);
    if (cost <= 0 || this.profile.rubles < cost) return;
    this.profile.rubles -= cost;
    if (this.profile.bodyArmor) this.profile.bodyArmor.durability = this.profile.bodyArmor.maxDurability;
    if (this.profile.headArmor) this.profile.headArmor.durability = this.profile.headArmor.maxDurability;
    this.player.bodyArmor = this.profile.bodyArmor;
    this.player.headArmor = this.profile.headArmor;
    this.player.syncArmorVisuals();
    this.audio.play('ui_equip', 0.55, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
  }

  private consumeMaterials(need: number): boolean {
    const total = [...this.profile.backpack, ...this.profile.stash].filter((i) => i.kind === 'material').length;
    if (total < need) return false;
    let rem = need;
    for (const list of [this.profile.backpack, this.profile.stash]) {
      while (rem > 0) {
        const idx = list.findIndex((i) => i.kind === 'material');
        if (idx < 0) break;
        list.splice(idx, 1);
        rem--;
      }
    }
    return rem === 0;
  }

  private pushToBackpackOrStash(item: LootItem): boolean {
    const cap = getBackpackCapacity(this.profile);
    if (this.profile.backpack.length < cap) {
      this.profile.backpack.push(item);
      return true;
    }
    if (this.profile.stash.length < STASH_CAPACITY) {
      this.profile.stash.push(item);
      return true;
    }
    return false;
  }

  private handleCraftRecipe(recipeId: string): void {
    const def = WORKBENCH_RECIPES.find((r) => r.id === recipeId);
    if (!def) return;
    if (def.requiresTeoUpgrade && !this.campaign.teoBenchUpgraded) return;
    if (def.requiresMedStation && (this.campaign.baseUpgrades?.medStationLevel ?? 0) < 1) return;
    if (def.requiresBlueprint && !(this.profile.unlockedBlueprints ?? []).includes(def.requiresBlueprint)) return;
    const freeSlots =
      Math.max(0, getBackpackCapacity(this.profile) - this.profile.backpack.length) +
      Math.max(0, STASH_CAPACITY - this.profile.stash.length);
    if (freeSlots < def.slotsNeeded) {
      this.hud.pushToast('No hay espacio libre para fabricar.');
      return;
    }
    if (this.profile.rubles < def.cost || !this.consumeMaterials(def.needMat)) return;

    this.profile.rubles -= def.cost;
    if (recipeId === 'craft_ap') {
      this.player.apAmmoRounds += 25;
      this.profile.apAmmoRounds = this.player.apAmmoRounds;
    } else if (recipeId === 'craft_ap_teo') {
      this.player.apAmmoRounds += 40;
      this.profile.apAmmoRounds = this.player.apAmmoRounds;
    } else if (recipeId === 'craft_ammo_inc') {
      this.player.ammoReserves.inc += 25;
      this.profile.ammoReserves = { ...this.player.ammoReserves };
    } else if (recipeId === 'craft_ammo_hp') {
      this.player.ammoReserves.hp += 25;
      this.profile.ammoReserves = { ...this.player.ammoReserves };
    } else if (recipeId === 'craft_splint') {
      this.pushToBackpackOrStash(
        makeLootItem('splint', {
          itemId: 'item_splint',
          id: 568,
          name: 'Férula de Dique',
          description: 'Entablilla fracturas al instante (+6 HP).',
          value: 130,
          weight: 0.25,
          quality: 2,
        })
      );
    } else if (recipeId === 'craft_painkiller') {
      for (let i = 0; i < 2; i++) {
        this.pushToBackpackOrStash(
          makeLootItem('painkiller', {
            itemId: 'item_painkiller',
            id: 567,
            name: 'Pastillas de Calma',
            description: 'Ignora penalización de fractura 45s.',
            value: 180,
            weight: 0.1,
            quality: 2,
          })
        );
      }
    } else if (recipeId === 'craft_armor_storm_bp') {
      const stormArmor = cloneArmor(this.db, 885);
      if (stormArmor) {
        this.pushToBackpackOrStash(this.armorToLootItem(stormArmor));
      }
    } else if (recipeId === 'craft_aug_bp') {
      if (!this.profile.ownedWeapons.includes('gun_aug')) {
        this.profile.ownedWeapons.push('gun_aug');
      }
      this.player.ammoReserves.inc += 25;
      this.profile.ammoReserves = { ...this.player.ammoReserves };
    } else if (recipeId === 'craft_totem_bp') {
      this.profile.ownedTotems = this.profile.ownedTotems ?? [];
      for (const tid of ['totem_edge', 'totem_vulture'] as const) {
        if (!this.profile.ownedTotems.includes(tid)) this.profile.ownedTotems.push(tid);
      }
      this.syncPlayerBuildLoadout();
    } else if (recipeId === 'craft_armor_kit') {
      if (this.profile.bodyArmor) {
        this.profile.bodyArmor.maxDurability = Math.min(135, this.profile.bodyArmor.maxDurability + 15);
        this.profile.bodyArmor.durability = this.profile.bodyArmor.maxDurability;
      }
      if (this.profile.headArmor) {
        this.profile.headArmor.maxDurability = Math.min(105, this.profile.headArmor.maxDurability + 15);
        this.profile.headArmor.durability = this.profile.headArmor.maxDurability;
      }
    } else if (recipeId === 'craft_medkit_big') {
      this.pushToBackpackOrStash(
        makeLootItem('medkit_big', {
          itemId: 'item_medkit_l',
          id: 15,
          name: 'Botiquín (G)',
          description: 'Restaura +85 HP.',
          value: 480,
          weight: 0.6,
          quality: 3,
        })
      );
    } else if (recipeId === 'craft_grenade') {
      for (let i = 0; i < 2; i++) {
        this.pushToBackpackOrStash(
          makeLootItem('grenade', {
            itemId: 'item_grenade_frag',
            id: 610,
            name: 'Granada de taller',
            description: 'Explosivo de taller.',
            value: 240,
            weight: 0.45,
            quality: 3,
          })
        );
      }
    } else if (recipeId === 'craft_inj_heal') {
      this.pushToBackpackOrStash(createInjectorItem('injector_heal', false));
    } else if (recipeId === 'craft_inj_armor') {
      this.pushToBackpackOrStash(createInjectorItem('injector_armor', false));
    } else if (recipeId === 'craft_inj_storm') {
      this.pushToBackpackOrStash(createInjectorItem('injector_storm', false));
    } else if (recipeId === 'craft_drink') {
      for (let i = 0; i < 2; i++) {
        this.pushToBackpackOrStash(
          makeLootItem('drink', {
            itemId: 'item_drink_saline',
            id: 20,
            name: 'Tónico de muelle',
            description: '+45 Hidratación + 18s Impulso.',
            value: 160,
            weight: 0.25,
            quality: 2,
          })
        );
      }
    }
    this.audio.play('quest_complete', 0.55, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
    this.hud.pushToast(`✓ Fabricado: ${def.name}`);
  }

  private handleUpgradePerk(perk: keyof PerkLevels): void {
    const meta: Record<keyof PerkLevels, { max: number; base: number }> = {
      vitality: { max: 3, base: 550 },
      backpack: { max: 2, base: 700 },
      firepower: { max: 3, base: 800 },
      reload: { max: 3, base: 600 },
      stamina: { max: 3, base: 500 },
    };
    const lv = this.profile.perks[perk];
    const cost = meta[perk].base * (lv + 1);
    if (lv >= meta[perk].max || this.profile.rubles < cost) return;
    this.profile.rubles -= cost;
    this.profile.perks[perk] = lv + 1;
    this.player.applyPerks(this.profile.perks, false, this.campaign.baseUpgrades);
    this.audio.play('evac_success', 0.55, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
  }

  private handleDismantleItem(zone: 'backpack' | 'stash', uid: string): void {
    if (this.mode !== 'bunker') return;
    const list = zone === 'stash' ? this.profile.stash : this.profile.backpack;
    const idx = list.findIndex((i) => i.uid === uid);
    if (idx < 0) return;
    const item = list[idx];
    const yieldInfo = getDismantleYield(item);
    if (!yieldInfo) return;

    list.splice(idx, 1);
    this.profile.rubles += yieldInfo.cash;
    for (let i = 0; i < yieldInfo.materials; i++) {
      this.pushToBackpackOrStash(
        makeLootItem('material', {
          itemId: 'item_mat_bolts',
          id: 362,
          name: 'Pernos de bronce',
          description: 'Material reciclado en el Banco de Teo.',
          value: 160,
          weight: 0.4,
          quality: 2,
        })
      );
    }
    this.audio.play('ui_equip', 0.58, 0.06);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
    this.hud.pushToast(`🔧 Desmontado ${item.name}: ${yieldInfo.label}`);
  }

  private handleUpgradeBase(kind: 'mining' | 'medStation' | 'gym' | 'blackMarket' | 'showcase'): void {
    if (!this.campaign.baseUpgrades) {
      this.campaign.baseUpgrades = { miningLevel: 0, medStationLevel: 0, gymLevel: 0 };
    }
    const base = this.campaign.baseUpgrades;
    const cfg = {
      mining: { cur: base.miningLevel, max: 3, baseCost: 1400, label: 'Minero de Bitcoin Cero' },
      medStation: { cur: base.medStationLevel, max: 2, baseCost: 1100, label: 'Estación Médica J-Lab' },
      gym: { cur: base.gymLevel, max: 2, baseCost: 1000, label: 'Gimnasio de Muelle' },
      blackMarket: { cur: base.blackMarketLevel ?? 0, max: 2, baseCost: 1200, label: 'Red de Mercado Negro' },
      showcase: { cur: base.showcaseLevel ?? 0, max: 2, baseCost: 950, label: 'Vitrina de Trofeos' },
    }[kind];
    if (cfg.cur >= cfg.max) return;
    const cost = cfg.baseCost * (cfg.cur + 1);
    if (this.profile.rubles < cost) return;

    this.profile.rubles -= cost;
    if (kind === 'mining') base.miningLevel++;
    else if (kind === 'medStation') base.medStationLevel++;
    else if (kind === 'gym') base.gymLevel++;
    else if (kind === 'blackMarket') base.blackMarketLevel = (base.blackMarketLevel ?? 0) + 1;
    else base.showcaseLevel = (base.showcaseLevel ?? 0) + 1;

    this.syncPlayerBuildLoadout();
    this.syncBunkerCampaignUI();
    this.audio.play('evac_success', 0.65, 0.04);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
    this.hud.pushToast(`🏗️ ${cfg.label} mejorado a Nv. ${cfg.cur + 1}`);
  }

  private handleClaimQuest(questId: string): void {
    const res = claimQuestWithMara(this.profile, questId, computeLevelFromExp);
    if (!res.ok) return;
    this.audio.play('evac_success', 0.6, 0.03);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
    this.hud.pushToast(`Contrato cobrado: ${res.title} (+${res.cash} ¤ · +${res.exp} EXP)`);
  }

  private handleClaimTestMission(): void {
    const c = this.campaign;
    const def = getMissionById('mission_test_buoy_check');
    if (!def || c.testMissionState !== 'done_unclaimed') return;
    c.testMissionState = 'claimed';
    this.profile.rubles += def.reward.cash;
    this.profile.totalExp += def.reward.exp;
    this.profile.level = computeLevelFromExp(this.profile.totalExp);
    syncCampaignJournal(c);
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
    this.audio.play('evac_success', 0.55, 0.04);
    this.hud.pushToast(`Encargo cobrado: ${def.title} (+${def.reward.cash} ¤)`);
  }

  private handleChooseStarterKit(kitId: StarterKitId): void {
    applyStarterKitOnce(this.profile, kitId);
    this.profile.prologueStage = 'done';
    this.profile.prologueCompleted = true;
    this.profile.hasServiceRadio = true;
    this.player.resetForLocation(
      this.player.root.position.clone(),
      this.profile.equippedSlots,
      this.profile.bodyArmor,
      this.profile.headArmor,
      this.profile.perks,
      this.profile.apAmmoRounds,
      true,
      this.profile.equippedMods,
      false,
      this.campaign.baseUpgrades
    );
    this.hud.updateWeaponSlotLabels(this.player.weapons[0].stats.name, this.player.weapons[1].stats.name);
    this.persistProfile();
    this.audio.play('quest_complete', 0.55, 0.04);
    this.hud.pushToast('Lote inicial equipado · La compuerta de despliegue está abierta.');
  }

  private handleRestInBunker(): void {
    this.player.health = this.player.maxHealth;
    this.player.stamina = this.player.maxStamina;
    this.player.energy = 100;
    this.player.water = 100;
    this.player.isBleeding = false;
    if (this.campaign.coffeeMachineInstalled) {
      this.coffeeTonicBuffActive = true;
      this.player.energyBoostTimer = Math.max(this.player.energyBoostTimer, 45);
    }
    this.audio.play('use_medkit', 0.5, 0.04);
    this.hud.pushToast(
      this.campaign.coffeeMachineInstalled
        ? 'Descanso completo + Espresso Nuclear VIP de cortesía activo (100 %)'
        : 'Descanso completo: Salud, Energía e Hidratación al 100 %'
    );
  }

  // ─── WORLD TRANSITIONS ───

  private clearRaidEntities(): void {
    const disposeMaterials = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!mat) return;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      });
    };
    for (const e of this.enemies) {
      this.scene.remove(e.root);
      e.detachFromScene();
      disposeMaterials(e.root);
    }
    this.enemies = [];
    this.bossRef = null;
    this.aimHeadTarget = null;
    this.aimAssistTarget = null;
    for (const c of this.containers) {
      this.scene.remove(c.mesh);
      disposeMaterials(c.mesh);
      c.halo.geometry.dispose();
    }
    this.containers = [];
  }

  public enterBunker(isInitial = false): void {
    ++this.loadingTransitionToken;
    this.hud.hideLoading();
    this.phase = 'hideout';
    this.mode = 'bunker';
    this.raidEnded = false;
    this.activeLootContainer = null;
    this.inPracticeBay = false;
    this.savedPracticeAmmo = null;
    this.hasTapeInCurrentRaid = false;
    this.hasPartsInCurrentRaid = false;
    this.minersDestroyedInCurrentRaid = 0;
    this.hasCorsaKeyInCurrentRaid = false;
    this.hasPayrollInCurrentRaid = false;
    this.hasCoffeeInCurrentRaid = false;
    this.hasRodrigoSealInCurrentRaid = false;
    this.hasJlabKeycardInCurrentRaid = false;
    this.hasStormCoreInCurrentRaid = false;
    this.hasKokoDriveInCurrentRaid = false;
    this.stormDamageAccum = 0;
    this.stormWarningSent = false;
    this.stormBossMusicActive = false;
    this.oosDataInCurrentRaid = null;
    this.oosHighlightInteractableId = null;
    this.paJokePlayed = false;
    this.wasInExtraction = false;
    this.clearHeldInputs();
    this.projectiles.clear();
    this.vfx.clear();
    this.extras.clear();
    this.crouchToggled = false;
    this.evacBeepAccum = 0;

    this.setActiveWorldRoot(this.bunkerWorld.root);
    this.lightBudget.setEnabled(false);
    this.occlusion.reset();
    this.navGrid = null;
    this.player.applyLocationLighting(true);
    this.clearRaidEntities();
    void this.warmupShaders();

    this.scene.background = new THREE.Color(0x131716);
    this.scene.fog = new THREE.FogExp2(0x131716, 0.012);
    this.sunLight.intensity = 1.72;
    this.sunLight.color.setHex(0xffe7c2);
    this.hemiLight.intensity = 0.52;

    this.player.resetForLocation(
      BUNKER_SPAWN_POS,
      this.profile.equippedSlots,
      this.profile.bodyArmor,
      this.profile.headArmor,
      this.profile.perks,
      this.profile.apAmmoRounds,
      true,
      this.profile.equippedMods,
      false,
      this.campaign.baseUpgrades
    );
    this.syncPlayerBuildLoadout();
    this.lastSafePos.copy(BUNKER_SPAWN_POS);

    this.cameraFocus.copy(BUNKER_SPAWN_POS);
    this.camera.position.copy(BUNKER_SPAWN_POS).add(this.bunkerCamOffset);
    this.camera.lookAt(BUNKER_SPAWN_POS);

    this.hud.setGameMode('bunker', !this.profile.prologueCompleted);
    this.hud.updateProfileHeader(this.profile);
    this.hud.updateWeaponSlotLabels(this.player.weapons[0].stats.name, this.player.weapons[1].stats.name);
    this.hud.updateBossBar(false, '', 0, 1);
    this.syncBunkerCampaignUI();
    this.audio.setAmbientMode('hideout');

    // Polish #27: Refuge reacts ONCE to last raid outcome without re-firing on walk or reload!
    const lastRaid = this.profile.raidHistory?.[0];
    if (lastRaid && this.campaign.lastOutcomeReactionId !== lastRaid.raidId) {
      this.campaign.lastOutcomeReactionId = lastRaid.raidId;
      this.persistProfile();
      if (lastRaid.outcome === 'dead' || lastRaid.outcome === 'abandoned') {
        this.hud.showRadioDispatch({
          id: `react-${lastRaid.raidId}`,
          sender: 'TEO · TALLER',
          role: 'Reacción del refugio',
          text: 'Vuelves ligero de equipaje, Nueve. Te he dejado vendas en la mochila; cuando quieras revisa la taquilla o el rincón de prácticas.',
        });
        return;
      }
      if (this.campaign.l2Stage === 'tape_secured') {
        this.hud.showRadioDispatch({
          id: `react-${lastRaid.raidId}`,
          sender: 'MARA · RADIO ANDÉN 6',
          role: 'Reproductor preparado',
          text: 'He encendido el reproductor de cinta en la mesa de radio. Acércate cuando estés listo para escucharla.',
        });
        return;
      }
      if (this.campaign.oosStage === 'data_cabin' || this.campaign.oosStage === 'data_exterior') {
        this.hud.showRadioDispatch({
          id: `react-${lastRaid.raidId}`,
          sender: 'MARA · RADIO ANDÉN 6',
          role: 'Datos recibidos',
          text: 'Traes lecturas de la antena de Bajamar. Acércate a la radio para cerrar «Fuera de servicio» y decidir qué hacemos con la frecuencia.',
        });
        return;
      }
      if (this.campaign.stormCoreDestroyed && this.campaign.kokoBossDefeated && this.campaign.jlabStage !== 'completed') {
        this.hud.showRadioDispatch({
          id: `react-${lastRaid.raidId}`,
          sender: 'MARA · RADIO ANDÉN 6',
          role: 'Núcleo 03:17 sellado',
          text: '¡Lo lograste, Nueve! Acércate a hablar conmigo en la radio para cerrar la historia de Puerto Junco (Epílogo 06:00).',
        });
        return;
      }
      if (this.campaign.rodrigoBossDefeated && this.campaign.poligonoStage === 'rodrigo_down') {
        this.hud.showRadioDispatch({
          id: `react-${lastRaid.raidId}`,
          sender: 'MARA · RADIO ANDÉN 6',
          role: 'Sello Oficial recuperado',
          text: '¡Has baneado a Don Rodrigo! Tráeme su Sello Oficial junto a la radio para sellar la Baja Definitiva y abrir el arsenal VIP -25 %.',
        });
        return;
      }
      if (this.campaign.payrollExtracted && (this.campaign.poligonoStage === 'accepted' || this.campaign.poligonoStage === 'corsa_checked')) {
        this.hud.showRadioDispatch({
          id: `react-${lastRaid.raidId}`,
          sender: 'MARA · RADIO ANDÉN 6',
          role: 'Nóminas descargadas (+prv)',
          text: '¡Disco Duro de Nóminas en el búnker! Habla con Mara para aplicar la rebaja del -20 % en tienda y abrir Nave 4.',
        });
        return;
      }
    }

    if (isInitial) {
      const c = this.campaign;
      if (c.l2Stage === 'completed' && c.oosStage === 'available') {
        this.hud.showRadioDispatch({
          id: 'bunker-oos-ready',
          sender: 'MARA · RADIO ANDÉN 6',
          role: 'Nuevo encargo disponible',
          text: 'Nueve, acércate a la radio. La antena de la Aduana ha vuelto a emitir con tu identificación.',
        });
      } else if (c.oosStage === 'completed' && c.poligonoStage === 'available') {
        this.hud.showRadioDispatch({
          id: 'bunker-poligono-ready',
          sender: 'MARA · RADIO ANDÉN 6',
          role: 'Capítulo 3 · Tema Serio',
          text: 'La señal pirata apunta al Polígono de la Sal y a un Opel Corsa en mitad de una rotonda. Acércate a la radio.',
        });
      } else if (c.poligonoStage === 'completed' && c.jlabStage === 'available') {
        this.hud.showRadioDispatch({
          id: 'bunker-jlab-ready',
          sender: 'MARA · RADIO ANDÉN 6',
          role: 'Sector 04 · Laboratorio J',
          text: 'Debajo de la Gestoría late la anomalía de las 03:17. Acércate a la radio para preparar el asalto al Reactor J-Lab.',
        });
      }
    }
  }

  private getUpcomingBajamarConfig(): BajamarConfigId {
    return this.devForceConfig === 'auto' ? this.campaign.nextBajamarConfig : this.devForceConfig;
  }

  private buildDeployLoadingOpts(
    sectorId: SectorId,
    ruleset: RaidRuleset,
    rumor: PreDeployRumor | null
  ): {
    kicker: string;
    title: string;
    brief: string;
    tags: string[];
    tip: string;
  } {
    const tips = [
      'EXPEDIENTE CORSA: La guantera del Opel Corsa 1.2 Swing en Sector 03 esconde la llave VIP de Gestoría debajo de un casete pirata de Camela.',
      'LEY SALCOIN: Romper los 2 racks de criptoestafa en el Polígono deja a Don Rodrigo llorando y con menos armadura en Nave 4.',
      'TRUCO DE CONVENIO: Pulsa [B] para meter balas Perforantes AP o Incendiarias cuando un jefe lleve más chaleco que cerebro.',
      'AMIGOS CON BENEFICIOS: Si rescatas a Lina de Bajamar y salvas a Braulio con su fusible, tus extracciones van un 25 % más rápido.',
      'CONTABILIDAD CREATIVA: Lo que quepa en tu Caja Segura (4 huecos) vuelve a casa aunque un becario te mande al hoyo.',
      'HORA PUNTA EN GESTORÍA: ¿Láseres rojos bloqueando las nóminas? Corta los plomos en Subestación Este o usa la llave del Corsa.',
    ];
    const meta = SECTORS[sectorId];
    const tags: string[] = [
      meta.levelTag,
      TIME_OF_DAY_META[ruleset.timeOfDay].name,
      `Puertas ${ruleset.doorConfig}`,
    ];
    if (ruleset.mode !== 'campaign') tags.push('MODO RETO');
    if (rumor) tags.push(`Rumor: ${rumor.source}`);
    if (getExtractionDurationMultiplier(this.campaign) < 1) tags.push('Baliza Braulio -25 %');
    if (this.coffeeTonicBuffActive) tags.push('Café Nuclear VIP');

    const tip = tips[(this.profile.raidsAttempted + Math.floor(Math.random() * tips.length)) % tips.length];
    return {
      kicker: `DESPLIEGUE EN CURSO · ${meta.levelTag}`,
      title: meta.name.toUpperCase(),
      brief: meta.subtitle,
      tags,
      tip,
    };
  }

  private finishDeployLoadingScreen(
    token: number,
    loadingOpts: {
      kicker: string;
      title: string;
      brief: string;
      tags: string[];
      tip: string;
    }
  ): void {
    this.hud.setLoading(82, 'Desplegando patrullas, contenedores y balizas…', loadingOpts);
    this.lightBudget.prime(this.camera, this.player.root.position.y);
    // Compile this sector's shaders in the background while the loading card is up, so the
    // first frames of the raid don't freeze; the card waits for it (bounded by a timeout).
    void this.warmupShaders().then(() => {
      if (this.loadingTransitionToken !== token) return;
      this.hud.setLoading(100, 'Esclusa abierta. ¡Buena caza, shur!', loadingOpts);
      window.setTimeout(() => {
        if (this.loadingTransitionToken !== token) return;
        this.hud.hideLoading();
      }, 280);
    });
  }

  public enterRaid(
    sector: SectorId = this.campaign.selectedSector,
    rulesetOverride?: RaidRuleset,
    rumorOverride?: PreDeployRumor | null
  ): void {
    const isChallenge = Boolean(rulesetOverride && rulesetOverride.mode !== 'campaign');
    const chosen: SectorId =
      sector === 'jlab_tormenta' && (this.campaign.jlabUnlocked || this.campaign.poligonoStage === 'completed' || isChallenge)
        ? 'jlab_tormenta'
        : sector === 'poligono_sal' && (this.campaign.poligonoUnlocked || this.campaign.oosStage === 'completed' || isChallenge)
          ? 'poligono_sal'
          : sector === 'aduana_bajamar' && (this.campaign.bajamarUnlocked || isChallenge)
            ? 'aduana_bajamar'
            : 'zona_cero';
    this.activeSector = chosen;
    if (!isChallenge) this.campaign.selectedSector = chosen;
    this.raidWorld =
      chosen === 'jlab_tormenta'
        ? this.jlabWorld
        : chosen === 'poligono_sal'
          ? this.poligonoWorld
          : chosen === 'aduana_bajamar'
            ? this.bajamarWorld
            : this.zonaCeroWorld;

    this.activeRuleset = rulesetOverride
      ? { ...rulesetOverride, sectorId: chosen }
      : createCampaignRuleset(chosen, 'A', 'dawn', false);
    this.activeRumor = !isChallenge && chosen !== 'zona_cero' ? (rumorOverride ?? null) : null;

    const loadingToken = ++this.loadingTransitionToken;
    const deployLoadingOpts = this.buildDeployLoadingOpts(chosen, this.activeRuleset, this.activeRumor);
    this.hud.setLoading(34, 'Sincronizando malla del sector y sombras…', deployLoadingOpts);

    // Polish #58: Validate map & mission data BEFORE loading sector!
    this.lastValidationIssues = validateSectorAndMissions(this.raidWorld);
    const errors = this.lastValidationIssues.filter((i) => i.severity === 'error');
    if (errors.length > 0) {
      const first = errors[0];
      this.recordError(`Validación (${first.file} · ${first.id}): ${first.message}`);
      this.hud.pushToast(`⚠️ Error de datos en ${first.file} [${first.id}]: ${first.message}`);
    }

    // Fix sector configuration at deployment so it stays coherent all raid (Section 4)!
    const activeConfig = this.getUpcomingBajamarConfig();

    this.phase = 'raid';
    this.mode = 'raid';
    this.raidEnded = false;
    this.inPracticeBay = false;
    this.extractTimer = 0;
    this.wasInExtraction = false;
    this.hasTapeInCurrentRaid = false;
    this.hasPartsInCurrentRaid = false;
    this.hasTeoPhotoInCurrentRaid = false;
    this.hasBraulioFuseInCurrentRaid = false;
    this.minersDestroyedInCurrentRaid = 0;
    this.hasCorsaKeyInCurrentRaid = false;
    this.hasPayrollInCurrentRaid = false;
    this.hasCoffeeInCurrentRaid = false;
    this.hasRodrigoSealInCurrentRaid = false;
    this.hasJlabKeycardInCurrentRaid = false;
    this.hasStormCoreInCurrentRaid = false;
    this.hasKokoDriveInCurrentRaid = false;
    this.stormDamageAccum = 0;
    this.stormWarningSent = false;
    this.stormBossMusicActive = false;
    this.oosDataInCurrentRaid = null;
    this.oosHighlightInteractableId = null;
    this.paJokePlayed = false;
    this.activeLootContainer = null;
    this.clearDroppedBackpackEntity();
    this.clearEscortEntity();
    this.extractWithoutBackpackConfirmed = false;
    this.extractNoBagPrompted = false;
    this.isBinoculars = false;
    this.decoyCharges = 2;
    this.portableLadderCharges = 1;
    this.enemyRadioShiftDone = false;
    this.enemyRadioShiftAt = TIME_OF_DAY_META[this.activeRuleset.timeOfDay].shiftTimeSec;
    this.lastInterceptedRadio = '';
    this.outpostGuardsTotal = 0;
    this.outpostGuardsKilled = 0;
    this.routeTrail = [];
    this.routeSampleTimer = 0;
    this.clearHeldInputs();
    this.raidStats = this.createEmptyStats();
    this.quests.syncFromProfile(this.profile);

    // Clone live raid backpack & safeBox before deploying
    this.raidBackpack = this.profile.backpack.map((i) => ({ ...i }));
    this.raidSafeBox = this.profile.safeBox.map((i) => ({ ...i }));

    const ws = this.campaign.worldState;
    if (chosen === 'aduana_bajamar') {
      if (!isChallenge) this.campaign.bajamarAttempts++;
      const oosActive = !isChallenge && this.campaign.oosStage === 'accepted';
      this.bajamarWorld.resetDynamicState({
        tapeAlreadySecured: isChallenge || this.campaign.l2Stage === 'tape_secured' || this.campaign.l2Stage === 'completed',
        partsAlreadySecured: isChallenge || this.campaign.optionalPartsSecured || this.campaign.teoBenchUpgraded,
        config: activeConfig,
        frequencyRecipient: this.campaign.frequencyRecipient,
        oosActive,
        cabinConsoleFaulty: this.devCabinConsoleFaulty,
        testMissionActive: !isChallenge && this.campaign.testMissionState === 'available',
        worldState: ws,
        doorConfig: this.activeRuleset.doorConfig,
        timeOfDay: this.activeRuleset.timeOfDay,
        rumor: this.activeRumor,
        showTeoPhoto: !isChallenge && ws.teoPhotoStage === 'accepted',
        showBraulioFuse: !isChallenge && (ws.braulioStage === 'warned' || ws.braulioStage === 'present'),
        showLinaEscort: !isChallenge && ws.linaEscortOutcome === 'pending',
        alteredRoutes: this.activeRuleset.modifiers.includes('altered_routes'),
        isChallengeRun: isChallenge,
      });
    } else if (chosen === 'poligono_sal') {
      const vipAutoOpen =
        Boolean(this.activeRumor?.isTrue && this.activeRumor.effectKind === 'annex_open') ||
        (!isChallenge && Boolean(this.campaign.corsaKeySecured));
      this.poligonoWorld.resetDynamicState({
        corsaOpened: vipAutoOpen,
        coffeeTaken: !isChallenge && Boolean(this.campaign.coffeeMachineInstalled),
        poligonoActive: true,
      });
    } else if (chosen === 'jlab_tormenta') {
      this.jlabWorld.resetDynamicState({
        corsaOpened: !isChallenge && Boolean(this.campaign.jlabKeycardSecured),
      });
    }

    beginRaidSnapshot(
      this.profile,
      chosen,
      SECTORS[chosen].name.split('·')[0].trim(),
      chosen === 'aduana_bajamar' ? activeConfig : undefined,
      this.activeRuleset
    );
    if (!isChallenge) this.persistProfile();

    this.minimap.invalidateCache();
    this.minimap.resetFullView();
    this.projectiles.clear();
    this.vfx.clear();
    this.extras.clear();
    this.crouchToggled = false;
    this.evacBeepAccum = 0;
    this.soundPings = [];
    this.triggeredDispatches.clear();

    this.setActiveWorldRoot(this.raidWorld.root);
    this.lightBudget.setEnabled(true);
    this.player.applyLocationLighting(false);

    // Ideas 21 & 26: Apply Time of Day / Night lighting consistently
    const todMeta = TIME_OF_DAY_META[this.activeRuleset.timeOfDay];
    const isNight = this.activeRuleset.timeOfDay === 'night' || this.activeRuleset.modifiers.includes('night_watch');
    if (chosen === 'jlab_tormenta') {
      this.scene.background = new THREE.Color(0x110e22);
      this.scene.fog = new THREE.FogExp2(0x110e22, isNight ? 0.014 : 0.0076);
      this.sunLight.intensity = 1.25;
      this.sunLight.color.setHex(0xd8b4fe);
      this.hemiLight.intensity = 0.44;
      this.hemiLight.color.setHex(0x6d5ba3);
    } else if (chosen === 'aduana_bajamar' || chosen === 'poligono_sal') {
      this.scene.background = new THREE.Color(todMeta.fogHex);
      this.scene.fog = new THREE.FogExp2(todMeta.fogHex, isNight ? 0.0155 : chosen === 'poligono_sal' ? 0.0056 : 0.0072);
      this.sunLight.intensity = todMeta.sunIntensity;
      this.sunLight.color.setHex(todMeta.sunHex);
      this.hemiLight.intensity = isNight ? 0.26 : 0.5;
      this.hemiLight.color.setHex(todMeta.ambientHex);
    } else {
      this.scene.background = new THREE.Color(0x1b241f);
      this.scene.fog = new THREE.FogExp2(0x1b241f, 0.0068);
      this.sunLight.intensity = 1.72;
      this.sunLight.color.setHex(0xffe7c2);
      this.hemiLight.intensity = 0.52;
    }

    this.clearRaidEntities();
    const spawnPos = this.raidWorld.spawnPos.clone();
    spawnPos.y = this.raidWorld.getGroundHeight(spawnPos.x, spawnPos.z);
    this.lastSafePos.copy(spawnPos);
    this.routeTrail.push([spawnPos.x, spawnPos.z]);

    this.player.resetForLocation(
      spawnPos,
      this.profile.equippedSlots,
      this.profile.bodyArmor ? { ...this.profile.bodyArmor } : null,
      this.profile.headArmor ? { ...this.profile.headArmor } : null,
      this.profile.perks,
      this.profile.apAmmoRounds,
      true,
      this.profile.equippedMods,
      this.activeRuleset.modifiers.includes('glass_cannon'),
      this.campaign.baseUpgrades
    );
    this.syncPlayerBuildLoadout();
    this.secondaryEventDone = false;
    this.player.setFlashlightNightBoost(isNight);
    if (this.coffeeTonicBuffActive) {
      this.coffeeTonicBuffActive = false;
      this.player.maxHealth += 15;
      this.player.health = this.player.maxHealth;
      this.player.energyBoostTimer = 45;
    }
    if (this.activeRuleset.modifiers.includes('glass_cannon')) {
      this.player.maxHealth = Math.max(40, Math.round(this.player.maxHealth * 0.65));
      this.player.health = this.player.maxHealth;
    }

    this.cameraFocus.copy(spawnPos);
    this.camera.position.copy(spawnPos).add(this.raidCamOffset);
    this.camera.lookAt(spawnPos);

    // Idea 27: Deterministic setup RNG separated from cosmetic camera/VFX randomness!
    const setupRng = createDeterministicRng(this.activeRuleset.seed);
    this.raidDirector.resetForRaid(chosen, this.activeRuleset.seed);
    this.nearbyBossDuringCombat = false;
    this.containers = this.raidWorld.spawnInitialContainers(this.db, this.scene, setupRng);
    for (const c of this.containers) {
      this.raidDirector.applyDifficultyToLootItems(c.items, this.settings.difficulty);
    }
    this.extras.spawnRaidBarrels(this.raidWorld.barrelSpots);
    if (chosen === 'aduana_bajamar') {
      this.spawnBajamarEnemies();
      for (const enemy of this.enemies) {
        if (isNight) enemy.setNightFlashlight(true);
        if (Math.hypot(enemy.root.position.x - 14, enemy.root.position.z - 6) <= 13) {
          this.outpostGuardsTotal++;
        }
      }
      // Idea 4: Spawn Lina escort survivor if pending in campaign
      if (!isChallenge && ws.linaEscortOutcome === 'pending') {
        this.spawnLinaEscort();
      }
    } else if (chosen === 'jlab_tormenta') {
      this.spawnJlabEnemies();
      if (isNight) {
        for (const enemy of this.enemies) enemy.setNightFlashlight(true);
      }
    } else if (chosen === 'poligono_sal') {
      this.spawnPoligonoEnemies();
      if (isNight) {
        for (const enemy of this.enemies) enemy.setNightFlashlight(true);
      }
    } else {
      this.spawnGroundZeroEnemies();
    }

    for (const enemy of this.enemies) {
      this.raidDirector.applyDifficultyToEnemy(enemy, this.settings.difficulty);
      enemy.colorblindMarkers = this.settings.colorblindMarkers !== false;
    }
    this.navGrid = new RaidNavGrid(this.raidWorld);
    this.navRefreshAccum = 0;
    this.occlusion.registerFromObstacles(this.raidWorld.obstacles);
    this.maybeTriggerOnboardingTip('tut_raid_basics', this.touch.enabled
      ? 'Arrastra el círculo izquierdo para moverte y el derecho para disparar. Usa «Esquivar» para el dash.'
      : 'Usa [WASD] para moverte, [Click Der] para apuntar ADS y [Espacio] para esquivar con Dash.');

    this.currentPoiId =
      chosen === 'jlab_tormenta' || chosen === 'poligono_sal' ? 'spawn' : chosen === 'aduana_bajamar' ? 'bajamar_entry' : 'spawn';
    this.currentPoiName =
      chosen === 'jlab_tormenta'
        ? 'Laboratorio J · Esclusa Sur'
        : chosen === 'poligono_sal'
          ? 'Apeadero Sur · Polígono'
          : chosen === 'aduana_bajamar'
            ? 'Acceso Sur · Bajamar'
            : 'Patio de Bombas · Entrada';
    this.hud.setGameMode('raid', chosen);
    this.hud.updateWeaponSlotLabels(this.player.weapons[0].stats.name, this.player.weapons[1].stats.name);
    this.hud.updateProfileHeader(this.profile);
    this.updateRaidObjectivesHud();
    this.hud.updateBossBar(false, '', 0, 1);
    this.audio.setAmbientMode('raid', chosen);

    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Headless or context-restricted fallback
    }
    this.finishDeployLoadingScreen(loadingToken, deployLoadingOpts);

    if (chosen === 'jlab_tormenta') {
      this.triggerRadio('jlab_deploy');
    } else if (chosen === 'poligono_sal') {
      this.triggerRadio('poligono_deploy');
    } else if (chosen === 'aduana_bajamar') {
      const cfgMsg =
        activeConfig === 'hoist_maintenance'
          ? 'Montacargas en mantenimiento: usa la Bomba del canal, la escalera de servicio o el panel exterior.'
          : 'Servicio normal: elige en el cuadro del Patio de Servicio entre Montacargas o Bomba del canal.';
      this.hud.showRadioDispatch({
        id: 'bajamar-deploy-brief',
        sender: 'MARA · RADIO ANDÉN 6',
        role: getBajamarConfigLabel(activeConfig),
        text: cfgMsg,
      });
    } else {
      this.triggerRadio('deploy');
    }
  }

  private getBajamarRaidObjectives(): QuestObjective[] {
    const c = this.campaign;
    const list: QuestObjective[] = [];

    if (c.l2Stage === 'accepted') {
      list.push({
        id: 'bj-tape',
        title: this.hasTapeInCurrentRaid
          ? 'Extrae con la cinta (Rampa de Inspección)'
          : 'Recupera la cinta del archivo elevado',
        description: 'Aduana de Bajamar',
        current: this.hasTapeInCurrentRaid ? 1 : 0,
        target: 1,
        completed: this.hasTapeInCurrentRaid,
        claimed: false,
        status: 'active',
        rewardExp: 650,
        rewardCash: 1200,
      });
      list.push({
        id: 'bj-stealth',
        title: this.raidStats.alarmTriggered
          ? 'Bono sigilo perdido (sonó el timbre)'
          : 'Opcional: sin activar el timbre del portón (+450 ¤)',
        description: 'Bonificación',
        current: this.raidStats.alarmTriggered ? 0 : 1,
        target: 1,
        completed: false,
        claimed: false,
        status: 'active',
        rewardExp: 0,
        rewardCash: 450,
      });
    } else if (c.oosStage === 'accepted') {
      if (this.oosDataInCurrentRaid) {
        list.push({
          id: 'bj-oos-extract',
          title: 'Extrae y vuelve con Mara',
          description:
            this.oosDataInCurrentRaid === 'cabin'
              ? 'Fragmento de frecuencia copiado (Cabina)'
              : 'Identificador de emisión leído (Exterior)',
          current: 1,
          target: 1,
          completed: true,
          claimed: false,
          status: 'active',
          rewardExp: 800,
          rewardCash: 1450,
        });
      } else if (c.oosCabinConsoleFaultSeen) {
        list.push({
          id: 'bj-oos-backup',
          title: 'Respaldo: lee el panel exterior (Patio de Servicio)',
          description: 'La consola de cabina está fuera de servicio',
          current: 0,
          target: 1,
          completed: false,
          claimed: false,
          status: 'active',
          rewardExp: 800,
          rewardCash: 1450,
        });
      } else {
        list.push({
          id: 'bj-oos-main',
          title: 'Comprueba la antena: Patio exterior o Cabina elevada',
          description: 'Cuadro de corriente en Patio de Servicio',
          current: 0,
          target: 1,
          completed: false,
          claimed: false,
          status: 'active',
          rewardExp: 800,
          rewardCash: 1450,
        });
      }
    } else {
      list.push({
        id: 'bj-free',
        title: 'Incursión libre · Extrae por Rampa de Inspección',
        description: 'Aduana de Bajamar',
        current: 0,
        target: 1,
        completed: false,
        claimed: false,
        status: 'active',
        rewardExp: 0,
        rewardCash: 0,
      });
    }

    if (c.testMissionState === 'available') {
      list.push({
        id: 'bj-test-buoy',
        title: this.raidStats.testBuoyChecked
          ? 'Baliza del Espigón Norte: verificada (extrae)'
          : 'Baliza del Espigón Norte (Acceso Sur)',
        description: 'Encargo de Los Baliceros',
        current: this.raidStats.testBuoyChecked ? 1 : 0,
        target: 1,
        completed: Boolean(this.raidStats.testBuoyChecked),
        claimed: false,
        status: 'active',
        rewardExp: 180,
        rewardCash: 320,
      });
    }
    return list;
  }

  private getPoligonoRaidObjectives(): QuestObjective[] {
    const c = this.campaign;
    const list: QuestObjective[] = [];
    if (!c.payrollExtracted && c.poligonoStage !== 'rodrigo_down' && c.poligonoStage !== 'completed') {
      list.push({
        id: 'ps-corsa',
        title:
          this.hasCorsaKeyInCurrentRaid || c.corsaKeySecured
            ? 'Llave del Corsa obtenida (abre puerta VIP de Gestoría)'
            : 'Revisa la guantera del Opel Corsa en la Rotonda',
        description: 'Rotonda Sur',
        current: this.hasCorsaKeyInCurrentRaid || c.corsaKeySecured ? 1 : 0,
        target: 1,
        completed: Boolean(this.hasCorsaKeyInCurrentRaid || c.corsaKeySecured),
        claimed: false,
        status: 'active',
        rewardExp: 0,
        rewardCash: 350,
      });
      list.push({
        id: 'ps-payroll',
        title: this.hasPayrollInCurrentRaid
          ? 'Extrae con el Disco Duro de Nóminas (+prv)'
          : 'Descarga el Disco Duro de Nóminas en Gestoría (Planta Alta)',
        description: 'Desactiva láseres en Subestación Este o entra por Puerta VIP',
        current: this.hasPayrollInCurrentRaid ? 1 : 0,
        target: 1,
        completed: this.hasPayrollInCurrentRaid,
        claimed: false,
        status: 'active',
        rewardExp: 1050,
        rewardCash: 1850,
      });
    } else {
      list.push({
        id: 'ps-rodrigo',
        title: this.raidStats.poligonoBossKilled
          ? 'Don Rodrigo baneado: extrae con su Sello Oficial'
          : 'Banea a Don Rodrigo «El Moderador» en Nave 4',
        description: 'Sala de Juntas (Noreste)',
        current: this.raidStats.poligonoBossKilled ? 1 : 0,
        target: 1,
        completed: Boolean(this.raidStats.poligonoBossKilled),
        claimed: false,
        status: 'active',
        rewardExp: 1450,
        rewardCash: 2600,
      });
    }
    list.push({
      id: 'ps-miners',
      title: `Sabotea Racks Mineros Salcoin (${this.minersDestroyedInCurrentRaid}/2)`,
      description: 'Debilita a Don Rodrigo y consigue gráficas VIP',
      current: Math.min(2, this.minersDestroyedInCurrentRaid),
      target: 2,
      completed: this.minersDestroyedInCurrentRaid >= 2,
      claimed: false,
      status: 'active',
      rewardExp: 650,
      rewardCash: 1100,
    });
    if (!c.coffeeMachineInstalled) {
      list.push({
        id: 'ps-coffee',
        title: this.hasCoffeeInCurrentRaid
          ? 'Cafetera Nuclear VIP en mochila: extrae para Teo'
          : 'Opcional: rescata la Cafetera Nuclear en Gestoría VIP',
        description: 'Desbloquea barra libre de Espresso en Andén 6',
        current: this.hasCoffeeInCurrentRaid ? 1 : 0,
        target: 1,
        completed: this.hasCoffeeInCurrentRaid,
        claimed: false,
        status: 'active',
        rewardExp: 0,
        rewardCash: 0,
      });
    }
    return list;
  }

  private getJlabRaidObjectives(): QuestObjective[] {
    const pylons = this.raidStats.stormPylonsDisabled ?? 0;
    const cardOk =
      this.hasJlabKeycardInCurrentRaid ||
      Boolean(this.campaign.jlabKeycardSecured) ||
      this.raidBackpack.some((i) => i.itemId === 'item_keycard_jlab_red') ||
      this.raidSafeBox.some((i) => i.itemId === 'item_keycard_jlab_red');
    return [
      {
        id: 'jl-card',
        title: 'Tarjeta Roja del Lab J (Servidores Oeste)',
        description: 'Abre la Bóveda Roja al Este',
        current: cardOk ? 1 : 0,
        target: 1,
        completed: cardOk,
        claimed: false,
        status: 'active',
        rewardExp: 0,
        rewardCash: 0,
      },
      {
        id: 'jl-pylons',
        title: `Apagar Pilones Estabilizadores (${pylons}/2)`,
        description: 'Debilita la tormenta y el blindaje de Koko',
        current: pylons,
        target: 2,
        completed: pylons >= 2,
        claimed: false,
        status: 'active',
        rewardExp: 0,
        rewardCash: 0,
      },
      {
        id: 'jl-core',
        title: 'Apagar Consola del Núcleo 03:17',
        description: 'Recupera el Núcleo Colapsado',
        current: this.hasStormCoreInCurrentRaid ? 1 : 0,
        target: 1,
        completed: this.hasStormCoreInCurrentRaid,
        claimed: false,
        status: 'active',
        rewardExp: 1800,
        rewardCash: 3200,
      },
      {
        id: 'jl-koko',
        title: this.raidStats.kokoBossKilled
          ? 'Koko Tormenta abatido: sal por el Teletransportador'
          : 'Abate a Sujeto-03:17 «Koko Tormenta»',
        description: 'Director del Laboratorio J',
        current: this.raidStats.kokoBossKilled ? 1 : 0,
        target: 1,
        completed: Boolean(this.raidStats.kokoBossKilled),
        claimed: false,
        status: 'active',
        rewardExp: 2400,
        rewardCash: 4500,
      },
    ];
  }

  private updateRaidObjectivesHud(): void {
    if (this.activeSector === 'jlab_tormenta') {
      this.hud.updateQuests(this.getJlabRaidObjectives());
    } else if (this.activeSector === 'poligono_sal') {
      this.hud.updateQuests(this.getPoligonoRaidObjectives());
    } else if (this.activeSector === 'aduana_bajamar') {
      this.hud.updateQuests(this.getBajamarRaidObjectives());
    } else {
      this.hud.updateQuests(this.quests.objectives);
    }
  }

  private spawnJlabEnemies(): void {
    const w = this.db.weaponsByKey;
    const p = this.db.enemyPresets;
    const specs: Array<{
      id: string;
      archetype: EnemyArchetype;
      preset: typeof p.stormGuard;
      gun: typeof w.gun_aug;
      pos: [number, number];
      patrol: [number, number][];
    }> = [
      { id: 'jl-serv-1', archetype: 'storm_guard', preset: p.stormGuard, gun: w.gun_ak47, pos: [-26, 12], patrol: [[0, 0], [-6, -4], [4, 2]] },
      { id: 'jl-serv-2', archetype: 'merc', preset: p.merc, gun: w.gun_m14, pos: [-30, -4], patrol: [[0, 0], [6, 3], [-2, -4]] },
      { id: 'jl-mid-1', archetype: 'storm_guard', preset: p.stormGuard, gun: w.gun_aug, pos: [-4, 14], patrol: [[0, 0], [8, 0], [2, -6]] },
      { id: 'jl-mid-2', archetype: 'merc', preset: p.merc, gun: w.gun_mp155, pos: [12, 8], patrol: [[0, 0], [0, 8], [-4, -4]] },
      { id: 'jl-vault-1', archetype: 'storm_guard', preset: p.stormGuard, gun: w.gun_aug, pos: [28, 2], patrol: [[0, 0], [6, 6], [-2, 4]] },
      { id: 'jl-vault-2', archetype: 'storm_guard', preset: p.stormGuard, gun: w.gun_sv98, pos: [33, 12], patrol: [[0, 0], [-4, -6], [3, -2]] },
      { id: 'jl-core-1', archetype: 'storm_guard', preset: p.stormGuard, gun: w.gun_aug, pos: [-11, -18], patrol: [[0, 0], [4, 6], [6, -4]] },
      { id: 'jl-core-2', archetype: 'storm_guard', preset: p.stormGuard, gun: w.gun_m14, pos: [11, -18], patrol: [[0, 0], [-4, 6], [-5, -5]] },
      { id: 'jl-boss-koko', archetype: 'boss', preset: p.kokoBoss, gun: w.gun_aug, pos: [0, -24], patrol: [[0, 0], [-7, 5], [7, 5]] },
    ];
    for (const s of specs) {
      const y = this.jlabWorld.getGroundHeight(s.pos[0], s.pos[1]);
      const enemy = new EnemyDuck(
        s.id,
        s.archetype,
        s.preset,
        s.gun,
        new THREE.Vector3(s.pos[0], y, s.pos[1]),
        s.patrol,
        this.assets,
        this.audio
      );
      if (enemy.isBoss) this.bossRef = enemy;
      this.enemies.push(enemy);
      this.scene.add(enemy.root);
    }
  }

  private spawnPoligonoEnemies(): void {
    const w = this.db.weaponsByKey;
    const p = this.db.enemyPresets;
    const specs: Array<{
      id: string;
      archetype: EnemyArchetype;
      preset: typeof p.scav;
      gun: typeof w.gun_glick;
      pos: [number, number];
      patrol: [number, number][];
    }> = [
      { id: 'ps-becario-1', archetype: 'scav', preset: p.becario, gun: w.gun_glick, pos: [-8, 26], patrol: [[0, 0], [8, -2], [3, -6]] },
      { id: 'ps-becario-2', archetype: 'melee_scav', preset: p.becario, gun: w.gun_glick, pos: [6, 20], patrol: [[0, 0], [-5, 3], [2, -4]] },
      { id: 'ps-desguace-1', archetype: 'shotgun_scav', preset: p.scav, gun: w.gun_mp155, pos: [-30, 0], patrol: [[0, 0], [-5, -5], [4, 4]] },
      { id: 'ps-desguace-2', archetype: 'scav', preset: p.scav, gun: w.gun_ak47, pos: [-26, -8], patrol: [[0, 0], [5, 3], [-2, -4]] },
      { id: 'ps-sub-merc', archetype: 'merc', preset: p.merc, gun: w.gun_ak47, pos: [31, 7], patrol: [[0, 0], [-4, -4], [4, 4]] },
      { id: 'ps-sub-becario', archetype: 'scav', preset: p.becario, gun: w.gun_glick, pos: [28, -2], patrol: [[0, 0], [3, 5], [-3, 2]] },
      { id: 'ps-gestoria-guard', archetype: 'merc', preset: p.merc, gun: w.gun_m14, pos: [-2, -23], patrol: [[0, 0], [-6, 0], [-4, -4]] },
      { id: 'ps-gestoria-shot', archetype: 'shotgun_scav', preset: p.scav, gun: w.gun_mp155, pos: [-11, -21], patrol: [[0, 0], [4, -4], [2, 3]] },
      { id: 'ps-rodrigo-escort', archetype: 'merc', preset: p.merc, gun: w.gun_ak47, pos: [20, -21], patrol: [[0, 0], [6, -3], [-2, -5]] },
      { id: 'ps-boss-rodrigo', archetype: 'boss', preset: p.rodrigo, gun: w.gun_rotomartillo, pos: [24, -29], patrol: [[0, 0], [-6, 4], [4, -2]] },
    ];
    for (const s of specs) {
      const y = this.poligonoWorld.getGroundHeight(s.pos[0], s.pos[1]);
      const enemy = new EnemyDuck(
        s.id,
        s.archetype,
        s.preset,
        s.gun,
        new THREE.Vector3(s.pos[0], y, s.pos[1]),
        s.patrol,
        this.assets,
        this.audio
      );
      if (enemy.isBoss) this.bossRef = enemy;
      this.enemies.push(enemy);
      this.scene.add(enemy.root);
    }
  }

  private spawnBajamarEnemies(): void {
    const w = this.db.weaponsByKey;
    const p = this.db.enemyPresets;
    // Calm service patio (-14, 24) has NO patrolling enemies so player learns the power panel peacefully!
    const specs: Array<{
      id: string;
      archetype: EnemyArchetype;
      preset: typeof p.scav;
      gun: typeof w.gun_glick;
      pos: [number, number];
      patrol: [number, number][];
    }> = [
      { id: 'bj-dock-1', archetype: 'scav', preset: p.scav, gun: w.gun_ak47, pos: [6, 12], patrol: [[0, 0], [6, 3], [2, -5]] },
      { id: 'bj-dock-melee', archetype: 'melee_scav', preset: p.scavMelee, gun: w.gun_glick, pos: [10, 2], patrol: [[0, 0], [-5, 3], [3, 1]] },
      { id: 'bj-detour-merc', archetype: 'merc', preset: p.merc, gun: w.gun_ak47, pos: [29, 11], patrol: [[0, 0], [4, -3], [1, 5]] },
      { id: 'bj-detour-shotgun', archetype: 'shotgun_scav', preset: p.scav, gun: w.gun_mp155, pos: [33, 5], patrol: [[0, 0], [-5, 2], [2, 4]] },
      { id: 'bj-archive-guard', archetype: 'scav', preset: p.scav, gun: w.gun_glick, pos: [11, -24], patrol: [[0, 0], [1, -7], [-2, -3]] },
      { id: 'bj-ramp-guard', archetype: 'scav', preset: p.scavLow, gun: w.gun_glick, pos: [25, -16], patrol: [[0, 0], [6, -2], [-2, -4]] },
    ];
    for (const s of specs) {
      const y = this.bajamarWorld.getGroundHeight(s.pos[0], s.pos[1]);
      const enemy = new EnemyDuck(
        s.id,
        s.archetype,
        s.preset,
        s.gun,
        new THREE.Vector3(s.pos[0], y, s.pos[1]),
        s.patrol,
        this.assets,
        this.audio
      );
      this.enemies.push(enemy);
      this.scene.add(enemy.root);
    }
  }

  private spawnGroundZeroEnemies(): void {
    const w = this.db.weaponsByKey;
    const p = this.db.enemyPresets;
    const specs: Array<{
      id: string;
      archetype: EnemyArchetype;
      preset: typeof p.scav;
      gun: typeof w.gun_glick;
      pos: [number, number];
      patrol: [number, number][];
    }> = [
      { id: 'road-scav-1', archetype: 'scav', preset: p.scavLow, gun: w.gun_glick, pos: [-16, 23], patrol: [[0, 0], [8, -2], [4, 4]] },
      { id: 'road-scav-2', archetype: 'scav', preset: p.scav, gun: w.gun_glick, pos: [-2, 18], patrol: [[0, 0], [-6, 5], [4, 2]] },
      { id: 'road-melee', archetype: 'melee_scav', preset: p.scavMelee, gun: w.gun_glick, pos: [6, 22], patrol: [[0, 0], [-5, -3], [2, 5]] },
      { id: 'ware-shotgun', archetype: 'shotgun_scav', preset: p.scav, gun: w.gun_mp155, pos: [-26, -15], patrol: [[0, 0], [-5, 4], [4, -4]] },
      { id: 'ware-scav', archetype: 'scav', preset: p.scav, gun: w.gun_ak47, pos: [-18, -17], patrol: [[0, 0], [3, 6], [-4, -4]] },
      { id: 'med-merc', archetype: 'merc', preset: p.merc, gun: w.gun_m14, pos: [22, 11], patrol: [[0, 0], [6, -4], [-3, 5]] },
      { id: 'boss-salmuera', archetype: 'boss', preset: p.boss, gun: w.gun_ak47, pos: [4, -31], patrol: [[0, 0], [-5, 3], [5, -2]] },
      { id: 'boss-escort', archetype: 'merc', preset: p.merc, gun: w.gun_ak47, pos: [10, -25], patrol: [[0, 0], [-8, -2], [2, -6]] },
    ];
    for (const s of specs) {
      const enemy = new EnemyDuck(
        s.id,
        s.archetype,
        s.preset,
        s.gun,
        new THREE.Vector3(s.pos[0], 0, s.pos[1]),
        s.patrol,
        this.assets,
        this.audio
      );
      if (enemy.isBoss) this.bossRef = enemy;
      this.enemies.push(enemy);
      this.scene.add(enemy.root);
    }
  }

  private spawnEnemyDropContainer(enemy: EnemyDuck): void {
    const bossVariant =
      enemy.preset.clave === 'koko_tormenta'
        ? 'koko'
        : enemy.preset.clave === 'don_rodrigo'
          ? 'rodrigo'
          : 'salmuera';
    // Challenge codes promise a reproducible raid: seed each enemy's drop by run seed + enemy id, so it
    // doesn't depend on kill order. Campaign raids keep fresh randomness.
    const lootRng =
      this.activeRuleset.mode !== 'campaign'
        ? createDeterministicRng((this.activeRuleset.seed ^ hashString32(enemy.id)) >>> 0)
        : Math.random;
    const items = rollEnemyLoot(this.db, enemy.preset, enemy.isBoss, bossVariant, lootRng);
    this.raidDirector.applyDifficultyToLootItems(items, this.settings.difficulty);
    const modelKey = enemy.isBoss ? 'loot_bossbox' : 'loot_bag';
    const mesh = this.assets.instantiateNormalized(modelKey, enemy.isBoss ? 0.85 : 0.65, { groundY: true, centerXZ: true });
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.64, 24),
      new THREE.MeshBasicMaterial({
        color: enemy.isBoss ? new THREE.Color(2.6, 1.3, 0.25) : new THREE.Color(2.2, 1.8, 0.3),
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.045;
    mesh.add(halo);
    const pos = enemy.root.position.clone();
    pos.y = this.raidWorld.getGroundHeight(pos.x, pos.z);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    this.containers.push({
      id: `drop-${enemy.id}-${Date.now()}`,
      label: enemy.isBoss
        ? bossVariant === 'koko'
          ? 'Caja Fuerte de Koko Tormenta'
          : bossVariant === 'rodrigo'
            ? 'Maletín VIP de Don Rodrigo'
            : 'Arcón del Capitán Salmuera'
        : `Botín de ${enemy.preset.nombre}`,
      type: enemy.isBoss ? 'bossbox' : 'bag',
      position: pos,
      mesh,
      halo,
      items,
      opened: false,
      searchDuration: 0,
    });
  }

  private applyBajamarPowerChoice(mode: BajamarPowerMode): void {
    const res = this.bajamarWorld.setPowerMode(mode);
    if (!res.ok) {
      this.hud.pushToast(`⚠️ ${res.reason}`);
      return;
    }
    this.audio.play('power_switch', 0.6, 0.04);
    this.minimap.invalidateCache();
    if (mode === 'hoist') {
      this.hud.pushToast('⚡ Corriente en Montacargas: acceso directo superior a la Cabina abierto.');
    } else if (mode === 'pump') {
      this.hud.pushToast('⚡ Corriente en Bomba del canal: paso bajo drenado incluso con marea alta.');
    } else {
      this.hud.pushToast('Corriente cortada: pasarela exterior y comprobación exterior siguen disponibles.');
    }
  }

  private handleWorldInteractable(inter: WorldInteractable): void {
    if (inter.kind === 'dropped_backpack') {
      this.pickupDroppedBackpack();
      return;
    }
    if (inter.kind === 'escort_survivor') {
      this.openLinaRaidDialogue();
      return;
    }
    if (inter.kind === 'power_panel') {
      this.clearHeldInputs();
      this.audio.play('ui_equip', 0.45, 0.05);
      this.hud.openPowerPanelModal(this.bajamarWorld.getConfigId(), this.bajamarWorld.getPowerMode());
      return;
    }

    if (inter.kind === 'humor_sign') {
      this.audio.play('ui_confirm', 0.35, 0.05);
      const signTexts: Record<string, { sender: string; role: string; text: string }> = {
        bajamar_sign_hoist: {
          sender: 'CARTEL DE MANTENIMIENTO',
          role: 'Aduana de Bajamar',
          text: '«Avería resuelta. Falta que funcione (derrama aprobada por 3 votos de 2).»',
        },
        sign_poligono_rotonda: {
          sender: 'PLACA DEL AYUNTAMIENTO DE CUENCA',
          role: 'Rotonda Central',
          text: '«PROHIBIDO APARCAR OPEL CORSA EN LA FUENTE. Multa: 2 Salcoins y baneo de fin de semana.»',
        },
        sign_poligono_desguace: {
          sender: 'PINTADA EN EL CONTENEDOR (+PRV)',
          role: 'Desguace Oeste',
          text: '«Hilo oficial: Cuánto consume minar Salcoin con el alternador de un 1.2 Swing al ralentí.»',
        },
        sign_poligono_juntas: {
          sender: 'ACTA DE LA SALA DE JUNTAS',
          role: 'Nave 4 · Don Rodrigo',
          text: '«Orden del día: 1) Subir alquiler del búnker. 2) Pagar a becarios con café nuclear.»',
        },
      };
      const entry = signTexts[inter.id] ?? {
        sender: 'PLACA DEL CANAL',
        role: 'Puerto Junco',
        text: '«Si la sirena suena, espere a que deje de sonar o busque cobertura, shur.»',
      };
      this.hud.showRadioDispatch({ id: `sign-${inter.id}`, ...entry }, 6600, true);
      return;
    }

    if (inter.kind === 'locked_storage_door') {
      const hasKey =
        this.raidBackpack.some((i) => i.itemId === 'item_keycard_aduana') ||
        this.raidSafeBox.some((i) => i.itemId === 'item_keycard_aduana');
      if (!hasKey) {
        this.audio.play('ui_cancel', 0.5, 0.04);
        this.hud.pushToast('Puerta cerrada: necesitas la Credencial de Almacén (Aduana) en tu Mochila o Caja Segura.');
        return;
      }
      this.raidWorld.triggerInteractable?.(inter.id);
      this.audio.play('power_switch', 0.58, 0.04);
      this.hud.pushToast('✓ Credencial aceptada: Almacén Blindado abierto.');
      return;
    }

    if (inter.kind === 'jlab_vault_door') {
      const hasRedCard =
        this.hasJlabKeycardInCurrentRaid ||
        Boolean(this.campaign.jlabKeycardSecured) ||
        this.raidBackpack.some((i) => i.itemId === 'item_keycard_jlab_red') ||
        this.raidSafeBox.some((i) => i.itemId === 'item_keycard_jlab_red');
      if (!hasRedCard) {
        this.audio.play('ui_cancel', 0.52, 0.04);
        this.hud.pushToast('Bóveda Roja bloqueada: recoge la Tarjeta Roja del Lab J en Servidores Oeste.');
        return;
      }
      this.raidWorld.triggerInteractable?.(inter.id);
      this.minimap.invalidateCache();
      this.audio.play('power_switch', 0.62, 0.04);
      this.triggerRadio('jlab_vault_opened');
      this.hud.pushToast('🔴 Tarjeta Roja aceptada: Bóveda de Contención abierta');
      return;
    }

    // Section 2: Cabin Console with Backup Plan if faulty!
    if (inter.kind === 'antenna_cabin') {
      if (this.bajamarWorld.isCabinConsoleFaulty()) {
        this.audio.play('ui_cancel', 0.55, 0.04);
        inter.used = true;
        inter.halo.visible = false;
        this.campaign.oosCabinConsoleFaultSeen = true;
        this.oosHighlightInteractableId = 'bajamar_antenna_exterior';
        syncCampaignJournal(this.campaign);
        this.updateRaidObjectivesHud();
        this.hud.showRadioDispatch(
          {
            id: 'oos-cabin-fault',
            sender: 'CONSOLA DE CABINA · FALLO',
            role: 'Plan de respaldo activado',
            text: 'Consola interior fuera de servicio (relé quemado). Objetivo actualizado: baja al Patio de Servicio y lee el identificador en el panel exterior.',
          },
          7800,
          true
        );
        this.hud.pushToast('⚠️ Consola interior fuera de servicio · Plan de respaldo: Panel exterior del Patio');
        return;
      }

      if (!this.raidWorld.triggerInteractable?.(inter.id)) return;
      this.oosDataInCurrentRaid = 'cabin';
      this.raidStats.oosDataKind = 'cabin';
      this.raidBackpack = this.raidBackpack.filter((i) => i.questKey !== 'oos_exterior' && i.questKey !== 'oos_cabin');
      this.raidBackpack.push(createAntennaDataItem('cabin'));
      this.audio.play('quest_complete', 0.6, 0.04);
      this.updateRaidObjectivesHud();
      this.hud.showRadioDispatch({
        id: 'oos-cabin-copied',
        sender: 'MARA · RADIO ANDÉN 6',
        role: 'Fragmento copiado',
        text: 'Recibo parte del volcado… ¡Es nuestra frecuencia de emergencia del Andén 6! Asómate a la pasarela este, elige tu salida y vuelve conmigo.',
      });
      this.hud.pushToast('✓ Fragmento de cabina copiado · Objetivo: Extrae y vuelve con Mara');
      return;
    }

    // Section 2: Exterior Check (always valid even with both machines off!)
    if (inter.kind === 'antenna_exterior') {
      if (!this.raidWorld.triggerInteractable?.(inter.id)) return;
      if (this.oosDataInCurrentRaid !== 'cabin') {
        this.oosDataInCurrentRaid = 'exterior';
        this.raidStats.oosDataKind = 'exterior';
        this.raidBackpack = this.raidBackpack.filter((i) => i.questKey !== 'oos_exterior');
        this.raidBackpack.push(createAntennaDataItem('exterior'));
      }
      this.oosHighlightInteractableId = null;
      this.audio.play('quest_complete', 0.56, 0.04);
      this.updateRaidObjectivesHud();
      this.hud.showRadioDispatch({
        id: 'oos-ext-read',
        sender: 'MARA · RADIO ANDÉN 6',
        role: 'Identificador confirmado',
        text: 'Con ese identificador nos basta para cerrar el encargo. Si no quieres subir a la cabina, extrae ya por la Rampa de Inspección y vuelve conmigo.',
      });
      this.hud.pushToast('✓ Identificador exterior leído · Objetivo: Extrae y vuelve con Mara');
      return;
    }

    const triggered = this.raidWorld.triggerInteractable?.(inter.id);
    if (!triggered) return;

    if (inter.kind === 'gate_control') {
      this.raidStats.alarmTriggered = true;
      this.campaign.l2StealthBonusFailed = true;
      this.audio.playShiftBell();
      this.extras.spawnSoundRipple(6, -5, 16, 0xf97316);
      this.soundPings.push({ x: 6, z: -5, life: 1.8, maxLife: 1.8, color: '#f97316' });
      const gateAlertPos = new THREE.Vector3(6, 0, -2.5);
      for (const enemy of this.enemies) {
        if (!enemy.isDead && enemy.root.position.distanceTo(gateAlertPos) <= 26) {
          enemy.notifySoundHeard(gateAlertPos, 40);
          enemy.forceAlertTo(gateAlertPos);
        }
      }
      this.updateRaidObjectivesHud();
      this.hud.pushToast('🔔 Portón abierto: la patrulla acude (bono de sigilo perdido; misión principal sigue activa)');
    } else if (inter.kind === 'mission_tape') {
      this.hasTapeInCurrentRaid = true;
      this.raidBackpack = this.raidBackpack.filter((i) => i.questKey !== 'night_tape');
      this.raidBackpack.push(createNightTapeItem());
      this.audio.play('pickup_item', 0.55, 0.04);
      this.updateRaidObjectivesHud();
      this.hud.pushToast('Cinta del turno de noche recogida · Extrae por la Rampa de Inspección');
      if (!this.paJokePlayed) {
        this.paJokePlayed = true;
        this.audio.playPaChime();
        this.hud.showRadioDispatch(
          {
            id: 'bajamar-pa-joke',
            sender: 'ALTAVOZ · ADUANA DE BAJAMAR',
            role: 'Aviso de Megafonía',
            text: '«Por su seguridad, queda prohibido evacuar durante una evacuación.»',
          },
          7400,
          true
        );
      }
    } else if (inter.kind === 'optional_parts') {
      this.hasPartsInCurrentRaid = true;
      this.raidBackpack = this.raidBackpack.filter((i) => i.questKey !== 'teo_parts');
      this.raidBackpack.push(createTeoPartsItem());
      // Tangible in-raid payoff: Teo remotely calibrates equipped armor!
      if (this.player.bodyArmor) {
        this.player.bodyArmor.durability = Math.min(
          this.player.bodyArmor.maxDurability,
          this.player.bodyArmor.durability + 25
        );
      }
      if (this.player.headArmor) {
        this.player.headArmor.durability = Math.min(
          this.player.headArmor.maxDurability,
          this.player.headArmor.durability + 20
        );
      }
      this.audio.play('pickup_item', 0.55, 0.04);
      this.hud.pushToast('Repuestos de Teo recogidos · +25 durabilidad reparada en campo al instante');
    } else if (inter.kind === 'corsa_glovebox') {
      this.hasCorsaKeyInCurrentRaid = true;
      this.raidStats.corsaGloveboxLooted = true;
      if (this.campaign.poligonoStage === 'accepted') this.campaign.poligonoStage = 'corsa_checked';
      this.raidBackpack = this.raidBackpack.filter((i) => i.itemId !== 'item_corsa_key');
      this.raidBackpack.push(createCorsaKeyItem());
      this.raidBackpack.push(
        makeLootItem('cash', {
          itemId: 'item_cash_tokens',
          id: 451,
          name: 'Fichas bajo el casete de Camela (350 ¤)',
          description: 'Escondidas en la guantera del Opel Corsa. Se ingresan al extraer.',
          value: 350,
          weight: 0.05,
          quality: 3,
          amount: 350,
          foundInRaid: true,
        })
      );
      this.audio.play('pickup_item', 0.62, 0.04);
      this.triggerRadio('poligono_corsa_looted');
      this.updateRaidObjectivesHud();
      this.hud.pushToast('🔑 Llave del Opel Corsa + 350 ¤ sacados de la guantera');
    } else if (inter.kind === 'substation_breaker') {
      this.raidStats.substationCut = true;
      this.minimap.invalidateCache();
      this.audio.play('power_switch', 0.65, 0.04);
      this.triggerRadio('poligono_laser_cut');
      this.extras.spawnSoundRipple(inter.position.x, inter.position.z, 18, 0x38bdf8);
      this.hud.pushToast('⚡ Diferencial bajado: barrera láser de Gestoría desactivada');
    } else if (inter.kind === 'salcoin_miner') {
      this.minersDestroyedInCurrentRaid++;
      this.raidStats.minersDestroyed = this.minersDestroyedInCurrentRaid;
      this.quests.recordMinerSabotaged();
      this.raidBackpack.push(
        makeLootItem('valuable', {
          itemId: 'item_val_salcoin_rig',
          id: 550,
          name: 'Gráfica RX-580 Chamuscada',
          description: 'Arrancada de un rack minero de Salcoin. Muy valiosa en tienda (1.180 ¤).',
          value: 1180,
          weight: 0.65,
          quality: 4,
          foundInRaid: true,
        })
      );
      if (this.bossRef && !this.bossRef.isDead) {
        this.bossRef.bodyArmor = Math.max(1.0, this.bossRef.bodyArmor - 1.0);
        this.bossRef.headArmor = Math.max(1.0, this.bossRef.headArmor - 0.75);
      }
      this.audio.play('glass_break', 0.6, 0.05);
      this.extras.spawnSoundRipple(inter.position.x, inter.position.z, 20, 0xfacc15);
      for (const enemy of this.enemies) {
        if (!enemy.isDead) enemy.notifySoundHeard(inter.position, 20);
      }
      this.triggerRadio('poligono_miner_down');
      this.updateRaidObjectivesHud();
      this.hud.pushToast(`💥 Rack Salcoin saboteado (${this.minersDestroyedInCurrentRaid}/2) + RX-580 (1.180 ¤)`);
    } else if (inter.kind === 'corsa_shortcut_door') {
      const hasCorsaKey =
        this.hasCorsaKeyInCurrentRaid ||
        Boolean(this.campaign.corsaKeySecured) ||
        this.raidBackpack.some((i) => i.itemId === 'item_corsa_key') ||
        this.raidSafeBox.some((i) => i.itemId === 'item_corsa_key');
      this.audio.play(hasCorsaKey ? 'ui_confirm' : 'glass_break', 0.6, 0.04);
      if (!hasCorsaKey) {
        this.extras.spawnSoundRipple(inter.position.x, inter.position.z, 22, 0xf97316);
        for (const enemy of this.enemies) {
          if (!enemy.isDead) enemy.notifySoundHeard(inter.position, 22);
        }
      }
      this.hud.pushToast(
        hasCorsaKey
          ? '🔑 Puerta lateral VIP abierta silenciosamente con la Llave del Corsa'
          : '💥 Puerta VIP forzada a patadas (patrullas cercanas alertadas)'
      );
    } else if (inter.kind === 'payroll_server') {
      this.hasPayrollInCurrentRaid = true;
      this.raidStats.payrollSecured = true;
      this.quests.recordPayrollCollected();
      this.raidBackpack = this.raidBackpack.filter((i) => i.itemId !== 'item_payroll_hdd');
      this.raidBackpack.push(createPayrollHddItem());
      this.audio.play('quest_complete', 0.62, 0.04);
      this.triggerRadio('poligono_payroll_taken');
      this.updateRaidObjectivesHud();
      this.hud.pushToast('💾 Disco Duro de Nóminas asegurado · Extrae y entrégaselo a Mara');
    } else if (inter.kind === 'stamp_machine') {
      this.raidStats.stampVerified = true;
      this.raidStats.exp += 250;
      this.audio.play('quest_complete', 0.58, 0.03);
      this.triggerRadio('poligono_stamp_done');
      this.hud.pushToast('📇 Modelo 303-Z compulsado (+250 EXP) · Pasa a liquidar a Don Rodrigo');
    } else if (inter.kind === 'jlab_med_station') {
      this.player.isBleeding = false;
      const h = this.player.heal(50);
      this.audio.play('use_medkit', 0.62, 0.04);
      this.hud.pushToast(`🏥 Estación Médica J-Lab: +${h} HP y sangrado detenido`);
    } else if (inter.kind === 'jlab_red_card_desk') {
      this.hasJlabKeycardInCurrentRaid = true;
      this.raidStats.jlabKeycardSecured = true;
      if (!this.raidBackpack.some((i) => i.itemId === 'item_keycard_jlab_red') && !this.raidSafeBox.some((i) => i.itemId === 'item_keycard_jlab_red')) {
        this.raidBackpack.push(createJlabRedKeycardItem(true));
      }
      this.audio.play('pickup_item', 0.62, 0.04);
      this.triggerRadio('jlab_red_card');
      this.updateRaidObjectivesHud();
      this.hud.pushToast('🔴 Tarjeta Roja del Lab J recogida · Abre la Bóveda Este');
    } else if (inter.kind === 'storm_pylon') {
      this.raidStats.stormPylonsDisabled = (this.raidStats.stormPylonsDisabled ?? 0) + 1;
      if (this.bossRef && !this.bossRef.isDead) {
        this.bossRef.bodyArmor = Math.max(1.5, this.bossRef.bodyArmor - 0.8);
        this.bossRef.headArmor = Math.max(1.5, this.bossRef.headArmor - 0.6);
      }
      this.audio.play('power_switch', 0.62, 0.04);
      this.extras.spawnSoundRipple(inter.position.x, inter.position.z, 18, 0xa855f7);
      this.triggerRadio('jlab_pylon_down');
      this.updateRaidObjectivesHud();
      this.hud.pushToast(`⚡ Pilón estabilizador apagado (${this.raidStats.stormPylonsDisabled}/2) · Radiación reducida`);
    } else if (inter.kind === 'storm_core_console') {
      this.hasStormCoreInCurrentRaid = true;
      this.raidStats.stormCoreDestroyed = true;
      this.raidBackpack = this.raidBackpack.filter((i) => i.itemId !== 'item_storm_core');
      this.raidBackpack.push(createStormCoreItem());
      this.quests.recordStormCoreShutdown();
      this.audio.play('quest_complete', 0.68, 0.03);
      this.triggerRadio('jlab_core_shutdown');
      this.updateRaidObjectivesHud();
      this.hud.pushToast('⚛️ ¡Núcleo 03:17 apagado! Teletransportador Norte acelerado (2.8s)');
    } else if (inter.kind === 'coffee_machine') {
      this.hasCoffeeInCurrentRaid = true;
      this.raidStats.coffeeSecured = true;
      this.raidBackpack = this.raidBackpack.filter((i) => i.itemId !== 'item_coffee_machine');
      this.raidBackpack.push(createCoffeeMachineItem());
      this.audio.play('pickup_item', 0.6, 0.04);
      this.triggerRadio('poligono_coffee_taken');
      this.updateRaidObjectivesHud();
      this.hud.pushToast('☕ Cafetera Nuclear guardada · Llévasela a Teo para instalar barra libre VIP');
    } else if (inter.kind === 'test_buoy') {
      this.raidStats.testBuoyChecked = true;
      this.audio.play('beacon_ping', 0.55, 0.04);
      this.updateRaidObjectivesHud();
      this.hud.pushToast('Baliza del Espigón Norte verificada · Extrae para cobrar el encargo.');
    } else if (inter.kind === 'one_way_drop') {
      // Idea 1: One-way drop from elevated archive walkway (-12.2, 1.6, -16.2) -> patio (-12.2, 0, -11.4)
      const dest = new THREE.Vector3(-12.2, 0, -11.4);
      this.audio.play('vault_hop', 0.55, 0.04);
      this.player.startForcedMove(dest, 0.44, 0.65);
      this.hud.pushToast('↓ Bajada de una sola dirección al patio (sin vuelta por aquí).');
    } else if (inter.kind === 'breakable_window') {
      // Ideas 2 & 8: Single loud glass break event using patrol hearing; passable silently afterwards!
      if (this.bajamarWorld.breakArchiveWindow()) {
        this.audio.play('glass_break', 0.72, 0.04);
        this.raidStats.windowBrokenThisRaid = true;
        this.raidStats.routeTag = 'window_break';
        const winPos = new THREE.Vector3(-12.5, 0, -5.0);
        this.extras.spawnSoundRipple(winPos.x, winPos.z, 24, 0x38bdf8);
        this.soundPings.push({ x: winPos.x, z: winPos.z, life: 2.0, maxLife: 2.0, color: '#38bdf8' });
        let alerted = 0;
        for (const enemy of this.enemies) {
          if (!enemy.isDead && enemy.notifySoundHeard(winPos, 24)) alerted++;
        }
        this.hud.showSubtitle(
          `[CRISTAL ROTO] Entrada rápida abierta (~40 s ahorrados) · ${alerted} patrulla${alerted === 1 ? '' : 's'} oyeron el ruido.`,
          4800
        );
        this.hud.pushToast(`💥 Ventana del archivo rota (${alerted} patrullas cercanas alertadas).`);
      }
    } else if (inter.kind === 'exterior_ladder_latch') {
      // Idea 5: Unlock permanent exterior staircase from inside -> immediately registers campaign milestone!
      if (this.bajamarWorld.unlockExteriorLadder()) {
        this.audio.play('ladder_latch', 0.68, 0.03);
        const isChallenge = this.activeRuleset.mode !== 'campaign';
        if (!isChallenge && !this.campaign.worldState.exteriorLadderUnlocked) {
          this.campaign.worldState.exteriorLadderUnlocked = true;
          syncCampaignJournal(this.campaign);
          this.persistProfile();
        }
        this.hud.showSubtitle(
          '[ATAJO PERMANENTE] Seguro de la escalera exterior liberado · Seguirá abierta en futuras incursiones.',
          5200
        );
        this.hud.pushToast('✓ Escalera exterior abierta para siempre (visible en escena, colisiones y mapa).');
      }
    } else if (inter.kind === 'annex_service_door') {
      this.clearHeldInputs();
      const knowsCode = this.campaign.worldState.discoveredNoteIds.includes('note_annex_code');
      this.hud.openAnnexDoorModal(knowsCode);
    } else if (inter.kind === 'readable_note') {
      this.audio.play('ui_confirm', 0.45, 0.04);
      const noteData = FIELD_NOTES[inter.id];
      if (this.activeRuleset.mode === 'campaign' && !this.campaign.worldState.discoveredNoteIds.includes(inter.id)) {
        this.campaign.worldState.discoveredNoteIds.push(inter.id);
        syncCampaignJournal(this.campaign);
        this.persistProfile();
      }
      this.hud.showRadioDispatch(
        {
          id: `read-${inter.id}`,
          sender: noteData?.sender ?? (inter.id === 'note_annex_code' ? 'NOTA DE TURNO · CÓDIGO 4719' : 'NOTA DEL CANAL'),
          role: noteData?.title ?? 'Guardada en tu Diario y Códice [J]',
          text:
            noteData?.text ??
            (inter.id === 'note_annex_code'
              ? '«Cerrojo de la puerta de servicio del Anexo Este: 4719. Si no entra, alguien volvió a usar palanca.»'
              : '«Paso a nado entre peldaños amarillos del canal: lento, arma guardada y sin alertas.»'),
        },
        7200,
        true
      );
      this.hud.pushToast(`📝 ${noteData?.toast ?? 'Nota guardada en Diario y Códice [J].'}`);
    } else if (inter.kind === 'contraband_cache') {
      this.raidWorld.triggerInteractable?.(inter.id);
      if (!this.secondaryEventDone) {
        this.secondaryEventDone = true;
        this.raidStats.secondaryEventCompleted = true;
        this.raidStats.contrabandSecured = (this.raidStats.contrabandSecured ?? 0) + 1;
        const ev = getSecondaryEventForSector(this.activeSector);
        this.raidStats.exp += ev.rewardExp;
        const contrabandItem = makeLootItem('contraband', {
          itemId: `item_${ev.id}`,
          id: 9810,
          name: `${ev.title} (${ev.rewardCash} ¤)`,
          description: 'Alijo recuperado del evento de sector. Asegura su valor extrayendo con él.',
          value: ev.rewardCash,
          weight: 0.7,
          quality: 5,
          foundInRaid: true,
        });
        const bpCap = getBackpackCapacity(this.profile);
        if (this.raidBackpack.length < bpCap) {
          this.raidBackpack.push(contrabandItem);
          this.player.updateCarryWeight(this.raidBackpack);
        } else {
          this.profile.rubles += Math.round(ev.rewardCash * 0.6);
        }
        this.player.ammoReserves.inc += 12;
        this.audio.play('quest_complete', 0.62, 0.04);
        this.hud.pushToast(`★ ${ev.title} completado: +${ev.rewardExp} EXP · +12 INC · ${ev.rewardCash} ¤`);
      }
    } else if (inter.kind === 'graffiti_wall') {
      this.clearHeldInputs();
      const surfaceId = inter.id.replace('graffiti_', '');
      const surf = this.bajamarWorld.graffitiSurfaces.find((s) => s.surfaceId === surfaceId);
      if (surf) {
        this.hud.openGraffitiModal(
          surf.surfaceId,
          surf.label,
          this.campaign.worldState.graffitiMarks.length,
          4
        );
      }
    } else if (inter.kind === 'vault_fence') {
      // Idea 14: Vault designed low fence (supports diagonal approach + landing-space verification!)
      const fenceId = inter.id.replace('interact_', '');
      const f = this.bajamarWorld.vaultFences.find((vf) => vf.id === fenceId);
      if (f) {
        const pPos = this.player.root.position;
        const side = pPos.z < f.z ? 1 : -1;
        const landX = THREE.MathUtils.clamp(pPos.x, f.x - f.w / 2 + 0.5, f.x + f.w / 2 - 0.5);
        const landZ = f.z + side * 1.35;
        if (!this.bajamarWorld.canLandAt(landX, landZ, 0.45)) {
          this.audio.play('ui_cancel', 0.48, 0.04);
          this.hud.pushToast('⚠️ No puedes saltar: el espacio de aterrizaje al otro lado está bloqueado.');
          return;
        }
        const landY = this.bajamarWorld.getGroundHeight(landX, landZ);
        this.audio.play('vault_hop', 0.52, 0.05);
        this.player.startForcedMove(new THREE.Vector3(landX, landY, landZ), 0.42, 0.72);
        this.raidStats.vaultsPerformed = (this.raidStats.vaultsPerformed ?? 0) + 1;
        this.extras.spawnSoundRipple(f.x, f.z, 9, 0xfacc15);
        for (const enemy of this.enemies) enemy.notifySoundHeard(pPos, 9);
      }
    } else if (inter.kind === 'ladder_mount') {
      const mountId = inter.id.replace('interact_', '');
      const lm = this.bajamarWorld.ladderMounts.find((m) => m.id === mountId);
      if (!lm) return;
      if (!lm.deployed) {
        if (this.portableLadderCharges <= 0) {
          this.audio.play('ui_cancel', 0.45, 0.04);
          this.hud.pushToast('Ya desplegaste tu escalera portátil en esta incursión (1 por salida).');
          return;
        }
        this.portableLadderCharges--;
        this.bajamarWorld.deployPortableLadder(lm.id);
        this.raidStats.portableLadderUsed = true;
        this.audio.play('ladder_latch', 0.58, 0.04);
        this.hud.pushToast(`🪜 Escalera portátil fijada: ${lm.label}. Pulsa [E] otra vez para cruzar.`);
      } else {
        const pPos = this.player.root.position;
        const dFrom = pPos.distanceTo(lm.from);
        const dTo = pPos.distanceTo(lm.to);
        const dest = dFrom <= dTo ? lm.to : lm.from;
        this.audio.play('vault_hop', 0.48, 0.04);
        this.player.startForcedMove(dest.clone(), 0.55, 0.35);
      }
    } else if (inter.kind === 'teo_photo') {
      this.hasTeoPhotoInCurrentRaid = true;
      this.raidBackpack = this.raidBackpack.filter((i) => i.questKey !== 'teo_photo');
      this.raidBackpack.push(createTeoPhotoItem());
      this.audio.play('pickup_item', 0.55, 0.04);
      this.hud.pushToast('📷 Foto de la cabina recogida · Extrae y llévasela a Teo (favor personal).');
    } else if (inter.kind === 'braulio_fuse') {
      this.hasBraulioFuseInCurrentRaid = true;
      this.raidBackpack = this.raidBackpack.filter((i) => i.questKey !== 'braulio_fuse');
      this.raidBackpack.push(createBraulioFuseItem());
      this.audio.play('pickup_item', 0.55, 0.04);
      this.hud.pushToast('⚡ Fusible térmico recogido · Extrae y llévaselo a Braulio antes de que se marche.');
    } else if (inter.kind === 'rumor_clue') {
      this.audio.play('ui_confirm', 0.42, 0.04);
      this.hud.showRadioDispatch(
        {
          id: 'rumor-clue-read',
          sender: 'INFORME DEL TURNO ANTERIOR',
          role: 'Rumor desmentido en el sector',
          text: this.bajamarWorld.getRumorClueText(),
        },
        6800,
        true
      );
    } else if (inter.kind === 'shortcut_beacon') {
      this.raidStats.beaconActivated = true;
      this.audio.play('beacon_ping', 0.62, 0.04);
      this.extras.spawnSoundRipple(inter.position.x, inter.position.z, 26, 0xf97316);
      for (const enemy of this.enemies) {
        if (!enemy.isDead) enemy.notifySoundHeard(inter.position, 28);
      }
      this.triggerRadio('beacon_activated');
      this.hud.pushToast('📡 Baliza rápida activada (extracción en 2,2 s · patrullas alertadas)');
    }
  }

  private abandonRaid(): void {
    if (this.mode !== 'raid' || this.raidEnded) {
      this.enterBunker(false);
      return;
    }
    this.finishRaid('abandoned');
  }

  private finishRaid(outcome: 'extracted' | 'dead' | 'abandoned'): void {
    if (this.raidEnded || this.mode !== 'raid') return;
    this.raidEnded = true;
    this.phase = 'results';
    this.clearHeldInputs();
    this.extractTimer = 0;
    this.evacBeepAccum = 0;
    this.hud.updateExtraction(false, '', 0, 0);
    this.hud.updateLootPrompt(null);
    this.vfx.updateLaser(false);

    let extraNote: string | undefined;
    const c = this.campaign;

    const isChallenge = this.activeRuleset.mode !== 'campaign';
    const hadDroppedBagAtEnd = this.droppedBackpack !== null;
    const droppedItems = this.droppedBackpack ? this.droppedBackpack.items.map((i) => ({ ...i })) : [];
    const tapeInCarriedBag = this.raidBackpack.some((i) => i.questKey === 'night_tape');
    const tapeLeftBehind = droppedItems.some((i) => i.questKey === 'night_tape');
    const partsInCarriedBag = this.raidBackpack.some((i) => i.questKey === 'teo_parts');
    const photoInCarriedBag = this.raidBackpack.some((i) => i.questKey === 'teo_photo');
    this.raidStats.backpackWeightAtExtract = this.raidBackpack.reduce((s, it) => s + it.weight * Math.max(1, it.amount), 0);

    if (outcome === 'extracted') {
      // Polish #30: Extraction closing beat! Stop evac beep, duck exterior ambient, play sign-off radio!
      this.audio.duckAmbientForExtraction();
      this.audio.play('evac_success', 0.62, 0.02);
      this.audio.play('radio_squelch', 0.45, 0.04);

      if (!isChallenge) {
        const ws = c.worldState;
        if (this.activeSector === 'zona_cero') {
          if (c.l2Stage === 'locked') {
            c.l2Stage = 'available';
            extraNote = 'Registro asegurado: entrega el registro a Mara junto a la radio.';
          }
        } else if (this.activeSector === 'aduana_bajamar') {
          const notes: string[] = [];
          if (this.hasTapeInCurrentRaid && tapeInCarriedBag && c.l2Stage === 'accepted') {
            c.l2Stage = 'tape_secured';
            c.l2StealthBonusFailed = this.raidStats.alarmTriggered;
            notes.push('Cinta del turno de noche asegurada en Andén 6.');
          } else if (tapeLeftBehind) {
            notes.push('⚠️ Dejaste la mochila con la Cinta en Bajamar: la Cinta NO se aseguró.');
          }
          if (this.oosDataInCurrentRaid && c.oosStage === 'accepted') {
            c.oosStage = this.oosDataInCurrentRaid === 'cabin' ? 'data_cabin' : 'data_exterior';
            this.profile.lastSafePoint = 'Andén 6 · Datos de antena pendientes de entregar a Mara';
            notes.push(
              this.oosDataInCurrentRaid === 'cabin'
                ? 'Fragmento de frecuencia de la cabina asegurado · Vuelve con Mara.'
                : 'Identificador exterior de la antena asegurado · Vuelve con Mara.'
            );
          }
          if (this.hasPartsInCurrentRaid && partsInCarriedBag) {
            c.optionalPartsSecured = true;
            notes.push('Repuestos de Teo asegurados.');
          }
          if (this.hasTeoPhotoInCurrentRaid && photoInCarriedBag && ws.teoPhotoStage === 'accepted') {
            ws.teoPhotoStage = 'secured';
            notes.push('Foto personal de Teo asegurada.');
          }
          if (this.raidStats.testBuoyChecked && c.testMissionState === 'available') {
            c.testMissionState = 'done_unclaimed';
            notes.push('Baliza del Espigón Norte lista para cobrar.');
          }
          // Idea 8: Persistent damage confirmed ONLY on extraction!
          if (this.bajamarWorld.archiveWindowBroken && !ws.archiveWindowBroken) {
            ws.archiveWindowBroken = true;
            notes.push('Daño confirmado: la ventana del archivo quedará rota en futuras incursiones.');
          }
          if (this.bajamarWorld.annexDoorBreachedThisRaid && !ws.annexDoorBreached) {
            ws.annexDoorBreached = true;
            notes.push('Daño confirmado: la puerta de servicio del anexo quedará forzada.');
          }
          // Idea 6: Single transition for Reactive Customs Outpost
          if (!ws.outpostTransitionApplied) {
            if (this.outpostGuardsTotal > 0 && this.outpostGuardsKilled >= this.outpostGuardsTotal && !this.raidStats.alarmTriggered) {
              ws.outpostState = 'abandoned';
              ws.outpostTransitionApplied = true;
              notes.push('Puesto del muelle desalojado: quedará abandonado en tu próxima salida.');
            } else if (this.raidStats.alarmTriggered) {
              ws.outpostState = 'fortified';
              ws.outpostTransitionApplied = true;
              notes.push('Alarma en Bajamar: el puesto del muelle quedará fortificado la próxima vez.');
            }
          }
          // Idea 4: Lina escort rescue check
          if (this.escortSurvivor?.state === 'rescued') {
            ws.linaEscortOutcome = 'rescued';
            notes.push('Lina rescatada: te espera en el Andén 6.');
          } else if (this.escortSurvivor?.state === 'dead') {
            ws.linaEscortOutcome = 'failed';
          }
          if (notes.length > 0) extraNote = notes.join(' ');
        } else if (this.activeSector === 'poligono_sal') {
          const pNotes: string[] = [];
          const hasCorsaKeyExtracted =
            this.hasCorsaKeyInCurrentRaid ||
            this.raidBackpack.some((i) => i.itemId === 'item_corsa_key') ||
            this.raidSafeBox.some((i) => i.itemId === 'item_corsa_key');
          const hasPayrollExtracted =
            this.hasPayrollInCurrentRaid ||
            this.raidBackpack.some((i) => i.itemId === 'item_payroll_hdd') ||
            this.raidSafeBox.some((i) => i.itemId === 'item_payroll_hdd');
          const hasRodrigoSealExtracted =
            this.hasRodrigoSealInCurrentRaid ||
            Boolean(this.raidStats.poligonoBossKilled) ||
            this.raidBackpack.some((i) => i.itemId === 'item_rodrigo_seal') ||
            this.raidSafeBox.some((i) => i.itemId === 'item_rodrigo_seal');
          const hasCoffeeExtracted =
            this.hasCoffeeInCurrentRaid ||
            this.raidBackpack.some((i) => i.itemId === 'item_coffee_machine') ||
            this.raidSafeBox.some((i) => i.itemId === 'item_coffee_machine');

          if (this.raidStats.corsaGloveboxLooted || hasCorsaKeyExtracted) {
            c.corsaGloveboxOpened = true;
            c.corsaKeySecured = true;
            markTrophyDelivered(c, 'corsa_key');
            pNotes.push('Llave del Opel Corsa registrada.');
          }
          if (this.minersDestroyedInCurrentRaid >= 2) {
            c.minersSabotaged = true;
            pNotes.push('Racks Salcoin saboteados.');
          }
          if (hasPayrollExtracted) {
            c.payrollExtracted = true;
            pNotes.push('Disco Duro de Nóminas asegurado: entrégaselo a Mara.');
          }
          if (hasRodrigoSealExtracted) {
            c.rodrigoBossDefeated = true;
            if (c.poligonoStage !== 'completed') c.poligonoStage = 'rodrigo_down';
            pNotes.push('Sello de Don Rodrigo asegurado: habla con Mara.');
          }
          if (hasCoffeeExtracted && !c.coffeeMachineInstalled) {
            c.coffeeMachineInstalled = true;
            c.coffeeTonicReady = true;
            markTrophyDelivered(c, 'coffee_machine');
            pNotes.push('¡Cafetera Nuclear montada junto a Teo en Andén 6!');
          }
          // Strip converted Sector 03 quest trophies from bag/safebox so slots stay free
          this.raidBackpack = this.raidBackpack.filter(
            (i) =>
              i.itemId !== 'item_payroll_hdd' &&
              i.itemId !== 'item_coffee_machine' &&
              i.itemId !== 'item_rodrigo_seal' &&
              i.itemId !== 'item_corsa_key'
          );
          this.raidSafeBox = this.raidSafeBox.filter(
            (i) =>
              i.itemId !== 'item_payroll_hdd' &&
              i.itemId !== 'item_coffee_machine' &&
              i.itemId !== 'item_rodrigo_seal' &&
              i.itemId !== 'item_corsa_key'
          );
          if (pNotes.length > 0) extraNote = pNotes.join(' ');
        } else if (this.activeSector === 'jlab_tormenta') {
          const jNotes: string[] = [];
          const hasCardExtracted =
            this.hasJlabKeycardInCurrentRaid ||
            this.raidBackpack.some((i) => i.itemId === 'item_keycard_jlab_red') ||
            this.raidSafeBox.some((i) => i.itemId === 'item_keycard_jlab_red');
          const hasCoreExtracted =
            this.hasStormCoreInCurrentRaid ||
            Boolean(this.raidStats.stormCoreDestroyed) ||
            this.raidBackpack.some((i) => i.itemId === 'item_storm_core') ||
            this.raidSafeBox.some((i) => i.itemId === 'item_storm_core');
          const hasKokoExtracted =
            this.hasKokoDriveInCurrentRaid ||
            Boolean(this.raidStats.kokoBossKilled) ||
            this.raidBackpack.some((i) => i.itemId === 'item_koko_drive') ||
            this.raidSafeBox.some((i) => i.itemId === 'item_koko_drive');

          if (hasCardExtracted) {
            c.jlabKeycardSecured = true;
            jNotes.push('Tarjeta Roja del Lab J registrada.');
          }
          if (hasCoreExtracted) {
            c.stormCoreDestroyed = true;
            if (c.jlabStage && c.jlabStage !== 'completed') c.jlabStage = 'core_shutdown';
            jNotes.push('Núcleo Colapsado 03:17 asegurado.');
          }
          if (hasKokoExtracted) {
            c.kokoBossDefeated = true;
            if (c.jlabStage && c.jlabStage !== 'completed') c.jlabStage = 'boss_down';
            jNotes.push('Koko Tormenta derrotado (habla con Mara para cerrar el Epílogo).');
          }
          this.raidBackpack = this.raidBackpack.filter(
            (i) => i.itemId !== 'item_storm_core' && i.itemId !== 'item_koko_drive'
          );
          this.raidSafeBox = this.raidSafeBox.filter(
            (i) => i.itemId !== 'item_storm_core' && i.itemId !== 'item_koko_drive'
          );
          if (jNotes.length > 0) extraNote = jNotes.join(' ');
        }

        c.linaSupplyClaimedThisCycle = false;
        // Idea 20: Braulio countdown advances ONLY on completed raids (never wall-clock closed time!)
        if (ws.braulioStage === 'warned' && !this.hasBraulioFuseInCurrentRaid) {
          ws.braulioWarningRaidsRemaining = Math.max(0, ws.braulioWarningRaidsRemaining - 1);
          if (ws.braulioWarningRaidsRemaining === 0) {
            ws.braulioStage = 'departed';
            extraNote = `${extraNote ? `${extraNote} ` : ''}Braulio cumplió su plazo y se marchó del Andén 6 dejando una nota.`;
          }
        }
        syncCampaignJournal(c);
      }

      this.hud.showRadioDispatch({
        id: 'extract-signoff',
        sender: 'MARA · RADIO ANDÉN 6',
        role: isChallenge ? 'Modo Reto · Sin cambios en campaña' : 'Esclusa cerrada',
        text: extraNote ? `Dentro y a salvo, Nueve. ${extraNote}` : 'Esclusa sellada. Bienvenido de vuelta al Andén 6.',
      });
      } else {
      if (outcome === 'dead') {
        this.audio.playDeathStinger();
      }
      if (!isChallenge) {
        if (this.hasTapeInCurrentRaid) {
          c.deathsWithTape++;
          extraNote = 'Caíste antes de extraer: la cinta vuelve al archivo elevado para tu siguiente intento.';
        } else if (this.oosDataInCurrentRaid) {
          extraNote = 'Caíste antes de extraer: puedes repetir la investigación de la antena en Bajamar.';
        }
        if (this.escortSurvivor?.state === 'dead') {
          c.worldState.linaEscortOutcome = 'failed';
        }
        syncCampaignJournal(c);
      }
    }

    // Idea 17: Update real lifetime stats for reactive NPC commentary
    if (!isChallenge) {
      this.profile.stats.lastOutcome = outcome;
      this.profile.stats.lastWeaponUsed = this.player.activeWeapon.stats.modelKey;
      if (this.raidStats.routeTag) this.profile.stats.lastRouteTag = this.raidStats.routeTag;
      if (outcome === 'extracted' && !this.raidStats.alarmTriggered) {
        this.profile.stats.stealthExtracts = (this.profile.stats.stealthExtracts ?? 0) + 1;
      }
      if (outcome === 'dead') this.profile.stats.lastDeathArea = this.currentPoiName;
      this.profile.stats.raidsSinceComment = (this.profile.stats.raidsSinceComment ?? 0) + 1;
    }

    const report = settleRaidOutcome(this.profile, {
      outcome,
      raidBackpack: this.raidBackpack,
      droppedBackpackItems: droppedItems,
      raidSafeBox: this.raidSafeBox,
      raidEquippedSlots: [this.player.weapons[0].stats.modelKey, this.player.weapons[1].stats.modelKey],
      raidBodyArmor: this.player.bodyArmor,
      raidHeadArmor: this.player.headArmor,
      raidApAmmoRounds: this.player.apAmmoRounds,
      raidAmmoReserves: this.player.ammoReserves,
      raidAmmoType: this.player.ammoType,
      difficultyId: this.settings.difficulty ?? 'estandar',
      raidStats: {
        elapsedSec: this.raidStats.elapsedSec,
        kills: this.raidStats.kills,
        bossKilled: this.raidStats.bossKilled,
        containersOpened: this.raidStats.containersOpened,
        exp: this.raidStats.exp,
        shotsFired: this.raidStats.shotsFired,
        shotsHit: this.raidStats.shotsHit,
        headshots: this.raidStats.headshots,
        beaconActivated: this.raidStats.beaconActivated,
        minersDestroyed: this.raidStats.minersDestroyed ?? 0,
        poligonoBossKilled: Boolean(this.raidStats.poligonoBossKilled),
        payrollSecured: Boolean(this.raidStats.payrollSecured || this.hasPayrollInCurrentRaid),
        coffeeSecured: Boolean(this.raidStats.coffeeSecured || this.hasCoffeeInCurrentRaid),
        jlabKeycardSecured: Boolean(this.raidStats.jlabKeycardSecured || this.hasJlabKeycardInCurrentRaid),
        stormPylonsDisabled: this.raidStats.stormPylonsDisabled ?? 0,
        stormCoreDestroyed: Boolean(this.raidStats.stormCoreDestroyed || this.hasStormCoreInCurrentRaid),
        kokoBossKilled: Boolean(this.raidStats.kokoBossKilled || this.hasKokoDriveInCurrentRaid),
      },
      extraNote,
      weaponNameLookup: (k) => this.db.weaponsByKey[k].name,
    });

    if (report) {
      // Idea 28: Playstyle Titles + Idea 30: Local Extraction Postcard data + Death Coaching Tips
      const titles = evaluatePlaystyleTitles(this.raidStats, outcome, hadDroppedBagAtEnd);
      report.titles = titles;
      report.difficultyId = this.settings.difficulty ?? 'estandar';
      if (outcome === 'dead' || outcome === 'abandoned') {
        const tideSnap =
          this.activeSector === 'aduana_bajamar'
            ? this.bajamarWorld.getTideSnapshot(this.player.root.position)
            : null;
        const acc =
          this.raidStats.shotsFired > 0
            ? Math.round((this.raidStats.shotsHit / this.raidStats.shotsFired) * 100)
            : 0;
        report.deathCoachTips = buildDeathCoachTips({
          outcome,
          sectorId: this.activeSector,
          difficultyId: report.difficultyId,
          hasBodyArmor: Boolean(this.player.bodyArmor && this.player.bodyArmor.durability > 0),
          wasBleeding: this.player.isBleeding,
          lowEnergyOrWater: this.player.energy < 35 || this.player.water < 35,
          inFloodedCanal: Boolean(tideSnap?.playerInFloodedCanal || this.player.isSwimming),
          accuracyPct: acc,
          shotsFired: this.raidStats.shotsFired,
          overweight: this.player.weightState.tier === 'pesado' || this.player.weightState.tier === 'sobrepeso',
          nearBoss: this.nearbyBossDuringCombat,
          usedSpecialAmmo: (this.raidStats.ammoSpecialShots ?? 0) > 0,
        });
      }
      const postcard: RaidPostcardData = {
        sectorName: SECTORS[this.activeSector].name,
        dateLabel: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }),
        durationSec: this.raidStats.elapsedSec,
        outcome,
        routePoints: [...this.routeTrail, [this.player.root.position.x, this.player.root.position.z]],
        arenaHalfSize: this.raidWorld.arenaHalfSize,
        quote:
          this.lastInterceptedRadio ||
          (outcome === 'extracted'
            ? 'Por su seguridad, queda prohibido evacuar durante una evacuación.'
            : 'Fallecido de nuevo según RR. HH., pero con la Caja Segura intacta.'),
        titles,
        rulesetLabel: this.activeRuleset.seedLabel,
      };
      report.postcard = postcard;
    }

    this.clearDroppedBackpackEntity();
    this.clearEscortEntity();
    this.occlusion.reset();
    this.navGrid = null;
    // Not forced: if another tab saved meanwhile, the conflict modal lets the player choose
    // instead of silently overwriting that tab's progress with this raid's results.
    this.persistProfile();
    this.hud.updateProfileHeader(this.profile);
    if (report) {
      this.hud.showRaidSettlementModal(report);
    }
  }

  /** Polish #45: Pick single focused interactable OR container based on distance & aim alignment */
  private updateFocusedInteraction(): void {
    this.focusedInteractable = null;
    this.focusedContainer = null;

    const pPos = this.player.root.position;
    let bestScore = Infinity;

    for (const inter of this.raidWorld.interactables) {
      if ((inter.used && !inter.reusable) || !inter.mesh.visible) continue;
      const maxR = inter.kind === 'gate_control' ? 5.2 : inter.radius;
      const d = Math.hypot(inter.position.x - pPos.x, inter.position.z - pPos.z);
      if (d > maxR) continue;
      const dx = inter.position.x - pPos.x;
      const dz = inter.position.z - pPos.z;
      const aimDot = d > 0.05 ? (dx * this.player.aimDirection.x + dz * this.player.aimDirection.z) / d : 1;
      const score = d - aimDot * 0.65;
      if (score < bestScore) {
        bestScore = score;
        this.focusedInteractable = inter;
        this.focusedContainer = null;
      }
    }

    for (const c of this.containers) {
      if (c.items.length === 0) continue;
      const d = c.position.distanceTo(pPos);
      if (d > 2.8) continue;
      const dx = c.position.x - pPos.x;
      const dz = c.position.z - pPos.z;
      const aimDot = d > 0.05 ? (dx * this.player.aimDirection.x + dz * this.player.aimDirection.z) / d : 1;
      const score = d - aimDot * 0.65 + 0.15;
      if (score < bestScore) {
        bestScore = score;
        this.focusedInteractable = null;
        this.focusedContainer = c;
      }
    }
  }

  private updateAiming(): void {
    this.aimPlane.constant = -(this.player.root.position.y + 0.9);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    this.raycaster.ray.intersectPlane(this.aimPlane, this.aimWorldPoint);

    this.aimingEnemyHead = false;
    this.aimHeadTarget = null;
    this.aimAssistTarget = null;

    if (this.mode !== 'raid') {
      this.aimShotPoint.copy(this.aimWorldPoint);
      return;
    }

    let bestHead = Infinity;
    for (const enemy of this.enemies) {
      if (enemy.isDead || !enemy.root.visible) continue;
      const distToRay = this.raycaster.ray.distanceToPoint(enemy.getHeadWorldCenter());
      if (distToRay <= (enemy.isBoss ? 0.68 : 0.56) && distToRay < bestHead) {
        bestHead = distToRay;
        this.aimHeadTarget = enemy;
      }
    }
    if (this.aimHeadTarget) {
      this.aimingEnemyHead = true;
      this.aimAssistTarget = this.aimHeadTarget;
    } else {
      let bestBody = Infinity;
      for (const enemy of this.enemies) {
        if (enemy.isDead || !enemy.root.visible) continue;
        const distToRay = this.raycaster.ray.distanceToPoint(enemy.getBodyWorldCenter());
        if (distToRay <= enemy.radius + 0.24 && distToRay < bestBody) {
          bestBody = distToRay;
          this.aimAssistTarget = enemy;
        }
      }
    }

    if (this.aimAssistTarget) {
      this.aimShotPoint.set(
        this.aimAssistTarget.root.position.x,
        this.aimAssistTarget.root.position.y + 0.9,
        this.aimAssistTarget.root.position.z
      );
    } else {
      this.aimShotPoint.copy(this.aimWorldPoint);
    }
  }

  private countCarriedGrenades(): number {
    return [...this.liveBackpack, ...this.liveSafeBox].filter((i) => i.kind === 'grenade').length;
  }

  private consumeCarriedGrenade(): boolean {
    for (const list of [this.liveBackpack, this.liveSafeBox]) {
      const idx = list.findIndex((i) => i.kind === 'grenade');
      if (idx >= 0) {
        list.splice(idx, 1);
        return true;
      }
    }
    return false;
  }

  private tryThrowPlayerGrenade(): void {
    if (this.player.isDead || this.player.isDashing) return;
    if (!this.consumeCarriedGrenade()) {
      this.hud.pushToast('No te quedan granadas.');
      return;
    }
    this.extras.throwGrenade(this.player.root.position, this.aimWorldPoint, 'player');
  }

  private flashDirectionFromWorldPos(attackerPos: THREE.Vector3): void {
    const pScr = this.projectToScreen(this.player.root.position.clone().setY(1));
    const aScr = this.projectToScreen(attackerPos.clone().setY(1));
    const angleDeg = (Math.atan2(aScr.y - pScr.y, aScr.x - pScr.x) * 180) / Math.PI + 90;
    this.hud.flashDamageDirection(angleDeg);
  }

  private handleEnemyKilled(enemy: EnemyDuck, reasonLabel?: string): void {
    this.raidStats.kills++;
    this.raidStats.exp += enemy.preset.exp;
    if (reasonLabel === '¡Cuchillo!' || reasonLabel === '¡Estocada!') {
      this.raidStats.meleeKills = (this.raidStats.meleeKills ?? 0) + 1;
      if (this.player.buildModifiers.meleeKillHeal > 0) {
        const healed = this.player.heal(this.player.buildModifiers.meleeKillHeal);
        if (healed > 0) this.hud.pushToast(`🔪 +${healed} PV por remate Filo Cortosal`);
      }
    } else if (this.activeRuleset.mode === 'campaign') {
      const wKey = this.player.activeWeapon.stats.modelKey;
      this.profile.stats.weaponKills[wKey] = (this.profile.stats.weaponKills[wKey] ?? 0) + 1;
    }
    if (this.activeSector === 'aduana_bajamar' && Math.hypot(enemy.root.position.x - 14, enemy.root.position.z - 6) <= 16) {
      this.outpostGuardsKilled++;
    }
    this.hitstopTimer = Math.max(this.hitstopTimer, enemy.isBoss ? 0.065 : 0.036);
    if (enemy.isBoss) {
      this.raidStats.bossKilled = true;
      if (this.activeSector === 'jlab_tormenta') {
        this.raidStats.kokoBossKilled = true;
        this.hasKokoDriveInCurrentRaid = true;
        this.triggerRadio('jlab_koko_down');
      } else if (this.activeSector === 'poligono_sal') {
        this.raidStats.poligonoBossKilled = true;
        this.hasRodrigoSealInCurrentRaid = true;
        this.triggerRadio('poligono_rodrigo_down');
      } else {
        this.triggerRadio('boss_down');
      }
    }
    if (!enemy.lootDropped) {
      enemy.lootDropped = true;
      this.spawnEnemyDropContainer(enemy);
    }
    this.quests.recordKill(enemy.isBoss, this.activeSector);
    this.updateRaidObjectivesHud();
    this.hud.pushToast(
      reasonLabel ? `${reasonLabel} ${enemy.preset.nombre}` : `${enemy.preset.nombre} abatido (+${enemy.preset.exp} EXP)`
    );
  }

  private handleExplosion(ev: ExplosionEvent): void {
    if (!this.settings.reducedCameraMotion) {
      this.cameraShake = Math.min(0.85, this.cameraShake + (ev.sourceKind === 'barrel' ? 0.62 : 0.48));
    }
    for (const enemy of this.enemies) enemy.notifySoundHeard(ev.pos, 32);
    for (const enemy of this.enemies) {
      if (enemy.isDead) continue;
      const dist = enemy.root.position.distanceTo(ev.pos);
      if (dist <= ev.radius + enemy.radius) {
        const falloff = Math.max(0.25, 1 - dist / (ev.radius + 0.8));
        const dmg = Math.round(ev.maxDamage * falloff * (2 / (Math.max(0, enemy.bodyArmor - 3.5) + 2)));
        const killed = enemy.applyDamage(dmg, ev.pos);
        const scr = this.projectToScreen(enemy.getHeadWorldCenter().add(new THREE.Vector3(0, 0.5, 0)));
        if (scr.visible) this.hud.spawnDamageNumber(scr.x, scr.y, dmg, true, false, 'enemy');
        if (ev.sourceTeam === 'player') this.hud.flashHitmarker(true, killed);
        if (killed) {
          this.audio.play('killmarker_crit', 0.62, 0.05);
          this.handleEnemyKilled(enemy, '¡Explosión!');
        }
      }
    }
    if (!this.player.isDead) {
      const pDist = this.player.root.position.distanceTo(ev.pos);
      if (pDist <= ev.radius) {
        const falloff = Math.max(0.2, 1 - pDist / ev.radius);
        const raw =
          (ev.sourceTeam === 'player' ? ev.maxDamage * 0.45 : ev.maxDamage) *
          falloff *
          getDifficultyTuning(this.settings.difficulty).damageFactorToPlayer;
        const dmg = Math.round(raw * (2 / (Math.max(0, this.player.effectiveBodyArmor - 2) + 2)));
        const { applied, died, startedBleeding } = this.player.applyDamage(dmg, false, 12, 0.45);
        if (applied) {
          // Count blast damage too, so «no damage» playstyle titles can't be earned after eating grenades.
          this.raidStats.damageTaken = (this.raidStats.damageTaken ?? 0) + dmg;
          this.flashDirectionFromWorldPos(ev.pos);
          if (startedBleeding) this.triggerRadio('bleed');
          if (died) this.finishRaid('dead');
        }
      }
    }
  }

  private performPlayerMeleeSlash(dashBonus = false): void {
    const pPos = this.player.root.position;
    const dir = this.player.aimDirection.clone().normalize();
    this.vfx.spawnMeleeSlash(pPos, dir);
    const slashEnd = pPos.clone().addScaledVector(dir, 2.75);
    this.extras.damageBarrelAtSegment(pPos, slashEnd, 35, 'player', (ev) => this.handleExplosion(ev));
    for (const enemy of this.enemies) {
      if (enemy.isDead) continue;
      const toE = new THREE.Vector3().subVectors(enemy.root.position, pPos).setY(0);
      const dist = toE.length();
      if (dist > 2.95) continue;
      const dot = dist > 0.01 ? toE.clone().normalize().dot(dir) : 1;
      if (dot < 0.18 && dist > 1.25) continue;
      // No knifing through walls/crates: require a clear line at chest height
      const chestFrom = new THREE.Vector3(pPos.x, pPos.y + 0.8, pPos.z);
      const chestTo = new THREE.Vector3(enemy.root.position.x, enemy.root.position.y + 0.8, enemy.root.position.z);
      if (!this.raidWorld.hasLineOfSight(chestFrom, chestTo)) continue;
      const isStealthCrit = this.player.isCrouching || enemy.state !== 'combat';
      const dmg = Math.round(((isStealthCrit ? 78 : 48) + (dashBonus ? 18 : 0)) * this.player.buildModifiers.meleeDamageMult);
      const killed = enemy.applyDamage(dmg, pPos, {
        knockbackDir: dir,
        knockbackForce: dashBonus ? 7.2 : 5.2,
        isCrit: isStealthCrit || dashBonus,
      });
      this.vfx.spawnImpact(enemy.getBodyWorldCenter(), isStealthCrit || dashBonus ? 'crit' : 'organic');
      this.hud.flashHitmarker(isStealthCrit || dashBonus, killed);
      const scr = this.projectToScreen(enemy.getHeadWorldCenter().add(new THREE.Vector3(0, 0.4, 0)));
      if (scr.visible) this.hud.spawnDamageNumber(scr.x, scr.y, dmg, isStealthCrit || dashBonus, false, 'enemy');
      if (killed) {
        this.audio.play('killmarker_crit', 0.62, 0.04);
        this.handleEnemyKilled(enemy, dashBonus ? '¡Estocada!' : '¡Cuchillo!');
      } else {
        this.audio.play('hitmarker', 0.5, 0.06);
      }
    }
  }

  private projectToScreen(worldPos: THREE.Vector3): { x: number; y: number; visible: boolean } {
    this._projVec.copy(worldPos).project(this.camera);
    return {
      x: this.viewport.left + (this._projVec.x * 0.5 + 0.5) * this.viewport.width,
      y: this.viewport.top + (-this._projVec.y * 0.5 + 0.5) * this.viewport.height,
      visible: this._projVec.z < 1,
    };
  }

  private spawnWeaponProjectiles(
    origin: THREE.Vector3,
    baseDir: THREE.Vector3,
    gun: typeof this.db.weaponsByKey.gun_glick,
    scatterDeg: number,
    team: 'player' | 'enemy',
    speedMult: number,
    distMult: number,
    dmgMult: number,
    headTarget: EnemyDuck | null,
    ammoType: AmmoTypeId,
    extraCrit = 0
  ): void {
    if (team === 'player' && ammoType !== 'std') {
      this.raidStats.ammoSpecialShots = (this.raidStats.ammoSpecialShots ?? 0) + 1;
    }
    const diffMult = team === 'enemy' ? getDifficultyTuning(this.settings.difficulty).damageFactorToPlayer : 1;
    const count = Math.max(1, gun.shotCount);
    const fanAngle = gun.shotAngle > 0 && count > 1 ? gun.shotAngle : 0;
    for (let s = 0; s < count; s++) {
      let yawDeg = (Math.random() - 0.5) * scatterDeg;
      if (fanAngle > 0) {
        const frac = count > 1 ? s / (count - 1) - 0.5 : 0;
        yawDeg += frac * fanAngle + (Math.random() - 0.5) * 3;
      }
      const dir = baseDir
        .clone()
        .applyAxisAngle(this._yAxis, THREE.MathUtils.degToRad(yawDeg))
        .normalize();
      this.projectiles.spawn({
        origin,
        direction: dir,
        team,
        gun,
        speedMultiplier: speedMult,
        distanceMultiplier: distMult,
        charDamageMult: dmgMult * diffMult,
        headTarget,
        extraCrit,
        ammoType,
      });
    }
  }

  private renderMinimapNow(fullMap: boolean): void {
    const pPos = this.player.root.position;
    const highlightEx = this.hasTapeInCurrentRaid || this.oosDataInCurrentRaid !== null;
    const tide = this.activeSector === 'aduana_bajamar' ? this.bajamarWorld.getTideSnapshot(pPos) : null;
    const targetCanvas = fullMap ? this.hud.fullMapCanvas : this.hud.minimapCanvas;
    this.minimap.render(
      targetCanvas,
      this.raidWorld,
      pPos,
      this.player.visualPivot.rotation.y,
      this.containers,
      this.enemies,
      this.soundPings,
      fullMap,
      {
        highlightExtract: highlightEx,
        highlightInteractableId: this.oosHighlightInteractableId,
        tide,
        showBaliceros: this.campaign.frequencyRecipient === 'baliceros',
        droppedBackpackPos: this.droppedBackpack ? { x: this.droppedBackpack.pos.x, z: this.droppedBackpack.pos.z } : null,
        escortPos:
          this.escortSurvivor && (this.escortSurvivor.state === 'waiting' || this.escortSurvivor.state === 'following')
            ? { x: this.escortSurvivor.root.position.x, z: this.escortSurvivor.root.position.z }
            : null,
        exteriorLadderUnlocked: this.bajamarWorld.exteriorLadderUnlocked,
        archiveWindowBroken: this.bajamarWorld.archiveWindowBroken,
        routeTrail: this.routeTrail,
      }
    );
  }

  public start(): void {
    this.clock.start();
    const loop = () => {
      this.rafId = requestAnimationFrame(loop);
      if (import.meta.env.DEV && this.manualTestTime) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      const t0 = performance.now();
      const sceneHidden = document.hidden || this.contextLost ||
        this.phase === 'menu' || this.phase === 'prologue_signal';
      this.updateDynamicResolution(
        t0,
        !sceneHidden && !this.shaderWarmupPending && !this.raidEnded && !this.hud.isAnyModalOpen()
      );
      if (sceneHidden) {
        this.telemetry.rendersSkippedIdle++;
        return;
      }
      this.tick(dt);
      const ms = performance.now() - t0;
      this.telemetry.lastFrameMs = Math.round(ms * 100) / 100;
      if (this.telemetry.firstFrameMs === 0) this.telemetry.firstFrameMs = this.telemetry.lastFrameMs;
      if (ms > this.telemetry.peakFrameMs) this.telemetry.peakFrameMs = Math.round(ms * 100) / 100;
    };
    loop();
  }

  /** Bakes the RoomEnvironment into a PMREM map for image-based lighting (also after WebGL context loss). */
  private buildEnvironmentMap(): void {
    this.envRenderTarget?.dispose();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.36;
    roomEnv.dispose();
    pmrem.dispose();
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.abortController.abort();
    this.clearRaidEntities();
    this.occlusion.reset();
    this.envRenderTarget?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  private tick(dt: number): void {
    this.frameCounter++;
    if (this.safeBoxPulseTimer > 0) this.safeBoxPulseTimer = Math.max(0, this.safeBoxPulseTimer - dt);

    const pad = this.gamepad.poll();
    const onTitle = this.phase === 'menu' || this.phase === 'prologue_signal';
    const usedMenuInput = this.hud.handleMenuGamepad(pad);
    if (onTitle || usedMenuInput) {
      this.touch.setAvailable(false, false);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.renderGameplayFrame();
      return;
    }

    const isBunker = this.mode === 'bunker';
    if (pad.connected && !this.gamepadConnectedToastShown) {
      this.gamepadConnectedToastShown = true;
      this.hud.pushToast(`🎮 Mando conectado: ${pad.controllerName.slice(0, 32)}`);
    }

    if (pad.pausePressed && !this.hud.isAnyModalOpen() && (this.phase === 'raid' || this.phase === 'hideout')) {
      this.clearHeldInputs();
      this.hud.openPauseModal(this.mode === 'raid');
    }

    if (pad.mapPressed && !isBunker && !this.raidEnded && !this.hud.isAnyModalOpen()) {
      this.clearHeldInputs();
      this.hud.setFullMapOpen(true);
      this.renderMinimapNow(true);
    }

    const canPlay = !this.fullscreenChanging && !this.raidEnded && !this.hud.isAnyModalOpen();
    this.touch.setAvailable(canPlay, !isBunker || this.inPracticeBay);
    if (canPlay) {
      if (!isBunker) this.raidStats.elapsedSec += dt;
      if (this.touch.aim) {
        const position = this.player.root.position;
        this.touchAimPoint.set(position.x + this.touch.aim.x * 9.5, position.y + 0.9, position.z + this.touch.aim.z * 9.5);
        const screen = this.projectToScreen(this.touchAimPoint);
        this.setAimPointer(screen.x, screen.y);
      }
      this.updateAiming();
      if (pad.hasAimInput) {
        this.aimWorldPoint.set(
          this.player.root.position.x + pad.aimX * 9.5,
          this.player.root.position.y + 0.9,
          this.player.root.position.z + pad.aimZ * 9.5
        );
        this.aimShotPoint.copy(this.aimWorldPoint);
      }

      if (pad.interactPressed) {
        // X is contextual in raids: interact when something is in focus, otherwise reload (R3 also reloads).
        if (!isBunker && !this.focusedInteractable && !this.focusedContainer) this.pendingReload = true;
        else this.pendingInteract = true;
      }
      if (pad.reloadPressed) this.pendingReload = true;
      if (pad.meleePressed && !isBunker) this.pendingMelee = true;
      if (pad.dashPressed) this.dashBufferTimer = 0.14;
      if (pad.crouchPressed && !isBunker) this.toggleCrouch();
      if (pad.swapWeaponPressed) this.player.toggleWeapon();
      if (pad.quickHealPressed && !isBunker) this.quickUseBoundSlot(3);

      // Polish #11: Detect Refuge Practice Corner entry/exit!
      if (isBunker) {
        const nowInBay = this.bunkerWorld.isInPracticeZone(this.player.root.position);
        if (nowInBay && !this.inPracticeBay) {
          this.inPracticeBay = true;
          this.savedPracticeAmmo = [
            this.player.weapons[0].magAmmo,
            this.player.weapons[0].reserveAmmo,
            this.player.weapons[1].magAmmo,
            this.player.weapons[1].reserveAmmo,
          ];
          this.hud.pushToast('Galería de tiro activa · Munición de práctica.');
        } else if (!nowInBay && this.inPracticeBay) {
          this.inPracticeBay = false;
          if (this.savedPracticeAmmo) {
            this.player.weapons[0].magAmmo = this.savedPracticeAmmo[0];
            this.player.weapons[0].reserveAmmo = this.savedPracticeAmmo[1];
            this.player.weapons[1].magAmmo = this.savedPracticeAmmo[2];
            this.player.weapons[1].reserveAmmo = this.savedPracticeAmmo[3];
            this.savedPracticeAmmo = null;
          }
          this.player.activeWeapon.cancelReload();
          this.hud.pushToast('Saliendo de la galería de tiro · Seguro activado.');
        }
      }

      const kbMoveX =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const kbMoveZ =
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0);
      const moveX = Math.max(-1, Math.min(1, kbMoveX + pad.moveX + this.touch.move.x));
      const moveZ = Math.max(-1, Math.min(1, kbMoveZ + pad.moveZ + this.touch.move.z));

      const crouchHeld = this.crouchToggled || this.keys.has('ControlLeft') || this.keys.has('ControlRight');
      if (this.touch.shotPressed) {
        this.touch.shotPressed = false;
        this.fireBufferTimer = 0.12;
      }
      const wantFire = (this.mouseLeftDown || pad.fireHeld || this.touch.firing) && !this.aimingGrenade;
      const firePressed = this.fireBufferTimer > 0 && !this.aimingGrenade;
      const wantDash = this.dashBufferTimer > 0;

      const surface = isBunker
        ? 'concrete'
        : this.raidWorld.getSurfaceAt?.(this.player.root.position.x, this.player.root.position.z) ?? 'concrete';

      const tideSnap =
        !isBunker && this.activeSector === 'aduana_bajamar'
          ? this.bajamarWorld.getTideSnapshot(this.player.root.position)
          : null;
      const isSwimmable =
        !isBunker && this.activeSector === 'aduana_bajamar'
          ? this.bajamarWorld.isSwimmableWater(this.player.root.position.x, this.player.root.position.z)
          : false;
      const tideDriftZ =
        isSwimmable && this.activeSector === 'aduana_bajamar'
          ? this.bajamarWorld.getTideDriftZ(this.player.root.position.x, this.player.root.position.z)
          : 0;
      if (isSwimmable) {
        if (!this.raidStats.swamCanal) {
          this.audio.play('water_splash', 0.45, 0.05);
          this.hud.showSubtitle('[CANAL] Nadando en silencio · Arma guardada hasta alcanzar la orilla.', 3600);
        }
        this.raidStats.swamCanal = true;
        if (!this.raidStats.routeTag) this.raidStats.routeTag = 'canal_swim';
      }
      const terrainSpeedMult = !isSwimmable && tideSnap?.playerInFloodedCanal ? 0.62 : 1.0;

      const ammoType = this.player.getEffectiveAmmoType();
      const playerStep = this.player.update(
        dt,
        {
          moveX,
          moveZ,
          sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || pad.sprintHeld || this.touch.sprinting,
          crouch: crouchHeld,
          ads: this.mouseRightDown || pad.adsHeld || this.touch.ads,
          fireDown: wantFire,
          firePressed,
          dashPressed: wantDash,
          reloadPressed: this.pendingReload,
          meleePressed: this.pendingMelee,
          unburdened: !isBunker && this.droppedBackpack !== null,
          isSwimming: isSwimmable,
          tideDriftZ,
          isBinoculars: !isBunker && this.isBinoculars,
          meleeOnly: !isBunker && this.activeRuleset.modifiers.includes('melee_only'),
          glassCannon: !isBunker && this.activeRuleset.modifiers.includes('glass_cannon'),
        },
        this.aimShotPoint,
        isBunker,
        (pos, r) => (isBunker ? this.bunkerWorld.resolveCollision(pos, r) : this.raidWorld.resolveCircleCollision(pos, r, isSwimmable)),
        {
          surface,
          allowPracticeFire: this.inPracticeBay,
          speedMultiplier: terrainSpeedMult,
          obstacles: isBunker ? this.bunkerWorld.obstacles : this.raidWorld.obstacles,
        }
      );

      // Polish #44: Recover last valid safe position if invalid geometry position occurs!
      if (!isBunker && this.raidWorld.isPositionSafe) {
        if (this.raidWorld.isPositionSafe(this.player.root.position)) {
          this.lastSafePos.copy(this.player.root.position);
        } else {
          this.player.root.position.copy(this.lastSafePos);
        }
      }

      if (playerStep.sampledFireInput && firePressed) this.fireBufferTimer = 0;
      else if (this.fireBufferTimer > 0) this.fireBufferTimer = Math.max(0, this.fireBufferTimer - dt);

      if (playerStep.didDash) this.dashBufferTimer = 0;
      else if (this.dashBufferTimer > 0) this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);

      this.pendingReload = false;
      this.pendingMelee = false;

      if (isBunker) {
        this.bunkerWorld.update(this.clock.elapsedTime, dt);
        this.player.setOccludedBehindWall(false);

        // Polish #11: Practice bay shot hits on the 2 target dummies (unarmored & armored!)
        if (this.inPracticeBay && playerStep.didShoot) {
          const muzzlePos = this.player.getMuzzleWorldPosition();
          this._shotDir.set(this.aimShotPoint.x - muzzlePos.x, 0, this.aimShotPoint.z - muzzlePos.z).normalize();
          this.vfx.spawnMuzzleFlash(muzzlePos, this._shotDir, !!this.player.activeWeapon.stats.silenced);
          for (const dummy of this.bunkerWorld.practiceDummies) {
            const toD = new THREE.Vector3().subVectors(dummy.position, muzzlePos).setY(0);
            const proj = toD.dot(this._shotDir);
            if (proj > 0 && proj < 14) {
              const perpSq = toD.lengthSq() - proj * proj;
              if (perpSq <= (dummy.radius + 0.25) * (dummy.radius + 0.25)) {
                dummy.hitTimer = 0.25;
                const gun = this.player.activeWeapon.stats;
                const mitigated = dummy.armored && gun.armorPiercing < 2.2;
                const dmg = mitigated ? Math.round(gun.damage * 0.55) : gun.damage;
                this.audio.play(mitigated ? 'hit_armor' : 'hitmarker', 0.55, 0.06);
                this.hud.flashHitmarker(!mitigated, false);
                const scr = this.projectToScreen(dummy.position.clone().setY(1.3));
                if (scr.visible) {
                  this.hud.spawnDamageNumber(scr.x, scr.y, dmg, false, false, 'enemy', mitigated);
                }
                break;
              }
            }
          }
        }

        const nearStation = this.bunkerWorld.findNearestStation(this.player.root.position);
        const c = this.campaign;
        const maraNeedsTalk =
          c.l2Stage === 'available' ||
          c.l2Stage === 'tape_secured' ||
          (c.l2Stage === 'completed' &&
            (c.oosStage === 'available' || c.oosStage === 'data_exterior' || c.oosStage === 'data_cabin' || c.oosPendingRewardChoice));
        const teoNeedsTalk = c.optionalPartsSecured && !c.teoBenchUpgraded;

        const stationTags = [];
        for (const st of this.bunkerWorld.stations) {
          // Disabled stations (e.g. Lina's corner before she is rescued) have no NPC: no floating tag.
          if (st.interactRadius <= 0) continue;
          this._stationPos.set(st.position.x, 1.55, st.position.z);
          const scr = this.projectToScreen(this._stationPos);
          if (!scr.visible) continue;
          const isNear = nearStation?.id === st.id;
          let tagLabel = st.label;
          if (st.id === 'mara_radio' && maraNeedsTalk) tagLabel = `${st.label} · !`;
          if (st.id === 'teo_bench' && teoNeedsTalk) tagLabel = `${st.label} · !`;
          stationTags.push({
            id: st.id,
            x: scr.x,
            y: scr.y,
            label: tagLabel,
            active: isNear,
            isDeploy: st.id === 'deploy_gate',
            isQuestNpc: st.id === 'mara_radio' || st.id === 'teo_bench',
          });
        }
        this.hud.updateBunkerStationTags(stationTags);
        this.hud.updateLootPrompt(null);

        if (nearStation && this.pendingInteract) {
          this.pendingInteract = false;
          this.openBunkerStation(nearStation.id);
        } else {
          this.pendingInteract = false;
        }
        this.vfx.updateLaser(false);
        this.extras.updateAimPreview(false, this.player.root.position, this.aimWorldPoint);
      } else {
        // ─── RAID MODE TICK ───
        this.player.root.position.y = this.raidWorld.getGroundHeight(
          this.player.root.position.x,
          this.player.root.position.z
        );

        // Polish #15: Detect tall wall occluding Nueve from camera & show silhouette!
        this._camToPlayer.copy(this.player.root.position).add(new THREE.Vector3(0, 0.9, 0));
        const occlHit = this.raidWorld.segmentHitsObstacle(this.camera.position, this._camToPlayer);
        this.player.setOccludedBehindWall(occlHit !== null);

        this.extras.updateAimPreview(
          this.aimingGrenade && !this.player.isDead && this.countCarriedGrenades() > 0,
          this.player.root.position,
          this.aimWorldPoint
        );

        const poi = this.raidWorld.getPoiAt(this.player.root.position);
        const nextPoiId = poi ? poi.id : 'exterior';
        const nextPoiName = poi
          ? poi.name
          : this.activeSector === 'jlab_tormenta'
            ? 'Laboratorio J · Núcleo 03:17'
            : this.activeSector === 'poligono_sal'
              ? 'Polígono de la Sal'
              : this.activeSector === 'aduana_bajamar'
                ? 'Aduana de Bajamar'
                : 'Patio de Bombas';
        if (nextPoiId !== this.currentPoiId) {
          this.currentPoiId = nextPoiId;
          this.currentPoiName = nextPoiName;
          if (poi && RADIO_DISPATCHES[poi.id]) this.triggerRadio(poi.id);
        }

        if (playerStep.didDash) this.vfx.spawnDashPuff(this.player.root.position);
        if (playerStep.cancelledActionByDash) this.hud.pushToast('Acción cancelada por Dash');
        if (playerStep.didMelee) this.performPlayerMeleeSlash(playerStep.didDashMelee);
        if (playerStep.bledOut) this.finishRaid('dead');
        if (playerStep.activeReloadHit) {
          this.hud.pushToast('⚡ ¡Recarga táctica perfecta! (+Cadencia / +Precisión)');
        } else if (playerStep.reloadDone) {
          this.hud.pushToast(`Recarga completa (${this.player.activeWeapon.stats.name})`);
        }
        if (playerStep.footstepNoiseRange > 0) {
          for (const enemy of this.enemies) enemy.notifySoundHeard(this.player.root.position, playerStep.footstepNoiseRange);
        }

        // Idea 30: Sample route trail every 2.4s for Postcard & Full Map
        this.routeSampleTimer += dt;
        if (this.routeSampleTimer >= 2.4 && this.routeTrail.length < 140) {
          this.routeSampleTimer = 0;
          this.routeTrail.push([
            Math.round(this.player.root.position.x * 10) / 10,
            Math.round(this.player.root.position.z * 10) / 10,
          ]);
        }

        // Idea 15: Update portable ladder ghost preview in Bajamar
        if (this.activeSector === 'aduana_bajamar') {
          this.bajamarWorld.updatePortableLadderPreview(this.player.root.position, this.portableLadderCharges > 0);
        }

        // Idea 11: Intercepted Enemy Radio linked to REAL patrol reassignment across ALL 4 sectors!
        if (!this.enemyRadioShiftDone && this.raidStats.elapsedSec >= this.enemyRadioShiftAt) {
          this.triggerInterceptedEnemyRadio();
        }

        // Idea 4: Update Lina Escort Survivor (pace, predictable noise, anti-stuck, rescue!)
        if (this.escortSurvivor && this.activeSector === 'aduana_bajamar') {
          const exCenter = this.bajamarWorld.extractions[0].center;
          const escRes = this.escortSurvivor.update(dt, this.raidStats.elapsedSec, this.player.root.position, this.bajamarWorld, exCenter);
          if (this.linaInteractable && this.escortSurvivor.state === 'waiting') {
            this.linaInteractable.position.copy(this.escortSurvivor.root.position);
          }
          if (escRes.noiseEmitted) {
            this.extras.spawnSoundRipple(escRes.noisePos.x, escRes.noisePos.z, escRes.noiseRadius, 0xfacc15);
            this.hud.showSubtitle('[ESCOLTA] El arnés de Lina crujió — patrullas cercanas podrían oírlo.', 2600);
            for (const enemy of this.enemies) {
              if (!enemy.isDead) enemy.notifySoundHeard(escRes.noisePos, escRes.noiseRadius);
            }
          }
          if (escRes.rescuedNow) {
            this.audio.play('quest_complete', 0.62, 0.04);
            this.hud.showSubtitle('[ESCOLTA] Lina alcanzó la Rampa de Inspección a salvo. Te espera en el Andén 6.', 5200);
            this.hud.pushToast('✓ Lina llegó a la Rampa de Inspección · Extrae para confirmar su rescate.');
          }
        }

        // Polish #45: Focused interaction selection & execution!
        this.updateFocusedInteraction();
        const interactKeyLabel = formatKeyCodeLabel(this.settings.keyBindings.interact);

        if (this.pendingInteract) {
          this.pendingInteract = false;
          if (this.focusedInteractable) {
            this.handleWorldInteractable(this.focusedInteractable);
          } else if (this.focusedContainer) {
            this.clearHeldInputs();
            this.audio.play(this.focusedContainer.type === 'bag' ? 'open_bag' : 'open_chest', 0.5, 0.05);
            this.activeLootContainer = this.focusedContainer;
            this.syncLootContainerState();
            this.maybeTriggerOnboardingTip(
              'tut_safebox',
              'Consejo: mueve los objetos de más valor a la Caja Segura (4 huecos); se conservan incluso si caes.'
            );
            this.hud.openLootContainerModal(
              this.focusedContainer.label,
              this.buildGridContext(),
              this.getInventoryCallbacks()
            );
          }
        }

        if (playerStep.didShoot) {
          const gun = this.player.activeWeapon.stats;
          const muzzlePos = this.player.getMuzzleWorldPosition();
          const yDelta = this.aimAssistTarget ? this.aimShotPoint.y - muzzlePos.y : 0;
          this._shotDir.set(
            this.aimShotPoint.x - muzzlePos.x,
            Math.abs(yDelta) > 0.2 ? yDelta : 0,
            this.aimShotPoint.z - muzzlePos.z
          );
          if (this._shotDir.lengthSq() < 0.01) this._shotDir.copy(this.player.aimDirection);
          this._shotDir.normalize();

          this.spawnWeaponProjectiles(
            muzzlePos,
            this._shotDir,
            gun,
            playerStep.scatterDeg,
            'player',
            this.player.stats.bulletSpeedMultiplier,
            this.player.stats.gunDistanceMultiplier,
            this.player.stats.gunDamageMultiplier,
            this.aimHeadTarget,
            ammoType
          );
          this.vfx.spawnMuzzleFlash(muzzlePos, this._shotDir, !!gun.silenced);
          this.raidStats.shotsFired++;
          if (!this.settings.reducedCameraMotion) {
            this.cameraShake = Math.min(0.45, this.cameraShake + playerStep.cameraShake);
            const kickAmt =
              gun.modelKey === 'gun_mp155'
                ? 0.36
                : gun.modelKey === 'gun_m14'
                  ? 0.26
                  : gun.modelKey === 'gun_ak47'
                    ? 0.14
                    : 0.09;
            this.cameraKick.addScaledVector(this._shotDir, -kickAmt);
            if (this.cameraKick.length() > 0.55) this.cameraKick.setLength(0.55);
          }
          this.muzzleLight.position.copy(muzzlePos);
          this.muzzleLight.intensity = gun.silenced ? 2.5 : 7.5;
          this.muzzleFlashTimer = 0.055;
          for (const enemy of this.enemies) enemy.notifySoundHeard(this.player.root.position, gun.soundRange);
        }

        const showLaser = this.player.activeWeapon.adsValue > 0.25 && !this.player.isDead && !this.player.isDashing;
        if (showLaser) {
          const muzzle = this.player.getMuzzleWorldPosition();
          this._laserDir.set(this.aimShotPoint.x - muzzle.x, 0, this.aimShotPoint.z - muzzle.z).normalize();
          this._laserEnd.copy(muzzle).addScaledVector(this._laserDir, this.player.activeWeapon.stats.bulletDistance);
          const wallStop = this.raidWorld.segmentHitsObstacle(muzzle, this._laserEnd);
          this.vfx.updateLaser(true, muzzle, wallStop ?? this._laserEnd);
        } else {
          this.vfx.updateLaser(false);
        }

        // Enemies update & AI A* Navigation
        this.navRefreshAccum += dt;
        if (this.navRefreshAccum >= 0.9) {
          this.navRefreshAccum = 0;
          this.navGrid?.refreshDynamicIfNeeded();
        }
        this.occlusion.update(dt, this.player.root.position, this.camera.position);

        const dirEvent = this.raidDirector.update(
          this.raidStats.elapsedSec,
          this.activeSector,
          this.db,
          this.raidWorld,
          this.assets,
          this.audio,
          this.scene,
          this.settings.difficulty
        );
        if (dirEvent) this.applyDirectorEventOutput(dirEvent);

        this._playerForward.copy(this.player.aimDirection).setY(0).normalize();
        this._playerEye.set(this.player.root.position.x, this.player.root.position.y + 1.05, this.player.root.position.z);
        const visionRange = this.player.flashlightOn ? 27 : 20;

        for (const enemy of this.enemies) {
          const { shot, meleeHit, grenadeTarget, bark, emittedFootstep, bossPhaseChanged, burnOrBleedKilled } = enemy.update(
            dt,
            this.player.root.position,
            !this.player.isDead,
            this.player.isCrouching,
            this.raidWorld,
            this.camera,
            isSwimmable,
            this.enemies,
            this.navGrid ?? undefined
          );
          if (burnOrBleedKilled) {
            this.handleEnemyKilled(enemy, enemy.lastDamagedByBurn ? '🔥 ¡Calcinado!' : '🩸 ¡Desangrado!');
          }
          if (bossPhaseChanged) {
            this.hud.showSubtitle(`[JEFE · ${bossPhaseChanged.label.toUpperCase()}] ${enemy.preset.nombre}: «${bossPhaseChanged.enterBark}»`, 5000);
            this.hud.pushToast(`⚠️ ${enemy.preset.nombre} -> ${bossPhaseChanged.label}`);
            if (bossPhaseChanged.wantsReinforcements) {
              const reinf = this.raidDirector.spawnBossReinforcements(
                enemy,
                this.activeSector,
                this.db,
                this.raidWorld,
                this.assets,
                this.audio,
                this.settings.difficulty
              );
              if (reinf) this.applyDirectorEventOutput(reinf);
            }
          }
          if (enemy.isBoss && enemy.state === 'combat') {
            this.nearbyBossDuringCombat = true;
          }
          const alertedPos = enemy.consumeJustAlertedPos();
          if (alertedPos) {
            for (const ally of this.enemies) {
              if (ally !== enemy && !ally.isDead && ally.root.position.distanceTo(enemy.root.position) <= 13.5) {
                ally.notifySoundHeard(alertedPos, 28, { investigateOnly: true, barkText: '¡Voy a apoyar!' });
              }
            }
          }
          if (!enemy.isDead) {
            this._toEnemy.subVectors(enemy.root.position, this.player.root.position).setY(0);
            const dist = this._toEnemy.length();
            const dot = dist > 0.01 ? (this._toEnemy.x * this._playerForward.x + this._toEnemy.z * this._playerForward.z) / dist : 1;
            const inCone = dist <= 5.0 || (dist <= (this.isBinoculars ? 44 : visionRange) && dot >= (this.isBinoculars ? 0.55 : 0.36));
            this._enemyEye.set(enemy.root.position.x, enemy.root.position.y + 1.05, enemy.root.position.z);
            const hasLos = inCone && this.raidWorld.hasLineOfSight(this._playerEye, this._enemyEye);
            enemy.setSpotted(hasLos, dt);
            if (enemy.state === 'combat') {
              this.raidStats.spottedCount = (this.raidStats.spottedCount ?? 0) + 1;
            }
            // Idea 9: Binoculars LOS tagging + «Última vista» when LOS breaks!
            if (this.isBinoculars && hasLos && dist <= 44) {
              if (enemy.markedTimer <= 0) {
                this.raidStats.binocMarks = (this.raidStats.binocMarks ?? 0) + 1;
                this.audio.play('binoc_click', 0.4, 0.05);
                this.hud.showSubtitle(`[PRISMÁTICOS] Patrulla marcada: ${enemy.preset.nombre} (${Math.round(dist)} m)`, 2400);
              }
              enemy.markByBinoculars();
            } else if (enemy.markedTimer > 0) {
              const directLos = dist <= 44 && this.raidWorld.hasLineOfSight(this._playerEye, this._enemyEye);
              enemy.isMarkedLive = directLos;
              if (directLos) enemy.lastMarkedPos.copy(enemy.root.position);
            }
            if (emittedFootstep && !hasLos && dist <= 18) {
              this.extras.spawnSoundRipple(enemy.root.position.x, enemy.root.position.z, 4.2, 0xf59e0b);
            }
          }
          if (bark && enemy.root.visible) {
            const bScr = this.projectToScreen(enemy.getHeadWorldCenter().add(new THREE.Vector3(0, 0.72, 0)));
            if (bScr.visible) this.hud.spawnEnemyBark(bScr.x, bScr.y, bark);
          }
          if (grenadeTarget) {
            this.extras.throwGrenade(enemy.root.position, grenadeTarget, 'enemy');
            this.hud.pushToast('⚠️ ¡Granada enemiga! Esquiva con Dash');
          }
          if (shot) {
            this.spawnWeaponProjectiles(
              shot.origin,
              shot.direction,
              shot.gun,
              4,
              'enemy',
              0.76,
              1,
              shot.damageMultiplier,
              null,
              'std',
              shot.extraCrit
            );
            this.soundPings.push({ x: enemy.root.position.x, z: enemy.root.position.z, life: 0.9, maxLife: 0.9, color: '#ef4444' });
            this.extras.spawnSoundRipple(enemy.root.position.x, enemy.root.position.z, 8.5, 0xef4444);
          }
          if (meleeHit && !this.player.isDead) {
            const meleeDmg =
              Math.round(meleeHit.damage * getDifficultyTuning(this.settings.difficulty).damageFactorToPlayer * 10) / 10;
            const { applied, died, startedBleeding } = this.player.applyDamage(meleeDmg, false, 5, meleeHit.bleedChance);
            if (applied) {
              this.raidStats.damageTaken = (this.raidStats.damageTaken ?? 0) + meleeDmg;
              this.vfx.spawnImpact(this.player.root.position.clone().setY(0.95), 'organic');
              this.audio.play('hit_organic', 0.5, 0.08);
              this.flashDirectionFromWorldPos(enemy.root.position);
              const scr = this.projectToScreen(this.player.root.position.clone().setY(1.65));
              if (scr.visible) this.hud.spawnDamageNumber(scr.x, scr.y, meleeDmg, false, false, 'player');
              if (startedBleeding) this.triggerRadio('bleed');
              if (died) this.finishRaid('dead');
            }
          }
        }

        this.extras.update(dt, this.raidWorld, (ev) => this.handleExplosion(ev));

        for (let i = 0; i < this.enemies.length; i++) {
          for (let j = i + 1; j < this.enemies.length; j++) {
            this.enemies[i].separateFrom(this.enemies[j]);
          }
        }

        if (this.bossRef && !this.bossRef.isDead) {
          const bossDist = this.bossRef.root.position.distanceTo(this.player.root.position);
          const showBoss = bossDist <= 22 || this.bossRef.state === 'combat';
          const baseBossTitle =
            this.bossRef.preset.clave === 'koko_tormenta'
              ? 'SUJETO-03:17 «KOKO TORMENTA» · NÚCLEO'
              : this.bossRef.preset.clave === 'don_rodrigo'
                ? 'DON RODRIGO «EL MODERADOR» · NAVE 4'
                : 'CAPITÁN SALMUERA · ESTACIÓN NORTE';
          const phaseInfo = this.bossRef.getBossPhaseInfo();
          const bossTitle = phaseInfo ? `${baseBossTitle} · ${phaseInfo.label.toUpperCase()}` : baseBossTitle;
          this.hud.updateBossBar(showBoss, bossTitle, this.bossRef.health, this.bossRef.maxHealth);
          if (!this.stormBossMusicActive && this.bossRef.preset.clave === 'koko_tormenta' && showBoss) {
            this.stormBossMusicActive = true;
            this.audio.playStormBossMusic();
            this.triggerRadio('jlab_koko_spawn');
          }
        } else {
          this.hud.updateBossBar(false, '', 0, 1);
        }

        // Sector 04 Environmental Storm Hazard Damage
        if (this.activeSector === 'jlab_tormenta' && !this.player.isDead && this.raidWorld.getStormHazardAt) {
          const haz = this.raidWorld.getStormHazardAt(this.player.root.position);
          const resist = this.player.stormResistance;
          if (haz.intensity > 0 && resist < 0.99) {
            if (!this.stormWarningSent) {
              this.stormWarningSent = true;
              this.triggerRadio('jlab_storm_warning');
            }
            this.stormDamageAccum +=
              dt * haz.intensity * 6.5 * (1 - resist) * getDifficultyTuning(this.settings.difficulty).damageFactorToPlayer;
            if (this.stormDamageAccum >= 1) {
              const dmg = Math.floor(this.stormDamageAccum);
              const { applied, died } = this.player.applyDamage(dmg, false, 0, 0);
              // Only consume the accumulated storm damage once it actually lands: dashing through the
              // storm used to throw it away during the i-frames.
              if (applied) {
                this.stormDamageAccum -= dmg;
                this.raidStats.damageTaken = (this.raidStats.damageTaken ?? 0) + dmg;
                const scr = this.projectToScreen(this.player.root.position.clone().setY(1.65));
                if (scr.visible) this.hud.spawnDamageNumber(scr.x, scr.y, dmg, false, false, 'player');
              }
              if (died) this.finishRaid('dead');
            }
          } else {
            this.stormDamageAccum = 0;
          }
        }

        this.projectiles.update(dt, this.raidWorld, this.player, this.enemies, {
          onCheckBarrelHit: (a, b, dmg, team) =>
            this.extras.damageBarrelAtSegment(a, b, dmg, team, (ev) => this.handleExplosion(ev)),
          onDamagePop: (ev: DamagePopEvent) => {
            if (ev.targetTeam === 'player') {
              this.raidStats.damageTaken = (this.raidStats.damageTaken ?? 0) + ev.amount;
            }
            const scr = this.projectToScreen(ev.worldPos);
            if (scr.visible) {
              this.hud.spawnDamageNumber(
                scr.x,
                scr.y,
                ev.amount,
                ev.isCrit,
                ev.isFalloff,
                ev.targetTeam,
                ev.isArmorMitigated
              );
            }
          },
          onShotHit: (isCrit, killed) => {
            this.raidStats.shotsHit++;
            if (isCrit) {
              this.raidStats.headshots++;
              this.quests.recordHeadshot();
              this.updateRaidObjectivesHud();
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.028);
            }
            this.hud.flashHitmarker(isCrit, killed);
          },
          onEnemyKilled: (enemy, wasCrit) => this.handleEnemyKilled(enemy, wasCrit ? '¡Crítico!' : undefined),
          onPlayerHit: (startedBleeding, attackerOrigin) => {
            if (!this.settings.reducedCameraMotion) this.cameraShake = Math.min(0.55, this.cameraShake + 0.24);
            this.flashDirectionFromWorldPos(attackerOrigin);
            if (startedBleeding) {
              this.triggerRadio('bleed');
              this.maybeTriggerOnboardingTip('tut_bleed', 'Hemorragia activa: usa una Venda ([3]) antes de seguir combatiendo.');
            }
            if (
              !this.player.isDead &&
              !this.player.hasFracture &&
              !this.player.buildModifiers.fractureImmune &&
              getDifficultyTuning(this.settings.difficulty).advancedDebuffMode &&
              Math.random() < 0.22
            ) {
              this.player.hasFracture = true;
              this.hud.pushToast('🦴 ¡Fractura! (-22% vel.) Usa una Férula o Botiquín.');
            }
          },
          onPlayerKilled: () => this.finishRaid('dead'),
          onCoverDeflected: () => this.hud.pushToast('🛡 Cobertura detuvo un disparo'),
        });

        for (let i = this.soundPings.length - 1; i >= 0; i--) {
          this.soundPings[i].life -= dt;
          if (this.soundPings[i].life <= 0) this.soundPings.splice(i, 1);
        }

        // Focused interaction prompt (with user's custom Interact key — Polish #31 & #45!)
        if (this.focusedInteractable) {
          const inter = this.focusedInteractable;
          const scr = this.projectToScreen(inter.position.clone().setY(inter.position.y + 1.55));
          const isWarn =
            inter.kind === 'gate_control' ||
            inter.kind === 'breakable_window' ||
            inter.kind === 'one_way_drop';
          const text = isWarn
            ? `[${interactKeyLabel}] ${inter.warningLabel ?? inter.label}`
            : `[${interactKeyLabel}] ${inter.label}`;
          this.hud.updateLootPrompt(scr.visible ? { x: scr.x, y: scr.y, label: text, warning: isWarn } : null);
        } else if (this.focusedContainer) {
          const c = this.focusedContainer;
          const scr = this.projectToScreen(c.position.clone().setY(c.position.y + 1.25));
          const stateStr = c.opened ? `Abierta · ${c.items.length} restantes` : `${c.items.length} objetos`;
          this.hud.updateLootPrompt(
            scr.visible
              ? { x: scr.x, y: scr.y, label: `[${interactKeyLabel}] ${c.label} (${stateStr})${c.marked ? ' ★' : ''}` }
              : null
          );
        } else {
          this.hud.updateLootPrompt(null);
        }

        // Extraction zone check (Polish #30: dying at perimeter NEVER triggers extraction closing beat!)
        const activeEx = !this.player.isDead ? this.raidWorld.getActiveExtraction(this.player.root.position) : null;
        this.raidWorld.update(dt, this.raidStats.elapsedSec, activeEx?.id ?? null);

        if (activeEx && !this.player.isDead) {
          if (!this.wasInExtraction) {
            this.wasInExtraction = true;
            this.hud.pushToast(`Extracción iniciada en ${activeEx.name} — mantén la posición`);
            this.triggerRadio('extract_start');
          }
          this.extractTimer += dt;
          const diffExtMult = getDifficultyTuning(this.settings.difficulty).extractionTimeMultiplier;
          const reqSec = Math.max(1.2, activeEx.requiredSeconds * getExtractionDurationMultiplier(this.campaign) * diffExtMult);
          this.evacBeepAccum += dt;
          if (this.evacBeepAccum >= 0.85) {
            this.evacBeepAccum = 0;
            this.audio.play('evac_beep', 0.42, 0.02);
            this.extras.spawnSoundRipple(activeEx.center.x, activeEx.center.z, 11, 0x22c55e);
          }
          const remaining = Math.max(0, reqSec - this.extractTimer);
          const pct = Math.min(100, (this.extractTimer / reqSec) * 100);
          this.hud.updateExtraction(true, activeEx.name, pct, remaining);
          if (this.extractTimer >= reqSec && !this.player.isDead) {
            // Idea 3: Warn player BEFORE extracting if dropped backpack is still on the ground (extra alert if Tape inside!)
            if (this.droppedBackpack && !this.extractWithoutBackpackConfirmed) {
              if (!this.extractNoBagPrompted) {
                this.extractNoBagPrompted = true;
                this.clearHeldInputs();
                const containsTape = this.droppedBackpack.items.some((i) => i.questKey === 'night_tape');
                this.hud.openExtractNoBagWarning(this.droppedBackpack.items, containsTape);
              }
              this.extractTimer = reqSec * 0.96;
            } else {
              this.hud.updateExtraction(false, activeEx.name, 100, 0);
              this.finishRaid('extracted');
            }
          }
        } else {
          this.extractNoBagPrompted = false;
          if (this.wasInExtraction && this.extractTimer > 0 && !this.raidEnded) {
            this.wasInExtraction = false;
            this.extractTimer = 0;
            this.hud.pushToast('Extracción interrumpida — vuelve al perímetro verde');
          } else {
            this.wasInExtraction = false;
            this.extractTimer = 0;
          }
          this.evacBeepAccum = 0;
          this.hud.updateExtraction(false, '', 0, 4.2);
        }
      }
    }

    this.vfx.update(dt, this.clock.elapsedTime);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleLight.intensity = 0;
    }

    // Camera follow
    const camOff = isBunker ? this.bunkerCamOffset : this.raidCamOffset;
    if (isBunker || this.settings.reducedCameraMotion) {
      this._lookAhead.set(0, 0, 0);
    } else {
      this._lookAhead.subVectors(this.aimWorldPoint, this.player.root.position).setY(0);
      const maxLookAhead = 3.5 + this.player.activeWeapon.adsValue * 2.6;
      if (this._lookAhead.length() > maxLookAhead) this._lookAhead.setLength(maxLookAhead);
    }

    this._desiredFocus.copy(this.player.root.position).addScaledVector(this._lookAhead, 0.35);
    this.cameraFocus.lerp(this._desiredFocus, 1 - Math.exp(-10 * dt));

    const texelSize = 44 / 2048;
    const snapX = Math.round(this.cameraFocus.x / texelSize) * texelSize;
    const snapZ = Math.round(this.cameraFocus.z / texelSize) * texelSize;
    this.sunLight.position.set(snapX + 16, 30, snapZ + 14);
    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.sunLight.target.updateMatrixWorld();

    const targetFov = this.fitVerticalFov(isBunker
      ? 34
      : THREE.MathUtils.lerp(this.defaultFov, this.adsFov, this.player.activeWeapon.adsValue));
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-12 * dt));
      this.camera.updateProjectionMatrix();
    }

    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.6);
    this.cameraKick.multiplyScalar(Math.exp(-16 * dt));
    const shakeScale = this.settings.reducedCameraMotion ? 0 : this.cameraShake;
    const kickX = this.settings.reducedCameraMotion ? 0 : this.cameraKick.x;
    const kickZ = this.settings.reducedCameraMotion ? 0 : this.cameraKick.z;
    this.camera.position.set(
      this.cameraFocus.x + camOff.x + kickX + (Math.random() - 0.5) * shakeScale,
      this.cameraFocus.y + camOff.y,
      this.cameraFocus.z + camOff.z + kickZ + (Math.random() - 0.5) * shakeScale
    );
    this.camera.lookAt(this.cameraFocus.x + kickX * 0.4, 0.8, this.cameraFocus.z + kickZ * 0.4);

    let cntBandages = 0;
    let cntMedkits = 0;
    let cntDrinks = 0;
    let cntInjectors = 0;
    let cntGrenades = 0;
    for (const list of [this.liveBackpack, this.liveSafeBox]) {
      for (const it of list) {
        if (it.kind === 'bandage') cntBandages++;
        else if (it.kind === 'medkit' || it.kind === 'medkit_big') cntMedkits++;
        else if (it.kind === 'drink' || it.kind === 'food') cntDrinks++;
        else if (
          it.kind === 'injector_heal' ||
          it.kind === 'injector_armor' ||
          it.kind === 'injector_stamina' ||
          it.kind === 'injector_storm'
        ) {
          cntInjectors++;
        } else if (it.kind === 'grenade') cntGrenades++;
      }
    }

    const injTags: string[] = [];
    if (this.player.stormShieldTimer > 0) injTags.push(`⚡ ANTITORMENTA ${Math.ceil(this.player.stormShieldTimer)}s`);
    if (this.player.regenHealTimer > 0) injTags.push(`💉 REGEN ${Math.ceil(this.player.regenHealTimer)}s`);
    if (this.player.armorBuffTimer > 0) injTags.push(`🛡 PIEL +2.5 (${Math.ceil(this.player.armorBuffTimer)}s)`);
    if (this.player.staminaBuffTimer > 0) injTags.push(`💨 ESTAMINA (${Math.ceil(this.player.staminaBuffTimer)}s)`);
    const stormHaz =
      !isBunker && this.activeSector === 'jlab_tormenta' && this.raidWorld.getStormHazardAt
        ? this.raidWorld.getStormHazardAt(this.player.root.position)
        : null;
    const bossLabel =
      this.bossRef?.preset.clave === 'koko_tormenta'
        ? 'KOKO TORMENTA'
        : this.bossRef?.preset.clave === 'don_rodrigo'
          ? 'DON RODRIGO'
          : 'SALMUERA';

    const pPos = this.player.root.position;
    let nearestEx = this.raidWorld.extractions[0];
    let nearestExDist = pPos.distanceTo(nearestEx.center);
    for (const ex of this.raidWorld.extractions) {
      const d = pPos.distanceTo(ex.center);
      if (d < nearestExDist) {
        nearestExDist = d;
        nearestEx = ex;
      }
    }
    const bossAliveDist =
      this.bossRef && !this.bossRef.isDead ? Math.round(pPos.distanceTo(this.bossRef.root.position)) : null;

    const tideSnap =
      !isBunker && this.activeSector === 'aduana_bajamar'
        ? this.bajamarWorld.getTideSnapshot(pPos)
        : null;

    this.hud.update({
      mode: this.mode,
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      stamina: this.player.stamina,
      maxStamina: this.player.maxStamina,
      energy: this.player.energy,
      water: this.player.water,
      isBleeding: this.player.isBleeding,
      energyBoostSec: this.player.energyBoostTimer,
      bodyArmor: this.player.bodyArmor,
      headArmor: this.player.headArmor,
      bandages: cntBandages,
      medkits: cntMedkits,
      drinks: cntDrinks,
      injectors: cntInjectors,
      grenades: cntGrenades,
      injectorBuffText: injTags.length > 0 ? injTags.join(' · ') : null,
      stormHazard: stormHaz,
      stormResistance: this.player.stormResistance,
      bossLabel,
      isCrouching: this.player.isCrouching,
      inLowCover: !isBunker && this.player.inLowCover,
      activeReloadBuffSec: this.player.activeWeapon.quickReloadBuffTimer,
      flashlightOn: this.player.flashlightOn,
      apAmmoRounds: this.player.apAmmoRounds,
      useApAmmo: this.player.useApAmmo,
      ammoType: this.player.getEffectiveAmmoType(),
      ammoReserves: this.player.ammoReserves,
      hasFracture: this.player.hasFracture,
      painkillerSec: this.player.painkillerTimer,
      weightLabel: this.player.weightState.label,
      weightTier: this.player.weightState.tier,
      secondaryEventText:
        !isBunker && !this.secondaryEventDone
          ? `★ ${getSecondaryEventForSector(this.activeSector).title}`
          : null,
      activeAction: this.player.activeAction,
      canDash: this.player.canDash,
      isAds: (!isBunker || this.inPracticeBay) && this.player.activeWeapon.adsValue > 0.25,
      inPracticeBay: this.inPracticeBay,
      activeWeaponIndex: this.player.activeWeaponIndex,
      weapon: this.player.activeWeapon,
      scatterDeg: this.player.activeWeapon.getCurrentScatterDeg(this.player.stats),
      aimingHead: this.aimingEnemyHead,
      pointerX: this.pointerScreen.x,
      pointerY: this.pointerScreen.y,
      poiName: isBunker ? (this.inPracticeBay ? 'Andén 6 · Rincón de Prácticas' : 'Andén 6 (Refugio Seguro)') : this.currentPoiName,
      nearestExName: nearestEx.name,
      nearestExDist: Math.round(nearestExDist),
      bossDist: bossAliveDist,
      raidStats: this.raidStats,
      tide: tideSnap,
      powerMode: this.activeSector === 'aduana_bajamar' ? this.bajamarWorld.getPowerMode() : undefined,
      unburdened: !isBunker && this.droppedBackpack !== null,
      isSwimming: !isBunker && this.player.isSwimming,
      isBinoculars: !isBunker && this.isBinoculars,
      escortText:
        !isBunker && this.escortSurvivor?.state === 'following'
          ? `ESCOLTA: LINA · HP ${Math.ceil(this.escortSurvivor.health)} · RUIDO ${Math.ceil(this.escortSurvivor.noiseCountdown)}s`
          : null,
      speedrunSec: !isBunker && this.activeRuleset.timedEvacuation ? this.raidStats.elapsedSec : null,
      decoyCharges: this.decoyCharges,
      portableLadderCharges: this.portableLadderCharges,
      hasDroppedBackpack: this.droppedBackpack !== null,
    });

    // Polish #49: Throttled dynamic minimap updates (every 4th frame ~15Hz) using cached static layer!
    if (!isBunker && this.frameCounter % 4 === 0) {
      this.renderMinimapNow(false);
      if (this.hud.isFullMapOpen()) this.renderMinimapNow(true);
    }

    if (!isBunker) this.lightBudget.update(this.camera, this.player.root.position.y, dt);
    this.renderGameplayFrame();
  }

  private renderGameplayFrame(): void {
    if (this.shaderWarmupPending) return;
    // Dialogs already pause gameplay. Repaint their background at a lower rate.
    if (this.hud.isAnyModalOpen() && this.frameCounter % 6 !== 0) {
      this.telemetry.rendersSkippedIdle++;
      return;
    }
    this.composer.render();
  }

  /**
   * Compiles the active location's shaders without blocking the main thread where
   * KHR_parallel_shader_compile is available. Rendering waits up to 2.5 s.
   */
  private warmupShaders(): Promise<void> {
    const token = ++this.shaderWarmupToken;
    this.shaderWarmupPending = true;
    let compile: Promise<unknown>;
    try {
      compile = this.renderer.compileAsync(this.scene, this.camera);
      // Upload this location's textures now too (first-use uploads were the remaining first-frame stall)
      const seen = new Set<THREE.Texture>();
      this.scene.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!mat) return;
        for (const m of Array.isArray(mat) ? mat : [mat]) {
          for (const value of Object.values(m)) {
            const tex = value as THREE.Texture | null;
            if (tex && tex.isTexture && !seen.has(tex)) {
              seen.add(tex);
              this.renderer.initTexture(tex);
            }
          }
        }
      });
    } catch (err) {
      this.recordError(`Precompilación de shaders: ${String(err)}`);
      compile = Promise.resolve();
    }
    const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 2500));
    return Promise.race([compile, timeout])
      .catch(() => undefined)
      .then(() => {
        if (token === this.shaderWarmupToken) this.shaderWarmupPending = false;
      });
  }

  // ═══════════════════════════════════════════════════════════
  // TANDAS 1-4 HELPER METHODS & TEST BRIDGE
  // ═══════════════════════════════════════════════════════════

  private toggleBinoculars(): void {
    if (this.mode !== 'raid' || this.raidEnded || this.player.isDead) return;
    this.isBinoculars = !this.isBinoculars;
    this.audio.play('binoc_click', 0.45, 0.04);
    const markedCount = this.enemies.filter((e) => !e.isDead && e.markedTimer > 0).length;
    this.hud.setBinocularsOverlay(this.isBinoculars, markedCount);
    if (this.isBinoculars) {
      this.hud.showSubtitle('[PRISMÁTICOS] Vista de observación activa · Apunta con línea de visión para marcar patrullas.', 2800);
    }
  }

  private deployNoiseDecoy(): void {
    if (this.mode !== 'raid' || this.raidEnded || this.player.isDead) return;
    if (this.decoyCharges <= 0) {
      this.audio.play('ui_cancel', 0.45, 0.04);
      this.hud.pushToast('No te quedan señuelos de ruido en esta salida.');
      return;
    }
    this.decoyCharges--;
    this.raidStats.decoyUsed = true;
    const pos = this.player.root.position.clone().addScaledVector(this.player.aimDirection, 1.4);
    pos.y = this.raidWorld.getGroundHeight(pos.x, pos.z);
    this.audio.play('decoy_ring', 0.65, 0.04);
    this.extras.spawnSoundRipple(pos.x, pos.z, 22, 0xfacc15);
    this.soundPings.push({ x: pos.x, z: pos.z, life: 2.2, maxLife: 2.2, color: '#facc15' });
    let heard = 0;
    for (const enemy of this.enemies) {
      if (!enemy.isDead && enemy.notifySoundHeard(pos, 22)) heard++;
    }
    this.hud.showSubtitle(
      `[SEÑUELO] Despertador colocado (${this.decoyCharges} rest.) · ${heard} patrulla${heard === 1 ? '' : 's'} investigan y luego vuelven a su rutina.`,
      4400
    );
    this.hud.pushToast(`⏰ Señuelo activado (${heard} patrullas dentro del radio de oído).`);
  }

  private tryDeployNearestPortableLadder(): void {
    if (this.mode !== 'raid' || this.activeSector !== 'aduana_bajamar') return;
    const mount = this.bajamarWorld.updatePortableLadderPreview(this.player.root.position, this.portableLadderCharges > 0);
    if (!mount) {
      this.hud.pushToast('Acércate a un punto compatible de escalera portátil (muestra silueta verde).');
      return;
    }
    const inter = this.bajamarWorld.interactables.find((i) => i.id === `interact_${mount.id}`);
    if (inter) this.handleWorldInteractable(inter);
  }

  private requestDropBackpack(): void {
    if (this.mode !== 'raid' || this.raidEnded || this.player.isDead) return;
    if (this.droppedBackpack) {
      const d = Math.round(this.player.root.position.distanceTo(this.droppedBackpack.pos));
      this.hud.pushToast(`Tu mochila ya está en el suelo a ${d} m (marcada en el mapa). Acércate y pulsa [E] para recogerla.`);
      return;
    }
    this.clearHeldInputs();
    const equippedSummary = [
      `Arma 1: ${this.player.weapons[0].stats.name}`,
      `Arma 2: ${this.player.weapons[1].stats.name}`,
      `Chaleco: ${this.player.bodyArmor ? this.player.bodyArmor.name : 'Ninguno'}`,
      `Casco: ${this.player.headArmor ? this.player.headArmor.name : 'Ninguno'}`,
      `Caja Segura protegida: ${this.raidSafeBox.length} objeto${this.raidSafeBox.length === 1 ? '' : 's'}`,
    ];
    const containsTape = this.raidBackpack.some((i) => i.questKey === 'night_tape');
    this.hud.openBackpackDropModal(equippedSummary, this.raidBackpack, containsTape);
  }

  private confirmDropBackpack(): void {
    if (this.mode !== 'raid' || this.droppedBackpack) return;
    // Move items ATOMICALLY out of raidBackpack into droppedBackpack.items (single source of truth!)
    const movedItems = this.raidBackpack.splice(0, this.raidBackpack.length);
    const pos = this.player.root.position.clone();
    pos.y = this.raidWorld.getGroundHeight(pos.x, pos.z);

    const mesh = new THREE.Group();
    const bag = this.assets.instantiateNormalized('loot_bag', 0.72, { groundY: true, centerXZ: true });
    mesh.add(bag);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.86, 24),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.06;
    mesh.add(halo);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    const inter: WorldInteractable = {
      id: 'dropped_backpack_unit',
      kind: 'dropped_backpack',
      label: `Recoger tu mochila (${movedItems.length} obj.)`,
      position: pos.clone(),
      radius: 2.8,
      used: false,
      mesh,
      halo,
    };
    this.raidWorld.interactables.push(inter);
    this.droppedBackpack = { items: movedItems, pos, mesh, interactable: inter };
    this.extractWithoutBackpackConfirmed = false;
    this.raidStats.droppedBackpackCount = (this.raidStats.droppedBackpackCount ?? 0) + 1;
    this.audio.play('ui_equip', 0.52, 0.04);
    this.hud.pushToast(`🎒 Mochila soltada (${movedItems.length} obj.) · +22 % velocidad y dash más rápido.`);
  }

  private pickupDroppedBackpack(): void {
    if (!this.droppedBackpack) return;
    const recovered = this.droppedBackpack.items.splice(0, this.droppedBackpack.items.length);
    this.raidBackpack.push(...recovered);
    this.clearDroppedBackpackEntity();
    this.audio.play('pickup_item', 0.58, 0.04);
    this.hud.pushToast(`🎒 Mochila recogida (${recovered.length} obj. devueltos sin duplicados).`);
  }

  private clearDroppedBackpackEntity(): void {
    if (!this.droppedBackpack) return;
    this.scene.remove(this.droppedBackpack.mesh);
    const idx = this.raidWorld.interactables.findIndex((i) => i.id === 'dropped_backpack_unit');
    if (idx >= 0) this.raidWorld.interactables.splice(idx, 1);
    this.droppedBackpack = null;
  }

  private spawnLinaEscort(): void {
    this.clearEscortEntity();
    const pos = new THREE.Vector3(18.5, 0, 14.5);
    this.escortSurvivor = new EscortSurvivor(pos, this.assets);
    this.scene.add(this.escortSurvivor.root);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.12, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    const inter: WorldInteractable = {
      id: 'bajamar_lina_escort',
      kind: 'escort_survivor',
      label: 'Hablar con Lina (Superviviente · Pide escolta)',
      position: pos.clone(),
      radius: 3.1,
      used: false,
      reusable: true,
      mesh: this.escortSurvivor.root,
      halo,
    };
    this.linaInteractable = inter;
    this.bajamarWorld.interactables.push(inter);
  }

  private openLinaRaidDialogue(): void {
    if (!this.escortSurvivor || this.escortSurvivor.state !== 'waiting') return;
    this.clearHeldInputs();
    this.hud.openDialogue(buildLinaRaidDialogue(this.linaDeferredBefore), {
      onChoice: (choiceId) => {
        if (!this.escortSurvivor) return;
        if (choiceId === 'lina_accept') {
          this.escortSurvivor.startFollowing();
          if (this.linaInteractable) this.linaInteractable.used = true;
          this.hud.pushToast('✓ Lina te sigue a su ritmo hacia la Rampa de Inspección (ruido cada 7 s).');
        } else if (choiceId === 'lina_defer') {
          this.linaDeferredBefore = true;
          this.hud.pushToast('Lina espera aquí hasta que vuelvas por ella.');
        } else if (choiceId === 'lina_decline') {
          this.escortSurvivor.decline();
          if (this.linaInteractable) this.linaInteractable.used = true;
          if (this.activeRuleset.mode === 'campaign') {
            this.campaign.worldState.linaEscortOutcome = 'declined';
            syncCampaignJournal(this.campaign);
            this.persistProfile();
          }
          this.hud.pushToast('Seguiste adelante sin escoltar a Lina (se reflejará en el Andén 6).');
        }
      },
      onComplete: () => {},
      onDismiss: () => {},
    });
  }

  private clearEscortEntity(): void {
    if (this.escortSurvivor) {
      this.scene.remove(this.escortSurvivor.root);
      this.escortSurvivor = null;
    }
    if (this.linaInteractable) {
      const idx = this.bajamarWorld.interactables.findIndex((i) => i.id === 'bajamar_lina_escort');
      if (idx >= 0) this.bajamarWorld.interactables.splice(idx, 1);
      this.linaInteractable = null;
    }
    this.linaDeferredBefore = false;
  }

  private applyPlayerGraffiti(surfaceId: string, text: string): void {
    const surf = this.bajamarWorld.graffitiSurfaces.find((s) => s.surfaceId === surfaceId);
    if (!surf) return;
    const isChallenge = this.activeRuleset.mode !== 'campaign';
    const marks = isChallenge ? [] : this.campaign.worldState.graffitiMarks;
    const existingIdx = marks.findIndex((m) => m.surfaceId === surfaceId);
    const nextMark = { surfaceId, label: surf.label, text, updatedAt: new Date().toISOString() };
    if (existingIdx >= 0) {
      marks[existingIdx] = nextMark;
    } else {
      if (marks.length >= 4) marks.shift(); // Replace oldest when hitting 4/sector limit!
      marks.push(nextMark);
    }
    this.bajamarWorld.applyGraffitiMarks(isChallenge ? [nextMark] : marks);
    if (!isChallenge) this.persistProfile();
    this.audio.play('spray_paint', 0.55, 0.05);
    this.hud.pushToast(`🎨 Rastro pintado en ${surf.label}: «${text}» (${marks.length}/4).`);
  }

  private handleAnnexDoorChoice(action: 'code' | 'breach'): void {
    if (action === 'code') {
      if (this.bajamarWorld.openAnnexServiceDoor(false)) {
        this.audio.play('power_switch', 0.55, 0.04);
        this.hud.pushToast('✓ Código 4719 aceptado: Puerta de servicio del Anexo abierta en silencio.');
      }
    } else {
      if (this.bajamarWorld.openAnnexServiceDoor(true)) {
        this.audio.play('glass_break', 0.65, 0.04);
        const doorPos = new THREE.Vector3(29, 0, -11);
        this.extras.spawnSoundRipple(doorPos.x, doorPos.z, 22, 0xf97316);
        let heard = 0;
        for (const e of this.enemies) {
          if (!e.isDead && e.notifySoundHeard(doorPos, 22)) heard++;
        }
        this.hud.showSubtitle(
          `[PUERTA FORZADA] Acceso del anexo abierto con ruido (${heard} patrullas alertadas · persistirá al extraer).`,
          4500
        );
      }
    }
  }

  private triggerInterceptedEnemyRadio(): void {
    this.enemyRadioShiftDone = true;
    const ev = pickSectorInterceptedRadio(this.activeSector);
    this.lastInterceptedRadio = ev.text;
    this.audio.play('radio_squelch', 0.48, 0.04);
    this.hud.showSubtitle(`[${ev.sender}] ${ev.text}`, 5800);

    // Log into radio log / journal for this raid!
    this.profile.radioLog.unshift({
      id: `enemy-radio-${Date.now()}`,
      sender: ev.sender,
      role: ev.role,
      text: ev.text,
      timestamp: new Date().toISOString(),
    });
    if (this.profile.radioLog.length > 40) this.profile.radioLog.pop();

    // Perform REAL patrol reassignment on an alive sector patrol!
    const mover = this.enemies.find((e) => !e.isDead && e.state === 'patrol');
    if (mover) {
      if (this.activeSector === 'aduana_bajamar') {
        mover.reassignPatrol([
          [-21.5, 8],
          [-21.5, -14],
          [-12, -24],
        ]);
      } else {
        mover.notifySoundHeard(this.player.root.position, 42, {
          investigateOnly: true,
          barkText: ev.bark,
        });
      }
    }
    this.hud.pushToast(`📻 ${ev.toast}`);
  }

  private maybeTriggerOnboardingTip(flagId: string, tipText: string): void {
    if (!this.profile.tutorialFlags[flagId]) {
      this.profile.tutorialFlags[flagId] = true;
      this.hud.pushToast(`💡 ${tipText}`);
      this.persistProfile();
    }
  }

  private applyDirectorEventOutput(out: RaidDirectorEventOutput): void {
    if (out.spawnedContainer) {
      this.containers.push(out.spawnedContainer);
      for (const enemy of this.enemies) {
        if (!enemy.isDead) {
          enemy.notifySoundHeard(out.spawnedContainer.position, 28, {
            investigateOnly: true,
            barkText: '¡Bengala verde! ¡A por la caja!',
          });
        }
      }
    }
    if (out.spawnedEnemies) {
      for (const unit of out.spawnedEnemies) {
        unit.colorblindMarkers = this.settings.colorblindMarkers !== false;
        this.enemies.push(unit);
        this.scene.add(unit.root);
      }
    }
    if (out.soundRipple) {
      this.extras.spawnSoundRipple(out.soundRipple.x, out.soundRipple.z, out.soundRipple.radius, out.soundRipple.color);
    }
    if (out.subtitle) this.hud.showSubtitle(out.subtitle, 5000);
    if (out.announcement) this.hud.pushToast(out.announcement);
    this.audio.play('radio_squelch', 0.45, 0.04);
  }

  /** Inspection bridge for deterministic verification alongside live keyboard/mouse play. */
  private exposeTestBridge(): void {
    if (!import.meta.env.DEV) return;
    const getState = () => ({
      coordinates: 'Metros desde el origen del sector. X crece hacia la derecha, Y indica altura y Z crece hacia abajo en el mapa.',
      phase: this.phase,
      mode: this.mode,
      sector: this.activeSector,
      playerPos: {
        x: Math.round(this.player.root.position.x * 100) / 100,
        y: Math.round(this.player.root.position.y * 100) / 100,
        z: Math.round(this.player.root.position.z * 100) / 100,
      },
      health: this.player.health,
      stamina: this.player.stamina,
      paused: this.hud.isAnyModalOpen(),
      display: {
        width: this.viewport.width,
        height: this.viewport.height,
        bufferWidth: this.canvas.width,
        bufferHeight: this.canvas.height,
        aspect: this.camera.aspect,
        fov: this.camera.fov,
        touch: this.touch.enabled,
      },
      weapon: {
        model: this.player.activeWeapon.stats.modelKey,
        loaded: this.player.activeWeapon.magAmmo,
        reserve: this.player.activeWeapon.reserveAmmo,
        ammoType: this.player.getEffectiveAmmoType(),
        reloading: this.player.activeWeapon.isReloading,
      },
      elapsedSec: this.raidStats.elapsedSec,
      shotsFired: this.raidStats.shotsFired,
      specialShots: this.raidStats.ammoSpecialShots ?? 0,
      isSwimming: this.player.isSwimming,
      weaponVisible: this.player.weaponMount.visible,
      isBinoculars: this.isBinoculars,
      hudlessMode: Boolean(this.settings.hudlessMode),
      hasDroppedBackpack: this.droppedBackpack !== null,
      droppedBackpackCount: this.droppedBackpack?.items.length ?? 0,
      raidBackpackCount: this.raidBackpack.length,
      hasTapeInBag: this.raidBackpack.some((i) => i.questKey === 'night_tape'),
      hasTapeInDropped: this.droppedBackpack?.items.some((i) => i.questKey === 'night_tape') ?? false,
      archiveWindowBroken: this.bajamarWorld.archiveWindowBroken,
      exteriorLadderUnlocked: this.bajamarWorld.exteriorLadderUnlocked,
      annexDoorOpen: this.bajamarWorld.annexDoorOpen,
      doorConfig: this.bajamarWorld.getDoorConfig(),
      outpostState: this.bajamarWorld.getOutpostState(),
      tide: this.bajamarWorld.getTideSnapshot(this.player.root.position),
      escortState: this.escortSurvivor?.state ?? null,
      ruleset: this.activeRuleset,
      rumor: this.activeRumor,
      enemyRadioShiftDone: this.enemyRadioShiftDone,
      worldState: this.campaign.worldState,
      rubles: this.profile.rubles,
      raidsCompleted: this.profile.raidsCompleted,
      l2Stage: this.campaign.l2Stage,
      refugeRoutine: this.bunkerWorld.getCurrentRoutine(),
    });
    const testWindow = window as unknown as Record<string, unknown>;
    testWindow.render_game_to_text = () => JSON.stringify(getState());
    testWindow.advanceTime = (ms: number) => {
      if (!Number.isFinite(ms) || ms <= 0 || this.contextLost) return;
      this.manualTestTime = true;
      const steps = Math.ceil(ms / (1000 / 60));
      const dt = ms / (1000 * steps);
      for (let i = 0; i < steps; i++) {
        this.clock.elapsedTime += dt;
        this.tick(dt);
      }
    };
    testWindow.__MAREA__ = {
      getState,
      teleport: (x: number, z: number) => {
        const y = this.mode === 'raid' ? this.raidWorld.getGroundHeight(x, z) : 0;
        this.player.root.position.set(x, y, z);
        this.lastSafePos.set(x, y, z);
      },
      setTide: (phase: 'low' | 'warning' | 'rising' | 'high') => {
        this.bajamarWorld.setTidePhaseForTest(phase);
      },
      triggerRadioShift: () => this.triggerInterceptedEnemyRadio(),
      killPlayer: () => {
        if (this.mode === 'raid' && !this.raidEnded) this.finishRaid('dead');
      },
      enterBajamar: (ruleset?: RaidRuleset, rumor?: PreDeployRumor | null) => {
        this.campaign.bajamarUnlocked = true;
        if (!this.profile.prologueCompleted) applySkipPrologue(this.profile, 'service_route');
        this.hud.closeAllModals();
        this.enterRaid('aduana_bajamar', ruleset, rumor ?? null);
      },
      enterPoligono: (ruleset?: RaidRuleset, rumor?: PreDeployRumor | null) => {
        this.campaign.bajamarUnlocked = true;
        this.campaign.poligonoUnlocked = true;
        if (this.campaign.poligonoStage === 'locked') this.campaign.poligonoStage = 'accepted';
        if (!this.profile.prologueCompleted) applySkipPrologue(this.profile, 'service_route');
        this.hud.closeAllModals();
        this.enterRaid('poligono_sal', ruleset, rumor ?? null);
      },
      enterJlab: (ruleset?: RaidRuleset, rumor?: PreDeployRumor | null) => {
        this.campaign.bajamarUnlocked = true;
        this.campaign.poligonoUnlocked = true;
        this.campaign.jlabUnlocked = true;
        if (this.campaign.jlabStage === 'locked') this.campaign.jlabStage = 'accepted';
        if (!this.profile.prologueCompleted) applySkipPrologue(this.profile, 'service_route');
        this.hud.closeAllModals();
        this.enterRaid('jlab_tormenta', ruleset, rumor ?? null);
      },
      openStation: (station: BunkerStationId) => {
        if (!this.profile.prologueCompleted) applySkipPrologue(this.profile, 'service_route');
        if (this.mode !== 'bunker') this.enterBunker(false);
        this.openBunkerStation(station);
      },
    };
  }
}
