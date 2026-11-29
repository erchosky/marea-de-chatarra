import { getOriginalIcon } from '../core/icons';
import type {
  BajamarConfigId,
  BajamarWorldPersistentState,
  BaseUpgrades,
  BraulioStage,
  CampaignState,
  ChallengeRecordsState,
  EscortOutcome,
  FrequencyRecipient,
  GraffitiMark,
  JLabStage,
  JournalEntry,
  Level2Stage,
  LootItem,
  OutOfServiceStage,
  OutpostState,
  PlayerLifetimeStats,
  PlayerProfile,
  PoligonoStage,
  RefugeRoutineId,
  SectorId,
  WeaponKey,
} from '../game/types';
import { makeLootItem } from './catalog';
import { getMissionById } from './missionDefs';

export type DialogueSpeaker = 'Mara' | 'Nueve' | 'Teo' | 'Grabación' | 'Altavoz' | 'Lina' | 'Braulio' | 'Xavier';

export interface DialogueLine {
  speaker: DialogueSpeaker;
  text: string;
}

export interface DialogueChoice {
  id: string;
  label: string;
  hint?: string;
}

export interface DialogueNode {
  id: string;
  title: string;
  lines: DialogueLine[];
  choices?: DialogueChoice[];
}

export interface SectorMeta {
  id: SectorId;
  levelTag: string;
  name: string;
  subtitle: string;
  durationHint: string;
  extractionName: string;
  routesSummary: string;
}

export const SECTORS: Record<SectorId, SectorMeta> = {
  zona_cero: {
    id: 'zona_cero',
    levelTag: 'SECTOR 01',
    name: 'Patio de Bombas · Zona Cero',
    subtitle: 'Donde te declararon muerto fiscalmente y la Guardia cobra por respirar',
    durationHint: '4–7 min',
    extractionName: 'Túnel de Servicio / Muelle Norte',
    routesSummary: 'Ruta oeste por boyas (cobertura de cobarde listo), Canal Central, Caseta de Báscula y Estación Norte.',
  },
  aduana_bajamar: {
    id: 'aduana_bajamar',
    levelTag: 'SECTOR 02',
    name: 'La Aduana de Bajamar',
    subtitle: 'Contrabando, agua estancada sospechosa y timbres que despiertan al barrio',
    durationHint: '8–14 min',
    extractionName: 'Rampa de Inspección',
    routesSummary:
      'Cuadro de corriente (Montacargas directo o Bomba del canal), Ruta exterior siempre abierta y Cabina elevada.',
  },
  poligono_sal: {
    id: 'poligono_sal',
    levelTag: 'SECTOR 03',
    name: 'El Polígono de la Sal · Gestoría',
    subtitle: 'La Rotonda del Opel Corsa, becarios esclavos minando Salcoins y Nave 4',
    durationHint: '10–16 min',
    extractionName: 'Vía de Servicio Oeste / Helipuerto VIP',
    routesSummary:
      'Rotonda del Opel Corsa (llave VIP), Subestación Este (corta láseres), Desguace minero (2 racks Salcoin), Gestoría Central y Nave 4.',
  },
  jlab_tormenta: {
    id: 'jlab_tormenta',
    levelTag: 'SECTOR 04 · FINAL',
    name: 'Laboratorio J · Núcleo de Tormenta',
    subtitle: 'El sótano sectario de Koko, Tarjeta Roja y la estafa eterna de las 03:17',
    durationHint: '10–18 min',
    extractionName: 'Teletransportador Norte / Conducto SE',
    routesSummary:
      'Servidores Oeste (Tarjeta Roja + Pilón W), Bóveda Roja Este (AUG-A3, Casco Tormenta Nv.5 + Pilón E), Reactor 03:17 (Koko Tormenta) y Teletransportador.',
  },
};

export const QUEST_ITEM_IDS = {
  GATE4_LOG: 9904,
  NIGHT_TAPE: 9101,
  TEO_PARTS: 9102,
  ANTENNA_ID_LOG: 9103,
  CABIN_FREQ_FRAGMENT: 9104,
  TEO_PHOTO: 9105,
  BRAULIO_FUSE: 9106,
  CORSA_KEY: 9911,
  PAYROLL_HDD: 9912,
  COFFEE_MACHINE: 9913,
  RODRIGO_SEAL: 9914,
} as const;

export function markTrophyDelivered(campaign: CampaignState, trophyId: string): void {
  const set = new Set(campaign.deliveredTrophies ?? []);
  set.add(trophyId);
  campaign.deliveredTrophies = Array.from(set);
}

/** Calculates real Xavier Shop discount from delivered campaign milestones & audits. */
export function getBunkerShopDiscountRate(profile: PlayerProfile): number {
  const c = profile.campaign;
  let disc = 0;
  if (c.l2Stage !== 'locked' || c.deliveredTrophies?.includes('gate4_log')) disc += 0.1;
  if (
    c.poligonoStage === 'rodrigo_down' ||
    c.poligonoStage === 'completed' ||
    c.deliveredTrophies?.includes('payroll_hdd')
  ) {
    disc += 0.1;
  }
  if (c.poligonoStage === 'completed' || c.deliveredTrophies?.includes('rodrigo_seal')) {
    disc += 0.05;
  }
  return Math.min(0.25, Math.round(disc * 100) / 100);
}

/** Braulio's repaired Balicero rig speeds up extraction timers by 25% across every sector. */
export function getExtractionDurationMultiplier(campaign: CampaignState): number {
  return campaign.worldState?.braulioStage === 'helped' ? 0.75 : 1.0;
}

export function createNightTapeItem(): LootItem {
  const item = makeLootItem('quest', {
    itemId: 'item_quest_night_tape',
    id: QUEST_ITEM_IDS.NIGHT_TAPE,
    name: 'Cinta del turno de noche',
    description:
      'Bobina magnética del archivo de Bajamar. Objeto de incursión: si caes antes de extraer, volverá al archivo.',
    value: 0,
    weight: 0.35,
    quality: 5,
    icon: getOriginalIcon('tape'),
    foundInRaid: true,
    isQuestItem: true,
  });
  item.questKey = 'night_tape';
  return item;
}

export function createTeoPartsItem(): LootItem {
  const item = makeLootItem('quest', {
    itemId: 'item_quest_teo_parts',
    id: QUEST_ITEM_IDS.TEO_PARTS,
    name: 'Repuestos de precisión (Teo)',
    description:
      'Servomotores y calibradores del muelle de Bajamar. Llévaselos a Teo en el Andén 6 para mejorar el Taller.',
    value: 0,
    weight: 1.1,
    quality: 4,
    icon: getOriginalIcon('battery'),
    foundInRaid: true,
    isQuestItem: true,
  });
  item.questKey = 'teo_parts';
  return item;
}

export function createAntennaDataItem(kind: 'exterior' | 'cabin'): LootItem {
  const isCabin = kind === 'cabin';
  const item = makeLootItem('quest', {
    itemId: isCabin ? 'item_quest_cabin_fragment' : 'item_quest_exterior_id',
    id: isCabin ? QUEST_ITEM_IDS.CABIN_FREQ_FRAGMENT : QUEST_ITEM_IDS.ANTENNA_ID_LOG,
    name: isCabin ? 'Fragmento de frecuencia (Cabina)' : 'Identificador de emisión (Exterior)',
    description: isCabin
      ? 'Volcado copiado en la cabina elevada: confirma el uso indebido de la frecuencia de emergencia del Andén 6. Extrae y vuelve con Mara.'
      : 'Lectura del panel exterior de la antena: confirma que la emisión con tu ID sale de la Aduana. Extrae y vuelve con Mara.',
    value: 0,
    weight: 0.2,
    quality: 5,
    icon: getOriginalIcon(isCabin ? 'radio' : 'logbook'),
    foundInRaid: true,
    isQuestItem: true,
  });
  item.questKey = isCabin ? 'oos_cabin' : 'oos_exterior';
  return item;
}

export function createTeoPhotoItem(): LootItem {
  const item = makeLootItem('quest', {
    itemId: 'item_quest_teo_photo',
    id: QUEST_ITEM_IDS.TEO_PHOTO,
    name: 'Foto descolorida de la cabina (Teo)',
    description:
      'Favor personal para Teo: una foto antigua olvidada en la cabina elevada de Bajamar. Sin valor comercial.',
    value: 0,
    weight: 0.05,
    quality: 3,
    icon: getOriginalIcon('logbook'),
    foundInRaid: true,
    isQuestItem: true,
  });
  item.questKey = 'teo_photo';
  return item;
}

export function createBraulioFuseItem(): LootItem {
  const item = makeLootItem('quest', {
    itemId: 'item_quest_braulio_fuse',
    id: QUEST_ITEM_IDS.BRAULIO_FUSE,
    name: 'Fusible de boya de Braulio',
    description:
      'Relé térmico recuperado del muelle de Bajamar para reparar el transmisor de Braulio antes de que abandone el Andén 6.',
    value: 0,
    weight: 0.25,
    quality: 4,
    icon: getOriginalIcon('battery'),
    foundInRaid: true,
    isQuestItem: true,
  });
  item.questKey = 'braulio_fuse';
  return item;
}

export function createCoffeeMachineItem(): LootItem {
  const item = makeLootItem('quest', {
    itemId: 'item_quest_coffee_machine',
    id: 9201,
    name: 'Cafetera industrial del Polígono',
    description: 'Objeto de misión del Polígono de Sal.',
    value: 0,
    weight: 1.4,
    quality: 4,
    icon: getOriginalIcon('valuable'),
    foundInRaid: true,
    isQuestItem: true,
  });
  item.questKey = 'poligono_coffee';
  return item;
}

export function createPayrollHddItem(): LootItem {
  const item = makeLootItem('quest', {
    itemId: 'item_quest_payroll_hdd',
    id: 9202,
    name: 'Disco duro de nóminas',
    description: 'Registro contable del Polígono de Sal.',
    value: 0,
    weight: 0.45,
    quality: 5,
    icon: getOriginalIcon('tape'),
    foundInRaid: true,
    isQuestItem: true,
  });
  item.questKey = 'poligono_payroll';
  return item;
}

export function createRodrigoSealItem(): LootItem {
  const item = makeLootItem('quest', {
    itemId: 'item_quest_rodrigo_seal',
    id: 9203,
    name: 'Sello de Don Rodrigo',
    description: 'Cuño personal del Moderador.',
    value: 0,
    weight: 0.2,
    quality: 5,
    icon: getOriginalIcon('badge'),
    foundInRaid: true,
    isQuestItem: true,
  });
  item.questKey = 'poligono_rodrigo_seal';
  return item;
}

export function createDefaultBajamarWorldState(): BajamarWorldPersistentState {
  return {
    exteriorLadderUnlocked: false,
    archiveWindowBroken: false,
    annexDoorBreached: false,
    outpostState: 'default',
    outpostTransitionApplied: false,
    graffitiMarks: [],
    discoveredNoteIds: [],
    linaEscortOutcome: 'pending',
    teoPhotoStage: 'available',
    braulioStage: 'present',
    braulioWarningRaidsRemaining: 2,
  };
}

