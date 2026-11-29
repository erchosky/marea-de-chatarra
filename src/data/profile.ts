import type {
  ActiveRaidSnapshot,
  AmmoTypeId,
  ArmorEquip,
  BackpackId,
  BajamarConfigId,
  BlackMarketOffer,
  DifficultyId,
  LootItem,
  LootKind,
  PerkLevels,
  PlayerProfile,
  PrologueStage,
  QuestRecord,
  QuickbarBinding,
  RaidHistoryEntry,
  RaidRuleset,
  RaidSettlementReport,
  RadioLogEntry,
  SectorId,
  StarterKitId,
  TotemId,
  WeaponKey,
  WeaponModId,
} from '../game/types';
import { BACKPACK_CATALOG, TOTEM_CATALOG } from './buildSystem';
import { evaluateShowcaseMilestones } from './economySystem';
import {
  createCustomsKeycardItem,
  createEmergencyBackpack,
  iconForItemKind,
  makeLootItem,
  resolveCanonicalItemId,
  STARTER_KITS,
} from './catalog';
import {
  createDefaultCampaign,
  createDefaultChallengeRecords,
  createDefaultLifetimeStats,
  sanitizeCampaignState,
  sanitizeChallengeRecords,
  sanitizeLifetimeStats,
  syncCampaignJournal,
} from './campaign';
import { getGameDateKey, getGameWeekKey, getRulesetRecordKey } from './rulesets';
import type { StorageLike } from './settings';
import { ensureProfileQuests, settleQuestsOnExtraction } from '../game/quests';

export const CURRENT_SCHEMA_VERSION = 3;
export const STORAGE_KEY = 'marea_chatarra_profile_v3';
export const BACKUP_STORAGE_KEY = 'marea_chatarra_profile_v3_backup';
export const LEGACY_V2_STORAGE_KEY = 'duckov_web_profile_v2';

/** Isolated storage keys so demo and dev profiles NEVER overwrite the personal campaign! */
export const DEMO_STORAGE_KEY = 'marea_chatarra_demo_oos_v3';
export const DEV_PROFILE_PREFIX = 'marea_chatarra_dev_profile_';

export const SAFEBOX_CAPACITY = 4;
export const STASH_CAPACITY = 24;
export const MAX_RAID_HISTORY = 5;

const VALID_WEAPONS: readonly WeaponKey[] = [
  'gun_glick',
  'gun_ak47',
  'gun_mp155',
  'gun_m14',
  'gun_rotomartillo',
  'gun_aug',
  'gun_sv98',
];
const VALID_MODS: readonly WeaponModId[] = [
  'silencer',
  'holo_scope',
  'ext_mag',
  'compensator',
  'tac_stock',
  'heavy_barrel',
  'laser_grip',
  'thermal_optic',
];
const VALID_LOOT_KINDS: readonly LootKind[] = [
  'cash',
  'ammo',
  'ammo_ap',
  'ammo_inc',
  'ammo_hp',
  'medkit',
  'medkit_big',
  'bandage',
  'splint',
  'painkiller',
  'drink',
  'food',
  'grenade',
  'weapon',
  'armor',
  'helmet',
  'material',
  'valuable',
  'contraband',
  'quest',
  'keycard',
  'totem',
  'backpack_gear',
  'blueprint',
  'injector_heal',
  'injector_armor',
  'injector_stamina',
  'injector_storm',
];

export function getBackpackMaxSlots(profile: Pick<PlayerProfile, 'perks' | 'equippedBackpackId'>): number {
  const extra = BACKPACK_CATALOG[profile.equippedBackpackId ?? 'bp_courier']?.extraSlots ?? 0;
  return 12 + (profile.perks?.backpack ?? 0) * 4 + extra;
}

function sanitizeExtendedBuildFields(raw: Record<string, unknown>): {
  ammoType: AmmoTypeId;
  ammoReserves: { inc: number; hp: number };
  equippedTotems: TotemId[];
  ownedTotems: TotemId[];
  equippedBackpackId: BackpackId;
  ownedBackpackIds: BackpackId[];
  unlockedBlueprints: string[];
  blackMarketOffers?: BlackMarketOffer[];
  blackMarketRefreshKey?: string;
  showcaseMilestones: string[];
} {
  const validTotem = (v: unknown): v is TotemId =>
    typeof v === 'string' && Object.prototype.hasOwnProperty.call(TOTEM_CATALOG, v);
  const validBackpack = (v: unknown): v is BackpackId =>
    typeof v === 'string' && Object.prototype.hasOwnProperty.call(BACKPACK_CATALOG, v);

  const rawAmmoType = raw.ammoType;
  const ammoType: AmmoTypeId =
    rawAmmoType === 'ap' || rawAmmoType === 'inc' || rawAmmoType === 'hp' ? rawAmmoType : 'std';

  const resRaw = (raw.ammoReserves ?? {}) as { inc?: unknown; hp?: unknown };
  const ammoReserves = {
    inc: typeof resRaw.inc === 'number' && Number.isFinite(resRaw.inc) ? Math.max(0, Math.round(resRaw.inc)) : 0,
    hp: typeof resRaw.hp === 'number' && Number.isFinite(resRaw.hp) ? Math.max(0, Math.round(resRaw.hp)) : 0,
  };

  const ownedTotems = Array.isArray(raw.ownedTotems)
    ? Array.from(new Set(raw.ownedTotems.filter(validTotem)))
    : [];
  const equippedTotems = Array.isArray(raw.equippedTotems)
    ? Array.from(new Set(raw.equippedTotems.filter(validTotem))).slice(0, 2)
    : [];

  const equippedBackpackId: BackpackId = validBackpack(raw.equippedBackpackId)
    ? raw.equippedBackpackId
    : 'bp_courier';
  const ownedBackpackIds = Array.isArray(raw.ownedBackpackIds)
    ? Array.from(new Set(['bp_courier', ...raw.ownedBackpackIds.filter(validBackpack)] as BackpackId[]))
    : (['bp_courier'] as BackpackId[]);
  if (!ownedBackpackIds.includes(equippedBackpackId)) ownedBackpackIds.push(equippedBackpackId);

  const unlockedBlueprints = Array.isArray(raw.unlockedBlueprints)
    ? Array.from(new Set(raw.unlockedBlueprints.filter((b): b is string => typeof b === 'string')))
    : [];

  const showcaseMilestones = Array.isArray(raw.showcaseMilestones)
    ? Array.from(new Set(raw.showcaseMilestones.filter((m): m is string => typeof m === 'string')))
    : [];

  const blackMarketOffers = Array.isArray(raw.blackMarketOffers)
    ? (raw.blackMarketOffers as BlackMarketOffer[]).filter(
        (o) => o && typeof o.id === 'string' && typeof o.name === 'string' && typeof o.cashPrice === 'number'
      )
    : undefined;

  const blackMarketRefreshKey =
    typeof raw.blackMarketRefreshKey === 'string' ? raw.blackMarketRefreshKey : undefined;

  return {
    ammoType,
    ammoReserves,
    equippedTotems,
    ownedTotems,
    equippedBackpackId,
    ownedBackpackIds,
    unlockedBlueprints,
    blackMarketOffers,
    blackMarketRefreshKey,
    showcaseMilestones,
  };
}
const VALID_PROLOGUE_STAGES: readonly PrologueStage[] = [
  'signal',
  'pickup_radio',
  'gear_choice',
  'ready_to_deploy',
  'done',
];

/** Active storage key selector (personal vs isolated demo / dev / ?profile=<id> slot). */
let activeStorageKey: string = STORAGE_KEY;
let activeBackupKey: string = BACKUP_STORAGE_KEY;
let activeLegacyKey: string = LEGACY_V2_STORAGE_KEY;
let simulatedSaveFailureCount = 0;

function detectUrlIsolatedSlot(): string | null {
  try {
    if (typeof window === 'undefined' || !window.location?.search) return null;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('profile');
    if (!raw) return null;
    const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    return clean || null;
  } catch {
    return null;
  }
}

export function initProfileSlotFromUrl(): string | null {
  const slot = detectUrlIsolatedSlot();
  if (slot) {
    activeStorageKey = `${STORAGE_KEY}__${slot}`;
    activeBackupKey = `${BACKUP_STORAGE_KEY}__${slot}`;
    activeLegacyKey = `${LEGACY_V2_STORAGE_KEY}__${slot}`;
  }
  return slot;
}

initProfileSlotFromUrl();

export function setActiveProfileSlot(slot: 'personal' | 'demo' | 'dev_new' | 'dev_post_raid1' | 'dev_tape_ready'): void {
  if (slot === 'personal') {
    const urlSlot = detectUrlIsolatedSlot();
    if (urlSlot) {
      activeStorageKey = `${STORAGE_KEY}__${urlSlot}`;
      activeBackupKey = `${BACKUP_STORAGE_KEY}__${urlSlot}`;
      activeLegacyKey = `${LEGACY_V2_STORAGE_KEY}__${urlSlot}`;
      return;
    }
    activeStorageKey = STORAGE_KEY;
    activeBackupKey = BACKUP_STORAGE_KEY;
    activeLegacyKey = LEGACY_V2_STORAGE_KEY;
  } else if (slot === 'demo') {
    activeStorageKey = DEMO_STORAGE_KEY;
    activeBackupKey = `${DEMO_STORAGE_KEY}_backup`;
    activeLegacyKey = '';
  } else {
    activeStorageKey = `${DEV_PROFILE_PREFIX}${slot}`;
    activeBackupKey = `${DEV_PROFILE_PREFIX}${slot}_backup`;
    activeLegacyKey = '';
  }
}

export function getActiveStorageKeys(): { primary: string; backup: string; legacy: string } {
  return { primary: activeStorageKey, backup: activeBackupKey, legacy: activeLegacyKey };
}

export function getActiveProfileSlotName(): string {
  if (activeStorageKey === STORAGE_KEY) return 'Campaña personal';
  if (activeStorageKey.startsWith(`${STORAGE_KEY}__`)) {
    return `Perfil aislado (${activeStorageKey.slice(STORAGE_KEY.length + 2)})`;
  }
  if (activeStorageKey === DEMO_STORAGE_KEY) return 'Demo aislada · Fuera de servicio';
  return `Perfil dev (${activeStorageKey.replace(DEV_PROFILE_PREFIX, '')})`;
}

export function isIsolatedSlotActive(): boolean {
  return activeStorageKey !== STORAGE_KEY;
}

