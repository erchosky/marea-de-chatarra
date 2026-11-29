import { getOriginalIcon } from '../core/icons';
import { getDifficultyTuning } from '../data/buildSystem';
import type { DialogueNode } from '../data/campaign';
import { t } from '../data/localization';
import type { RadioDispatch } from '../data/lore';
import type { SaveInspectionResult, SaveSummary } from '../data/profile';
import {
  DEFAULT_KEY_BINDINGS,
  detectKeyBindingConflict,
  formatKeyCodeLabel,
  getReservedKeyAction,
  KEY_ACTION_LABELS,
} from '../data/settings';
import type { ActiveChannelAction } from '../game/player';
import type {
  AmmoTypeId,
  ArmorEquip,
  BajamarConfigId,
  BajamarPowerMode,
  BunkerStationId,
  ColorblindMode,
  DifficultyId,
  GameMode,
  GameSettings,
  KeyActionId,
  LocaleId,
  PlayerProfile,
  QualityPreset,
  QuestObjective,
  RaidSettlementReport,
  RaidStats,
  SaveUiState,
  SectorId,
  Team,
  WeightTier,
} from '../game/types';
import type { WeaponRuntime } from '../game/weapon';
import type { TideSnapshot } from '../game/worldTypes';
import { DialogueController, type DialogueCallbacks } from './dialogueUI';
import {
  InventoryUIRenderer,
  type GridContext,
  type InventoryActionCallbacks,
} from './inventoryUI';
import { moveMenuFocus } from './menuInput';
import { bindMenuSections, createMenuSections } from './menuSections';
import type { GamepadInputSnapshot } from '../game/gamepad';
import type { MapFilterState } from './minimap';
import { exportPostcardPng, renderExtractionPostcard } from './postcard';
import type { LootItem, RaidPostcardData } from '../game/types';