export function sanitizeBajamarWorldState(raw: unknown): BajamarWorldPersistentState {
  const def = createDefaultBajamarWorldState();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<BajamarWorldPersistentState>;
  const validOutpost: readonly OutpostState[] = ['default', 'fortified', 'abandoned'];
  const validEscort: readonly EscortOutcome[] = ['pending', 'rescued', 'declined', 'failed'];
  const validPhoto = ['available', 'accepted', 'secured', 'delivered'] as const;
  const validBraulio: readonly BraulioStage[] = ['present', 'warned', 'helped', 'departed'];

  const graffitiMarks: GraffitiMark[] = Array.isArray(r.graffitiMarks)
    ? r.graffitiMarks
        .filter((g): g is GraffitiMark => Boolean(g && typeof g === 'object' && typeof g.surfaceId === 'string' && typeof g.text === 'string'))
        .slice(0, 4)
        .map((g) => ({
          surfaceId: g.surfaceId,
          label: typeof g.label === 'string' ? g.label : g.surfaceId,
          text: g.text.slice(0, 32),
          updatedAt: typeof g.updatedAt === 'string' ? g.updatedAt : '',
        }))
    : [];

  return {
    exteriorLadderUnlocked: r.exteriorLadderUnlocked === true,
    archiveWindowBroken: r.archiveWindowBroken === true,
    annexDoorBreached: r.annexDoorBreached === true,
    outpostState: typeof r.outpostState === 'string' && (validOutpost as readonly string[]).includes(r.outpostState)
      ? (r.outpostState as OutpostState)
      : 'default',
    outpostTransitionApplied: r.outpostTransitionApplied === true,
    graffitiMarks,
    discoveredNoteIds: Array.isArray(r.discoveredNoteIds)
      ? Array.from(new Set(r.discoveredNoteIds.filter((s): s is string => typeof s === 'string')))
      : [],
    linaEscortOutcome: typeof r.linaEscortOutcome === 'string' && (validEscort as readonly string[]).includes(r.linaEscortOutcome)
      ? (r.linaEscortOutcome as EscortOutcome)
      : 'pending',
    teoPhotoStage: typeof r.teoPhotoStage === 'string' && (validPhoto as readonly string[]).includes(r.teoPhotoStage)
      ? r.teoPhotoStage
      : 'available',
    braulioStage: typeof r.braulioStage === 'string' && (validBraulio as readonly string[]).includes(r.braulioStage)
      ? (r.braulioStage as BraulioStage)
      : 'present',
    braulioWarningRaidsRemaining:
      typeof r.braulioWarningRaidsRemaining === 'number' && Number.isFinite(r.braulioWarningRaidsRemaining)
        ? Math.max(0, Math.min(5, Math.round(r.braulioWarningRaidsRemaining)))
        : 2,
  };
}

export function createDefaultLifetimeStats(): PlayerLifetimeStats {
  return {
    weaponKills: {},
    raidsSinceComment: 99,
  };
}

export function sanitizeLifetimeStats(raw: unknown): PlayerLifetimeStats {
  const def = createDefaultLifetimeStats();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<PlayerLifetimeStats>;
  const validWeapons: WeaponKey[] = [
    'gun_glick',
    'gun_ak47',
    'gun_mp155',
    'gun_m14',
    'gun_rotomartillo',
    'gun_aug',
    'gun_sv98',
  ];
  const wk: Partial<Record<WeaponKey, number>> = {};
  if (r.weaponKills && typeof r.weaponKills === 'object') {
    for (const k of validWeapons) {
      const v = (r.weaponKills as Record<string, unknown>)[k];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) wk[k] = Math.round(v);
    }
  }
  return {
    weaponKills: wk,
    lastWeaponUsed:
      typeof r.lastWeaponUsed === 'string' && validWeapons.includes(r.lastWeaponUsed as WeaponKey)
        ? (r.lastWeaponUsed as WeaponKey)
        : undefined,
    lastRouteTag: typeof r.lastRouteTag === 'string' ? r.lastRouteTag : undefined,
    lastOutcome:
      r.lastOutcome === 'extracted' ||
      r.lastOutcome === 'dead' ||
      r.lastOutcome === 'abandoned' ||
      r.lastOutcome === 'interrupted'
        ? r.lastOutcome
        : undefined,
    lastDeathArea: typeof r.lastDeathArea === 'string' ? r.lastDeathArea : undefined,
    lastCommentId: typeof r.lastCommentId === 'string' ? r.lastCommentId : undefined,
    raidsSinceComment:
      typeof r.raidsSinceComment === 'number' && Number.isFinite(r.raidsSinceComment)
        ? Math.max(0, Math.round(r.raidsSinceComment))
        : 99,
  };
}

export function createDefaultChallengeRecords(): ChallengeRecordsState {
  return {
    personalBests: {},
    weeklyCompletedKeys: [],
    dailyCompletedDates: [],
  };
}

export function sanitizeChallengeRecords(raw: unknown): ChallengeRecordsState {
  const def = createDefaultChallengeRecords();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<ChallengeRecordsState>;
  const personalBests: ChallengeRecordsState['personalBests'] = {};
  if (r.personalBests && typeof r.personalBests === 'object') {
    for (const [k, val] of Object.entries(r.personalBests)) {
      if (!val || typeof val !== 'object') continue;
      const e = val as { bestSec?: unknown; achievedAt?: unknown; rulesetLabel?: unknown; code?: unknown };
      if (typeof e.bestSec === 'number' && Number.isFinite(e.bestSec) && e.bestSec > 0) {
        personalBests[k] = {
          bestSec: e.bestSec,
          achievedAt: typeof e.achievedAt === 'string' ? e.achievedAt : '',
          rulesetLabel: typeof e.rulesetLabel === 'string' ? e.rulesetLabel : k,
          code: typeof e.code === 'string' ? e.code : undefined,
        };
      }
    }
  }
  return {
    personalBests,
    weeklyCompletedKeys: Array.isArray(r.weeklyCompletedKeys)
      ? Array.from(new Set(r.weeklyCompletedKeys.filter((s): s is string => typeof s === 'string')))
      : [],
    dailyCompletedDates: Array.isArray(r.dailyCompletedDates)
      ? Array.from(new Set(r.dailyCompletedDates.filter((s): s is string => typeof s === 'string')))
      : [],
  };
}

export function createDefaultCampaign(raidsCompleted = 0): CampaignState {
  const stage: Level2Stage = raidsCompleted >= 1 ? 'available' : 'locked';
  const state: CampaignState = {
    l2Stage: stage,
    bajamarUnlocked: false,
    askedSignatureClue: false,
    deferredOffer: false,
    l2RewardClaimed: false,
    l2StealthBonusFailed: false,
    optionalPartsSecured: false,
    teoBenchUpgraded: false,
    deathsWithTape: 0,
    bajamarAttempts: 0,
    selectedSector: 'zona_cero',
    oosStage: 'locked',
    oosDeferredOffer: false,
    oosAskedDetails: false,
    oosCabinConsoleFaultSeen: false,
    oosRewardClaimed: false,
    oosPendingRewardChoice: false,
    oosDuplicatePiecePending: false,
    frequencyRecipient: null,
    nextBajamarConfig: 'normal',
    testMissionState: 'available',
    worldState: createDefaultBajamarWorldState(),
    poligonoUnlocked: false,
    poligonoStage: 'locked',
    corsaGloveboxOpened: false,
    corsaKeySecured: false,
    minersSabotaged: false,
    payrollExtracted: false,
    rodrigoBossDefeated: false,
    coffeeMachineInstalled: false,
    coffeeTonicReady: false,
    gestorSealApplied: false,
    deliveredTrophies: [],
    jlabUnlocked: false,
    jlabStage: 'locked',
    jlabKeycardSecured: false,
    stormCoreDestroyed: false,
    kokoBossDefeated: false,
    endingReached: false,
    baseUpgrades: {
      miningLevel: 0,
      medStationLevel: 0,
      gymLevel: 0,
    },
    journal: [],
  };
  syncCampaignJournal(state);
  return state;
}

export function sanitizeCampaignState(raw: unknown, raidsCompleted = 0): CampaignState {
  const def = createDefaultCampaign(raidsCompleted);
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<CampaignState>;
  const validL2: readonly Level2Stage[] = ['locked', 'available', 'accepted', 'tape_secured', 'completed'];
  const validOos: readonly OutOfServiceStage[] = [
    'locked',
    'available',
    'accepted',
    'data_exterior',
    'data_cabin',
    'completed',
  ];
  const validPoligono: readonly PoligonoStage[] = [
    'locked',
    'available',
    'accepted',
    'corsa_checked',
    'rodrigo_down',
    'completed',
  ];
  const l2Stage: Level2Stage =
    typeof r.l2Stage === 'string' && (validL2 as readonly string[]).includes(r.l2Stage)
      ? (r.l2Stage as Level2Stage)
      : def.l2Stage;
  let oosStage: OutOfServiceStage =
    typeof r.oosStage === 'string' && (validOos as readonly string[]).includes(r.oosStage)
      ? (r.oosStage as OutOfServiceStage)
      : l2Stage === 'completed'
        ? 'available'
        : 'locked';
  if (l2Stage === 'completed' && oosStage === 'locked') {
    oosStage = 'available';
  }
  let poligonoStage: PoligonoStage =
    typeof r.poligonoStage === 'string' && (validPoligono as readonly string[]).includes(r.poligonoStage)
      ? (r.poligonoStage as PoligonoStage)
      : oosStage === 'completed'
        ? 'available'
        : 'locked';
  if (oosStage === 'completed' && poligonoStage === 'locked') {
    poligonoStage = 'available';
  }
  const poligonoUnlocked =
    r.poligonoUnlocked === true ||
    oosStage === 'completed' ||
    poligonoStage !== 'locked';

  const validJlab: readonly JLabStage[] = [
    'locked',
    'available',
    'accepted',
    'core_shutdown',
    'boss_down',
    'completed',
  ];
  let jlabStage: JLabStage =
    typeof r.jlabStage === 'string' && (validJlab as readonly string[]).includes(r.jlabStage)
      ? (r.jlabStage as JLabStage)
      : poligonoStage === 'completed'
        ? 'available'
        : 'locked';
  if (poligonoStage === 'completed' && jlabStage === 'locked') {
    jlabStage = 'available';
  }
  const jlabUnlocked =
    r.jlabUnlocked === true ||
    poligonoStage === 'completed' ||
    jlabStage !== 'locked';

  const selectedSector: SectorId =
    r.selectedSector === 'jlab_tormenta' && jlabUnlocked
      ? 'jlab_tormenta'
      : r.selectedSector === 'poligono_sal' && poligonoUnlocked
        ? 'poligono_sal'
        : r.selectedSector === 'aduana_bajamar'
          ? 'aduana_bajamar'
          : 'zona_cero';

  const trophies = Array.isArray(r.deliveredTrophies)
    ? Array.from(new Set(r.deliveredTrophies.filter((x): x is string => typeof x === 'string')))
    : [];
  if (l2Stage !== 'locked' && !trophies.includes('gate4_log')) trophies.push('gate4_log');
  if (l2Stage === 'completed' && !trophies.includes('night_tape')) trophies.push('night_tape');
  if (r.teoBenchUpgraded === true && !trophies.includes('teo_parts')) trophies.push('teo_parts');

  const upRaw = (r.baseUpgrades ?? {}) as Partial<BaseUpgrades>;
  const baseUpgrades: BaseUpgrades = {
    miningLevel: typeof upRaw.miningLevel === 'number' && Number.isFinite(upRaw.miningLevel) ? Math.max(0, Math.min(3, Math.round(upRaw.miningLevel))) : 0,
    medStationLevel: typeof upRaw.medStationLevel === 'number' && Number.isFinite(upRaw.medStationLevel) ? Math.max(0, Math.min(2, Math.round(upRaw.medStationLevel))) : 0,
    gymLevel: typeof upRaw.gymLevel === 'number' && Number.isFinite(upRaw.gymLevel) ? Math.max(0, Math.min(2, Math.round(upRaw.gymLevel))) : 0,
  };
  if (typeof upRaw.blackMarketLevel === 'number' && Number.isFinite(upRaw.blackMarketLevel) && upRaw.blackMarketLevel > 0) {
    baseUpgrades.blackMarketLevel = Math.max(0, Math.min(2, Math.round(upRaw.blackMarketLevel)));
  }
  if (typeof upRaw.showcaseLevel === 'number' && Number.isFinite(upRaw.showcaseLevel) && upRaw.showcaseLevel > 0) {
    baseUpgrades.showcaseLevel = Math.max(0, Math.min(2, Math.round(upRaw.showcaseLevel)));
  }

  const state: CampaignState = {
    l2Stage,
    bajamarUnlocked: r.bajamarUnlocked === true || l2Stage === 'accepted' || l2Stage === 'tape_secured' || l2Stage === 'completed',
    askedSignatureClue: r.askedSignatureClue === true,
    deferredOffer: r.deferredOffer === true,
    l2RewardClaimed: r.l2RewardClaimed === true,
    l2StealthBonusFailed: r.l2StealthBonusFailed === true,
    optionalPartsSecured: r.optionalPartsSecured === true,
    teoBenchUpgraded: r.teoBenchUpgraded === true,
    deathsWithTape: typeof r.deathsWithTape === 'number' && Number.isFinite(r.deathsWithTape) ? Math.max(0, Math.round(r.deathsWithTape)) : 0,
    bajamarAttempts: typeof r.bajamarAttempts === 'number' && Number.isFinite(r.bajamarAttempts) ? Math.max(0, Math.round(r.bajamarAttempts)) : 0,
    selectedSector,
    oosStage,
    oosDeferredOffer: r.oosDeferredOffer === true,
    oosAskedDetails: r.oosAskedDetails === true,
    oosCabinConsoleFaultSeen: r.oosCabinConsoleFaultSeen === true,
    oosRewardClaimed: r.oosRewardClaimed === true,
    oosPendingRewardChoice: r.oosPendingRewardChoice === true,
    oosRewardChoicePicked:
      r.oosRewardChoicePicked === 'medkit_pack' ||
      r.oosRewardChoicePicked === 'armor_service' ||
      r.oosRewardChoicePicked === 'backpack_upgrade'
        ? r.oosRewardChoicePicked
        : undefined,
    oosDuplicatePiecePending: r.oosDuplicatePiecePending === true,
    frequencyRecipient:
      r.frequencyRecipient === 'teo' || r.frequencyRecipient === 'baliceros'
        ? r.frequencyRecipient
        : null,
    nextBajamarConfig:
      r.nextBajamarConfig === 'hoist_maintenance' ? 'hoist_maintenance' : 'normal',
    testMissionState:
      r.testMissionState === 'done_unclaimed' || r.testMissionState === 'claimed'
        ? r.testMissionState
        : 'available',
    lastOutcomeReactionId: typeof r.lastOutcomeReactionId === 'string' ? r.lastOutcomeReactionId : undefined,
    worldState: sanitizeBajamarWorldState(r.worldState),
    poligonoUnlocked,
    poligonoStage,
    corsaGloveboxOpened: r.corsaGloveboxOpened === true,
    corsaKeySecured: r.corsaKeySecured === true,
    minersSabotaged: r.minersSabotaged === true,
    payrollExtracted: r.payrollExtracted === true,
    rodrigoBossDefeated: r.rodrigoBossDefeated === true,
    coffeeMachineInstalled: r.coffeeMachineInstalled === true,
    coffeeTonicReady: r.coffeeTonicReady === true,
    gestorSealApplied: r.gestorSealApplied === true,
    linaSupplyClaimedThisCycle: r.linaSupplyClaimedThisCycle === true,
    deliveredTrophies: trophies,
    jlabUnlocked,
    jlabStage,
    jlabKeycardSecured: r.jlabKeycardSecured === true,
    stormCoreDestroyed: r.stormCoreDestroyed === true,
    kokoBossDefeated: r.kokoBossDefeated === true,
    endingReached: r.endingReached === true || jlabStage === 'completed',
    baseUpgrades,
    journal: [],
  };
  syncCampaignJournal(state);
  return state;
}