/** Dev tool helper (Polish #1 & #5): force the next N writes to fail without mutating storage. */
export function setSimulatedSaveFailures(count: number): void {
  simulatedSaveFailureCount = Math.max(0, Math.floor(count));
}

export function getSimulatedSaveFailures(): number {
  return simulatedSaveFailureCount;
}

export interface SaveSummary {
  chapterLabel: string;
  lastSafePoint: string;
  level: number;
  rubles: number;
  updatedAt: string | null;
  interruptedRaid: boolean;
  isLegacyMigration: boolean;
}

export type SaveInspectionResult =
  | { status: 'missing' }
  | {
      status: 'valid';
      profile: PlayerProfile;
      summary: SaveSummary;
      source: 'v3' | 'v2_legacy';
      needsMigration: boolean;
      hasInterruptedRaid: boolean;
      revision: number;
    }
  | {
      status: 'recoverable';
      backupProfile: PlayerProfile;
      summary: SaveSummary;
      primaryError: string;
      revision: number;
    }
  | {
      status: 'incompatible';
      reason: 'corrupted' | 'future_version';
      message: string;
      foundVersion?: number;
    }
  | {
      status: 'storage_unavailable';
      message: string;
    };

export interface SaveWriteResult {
  ok: boolean;
  revision?: number;
  updatedAt?: string;
  reason?: 'conflict' | 'storage_unavailable' | 'invalid';
  currentRevision?: number;
  message?: string;
}

export interface SaveExportEnvelope {
  format: 'marea_chatarra_save';
  formatVersion: number;
  exportedAt: string;
  profile: PlayerProfile;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isWeaponKey(v: unknown): v is WeaponKey {
  return typeof v === 'string' && (VALID_WEAPONS as readonly string[]).includes(v);
}

function isModId(v: unknown): v is WeaponModId {
  return typeof v === 'string' && (VALID_MODS as readonly string[]).includes(v);
}

function safeNum(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function safeInt(v: unknown, fallback: number, min: number, max: number): number {
  return Math.round(safeNum(v, fallback, min, max));
}

function cloneItems(items: LootItem[]): LootItem[] {
  return items.map((it) => ({ ...it }));
}

function defaultQuickbarBindings(): QuickbarBinding[] {
  return [
    { slot: 3, itemId: 'item_bandage', label: 'Venda estanca' },
    { slot: 4, itemId: 'item_medkit_s', label: 'Botiquín' },
    { slot: 5, itemId: 'item_drink_saline', label: 'Tónico / Ración' },
  ];
}

function sanitizeQuickbarBindings(raw: unknown): QuickbarBinding[] {
  const def = defaultQuickbarBindings();
  if (!Array.isArray(raw)) return def;
  const out: QuickbarBinding[] = [];
  for (const s of [3, 4, 5] as const) {
    const found = raw.find((x) => x && typeof x === 'object' && (x as QuickbarBinding).slot === s) as
      | Partial<QuickbarBinding>
      | undefined;
    const fb = def.find((d) => d.slot === s)!;
    out.push({
      slot: s,
      itemId: typeof found?.itemId === 'string' && found.itemId.length > 0 ? found.itemId : fb.itemId,
      label: typeof found?.label === 'string' && found.label.length > 0 ? found.label : fb.label,
    });
  }
  return out;
}

function sanitizeRaidHistory(raw: unknown): RaidHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: RaidHistoryEntry[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Partial<RaidHistoryEntry>;
    if (typeof e.raidId !== 'string' || !e.raidId || seen.has(e.raidId)) continue;
    seen.add(e.raidId);
    const outcome =
      e.outcome === 'extracted' || e.outcome === 'dead' || e.outcome === 'abandoned' || e.outcome === 'interrupted'
        ? e.outcome
        : 'extracted';
    out.push({
      raidId: e.raidId,
      sectorId:
        e.sectorId === 'jlab_tormenta'
          ? 'jlab_tormenta'
          : e.sectorId === 'poligono_sal'
            ? 'poligono_sal'
            : e.sectorId === 'aduana_bajamar'
              ? 'aduana_bajamar'
              : 'zona_cero',
      sectorName: typeof e.sectorName === 'string' ? e.sectorName : 'Patio de Bombas',
      timestamp: typeof e.timestamp === 'string' ? e.timestamp : new Date().toISOString(),
      outcome,
      durationSec: safeNum(e.durationSec, 0, 0, 86400),
      kills: safeInt(e.kills, 0, 0, 10000),
      cashDelta: safeInt(e.cashDelta, 0, -1e8, 1e8),
      summary: typeof e.summary === 'string' ? e.summary : '',
    });
    if (out.length >= MAX_RAID_HISTORY) break;
  }
  return out;
}

export function appendRaidHistoryEntry(profile: PlayerProfile, entry: RaidHistoryEntry): void {
  if (!Array.isArray(profile.raidHistory)) profile.raidHistory = [];
  // Deduplicate by raidId so reloading right after extracting never duplicates!
  if (profile.raidHistory.some((h) => h.raidId === entry.raidId)) return;
  profile.raidHistory.unshift(entry);
  if (profile.raidHistory.length > MAX_RAID_HISTORY) {
    profile.raidHistory = profile.raidHistory.slice(0, MAX_RAID_HISTORY);
  }
}

function sanitizeEquippedMods(raw: unknown): Partial<Record<WeaponKey, WeaponModId[]>> {
  const out: Partial<Record<WeaponKey, WeaponModId[]>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isWeaponKey(k) && Array.isArray(v)) {
      out[k] = Array.from(new Set(v.filter(isModId)));
    }
  }
  return out;
}

function sanitizeItems(raw: unknown, fallback: LootItem[], maxLen: number): LootItem[] {
  if (!Array.isArray(raw)) return cloneItems(fallback);
  const out: LootItem[] = [];
  const seen = new Set<string>();
  for (const it of raw) {
    if (!it || typeof it !== 'object') continue;
    const o = it as Partial<LootItem>;
    if (typeof o.uid !== 'string' || seen.has(o.uid)) continue;
    if (typeof o.kind !== 'string' || !(VALID_LOOT_KINDS as readonly string[]).includes(o.kind)) continue;
    if (o.kind === 'weapon' && !isWeaponKey(o.weaponKey)) continue;
    seen.add(o.uid);
    const id = safeInt(o.id, 0, 0, 1e7);
    const itemId =
      typeof o.itemId === 'string' && o.itemId.length > 0
        ? o.itemId
        : resolveCanonicalItemId(o.kind, id, o.weaponKey);
    out.push({
      uid: o.uid,
      itemId,
      id,
      name: typeof o.name === 'string' ? o.name : 'Objeto recuperado',
      description: typeof o.description === 'string' ? o.description : '',
      icon: iconForItemKind(o.kind, o.weaponKey, id, itemId),
      value: safeInt(o.value, 0, 0, 1e7),
      weight: safeNum(o.weight, 0.1, 0, 100),
      quality: safeInt(o.quality, 1, 0, 9),
      kind: o.kind,
      amount: safeInt(o.amount, 1, 1, 1e6),
      weaponKey: o.weaponKey,
      armorRating: typeof o.armorRating === 'number' ? o.armorRating : undefined,
      durability: typeof o.durability === 'number' ? o.durability : undefined,
      stormProtection: typeof o.stormProtection === 'number' ? o.stormProtection : undefined,
      totemId: typeof o.totemId === 'string' ? o.totemId : undefined,
      backpackId: typeof o.backpackId === 'string' ? o.backpackId : undefined,
      blueprintId: typeof o.blueprintId === 'string' ? o.blueprintId : undefined,
      foundInRaid: o.foundInRaid === true,
      isQuestItem: o.isQuestItem === true || itemId === 'item_logbook_gate4' || o.kind === 'quest',
      questKey: typeof o.questKey === 'string' ? o.questKey : undefined,
      pinned: o.pinned === true,
    });
    if (out.length >= maxLen) break;
  }
  return out;
}

function sanitizeArmor(raw: unknown, slot: 'body' | 'head'): ArmorEquip | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Partial<ArmorEquip>;
  if (a.slot !== slot || typeof a.name !== 'string') return null;
  const maxDurability = safeNum(a.maxDurability, 0, 1, 1000);
  const id = safeInt(a.id, slot === 'body' ? 33 : 43, 0, 1e7);
  return {
    id,
    itemId: typeof a.itemId === 'string' ? a.itemId : resolveCanonicalItemId(slot === 'body' ? 'armor' : 'helmet', id),
    name: a.name,
    icon: iconForItemKind(slot === 'body' ? 'armor' : 'helmet', undefined, id),
    slot,
    armorRating: safeNum(a.armorRating, 1, 0, 10),
    durability: safeNum(a.durability, maxDurability, 0, maxDurability),
    maxDurability,
    price: safeInt(a.price, 0, 0, 1e7),
    stormProtection: typeof a.stormProtection === 'number' ? safeNum(a.stormProtection, 0, 0, 1) : undefined,
  };
}

function sanitizeQuestStates(raw: unknown): Record<string, QuestRecord> {
  const out: Record<string, QuestRecord> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const r = v as Partial<QuestRecord>;
    const status =
      r.status === 'active' || r.status === 'completed_unclaimed' || r.status === 'claimed'
        ? r.status
        : 'active';
    const target = safeInt(r.target, 1, 1, 1000);
    out[k] = {
      id: typeof r.id === 'string' ? r.id : k,
      status,
      progress: safeInt(r.progress, 0, 0, target),
      target,
      completedAt: typeof r.completedAt === 'string' ? r.completedAt : undefined,
      claimedAt: typeof r.claimedAt === 'string' ? r.claimedAt : undefined,
      attemptId: typeof r.attemptId === 'string' ? r.attemptId : undefined,
      bonusFailed: r.bonusFailed === true,
      routeUsed: typeof r.routeUsed === 'string' ? r.routeUsed : undefined,
    };
  }
  return out;
}

function sanitizeRadioLog(raw: unknown): RadioLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: RadioLogEntry[] = [];
  for (const e of raw) {
    if (!e || typeof e !== 'object') continue;
    const r = e as Partial<RadioLogEntry>;
    if (typeof r.id !== 'string' || typeof r.text !== 'string') continue;
    out.push({
      id: r.id,
      sender: typeof r.sender === 'string' ? r.sender : 'RADIO',
      role: typeof r.role === 'string' ? r.role : 'Canal 03:17',
      text: r.text,
      timestamp: typeof r.timestamp === 'string' ? r.timestamp : new Date().toISOString(),
    });
    if (out.length >= 40) break;
  }
  return out;
}