/** Error messages can quote the file being imported (e.g. JSON.parse snippets): never inject them as markup. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface HudSnapshot {
  mode: GameMode;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  energy: number;
  water: number;
  isBleeding: boolean;
  isCrouching: boolean;
  flashlightOn: boolean;
  energyBoostSec: number;
  bodyArmor: ArmorEquip | null;
  headArmor: ArmorEquip | null;
  bandages: number;
  medkits: number;
  drinks: number;
  injectors?: number;
  grenades: number;
  injectorBuffText?: string | null;
  stormHazard?: { intensity: number; label: string; isCoreZone: boolean } | null;
  stormResistance?: number;
  apAmmoRounds: number;
  useApAmmo: boolean;
  ammoType?: AmmoTypeId;
  ammoReserves?: { inc: number; hp: number };
  hasFracture?: boolean;
  painkillerSec?: number;
  weightLabel?: string;
  weightTier?: WeightTier;
  secondaryEventText?: string | null;
  activeAction: ActiveChannelAction | null;
  canDash: boolean;
  isAds: boolean;
  inPracticeBay?: boolean;
  activeWeaponIndex: number;
  weapon: WeaponRuntime;
  scatterDeg: number;
  aimingHead: boolean;
  pointerX: number;
  pointerY: number;
  poiName: string;
  nearestExName: string;
  nearestExDist: number;
  bossDist: number | null;
  bossLabel?: string;
  raidStats: RaidStats;
  tide?: TideSnapshot | null;
  powerMode?: BajamarPowerMode;
  unburdened?: boolean;
  isSwimming?: boolean;
  isBinoculars?: boolean;
  escortText?: string | null;
  speedrunSec?: number | null;
  decoyCharges?: number;
  portableLadderCharges?: number;
  hasDroppedBackpack?: boolean;
  inLowCover?: boolean;
  activeReloadBuffSec?: number;
}

export interface BunkerStationTagView {
  id: string;
  x: number;
  y: number;
  label: string;
  active: boolean;
  isDeploy: boolean;
  isQuestNpc?: boolean;
}

export class HudController {
  // Gameplay callbacks
  public onWeaponSlotSelect?: (index: number) => void;
  public onUseConsumable?: (kind: 'bandage' | 'medkit' | 'drink') => void;
  public onUseInjectorQuick?: () => void;
  public onThrowGrenadeQuick?: () => void;
  public onToggleBinoculars?: () => void;
  public onDeployDecoy?: () => void;
  public onUsePortableLadder?: () => void;
  public onRequestDropBackpack?: () => void;
  public onConfirmDropBackpack?: () => void;
  public onConfirmExtractWithoutBackpack?: () => void;
  public onSelectGraffiti?: (surfaceId: string, text: string) => void;
  public onAnnexDoorAction?: (action: 'code' | 'breach') => void;
  public onToggleMute?: () => boolean;
  public onCycleAmmo?: () => void;
  public onPrepareRaid?: () => void;
  public onReturnToBunker?: () => void;
  public onConfirmAbandon?: () => void;
  public onOpenInventory?: () => void;
  public onOpenJournal?: () => void;
  public onOpenStationQuick?: (station: BunkerStationId) => void;
  public onInventoryClosed?: () => void;
  public onRetrySave?: () => void;

  // Menu, Pause, Settings, Export/Import callbacks
  public onMenuContinue?: () => void;
  public onMenuNewGameRequest?: () => void;
  public onMenuConfirmNewGame?: () => void;
  public onMenuRecoverBackup?: () => void;
  public onMenuPlayWithoutStorage?: () => void;
  public onSettingsChanged?: (settings: GameSettings) => void;
  public onExportSave?: () => void;
  public onImportFileSelected?: (jsonText: string) => void;
  public onConfirmImportSave?: () => void;
  public onPauseRequested?: () => void;
  public onPauseResume?: () => void;
  public onPauseBackToMenu?: () => void;
  public onPauseAbandon?: () => void;
  public onOpenMap?: () => void;
  public onSignalNext?: () => void;
  public onSignalSkip?: () => void;
  public onConflictResolve?: (choice: 'reload' | 'overwrite' | 'dismiss') => void;
  public onRetryBoot?: () => void;
  public onReturnToMenuFromError?: () => void;
  public onModalClosed?: () => void;
  public onMapFilterChange?: (filters: MapFilterState) => void;
  public onMapZoom?: (delta: number) => void;
  public onMapCenterPlayer?: () => void;
  public onPowerModeSelect?: (mode: BajamarPowerMode) => void;

  public readonly minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  public readonly fullMapCanvas = document.getElementById('fullmap-canvas') as HTMLCanvasElement;

  private invUI = new InventoryUIRenderer();
  private dialogueCtrl = new DialogueController();
  private currentSettings: GameSettings | null = null;
  private listeningKeyAction: KeyActionId | null = null;
  private keyListenHandler: ((e: KeyboardEvent) => void) | null = null;

  // Overlays
  private mainMenuOverlay = document.getElementById('main-menu-overlay')!;
  private menuGamepadHint = document.getElementById('menu-gamepad-hint')!;
  private menuSaveAlert = document.getElementById('menu-save-alert')!;
  private menuContinueBtn = document.getElementById('menu-continue-btn') as HTMLButtonElement;
  private menuContinueMeta = document.getElementById('menu-continue-meta')!;
  private menuNewBtn = document.getElementById('menu-new-btn') as HTMLButtonElement;
  private menuSettingsBtn = document.getElementById('menu-settings-btn') as HTMLButtonElement;
  private selectSettingsSection = bindMenuSections(document.getElementById('settings-sections')!);
  private menuControlsBtn = document.getElementById('menu-controls-btn') as HTMLButtonElement;

  private signalOverlay = document.getElementById('prologue-signal-overlay')!;
  private signalTitleCard = document.getElementById('signal-title-card')!;
  private signalSpeaker = document.getElementById('signal-speaker')!;
  private signalChannel = document.getElementById('signal-channel')!;
  private signalText = document.getElementById('signal-text')!;
  private signalNextBtn = document.getElementById('signal-next-btn') as HTMLButtonElement;
  private signalSkipBtn = document.getElementById('signal-skip-btn') as HTMLButtonElement;

  private gameplayHud = document.getElementById('gameplay-hud')!;
  private crosshair = document.getElementById('crosshair')!;
  private hitmarker = document.getElementById('hitmarker')!;
  private dangerVignette = document.getElementById('danger-vignette')!;
  private hitDirection = document.getElementById('hit-direction')!;
  private worldOverlay = document.getElementById('world-overlay')!;

  private modeBadgeEl = document.getElementById('mode-badge')!;
  private profileBadgeEl = document.getElementById('profile-badge')!;
  private poiBannerEl = document.getElementById('poi-label')!;
  private raidCountersWrap = document.getElementById('raid-counters')!;
  private raidTimerEl = document.getElementById('raid-timer')!;

  private saveStatusPill = document.getElementById('save-status-pill')!;
  private saveStatusText = document.getElementById('save-status-text')!;
  private saveRetryBtn = document.getElementById('save-retry-btn') as HTMLButtonElement;

  private questPanel = document.getElementById('quest-panel')!;
  private questPanelHeading = document.getElementById('quest-panel-heading')!;
  private questListEl = document.getElementById('quest-list')!;

  private compassStrip = document.getElementById('compass-strip')!;
  private compassExtractEl = document.getElementById('compass-extract')!;
  private compassBossEl = document.getElementById('compass-boss')!;
  private tideBanner = document.getElementById('tide-banner')!;
  private tideBannerText = document.getElementById('tide-banner-text')!;
  private bossBarWrap = document.getElementById('boss-bar-wrap')!;
  private bossBarName = document.getElementById('boss-bar-name')!;
  private bossBarHp = document.getElementById('boss-bar-hp')!;
  private bossBar = document.getElementById('boss-bar') as HTMLProgressElement;

  private minimapCard = document.getElementById('minimap-card')!;
  private bunkerHint = document.getElementById('bunker-hint')!;
  private quickbelt = document.getElementById('quickbelt')!;
  private deployTopBtn = document.getElementById('deploy-top-btn') as HTMLButtonElement;
  private journalBtn = document.getElementById('journal-btn') as HTMLButtonElement;
  private pauseBtn = document.getElementById('pause-btn') as HTMLButtonElement;
  private invBtn = document.getElementById('inv-btn') as HTMLButtonElement;
  private muteBtn = document.getElementById('mute-btn') as HTMLButtonElement;

  private radioCard = document.getElementById('radio-card')!;
  private radioSender = document.getElementById('radio-sender')!;
  private radioRole = document.getElementById('radio-role')!;
  private radioText = document.getElementById('radio-text')!;
  private radioTimeout = 0;

  private hpBar = document.getElementById('hp-bar') as HTMLProgressElement;
  private hpText = document.getElementById('hp-text')!;
  private staminaBar = document.getElementById('stamina-bar') as HTMLProgressElement;
  private energyText = document.getElementById('energy-text')!;
  private waterText = document.getElementById('water-text')!;
  private armorBadge = document.getElementById('armor-badge')!;
  private helmetBadge = document.getElementById('helmet-badge')!;
  private bleedBadge = document.getElementById('bleed-badge')!;
  private fractureBadge = document.getElementById('fracture-badge')!;
  private painkillerBadge = document.getElementById('painkiller-badge')!;
  private weightBadge = document.getElementById('weight-badge')!;
  private secondaryEventBadge = document.getElementById('secondary-event-badge')!;
  private boostBadge = document.getElementById('boost-badge')!;
  private injBuffBadge = document.getElementById('inj-buff-badge')!;
  private stanceBadge = document.getElementById('stance-badge')!;
  private practiceBadge = document.getElementById('practice-badge')!;
  private dashBadge = document.getElementById('dash-badge')!;

  private btnBandage = document.getElementById('use-bandage-btn') as HTMLButtonElement;
  private btnMedkit = document.getElementById('use-medkit-btn') as HTMLButtonElement;
  private btnDrink = document.getElementById('use-drink-btn') as HTMLButtonElement;
  private btnInjector = document.getElementById('use-injector-btn') as HTMLButtonElement;
  private btnGrenade = document.getElementById('use-grenade-btn') as HTMLButtonElement;
  private cntBandage = document.getElementById('cnt-bandage')!;
  private cntMedkit = document.getElementById('cnt-medkit')!;
  private cntDrink = document.getElementById('cnt-drink')!;
  private cntInjector = document.getElementById('cnt-injector')!;
  private cntGrenade = document.getElementById('cnt-grenade')!;

  private weaponPanel = document.getElementById('weapon-panel')!;
  private slotBtns = [
    document.getElementById('slot-1-btn') as HTMLButtonElement,
    document.getElementById('slot-2-btn') as HTMLButtonElement,
  ];
  private slot1Name = document.getElementById('slot-1-name')!;
  private slot2Name = document.getElementById('slot-2-name')!;
  private weaponNameEl = document.getElementById('weapon-name')!;
  private apBadgeEl = document.getElementById('ap-badge')!;
  private flashlightBadgeEl = document.getElementById('flashlight-badge')!;
  private ammoMagEl = document.getElementById('ammo-mag')!;
  private ammoReserveEl = document.getElementById('ammo-reserve')!;
  private reloadRow = document.getElementById('reload-row')!;
  private reloadBar = document.getElementById('reload-bar') as HTMLProgressElement;
  private reloadActiveKbd = document.getElementById('reload-active-kbd')!;
  private chReloadWrap = document.getElementById('ch-reload-wrap')!;
  private chReloadRing = document.getElementById('ch-reload-ring') as HTMLProgressElement;
  private chReloadSweet = document.getElementById('ch-reload-sweet')!;
  private coverBadge = document.getElementById('cover-badge')!;
  private activeReloadBadge = document.getElementById('active-reload-badge')!;
  private readonly supportsAttrNumber =
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('width: attr(value type(<number>))');

  private extractBanner = document.getElementById('extract-banner')!;
  private extractTitle = document.getElementById('extract-title')!;
  private extractSeconds = document.getElementById('extract-seconds')!;
  private extractProgress = document.getElementById('extract-progress') as HTMLProgressElement;

  private actionBanner = document.getElementById('action-banner')!;
  private actionLabel = document.getElementById('action-label')!;
  private actionProgress = document.getElementById('action-progress') as HTMLProgressElement;

  private statusFeed = document.getElementById('status-feed')!;
  private loadingScreen = document.getElementById('loading-screen')!;
  private loadingKicker = document.getElementById('loading-kicker')!;
  private loadingTitle = document.getElementById('loading-title')!;
  private loadingBrief = document.getElementById('loading-brief')!;
  private loadingTags = document.getElementById('loading-tags')!;
  private loadingStatus = document.getElementById('loading-status')!;
  private loadingBar = document.getElementById('loading-bar') as HTMLProgressElement;
  private loadingTip = document.getElementById('loading-tip')!;
  private loadingErrorActions = document.getElementById('loading-error-actions')!;
  private loadingRetryBtn = document.getElementById('loading-retry-btn') as HTMLButtonElement;
  private loadingMenuBtn = document.getElementById('loading-menu-btn') as HTMLButtonElement;

  // Dialogs
  private powerPanelModal = document.getElementById('power-panel-modal') as HTMLDialogElement;
  private powerPanelOptions = document.getElementById('power-panel-options')!;
  private newGameConfirmModal = document.getElementById('newgame-confirm-modal') as HTMLDialogElement;
  private newGameConfirmDesc = document.getElementById('newgame-confirm-desc')!;

  private settingsModal = document.getElementById('settings-modal') as HTMLDialogElement;
  private setMaster = document.getElementById('set-master') as HTMLInputElement;
  private setMasterVal = document.getElementById('set-master-val')!;
  private setSfx = document.getElementById('set-sfx') as HTMLInputElement;
  private setSfxVal = document.getElementById('set-sfx-val')!;
  private setMusic = document.getElementById('set-music') as HTMLInputElement;
  private setMusicVal = document.getElementById('set-music-val')!;
  private setQuality = document.getElementById('set-quality') as HTMLSelectElement;
  private setRenderScale = document.getElementById('set-render-scale') as HTMLSelectElement;
  private setUiScale = document.getElementById('set-ui-scale') as HTMLSelectElement;
  private setMapMode = document.getElementById('set-map-mode') as HTMLSelectElement;
  private setReducedMotion = document.getElementById('set-reduced-motion') as HTMLInputElement;
  private setHudless = document.getElementById('set-hudless') as HTMLInputElement;
  private setSubtitles = document.getElementById('set-subtitles') as HTMLInputElement;
  private setDifficulty = document.getElementById('set-difficulty') as HTMLSelectElement;
  private setColorblindMode = document.getElementById('set-colorblind-mode') as HTMLSelectElement;
  private setLocale = document.getElementById('set-locale') as HTMLSelectElement;
  private setAutoPause = document.getElementById('set-auto-pause') as HTMLInputElement;
  private setColorblindMarkers = document.getElementById('set-colorblind-markers') as HTMLInputElement;
  private keybindsGrid = document.getElementById('keybinds-grid')!;
  private keybindStatus = document.getElementById('keybind-status')!;
  private keybindResetBtn = document.getElementById('keybind-reset-btn') as HTMLButtonElement;
  private saveExportBtn = document.getElementById('save-export-btn') as HTMLButtonElement;
  private saveImportFile = document.getElementById('save-import-file') as HTMLInputElement;
  private saveImportPreview = document.getElementById('save-import-preview')!;

  private pauseModal = document.getElementById('pause-modal') as HTMLDialogElement;
  private pauseSubtitle = document.getElementById('pause-modal-subtitle')!;
  private pauseResumeBtn = document.getElementById('pause-resume-btn') as HTMLButtonElement;
  private pauseSettingsBtn = document.getElementById('pause-settings-btn') as HTMLButtonElement;
  private pauseInRaid = false;
  private pauseMenuBtn = document.getElementById('pause-menu-btn') as HTMLButtonElement;

  private conflictModal = document.getElementById('conflict-modal') as HTMLDialogElement;
  private raidModal = document.getElementById('raid-modal') as HTMLDialogElement;
  private raidModalTitle = document.getElementById('raid-modal-title')!;
  private raidModalSubtitle = document.getElementById('raid-modal-subtitle')!;
  private raidSummary = document.getElementById('raid-summary')!;
  private raidTitlesWrap = document.getElementById('raid-titles-wrap')!;
  private raidCoachPanel = document.getElementById('raid-coach-panel')!;
  private raidLootList = document.getElementById('raid-loot-list')!;
  private raidModalRestartBtn = document.getElementById('raid-modal-restart-btn') as HTMLButtonElement;
  private raidPostcardBtn = document.getElementById('raid-postcard-btn') as HTMLButtonElement;

  private bpDropModal = document.getElementById('backpack-drop-modal') as HTMLDialogElement;
  private bpDropPreview = document.getElementById('bp-drop-preview')!;
  private extractNoBagModal = document.getElementById('extract-nobag-modal') as HTMLDialogElement;
  private extractNoBagBody = document.getElementById('extract-nobag-body')!;
  private graffitiModal = document.getElementById('graffiti-modal') as HTMLDialogElement;
  private graffitiSubtitle = document.getElementById('graffiti-subtitle')!;
  private graffitiChoices = document.getElementById('graffiti-choices')!;
  private annexDoorModal = document.getElementById('annex-door-modal') as HTMLDialogElement;
  private annexDoorSubtitle = document.getElementById('annex-door-subtitle')!;
  private annexDoorChoices = document.getElementById('annex-door-choices')!;
  private postcardModal = document.getElementById('postcard-modal') as HTMLDialogElement;
  private postcardCanvas = document.getElementById('postcard-canvas') as HTMLCanvasElement;
  private postcardBackBtn = document.getElementById('postcard-back-btn') as HTMLButtonElement;
  private postcardExportBtn = document.getElementById('postcard-export-btn') as HTMLButtonElement;

  private subtitlesBar = document.getElementById('subtitles-bar')!;
  private hudPeekBanner = document.getElementById('hud-peek-banner')!;
  private binocOverlay = document.getElementById('binoc-overlay')!;
  private binocReadout = document.getElementById('binoc-readout')!;
  private unburdenedBadge = document.getElementById('unburdened-badge')!;
  private swimBadge = document.getElementById('swim-badge')!;
  private escortBadge = document.getElementById('escort-badge')!;
  private speedrunBadge = document.getElementById('speedrun-badge')!;
  private toolBinocBtn = document.getElementById('tool-binoc-btn') as HTMLButtonElement;
  private toolDecoyBtn = document.getElementById('tool-decoy-btn') as HTMLButtonElement;
  private toolLadderBtn = document.getElementById('tool-ladder-btn') as HTMLButtonElement;
  private toolDropBagBtn = document.getElementById('tool-dropbag-btn') as HTMLButtonElement;
  private stateBinoc = document.getElementById('state-binoc')!;
  private cntDecoy = document.getElementById('cnt-decoy')!;
  private cntLadder = document.getElementById('cnt-ladder')!;
  private stateDropBag = document.getElementById('state-dropbag')!;

  private subtitlesTimeout = 0;
  private peekTimeout = 0;
  private lastPostcardData: RaidPostcardData | null = null;
  private lastPostcardSectorId = 'aduana_bajamar';
  private reopenRaidAfterPostcard = false;

  private abandonModal = document.getElementById('abandon-modal') as HTMLDialogElement;
  private helpModal = document.getElementById('help-modal') as HTMLDialogElement;
  private helpDynamicGrid = document.getElementById('help-dynamic-grid')!;
  private mapModal = document.getElementById('map-modal') as HTMLDialogElement;
  private mapModalTitle = document.getElementById('map-modal-title')!;
  private mapFltLoot = document.getElementById('map-flt-loot') as HTMLInputElement;
  private mapFltEnemies = document.getElementById('map-flt-enemies') as HTMLInputElement;
  private mapFltBeacons = document.getElementById('map-flt-beacons') as HTMLInputElement;
  private mapZoomOutBtn = document.getElementById('map-zoom-out-btn') as HTMLButtonElement;
  private mapZoomInBtn = document.getElementById('map-zoom-in-btn') as HTMLButtonElement;
  private mapCenterBtn = document.getElementById('map-center-btn') as HTMLButtonElement;

  private journalModal = document.getElementById('journal-modal') as HTMLDialogElement;
  private journalBody = document.getElementById('journal-body')!;
  private invModal = document.getElementById('inventory-modal') as HTMLDialogElement;
  private invModalTitle = document.getElementById('inv-modal-title')!;
  private invBody = document.getElementById('inventory-body')!;
  private inventoryActions = document.getElementById('inventory-actions')!;
  private stationModal = document.getElementById('station-modal') as HTMLDialogElement;
  private stationModalTitle = document.getElementById('station-modal-title')!;
  private stationBody = document.getElementById('station-body')!;
  private stationActions = document.getElementById('station-actions')!;
  private stationNavigation = document.getElementById('station-navigation')!;

  private lootPromptEl: HTMLDivElement;
  private stationTagEls = new Map<string, HTMLDivElement>();
  private hitmarkerTimeout = 0;
  private hitDirTimeout = 0;
  private savePillTimeout = 0;
  private lastText = new Map<HTMLElement, string>();
  private menuBusy = false;

  constructor() {
    (document.getElementById('qb-img-bandage') as HTMLImageElement).src = getOriginalIcon('bandage');
    (document.getElementById('qb-img-medkit') as HTMLImageElement).src = getOriginalIcon('medkit');
    (document.getElementById('qb-img-drink') as HTMLImageElement).src = getOriginalIcon('drink');
    (document.getElementById('qb-img-grenade') as HTMLImageElement).src = getOriginalIcon('grenade');

    this.lootPromptEl = document.createElement('div');
    this.lootPromptEl.className = 'loot-prompt';
    this.lootPromptEl.hidden = true;
    this.worldOverlay.appendChild(this.lootPromptEl);

    document.addEventListener('click', (e) => {
      const btn = (e.target as Element | null)?.closest?.('button');
      if (btn && !btn.closest('dialog') && !btn.closest('#main-menu-overlay') && !btn.closest('#prologue-signal-overlay')) {
        btn.blur();
      }
    });

    // Main Menu bindings
    this.menuContinueBtn.addEventListener('click', () => {
      if (!this.menuBusy && !this.menuContinueBtn.disabled) this.onMenuContinue?.();
    });
    this.menuNewBtn.addEventListener('click', () => {
      if (!this.menuBusy) this.onMenuNewGameRequest?.();
    });
    this.menuSettingsBtn.addEventListener('click', () => this.openSettingsModal());
    this.menuControlsBtn.addEventListener('click', () => this.openControlsModal());
    document.getElementById('pause-controls-btn')!.addEventListener('click', () => this.openControlsModal());
    this.settingsModal.addEventListener('click', (event) => {
      if (this.listeningKeyAction && (event.target as Element).closest('[role="tab"]')) {
        this.stopKeyListening();
        this.keybindStatus.textContent = 'Cambio de tecla cancelado.';
        if (this.currentSettings) this.renderKeybindingsUI(this.currentSettings);
      }
    });

    const clearGamepadStyle = () => document.body.classList.remove('menu-gamepad-active');
    document.addEventListener('pointerdown', clearGamepadStyle);
    document.addEventListener('keydown', (event) => {
      if (event.isTrusted) clearGamepadStyle();
    });

    this.mainMenuOverlay.addEventListener('keydown', (e) => {
      if (this.isAnyModalOpen()) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        moveMenuFocus(this.mainMenuOverlay, e.key === 'ArrowLeft' ? 'left' : 'right');
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const buttons = Array.from(
        this.mainMenuOverlay.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      ).filter((b) => !b.closest('[hidden]'));
      if (buttons.length === 0) return;
      e.preventDefault();
      const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        idx < 0 ? buttons[0]
          : buttons[(idx + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length];
      next.focus();
    });

    this.signalNextBtn.addEventListener('click', () => this.onSignalNext?.());
    this.signalSkipBtn.addEventListener('click', () => this.onSignalSkip?.());
    this.loadingRetryBtn.addEventListener('click', () => this.onRetryBoot?.());
    this.loadingMenuBtn.addEventListener('click', () => this.onReturnToMenuFromError?.());
    this.saveRetryBtn.addEventListener('click', () => this.onRetrySave?.());

    this.newGameConfirmModal.addEventListener('close', () => {
      const action = this.newGameConfirmModal.returnValue;
      this.newGameConfirmModal.returnValue = '';
      if (action === 'confirm') this.onMenuConfirmNewGame?.();
    });

    // Settings controls
    const emitSettings = () => {
      const curKeys = this.currentSettings?.keyBindings ?? { ...DEFAULT_KEY_BINDINGS };
      const cbMode = (this.setColorblindMode?.value as ColorblindMode) || 'none';
      const settings: GameSettings = {
        masterVolume: Number(this.setMaster.value) / 100,
        sfxVolume: Number(this.setSfx.value) / 100,
        musicVolume: Number(this.setMusic.value) / 100,
        quality: this.setQuality.value as QualityPreset,
        reducedCameraMotion: this.setReducedMotion.checked,
        uiScale: Number(this.setUiScale.value) || 1,
        renderScale: Number(this.setRenderScale.value) || 1,
        mapMode: this.setMapMode.value === 'hold' ? 'hold' : 'toggle',
        keyBindings: { ...curKeys },
        hudlessMode: this.setHudless.checked,
        subtitlesEnabled: this.setSubtitles.checked,
        difficulty: (this.setDifficulty?.value as DifficultyId) || 'estandar',
        colorblindMode: cbMode,
        locale: (this.setLocale?.value as LocaleId) === 'en' ? 'en' : 'es',
        autoPauseOnBlur: this.setAutoPause ? this.setAutoPause.checked : true,
        colorblindMarkers: this.setColorblindMarkers ? this.setColorblindMarkers.checked : true,
      };
      this.setMasterVal.textContent = `${this.setMaster.value}%`;
      this.setSfxVal.textContent = `${this.setSfx.value}%`;
      this.setMusicVal.textContent = `${this.setMusic.value}%`;
      this.currentSettings = settings;
      this.applyUiScale(settings.uiScale);
      this.setHudlessMode(Boolean(settings.hudlessMode));
      this.onSettingsChanged?.(settings);
    };
    this.setMaster.addEventListener('input', emitSettings);
    this.setSfx.addEventListener('input', emitSettings);
    this.setMusic.addEventListener('input', emitSettings);
    this.setQuality.addEventListener('change', emitSettings);
    this.setRenderScale.addEventListener('change', emitSettings);
    this.setUiScale.addEventListener('change', emitSettings);
    this.setMapMode.addEventListener('change', emitSettings);
    this.setReducedMotion.addEventListener('change', emitSettings);
    this.setHudless.addEventListener('change', emitSettings);
    this.setSubtitles.addEventListener('change', emitSettings);
    for (const option of this.setDifficulty.options) {
      const tuning = getDifficultyTuning(option.value as DifficultyId);
      const delta = Math.round((tuning.damageFactorToPlayer - 1) * 100);
      option.textContent = delta === 0 ? tuning.name : `${tuning.name} · ${delta > 0 ? '+' : ''}${delta}% daño recibido`;
    }
    this.setDifficulty.addEventListener('change', emitSettings);
    this.setColorblindMode?.addEventListener('change', emitSettings);
    this.setLocale?.addEventListener('change', emitSettings);
    this.setAutoPause?.addEventListener('change', emitSettings);
    this.setColorblindMarkers?.addEventListener('change', emitSettings);

    // Quick-tool bar bindings (Ideas 3, 9, 13, 15)
    this.toolBinocBtn.addEventListener('click', () => this.onToggleBinoculars?.());
    this.toolDecoyBtn.addEventListener('click', () => this.onDeployDecoy?.());
    this.toolLadderBtn.addEventListener('click', () => this.onUsePortableLadder?.());
    this.toolDropBagBtn.addEventListener('click', () => this.onRequestDropBackpack?.());
    this.apBadgeEl.addEventListener('click', () => this.onCycleAmmo?.());

    // Tanda 1-4 Modals close handlers (reset returnValue cleanly per modern-web-guidance)
    this.bpDropModal.addEventListener('close', () => {
      const val = this.bpDropModal.returnValue;
      this.bpDropModal.returnValue = '';
      if (val === 'confirm') this.onConfirmDropBackpack?.();
    });
    this.extractNoBagModal.addEventListener('close', () => {
      const val = this.extractNoBagModal.returnValue;
      this.extractNoBagModal.returnValue = '';
      if (val === 'extract') this.onConfirmExtractWithoutBackpack?.();
    });
    this.graffitiModal.addEventListener('close', () => {
      this.graffitiModal.returnValue = '';
    });
    this.annexDoorModal.addEventListener('close', () => {
      this.annexDoorModal.returnValue = '';
    });

    // Idea 30: Postcard modal — Cancel/Esc returns to Raid Results modal!
    this.raidPostcardBtn.addEventListener('click', () => {
      if (!this.lastPostcardData) return;
      this.reopenRaidAfterPostcard = true;
      if (this.raidModal.open) this.raidModal.close('postcard');
      renderExtractionPostcard(this.postcardCanvas, this.lastPostcardData);
      this.postcardModal.showModal();
    });
    this.postcardBackBtn.addEventListener('click', () => {
      this.postcardModal.close('back');
    });
    this.postcardExportBtn.addEventListener('click', () => {
      exportPostcardPng(this.postcardCanvas, this.lastPostcardSectorId);
      this.pushToast('Postal de extracción guardada en PNG.');
    });
    this.postcardModal.addEventListener('close', () => {
      this.postcardModal.returnValue = '';
      if (this.reopenRaidAfterPostcard) {
        this.reopenRaidAfterPostcard = false;
        if (!this.raidModal.open) this.raidModal.showModal();
      }
    });

    // Light-dismiss backdrop fallback for closedby="any" dialogs (pointerdown/pointerup outside)
    for (const dlg of [this.bpDropModal, this.graffitiModal, this.annexDoorModal, this.postcardModal]) {
      let startedOnBackdrop = false;
      dlg.addEventListener('pointerdown', (e) => {
        startedOnBackdrop = e.target === dlg;
      });
      dlg.addEventListener('pointerup', (e) => {
        if (startedOnBackdrop && e.target === dlg) dlg.close('dismiss');
        startedOnBackdrop = false;
      });
    }

    this.keybindResetBtn.addEventListener('click', () => {
      if (!this.currentSettings) return;
      this.stopKeyListening();
      this.currentSettings.keyBindings = { ...DEFAULT_KEY_BINDINGS };
      this.renderKeybindingsUI(this.currentSettings);
      this.syncKeyHints(this.currentSettings);
      this.keybindStatus.textContent = 'Teclas restauradas a sus valores iniciales.';
      this.onSettingsChanged?.({ ...this.currentSettings });
    });

    // Save Export / Import (Polish #2)
    this.saveExportBtn.addEventListener('click', () => this.onExportSave?.());
    document.getElementById('save-import-btn')!.addEventListener('click', () => this.saveImportFile.click());
    this.saveImportFile.addEventListener('change', () => {
      const file = this.saveImportFile.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          this.onImportFileSelected?.(reader.result);
        }
      };
      reader.readAsText(file);
      this.saveImportFile.value = '';
    });

    // Pause modal
    this.pauseResumeBtn.addEventListener('click', () => {
      if (this.pauseModal.open) this.pauseModal.close('resume');
    });
    this.pauseSettingsBtn.addEventListener('click', () => this.openSettingsModal());
    document.getElementById('pause-map-btn')!.addEventListener('click', () => this.onOpenMap?.());
    document.getElementById('pause-base-btn')!.addEventListener('click', () => this.onOpenStationQuick?.('deploy_gate'));
    document.getElementById('pause-inventory-btn')!.addEventListener('click', () => this.onOpenInventory?.());
    document.getElementById('pause-journal-btn')!.addEventListener('click', () => this.onOpenJournal?.());
    this.pauseMenuBtn.addEventListener('click', () => {
      if (this.pauseInRaid) this.onPauseAbandon?.();
      else this.pauseModal.close('menu');
    });
    this.stationNavigation.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-station]');
      if (button?.dataset.station && button.getAttribute('aria-current') !== 'page') {
        this.onOpenStationQuick?.(button.dataset.station as BunkerStationId);
      }
    });
    this.pauseModal.addEventListener('close', () => {
      const action = this.pauseModal.returnValue;
      this.pauseModal.returnValue = '';
      if (action === 'menu') this.onPauseBackToMenu?.();
      else this.onPauseResume?.();
    });

    this.conflictModal.addEventListener('close', () => {
      const val = this.conflictModal.returnValue;
      this.conflictModal.returnValue = '';
      // Esc / closing without a choice must never discard this tab's progress: postpone the decision.
      if (val === 'overwrite') this.onConflictResolve?.('overwrite');
      else if (val === 'reload') this.onConflictResolve?.('reload');
      else this.onConflictResolve?.('dismiss');
    });

    // Map filters & zoom controls (Polish #37 & #39)
    const emitMapFilters = () => {
      this.onMapFilterChange?.({
        showLoot: this.mapFltLoot.checked,
        showEnemies: this.mapFltEnemies.checked,
        showBeacons: this.mapFltBeacons.checked,
      });
    };
    this.mapFltLoot.addEventListener('change', emitMapFilters);
    this.mapFltEnemies.addEventListener('change', emitMapFilters);
    this.mapFltBeacons.addEventListener('change', emitMapFilters);
    this.mapZoomInBtn.addEventListener('click', () => this.onMapZoom?.(0.35));
    this.mapZoomOutBtn.addEventListener('click', () => this.onMapZoom?.(-0.35));
    this.mapCenterBtn.addEventListener('click', () => this.onMapCenterPlayer?.());

    // Gameplay HUD bindings
    this.slotBtns.forEach((btn, idx) => btn.addEventListener('click', () => this.onWeaponSlotSelect?.(idx)));
    this.btnBandage.addEventListener('click', () => this.onUseConsumable?.('bandage'));
    this.btnMedkit.addEventListener('click', () => this.onUseConsumable?.('medkit'));
    this.btnDrink.addEventListener('click', () => this.onUseConsumable?.('drink'));
    this.btnInjector.addEventListener('click', () => this.onUseInjectorQuick?.());
    this.btnGrenade.addEventListener('click', () => this.onThrowGrenadeQuick?.());

    this.deployTopBtn.addEventListener('click', () => this.onOpenStationQuick?.('deploy_gate'));
    this.journalBtn.addEventListener('click', () => this.onOpenJournal?.());
    this.pauseBtn.addEventListener('click', () => this.onPauseRequested?.());
    this.minimapCard.addEventListener('click', () => this.onOpenMap?.());
    this.invBtn.addEventListener('click', () => this.onOpenInventory?.());
    this.muteBtn.addEventListener('click', () => {
      const muted = this.onToggleMute?.() ?? false;
      this.muteBtn.setAttribute('aria-pressed', String(muted));
    });

    // Modal close hooks
    this.invModal.addEventListener('close', () => {
      this.invUI.clearSelection();
      this.onInventoryClosed?.();
      this.onModalClosed?.();
    });
    this.settingsModal.addEventListener('close', () => {
      this.stopKeyListening();
      this.onModalClosed?.();
    });
    this.stationModal.addEventListener('close', () => this.invUI.clearSelection());
    for (const d of [
      this.helpModal,
      this.mapModal,
      this.journalModal,
      this.stationModal,
      this.powerPanelModal,
    ]) {
      d.addEventListener('close', () => this.onModalClosed?.());
    }

    this.abandonModal.addEventListener('close', () => {
      const action = this.abandonModal.returnValue;
      this.abandonModal.returnValue = '';
      if (action === 'abandon') {
        if (this.pauseModal.open) this.pauseModal.close();
        this.onConfirmAbandon?.();
      } else this.onModalClosed?.();
    });

    this.raidModal.addEventListener('close', () => {
      const action = this.raidModal.returnValue;
      this.raidModal.returnValue = '';
      if (action === 'postcard') return;
      if (action === 'prepare') this.onPrepareRaid?.();
      else this.onReturnToBunker?.();
    });

    // Progressive enhancement fallback for closedby="any" (MWG dialog guide)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e: PointerEvent, dialog: HTMLDialogElement) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dlg of [
        this.helpModal,
        this.mapModal,
        this.journalModal,
        this.invModal,
        this.stationModal,
        this.settingsModal,
      ]) {
        let pressedOutside = false;
        dlg.addEventListener('pointerdown', (e) => {
          pressedOutside = isOutside(e, dlg);
        });
        dlg.addEventListener('pointerup', (e) => {
          if (pressedOutside && isOutside(e, dlg)) dlg.close();
        });
      }
    }
  }

  private setText(el: HTMLElement, text: string): void {
    if (this.lastText.get(el) === text) return;
    this.lastText.set(el, text);
    el.textContent = text;
  }

  private applyUiScale(scale: number): void {
    document.body.classList.toggle('ui-scale-115', scale === 1.15);
    document.body.classList.toggle('ui-scale-125', scale === 1.25);
  }

  private stopKeyListening(): void {
    if (this.keyListenHandler) {
      window.removeEventListener('keydown', this.keyListenHandler, true);
      this.keyListenHandler = null;
    }
    this.listeningKeyAction = null;
  }

  private renderKeybindingsUI(settings: GameSettings): void {
    const focusedAction = (document.activeElement as HTMLElement | null)?.dataset.keyAction;
    this.keybindsGrid.innerHTML = '';
    for (const action of Object.keys(DEFAULT_KEY_BINDINGS) as KeyActionId[]) {
      const row = document.createElement('div');
      row.className = 'keybind-row';
      const label = document.createElement('span');
      label.textContent = KEY_ACTION_LABELS[action];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `keybind-btn ${this.listeningKeyAction === action ? 'is-listening' : ''}`;
      btn.dataset.keyAction = action;
      btn.textContent =
        this.listeningKeyAction === action
          ? 'Pulsa tecla…'
          : formatKeyCodeLabel(settings.keyBindings[action]);

      btn.addEventListener('click', () => {
        this.stopKeyListening();
        this.listeningKeyAction = action;
        this.keybindStatus.textContent = `Asignando «${KEY_ACTION_LABELS[action]}»: pulsa la nueva tecla (Esc para cancelar).`;
        this.renderKeybindingsUI(settings);

        this.keyListenHandler = (e: KeyboardEvent) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.code === 'Escape') {
            this.stopKeyListening();
            this.keybindStatus.textContent = 'Cambio de tecla cancelado.';
            this.renderKeybindingsUI(settings);
            return;
          }
          const reserved = getReservedKeyAction(e.code);
          if (reserved) {
            this.keybindStatus.textContent = `⚠️ [${formatKeyCodeLabel(e.code)}] está reservada para «${reserved}». Elige otra tecla.`;
            this.stopKeyListening();
            this.renderKeybindingsUI(settings);
            return;
          }
          const conflict = detectKeyBindingConflict(settings.keyBindings, action, e.code);
          if (conflict) {
            this.keybindStatus.textContent = `⚠️ Conflicto: [${formatKeyCodeLabel(e.code)}] ya está asignada a «${KEY_ACTION_LABELS[conflict]}». Elige otra tecla.`;
            this.stopKeyListening();
            this.renderKeybindingsUI(settings);
            return;
          }
          settings.keyBindings[action] = e.code;
          this.stopKeyListening();
          this.keybindStatus.textContent = `✓ «${KEY_ACTION_LABELS[action]}» asignada a [${formatKeyCodeLabel(e.code)}].`;
          this.renderKeybindingsUI(settings);
          this.syncKeyHints(settings);
          this.onSettingsChanged?.({ ...settings, keyBindings: { ...settings.keyBindings } });
        };
        window.addEventListener('keydown', this.keyListenHandler, true);
      });

      row.append(label, btn);
      this.keybindsGrid.appendChild(row);
      if (action === focusedAction) btn.focus({ preventScroll: true });
    }
  }

  public syncKeyHints(settings: GameSettings): void {
    const k = settings.keyBindings;
    const iLbl = formatKeyCodeLabel(k.interact);
    const invLbl = formatKeyCodeLabel(k.inventory);
    const jLbl = formatKeyCodeLabel(k.journal);
    const mLbl = formatKeyCodeLabel(k.map);
    const gLbl = formatKeyCodeLabel(k.grenade);
    const rLbl = formatKeyCodeLabel(k.reload);
    const dLbl = formatKeyCodeLabel(k.dash);
    const cLbl = formatKeyCodeLabel(k.crouch);
    const vLbl = formatKeyCodeLabel(k.melee);
    const bLbl = formatKeyCodeLabel(k.ap_ammo);
    const lLbl = formatKeyCodeLabel(k.flashlight);
    const xLbl = formatKeyCodeLabel(k.mark_crate);

    const setById = (id: string, text: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setById('kbd-journal-hint', jLbl);
    setById('kbd-journal-btn', jLbl);
    setById('kbd-inv-btn', invLbl);
    setById('radar-key-label', mLbl);
    setById('kbd-grenade-slot', gLbl);
    setById('hint-interact-key', iLbl);
    setById('hint-inv-key', invLbl);
    setById('hint-journal-key', jLbl);
    this.reloadActiveKbd.textContent = rLbl;
    this.chReloadSweet.textContent = rLbl;

    this.helpDynamicGrid.replaceChildren();
    if (!this.helpDynamicGrid.dataset.activeSection && window.matchMedia('(pointer: coarse)').matches) {
      this.helpDynamicGrid.dataset.activeSection = 'help-dynamic-grid-touch';
    }
    const help = createMenuSections(this.helpDynamicGrid, 'Método de control', [
      ['keyboard', 'Teclado y ratón'], ['gamepad', 'Mando'], ['touch', 'Pantalla táctil'],
    ]);
    help.keyboard.innerHTML = `
      <div class="help-grid">
        <div>
          <h3>Movimiento y combate</h3>
          <ul class="help-list">
            <li><kbd>WASD</kbd> Moverse · <kbd>Shift</kbd> Correr · <kbd>${cLbl}</kbd> Agacharse</li>
            <li><kbd>${dLbl}</kbd> Esquivar · <kbd>Botón izq.</kbd> Disparar · <kbd>Botón der.</kbd> Apuntar</li>
            <li><kbd>${rLbl}</kbd> Recargar · <kbd>Q</kbd> o <kbd>1</kbd>/<kbd>2</kbd> Cambiar de arma</li>
            <li><kbd>${bLbl}</kbd> Rotar munición · <kbd>${gLbl}</kbd> Granada · <kbd>${vLbl}</kbd> Cuchillo · <kbd>${lLbl}</kbd> Linterna</li>
          </ul>
        </div>
        <div>
          <h3>Exploración y menús</h3>
          <ul class="help-list">
            <li><kbd>${iLbl}</kbd> Interactuar · <kbd>${xLbl}</kbd> Marcar cajón</li>
            <li><kbd>${invLbl}</kbd> Mochila · <kbd>${jLbl}</kbd> Diario · <kbd>${mLbl}</kbd> Mapa (${settings.mapMode === 'hold' ? 'mantener pulsado' : 'alternar'})</li>
            <li><kbd>Tab</kbd> Cambiar de control · <kbd>Enter</kbd> Elegir · <kbd>Esc</kbd> Volver o pausar</li>
            <li><kbd>Alt</kbd> + <kbd>Enter</kbd> Pantalla completa en navegadores compatibles</li>
          </ul>
        </div>
      </div>
    `;
    help.gamepad.innerHTML = `
      <div class="help-grid help-single">
        <div>
          <h3>Navegación con mando</h3>
          <ul class="help-list">
            <li>Usa la cruceta o el stick izquierdo. <kbd>A</kbd> elige y <kbd>B</kbd> vuelve.</li>
            <li><kbd>Start</kbd> abre la pausa. <kbd>View</kbd> abre el mapa en incursión.</li>
            <li>En partida, <kbd>X</kbd> interactúa (o recarga si no hay nada cerca), <kbd>Y</kbd> cambia de arma y <kbd>R3</kbd> recarga.</li>
            <li><kbd>RT</kbd> dispara y <kbd>LT</kbd> apunta. <kbd>A</kbd> esquiva y <kbd>B</kbd> cambia la postura.</li>
          </ul>
        </div>
      </div>
    `;
    help.touch.innerHTML = `
      <div class="help-grid help-single">
        <div>
          <h3>Controles táctiles</h3>
          <ul class="help-list">
            <li>Arrastra el círculo izquierdo para moverte y el derecho para apuntar y disparar.</li>
            <li>Toca el escenario para apuntar sin disparar y el minimapa para abrir el mapa.</li>
            <li>Usa <strong>Interactuar</strong> junto a cajas y estaciones. <strong>Más</strong> reúne el sigilo y otras acciones.</li>
          </ul>
        </div>
      </div>
    `;
  }

  public syncSettingsInputs(settings: GameSettings): void {
    this.currentSettings = settings;
    const m = Math.round(settings.masterVolume * 100);
    const s = Math.round(settings.sfxVolume * 100);
    const mu = Math.round(settings.musicVolume * 100);
    this.setMaster.value = String(m);
    this.setMasterVal.textContent = `${m}%`;
    this.setSfx.value = String(s);
    this.setSfxVal.textContent = `${s}%`;
    this.setMusic.value = String(mu);
    this.setMusicVal.textContent = `${mu}%`;
    this.setQuality.value = settings.quality;
    this.setRenderScale.value = String(settings.renderScale);
    this.setUiScale.value = String(settings.uiScale);
    this.setMapMode.value = settings.mapMode;
    this.setReducedMotion.checked = settings.reducedCameraMotion;
    this.setHudless.checked = Boolean(settings.hudlessMode);
    this.setSubtitles.checked = settings.subtitlesEnabled !== false;
    if (this.setDifficulty) this.setDifficulty.value = settings.difficulty ?? 'estandar';
    if (this.setColorblindMode) this.setColorblindMode.value = settings.colorblindMode ?? 'none';
    if (this.setLocale) this.setLocale.value = settings.locale ?? 'es';
    if (this.setAutoPause) this.setAutoPause.checked = settings.autoPauseOnBlur !== false;
    if (this.setColorblindMarkers) this.setColorblindMarkers.checked = settings.colorblindMarkers !== false;
    this.setHudlessMode(Boolean(settings.hudlessMode));
    document.body.classList.toggle('reduced-motion', settings.reducedCameraMotion);
    this.applyUiScale(settings.uiScale);
    this.renderKeybindingsUI(settings);
    this.syncKeyHints(settings);
  }

  // Polish #1: Save status indicator ("Guardando...", "Guardado", "Reintentar")
  public setSaveStatus(state: SaveUiState, message?: string): void {
    window.clearTimeout(this.savePillTimeout);
    if (state === 'idle') {
      this.saveStatusPill.hidden = true;
      return;
    }
    this.saveStatusPill.hidden = false;
    this.saveStatusPill.className = `save-status-pill ${
      state === 'saving' ? 'is-saving' : state === 'error' ? 'is-error' : ''
    }`;
    this.saveRetryBtn.hidden = state !== 'error';
    if (state === 'saving') {
      this.saveStatusText.textContent = 'Guardando…';
    } else if (state === 'saved') {
      this.saveStatusText.textContent = 'Guardado ✓';
      this.savePillTimeout = window.setTimeout(() => {
        this.saveStatusPill.hidden = true;
      }, 2200);
    } else {
      this.saveStatusText.textContent = message ? `Error: ${message}` : 'Error al guardar';
    }
  }

  public showImportPreview(
    res:
      | { ok: true; summary: SaveSummary; exportedAt: string | null }
      | { ok: false; message: string }
  ): void {
    this.saveImportPreview.hidden = false;
    if (!res.ok) {
      this.saveImportPreview.innerHTML = `<p style="color:#fca5a5;margin:0"><strong>Importación rechazada:</strong> ${escapeHtml(res.message)} Tu perfil actual sigue intacto.</p>`;
      return;
    }
    const dt = res.exportedAt
      ? new Date(res.exportedAt).toLocaleString('es-ES')
      : 'Fecha no disponible';
    this.saveImportPreview.innerHTML = `
      <p style="margin:0 0 6px"><strong>Vista previa del archivo:</strong> ${res.summary.chapterLabel} · Nv.${res.summary.level} · ${res.summary.rubles.toLocaleString('es-ES')} ¤ · ${dt}</p>
      <p style="margin:0 0 8px;color:#cbd5e1;font-size:11px">Punto seguro: ${res.summary.lastSafePoint}. Confirmar reemplazará el perfil activo actual.</p>
    `;
    const row = document.createElement('div');
    row.className = 'dev-btn-row';
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'primary-btn-sm';
    okBtn.textContent = 'Confirmar y reemplazar perfil';
    okBtn.addEventListener('click', () => {
      this.saveImportPreview.hidden = true;
      this.onConfirmImportSave?.();
    });
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'small-btn';
    cancelBtn.textContent = 'Cancelar (conservar actual)';
    cancelBtn.addEventListener('click', () => {
      this.saveImportPreview.hidden = true;
    });
    row.append(okBtn, cancelBtn);
    this.saveImportPreview.appendChild(row);
  }

  public openDialogue(node: DialogueNode, callbacks: DialogueCallbacks): void {
    this.dialogueCtrl.open(node, callbacks);
  }

  public closeDialogue(): void {
    this.dialogueCtrl.close();
  }

  public openPowerPanelModal(
    config: BajamarConfigId,
    currentMode: BajamarPowerMode
  ): void {
    this.powerPanelOptions.innerHTML = '';
    const hoistDisabled = config === 'hoist_maintenance';

    const opts: Array<{
      mode: BajamarPowerMode;
      title: string;
      effect: string;
      disabled?: boolean;
    }> = [
      {
        mode: 'hoist',
        title:
          currentMode === 'hoist'
            ? '✓ Montacargas (CHUPANDO LUZ)'
            : hoistDisabled
              ? 'Montacargas — AVERIADO («En trámite sindical»)'
              : 'Dar corriente al Montacargas',
        effect: hoistDisabled
          ? 'Cerrado por mantenimiento del primo del concejal. Usa la Bomba del canal o la Escalera de servicio.'
          : 'Efecto: Mueve la plataforma hacia la Cabina elevada. Abajo el canal sigue subiendo como una bañera atascada.',
        disabled: hoistDisabled,
      },
      {
        mode: 'pump',
        title:
          currentMode === 'pump'
            ? '✓ Bomba del canal (TRAGANDO AGUA)'
            : 'Dar corriente a la Bomba del canal',
        effect:
          'Efecto: Vacía la piscina de aguas turbias del canal aunque suba la marea para colarte por detrás hasta la escalera. Apaga el Montacargas.',
      },
      {
        mode: 'none',
        title:
          currentMode === 'none'
            ? '✓ Todo apagado (Modo Ahorro Energético)'
            : 'Cortar corriente (Ruta exterior)',
        effect:
          'Efecto: Dejas todo a cero para ahorrarle electricidad al ayuntamiento. La pasarela alta exterior sigue abierta.',
      },
    ];

    for (const o of opts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dialogue-choice-btn';
      btn.disabled = Boolean(o.disabled);
      btn.innerHTML = `
        <span class="choice-copy">
          <strong>${o.title}</strong>
          <small>${o.effect}</small>
        </span>
      `;
      btn.addEventListener('click', () => {
        this.powerPanelModal.close();
        this.onPowerModeSelect?.(o.mode);
      });
      this.powerPanelOptions.appendChild(btn);
    }

    if (!this.powerPanelModal.open) this.powerPanelModal.showModal();
  }

  public setMenuBusy(busy: boolean): void {
    this.menuBusy = busy;
    this.mainMenuOverlay.setAttribute('aria-busy', String(busy));
    this.menuNewBtn.disabled = busy;
    if (busy) {
      this.menuContinueBtn.disabled = true;
    }
  }

  public showMainMenu(inspection: SaveInspectionResult): void {
    this.closeAllModals();
    this.hideLoading();
    this.signalOverlay.hidden = true;
    this.gameplayHud.hidden = true;
    this.crosshair.hidden = true;
    this.updateLootPrompt(null);
    this.updateBunkerStationTags(null);
    this.mainMenuOverlay.hidden = false;
    this.menuBusy = false;
    this.mainMenuOverlay.setAttribute('aria-busy', 'false');
    document.getElementById('game-canvas')!.style.cursor = 'default';

    this.menuSaveAlert.hidden = true;
    this.menuSaveAlert.innerHTML = '';
    this.menuNewBtn.disabled = false;
    this.menuNewBtn.classList.remove('menu-btn-primary');
    this.menuContinueBtn.classList.remove('menu-btn-primary');
    const continueWrap = this.menuContinueBtn.closest<HTMLElement>('.menu-continue-wrap');
    if (continueWrap) continueWrap.hidden = inspection.status !== 'valid';

    if (inspection.status === 'valid') {
      const s = inspection.summary;
      const dateStr = s.updatedAt
        ? new Date(s.updatedAt).toLocaleString('es-ES', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : 'Fecha desconocida';
      this.menuContinueBtn.disabled = false;
      this.menuContinueBtn.classList.add('menu-btn-primary');
      this.menuContinueMeta.textContent = `${s.lastSafePoint} · Nv. ${s.level} · ${dateStr}`;
      this.menuContinueBtn.focus();

      if (s.interruptedRaid) {
        this.menuSaveAlert.hidden = false;
        this.menuSaveAlert.className = 'menu-save-alert is-warn';
        this.menuSaveAlert.innerHTML =
          '<strong>Escaqueo detectado:</strong> cerraste la pestaña en mitad del lío; al pulsar <em>Continuar partida</em> la Guardia confiscará tu mochila una sola vez.';
      }
    } else if (inspection.status === 'missing') {
      this.menuContinueBtn.disabled = true;
      this.menuNewBtn.classList.add('menu-btn-primary');
      this.menuNewBtn.focus();
    } else if (inspection.status === 'recoverable') {
      this.menuContinueBtn.disabled = true;
      this.menuSaveAlert.hidden = false;
      this.menuSaveAlert.className = 'menu-save-alert is-warn';
      this.menuSaveAlert.innerHTML = `<p><strong>Archivo principal dañado:</strong> ${escapeHtml(inspection.primaryError)}</p>`;
      const recBtn = document.createElement('button');
      recBtn.type = 'button';
      recBtn.className = 'primary-btn-sm';
      recBtn.textContent = 'Recuperar copia válida';
      recBtn.addEventListener('click', () => this.onMenuRecoverBackup?.());
      this.menuSaveAlert.appendChild(recBtn);
      recBtn.focus();
    } else if (inspection.status === 'incompatible') {
      this.menuContinueBtn.disabled = true;
      this.menuSaveAlert.hidden = false;
      this.menuSaveAlert.className = 'menu-save-alert is-error';
      this.menuSaveAlert.innerHTML = `<p><strong>No se pudo cargar el guardado:</strong> ${escapeHtml(inspection.message)}</p>`;
      this.menuNewBtn.focus();
    } else {
      this.menuContinueBtn.disabled = true;
      this.menuSaveAlert.hidden = false;
      this.menuSaveAlert.className = 'menu-save-alert is-error';
      this.menuSaveAlert.innerHTML = `<p><strong>Almacenamiento bloqueado:</strong> ${escapeHtml(inspection.message)}</p>`;
      const memBtn = document.createElement('button');
      memBtn.type = 'button';
      memBtn.className = 'secondary-btn';
      memBtn.textContent = 'Jugar en modo sesión';
      memBtn.addEventListener('click', () => this.onMenuPlayWithoutStorage?.());
      this.menuSaveAlert.appendChild(memBtn);
      memBtn.focus();
    }
  }

  public hideMainMenu(): void {
    this.mainMenuOverlay.hidden = true;
  }

  public showPrologueSignal(beat: {
    speaker: string;
    channel: string;
    text: string;
    showTitle: boolean;
    isLast: boolean;
  }): void {
    this.mainMenuOverlay.hidden = true;
    this.gameplayHud.hidden = true;
    const opening = this.signalOverlay.hidden;
    this.signalOverlay.hidden = false;
    if (opening) this.signalNextBtn.focus({ preventScroll: true });
    this.setText(this.signalSpeaker, beat.speaker);
    this.setText(this.signalChannel, beat.channel);
    this.setText(this.signalText, beat.text);
    this.signalTitleCard.hidden = !beat.showTitle;
    this.setText(this.signalNextBtn, beat.isLast ? 'Despertar con resaca en Andén 6' : 'Seguir oyendo');
  }

  public hidePrologueSignal(): void {
    this.signalOverlay.hidden = true;
  }

  public showGameplayHud(): void {
    this.mainMenuOverlay.hidden = true;
    this.signalOverlay.hidden = true;
    this.gameplayHud.hidden = false;
  }

  public openNewGameConfirmModal(hasCorruptedData = false): void {
    this.newGameConfirmDesc.innerHTML = hasCorruptedData
      ? 'Existen datos dañados o incompatibles. Confirmar los sustituirá por una partida nueva.'
      : 'Se reemplazará tu partida guardada. Tus <strong>Ajustes</strong> se conservarán.';
    this.newGameConfirmModal.returnValue = '';
    if (!this.newGameConfirmModal.open) this.newGameConfirmModal.showModal();
  }

  public openSettingsModal(): void {
    this.saveImportPreview.hidden = true;
    if (!this.settingsModal.open) {
      const currentSection = document.getElementById('settings-sections')!.dataset.activeSection;
      this.selectSettingsSection(currentSection ?? 'settings-game');
      this.settingsModal.showModal();
      this.settingsModal.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
    }
  }

  public openControlsModal(): void {
    if (this.helpModal.open) return;
    this.helpModal.showModal();
    this.helpDynamicGrid.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }

  public openPauseModal(inRaid: boolean): void {
    this.pauseInRaid = inRaid;
    this.pauseSubtitle.textContent = inRaid ? this.modeBadgeEl.textContent : 'Andén 6';
    document.getElementById('pause-map-btn')!.hidden = !inRaid;
    document.getElementById('pause-base-btn')!.hidden = inRaid;
    this.pauseMenuBtn.dataset.i18n = inRaid ? 'pause.abandon' : 'pause.menu';
    this.pauseMenuBtn.textContent = t(this.currentSettings?.locale, inRaid ? 'pause.abandon' : 'pause.menu');
    this.pauseMenuBtn.classList.toggle('btn-danger-outline', inRaid);
    this.pauseModal.returnValue = '';
    if (!this.pauseModal.open) this.pauseModal.showModal();
  }

  public isPauseOpen(): boolean {
    return this.pauseModal.open;
  }

  public openConflictModal(): void {
    this.conflictModal.returnValue = '';
    if (!this.conflictModal.open) this.conflictModal.showModal();
  }

  public openJournalModal(profile: PlayerProfile, quests: QuestObjective[]): void {
    if (this.journalModal.open) {
      this.journalModal.close();
      return;
    }
    if (!this.canOpenFromPause()) return;
    this.journalBody.innerHTML = '';

    delete this.journalBody.dataset.activeSection;
    this.invUI.renderJournalAndCodex(this.journalBody, profile, quests);
    this.journalModal.showModal();
    this.journalBody.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }

  public setGameMode(mode: GameMode, sectorOrPrologue: SectorId | boolean = false): void {
    const isBunker = mode === 'bunker';
    const isPrologue = sectorOrPrologue === true;
    if (this.setDifficulty) {
      // Difficulty is fixed for the whole raid (the engine enforces it too).
      this.setDifficulty.disabled = !isBunker;
      this.setDifficulty.title = isBunker ? '' : 'Bloqueada durante la incursión: cámbiala desde el Andén 6.';
    }
    const sector: SectorId =
      sectorOrPrologue === 'jlab_tormenta' ||
      sectorOrPrologue === 'poligono_sal' ||
      sectorOrPrologue === 'aduana_bajamar'
        ? sectorOrPrologue
        : 'zona_cero';

    this.setText(
      this.modeBadgeEl,
      isBunker
        ? isPrologue
          ? 'PRÓLOGO'
          : 'ANDÉN 6'
        : sector === 'jlab_tormenta'
          ? 'LABORATORIO J · 03:17'
          : sector === 'poligono_sal'
            ? 'EL POLÍGONO DE LA SAL'
            : sector === 'aduana_bajamar'
              ? 'ADUANA DE BAJAMAR'
              : 'PATIO DE BOMBAS'
    );
    this.setText(
      this.mapModalTitle,
      sector === 'jlab_tormenta'
        ? 'Mapa Táctico — Laboratorio J (Núcleo 03:17)'
        : sector === 'poligono_sal'
          ? 'Mapa Táctico — El Polígono de la Sal'
          : sector === 'aduana_bajamar'
            ? 'Mapa Táctico — La Aduana de Bajamar'
            : 'Mapa Táctico — Patio de Bombas'
    );

    this.profileBadgeEl.hidden = !isBunker;
    this.raidCountersWrap.hidden = isBunker;
    this.questPanel.hidden = false;
    this.setText(this.questPanelHeading, isBunker ? 'ENCARGO ACTUAL' : 'OBJETIVO');
    this.compassStrip.hidden = isBunker;
    this.tideBanner.hidden = isBunker || sector !== 'aduana_bajamar';
    this.minimapCard.hidden = isBunker;
    this.bunkerHint.hidden = !isBunker;
    this.quickbelt.hidden = isBunker;
    this.deployTopBtn.hidden = !isBunker || isPrologue;
    this.weaponPanel.hidden = isBunker;
    this.crosshair.hidden = isBunker;
    if (!isBunker) this.updateBunkerStationTags(null);
    document.getElementById('game-canvas')!.style.cursor = isBunker ? 'default' : 'none';
  }

  public setPrologueObjective(text: string): void {
    this.questListEl.innerHTML = '';
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = text;
    const strong = document.createElement('strong');
    strong.textContent = 'ACTIVO';
    li.append(span, strong);
    this.questListEl.appendChild(li);
  }

  public openAbandonModal(backpackCount: number, safeCount: number, backpackDropped: boolean): void {
    if (this.abandonModal.open) return;
    const impact = document.getElementById('abandon-impact')!;
    impact.replaceChildren();
    for (const [label, value] of [
      ['Mochila que perderás', backpackDropped ? 'En el suelo' : `${backpackCount} objetos`],
      ['Objetos protegidos', `${safeCount} en la caja segura`],
    ]) {
      const name = document.createElement('dt');
      const detail = document.createElement('dd');
      name.textContent = label;
      detail.textContent = value;
      impact.append(name, detail);
    }
    document.getElementById('abandon-modal-subtitle')!.textContent =
      'Perderás el botín sin asegurar y la investigación pendiente de extraer.';
    this.abandonModal.returnValue = '';
    this.abandonModal.showModal();
  }

  public toggleHelpModal(): void {
    if (this.helpModal.open) this.helpModal.close();
    else if (!this.isAnyModalOpen()) this.openControlsModal();
  }

  public showRadioDispatch(dispatch: RadioDispatch, durationMs = 7200, isPa = false): void {
    this.radioSender.textContent = dispatch.sender;
    this.radioRole.textContent = dispatch.role;
    this.radioText.textContent = dispatch.text;
    this.radioCard.classList.toggle('is-pa', isPa);
    this.radioCard.hidden = false;
    window.clearTimeout(this.radioTimeout);
    this.radioTimeout = window.setTimeout(() => {
      this.radioCard.hidden = true;
    }, durationMs);
  }

  public flashDamageDirection(angleDeg: number): void {
    this.hitDirection.style.setProperty('--hit-angle', `${Math.round(angleDeg)}deg`);
    this.hitDirection.classList.add('active');
    window.clearTimeout(this.hitDirTimeout);
    this.hitDirTimeout = window.setTimeout(() => {
      this.hitDirection.classList.remove('active');
    }, 280);
  }

  public updateBossBar(visible: boolean, name: string, hp: number, maxHp: number): void {
    this.bossBarWrap.hidden = !visible;
    if (!visible) return;
    this.setText(this.bossBarName, name);
    this.setText(this.bossBarHp, `${Math.ceil(hp)} / ${Math.round(maxHp)}`);
    this.bossBar.max = maxHp;
    this.bossBar.value = Math.max(0, hp);
  }

  public isAnyModalOpen(): boolean {
    return (
      this.dialogueCtrl.isOpen ||
      this.powerPanelModal.open ||
      this.raidModal.open ||
      this.abandonModal.open ||
      this.helpModal.open ||
      this.mapModal.open ||
      this.journalModal.open ||
      this.invModal.open ||
      this.stationModal.open ||
      this.pauseModal.open ||
      this.settingsModal.open ||
      this.newGameConfirmModal.open ||
      this.conflictModal.open ||
      this.bpDropModal.open ||
      this.extractNoBagModal.open ||
      this.graffitiModal.open ||
      this.annexDoorModal.open ||
      this.postcardModal.open
    );
  }

  private getActiveDialog(): HTMLDialogElement | null {
    return document.activeElement?.closest<HTMLDialogElement>('dialog:modal')
      ?? document.querySelector<HTMLDialogElement>('dialog:modal');
  }

  public handleMenuGamepad(input: GamepadInputSnapshot): boolean {
    if (this.menuGamepadHint.hidden === input.connected) {
      this.menuGamepadHint.hidden = !input.connected;
    }
    if (!input.connected || !(input.menuDirection || input.dashPressed || input.crouchPressed || input.pausePressed)) {
      return false;
    }
    const activeDialog = this.getActiveDialog();
    const menu = activeDialog ?? (this.mainMenuOverlay.hidden
      ? (this.signalOverlay.hidden ? null : this.signalOverlay)
      : this.mainMenuOverlay);
    if (!menu) return false;
    document.body.classList.add('menu-gamepad-active');

    if (input.crouchPressed || (input.pausePressed && activeDialog === this.pauseModal)) {
      if (activeDialog) this.closeTopMostDialog();
    } else if (input.menuDirection) {
      moveMenuFocus(menu, input.menuDirection);
    } else if (input.dashPressed) {
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && menu.contains(focused)) {
        focused.click();
      } else {
        menu.querySelector<HTMLElement>('button:not(:disabled):not([hidden])')?.focus();
      }
    }
    return true;
  }

  private canOpenFromPause(): boolean {
    const active = this.getActiveDialog();
    return !active || active === this.pauseModal;
  }

  public closeTopMostDialog(): boolean {
    const active = this.getActiveDialog();
    if (!active) return false;
    if (active.id === 'dialogue-modal') this.dialogueCtrl.close();
    else active.close();
    return true;
  }

  public isInventoryOpen(): boolean {
    return this.invModal.open;
  }

  public isJournalOpen(): boolean {
    return this.journalModal.open;
  }

  public isFullMapOpen(): boolean {
    return this.mapModal.open;
  }

  public setFullMapOpen(open: boolean): void {
    if (open) {
      if (!this.mapModal.open && this.canOpenFromPause()) this.mapModal.showModal();
    } else if (this.mapModal.open) {
      this.mapModal.close();
    }
  }

  public closeAllModals(): void {
    this.dialogueCtrl.close();
    for (const d of [
      this.powerPanelModal,
      this.raidModal,
      this.abandonModal,
      this.helpModal,
      this.mapModal,
      this.journalModal,
      this.invModal,
      this.stationModal,
      this.pauseModal,
      this.settingsModal,
      this.newGameConfirmModal,
      this.conflictModal,
    ]) {
      if (d.open) d.close();
    }
  }

  public toggleMapModal(): void {
    if (this.mapModal.open) this.mapModal.close();
    else this.setFullMapOpen(true);
  }

  public toggleInventoryModal(title: string, ctx: GridContext, cb: InventoryActionCallbacks): void {
    if (this.invModal.open) {
      this.invModal.close();
      return;
    }
    if (!this.canOpenFromPause()) return;
    this.invModalTitle.textContent = title;
    this.invUI.clearSelection();
    this.invBody.replaceChildren();
    this.invUI.renderInventoryOrLoot(this.invBody, this.inventoryActions, ctx, cb);
    this.invModal.showModal();
    this.invBody.querySelector<HTMLElement>('.grid-cell.filled')?.focus({ preventScroll: true });
  }

  public openLootContainerModal(containerLabel: string, ctx: GridContext, cb: InventoryActionCallbacks): void {
    this.invModalTitle.textContent = containerLabel;
    this.invUI.clearSelection();
    this.invBody.replaceChildren();
    this.invUI.renderInventoryOrLoot(this.invBody, this.inventoryActions, ctx, cb);
    if (!this.invModal.open) {
      this.invModal.showModal();
      this.invBody.querySelector<HTMLElement>('.container-actions .primary-btn-sm:not(:disabled)')?.focus();
    }
  }

  public refreshInventory(ctx: GridContext, cb: InventoryActionCallbacks): void {
    if (this.invModal.open) {
      this.invUI.renderInventoryOrLoot(this.invBody, this.inventoryActions, ctx, cb);
    }
  }

  public openStationModal(
    station: BunkerStationId,
    title: string,
    ctx: GridContext,
    cb: InventoryActionCallbacks,
    section?: string
  ): void {
    const stationButtons = Array.from(this.stationNavigation.querySelectorAll<HTMLButtonElement>('button'));
    const current = stationButtons.find((button) => button.dataset.station === station);
    this.stationNavigation.hidden = !current || !ctx.inBunker || !ctx.profile.prologueCompleted;
    for (const button of stationButtons) {
      if (button === current) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    this.stationModalTitle.textContent = title;
    this.stationBody.dataset.station = station;
    if (section) this.stationBody.dataset.activeSection = `${this.stationBody.id}-${section}`;
    else delete this.stationBody.dataset.activeSection;
    if (station !== 'stash') this.stationBody.replaceChildren();
    this.stationBody.scrollTop = 0;
    this.invUI.clearSelection();
    this.invUI.renderBunkerStation(station, this.stationBody, this.stationActions, ctx, cb);
    if (!this.stationModal.open) this.stationModal.showModal();
    (this.stationNavigation.hidden ? this.stationBody.querySelector<HTMLElement>('[aria-selected="true"]') : current)
      ?.focus({ preventScroll: true });
  }

  public setLoading(
    pct: number,
    text: string,
    opts?: {
      kicker?: string;
      title?: string;
      brief?: string;
      tags?: string[];
      tip?: string;
    }
  ): void {
    this.loadingScreen.hidden = false;
    this.loadingErrorActions.hidden = true;
    this.setText(this.loadingKicker, opts?.kicker ?? 'PUERTO JUNCO · ANDÉN 6');
    this.setText(this.loadingTitle, opts?.title ?? 'MAREA DE CHATARRA');
    this.setText(
      this.loadingBrief,
      opts?.brief ?? 'Calibrando radio robada, contando bridas de Teo y mirando que la Guardia no haya subido el IBI.'
    );
    if (opts?.tags && opts.tags.length > 0) {
      this.loadingTags.hidden = false;
      this.loadingTags.innerHTML = opts.tags
        .map((t) => `<span class="loading-tag-pill">${t}</span>`)
        .join('');
    } else {
      this.loadingTags.hidden = true;
      this.loadingTags.innerHTML = '';
    }
    if (opts?.tip !== undefined) {
      this.setText(this.loadingTip, opts.tip);
    } else if (!this.loadingTip.textContent) {
      this.setText(
        this.loadingTip,
        'CONSEJO DE ANDÉN 6: Lo que metas en la Caja Segura vuelve contigo aunque te vuela el pico un becario sin pagar.'
      );
    }
    this.loadingBar.value = Math.max(0, Math.min(100, pct));
    this.setText(this.loadingStatus, text);
  }

  public showFatalError(message: string): void {
    this.loadingScreen.hidden = false;
    this.loadingErrorActions.hidden = false;
    this.setText(this.loadingKicker, 'ERROR CRÍTICO · WEBGL');
    this.setText(this.loadingTitle, 'ERROR AL INICIAR ESCENA 3D');
    this.setText(this.loadingBrief, 'No se pudo inicializar el motor gráfico.');
    this.loadingTags.hidden = true;
    this.loadingBar.value = 0;
    this.setText(this.loadingStatus, `${message} Tu partida guardada permanece intacta.`);
    this.loadingRetryBtn.focus();
  }

  public hideLoading(): void {
    this.loadingScreen.hidden = true;
    this.loadingErrorActions.hidden = true;
  }

  public updateProfileHeader(profile: PlayerProfile): void {
    this.setText(this.profileBadgeEl, `Nv.${profile.level} · ${profile.rubles.toLocaleString('es-ES')} ¤`);
  }

  public updateWeaponSlotLabels(slot1: string, slot2: string): void {
    this.setText(this.slot1Name, slot1);
    this.setText(this.slot2Name, slot2);
  }

  public updateQuests(objectives: QuestObjective[], inBunker = false): void {
    this.questListEl.innerHTML = '';
    const list = inBunker
      ? objectives.filter((q) => q.status !== 'claimed').slice(0, 2)
      : objectives.filter((q) => q.status !== 'claimed');
    if (list.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'Todos los encargos actuales liquidados';
      this.questListEl.appendChild(li);
      return;
    }
    for (const q of list) {
      const li = document.createElement('li');
      li.className = q.completed ? 'quest-done' : '';
      const span = document.createElement('span');
      span.textContent = q.title;
      const strong = document.createElement('strong');
      strong.textContent =
        q.status === 'completed_unclaimed' ? 'COBRAR' : q.target > 1 ? `${q.current}/${q.target}` : q.completed ? 'LISTO' : 'ACTIVO';
      li.append(span, strong);
      this.questListEl.appendChild(li);
    }
  }

  public flashHitmarker(isCrit: boolean, isKill = false): void {
    this.hitmarker.classList.add('active');
    this.hitmarker.classList.toggle('crit', isCrit);
    this.hitmarker.classList.toggle('kill', isKill);
    window.clearTimeout(this.hitmarkerTimeout);
    this.hitmarkerTimeout = window.setTimeout(() => {
      this.hitmarker.classList.remove('active', 'crit', 'kill');
    }, isKill ? 190 : 115);
  }

  public spawnEnemyBark(x: number, y: number, text: string): void {
    const el = document.createElement('div');
    el.className = 'enemy-bark';
    el.textContent = text;
    el.style.setProperty('--bark-x', `${Math.round(x)}px`);
    el.style.setProperty('--bark-y', `${Math.round(y)}px`);
    this.worldOverlay.appendChild(el);
    window.setTimeout(() => el.remove(), 1700);
  }

  public update(snap: HudSnapshot): void {
    const showCombatHud = snap.mode === 'raid' || snap.inPracticeBay === true;
    this.weaponPanel.hidden = !showCombatHud;
    this.crosshair.hidden = !showCombatHud;
    this.practiceBadge.hidden = !snap.inPracticeBay;
    if (snap.mode === 'bunker') {
      document.getElementById('game-canvas')!.style.cursor = snap.inPracticeBay ? 'none' : 'default';
    }

    if (showCombatHud) {
      const spreadPx = Math.round(6 + Math.min(34, snap.scatterDeg * 1.4));
      const g = snap.weapon.stats;
      const isLowAmmo = !snap.weapon.isReloading && snap.weapon.magAmmo <= Math.ceil(g.capacity * 0.25);
      const prog = snap.weapon.reloadProgress;
      const inSweetSpot =
        snap.weapon.isReloading &&
        !snap.weapon.activeReloadAttempted &&
        prog >= snap.weapon.activeWindowStart &&
        prog <= snap.weapon.activeWindowEnd;
      const missedActive =
        snap.weapon.isReloading &&
        (snap.weapon.activeReloadAttempted || prog > snap.weapon.activeWindowEnd);
      const buffActive = (snap.activeReloadBuffSec ?? snap.weapon.quickReloadBuffTimer ?? 0) > 0;

      this.crosshair.style.setProperty('--ch-x', `${snap.pointerX}px`);
      this.crosshair.style.setProperty('--ch-y', `${snap.pointerY}px`);
      this.crosshair.style.setProperty('--ch-spread', `${spreadPx}px`);
      this.crosshair.classList.toggle('is-crit', snap.aimingHead);
      this.crosshair.classList.toggle('is-ads', snap.isAds);
      this.crosshair.classList.toggle('is-low-ammo', isLowAmmo);
      this.crosshair.classList.toggle('is-reloading', snap.weapon.isReloading);
      this.crosshair.classList.toggle('is-active-window', inSweetSpot);
      this.crosshair.classList.toggle('is-active-missed', missedActive);
      this.crosshair.classList.toggle('is-active-buff', buffActive);

      this.chReloadWrap.hidden = !snap.weapon.isReloading;
      if (snap.weapon.isReloading) {
        const pct = Math.round(prog * 100);
        this.chReloadRing.value = pct;
        this.chReloadRing.setAttribute('value', String(pct));
        if (!this.supportsAttrNumber) {
          this.chReloadRing.style.setProperty('--value', String(pct));
        }
      }
    }

    if (snap.mode === 'raid') {
      const mins = Math.floor(snap.raidStats.elapsedSec / 60);
      const secs = Math.floor(snap.raidStats.elapsedSec % 60);
      this.setText(this.raidTimerEl, `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
      this.setText(this.compassExtractEl, `EXT · ${snap.nearestExName.toUpperCase()} · ${snap.nearestExDist}m`);

      const showBossDist = snap.bossDist !== null && snap.bossDist <= 38;
      this.compassBossEl.hidden = !showBossDist;
      if (showBossDist) {
        this.setText(this.compassBossEl, `${snap.bossLabel ?? 'SALMUERA'} · ${snap.bossDist}m`);
      }

      // Live Bajamar Tide OR J-Lab Storm Banner
      if (snap.stormHazard && snap.stormHazard.intensity > 0) {
        this.tideBanner.hidden = false;
        this.tideBanner.className = 'tide-banner';
        this.tideBanner.classList.add(snap.stormHazard.isCoreZone ? 'is-high' : 'is-warning');
        const protPct = Math.round((snap.stormResistance ?? 0) * 100);
        this.setText(
          this.tideBannerText,
          `⚡ ${snap.stormHazard.label.toUpperCase()} · Aislamiento ${protPct}%`
        );
      } else if (snap.tide?.enabled) {
        this.tideBanner.hidden = false;
        this.tideBanner.className = 'tide-banner';
        const pwr =
          snap.powerMode === 'hoist'
            ? 'Montacargas ON'
            : snap.powerMode === 'pump'
              ? 'Bomba ON'
              : 'Cuadro OFF';
        if (snap.tide.pumpActive) {
          this.tideBanner.classList.add('is-pump');
          this.setText(this.tideBannerText, `BOMBA ACTIVA · Canal bajo transitable (${pwr})`);
        } else if (snap.tide.phase === 'high') {
          this.tideBanner.classList.add('is-high');
          this.setText(
            this.tideBannerText,
            snap.tide.playerInFloodedCanal
              ? '⚠️ CANAL INUNDADO · Sube por las escaleras laterales a la pasarela alta'
              : `MAREA ALTA · Canal bajo cubierto (${pwr})`
          );
        } else if (snap.tide.phase === 'warning' || snap.tide.phase === 'rising') {
          this.tideBanner.classList.add('is-warning');
          this.setText(
            this.tideBannerText,
            `⚠️ SIRENA DE MAREA · Canal se cierra en ${Math.ceil(snap.tide.secondsToHigh)}s (${pwr})`
          );
        } else {
          this.setText(
            this.tideBannerText,
            `MAREA BAJA · Subida en ~${Math.ceil(snap.tide.secondsToHigh)}s (${pwr})`
          );
        }
      } else {
        this.tideBanner.hidden = true;
      }
    }

    this.setText(this.poiBannerEl, snap.poiName);

    const hpPct = (snap.health / Math.max(1, snap.maxHealth)) * 100;
    this.hpBar.max = snap.maxHealth;
    this.hpBar.value = snap.health;
    this.hpBar.style.setProperty(
      '--progress-bar-fill',
      hpPct > 50 ? '#22c55e' : hpPct > 25 ? '#f59e0b' : '#ef4444'
    );
    this.setText(this.hpText, String(Math.ceil(snap.health)));
    this.dangerVignette.classList.toggle('low-hp', snap.mode === 'raid' && (hpPct <= 35 || snap.isBleeding));

    this.staminaBar.max = snap.maxStamina;
    this.staminaBar.value = snap.stamina;
    this.dashBadge.classList.toggle('ready', snap.canDash);

    this.setText(
      this.armorBadge,
      snap.bodyArmor && snap.bodyArmor.durability > 0
        ? `C${snap.bodyArmor.armorRating}·${Math.round(snap.bodyArmor.durability)}`
        : ''
    );
    this.setText(
      this.helmetBadge,
      snap.headArmor && snap.headArmor.durability > 0
        ? `H${snap.headArmor.armorRating}·${Math.round(snap.headArmor.durability)}`
        : ''
    );

    this.bleedBadge.hidden = !snap.isBleeding;
    this.fractureBadge.hidden = snap.mode !== 'raid' || !snap.hasFracture;
    const pkSec = snap.painkillerSec ?? 0;
    this.painkillerBadge.hidden = snap.mode !== 'raid' || pkSec <= 0;
    if (pkSec > 0) this.setText(this.painkillerBadge, `💊 CALMA ${Math.ceil(pkSec)}s`);

    const showWeight = snap.mode === 'raid' && Boolean(snap.weightLabel);
    this.weightBadge.hidden = !showWeight || snap.weightTier === 'normal';
    if (showWeight && snap.weightLabel && snap.weightTier !== 'normal') {
      this.setText(this.weightBadge, `CARGA ${snap.weightLabel.toUpperCase()}`);
      this.weightBadge.classList.toggle('weight-agil', snap.weightTier === 'agil');
      this.weightBadge.classList.toggle('weight-pesado', snap.weightTier === 'pesado');
      this.weightBadge.classList.toggle('weight-sobrepeso', snap.weightTier === 'sobrepeso');
    }

    this.secondaryEventBadge.hidden = snap.mode !== 'raid' || !snap.secondaryEventText;
    if (snap.secondaryEventText) this.setText(this.secondaryEventBadge, snap.secondaryEventText);
    const lowEnergy = snap.mode === 'raid' && snap.energy < 45;
    this.energyText.hidden = !lowEnergy;
    if (lowEnergy) this.setText(this.energyText, `ENERGÍA ${Math.round(snap.energy)}%`);

    const lowWater = snap.mode === 'raid' && snap.water < 45;
    this.waterText.hidden = !lowWater;
    if (lowWater) this.setText(this.waterText, `AGUA ${Math.round(snap.water)}%`);

    this.boostBadge.hidden = snap.energyBoostSec <= 0;
    if (snap.energyBoostSec > 0) this.setText(this.boostBadge, `IMPULSO ${Math.ceil(snap.energyBoostSec)}s`);

    this.injBuffBadge.hidden = !snap.injectorBuffText;
    if (snap.injectorBuffText) this.setText(this.injBuffBadge, snap.injectorBuffText);

    this.stanceBadge.hidden = snap.mode !== 'raid' || !snap.isCrouching;
    this.coverBadge.hidden = snap.mode !== 'raid' || !snap.inLowCover;
    const buffSec = snap.activeReloadBuffSec ?? snap.weapon.quickReloadBuffTimer ?? 0;
    this.activeReloadBadge.hidden = buffSec <= 0;
    if (buffSec > 0) this.setText(this.activeReloadBadge, `⚡ RECARGA TÁCTICA ${buffSec.toFixed(1)}s`);
    this.unburdenedBadge.hidden = snap.mode !== 'raid' || !snap.unburdened;
    this.swimBadge.hidden = snap.mode !== 'raid' || !snap.isSwimming;
    this.escortBadge.hidden = snap.mode !== 'raid' || !snap.escortText;
    if (snap.escortText) this.setText(this.escortBadge, snap.escortText);

    const showSpeed = snap.mode === 'raid' && typeof snap.speedrunSec === 'number';
    this.speedrunBadge.hidden = !showSpeed;
    if (showSpeed && typeof snap.speedrunSec === 'number') {
      const m = Math.floor(snap.speedrunSec / 60);
      const s = (snap.speedrunSec % 60).toFixed(1).padStart(4, '0');
      this.setText(this.speedrunBadge, `⏱ ${String(m).padStart(2, '0')}:${s}`);
    }

    this.setBinocularsOverlay(Boolean(snap.mode === 'raid' && snap.isBinoculars));
    if (typeof snap.decoyCharges === 'number') {
      this.setText(this.cntDecoy, String(snap.decoyCharges));
      this.toolDecoyBtn.classList.toggle('is-empty', snap.decoyCharges <= 0);
    }
    if (typeof snap.portableLadderCharges === 'number') {
      this.setText(this.cntLadder, String(snap.portableLadderCharges));
      this.toolLadderBtn.classList.toggle('is-empty', snap.portableLadderCharges <= 0);
    }
    this.setText(this.stateBinoc, snap.isBinoculars ? 'ON' : 'OBS');
    this.setText(this.stateDropBag, snap.hasDroppedBackpack ? 'SUELO' : 'EQ');

    this.setText(this.cntBandage, String(snap.bandages));
    this.setText(this.cntMedkit, String(snap.medkits));
    this.setText(this.cntDrink, String(snap.drinks));
    const injCount = snap.injectors ?? 0;
    this.setText(this.cntInjector, String(injCount));
    this.setText(this.cntGrenade, String(snap.grenades));
    this.btnBandage.classList.toggle('is-empty', snap.bandages <= 0);
    this.btnMedkit.classList.toggle('is-empty', snap.medkits <= 0);
    this.btnDrink.classList.toggle('is-empty', snap.drinks <= 0);
    this.btnInjector.classList.toggle('is-empty', injCount <= 0);
    this.btnGrenade.classList.toggle('is-empty', snap.grenades <= 0);
    this.btnBandage.classList.toggle('btn-urgent', snap.isBleeding && snap.bandages > 0);

    this.actionBanner.hidden = !snap.activeAction;
    if (snap.activeAction) {
      this.setText(this.actionLabel, snap.activeAction.label);
      this.actionProgress.value = Math.round(
        (snap.activeAction.elapsed / Math.max(0.1, snap.activeAction.duration)) * 100
      );
    }

    if (showCombatHud) {
      this.slotBtns.forEach((btn, idx) => btn.classList.toggle('active', idx === snap.activeWeaponIndex));
      const g = snap.weapon.stats;
      this.setText(this.weaponNameEl, g.silenced ? `${g.name} · SIL` : g.name);

      const aType: AmmoTypeId = snap.ammoType ?? (snap.useApAmmo ? 'ap' : 'std');
      const incCnt = snap.ammoReserves?.inc ?? 0;
      const hpCnt = snap.ammoReserves?.hp ?? 0;
      const hasAnySpecial = snap.apAmmoRounds > 0 || incCnt > 0 || hpCnt > 0 || aType !== 'std';
      const showAp = !snap.inPracticeBay && hasAnySpecial;
      this.apBadgeEl.hidden = !showAp;
      if (showAp) {
        const badgeText =
          aType === 'ap'
            ? `AP ${snap.apAmmoRounds} [B]`
            : aType === 'inc'
              ? `INC ${incCnt} [B]`
              : aType === 'hp'
                ? `HP ${hpCnt} [B]`
                : `STD · ${snap.apAmmoRounds + incCnt + hpCnt} esp. [B]`;
        this.setText(this.apBadgeEl, badgeText);
        this.apBadgeEl.classList.toggle('ap-active', aType !== 'std');
      }

      this.flashlightBadgeEl.classList.toggle('on', snap.flashlightOn);
      this.setText(this.ammoMagEl, String(snap.weapon.magAmmo));
      this.ammoMagEl.classList.toggle('ammo-low', snap.weapon.magAmmo <= Math.ceil(g.capacity * 0.25));
      this.setText(this.ammoReserveEl, snap.inPracticeBay ? '∞' : String(snap.weapon.reserveAmmo));

      this.reloadRow.hidden = !snap.weapon.isReloading;
      if (snap.weapon.isReloading) {
        const prog = snap.weapon.reloadProgress;
        const inSweetSpot =
          !snap.weapon.activeReloadAttempted &&
          prog >= snap.weapon.activeWindowStart &&
          prog <= snap.weapon.activeWindowEnd;
        const missedActive = snap.weapon.activeReloadAttempted || prog > snap.weapon.activeWindowEnd;
        this.reloadRow.classList.toggle('in-sweet-spot', inSweetSpot);
        this.reloadRow.classList.toggle('missed-active', missedActive);
        this.reloadBar.value = Math.round(prog * 100);
      } else {
        this.reloadRow.classList.remove('in-sweet-spot', 'missed-active');
      }
    }
  }

  public updateExtraction(active: boolean, zoneName: string, pct: number, remainingSec: number): void {
    this.extractBanner.hidden = !active;
    if (active) {
      this.setText(this.extractTitle, `EXTRAYENDO · ${zoneName.toUpperCase()}`);
      this.extractProgress.value = Math.round(pct);
      this.setText(this.extractSeconds, `${remainingSec.toFixed(1)}s`);
    }
  }

  public updateLootPrompt(pos: { x: number; y: number; label: string; warning?: boolean } | null): void {
    if (!pos) {
      this.lootPromptEl.hidden = true;
      return;
    }
    this.lootPromptEl.hidden = false;
    this.lootPromptEl.classList.toggle('is-warning', pos.warning === true);
    this.setText(this.lootPromptEl, pos.label);
    this.lootPromptEl.style.setProperty('--lp-x', `${Math.round(pos.x)}px`);
    this.lootPromptEl.style.setProperty('--lp-y', `${Math.round(pos.y)}px`);
  }

  public updateBunkerStationTags(tags: BunkerStationTagView[] | null): void {
    if (!tags || tags.length === 0) {
      this.stationTagEls.forEach((el) => {
        el.hidden = true;
      });
      return;
    }
    const interactKey = this.currentSettings
      ? formatKeyCodeLabel(this.currentSettings.keyBindings.interact)
      : 'E';
    const visibleIds = new Set(tags.map((t) => t.id));
    this.stationTagEls.forEach((el, id) => {
      if (!visibleIds.has(id)) el.hidden = true;
    });
    for (const t of tags) {
      let el = this.stationTagEls.get(t.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'bunker-station-tag';
        this.worldOverlay.appendChild(el);
        this.stationTagEls.set(t.id, el);
      }
      el.hidden = false;
      el.classList.toggle('is-active', t.active);
      el.classList.toggle('is-deploy', t.isDeploy);
      el.classList.toggle('is-quest-npc', t.isQuestNpc === true);
      this.setText(el, t.active ? `[${interactKey}] ${t.label}` : t.label);
      el.style.setProperty('--st-x', `${Math.round(t.x)}px`);
      el.style.setProperty('--st-y', `${Math.round(t.y)}px`);
    }
  }

  public spawnDamageNumber(
    x: number,
    y: number,
    amount: number,
    isCrit: boolean,
    isFalloff: boolean,
    targetTeam: Team,
    isArmorMitigated = false
  ): void {
    const el = document.createElement('span');
    el.className = `dmg-pop ${
      targetTeam === 'player'
        ? 'dmg-player'
        : isCrit
          ? 'dmg-crit'
          : isArmorMitigated
            ? 'dmg-armor'
            : 'dmg-normal'
    }`;
    const armorPrefix = isArmorMitigated && !isCrit ? '🛡 ' : '';
    el.textContent = `${armorPrefix}${isCrit ? 'CRIT ' : ''}${amount.toFixed(1)}${isFalloff ? ' ↓' : ''}`;
    el.style.setProperty('--pop-x', `${Math.round(x + (Math.random() - 0.5) * 18)}px`);
    el.style.setProperty('--pop-y', `${Math.round(y)}px`);
    this.worldOverlay.appendChild(el);
    window.setTimeout(() => el.remove(), 740);
  }

  public pushToast(message: string): void {
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = message;
    this.statusFeed.prepend(item);
    while (this.statusFeed.children.length > 3) {
      this.statusFeed.lastElementChild?.remove();
    }
    window.setTimeout(() => item.remove(), 3800);
  }

  public showRaidSettlementModal(report: RaidSettlementReport): void {
    const titles: Record<RaidSettlementReport['outcome'], string> = {
      extracted: 'EXTRACCIÓN COMPLETADA',
      dead: `CAÍDO EN ${report.sectorName.toUpperCase()}`,
      abandoned: 'INCURSIÓN ABANDONADA',
      interrupted: 'INCURSIÓN INTERRUMPIDA',
    };
    const defaultSubtitles: Record<RaidSettlementReport['outcome'], string> = {
      extracted: report.recoveredGate4Log
        ? 'De vuelta en el Andén 6 con el Registro de Compuerta 4. Mara ya está preparando las extorsiones.'
        : 'Botín de Mochila y Caja Segura guardado bajo siete llaves lejos de Hacienda.',
      dead: 'Te dejaron tieso como un palo. La Guardia se reparte tu mochila, pero conservas Caja Segura, taquilla, armas base y un kit cutre de Teo.',
      abandoned: 'Saliste por piernas sin extraer y dejaste la mochila tirada. Conservas Caja Segura, taquilla y orgullo regulero.',
      interrupted: 'Cerraste la pestaña en mitad del tiroteo como un valiente. Se aplicó la regla de pérdida una sola vez.',
    };

    this.raidModal.dataset.outcome = report.outcome;
    this.raidModalTitle.textContent = titles[report.outcome];
    this.raidModalSubtitle.textContent = report.extraNote
      ? `${report.extraNote} ${defaultSubtitles[report.outcome]}`
      : defaultSubtitles[report.outcome];
    this.raidModalRestartBtn.hidden = report.outcome === 'interrupted';

    const accuracy =
      report.shotsFired > 0 ? Math.round((report.shotsHit / report.shotsFired) * 100) : 0;
    const mins = Math.floor(report.elapsedSec / 60);
    const secs = Math.floor(report.elapsedSec % 60);

    const loc = this.currentSettings?.locale;
    const rows: [string, string][] = [
      ['Fichas aseguradas', `+${report.cashBanked} ¤`],
      ['Fichas perdidas', `−${report.cashLost} ¤`],
      ['EXP de combate', `+${report.combatExpGranted} EXP`],
      ['Sector', report.sectorName],
      [t(loc, 'raid.difficultyLabel'), getDifficultyTuning(report.difficultyId).name],
      [
        'Tiempo',
        report.outcome === 'interrupted'
          ? 'Sesión interrumpida'
          : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
      ],
      ['Bajas', `${report.kills}${report.bossKilled ? ' (Mando abatido)' : ''}`],
      ['Contenedores registrados', String(report.containersOpened)],
      ['Precisión', `${accuracy}% (${report.headshots} críticos)`],
    ];
    if (report.pendingQuestTitles.length > 0) {
      rows.push([
        'Contratos listos para cobrar',
        `+${report.pendingQuestCash} ¤ · +${report.pendingQuestExp} EXP (${report.pendingQuestTitles.join(', ')})`,
      ]);
    }
    if (report.unlockedWeapons.length > 0) {
      rows.push(['Armas desbloqueadas', report.unlockedWeapons.join(', ')]);
    }

    this.raidSummary.innerHTML = '';
    for (const [label, value] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value;
      this.raidSummary.append(dt, dd);
    }

    // Idea 24: Speedrun Personal Best badge
    if (report.personalBestBeaten) {
      const dt = document.createElement('dt');
      dt.textContent = '★ Récord personal';
      const dd = document.createElement('dd');
      dd.textContent =
        typeof report.previousBestSec === 'number'
          ? `¡Superado! ${report.elapsedSec.toFixed(1)} s (anterior: ${report.previousBestSec.toFixed(1)} s)`
          : `Primer récord registrado: ${report.elapsedSec.toFixed(1)} s`;
      this.raidSummary.append(dt, dd);
    }

    // Idea 28: Playstyle Titles with explicit reasons
    if (report.titles && report.titles.length > 0) {
      this.raidTitlesWrap.hidden = false;
      this.raidTitlesWrap.innerHTML = '';
      for (const t of report.titles) {
        const chip = document.createElement('div');
        chip.className = 'playstyle-title-chip';
        chip.innerHTML = `<strong>★ ${t.label}</strong><small>${t.reason}</small>`;
        this.raidTitlesWrap.appendChild(chip);
      }
    } else {
      this.raidTitlesWrap.hidden = true;
    }

    if (report.deathCoachTips && report.deathCoachTips.length > 0) {
      this.raidCoachPanel.hidden = false;
      this.raidCoachPanel.innerHTML = '';
      const heading = document.createElement('p');
      heading.className = 'raid-coach-title';
      heading.textContent = `💡 ${t(loc, 'raid.coachTitle')}`;
      const list = document.createElement('ul');
      list.className = 'raid-coach-list';
      for (const tip of report.deathCoachTips) {
        const li = document.createElement('li');
        li.textContent = tip;
        list.appendChild(li);
      }
      this.raidCoachPanel.append(heading, list);
    } else {
      this.raidCoachPanel.hidden = true;
      this.raidCoachPanel.innerHTML = '';
    }

    // Idea 30: Extraction Postcard button
    this.lastPostcardData = report.postcard ?? null;
    this.lastPostcardSectorId = report.sectorId;
    this.raidPostcardBtn.hidden = !this.lastPostcardData;

    this.raidLootList.innerHTML = '';
    const appendChipGroup = (headingText: string, items: typeof report.keptItems) => {
      if (items.length === 0) return;
      const heading = document.createElement('p');
      heading.className = 'loot-list-title';
      heading.textContent = headingText;
      const row = document.createElement('div');
      row.className = 'summary-icons-row';
      for (const it of items.slice(0, 12)) {
        const chip = document.createElement('span');
        chip.className = `summary-item-chip q-${it.quality}`;
        const img = document.createElement('img');
        img.src = it.icon;
        img.alt = '';
        img.width = 22;
        img.height = 22;
        chip.append(img, document.createTextNode(it.name));
        row.appendChild(chip);
      }
      this.raidLootList.append(heading, row);
    };

    appendChipGroup(
      report.outcome === 'extracted'
        ? `Conservado y asegurado (${report.keptItems.length}):`
        : `Salvado en Caja Segura (${report.safeBoxItems.length}):`,
      report.outcome === 'extracted' ? report.keptItems : report.safeBoxItems
    );

    if (report.lostItems.length > 0) {
      appendChipGroup(`Perdido en mochila (${report.lostItems.length}):`, report.lostItems);
    }

    this.raidLootList.hidden = !this.raidLootList.hasChildNodes();
    if (!this.raidModal.open) this.raidModal.showModal();
    document.getElementById('raid-report-body')!.scrollTop = 0;
  }

  public setHudlessMode(enabled: boolean): void {
    this.gameplayHud.classList.toggle('hudless-active', enabled);
    if (this.setHudless) this.setHudless.checked = enabled;
  }

  public showSubtitle(text: string, durationMs = 5200): void {
    if (this.currentSettings && this.currentSettings.subtitlesEnabled === false) return;
    this.subtitlesBar.textContent = text;
    this.subtitlesBar.hidden = false;
    window.clearTimeout(this.subtitlesTimeout);
    this.subtitlesTimeout = window.setTimeout(() => {
      this.subtitlesBar.hidden = true;
    }, durationMs);
  }

  public showTemporaryPeek(objectiveText: string, extractText: string): void {
    this.hudPeekBanner.textContent = `OBJETIVO: ${objectiveText}  ·  SALIDA: ${extractText}`;
    this.hudPeekBanner.hidden = false;
    window.clearTimeout(this.peekTimeout);
    this.peekTimeout = window.setTimeout(() => {
      this.hudPeekBanner.hidden = true;
    }, 3600);
  }

  public setBinocularsOverlay(active: boolean, markedCount = 0): void {
    this.binocOverlay.hidden = !active;
    if (active) {
      this.setText(
        this.binocReadout,
        `PRISMÁTICOS [F] · Apunta con línea de visión para marcar (${markedCount} activas)`
      );
    }
  }

  /** Idea 3: Show equipped gear vs backpack contents before dropping backpack. */
  public openBackpackDropModal(
    equippedSummary: string[],
    backpackItems: LootItem[],
    containsTape: boolean
  ): void {
    this.bpDropPreview.innerHTML = `
      <div class="bp-drop-col">
        <h2>Te quedas equipado</h2>
        <ul>${equippedSummary.map((s) => `<li>${s}</li>`).join('')}</ul>
      </div>
      <div class="bp-drop-col">
        <h2>Se queda dentro de la mochila (${backpackItems.length})</h2>
        <ul>${
          backpackItems.length > 0
            ? backpackItems.map((it) => `<li>${it.isQuestItem ? '★ ' : ''}${it.name}</li>`).join('')
            : '<li>Mochila vacía</li>'
        }</ul>
        ${
          containsTape
            ? '<div class="bp-tape-alert">⚠️ <strong>La Cinta del turno de noche está dentro.</strong> Si extraes sin recoger la mochila, la cinta NO se asegurará.</div>'
            : ''
        }
      </div>
    `;
    this.bpDropModal.returnValue = '';
    if (!this.bpDropModal.open) this.bpDropModal.showModal();
  }

  /** Idea 3: Warning when trying to extract while backpack is left on the ground. */
  public openExtractNoBagWarning(droppedItems: LootItem[], containsTape: boolean): void {
    const names = droppedItems.slice(0, 8).map((i) => i.name).join(', ');
    this.extractNoBagBody.innerHTML = `
      <p>Si extraes ahora sin recoger tu mochila, perderás <strong>${droppedItems.length} objeto${droppedItems.length === 1 ? '' : 's'}</strong> que dejaste atrás${names ? `: <em>${names}${droppedItems.length > 8 ? '…' : ''}</em>` : ''}.</p>
      <p>Conservarás tu Caja Segura, tu equipo equipado y las fichas que ya estén en tu banco.</p>
      ${
        containsTape
          ? '<div class="bp-tape-alert">⚠️ <strong>ATENCIÓN: La Cinta del turno de noche está dentro de esa mochila.</strong> Si sales sin recogerla, tendrás que volver a Bajamar a por ella.</div>'
          : ''
      }
    `;
    this.extractNoBagModal.returnValue = '';
    if (!this.extractNoBagModal.open) this.extractNoBagModal.showModal();
  }

  /** Idea 7: Graffiti tag picker (max 4/sector, replaces oldest if full). */
  public openGraffitiModal(
    surfaceId: string,
    surfaceLabel: string,
    currentCount: number,
    maxCount: number
  ): void {
    this.graffitiSubtitle.textContent =
      currentCount >= maxCount
        ? `${surfaceLabel} — Límite alcanzado (${currentCount}/${maxCount}): al pintar aquí se sustituirá tu marca más antigua.`
        : `${surfaceLabel} (${currentCount}/${maxCount} rastros en Bajamar). Elige qué marca dejar para tu próxima incursión:`;
    this.graffitiChoices.innerHTML = '';
    const tags = [
      'NUEVE SIGUE VIVO',
      'OJO: PATRULLA AQUÍ',
      'PASO SEGURO →',
      'MAREA SUBE RÁPIDO',
      'TEO PAGA EL CRISTAL',
    ];
    for (const tag of tags) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dialogue-choice-btn';
      b.innerHTML = `<span class="choice-copy"><strong>«${tag}»</strong><small>Se guarda en esta pared del sector.</small></span>`;
      b.addEventListener('click', () => {
        this.graffitiModal.close();
        this.onSelectGraffiti?.(surfaceId, tag);
      });
      this.graffitiChoices.appendChild(b);
    }
    if (!this.graffitiModal.open) this.graffitiModal.showModal();
  }

  /** Ideas 8 & 12: Annex Service Door modal (Code 4719 vs Loud Persistent Breach). */
  public openAnnexDoorModal(knowsCode: boolean): void {
    this.annexDoorSubtitle.textContent = knowsCode
      ? 'Recuerdas el código de la nota del turno (4719). También puedes forzar el cerrojo.'
      : 'Cerradura electrónica de 4 dígitos. Puedes buscar la nota del código en la garita del muelle o forzarla ahora con ruido.';
    this.annexDoorChoices.innerHTML = '';

    const codeBtn = document.createElement('button');
    codeBtn.type = 'button';
    codeBtn.className = 'dialogue-choice-btn';
    codeBtn.disabled = !knowsCode;
    codeBtn.innerHTML = `<span class="choice-copy"><strong>${knowsCode ? '✓ Introducir código 4719 (Silencioso)' : 'Código desconocido (busca la nota en el muelle)'}</strong><small>Abre el paso hacia la Rampa de Inspección sin alertar patrullas.</small></span>`;
    codeBtn.addEventListener('click', () => {
      this.annexDoorModal.close();
      this.onAnnexDoorAction?.('code');
    });

    const breachBtn = document.createElement('button');
    breachBtn.type = 'button';
    breachBtn.className = 'dialogue-choice-btn';
    breachBtn.innerHTML = `<span class="choice-copy"><strong>⚠️ Forzar cerrojo (Ruido alto · daño persistente)</strong><small>Alerta patrullas cercanas. Si extraes, la puerta quedará forzada en futuras incursiones.</small></span>`;
    breachBtn.addEventListener('click', () => {
      this.annexDoorModal.close();
      this.onAnnexDoorAction?.('breach');
    });

    this.annexDoorChoices.append(codeBtn, breachBtn);
    if (!this.annexDoorModal.open) this.annexDoorModal.showModal();
  }
}