export function upsertJournal(state: CampaignState, entry: JournalEntry): void {
  const idx = state.journal.findIndex((j) => j.id === entry.id);
  if (idx >= 0) {
    state.journal[idx] = entry;
  } else {
    state.journal.push(entry);
  }
}

/**
 * Ensures the journal always reflects concise objective, destination, and discovered clues.
 */
export function syncCampaignJournal(state: CampaignState): void {
  state.journal = [];

  if (state.l2Stage === 'locked') {
    upsertJournal(state, {
      id: 'obj-main',
      tag: 'OBJETIVO',
      title: 'Recupera el registro de la Compuerta 4',
      body: 'Entra al Patio de Bombas, abre el archivador de la Caseta de Báscula y mira por qué RR. HH. dice que estás fiambre.',
      done: false,
    });
    upsertJournal(state, {
      id: 'dest-main',
      tag: 'DESTINO',
      title: 'Sector 01 · Patio de Bombas',
      body: 'Compuerta norte del Andén 6. Salidas: Túnel de Servicio o Muelle Norte (cuidado con el comisario).',
    });
    return;
  }

  if (state.l2Stage === 'available') {
    upsertJournal(state, {
      id: 'obj-main',
      tag: 'OBJETIVO',
      title: 'Entrega los papeles sucios a Mara',
      body: 'Habla con Mara junto a la radio para extorsionar el -10 % a Xavier.',
      done: false,
    });
    upsertJournal(state, {
      id: 'dest-main',
      tag: 'DESTINO',
      title: 'Andén 6 · Puesto de Radio',
      body: 'Vacía la mochila o habla con Mara para abrir Bajamar.',
    });
  } else if (state.l2Stage === 'accepted') {
    const tapeDef = getMissionById('mission_night_tape');
    upsertJournal(state, {
      id: 'obj-main',
      tag: 'OBJETIVO',
      title: tapeDef?.shortObjective ?? 'Recupera la cinta del turno de noche',
      body: 'Cuela tu culo en la Aduana de Bajamar, trinca la cinta del Archivo Elevado y extrae por la Rampa de Inspección.',
      done: false,
    });
    upsertJournal(state, {
      id: 'dest-main',
      tag: 'DESTINO',
      title: 'Sector 02 · La Aduana de Bajamar',
      body: 'Muelle de carga (timbre chivato) o Canal de inspección (alcantarilla sigilosa).',
    });
    upsertJournal(state, {
      id: 'opt-stealth-bonus',
      tag: 'OPCIONAL',
      title: state.l2StealthBonusFailed
        ? 'Bono rata perdido (tocaste la bocina)'
        : 'Bono rata lista: saca la cinta sin activar el timbre (+450 ¤)',
      body: state.l2StealthBonusFailed
        ? 'Despertaste a todo Bajamar con la sirena del muelle. La misión sigue activa igualmente.'
        : 'Si sacas la cinta sin que suene el timbre del portón, Mara suelta 450 fichas en negro.',
      done: false,
    });
  } else if (state.l2Stage === 'tape_secured') {
    upsertJournal(state, {
      id: 'obj-main',
      tag: 'OBJETIVO',
      title: 'Llévale la cinta a Mara',
      body: 'Ya tienes el audio incriminatorio en el Andén 6. Pásaselo a Mara para oír la vergüenza ajena.',
      done: false,
    });
    upsertJournal(state, {
      id: 'dest-main',
      tag: 'DESTINO',
      title: 'Andén 6 · Puesto de Radio',
      body: 'Entrega la cinta del turno de noche junto al transmisor.',
    });
  } else if (state.l2Stage === 'completed') {
    // ─── MISSION 3: FUERA DE SERVICIO ───
    if (state.oosStage === 'available' || state.oosStage === 'locked') {
      upsertJournal(state, {
        id: 'obj-main',
        tag: 'OBJETIVO',
        title: 'Habla con Mara: «Fuera de servicio»',
        body: 'Alguien sigue usando tu DNI para bajar torrents desde Bajamar. Acércate a la radio.',
        done: false,
      });
      upsertJournal(state, {
        id: 'dest-main',
        tag: 'DESTINO',
        title: 'Andén 6 · Puesto de Radio',
        body: 'Acepta el marrón o revisa primero tu equipo en taquilla.',
      });
    } else if (state.oosStage === 'accepted') {
      upsertJournal(state, {
        id: 'obj-main',
        tag: 'OBJETIVO',
        title: state.oosCabinConsoleFaultSeen
          ? 'Plan vago: leer el panel exterior del patio'
          : 'Investiga la antena pirata en la Aduana',
        body: state.oosCabinConsoleFaultSeen
          ? 'La consola de arriba murió por culpa de algún becario. Lee el panel exterior del patio y extrae.'
          : 'Lee el identificador en el Patio de Servicio o sube a la Cabina elevada a mangar el volcado.',
        done: false,
      });
      upsertJournal(state, {
        id: 'dest-main',
        tag: 'DESTINO',
        title: `Aduana de Bajamar · ${
          state.nextBajamarConfig === 'hoist_maintenance' ? 'Montacargas en huelga' : 'Servicio normal'
        }`,
        body:
          state.nextBajamarConfig === 'hoist_maintenance'
            ? 'Montacargas averiado por un concejal. Usa la Bomba del canal, Escalera o Ruta exterior.'
            : 'El cuadro del Patio solo tira del Montacargas O de la Bomba del canal a la vez.',
      });
    } else if (state.oosStage === 'data_exterior' || state.oosStage === 'data_cabin') {
      upsertJournal(state, {
        id: 'obj-main',
        tag: 'OBJETIVO',
        title: 'Vuelve con Mara con los datos robados',
        body:
          state.oosStage === 'data_cabin'
            ? 'Traes el volcado completo de la cabina. Habla con Mara en Andén 6 para repartir la señal.'
            : 'Traes la lectura exterior de la antena. Habla con Mara para cerrar el marrón.',
        done: false,
      });
      upsertJournal(state, {
        id: 'dest-main',
        tag: 'DESTINO',
        title: 'Andén 6 · Puesto de Radio',
        body: 'Elige si la frecuencia va para Teo meteorólogo o Los Baliceros.',
      });
    } else if (state.oosStage === 'completed') {
      const pStage = state.poligonoStage ?? 'available';
      if (pStage === 'available' || pStage === 'locked') {
        upsertJournal(state, {
          id: 'obj-main',
          tag: 'OBJETIVO',
          title: 'Cap. 3 · Habla con Mara: «El Hilo del Polígono»',
          body: 'El spam pirata viene directo del Polígono de la Sal. Habla con Mara para abrir Sector 03.',
          done: false,
        });
        upsertJournal(state, {
          id: 'dest-main',
          tag: 'DESTINO',
          title: 'Andén 6 · Puesto de Radio',
          body: 'Mara ya tiene fichado el Opel Corsa de Don Rodrigo.',
        });
      } else if (pStage === 'accepted' || pStage === 'corsa_checked') {
        upsertJournal(state, {
          id: 'obj-main',
          tag: 'OBJETIVO',
          title: state.payrollExtracted
            ? 'Entrega la Contabilidad en B a Mara'
            : 'Polígono: Opel Corsa y Gestoría Central',
          body: state.payrollExtracted
            ? 'Disco Duro de Nóminas asegurado (+prv). Entrégaselo a Mara para acojonar a Xavier (-20 %) y abrir Nave 4.'
            : 'Desvalija la guantera del Corsa en la rotonda (o corta láseres en Subestación Este) y roba el Disco Duro de Nóminas.',
          done: false,
        });
        upsertJournal(state, {
          id: 'dest-main',
          tag: 'DESTINO',
          title: 'Sector 03 · El Polígono de la Sal',
          body: 'Salidas: Vía de Servicio Oeste o Helipuerto VIP (Noreste).',
        });
      } else if (pStage === 'rodrigo_down') {
        upsertJournal(state, {
          id: 'obj-main',
          tag: 'OBJETIVO',
          title: state.rodrigoBossDefeated
            ? 'Entrega el Sello de Don Rodrigo a Mara'
            : 'Baja Definitiva: Banea a Don Rodrigo en Nave 4',
          body: state.rodrigoBossDefeated
            ? 'Has mandado al paro al Moderador Supremo. Habla con Mara en el Andén 6 para colgar su esquela.'
            : 'Compulsa el Modelo 303-Z en Gestoría por las risas y entra en Nave 4 a banear a tiros a Don Rodrigo.',
          done: false,
        });
        upsertJournal(state, {
          id: 'dest-main',
          tag: 'DESTINO',
          title: state.rodrigoBossDefeated ? 'Andén 6 · Puesto de Radio' : 'Sector 03 · Nave 4 (Sala de Juntas)',
          body: 'Desbloquea Rotomartillo, Traje Nv.5 y -25 % VIP en el bazar de Xavier.',
        });
      } else if (pStage === 'completed') {
        const jStage = state.jlabStage ?? (state.jlabUnlocked ? 'available' : 'locked');
        if (jStage === 'available' || jStage === 'locked') {
          upsertJournal(state, {
            id: 'obj-main',
            tag: 'OBJETIVO',
            title: 'Cap. 4 · Habla con Mara: «El Núcleo de las 03:17»',
            body: 'Debajo de Gestoría hay un sótano criptocuántico ilegal llamado Laboratorio J. Habla con Mara para bajar.',
            done: false,
          });
          upsertJournal(state, {
            id: 'dest-main',
            tag: 'DESTINO',
            title: 'Andén 6 · Puesto de Radio',
            body: 'Lleva Antitormenta [6] o Traje Espacial antes de bajar al Reactor de Koko.',
          });
        } else if (jStage === 'accepted' || jStage === 'core_shutdown' || jStage === 'boss_down') {
          const bothDone = Boolean(state.stormCoreDestroyed && state.kokoBossDefeated);
          upsertJournal(state, {
            id: 'obj-main',
            tag: 'OBJETIVO',
            title: bothDone
              ? 'Vuelve con Mara para celebrar el amanecer (Epílogo)'
              : 'Laboratorio J · Desenchufa el Reactor y cancela a Koko',
            body: bothDone
              ? '¡Núcleo apagado y Caja Negra de Koko en tu poder! Sube con Mara a cerrar la estafa.'
              : 'Mángale la Tarjeta Roja a Servidores Oeste, apaga los Pilones, desconecta el Núcleo 03:17 y tumba a Koko Tormenta.',
            done: false,
          });
          upsertJournal(state, {
            id: 'dest-main',
            tag: 'DESTINO',
            title: bothDone ? 'Andén 6 · Puesto de Radio' : 'Sector 04 · Laboratorio J',
            body: 'Salidas: Teletransportador Norte (rápido tras apagar el reactor) o Conducto SE.',
          });
        } else {
          upsertJournal(state, {
            id: 'obj-main',
            tag: 'OBJETIVO',
            title: 'Epílogo · La Marea Baja de Verdad (06:00)',
            body: 'El reloj vuelve a correr y Koko está criando malvas cuánticas. Puerto Junco despierta sin peajes.',
            done: true,
          });
          upsertJournal(state, {
            id: 'dest-main',
            tag: 'DESTINO',
            title: 'Todos los sectores abiertos (01–04)',
            body: 'Sigue saqueando Bitcoins, rompiendo marcas con códigos de reto o vacilando en el Polígono.',
          });
        }
      }
    }
  }

  if (state.poligonoUnlocked) {
    upsertJournal(state, {
      id: 'opt-poligono-coffee',
      tag: 'OPCIONAL',
      title: state.coffeeMachineInstalled
        ? 'Cafetera Nuclear de Teo — Barra Libre Activa'
        : 'Opcional: Cafetera Nuclear en Gestoría Central',
      body: state.coffeeMachineInstalled
        ? 'Instalada en el Andén 6: tómate un espresso con Teo antes de salir para recargar vida y estamina gratis.'
        : 'Extrae la Cafetera Nuclear del salón VIP de Gestoría (Sector 03) para montarla en el Andén 6.',
      done: Boolean(state.coffeeMachineInstalled),
    });
  }

  if (state.askedSignatureClue) {
    upsertJournal(state, {
      id: 'clue-stamp',
      tag: 'PISTA',
      title: 'Sello exclusivo del Andén 6',
      body: 'La firma falsificada llevaba un sello que nunca salió de este refugio.',
    });
  }

  if (state.oosAskedDetails) {
    upsertJournal(state, {
      id: 'clue-oos-signal',
      tag: 'PISTA',
      title: 'Portadora en la antena de Bajamar',
      body: 'El patio permite leer el identificador sin subir; la cabina guarda el registro de frecuencia.',
    });
  }

  if (state.oosPendingRewardChoice) {
    upsertJournal(state, {
      id: 'opt-pending-choice',
      tag: 'OPCIONAL',
      title: 'Premio pendiente de «Fuera de servicio»',
      body: 'Libera un hueco en tu mochila/taquilla y habla con Mara o abre Encargos para recoger tu elección.',
      done: false,
    });
  }

  if (state.bajamarUnlocked) {
    upsertJournal(state, {
      id: 'opt-teo-parts',
      tag: 'OPCIONAL',
      title: state.teoBenchUpgraded
        ? 'Repuestos de Teo — Taller calibrado'
        : state.optionalPartsSecured
          ? 'Repuestos asegurados — Habla con Teo'
          : 'Opcional: Repuestos de precisión para Teo',
      body: state.teoBenchUpgraded
        ? 'Reparaciones al 50 % y recetas calibradas activas en el Taller.'
        : state.optionalPartsSecured
          ? 'Habla con Teo en el taller para calibrar el Banco de Trabajo.'
          : 'Anexo este de Bajamar: repuestos vigilados para mejorar el Taller.',
      done: state.teoBenchUpgraded,
    });

    if (state.testMissionState !== 'claimed') {
      upsertJournal(state, {
        id: 'opt-test-buoy',
        tag: 'OPCIONAL',
        title:
          state.testMissionState === 'done_unclaimed'
            ? 'Baliza del Espigón Norte — Cobrar en Encargos'
            : 'Baliza del Espigón Norte',
        body: 'Comprueba la baliza del Acceso Sur de Bajamar y extrae (+320 ¤).',
        done: false,
      });
    }
  }

  // Persistent sector & character clues (Ideas 4, 5, 6, 8, 12, 18, 20)
  const ws = state.worldState;
  if (ws) {
    if (ws.exteriorLadderUnlocked) {
      upsertJournal(state, {
        id: 'world-ext-ladder',
        tag: 'PISTA',
        title: 'Atajo permanente: Escalera exterior de Bajamar',
        body: 'Seguro soltado desde dentro. Permanece abierta en todas las incursiones e incluso sobre configuraciones de puertas B/C.',
        done: true,
      });
    }
    if (ws.archiveWindowBroken || ws.annexDoorBreached) {
      const parts: string[] = [];
      if (ws.archiveWindowBroken) parts.push('Ventana del archivo rota (paso directo sin ruido nuevo)');
      if (ws.annexDoorBreached) parts.push('Puerta de servicio del anexo forzada');
      upsertJournal(state, {
        id: 'world-damage',
        tag: 'PISTA',
        title: 'Daños persistentes en la Aduana',
        body: parts.join(' · '),
      });
    }
    if (ws.outpostState !== 'default') {
      upsertJournal(state, {
        id: 'world-outpost',
        tag: 'PISTA',
        title:
          ws.outpostState === 'abandoned'
            ? 'Puesto del muelle: ABANDONADO'
            : 'Puesto del muelle: FORTIFICADO',
        body:
          ws.outpostState === 'abandoned'
            ? 'Tras desalojarlo y extraer, retiraron los sacos y dejaron libre el atajo lateral.'
            : 'Tras saltar la alarma en tu última salida, añadieron barreras y cerraron el paso lateral.',
      });
    }
    if (ws.discoveredNoteIds.includes('note_annex_code')) {
      upsertJournal(state, {
        id: 'note-code-4719',
        tag: 'PISTA',
        title: 'Nota de turno · Código del anexo: 4719',
        body: '«Cerrojo de la puerta de servicio del Anexo Este: 4719. Si no funciona, alguien volvió a usar palanca.»',
      });
    }
    if (ws.discoveredNoteIds.includes('note_canal_route')) {
      upsertJournal(state, {
        id: 'note-canal-route',
        tag: 'PISTA',
        title: 'Nota del canal · Paso discreto a nado',
        body: '«Con marea alta el canal se puede cruzar a nado entre los peldaños pintados de amarillo. Arma guardada, cero ruido.»',
      });
    }
    if (ws.teoPhotoStage === 'accepted' || ws.teoPhotoStage === 'secured') {
      upsertJournal(state, {
        id: 'favor-teo-photo',
        tag: 'OPCIONAL',
        title:
          ws.teoPhotoStage === 'secured'
            ? 'Favor personal de Teo — Entregar foto'
            : 'Favor personal de Teo: La foto de la cabina',
        body:
          ws.teoPhotoStage === 'secured'
            ? 'Recuperaste la foto de la cabina elevada. Sin premio material: llévasela a Teo en el Andén 6.'
            : 'Favor personal (sin pago ni requisito de historia): busca una foto vieja junto a la mesa de la cabina elevada.',
        done: false,
      });
    } else if (ws.teoPhotoStage === 'delivered') {
      upsertJournal(state, {
        id: 'favor-teo-photo',
        tag: 'OPCIONAL',
        title: 'Favor personal de Teo completado',
        body: 'Teo enmarcó la foto junto a una lámpara cálida en su taller del Andén 6.',
        done: true,
      });
    }
    if (ws.linaEscortOutcome !== 'pending') {
      upsertJournal(state, {
        id: 'world-lina',
        tag: 'PISTA',
        title:
          ws.linaEscortOutcome === 'rescued'
            ? 'Lina a salvo en el Andén 6'
            : ws.linaEscortOutcome === 'failed'
              ? 'Escolta de Lina fallida'
              : 'Lina se quedó en Bajamar',
        body:
          ws.linaEscortOutcome === 'rescued'
            ? 'Lina llegó a la rampa y ahora vigila su rincón en el Andén 6.'
            : ws.linaEscortOutcome === 'failed'
              ? 'No logró llegar a la rampa de inspección.'
              : 'Decidiste seguir sin escoltarla.',
      });
    }
    if (ws.braulioStage === 'warned') {
      upsertJournal(state, {
        id: 'world-braulio',
        tag: 'OPCIONAL',
        title: `Braulio prepara la maleta (${ws.braulioWarningRaidsRemaining} salidas restantes)`,
        body: 'Si no le traes el fusible de boya desde el muelle de Bajamar antes de completar esas salidas, se marchará y dejará nota. (El tiempo con el juego cerrado no cuenta.)',
        done: false,
      });
    } else if (ws.braulioStage === 'departed') {
      upsertJournal(state, {
        id: 'world-braulio',
        tag: 'PISTA',
        title: 'Braulio abandonó el Andén 6',
        body: 'Dejó una nota de despedida en su rincón. Los encargos principales siguen accesibles con Mara y Teo.',
      });
    }
  }
}