function sanitizeActiveRaid(raw: unknown, fallbackProfile: PlayerProfile): ActiveRaidSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ActiveRaidSnapshot>;
  if (typeof r.raidId !== 'string' || !r.raidId) return null;
  const baseOwned = Array.isArray(r.baseOwnedWeapons)
    ? Array.from(new Set(r.baseOwnedWeapons.filter(isWeaponKey)))
    : [...fallbackProfile.ownedWeapons];
  const slotsRaw = Array.isArray(r.baseEquippedSlots) ? r.baseEquippedSlots : fallbackProfile.equippedSlots;
  const baseEquippedSlots: [WeaponKey, WeaponKey] = [
    isWeaponKey(slotsRaw[0]) ? slotsRaw[0] : fallbackProfile.equippedSlots[0],
    isWeaponKey(slotsRaw[1]) ? slotsRaw[1] : fallbackProfile.equippedSlots[1],
  ];
  return {
    raidId: r.raidId,
    startedAt: typeof r.startedAt === 'string' ? r.startedAt : new Date().toISOString(),
    sectorId:
      r.sectorId === 'jlab_tormenta'
        ? 'jlab_tormenta'
        : r.sectorId === 'poligono_sal'
          ? 'poligono_sal'
          : r.sectorId === 'aduana_bajamar'
            ? 'aduana_bajamar'
            : 'zona_cero',
    sectorName: typeof r.sectorName === 'string' ? r.sectorName : 'Patio de Bombas',
    bajamarConfig: r.bajamarConfig === 'hoist_maintenance' ? 'hoist_maintenance' : 'normal',
    baseRubles: safeInt(r.baseRubles, fallbackProfile.rubles, 0, 1e9),
    baseOwnedWeapons: baseOwned.length > 0 ? baseOwned : [...fallbackProfile.ownedWeapons],
    baseEquippedSlots,
    baseBodyArmor: 'baseBodyArmor' in r ? sanitizeArmor(r.baseBodyArmor, 'body') : fallbackProfile.bodyArmor,
    baseHeadArmor: 'baseHeadArmor' in r ? sanitizeArmor(r.baseHeadArmor, 'head') : fallbackProfile.headArmor,
    baseApAmmoRounds: safeInt(r.baseApAmmoRounds, fallbackProfile.apAmmoRounds, 0, 1e5),
    safeBox: sanitizeItems(r.safeBox, fallbackProfile.safeBox, SAFEBOX_CAPACITY),
    broughtBackpackUids: Array.isArray(r.broughtBackpackUids)
      ? r.broughtBackpackUids.filter((u): u is string => typeof u === 'string')
      : [],
    settled: r.settled === true,
    isChallengeRun: r.isChallengeRun === true,
    ruleset: r.ruleset,
  };
}

export function computeLevelFromExp(totalExp: number): number {
  return Math.max(1, Math.floor(1 + Math.sqrt(Math.max(0, totalExp) / 350)));
}

export function getBackpackCapacity(profile: PlayerProfile): number {
  const extra = BACKPACK_CATALOG[profile.equippedBackpackId ?? 'bp_courier']?.extraSlots ?? 0;
  return 12 + profile.perks.backpack * 4 + extra;
}

export function createNewGameProfile(nowIso: string = new Date().toISOString()): PlayerProfile {
  const profile: PlayerProfile = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    revision: 1,
    updatedAt: nowIso,
    chapter: 1,
    lastSafePoint: 'Prólogo · Señal 03:17',
    prologueStage: 'signal',
    prologueCompleted: false,
    hasServiceRadio: false,
    starterKitGranted: false,
    gate4TapePlayed: false,
    tutorialFlags: {},
    radioLog: [],
    rubles: 1200,
    totalExp: 0,
    level: 1,
    raidsCompleted: 0,
    raidsAttempted: 0,
    totalKills: 0,
    bossKills: 0,
    ownedWeapons: ['gun_glick'],
    equippedSlots: ['gun_glick', 'gun_glick'],
    ownedMods: [],
    equippedMods: {},
    bodyArmor: null,
    headArmor: null,
    apAmmoRounds: 10,
    ammoType: 'std',
    ammoReserves: { inc: 0, hp: 0 },
    equippedTotems: [],
    ownedTotems: [],
    equippedBackpackId: 'bp_courier',
    ownedBackpackIds: ['bp_courier'],
    unlockedBlueprints: [],
    showcaseMilestones: [],
    backpack: [],
    safeBox: [
      makeLootItem('medkit', {
        itemId: 'item_medkit_s',
        id: 17,
        name: 'Botiquín de andén',
        description: 'Guardado en tu Caja Segura: nunca se pierde al caer.',
        value: 210,
        weight: 0.35,
        quality: 2,
      }),
    ],
    stash: [
      makeLootItem('material', {
        itemId: 'item_mat_bolts',
        id: 362,
        name: 'Pernos de bronce',
        description: 'Material base para fabricar en el taller de Teo.',
        value: 160,
        weight: 0.4,
        quality: 2,
      }),
      makeLootItem('material', {
        itemId: 'item_mat_bolts',
        id: 362,
        name: 'Pernos de bronce',
        description: 'Material base para fabricar en el taller de Teo.',
        value: 160,
        weight: 0.4,
        quality: 2,
      }),
      makeLootItem('bandage', {
        itemId: 'item_bandage',
        id: 10,
        name: 'Venda estanca',
        description: 'Detiene hemorragias y cura +14 HP.',
        value: 80,
        weight: 0.15,
        quality: 1,
      }),
    ],
    perks: {
      vitality: 0,
      reload: 0,
      stamina: 0,
      firepower: 0,
      backpack: 0,
    },
    claimedQuests: [],
    questStates: {},
    contractCounter: 0,
    activeContractId: null,
    activeRaid: null,
    campaign: createDefaultCampaign(0),
    stats: createDefaultLifetimeStats(),
    challenges: createDefaultChallengeRecords(),
    raidHistory: [],
    quickbarBindings: defaultQuickbarBindings(),
  };
  ensureProfileQuests(profile);
  return profile;
}

/**
 * Isolated Demo Profile (Section 7):
 * Starts in Andén 6 with the tape already delivered and «Fuera de servicio» available!
 */
export function createDemoOutOfServiceProfile(nowIso: string = new Date().toISOString()): PlayerProfile {
  const profile = createNewGameProfile(nowIso);
  applySkipPrologue(profile, 'service_route');
  profile.chapter = 2;
  profile.rubles = 2650;
  profile.totalExp = 1250;
  profile.level = computeLevelFromExp(profile.totalExp);
  profile.raidsCompleted = 2;
  profile.raidsAttempted = 2;
  profile.apAmmoRounds = 30;
  profile.ownedWeapons = ['gun_glick', 'gun_ak47', 'gun_mp155'];
  profile.equippedSlots = ['gun_ak47', 'gun_glick'];
  profile.ownedMods = ['silencer'];
  profile.equippedMods = { gun_ak47: ['silencer'] };
  profile.headArmor = {
    id: 43,
    itemId: 'helmet_puerto_lv2',
    name: 'Casco Portuario Nv. 2',
    icon: iconForItemKind('helmet', undefined, 43),
    slot: 'head',
    armorRating: 2,
    durability: 50,
    maxDurability: 50,
    price: 960,
  };
  profile.stash.push(
    createCustomsKeycardItem(false),
    makeLootItem('ammo', {
      itemId: 'item_ammo_std',
      id: 9001,
      name: 'Munición de servicio (×40)',
      description: 'Cartuchos de reserva para tus armas.',
      value: 160,
      weight: 0.4,
      quality: 2,
      amount: 40,
    }),
    makeLootItem('valuable', {
      itemId: 'item_val_chrono',
      id: 536,
      name: 'Cronómetro de turno',
      description: 'Reloj detenido a las 03:17.',
      value: 740,
      weight: 0.2,
      quality: 3,
      pinned: true,
    })
  );
  profile.lastSafePoint = 'Demo · Andén 6 (Fuera de servicio disponible)';
  profile.gate4TapePlayed = true;
  profile.claimedQuests = ['ch1_gate4_log'];
  profile.campaign = createDefaultCampaign(2);
  profile.campaign.l2Stage = 'completed';
  profile.campaign.bajamarUnlocked = true;
  profile.campaign.l2RewardClaimed = true;
  profile.campaign.oosStage = 'available';
  profile.campaign.selectedSector = 'aduana_bajamar';
  profile.campaign.nextBajamarConfig = 'normal';
  syncCampaignJournal(profile.campaign);
  ensureProfileQuests(profile);
  return profile;
}

/** Dev Test Presets (Polish #56) */
export function createDevPresetProfile(
  preset: 'dev_new' | 'dev_post_raid1' | 'dev_tape_ready'
): PlayerProfile {
  const now = new Date().toISOString();
  if (preset === 'dev_new') {
    return createNewGameProfile(now);
  }
  if (preset === 'dev_post_raid1') {
    const p = createNewGameProfile(now);
    applySkipPrologue(p, 'service_route');
    p.raidsCompleted = 1;
    p.raidsAttempted = 1;
    p.rubles = 1850;
    p.totalExp = 600;
    p.level = computeLevelFromExp(p.totalExp);
    p.lastSafePoint = 'Dev · Post-Extracción 1 (Mara ofrece Bajamar)';
    p.campaign.l2Stage = 'available';
    syncCampaignJournal(p.campaign);
    return p;
  }
  return createDemoOutOfServiceProfile(now);
}

export function applyStarterKitOnce(profile: PlayerProfile, kitId: StarterKitId = 'service_route'): boolean {
  if (profile.starterKitGranted) return false;
  const kit = STARTER_KITS[kitId] ?? STARTER_KITS.service_route;
  profile.starterKitGranted = true;
  profile.chosenStarterKit = kit.id;
  for (const w of kit.weapons) {
    if (!profile.ownedWeapons.includes(w)) profile.ownedWeapons.push(w);
  }
  profile.equippedSlots = [kit.weapons[0], kit.weapons[1]];
  if (!profile.bodyArmor) {
    profile.bodyArmor = {
      id: 33,
      itemId: 'armor_lona_lv2',
      name: 'Chaleco de Lona Nv. 2',
      icon: iconForItemKind('armor', undefined, 33),
      slot: 'body',
      armorRating: 2,
      durability: 60,
      maxDurability: 60,
      price: 740,
    };
  }
  profile.backpack = kit.makeBackpack();
  return true;
}

export function applySkipPrologue(profile: PlayerProfile, kitId: StarterKitId = 'service_route'): void {
  profile.hasServiceRadio = true;
  applyStarterKitOnce(profile, kitId);
  profile.prologueStage = 'done';
  profile.prologueCompleted = true;
  profile.lastSafePoint = 'Cap. 1 · Andén 6';
  ensureProfileQuests(profile);
}

export function validateProfile(profile: unknown): profile is PlayerProfile {
  if (!profile || typeof profile !== 'object') return false;
  const p = profile as Partial<PlayerProfile>;
  if (typeof p.schemaVersion !== 'number' || p.schemaVersion !== CURRENT_SCHEMA_VERSION) return false;
  if (typeof p.rubles !== 'number' || !Number.isFinite(p.rubles) || p.rubles < 0) return false;
  if (typeof p.totalExp !== 'number' || !Number.isFinite(p.totalExp) || p.totalExp < 0) return false;
  if (!Array.isArray(p.ownedWeapons) || p.ownedWeapons.length === 0) return false;
  if (!Array.isArray(p.equippedSlots) || p.equippedSlots.length !== 2) return false;
  if (!Array.isArray(p.backpack) || !Array.isArray(p.safeBox) || !Array.isArray(p.stash)) return false;
  if (!p.perks || typeof p.perks !== 'object') return false;
  if (!p.questStates || typeof p.questStates !== 'object') return false;
  if (!p.campaign || typeof p.campaign !== 'object') return false;
  return true;
}

export function buildSaveSummary(profile: PlayerProfile, isLegacyMigration = false): SaveSummary {
  const chapterLabel =
    !profile.prologueCompleted && profile.prologueStage !== 'done'
      ? 'Prólogo'
      : `Capítulo ${profile.chapter}`;
  return {
    chapterLabel,
    lastSafePoint: profile.lastSafePoint || (profile.prologueCompleted ? 'Andén 6' : 'Prólogo · Andén 6'),
    level: profile.level,
    rubles: profile.rubles,
    updatedAt: profile.updatedAt || null,
    interruptedRaid: Boolean(profile.activeRaid && !profile.activeRaid.settled),
    isLegacyMigration,
  };
}

function parseV3Object(parsed: Record<string, unknown>):
  | { ok: true; profile: PlayerProfile }
  | { ok: false; reason: 'corrupted' | 'future_version'; message: string; foundVersion?: number } {
  const ver = parsed.schemaVersion;
  if (typeof ver !== 'number' || !Number.isFinite(ver)) {
    return { ok: false, reason: 'corrupted', message: 'El archivo de guardado no tiene versión válida.' };
  }
  if (ver > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: 'future_version',
      foundVersion: ver,
      message: `El guardado pertenece a una versión futura (v${ver}) no compatible con esta versión (v${CURRENT_SCHEMA_VERSION}).`,
    };
  }
  if (typeof parsed.rubles !== 'number' || !Array.isArray(parsed.ownedWeapons)) {
    return { ok: false, reason: 'corrupted', message: 'Faltan campos obligatorios en el perfil guardado.' };
  }

  const def = createNewGameProfile();
  const owned = Array.from(new Set(parsed.ownedWeapons.filter(isWeaponKey)));
  const slotsRaw = Array.isArray(parsed.equippedSlots) ? parsed.equippedSlots : [];
  const equippedSlots: [WeaponKey, WeaponKey] = [
    isWeaponKey(slotsRaw[0]) ? slotsRaw[0] : 'gun_glick',
    isWeaponKey(slotsRaw[1]) ? slotsRaw[1] : owned[1] ?? 'gun_glick',
  ];
  for (const k of equippedSlots) {
    if (!owned.includes(k)) owned.push(k);
  }
  if (owned.length === 0) owned.push('gun_glick');

  const perksRaw = (parsed.perks ?? {}) as Partial<PerkLevels>;
  const perks: PerkLevels = {
    vitality: safeInt(perksRaw.vitality, 0, 0, 3),
    reload: safeInt(perksRaw.reload, 0, 0, 3),
    stamina: safeInt(perksRaw.stamina, 0, 0, 3),
    firepower: safeInt(perksRaw.firepower, 0, 0, 3),
    backpack: safeInt(perksRaw.backpack, 0, 0, 2),
  };
  const extBuild = sanitizeExtendedBuildFields(parsed);
  const maxBackpackSlots =
    12 + perks.backpack * 4 + (BACKPACK_CATALOG[extBuild.equippedBackpackId]?.extraSlots ?? 0);

  const totalExp = safeInt(parsed.totalExp, 0, 0, 1e9);
  const raidsCompleted = safeInt(parsed.raidsCompleted, 0, 0, 1e7);
  const prologueStage: PrologueStage =
    typeof parsed.prologueStage === 'string' &&
    (VALID_PROLOGUE_STAGES as readonly string[]).includes(parsed.prologueStage)
      ? (parsed.prologueStage as PrologueStage)
      : 'done';

  const profile: PlayerProfile = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    revision: safeInt(parsed.revision, 1, 1, 1e9),
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    lastModifiedByTab: typeof parsed.lastModifiedByTab === 'string' ? parsed.lastModifiedByTab : undefined,
    chapter: safeInt(parsed.chapter, 1, 1, 10),
    lastSafePoint: typeof parsed.lastSafePoint === 'string' ? parsed.lastSafePoint : 'Andén 6',
    prologueStage,
    prologueCompleted: parsed.prologueCompleted === true || prologueStage === 'done',
    hasServiceRadio: parsed.hasServiceRadio === true || prologueStage === 'done',
    starterKitGranted: parsed.starterKitGranted === true,
    chosenStarterKit:
      parsed.chosenStarterKit === 'courier_light' || parsed.chosenStarterKit === 'service_route'
        ? parsed.chosenStarterKit
        : undefined,
    gate4TapePlayed: parsed.gate4TapePlayed === true,
    tutorialFlags:
      parsed.tutorialFlags && typeof parsed.tutorialFlags === 'object'
        ? Object.fromEntries(
            Object.entries(parsed.tutorialFlags as Record<string, unknown>).filter(
              ([, v]) => typeof v === 'boolean'
            ) as [string, boolean][]
          )
        : {},
    radioLog: sanitizeRadioLog(parsed.radioLog),
    rubles: safeInt(parsed.rubles, def.rubles, 0, 1e9),
    totalExp,
    level: computeLevelFromExp(totalExp),
    raidsCompleted,
    raidsAttempted: safeInt(parsed.raidsAttempted, 0, 0, 1e7),
    totalKills: safeInt(parsed.totalKills, 0, 0, 1e9),
    bossKills: safeInt(parsed.bossKills, 0, 0, 1e7),
    ownedWeapons: owned,
    equippedSlots,
    ownedMods: Array.isArray(parsed.ownedMods)
      ? Array.from(new Set(parsed.ownedMods.filter(isModId)))
      : [],
    equippedMods: sanitizeEquippedMods(parsed.equippedMods),
    bodyArmor: 'bodyArmor' in parsed ? sanitizeArmor(parsed.bodyArmor, 'body') : null,
    headArmor: 'headArmor' in parsed ? sanitizeArmor(parsed.headArmor, 'head') : null,
    apAmmoRounds: safeInt(parsed.apAmmoRounds, 10, 0, 1e5),
    ...extBuild,
    backpack: sanitizeItems(parsed.backpack, [], maxBackpackSlots),
    safeBox: sanitizeItems(parsed.safeBox, def.safeBox, SAFEBOX_CAPACITY),
    stash: sanitizeItems(parsed.stash, def.stash, STASH_CAPACITY),
    perks,
    claimedQuests: Array.isArray(parsed.claimedQuests)
      ? parsed.claimedQuests.filter((q): q is string => typeof q === 'string')
      : [],
    questStates: sanitizeQuestStates(parsed.questStates),
    contractCounter: safeInt(parsed.contractCounter, 0, 0, 1e6),
    activeContractId: typeof parsed.activeContractId === 'string' ? parsed.activeContractId : null,
    activeRaid: null,
    campaign: sanitizeCampaignState(parsed.campaign, raidsCompleted),
    stats: sanitizeLifetimeStats(parsed.stats),
    challenges: sanitizeChallengeRecords(parsed.challenges),
    raidHistory: sanitizeRaidHistory(parsed.raidHistory),
    quickbarBindings: sanitizeQuickbarBindings(parsed.quickbarBindings),
  };

  profile.activeRaid = sanitizeActiveRaid(parsed.activeRaid, profile);
  ensureProfileQuests(profile);
  neutralizeUntrustedStrings(profile);
  return { ok: true, profile };
}

/** Cheap mirror of parseV3Object's only rejection rules (version, rubles, ownedWeapons). */
function isLoadableV3Shape(parsed: Record<string, unknown>): boolean {
  const ver = parsed.schemaVersion;
  return (
    typeof ver === 'number' &&
    Number.isFinite(ver) &&
    ver <= CURRENT_SCHEMA_VERSION &&
    typeof parsed.rubles === 'number' &&
    Array.isArray(parsed.ownedWeapons)
  );
}

const HTML_SIGNIFICANT_CHARS = /[<>"'`]/g;
const HTML_SAFE_LOOKALIKES: Record<string, string> = {
  '<': '‹',
  '>': '›',
  '"': '”',
  "'": '’',
  '`': 'ʼ',
};
/** Fields rebuilt by game code from trusted tables (e.g. SVG data-URI icons that legitimately contain quotes). */
const TRUSTED_DERIVED_KEYS = new Set(['icon']);

/**
 * Saves come from localStorage or from files players share, and many of their strings end up in
 * `innerHTML` templates (radio log, raid history, item names, import preview). Swap HTML-significant
 * characters for look-alikes so a crafted save can never inject markup or break out of an attribute.
 */
function neutralizeUntrustedStrings(node: unknown, depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 12) return;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      const v = node[i];
      if (typeof v === 'string') node[i] = v.replace(HTML_SIGNIFICANT_CHARS, (c) => HTML_SAFE_LOOKALIKES[c]);
      else neutralizeUntrustedStrings(v, depth + 1);
    }
    return;
  }
  const obj = node as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (TRUSTED_DERIVED_KEYS.has(key)) continue;
    const v = obj[key];
    if (typeof v === 'string') obj[key] = v.replace(HTML_SIGNIFICANT_CHARS, (c) => HTML_SAFE_LOOKALIKES[c]);
    else neutralizeUntrustedStrings(v, depth + 1);
  }
}