export function getActiveBunkerObjectiveText(state: CampaignState): string {
  if (state.l2Stage === 'locked') return 'Recupera el registro de la Compuerta 4 (Patio de Bombas)';
  if (state.l2Stage === 'available') return 'Entrega el registro a Mara (Radio)';
  if (state.l2Stage === 'accepted') return 'Recupera la cinta del turno de noche (Bajamar)';
  if (state.l2Stage === 'tape_secured') return 'Entrega la cinta a Mara (Radio)';
  if (state.oosStage === 'available') return 'Habla con Mara: «Fuera de servicio»';
  if (state.oosStage === 'accepted') {
    return state.oosCabinConsoleFaultSeen
      ? 'Respaldo: comprueba el panel exterior (Bajamar)'
      : 'Fuera de servicio: comprueba la antena (Bajamar)';
  }
  if (state.oosStage === 'data_exterior' || state.oosStage === 'data_cabin') {
    return 'Extrae y vuelve con Mara (Datos listos)';
  }
  if (state.oosPendingRewardChoice) return 'Recoge tu premio pendiente con Mara';
  if (state.optionalPartsSecured && !state.teoBenchUpgraded) return 'Entrega los repuestos a Teo';
  const pStage = state.poligonoStage ?? 'available';
  if (pStage === 'available' || pStage === 'locked') {
    return 'Habla con Mara: «El Hilo del Polígono» (Sector 03)';
  }
  if (pStage === 'accepted' || pStage === 'corsa_checked') {
    return state.payrollExtracted
      ? 'Entrega Disco de Nóminas a Mara (Radio)'
      : 'Saca Disco de Nóminas en El Polígono de la Sal';
  }
  if (pStage === 'rodrigo_down') {
    return state.rodrigoBossDefeated
      ? 'Entrega el Sello de Don Rodrigo a Mara (Radio)'
      : 'Banea a Don Rodrigo en Nave 4 (Polígono)';
  }
  const jStage = state.jlabStage ?? 'available';
  if (jStage === 'available' || jStage === 'locked') {
    return 'Habla con Mara: «El Núcleo de las 03:17» (Sector 04)';
  }
  if (jStage !== 'completed') {
    if (state.stormCoreDestroyed && state.kokoBossDefeated) {
      return 'Entrega el Núcleo 03:17 a Mara (Epílogo Final)';
    }
    return 'Laboratorio J: apaga el Núcleo y abate a Koko Tormenta';
  }
  return 'Epílogo · 06:00 en Andén 6 · Todos los sectores abiertos';
}