export function migrateLegacyV2Profile(parsed: Record<string, unknown>): PlayerProfile | null {
  if (!parsed || typeof parsed !== 'object') return null;
  if (typeof parsed.rubles !== 'number' && !Array.isArray(parsed.backpack) && !Array.isArray(parsed.ownedWeapons)) {
    return null;
  }

  const def = createNewGameProfile('');
  const owned = Array.isArray(parsed.ownedWeapons)
    ? Array.from(new Set(parsed.ownedWeapons.filter(isWeaponKey)))
    : [];
  const slotsRaw = Array.isArray(parsed.equippedSlots) ? parsed.equippedSlots : [];
  const slot0: WeaponKey = isWeaponKey(slotsRaw[0]) ? slotsRaw[0] : 'gun_glick';
  // A missing second slot used to default to — and therefore grant — an AK-47. Fall back to a weapon the
  // player already owned, or the Glick (new games also start with Glick/Glick).
  const slot1: WeaponKey = isWeaponKey(slotsRaw[1])
    ? slotsRaw[1]
    : owned.find((k) => k !== slot0) ?? 'gun_glick';
  const equippedSlots: [WeaponKey, WeaponKey] = [slot0, slot1];
  for (const k of ['gun_glick' as WeaponKey, ...equippedSlots]) {
    if (!owned.includes(k)) owned.push(k);
  }

  const perksRaw = (parsed.perks ?? {}) as Partial<PerkLevels>;
  const perks: PerkLevels = {
    vitality: safeInt(perksRaw.vitality, 0, 0, 3),
    reload: safeInt(perksRaw.reload, 0, 0, 3),
    stamina: safeInt(perksRaw.stamina, 0, 0, 3),
    firepower: safeInt(perksRaw.firepower, 0, 0, 3),
    backpack: safeInt(perksRaw.backpack, 0, 0, 2),
  };
  const legacyClaimed = Array.isArray(parsed.claimedQuests)
    ? parsed.claimedQuests.filter((q): q is string => typeof q === 'string')
    : [];
  const mappedClaimed: string[] = [];
  if (legacyClaimed.includes('q-kills')) mappedClaimed.push('ch1_patrol_clearance');
  if (legacyClaimed.includes('q-boss')) mappedClaimed.push('ch1_boss_sal');

  const totalExp = safeInt(parsed.totalExp, 0, 0, 1e9);
  const raidsCompleted = safeInt(parsed.raidsCompleted, 0, 0, 1e7);
  const backpack = sanitizeItems(parsed.backpack, STARTER_KITS.service_route.makeBackpack(), 12 + perks.backpack * 4);
  const safeBox = sanitizeItems(parsed.safeBox, def.safeBox, SAFEBOX_CAPACITY);
  const stash = sanitizeItems(parsed.stash, def.stash, STASH_CAPACITY);

  const profile: PlayerProfile = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    revision: 1,
    updatedAt: '',
    chapter: 1,
    lastSafePoint: 'Andén 6 (Migrado de v2)',
    prologueStage: 'done',
    prologueCompleted: true,
    hasServiceRadio: true,
    starterKitGranted: true,
    chosenStarterKit: 'service_route',
    gate4TapePlayed: false,
    tutorialFlags: {},
    radioLog: [],
    rubles: safeInt(parsed.rubles, 1200, 0, 1e9),
    totalExp,
    level: computeLevelFromExp(totalExp),
    raidsCompleted,
    raidsAttempted: safeInt(parsed.raidsAttempted, 0, 0, 1e7),
    totalKills: safeInt(parsed.totalKills, 0, 0, 1e9),
    bossKills: safeInt(parsed.bossKills, 0, 0, 1e7),
    ownedWeapons: owned,
    equippedSlots,
    ownedMods: Array.isArray(parsed.ownedMods)
      ? Array.from(new Set(parsed.ownedMods.filter(isModId)))
      : [],
    equippedMods: sanitizeEquippedMods(parsed.equippedMods),
    bodyArmor: 'bodyArmor' in parsed ? sanitizeArmor(parsed.bodyArmor, 'body') : null,
    headArmor: 'headArmor' in parsed ? sanitizeArmor(parsed.headArmor, 'head') : null,
    apAmmoRounds: safeInt(parsed.apAmmoRounds, 15, 0, 1e5),
    ammoType: 'std',
    ammoReserves: { inc: 0, hp: 0 },
    equippedTotems: [],
    ownedTotems: [],
    equippedBackpackId: 'bp_courier',
    ownedBackpackIds: ['bp_courier'],
    unlockedBlueprints: [],
    showcaseMilestones: [],
    backpack,
    safeBox,
    stash,
    perks,
    claimedQuests: mappedClaimed,
    questStates: {},
    contractCounter: 0,
    activeContractId: null,
    activeRaid:
      parsed.raidInProgress === true
        ? {
            raidId: 'legacy-v2-interrupted',
            startedAt: new Date().toISOString(),
            sectorId: 'zona_cero',
            sectorName: 'Patio de Bombas (Incursión v2)',
            baseRubles: safeInt(parsed.rubles, 1200, 0, 1e9),
            baseOwnedWeapons: [...owned],
            baseEquippedSlots: [...equippedSlots],
            baseBodyArmor: 'bodyArmor' in parsed ? sanitizeArmor(parsed.bodyArmor, 'body') : null,
            baseHeadArmor: 'headArmor' in parsed ? sanitizeArmor(parsed.headArmor, 'head') : null,
            baseApAmmoRounds: safeInt(parsed.apAmmoRounds, 15, 0, 1e5),
            safeBox: cloneItems(safeBox),
            broughtBackpackUids: backpack.map((b) => b.uid),
            settled: false,
          }
        : null,
    campaign: sanitizeCampaignState(parsed.campaign, raidsCompleted),
    stats: createDefaultLifetimeStats(),
    challenges: createDefaultChallengeRecords(),
    raidHistory: [],
    quickbarBindings: defaultQuickbarBindings(),
  };

  ensureProfileQuests(profile);
  neutralizeUntrustedStrings(profile);
  return profile;
}

/** Export profile with explicit format version (Polish #2). */
export function exportProfileJson(profile: PlayerProfile): string {
  const envelope: SaveExportEnvelope = {
    format: 'marea_chatarra_save',
    formatVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile,
  };
  return JSON.stringify(envelope, null, 2);
}

/** Inspect imported JSON safely WITHOUT mutating current profile or storage (Polish #2). */
export function inspectImportedProfileJson(rawJson: string):
  | { ok: true; profile: PlayerProfile; summary: SaveSummary; exportedAt: string | null }
  | { ok: false; message: string } {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, message: 'El archivo no contiene un objeto JSON válido.' };
    }

    let candidate: Record<string, unknown> = parsed;
    let exportedAt: string | null = null;
    if (parsed.format === 'marea_chatarra_save') {
      const fv = parsed.formatVersion;
      if (typeof fv !== 'number' || fv > CURRENT_SCHEMA_VERSION) {
        return {
          ok: false,
          message: `Formato de exportación incompatible (v${String(fv)} > v${CURRENT_SCHEMA_VERSION}).`,
        };
      }
      if (!parsed.profile || typeof parsed.profile !== 'object') {
        return { ok: false, message: 'El archivo exportado no incluye el bloque de perfil.' };
      }
      candidate = parsed.profile as Record<string, unknown>;
      exportedAt = typeof parsed.exportedAt === 'string' ? parsed.exportedAt : null;
    }

    const res = parseV3Object(candidate);
    if (!res.ok) {
      return { ok: false, message: res.message };
    }
    return {
      ok: true,
      profile: res.profile,
      summary: buildSaveSummary(res.profile, false),
      exportedAt: exportedAt ?? res.profile.updatedAt ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Archivo dañado o JSON inválido (${err instanceof Error ? err.message : 'error'}).`,
    };
  }
}

export function inspectSave(
  storage: StorageLike | null = getDefaultStorage(),
  keyOverride?: { primary: string; backup: string }
): SaveInspectionResult {
  if (!storage) {
    return {
      status: 'storage_unavailable',
      message: 'El almacenamiento local del navegador no está disponible.',
    };
  }

  const pKey = keyOverride?.primary ?? activeStorageKey;
  const bKey = keyOverride?.backup ?? activeBackupKey;

  let primaryRaw: string | null = null;
  let backupRaw: string | null = null;
  let legacyRaw: string | null = null;

  try {
    primaryRaw = storage.getItem(pKey);
    backupRaw = storage.getItem(bKey);
    legacyRaw =
      pKey === STORAGE_KEY
        ? storage.getItem(LEGACY_V2_STORAGE_KEY)
        : activeLegacyKey
          ? storage.getItem(activeLegacyKey)
          : null;
  } catch (err) {
    return {
      status: 'storage_unavailable',
      message: `No se pudo leer el almacenamiento local (${err instanceof Error ? err.message : 'bloqueado'}).`,
    };
  }

  const tryReadBackup = (): PlayerProfile | null => {
    if (!backupRaw) return null;
    try {
      const parsed = JSON.parse(backupRaw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return null;
      const res = parseV3Object(parsed);
      return res.ok ? res.profile : null;
    } catch {
      return null;
    }
  };

  if (primaryRaw !== null) {
    try {
      const parsed = JSON.parse(primaryRaw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('JSON raíz no es un objeto');
      }
      const res = parseV3Object(parsed);
      if (res.ok) {
        return {
          status: 'valid',
          profile: res.profile,
          summary: buildSaveSummary(res.profile, false),
          source: 'v3',
          needsMigration: false,
          hasInterruptedRaid: Boolean(res.profile.activeRaid && !res.profile.activeRaid.settled),
          revision: res.profile.revision,
        };
      }
      if (res.reason === 'future_version') {
        return {
          status: 'incompatible',
          reason: 'future_version',
          message: res.message,
          foundVersion: res.foundVersion,
        };
      }
      const backup = tryReadBackup();
      if (backup) {
        return {
          status: 'recoverable',
          backupProfile: backup,
          summary: buildSaveSummary(backup, false),
          primaryError: res.message,
          revision: backup.revision,
        };
      }
      return { status: 'incompatible', reason: 'corrupted', message: res.message };
    } catch (err) {
      const backup = tryReadBackup();
      if (backup) {
        return {
          status: 'recoverable',
          backupProfile: backup,
          summary: buildSaveSummary(backup, false),
          primaryError: `Archivo principal dañado (${err instanceof Error ? err.message : 'JSON inválido'}).`,
          revision: backup.revision,
        };
      }
      return {
        status: 'incompatible',
        reason: 'corrupted',
        message: `El archivo de partida está dañado (${err instanceof Error ? err.message : 'JSON inválido'}).`,
      };
    }
  }

  const orphanBackup = tryReadBackup();
  if (orphanBackup) {
    return {
      status: 'recoverable',
      backupProfile: orphanBackup,
      summary: buildSaveSummary(orphanBackup, false),
      primaryError: 'Falta el archivo principal, pero existe una copia de seguridad válida.',
      revision: orphanBackup.revision,
    };
  }

  if (legacyRaw !== null) {
    try {
      const parsed = JSON.parse(legacyRaw) as Record<string, unknown>;
      const migrated = migrateLegacyV2Profile(parsed);
      if (migrated) {
        return {
          status: 'valid',
          profile: migrated,
          summary: buildSaveSummary(migrated, true),
          source: 'v2_legacy',
          needsMigration: true,
          hasInterruptedRaid: Boolean(migrated.activeRaid && !migrated.activeRaid.settled),
          revision: migrated.revision,
        };
      }
      return {
        status: 'incompatible',
        reason: 'corrupted',
        message: 'Se detectó un guardado antiguo (v2), pero su contenido está dañado.',
      };
    } catch {
      return {
        status: 'incompatible',
        reason: 'corrupted',
        message: 'Se detectó un guardado antiguo (v2), pero no se pudo leer.',
      };
    }
  }

  return { status: 'missing' };
}

export function saveProfile(
  profile: PlayerProfile,
  options?: {
    storage?: StorageLike | null;
    expectedRevision?: number;
    forceOverwrite?: boolean;
    tabId?: string;
    nowIso?: string;
  }
): SaveWriteResult {
  if (simulatedSaveFailureCount > 0) {
    simulatedSaveFailureCount--;
    return {
      ok: false,
      reason: 'storage_unavailable',
      message: 'Fallo de escritura simulado (pulsa Reintentar para guardar sin repetir la acción).',
    };
  }

  const storage = options?.storage !== undefined ? options.storage : getDefaultStorage();
  if (!storage) {
    return {
      ok: false,
      reason: 'storage_unavailable',
      message: 'El almacenamiento local no está disponible.',
    };
  }

  if (!validateProfile(profile)) {
    return {
      ok: false,
      reason: 'invalid',
      message: 'El perfil no superó la validación antes de guardarse.',
    };
  }

  try {
    const existingRaw = storage.getItem(activeStorageKey);
    // Parse the previous save ONCE per write (this runs on every inventory action and on loot-all mid-raid).
    let existingParsed: Record<string, unknown> | null = null;
    if (existingRaw) {
      try {
        const parsed = JSON.parse(existingRaw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          existingParsed = parsed as Record<string, unknown>;
        }
      } catch {
        // Corrupted primary: no conflict check possible and never promoted to backup.
      }
    }
    const storedRevision = typeof existingParsed?.revision === 'number' ? existingParsed.revision : 0;

    if (
      existingParsed &&
      !options?.forceOverwrite &&
      typeof options?.expectedRevision === 'number' &&
      typeof existingParsed.revision === 'number' &&
      existingParsed.revision !== options.expectedRevision
    ) {
      return {
        ok: false,
        reason: 'conflict',
        currentRevision: existingParsed.revision,
        message: 'Otra pestaña modificó esta partida. Recarga el perfil reciente o confirma sobrescribir.',
      };
    }

    // Same acceptance rule as parseV3Object (it only rejects on these fields), without rebuilding the
    // whole profile: never overwrite a good backup with corrupted or future-version data.
    if (existingRaw && existingParsed && isLoadableV3Shape(existingParsed)) {
      storage.setItem(activeBackupKey, existingRaw);
    }

    // A forced overwrite must still move the revision FORWARD past the other tab's save; otherwise
    // that tab (holding the same revision number) could later overwrite this data without a conflict.
    const nextRev = Math.max(options?.expectedRevision ?? profile.revision ?? 0, storedRevision) + 1;
    const updatedAt = options?.nowIso ?? new Date().toISOString();
    const toWrite: PlayerProfile = {
      ...profile,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      revision: nextRev,
      updatedAt,
      lastModifiedByTab: options?.tabId ?? profile.lastModifiedByTab,
    };

    const serialized = JSON.stringify(toWrite);
    storage.setItem(activeStorageKey, serialized);

    profile.revision = nextRev;
    profile.updatedAt = updatedAt;
    if (options?.tabId) profile.lastModifiedByTab = options.tabId;

    return { ok: true, revision: nextRev, updatedAt };
  } catch (err) {
    return {
      ok: false,
      reason: 'storage_unavailable',
      message: `No se pudo escribir en el almacenamiento (${err instanceof Error ? err.message : 'error'}).`,
    };
  }
}

export function replaceProfileWithNew(
  newProfile: PlayerProfile,
  options?: {
    storage?: StorageLike | null;
    tabId?: string;
    nowIso?: string;
  }
): SaveWriteResult {
  const storage = options?.storage !== undefined ? options.storage : getDefaultStorage();
  if (!storage) {
    return {
      ok: false,
      reason: 'storage_unavailable',
      message: 'El almacenamiento local no está disponible para crear una nueva partida.',
    };
  }

  if (!validateProfile(newProfile)) {
    return { ok: false, reason: 'invalid', message: 'El perfil inicial no es válido.' };
  }

  let previousPrimary: string | null = null;
  let previousRevision = 0;
  try {
    previousPrimary = storage.getItem(activeStorageKey);
    if (previousPrimary) {
      const parsed = JSON.parse(previousPrimary) as { revision?: number };
      if (typeof parsed?.revision === 'number') previousRevision = parsed.revision;
    }
  } catch {
    // ignore
  }

  const nextRev = Math.max(1, previousRevision + 1);
  const updatedAt = options?.nowIso ?? new Date().toISOString();
  const payload: PlayerProfile = {
    ...newProfile,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    revision: nextRev,
    updatedAt,
    lastModifiedByTab: options?.tabId ?? newProfile.lastModifiedByTab,
  };

  try {
    const serialized = JSON.stringify(payload);
    storage.setItem(activeStorageKey, serialized);
    try {
      storage.setItem(activeBackupKey, serialized);
    } catch {
      // Secondary backup failure
    }
    newProfile.revision = nextRev;
    newProfile.updatedAt = updatedAt;
    if (options?.tabId) newProfile.lastModifiedByTab = options.tabId;
    return { ok: true, revision: nextRev, updatedAt };
  } catch (err) {
    if (previousPrimary !== null) {
      try {
        storage.setItem(activeStorageKey, previousPrimary);
      } catch {
        // ignore
      }
    }
    return {
      ok: false,
      reason: 'storage_unavailable',
      message: `No se pudo reemplazar la partida (${err instanceof Error ? err.message : 'error'}). Se conservó la partida anterior.`,
    };
  }
}

export function recoverBackupProfile(
  options?: { storage?: StorageLike | null; tabId?: string }
): { ok: true; profile: PlayerProfile } | { ok: false; message: string } {
  const storage = options?.storage !== undefined ? options.storage : getDefaultStorage();
  const inspection = inspectSave(storage);
  if (inspection.status !== 'recoverable') {
    return { ok: false, message: 'No hay ninguna copia de seguridad recuperable.' };
  }
  const profile = inspection.backupProfile;
  const write = saveProfile(profile, {
    storage,
    forceOverwrite: true,
    tabId: options?.tabId,
  });
  if (!write.ok) {
    return { ok: false, message: write.message ?? 'No se pudo restaurar la copia.' };
  }
  return { ok: true, profile };
}

export function beginRaidSnapshot(
  profile: PlayerProfile,
  sectorId: SectorId = 'zona_cero',
  sectorName = 'Patio de Bombas',
  bajamarConfig?: BajamarConfigId,
  ruleset?: RaidRuleset
): ActiveRaidSnapshot {
  const isChallengeRun = Boolean(ruleset && ruleset.mode !== 'campaign');
  const snap: ActiveRaidSnapshot = {
    raidId: `raid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    startedAt: new Date().toISOString(),
    sectorId,
    sectorName,
    bajamarConfig,
    baseRubles: profile.rubles,
    baseOwnedWeapons: [...profile.ownedWeapons],
    baseEquippedSlots: [profile.equippedSlots[0], profile.equippedSlots[1]],
    baseBodyArmor: profile.bodyArmor ? { ...profile.bodyArmor } : null,
    baseHeadArmor: profile.headArmor ? { ...profile.headArmor } : null,
    baseApAmmoRounds: profile.apAmmoRounds,
    safeBox: cloneItems(profile.safeBox),
    broughtBackpackUids: profile.backpack.map((b) => b.uid),
    settled: false,
    isChallengeRun,
    ruleset,
  };
  profile.activeRaid = snap;
  return snap;
}