export function getBajamarConfigLabel(cfg: BajamarConfigId): string {
  return cfg === 'hoist_maintenance' ? 'Montacargas en mantenimiento' : 'Servicio normal';
}

export function getTideForecastText(recipient: FrequencyRecipient | null): string {
  if (recipient === 'teo') {
    return 'Aviso anticipado (Teo): Marea baja ~50 s · Subida prevista a los 01:15 · Alerta temprana +25 s antes del cierre del canal.';
  }
  return 'Parte estándar: La marea subirá durante la incursión. Escucha la sirena del canal.';
}

// ─── DIALOGUES: LEVEL 2 (TAPE) ───

export function buildMaraFirstVisitDialogue(state: CampaignState): DialogueNode {
  const choices: DialogueChoice[] = [
    {
      id: 'accept',
      label: '«Venga, dame el mapa antes de que llore.»',
      hint: 'Aceptar encargo y desbloquear La Aduana de Bajamar',
    },
    ...(state.askedSignatureClue
      ? []
      : [
          {
            id: 'ask_signature',
            label: '«¿Cómo coño hay una firma mía de ayer?»',
            hint: 'Pedir explicaciones sobre el fraude con tu NIF',
          },
        ]),
    {
      id: 'defer',
      label: '«Espera, primero me pongo bragas limpias y chaleco»',
      hint: 'Aplazar y seguir en el Andén 6',
    },
  ];

  if (state.deferredOffer) {
    return {
      id: 'mara_resume_offer',
      title: 'Mara · Radio del Andén 6',
      lines: [
        {
          speaker: 'Mara',
          text: '¿Vas de una vez a por la cinta de Bajamar o sigues ordenando los calcetines por color táctico?',
        },
        {
          speaker: 'Teo',
          text: 'Llévate el certificado de defunción retroactiva, que si te matan otra vez Hacienda nos embarga las balas.',
        },
      ],
      choices,
    };
  }

  return {
    id: 'mara_l2_intro',
    title: 'Mara · Radio del Andén 6',
    lines: [
      { speaker: 'Mara', text: 'Suelta ese registro aquí. Acabo de hackearle la caja a Xavier con tus claves: te rebaja un -10 % por cojones desde hoy mismo.' },
      { speaker: 'Nueve', text: '¿Qué más ponía mi ficha aparte de la factura del gas?' },
      { speaker: 'Mara', text: 'Pone que palmaste a las 03:17 ahogado en un cubo de fregona y que tu funeral se convalidó por una cesta de Navidad.' },
      { speaker: 'Nueve', text: 'Qué hijos de puta… llevo medio año currando sin Seguridad Social y encima era fiambre oficial.' },
      { speaker: 'Teo', text: 'Según RR. HH., mientras sigas disparando y no pidas vacaciones cuentas como «voluntariado terapéutico».' },
      { speaker: 'Mara', text: 'Y lo mejor: alguien volvió a firmar con tu nombre ayer en la Aduana de Bajamar. Ve a por esa cinta antes de que compren otro yate con tu NIF.' },
    ],
    choices,
  };
}

export function buildMaraSignatureClueDialogue(): DialogueNode {
  return {
    id: 'mara_signature_clue',
    title: 'Mara · Sello del Andén 6',
    lines: [
      {
        speaker: 'Mara',
        text: 'El cuño de tu firma salió de este mismísimo búnker. Vamos, que nos ha vendido alguien que usa nuestro microondas.',
      },
      {
        speaker: 'Teo',
        text: '¡Sabía que faltaba el tampón azul y alguien me había gastado el celo! Pero nadie escucha al tío en pantuflas…',
      },
      {
        speaker: 'Mara',
        text: 'Sube al archivo elevado de Bajamar, coge la cinta y vemos qué rata de este sótano nos está facturando en B.',
      },
    ],
    choices: [
      { id: 'accept', label: '«Venga, abre Bajamar que hay hostias para repartir.»', hint: 'Aceptar y desbloquear Bajamar' },
      { id: 'defer', label: '«Luego salgo, déjame revisar el arma»', hint: 'Volver más tarde' },
    ],
  };
}

export function buildMaraAcceptBriefingDialogue(): DialogueNode {
  return {
    id: 'mara_accept_briefing',
    title: 'Encargo aceptado · La Aduana de Bajamar',
    lines: [
      {
        speaker: 'Mara',
        text: 'Bajamar abierta. Tienes el Muelle (portón con bocina escandalosa) o el Canal de inspección (pasarela de alcantarilla discreta).',
      },
      {
        speaker: 'Teo',
        text: 'Si no tocas el timbre bocazas del muelle, Mara suelta 450 fichas extra. Y si encuentras mis repuestos en el Anexo Este, déjate querer.',
      },
    ],
  };
}

export function buildMaraAcceptedReminderDialogue(state: CampaignState): DialogueNode {
  return {
    id: 'mara_reminder',
    title: 'Mara · Radio del Andén 6',
    lines: [
      {
        speaker: 'Mara',
        text:
          state.deathsWithTape > 0
            ? 'Otra vez palmando con la cinta en el bolsillo, Nueve. Los guardias te la devuelven al archivo para reírse de ti. Vuelve a por ella.'
            : 'La Aduana de Bajamar te espera abierta. Pilla la cinta arriba en el archivo y sal por la Rampa de Inspección sin hacer mucho el ridículo.',
      },
    ],
  };
}

export function buildMaraTapeDeliveryDialogue(hasOptionalParts: boolean, stealthBonus: boolean): DialogueNode {
  const lines: DialogueLine[] = [
    { speaker: 'Grabación', text: 'Andén 6 confirma cierre de compuertas. El turno de noche se queda encerrado y sus pagas extra van para el jacuzzi del concejal.' },
    { speaker: 'Nueve', text: '¿¡Mi paga de Navidad en un jacuzzi?! Eso supera hasta las bromas de Cartman.' },
    { speaker: 'Mara', text: 'Y tu firma falsa viene de ahí al lado. Acabo de pinchar el audio y Xavier ya vende munición perforante AP antes de que alguien lo denuncie.' },
    {
      speaker: 'Teo',
      text: 'Chicos, por cierto… el walkie llevaba dos minutos emitiendo en abierto por la frecuencia de la Guardia de Sal.',
    },
    { speaker: 'Mara', text: 'Eres más inútil que un cenicero en una moto, Teo. Toma tu pago (+Casco y Supresor), Nueve. La antena de Bajamar acaba de pitar otra vez.' },
  ];
  if (stealthBonus) {
    lines.push({
      speaker: 'Mara',
      text: 'Y ni sonó el timbre del muelle. Ahí llevas el bono de rata silenciosa (+450 ¤).',
    });
  }
  if (hasOptionalParts) {
    lines.push({
      speaker: 'Teo',
      text: '¡Mis repuestos intactos! Ahora vas a ver qué banco de trabajo monto: reparaciones al 50 % y balas que atraviesan suegras.',
    });
  }
  return { id: 'mara_tape_delivery', title: 'Mara · Reproducción de la cinta', lines };
}

// ─── DIALOGUES: MISSION 3 — «FUERA DE SERVICIO» ───

export function buildOosOfferDialogue(state: CampaignState): DialogueNode {
  const choices: DialogueChoice[] = [
    {
      id: 'oos_accept',
      label: '«Venga, voy a patearle el router a esa antena»',
      hint: 'Activar «Fuera de servicio» y mostrar estado del sector en Despliegue',
    },
    ...(state.oosAskedDetails
      ? []
      : [
          {
            id: 'oos_ask',
            label: '«¿Qué cojones hago en la Aduana exactamente?»',
            hint: 'Preguntar por las dos maneras de resolver el encargo',
          },
        ]),
    {
      id: 'oos_defer',
      label: '«Dame un minuto, primero reviso la chatarra»',
      hint: 'Guardar conversación y volver luego sin repetir la escena',
    },
  ];

  // Stateful resume: never repeats the whole opening scene if deferred!
  if (state.oosDeferredOffer) {
    return {
      id: 'oos_resume_offer',
      title: 'Mara · «Fuera de servicio»',
      lines: [
        {
          speaker: 'Mara',
          text: 'Esa antena sigue retransmitiendo porno fiscal con tu DNI. ¿Aceptas el encargo o seguimos mirando las musarañas?',
        },
        {
          speaker: 'Teo',
          text: 'En el cuadro eléctrico del patio solo tira o el montacargas o la bomba del canal; los dos a la vez saltan los plomos como en Nochevieja.',
        },
      ],
      choices,
    };
  }

  // Exact dialogue rhythm preserved with South Park flavor!
  return {
    id: 'oos_intro_offer',
    title: 'Mara · «Fuera de servicio»',
    lines: [
      { speaker: 'Mara', text: 'La antena de la Aduana vuelve a emitir mierda encriptada. Con tu identificación.' },
      { speaker: 'Nueve', text: '¿Otra vez? Trabajo más horas estando muerto que el abuelo de un alcalde en el censo electoral.' },
      { speaker: 'Teo', text: 'Normal, he visto tu vida laboral y solo cotizas en plomo.' },
      { speaker: 'Nueve', text: '¿Y cuánto me deben?' },
      { speaker: 'Teo', text: 'Que mejor vayas mirando la antena antes de pedir atrasos.' },
    ],
    choices,
  };
}

export function buildOosAskDetailsDialogue(): DialogueNode {
  return {
    id: 'oos_ask_details',
    title: 'Mara · Dos opciones en la Aduana',
    lines: [
      {
        speaker: 'Mara',
        text: 'Plan vago pero legal: desde el patio de servicio lees el panel exterior de la antena y te largas cagando leches.',
      },
      {
        speaker: 'Mara',
        text: 'Plan valiente: subes a la cabina elevada y copias el registro completo. Si la consola de arriba está rota por culpa de algún becario, siempre puedes bajar al panel exterior.',
      },
      {
        speaker: 'Teo',
        text: 'Ojo con la instalación eléctrica de saldo del patio: solo aguanta montacargas O bomba del canal. La ruta exterior siempre queda abierta.',
      },
    ],
    choices: [
      {
        id: 'oos_accept',
        label: '«Acepto. Voy a revisar la antena»',
        hint: 'Activar «Fuera de servicio»',
      },
      {
        id: 'oos_defer',
        label: '«Luego salgo, déjame cargar balas»',
        hint: 'Volver luego',
      },
    ],
  };
}

export function buildOosAcceptedBriefingDialogue(cfg: BajamarConfigId): DialogueNode {
  return {
    id: 'oos_accept_briefing',
    title: 'Encargo aceptado · Fuera de servicio',
    lines: [
      {
        speaker: 'Mara',
        text:
          cfg === 'hoist_maintenance'
            ? 'Parte actualizado: el montacargas está averiado porque alguien intentó subir una vaca. Usa la bomba del canal, la escalera de servicio o el patio.'
            : 'Parte actualizado: Bajamar operativa. En el cuadro del patio eliges si enchufar el montacargas o vaciar la piscina de pis del canal.',
      },
      {
        speaker: 'Nueve',
        text: 'Esquivar balas, mojarse las plumas y que no me den de alta. Mi semana santa favorita.',
      },
    ],
  };
}

export function buildOosReminderDialogue(state: CampaignState): DialogueNode {
  return {
    id: 'oos_reminder',
    title: 'Mara · «Fuera de servicio»',
    lines: [
      {
        speaker: 'Mara',
        text: state.oosCabinConsoleFaultSeen
          ? '¿La consola de arriba echaba humo y ponía "Windows Update 4 %"? Tira al panel exterior del patio y sácame los datos ya.'
          : 'Tira a Bajamar y pincha la antena: o el panel exterior en el patio, o el equipo de arriba en la cabina.',
      },
    ],
  };
}

export function buildOosTurnInDialogue(
  dataKind: 'exterior' | 'cabin'
): DialogueNode {
  const isCabin = dataKind === 'cabin';
  const lines: DialogueLine[] = isCabin
    ? [
        {
          speaker: 'Nueve',
          text: 'Subí a la cabina y robé el volcado entero mientras el vigilante veía fútbol pirata.',
        },
        {
          speaker: 'Mara',
          text: 'A ver… Hijos de la gran puta. Llevan semanas pinchando nuestra frecuencia de emergencia para pedir telepizzas con nuestra tarifa de datos.',
        },
        {
          speaker: 'Teo',
          text: 'Por eso olía el fusible a queso fundido. Al menos ahora mandamos nosotros en la señal; elige a quién se la regalamos.',
        },
        {
          speaker: 'Mara',
          text: 'Decide quién se queda la frecuencia antes de bajar otra vez al charco.',
        },
      ]
    : [
        {
          speaker: 'Nueve',
          text: 'Saqué la matrícula de la antena desde abajo sin subir escaleras ni herniarme.',
        },
        {
          speaker: 'Mara',
          text: 'Me sirve para tumbarles el puente pirata y recuperar nuestra línea. Un poco cutre, pero eficaz.',
        },
        {
          speaker: 'Teo',
          text: 'La frecuencia vuelve a estar libre para trastear. ¿Quién se queda el juguetito?',
        },
      ];

  return {
    id: isCabin ? 'oos_turnin_cabin' : 'oos_turnin_exterior',
    title: isCabin
      ? 'Mara · Fragmento de cabina robado'
      : 'Mara · Lectura exterior entregada',
    lines,
    choices: [
      {
        id: 'freq_teo',
        label: 'Dársela a Teo (Modo Cuñado Meteorólogo)',
        hint: 'Efecto en la próxima salida: aviso con más antelación sobre la marea del canal en Despliegue e incursión.',
      },
      {
        id: 'freq_baliceros',
        label: 'Dársela a Los Baliceros (Farolas de Chiringuito)',
        hint: 'Efecto en la próxima salida: aparecen señales y balizas luminosas de ruta en los accesos seguros del canal.',
      },
    ],
  };
}

export function buildOosFrequencyConfirmDialogue(recipient: FrequencyRecipient): DialogueNode {
  if (recipient === 'teo') {
    return {
      id: 'oos_freq_teo_done',
      title: 'Frecuencia asignada · Teo',
      lines: [
        {
          speaker: 'Teo',
          text: '¡De puta madre! Conecto esto a mi móvil roto y a partir de ahora te chivo cuándo sube la marea antes de que parezcas una sopa de pato.',
        },
        {
          speaker: 'Nueve',
          text: '¿Eso significa que ya puedo pedir mi regalito del almacén?',
        },
      ],
    };
  }
  return {
    id: 'oos_freq_baliceros_done',
    title: 'Frecuencia asignada · Los Baliceros',
    lines: [
      {
        speaker: 'Mara',
        text: 'Los Baliceros dicen que pondrán focos de feria en los escalones seguros de Bajamar la próxima vez que bajes.',
      },
      {
        speaker: 'Teo',
        text: 'Me dejas sin juguete para hacerme el listo, pero oye, no ahogarse en agua sucia también mola.',
      },
    ],
  };
}

export function buildOosRewardChoiceDialogue(hasSpaceForItems: boolean): DialogueNode {
  return {
    id: 'oos_reward_choice',
    title: 'Recompensa de «Fuera de servicio»',
    lines: [
      {
        speaker: 'Mara',
        text: hasSpaceForItems
          ? 'Aparte de la pasta (1.450 ¤) y EXP (+800), pilla una mejora de almacén. Y sin quejas, que no hay convenio.'
          : 'Llevas la mochila más peta que el maletero en operación salida: coge mejora de blindaje/mochila o vuelve cuando vacíes mierda.',
      },
    ],
    choices: [
      {
        id: 'reward_medkit_pack',
        label: 'Kit médico de campaña',
        hint: hasSpaceForItems
          ? 'Recibes 1 Botiquín (G) + 2 Vendas estancas.'
          : 'Sin espacio ahora: dejará el premio pendiente hasta liberar huecos.',
      },
      {
        id: 'reward_armor_service',
        label: 'Reparación y refuerzo de blindaje',
        hint: 'Repara al 100 % tu chaleco y casco actuales y añade +15 de durabilidad máxima.',
      },
      {
        id: 'reward_backpack_upgrade',
        label: 'Mejora de mochila (+4 huecos permanentes)',
        hint: 'Amplía tu mochila al instante (o +650 ¤ si ya está al máximo).',
      },
    ],
  };
}

export function buildDuplicateGearChoiceDialogue(pieceName: string, creditValue: number): DialogueNode {
  return {
    id: 'oos_duplicate_piece',
    title: `Pieza repetida · ${pieceName}`,
    lines: [
      {
        speaker: 'Teo',
        text: `Ya tienes otro ${pieceName}, genio. ¿Lo guardas para colección o lo empeñas ahora mismo por ${creditValue} ¤ sin IVA?`,
      },
    ],
    choices: [
      {
        id: 'dup_keep',
        label: `Quedarme ${pieceName}`,
        hint: 'Guardar en Mochila o Taquilla como repuesto.',
      },
      {
        id: 'dup_credit',
        label: `Cambiar por +${creditValue} ¤ en B`,
        hint: 'Consume esta pieza y abona el crédito al saldo del Andén 6.',
      },
    ],
  };
}

export function buildMaraCompletedDialogue(state: CampaignState): DialogueNode {
  const who =
    state.frequencyRecipient === 'teo'
      ? 'Teo se ha montado un hombre-del-tiempo casero con la marea'
      : 'Los Baliceros han puesto más bombillas que en la feria de abril';
  return {
    id: 'mara_post_complete',
    title: 'Mara · Radio del Andén 6',
    lines: [
      { speaker: 'Mara', text: `Bajamar cerrada y ${who}. Y mira qué sorpresa: acaba de saltar otra señal chunga en El Polígono de la Sal.` },
      { speaker: 'Nueve', text: 'Déjame adivinar: rotonda con fuente fea, un tío en chándal mandando y cero bajas pagadas.' },
    ],
  };
}

// ─── DIALOGUES: CHAPTER 3 & 4 — EL POLÍGONO DE LA SAL ───

export function buildMaraPoligonoOfferDialogue(): DialogueNode {
  return {
    id: 'mara_poligono_offer',
    title: 'Mara · «Tema Serio: El Hilo del Polígono»',
    lines: [
      {
        speaker: 'Mara',
        text: 'Rastreamos el spam de Bajamar hasta la Gestoría Central del Polígono de la Sal. Allí reina Don Rodrigo «El Moderador»: banea sindicatos con un taladro.',
      },
      {
        speaker: 'Teo',
        text: 'El muy fantasma aparcó su Opel Corsa rojo en medio de la rotonda inundada y tiene a treinta becarios minando Salcoins con la luz pinchada al alumbrado público.',
      },
      {
        speaker: 'Mara',
        text: 'Ábrele la guantera al Corsa para birlar la llave VIP (o corta la corriente en Subestación Este) y saca el Disco Duro de Nóminas de Gestoría. Forzamos un -20 % en Xavier y abrimos Nave 4.',
      },
    ],
    choices: [
      {
        id: 'poligono_accept',
        label: '«Voy a destapar ese hilo en +prv. Abre El Polígono.»',
        hint: 'Desbloquea Sector 03 en la Compuerta de Despliegue',
      },
      {
        id: 'poligono_defer',
        label: '«Luego me paso a hacer la pole al Corsa.»',
        hint: 'Dejar pendiente y seguir en el Andén 6',
      },
    ],
  };
}

export function buildMaraPoligonoReminderDialogue(state: CampaignState): DialogueNode {
  return {
    id: 'mara_poligono_reminder',
    title: 'Mara · Polígono de la Sal',
    lines: [
      {
        speaker: 'Mara',
        text: state.corsaGloveboxOpened
          ? 'Ya mangaste la llave del Corsa. Sube a Gestoría Central (desactiva láseres en Subestación Este o entra por puerta VIP) y trinca el Disco Duro de Nóminas.'
          : 'Sector 03 abierto. Pásate por el Opel Corsa de la rotonda al entrar y sube a Gestoría Central a por el Disco Duro de Nóminas.',
      },
      {
        speaker: 'Teo',
        text: 'Y si ves la Cafetera Nuclear en el salón VIP, ¡no la dejes! Llevo tres días bebiendo agua de fregona hervida.',
      },
    ],
  };
}