export function resolveInterruptedRaid(profile: PlayerProfile): RaidSettlementReport | null {
  const active = profile.activeRaid;
  if (!active || active.settled) return null;

  active.settled = true;
  if (active.isChallengeRun) {
    profile.activeRaid = null;
    profile.raidInProgress = false;
    return {
      raidId: active.raidId,
      outcome: 'interrupted',
      sectorId: active.sectorId,
      sectorName: active.sectorName,
      elapsedSec: 0,
      kills: 0,
      bossKilled: false,
      containersOpened: 0,
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
      combatExpGranted: 0,
      pendingQuestExp: 0,
      pendingQuestCash: 0,
      pendingQuestTitles: [],
      cashBanked: 0,
      cashLost: 0,
      keptItems: [],
      safeBoxItems: [],
      lostItems: [],
      unlockedWeapons: [],
      emergencyKitGranted: false,
      recoveredGate4Log: false,
      beaconActivated: false,
      isChallengeRun: true,
      ruleset: active.ruleset,
      extraNote: 'Reto interrumpido: tu campaña principal no ha sufrido ningún cambio.',
    };
  }
  const lostItems = cloneItems(profile.backpack);
  const cashLost = lostItems
    .filter((i) => i.kind === 'cash')
    .reduce((sum, i) => sum + (i.amount || i.value), 0);

  profile.rubles = active.baseRubles;
  profile.ownedWeapons = [...active.baseOwnedWeapons];
  profile.equippedSlots = [active.baseEquippedSlots[0], active.baseEquippedSlots[1]];
  profile.bodyArmor = active.baseBodyArmor ? { ...active.baseBodyArmor } : null;
  profile.headArmor = active.baseHeadArmor ? { ...active.baseHeadArmor } : null;
  profile.apAmmoRounds = active.baseApAmmoRounds;
  profile.safeBox = cloneItems(active.safeBox);

  profile.backpack = createEmergencyBackpack();
  profile.raidsAttempted += 1;
  profile.activeRaid = null;
  profile.raidInProgress = false;

  appendRaidHistoryEntry(profile, {
    raidId: active.raidId,
    sectorId: active.sectorId,
    sectorName: active.sectorName,
    timestamp: new Date().toISOString(),
    outcome: 'interrupted',
    durationSec: 0,
    kills: 0,
    cashDelta: -cashLost,
    summary: `Interrumpida · ${lostItems.length} obj. perdidos · Caja Segura intacta`,
  });

  return {
    raidId: active.raidId,
    outcome: 'interrupted',
    sectorId: active.sectorId,
    sectorName: active.sectorName,
    elapsedSec: 0,
    kills: 0,
    bossKilled: false,
    containersOpened: 0,
    shotsFired: 0,
    shotsHit: 0,
    headshots: 0,
    combatExpGranted: 0,
    pendingQuestExp: 0,
    pendingQuestCash: 0,
    pendingQuestTitles: [],
    cashBanked: 0,
    cashLost,
    keptItems: cloneItems(profile.safeBox),
    safeBoxItems: cloneItems(profile.safeBox),
    lostItems,
    unlockedWeapons: [],
    emergencyKitGranted: true,
    recoveredGate4Log: false,
    beaconActivated: false,
  };
}