export function buildMaraPoligonoTurnInDialogue(): DialogueNode {
  return {
    id: 'mara_poligono_turnin',
    title: 'Mara · Auditoría de Nóminas (+prv)',
    lines: [
      {
        speaker: 'Mara',
        text: '¡ORO PURO! Según este Excel, Don Rodrigo cobraba ayudas para «refugios sostenibles» mientras pagaba a los becarios con chapas de Fanta y amenazas.',
      },
      {
        speaker: 'Teo',
        text: 'Le acabo de enseñar tus pruebas a Xavier y casi se caga encima: nos hace un -20 % vitalicio en TODA la tienda (+1.850 ¤ +1.050 EXP + 30 AP).',
      },
      {
        speaker: 'Mara',
        text: 'Falta cerrar su cuenta de administrador. Don Rodrigo se ha atrincherado en Nave 4. Compulsa el Modelo 303-Z en Gestoría si te va el morbo, banea al payaso ese y tráeme su Sello Oficial.',
      },
    ],
    choices: [
      {
        id: 'rodrigo_accept',
        label: '«Voy a darle permaban físico en Nave 4.»',
        hint: 'Activa Misión Final: «Baja Definitiva (Con Copia Sellada)»',
      },
    ],
  };
}

export function buildMaraRodrigoOfferDialogue(): DialogueNode {
  return {
    id: 'mara_rodrigo_offer',
    title: 'Mara · «Baja Definitiva (Con Copia Sellada)»',
    lines: [
      {
        speaker: 'Mara',
        text: 'Don Rodrigo está en la Sala de Juntas de Nave 4 al noreste. Si revientas los 2 racks de Salcoin del mapa, entra en pánico cripto y pierde escudo y escolta.',
      },
      {
        speaker: 'Teo',
        text: 'Mete balas AP [B]: lleva encima su Subfusil Rotomartillo FC-9, un Traje Ignífugo Nv.5 y el Sello Oficial. Si lo traes, Xavier nos abre el chiringuito VIP al -25 %.',
      },
    ],
  };
}

export function buildMaraRodrigoTurnInDialogue(): DialogueNode {
  return {
    id: 'mara_rodrigo_turnin',
    title: 'Mara · Baja Definitiva Compulsada',
    lines: [
      {
        speaker: 'Mara',
        text: 'Sello Oficial sobre la mesa. Acabo de colgar su esquela en el tablón de Puerto Junco con un meme de su Opel Corsa (+2.600 ¤ + 1.450 EXP + 40 AP).',
      },
      {
        speaker: 'Teo',
        text: 'Xavier ya vende al -25 % con el Rotomartillo y el Traje Nv.5. Y hemos colgado una pancarta de «MODS AL PARO · ZERO CHATARRA» en la entrada.',
      },
      {
        speaker: 'Nueve',
        text: '¿Y mis horas extra? Ah no, espera, que sigo oficialmente fiambre.',
      },
    ],
  };
}

export function buildMaraChapter4Dialogue(state: CampaignState): DialogueNode {
  return {
    id: 'mara_chapter4_done',
    title: 'Mara · Epílogo (06:00 en Andén 6)',
    lines: [
      {
        speaker: 'Mara',
        text: 'Por fin marca las 06:00 el reloj. Cero tormentas, cero moderadores con ínfulas y cero concejales cobrando peaje. Todos los sectores abiertos para que saquees como un rey.',
      },
      {
        speaker: 'Teo',
        text: state.coffeeMachineInstalled
          ? 'Minero escupiendo billetes, Estación Médica y Cafetera Nuclear echando humo verde. Somos literalmente la clase alta de la cloaca.'
          : 'Solo te falta robar la Cafetera Nuclear del salón VIP de Gestoría si quieres un espresso con sabor a Chernóbil.',
      },
    ],
  };
}

export function buildMaraJlabOfferDialogue(): DialogueNode {
  return {
    id: 'mara_jlab_offer',
    title: 'Mara · «El Núcleo de las 03:17» (Sector 04)',
    lines: [
      {
        speaker: 'Mara',
        text: 'Debajo de la Gestoría había una trampilla hacia Laboratorio J. Allí Sujeto-03:17 «Koko Tormenta» tiene secuestrado el tiempo a las 03:17 para no pagar impuestos diurnos.',
      },
      {
        speaker: 'Teo',
        text: 'Ojo: su reactor derrite patos crudos. Llévate Inyectores Antitormenta [6] o Traje Espacial, trinca la Tarjeta Roja en Servidores Oeste y apaga los dos pilones antes de entrar a por el tarado ese.',
      },
    ],
  };
}

export function buildMaraJlabReminderDialogue(state: CampaignState): DialogueNode {
  return {
    id: 'mara_jlab_reminder',
    title: 'Mara · Situación en Laboratorio J',
    lines: [
      {
        speaker: 'Mara',
        text: state.stormCoreDestroyed
          ? 'El reactor ya ha petado, ¡solo falta darle el billete de ida a Koko Tormenta!'
          : state.kokoBossDefeated
            ? 'Koko está criando malvas, pero su ordenador sigue minando tormenta. Apaga el Núcleo 03:17 en medio de la sala.'
            : 'Baja a Laboratorio J (Sector 04), roba la Tarjeta Roja en Servidores Oeste, apaga el Núcleo 03:17 y tumba a Koko Tormenta.',
      },
    ],
  };
}

export function buildMaraEndingDialogue(state: CampaignState): DialogueNode {
  return {
    id: 'mara_ending_epilogue',
    title: 'EPÍLOGO · AMANECER EN PUERTO JUNCO (06:00)',
    lines: [
      {
        speaker: 'Mara',
        text: '¡Núcleo 03:17 muerto y Caja Negra de Koko en nuestra mesa! Se acabó el chiringuito del apocalipsis (+4.500 ¤ + 2.400 EXP + Francotirador SV-98 desbloqueado).',
      },
      {
        speaker: 'Teo',
        text: 'Escucha fuera, Nueve… gaviotas reales, cero servidores gritando y por fin nos ha bajado el recibo de la luz. Tienes el Traje Tormenta Nv.6 y el SV-98 en Xavier.',
      },
      {
        speaker: 'Nueve',
        text: state.baseUpgrades?.miningLevel
          ? 'O sea que el Minero sigue escupiendo Bitcoins y ya no tengo que aguantar a más moderadores. Pon un café radiactivo doble, Teo.'
          : '¿Entonces puedo dormir hasta las doce sin que suene una alarma? Cuac glorioso.',
      },
    ],
  };
}

export function buildMaraLockedDialogue(): DialogueNode {
  return {
    id: 'mara_locked',
    title: 'Mara · Radio del Andén 6',
    lines: [
      {
        speaker: 'Mara',
        text: 'Antes de venir a llorar a la radio, ve al Patio de Bombas y tráeme el Registro de Compuerta 4.',
      },
      {
        speaker: 'Teo',
        text: 'Y si la palmas ahí fuera, intenta caer cerca de la salida para que no me dé pereza recogerte el cadáver.',
      },
    ],
  };
}

export function buildTeoDialogue(state: CampaignState): DialogueNode {
  if (state.optionalPartsSecured && !state.teoBenchUpgraded) {
    return {
      id: 'teo_parts_turnin',
      title: 'Teo · Taller del Andén 6',
      lines: [
        {
          speaker: 'Teo',
          text: '¡Hostia puta, mis repuestos buenos de Bajamar! Pensé que se los habría quedado algún concejal para hacerse un chalé.',
        },
        {
          speaker: 'Teo',
          text: 'Banco calibrado con amor y cinismo: reparaciones a mitad de precio y munición perforante fresca.',
        },
      ],
    };
  }
  if (state.teoBenchUpgraded) {
    return {
      id: 'teo_upgraded',
      title: 'Teo · Taller del Andén 6',
      lines: [
        {
          speaker: 'Teo',
          text:
            state.frequencyRecipient === 'teo'
              ? 'El taller va fino como una navaja y mi app casera te chiva la marea con precisión quirúrgica.'
              : 'Banco calibrado y listo: te arreglo la chatarra al 50 % sin hacer preguntas sobre de quién era la sangre.',
        },
      ],
    };
  }
    return {
    id: 'teo_idle',
    title: 'Teo · Taller del Andén 6',
    lines: [
      {
        speaker: 'Teo',
        text: state.bajamarUnlocked
          ? 'En el Anexo Este de Bajamar dejé mi caja de herramientas cara. Si me la traes te cobro la mitad en reparaciones y te dejo mirar mi álbum de bridas.'
          : 'Si quieres comprobar que no disparas como un stormtrooper, ahí detrás tienes las dianas de práctica.',
      },
    ],
  };
}

/** Idea 17: Reactive commentary from real player stats with anti-repetition cooldown. */
export function pickReactiveComment(
  stats: PlayerLifetimeStats,
  npc: 'mara' | 'teo'
): { id: string; text: string } | null {
  if (stats.raidsSinceComment < 1) return null;

  const candidates: Array<{ id: string; text: string }> = [];
  const topWeaponEntry = Object.entries(stats.weaponKills).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0];

  if (stats.lastOutcome === 'dead' && stats.lastDeathArea) {
    if (stats.lastDeathArea.toLowerCase().includes('canal')) {
      candidates.push({
        id: `death_canal_${npc}`,
        text:
          npc === 'mara'
            ? 'Otra vez ahogado haciendo el ridículo en el canal, Nueve. Eres un puto pato y aun así se te da mal el agua.'
            : 'Empapado otra vez en el canal. Te voy a cobrar el secador como equipamiento militar avanzado.',
      });
    } else {
      candidates.push({
        id: `death_area_${npc}`,
        text:
          npc === 'mara'
            ? `¿Te volvieron a acribillar en ${stats.lastDeathArea}? Como sigas muriendo ahí los guardias van a poner una placa con tu nombre.`
            : `¿${stats.lastDeathArea} otra vez? He reciclado tu esquela anterior cambiándole solo la fecha a boli.`,
      });
    }
  }

  if (topWeaponEntry && (topWeaponEntry[1] ?? 0) >= 2) {
    const [wKey, kills] = topWeaponEntry;
    if (wKey === 'gun_mp155') {
      candidates.push({
        id: `wp_shotgun_${npc}`,
        text:
          npc === 'teo'
            ? `¿Otra vez con la escopeta (${kills} bajas)? Dejas los pasillos con más boquetes que una obra del ayuntamiento.`
            : `Veo que dialogas con la patronal a cartuchazo limpio (${kills} bajas). Mano dura sindical de libro.`,
      });
    } else if (wKey === 'gun_m14') {
      candidates.push({
        id: `wp_m14_${npc}`,
        text:
          npc === 'mara'
            ? `Llevas ${kills} bajas con el M4. Ni una gota de sudor y los de RR. HH. ni saben quién les quitó la vida.`
            : `Con ese M4 (${kills} bajas) pareces un mercenario caro en vez de un falso autónomo en chanclas.`,
      });
    } else if (wKey === 'gun_ak47') {
      candidates.push({
        id: `wp_ak_${npc}`,
        text:
          npc === 'teo'
            ? `Ese AK lleva ya ${kills} muescas. Si llega a 20 le pedimos padrón municipal en la rotonda.`
            : `Ráfaga libre con el AK (${kills} bajas). Gastas más munición que un político prometiendo en campaña.`,
      });
    } else if (wKey === 'gun_rotomartillo') {
      candidates.push({
        id: `wp_roto_${npc}`,
        text:
          npc === 'teo'
            ? `Ese Rotomartillo (${kills} bajas) suena exactamente igual que mi vecino taladrando pared maestra a las ocho de la mañana.`
            : `Con el Rotomartillo (${kills} bajas) les dejas las actas notariales convertidas en confeti.`,
      });
    } else if (wKey === 'gun_glick') {
      candidates.push({
        id: `wp_glick_${npc}`,
        text:
          npc === 'teo'
            ? `¿${kills} bajas con la pistolita de plástico? O eres John Wick o los guardias están ciegos.`
            : `Limpiando el muelle a base de Remachadora (${kills} bajas). Barato, humillante y muy nuestro.`,
      });
    } else if (wKey === 'gun_aug') {
      candidates.push({
        id: `wp_aug_${npc}`,
        text:
          npc === 'mara'
            ? `El AUG-A3 ya suma ${kills} bajas. Qué finura, casi parece que tenemos presupuesto decente.`
            : `Cuando sacas ese AUG (${kills} bajas) hasta los cultistas de Koko se plantean buscar trabajo en un súper.`,
      });
    } else if (wKey === 'gun_sv98') {
      candidates.push({
        id: `wp_sv98_${npc}`,
        text:
          npc === 'teo'
            ? `Con ese cerrojo SV-98 (${kills} bajas) les vuelas el café de la mano desde el código postal anterior.`
            : `Un clic y otro concejal menos en la lista (${kills} bajas). El SV-98 es pura justicia poética.`,
      });
    }
  }

  if (stats.lastRouteTag === 'canal_swim') {
    candidates.push({
      id: `route_swim_${npc}`,
      text:
        npc === 'mara'
          ? 'Te colaste nadando entre basura flotante. Poco digno, pero mira tú qué efectivo.'
          : 'Deja de entrar chorreando aguas fecales encima de mi alfombra de herramientas.',
    });
  } else if (stats.lastRouteTag === 'window_break') {
    candidates.push({
      id: `route_window_${npc}`,
      text:
        npc === 'teo'
          ? 'Romper cristales ajenos mola mucho hasta que llega la derrama de comunidad del vidrio blindado.'
          : 'A pedrada limpia contra la ventana del archivo. Sutileza nivel cuñado en despedida de soltero.',
    });
  }

  const fresh = candidates.find((c) => c.id !== stats.lastCommentId);
  return fresh ?? null;
}

/** Idea 19: Chapter-based refuge routines in Andén 6 (essential quests remain accessible in all 3). */
export function getRefugeRoutine(profile: PlayerProfile): RefugeRoutineId {
  const step = (profile.chapter + profile.raidsCompleted) % 3;
  if (step === 0) return 'radio_watch';
  if (step === 1) return 'teo_nap';
  return 'platform_argument';
}

/** Idea 18: Teo's personal favor with ZERO material reward (story advances regardless). */
export function buildTeoPersonalFavorDialogue(
  state: CampaignState,
  reactive?: { id: string; text: string } | null
): DialogueNode {
  const ws = state.worldState;
  const introLines: DialogueLine[] = reactive ? [{ speaker: 'Teo', text: reactive.text }] : [];

  if (ws.teoPhotoStage === 'secured') {
    return {
      id: 'teo_photo_deliver',
      title: 'Teo · Favor personal (sin pago)',
      lines: [
        ...introLines,
        {
          speaker: 'Teo',
          text: '¿De verdad pillaste la foto? Creía que entre la humedad y los becarios la habrían usado de posavasos.',
        },
        {
          speaker: 'Nueve',
          text: 'Estaba boca abajo junto al pupitre, al lado de una taza con moho que ya tenía DNI propio.',
        },
        {
          speaker: 'Teo',
          text: 'Ya te avisé que por esto no hay pasta ni armas chulas —cero recompensa material, esto es rollo sentimental cutre—, pero la cuelgo aquí bajo la lámpara. Gracias, cabrón.',
        },
      ],
    };
  }

  if (ws.teoPhotoStage === 'accepted') {
    return {
      id: 'teo_photo_reminder',
      title: 'Teo · Favor personal pendiente',
      lines: [
        ...introLines,
        {
          speaker: 'Teo',
          text: 'Si subes a la cabina elevada de Bajamar y no te vuelan la cabeza, echa un ojo al pupitre por la foto vieja de la cuadrilla.',
        },
        {
          speaker: 'Teo',
          text: 'Sin prisa y sin pagarte un duro: lo de Mara manda.',
        },
      ],
    };
  }

  if (ws.teoPhotoStage === 'available') {
    return {
      id: 'teo_photo_offer',
      title: 'Teo · Un favor personal',
      lines: [
        ...introLines,
        {
          speaker: 'Teo',
          text: 'Oye, Nueve… esto no da ni experiencia, ni dinero, ni un triste tornillo. Cuando cerraron Bajamar me dejé una foto antigua de cuando éramos jóvenes y aún teníamos pelo.',
        },
        {
          speaker: 'Teo',
          text: 'No te voy a pagar nada porque estoy pelado, pero si pasas por la cabina elevada algún día, ¿la pillas?',
        },
      ],
      choices: [
        {
          id: 'accept_teo_photo',
          label: '«Venga, abuelo, si la veo te la traigo.»',
          hint: 'Favor personal opcional · sin recompensa material',
        },
        {
          id: 'defer_teo_photo',
          label: '«Si no paga fichas lo veo difícil, ya veremos.»',
          hint: 'Seguir sin compromiso',
        },
      ],
    };
  }

  return {
    id: 'teo_photo_done',
    title: 'Teo · Taller del Andén 6',
    lines: [
      ...introLines,
      {
        speaker: 'Teo',
        text: 'Mira qué maja queda la foto con la lámpara. Hasta disimula la mancha sospechosa de la pared.',
      },
    ],
  };
}

/** Idea 4: Lina escort dialogues (in Bajamar & in Andén 6). */
export function buildLinaRaidDialogue(deferredBefore: boolean): DialogueNode {
  return {
    id: 'lina_raid_escort',
    title: 'Lina · Superviviente en Bajamar',
    lines: deferredBefore
      ? [
          {
            speaker: 'Lina',
            text: 'Sigo aquí esnucada contra el muro. El tobillo sigue hecho mierda y mi arnés chirría como un carro del Carrefour… ¿me sacas hasta la Rampa de Inspección?',
          },
        ]
      : [
          {
            speaker: 'Lina',
            text: '¡Psst! ¿Eres del Andén 6? Soy Lina. Me torcí el tobillo huyendo de un guardia con complejo de sargento y no llego viva a la Rampa de Inspección.',
          },
          {
            speaker: 'Lina',
            text: 'Aviso sincero: ando despacio y mi arnés roñoso pega un chillido cada siete segundos avisando a medio puerto. ¿Me escoltas o me dejas aquí como cebo?',
          },
        ],
    choices: [
      {
        id: 'lina_accept',
        label: '«Ponte detrás de mí y calla el arnés lo que puedas. Vamos.»',
        hint: 'Inicia escolta · ritmo lento y ruido periódico cada 7 s',
      },
      {
        id: 'lina_defer',
        label: '«Quieta ahí, limpio a los pesados primero.»',
        hint: 'Aplazar · Lina se queda esperando aquí',
      },
      {
        id: 'lina_decline',
        label: '«Ni de coña voy paseando una bocina humana hoy.»',
        hint: 'Pasar de largo · se registra en el Andén 6',
      },
    ],
  };
}

export function buildLinaBunkerDialogue(): DialogueNode {
  return {
    id: 'lina_bunker',
    title: 'Lina · Rincón de Balizaje (Andén 6)',
    lines: [
      {
        speaker: 'Lina',
        text: 'El tobillo va fino y Teo me engrasó el arnés con aceite de oliva caducado. Huelo a fritanga, pero al menos no me dispara nadie.',
      },
      {
        speaker: 'Lina',
        text: 'Mil gracias por no dejarme tirada en Bajamar, Nueve. Aquí tienes alguien que no te va a robar vendas cuando te despistes.',
      },
    ],
  };
}

/** Idea 20: Braulio — secondary NPC who can leave after a clear warning & raid countdown. */
export function buildBraulioDialogue(state: CampaignState, hasFuseInBag: boolean): DialogueNode {
  const ws = state.worldState;

  if (ws.braulioStage === 'departed') {
    return buildBraulioFarewellNoteDialogue();
  }

  if (ws.braulioStage === 'helped') {
    return {
      id: 'braulio_helped',
      title: 'Braulio · Estación de Boyas (Andén 6)',
      lines: [
        {
          speaker: 'Braulio',
          text: 'Con ese fusible nuevo la antena tira hasta la costa y las extracciones salen un 25 % más rápido. Me quedo en este antro contigo.',
        },
        {
          speaker: 'Teo',
          text: 'Genial, ya somos dos viejos quejándose de la humedad mientras Nueve se juega el pellejo.',
        },
      ],
    };
  }

  if (hasFuseInBag) {
    return {
      id: 'braulio_deliver_fuse',
      title: 'Braulio · Entrega de fusible',
      lines: [
        {
          speaker: 'Braulio',
          text: '¿¡Ese es el fusible térmico de Bajamar?! Suelta eso aquí antes de que Teo lo funda intentando tostar un sándwich.',
        },
        {
          speaker: 'Braulio',
          text: 'Palabra cumplida, me quedo en el Andén 6. Y pongo el radar a acelerar todas tus extracciones un 25 %. De nada, crack.',
        },
      ],
    };
  }

  if (ws.braulioStage === 'warned') {
    return {
      id: 'braulio_warned',
      title: `Braulio · Aviso (${ws.braulioWarningRaidsRemaining} salidas restantes)`,
      lines: [
        {
          speaker: 'Braulio',
          text: `No es por meter presión ni ponerme dramático, pero si en ${ws.braulioWarningRaidsRemaining} incursión${ws.braulioWarningRaidsRemaining === 1 ? '' : 'es'} completada${ws.braulioWarningRaidsRemaining === 1 ? '' : 's'} no me traes un fusible térmico de Bajamar, cojo mis petates y me piro.`,
        },
        {
          speaker: 'Braulio',
          text: 'Tranqui: con el juego cerrado no corre reloj ni paridas raras. Solo cuentan salidas reales.',
        },
      ],
      choices: [
        { id: 'braulio_ok', label: '«Vale, te busco el fusible en Bajamar.»', hint: 'Mantener el aviso activo' },
        {
          id: 'braulio_let_go',
          label: '«Pira si quieres, ya aguanto yo a Teo solo.»',
          hint: 'Dejar que se marche ahora (deja nota; encargos principales intactos)',
        },
      ],
    };
  }

  return {
    id: 'braulio_first_warning',
    title: 'Braulio · Ultimátum dramático',
    lines: [
      {
        speaker: 'Braulio',
        text: 'Mira, Nueve, te lo suelto sin vaselina: mi repetidor se ha frito y aquí encerrado escuchando los pedos de Teo me estoy pudriendo vivo. Necesito un fusible térmico del muelle de Bajamar.',
      },
      {
        speaker: 'Braulio',
        text: 'Te doy 2 incursiones completadas de margen. Si no aparece, me cojo una barca y a vivir la vida al dique sur.',
      },
    ],
    choices: [
      {
        id: 'braulio_promise',
        label: '«Aguanta 2 salidas y te busco el dichoso fusible.»',
        hint: 'Activa cuenta atrás de 2 salidas completadas',
      },
      {
        id: 'braulio_defer',
        label: '«No prometo nada, pero ya veré.»',
        hint: 'Activa el aviso igualmente (2 salidas)',
      },
    ],
  };
}

export function buildBraulioFarewellNoteDialogue(): DialogueNode {
  return {
    id: 'braulio_farewell_note',
    title: 'Nota de despedida de Braulio',
    lines: [
      {
        speaker: 'Braulio',
        text: '«Nueve: se acabó la espera. Me he pillado un estudio con vistas al mar en el dique sur. Te dejo a Teo todo para ti. Besos en el pico. — Braulio.»',
      },
      {
        speaker: 'Teo',
        text: 'Se llevó hasta el papel higiénico de reserva, el muy cabrón. En fin, Mara y yo seguimos aquí llevando las misiones importantes.',
      },
    ],
  };
}