export function settleRaidOutcome(
  profile: PlayerProfile,
  params: {
    outcome: 'extracted' | 'dead' | 'abandoned';
    raidBackpack: LootItem[];
    droppedBackpackItems?: LootItem[];
    raidSafeBox: LootItem[];
    raidEquippedSlots: [WeaponKey, WeaponKey];
    raidBodyArmor: ArmorEquip | null;
    raidHeadArmor: ArmorEquip | null;
    raidApAmmoRounds: number;
    raidAmmoReserves?: { inc: number; hp: number };
    raidAmmoType?: AmmoTypeId;
    deathCoachTips?: string[];
    difficultyId?: DifficultyId;
    raidStats: {
      elapsedSec: number;
      kills: number;
      bossKilled: boolean;
      containersOpened: number;
      exp: number;
      shotsFired: number;
      shotsHit: number;
      headshots: number;
      beaconActivated: boolean;
      minersDestroyed?: number;
      poligonoBossKilled?: boolean;
      payrollSecured?: boolean;
      coffeeSecured?: boolean;
      jlabKeycardSecured?: boolean;
      stormPylonsDisabled?: number;
      stormCoreDestroyed?: boolean;
      kokoBossKilled?: boolean;
    };
    extraNote?: string;
    weaponNameLookup?: (key: WeaponKey) => string;
  }
): RaidSettlementReport | null {
  const active = profile.activeRaid;
  if (!active || active.settled) return null;

  active.settled = true;

  // Idea 23/24/27/29: Challenge / Daily / Code runs NEVER mutate campaign state, rubles, or inventory!
  if (active.isChallengeRun && active.ruleset) {
    let personalBestBeaten = false;
    let previousBestSec: number | undefined;
    if (params.outcome === 'extracted') {
      const recKey = getRulesetRecordKey(active.ruleset);
      const prev = profile.challenges.personalBests[recKey];
      previousBestSec = prev?.bestSec;
      if (!prev || params.raidStats.elapsedSec < prev.bestSec) {
        personalBestBeaten = true;
        profile.challenges.personalBests[recKey] = {
          bestSec: Math.round(params.raidStats.elapsedSec * 10) / 10,
          achievedAt: new Date().toISOString(),
          rulesetLabel: active.ruleset.seedLabel,
          code: active.ruleset.code,
        };
      }
      if (active.ruleset.mode === 'weekly') {
        const wk = getGameWeekKey();
        if (!profile.challenges.weeklyCompletedKeys.includes(wk)) {
          profile.challenges.weeklyCompletedKeys.push(wk);
        }
      } else if (active.ruleset.mode === 'daily') {
        const dk = getGameDateKey();
        if (!profile.challenges.dailyCompletedDates.includes(dk)) {
          profile.challenges.dailyCompletedDates.push(dk);
        }
      }
    }
    profile.activeRaid = null;
    profile.raidInProgress = false;
    return {
      raidId: active.raidId,
      outcome: params.outcome,
      sectorId: active.sectorId,
      sectorName: active.sectorName,
      elapsedSec: params.raidStats.elapsedSec,
      kills: params.raidStats.kills,
      bossKilled: params.raidStats.bossKilled,
      containersOpened: params.raidStats.containersOpened,
      shotsFired: params.raidStats.shotsFired,
      shotsHit: params.raidStats.shotsHit,
      headshots: params.raidStats.headshots,
      combatExpGranted: 0,
      pendingQuestExp: 0,
      pendingQuestCash: 0,
      pendingQuestTitles: [],
      cashBanked: 0,
      cashLost: 0,
      keptItems: [],
      safeBoxItems: [],
      lostItems: [],
      droppedBackpackLostItems: cloneItems(params.droppedBackpackItems ?? []),
      unlockedWeapons: [],
      emergencyKitGranted: false,
      recoveredGate4Log: false,
      beaconActivated: params.raidStats.beaconActivated,
      isChallengeRun: true,
      ruleset: active.ruleset,
      personalBestBeaten,
      previousBestSec,
      extraNote:
        params.extraNote ??
        'Modo Reto aislado: tu campaña, inventario y progreso del Andén 6 permanecen intactos.',
    };
  }

  profile.raidsAttempted += 1;
  profile.totalKills += params.raidStats.kills;
  if (params.raidStats.bossKilled) profile.bossKills += 1;

  profile.safeBox = cloneItems(params.raidSafeBox);
  const droppedLost = cloneItems(params.droppedBackpackItems ?? []);

  const hasGate4LogInSafeOrBag =
    params.raidBackpack.some((i) => i.itemId === 'item_logbook_gate4') ||
    params.raidSafeBox.some((i) => i.itemId === 'item_logbook_gate4');
  const hasPayrollInBagOrSafe =
    Boolean(params.raidStats.payrollSecured) ||
    params.raidBackpack.some((i) => i.itemId === 'item_payroll_hdd') ||
    params.raidSafeBox.some((i) => i.itemId === 'item_payroll_hdd');
  const hasCoffeeInBagOrSafe =
    Boolean(params.raidStats.coffeeSecured) ||
    params.raidBackpack.some((i) => i.itemId === 'item_coffee_machine') ||
    params.raidSafeBox.some((i) => i.itemId === 'item_coffee_machine');
  const hasRodrigoSealInBagOrSafe =
    Boolean(params.raidStats.poligonoBossKilled) ||
    params.raidBackpack.some((i) => i.itemId === 'item_rodrigo_seal') ||
    params.raidSafeBox.some((i) => i.itemId === 'item_rodrigo_seal');
  const hasStormCoreInBagOrSafe =
    Boolean(params.raidStats.stormCoreDestroyed) ||
    params.raidBackpack.some((i) => i.itemId === 'item_storm_core') ||
    params.raidSafeBox.some((i) => i.itemId === 'item_storm_core');
  const hasKokoDriveInBagOrSafe =
    Boolean(params.raidStats.kokoBossKilled) ||
    params.raidBackpack.some((i) => i.itemId === 'item_koko_drive') ||
    params.raidSafeBox.some((i) => i.itemId === 'item_koko_drive');
  const hasJlabCardInBagOrSafe =
    Boolean(params.raidStats.jlabKeycardSecured) ||
    params.raidBackpack.some((i) => i.itemId === 'item_keycard_jlab_red') ||
    params.raidSafeBox.some((i) => i.itemId === 'item_keycard_jlab_red');

  if (params.outcome === 'extracted') {
    profile.raidsCompleted += 1;

    // Campaign evacuation speedrun record (Idea 24)
    let personalBestBeaten = false;
    let previousBestSec: number | undefined;
    if (active.ruleset && active.ruleset.timedEvacuation) {
      const recKey = getRulesetRecordKey(active.ruleset);
      const prev = profile.challenges.personalBests[recKey];
      previousBestSec = prev?.bestSec;
      if (!prev || params.raidStats.elapsedSec < prev.bestSec) {
        personalBestBeaten = true;
        profile.challenges.personalBests[recKey] = {
          bestSec: Math.round(params.raidStats.elapsedSec * 10) / 10,
          achievedAt: new Date().toISOString(),
          rulesetLabel: active.ruleset.seedLabel,
          code: active.ruleset.code,
        };
      }
    }

    let cashBanked = 0;
    const droppedCashLost = droppedLost
      .filter((i) => i.kind === 'cash')
      .reduce((sum, i) => sum + (i.amount || i.value), 0);
    const extractedBackpack: LootItem[] = [];
    for (const item of params.raidBackpack) {
      if (item.kind === 'cash') {
        cashBanked += item.amount || item.value;
      } else if (item.kind === 'quest' && item.questKey && item.questKey !== 'gate4_log') {
        // Raid-only Bajamar mission items (tape, parts, antenna data, photo, fuse) are secured directly in campaign state
        continue;
      } else {
        extractedBackpack.push({ ...item, foundInRaid: false });
      }
    }
    const cleanedSafeBox: LootItem[] = [];
    for (const item of profile.safeBox) {
      if (item.kind === 'cash') {
        cashBanked += item.amount || item.value;
      } else {
        cleanedSafeBox.push({ ...item, foundInRaid: false });
      }
    }

    const bitcoinLevel = profile.campaign?.baseUpgrades?.miningLevel ?? 0;
    const bitcoinYield = bitcoinLevel > 0 ? bitcoinLevel * 320 : 0;
    cashBanked += bitcoinYield;

    profile.rubles = active.baseRubles + cashBanked;
    profile.backpack = extractedBackpack;
    profile.safeBox = cleanedSafeBox;

    const unlockedWeapons: string[] = [];
    const considerUnlock = (key: WeaponKey) => {
      if (!profile.ownedWeapons.includes(key)) {
        profile.ownedWeapons.push(key);
        unlockedWeapons.push(params.weaponNameLookup ? params.weaponNameLookup(key) : key);
      }
    };
    profile.ownedWeapons = [...active.baseOwnedWeapons];
    considerUnlock(params.raidEquippedSlots[0]);
    considerUnlock(params.raidEquippedSlots[1]);
    profile.equippedSlots = [params.raidEquippedSlots[0], params.raidEquippedSlots[1]];

    profile.bodyArmor = params.raidBodyArmor ? { ...params.raidBodyArmor } : null;
    profile.headArmor = params.raidHeadArmor ? { ...params.raidHeadArmor } : null;
    profile.apAmmoRounds = Math.max(0, Math.round(params.raidApAmmoRounds));
    if (params.raidAmmoReserves) {
      profile.ammoReserves = {
        inc: Math.max(0, Math.round(params.raidAmmoReserves.inc)),
        hp: Math.max(0, Math.round(params.raidAmmoReserves.hp)),
      };
    }
    if (params.raidAmmoType) profile.ammoType = params.raidAmmoType;

    // Unlock extracted Blueprints, Totems, and Backpacks automatically!
    const allKeptForUnlocks = [...profile.backpack, ...profile.safeBox];
    for (const it of allKeptForUnlocks) {
      if (it.blueprintId) {
        profile.unlockedBlueprints = profile.unlockedBlueprints ?? [];
        if (!profile.unlockedBlueprints.includes(it.blueprintId)) {
          profile.unlockedBlueprints.push(it.blueprintId);
        }
      }
      if (it.totemId && Object.prototype.hasOwnProperty.call(TOTEM_CATALOG, it.totemId)) {
        profile.ownedTotems = profile.ownedTotems ?? [];
        if (!profile.ownedTotems.includes(it.totemId)) {
          profile.ownedTotems.push(it.totemId);
        }
      }
      if (it.backpackId && Object.prototype.hasOwnProperty.call(BACKPACK_CATALOG, it.backpackId)) {
        profile.ownedBackpackIds = profile.ownedBackpackIds ?? ['bp_courier'];
        if (!profile.ownedBackpackIds.includes(it.backpackId)) {
          profile.ownedBackpackIds.push(it.backpackId);
        }
      }
    }

    const combatExpGranted = Math.max(0, Math.round(params.raidStats.exp));
    profile.totalExp += combatExpGranted;
    profile.level = computeLevelFromExp(profile.totalExp);

    const extractedLootValue = allKeptForUnlocks.reduce((sum, it) => sum + Math.max(0, it.value), 0) + cashBanked;
    const questSettlement = settleQuestsOnExtraction(profile, {
      hasGate4Log: hasGate4LogInSafeOrBag,
      kills: params.raidStats.kills,
      bossKilled: params.raidStats.bossKilled,
      containersOpened: params.raidStats.containersOpened,
      headshots: params.raidStats.headshots,
      lootValue: extractedLootValue,
      minersDestroyed: params.raidStats.minersDestroyed ?? 0,
      hasPayrollHdd: hasPayrollInBagOrSafe,
      poligonoBossKilled: Boolean(params.raidStats.poligonoBossKilled || hasRodrigoSealInBagOrSafe),
      stormCoreSecured: hasStormCoreInBagOrSafe,
      kokoBossKilled: Boolean(params.raidStats.kokoBossKilled || hasKokoDriveInBagOrSafe),
    });

    if (hasJlabCardInBagOrSafe && profile.campaign) {
      profile.campaign.jlabKeycardSecured = true;
    }

    if (hasCoffeeInBagOrSafe && profile.campaign && !profile.campaign.coffeeMachineInstalled) {
      profile.campaign.coffeeMachineInstalled = true;
      profile.campaign.coffeeTonicReady = true;
      const trophies = new Set(profile.campaign.deliveredTrophies ?? []);
      trophies.add('coffee_machine');
      profile.campaign.deliveredTrophies = Array.from(trophies);
    }

    profile.activeRaid = null;
    profile.raidInProgress = false;

    const dropSummary =
      droppedLost.length > 0
        ? ` · Mochila dejada atrás (${droppedLost.length} obj. perdidos)`
        : '';

    appendRaidHistoryEntry(profile, {
      raidId: active.raidId,
      sectorId: active.sectorId,
      sectorName: active.sectorName,
      timestamp: new Date().toISOString(),
      outcome: 'extracted',
      durationSec: params.raidStats.elapsedSec,
      kills: params.raidStats.kills,
      cashDelta: cashBanked,
      summary: `Extraído · +${cashBanked} ¤ · ${extractedBackpack.length + cleanedSafeBox.length} obj. asegurados${dropSummary}${
        params.extraNote ? ` · ${params.extraNote}` : ''
      }`,
    });

    return {
      raidId: active.raidId,
      outcome: 'extracted',
      sectorId: active.sectorId,
      sectorName: active.sectorName,
      elapsedSec: params.raidStats.elapsedSec,
      kills: params.raidStats.kills,
      bossKilled: params.raidStats.bossKilled,
      containersOpened: params.raidStats.containersOpened,
      shotsFired: params.raidStats.shotsFired,
      shotsHit: params.raidStats.shotsHit,
      headshots: params.raidStats.headshots,
      combatExpGranted,
      pendingQuestExp: questSettlement.pendingExp,
      pendingQuestCash: questSettlement.pendingCash,
      pendingQuestTitles: questSettlement.newlyReady.map((q) => q.title),
      cashBanked,
      cashLost: droppedCashLost,
      keptItems: [...profile.backpack, ...profile.safeBox],
      safeBoxItems: cloneItems(profile.safeBox),
      lostItems: droppedLost,
      droppedBackpackLostItems: droppedLost,
      unlockedWeapons,
      emergencyKitGranted: false,
      recoveredGate4Log: hasGate4LogInSafeOrBag,
      beaconActivated: params.raidStats.beaconActivated,
      extraNote: (() => {
        const vitUnlocked = evaluateShowcaseMilestones(profile);
        let vitBonus = 0;
        for (const v of vitUnlocked) {
          vitBonus += v.bonusCash;
        }
        if (vitBonus > 0) profile.rubles += vitBonus;
        const vitSuffix =
          vitUnlocked.length > 0
            ? ` Vitrina desbloqueada (${vitUnlocked.map((v) => v.title).join(', ')}) +${vitBonus} ¤.`
            : '';
        return `${params.extraNote ?? ''}${vitSuffix}`.trim() || undefined;
      })(),
      ruleset: active.ruleset,
      personalBestBeaten,
      previousBestSec,
      bitcoinYield,
      difficultyId: params.difficultyId,
    };
  }

  // DEAD or ABANDONED
  const lostItems = [...cloneItems(params.raidBackpack), ...droppedLost];
  const cashLost = lostItems
    .filter((i) => i.kind === 'cash')
    .reduce((sum, i) => sum + (i.amount || i.value), 0);

  let safeBoxCash = 0;
  const preservedSafeBox: LootItem[] = [];
  for (const item of profile.safeBox) {
    if (item.kind === 'cash') {
      safeBoxCash += item.amount || item.value;
    } else {
      preservedSafeBox.push({ ...item, foundInRaid: false });
    }
  }
  profile.safeBox = preservedSafeBox;
  profile.rubles = active.baseRubles + safeBoxCash;

  profile.ownedWeapons = [...active.baseOwnedWeapons];
  profile.equippedSlots = [active.baseEquippedSlots[0], active.baseEquippedSlots[1]];

  profile.bodyArmor =
    active.baseBodyArmor && params.raidBodyArmor && params.raidBodyArmor.id === active.baseBodyArmor.id
      ? { ...params.raidBodyArmor }
      : active.baseBodyArmor
        ? { ...active.baseBodyArmor }
        : null;
  profile.headArmor =
    active.baseHeadArmor && params.raidHeadArmor && params.raidHeadArmor.id === active.baseHeadArmor.id
      ? { ...params.raidHeadArmor }
      : active.baseHeadArmor
        ? { ...active.baseHeadArmor }
        : null;

  profile.apAmmoRounds = Math.min(active.baseApAmmoRounds, Math.max(0, Math.round(params.raidApAmmoRounds)));
  profile.backpack = createEmergencyBackpack();

  const combatExpGranted = params.outcome === 'dead' ? Math.round(params.raidStats.exp * 0.4) : 0;
  profile.totalExp += combatExpGranted;
  profile.level = computeLevelFromExp(profile.totalExp);

  profile.activeRaid = null;
  profile.raidInProgress = false;

  appendRaidHistoryEntry(profile, {
    raidId: active.raidId,
    sectorId: active.sectorId,
    sectorName: active.sectorName,
    timestamp: new Date().toISOString(),
    outcome: params.outcome,
    durationSec: params.raidStats.elapsedSec,
    kills: params.raidStats.kills,
    cashDelta: safeBoxCash - cashLost,
    summary: `${params.outcome === 'dead' ? 'Caído' : 'Abandonada'} · ${lostItems.length} perdidos · Caja Segura (${preservedSafeBox.length}) intacta`,
  });

  return {
    raidId: active.raidId,
    outcome: params.outcome,
    sectorId: active.sectorId,
    sectorName: active.sectorName,
    elapsedSec: params.raidStats.elapsedSec,
    kills: params.raidStats.kills,
    bossKilled: params.raidStats.bossKilled,
    containersOpened: params.raidStats.containersOpened,
    shotsFired: params.raidStats.shotsFired,
    shotsHit: params.raidStats.shotsHit,
    headshots: params.raidStats.headshots,
    combatExpGranted,
    pendingQuestExp: 0,
    pendingQuestCash: 0,
    pendingQuestTitles: [],
    cashBanked: safeBoxCash,
    cashLost,
    keptItems: cloneItems(profile.safeBox),
    safeBoxItems: cloneItems(profile.safeBox),
    lostItems,
    unlockedWeapons: [],
    emergencyKitGranted: true,
    recoveredGate4Log: false,
    beaconActivated: params.raidStats.beaconActivated,
    extraNote: params.extraNote,
    deathCoachTips: params.deathCoachTips,
    difficultyId: params.difficultyId,
  };
}
