import { resolveRepeatableContractSpec } from '../data/economySystem';
import type { PlayerProfile, QuestObjective, QuestRecord } from './types';

export interface QuestDefinition {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardExp: number;
  rewardCash: number;
  repeatable?: boolean;
  targetPos?: { x: number; z: number };
}

export const CAMPAIGN_QUEST_DEFS: QuestDefinition[] = [
  {
    id: 'ch1_gate4_log',
    title: 'Registro de la Compuerta 4',
    description: 'Birla el Registro de bajas falsas en la Caseta de Báscula y extrae por el Túnel o Muelle Norte.',
    target: 1,
    rewardExp: 500,
    rewardCash: 550,
    targetPos: { x: -24, z: -15 },
  },
  {
    id: 'ch1_patrol_clearance',
    title: 'Ajuste de Plantilla en el Canal',
    description: 'Despide permanentemente a 4 guardias de la Sal en Patio de Bombas y regresa con vida.',
    target: 4,
    rewardExp: 350,
    rewardCash: 450,
    targetPos: { x: -4, z: 18 },
  },
  {
    id: 'ch1_boss_sal',
    title: 'El Comisario de la Sal',
    description: 'Revienta al Capitán Salmuera en Bombeo Norte antes de que te multe por caminar sin chaleco.',
    target: 1,
    rewardExp: 900,
    rewardCash: 1200,
    targetPos: { x: 4, z: -30 },
  },
  {
    id: 'ch3_miners_sabotage',
    title: 'Apagón de Salcoins (+prv)',
    description: 'Patea los 2 racks piratas de criptoestafa en el Polígono de la Sal y sal entero.',
    target: 2,
    rewardExp: 650,
    rewardCash: 1100,
    targetPos: { x: -30, z: -2 },
  },
  {
    id: 'ch3_corsa_payroll',
    title: 'Tema Serio: El Hilo del Polígono',
    description: 'Saca el Disco Duro con la contabilidad en B de Gestoría Central y extrae.',
    target: 1,
    rewardExp: 1050,
    rewardCash: 1850,
    targetPos: { x: -4, z: -22 },
  },
  {
    id: 'ch3_boss_rodrigo',
    title: 'Baja Definitiva: Don Rodrigo',
    description: 'Aplica permaban a plomo a Don Rodrigo «El Moderador» en Nave 4 y roba su Sello Oficial.',
    target: 1,
    rewardExp: 1450,
    rewardCash: 2600,
    targetPos: { x: 18, z: -32 },
  },
  {
    id: 'ch4_storm_core',
    title: 'Desenchufe del Núcleo 03:17',
    description: 'Corta la luz del Reactor pirata en Laboratorio J y extrae el Núcleo Colapsado.',
    target: 1,
    rewardExp: 1800,
    rewardCash: 3200,
    targetPos: { x: 0, z: -18 },
  },
  {
    id: 'ch4_boss_koko',
    title: 'Cancelación de Koko Tormenta',
    description: 'Tumba al gurú cuántico Sujeto-03:17 «Koko Tormenta» y pira por el Teletransportador.',
    target: 1,
    rewardExp: 2400,
    rewardCash: 4500,
    targetPos: { x: 0, z: -24 },
  },
];

export const REPEATABLE_CONTRACT_TEMPLATE = {
  baseId: 'contract_salvage',
  title: 'Contrato Balicero: Chatarra del Patio',
  description: 'Registra 3 contenedores en Patio de Bombas y extrae con vida.',
  target: 3,
  rewardExp: 250,
  rewardCash: 360,
  targetPos: { x: 22, z: 10 },
};

export function makeRepeatableContractId(attemptNumber: number): string {
  return `${REPEATABLE_CONTRACT_TEMPLATE.baseId}#${attemptNumber}`;
}

export function isRepeatableContractId(id: string): boolean {
  return id.startsWith(`${REPEATABLE_CONTRACT_TEMPLATE.baseId}#`);
}

/** Ensures all campaign quest states exist in profile without mutating completed/claimed records. */
export function ensureProfileQuests(profile: PlayerProfile): void {
  if (!profile.questStates || typeof profile.questStates !== 'object') {
    profile.questStates = {};
  }

  for (const def of CAMPAIGN_QUEST_DEFS) {
    const existing = profile.questStates[def.id];
    if (!existing) {
      const alreadyClaimed = profile.claimedQuests.includes(def.id);
      profile.questStates[def.id] = {
        id: def.id,
        status: alreadyClaimed ? 'claimed' : 'active',
        progress: alreadyClaimed ? def.target : 0,
        target: def.target,
      };
    } else if (profile.claimedQuests.includes(def.id) && existing.status !== 'claimed') {
      existing.status = 'claimed';
      existing.progress = def.target;
    }
  }

  // Ensure an active or unclaimed repeatable contract exists if none is currently tracked
  if (!profile.activeContractId || !profile.questStates[profile.activeContractId]) {
    const nextNum = Math.max(1, (profile.contractCounter || 0) + 1);
    const id = makeRepeatableContractId(nextNum);
    const spec = resolveRepeatableContractSpec(nextNum, profile.chapter);
    profile.contractCounter = nextNum;
    profile.activeContractId = id;
    profile.questStates[id] = {
      id,
      status: 'active',
      progress: 0,
      target: spec.target,
      attemptId: id,
    };
  }
}

export function getQuestDefinition(questId: string, chapter = 1): QuestDefinition | null {
  const campaign = CAMPAIGN_QUEST_DEFS.find((q) => q.id === questId);
  if (campaign) return campaign;
  if (isRepeatableContractId(questId)) {
    const numStr = questId.split('#')[1] ?? '1';
    const attemptNumber = Math.max(1, Number.parseInt(numStr, 10) || 1);
    const spec = resolveRepeatableContractSpec(attemptNumber, chapter);
    return {
      id: questId,
      title: spec.title,
      description: spec.description,
      target: spec.target,
      rewardExp: spec.rewardExp,
      rewardCash: spec.rewardCash,
      repeatable: true,
      targetPos: REPEATABLE_CONTRACT_TEMPLATE.targetPos,
    };
  }
  return null;
}

/**
 * Single authoritative settlement rule at extraction:
 * - Campaign quests and the active repeatable contract are marked `completed_unclaimed` ONLY if currently `active`.
 * - Already `completed_unclaimed` or `claimed` quests are NEVER settled again or double-paid.
 * - Rewards are paid ONCE when claimed with Mara in Andén 6.
 */
export function settleQuestsOnExtraction(
  profile: PlayerProfile,
  raidProgress: {
    hasGate4Log: boolean;
    kills: number;
    bossKilled: boolean;
    containersOpened: number;
    headshots?: number;
    lootValue?: number;
    minersDestroyed?: number;
    hasPayrollHdd?: boolean;
    poligonoBossKilled?: boolean;
    stormCoreSecured?: boolean;
    kokoBossKilled?: boolean;
  },
  nowIso: string = new Date().toISOString()
): {
  newlyReady: QuestDefinition[];
  pendingExp: number;
  pendingCash: number;
} {
  ensureProfileQuests(profile);

  const newlyReady: QuestDefinition[] = [];

  const checkAndMark = (questId: string, achieved: number) => {
    const rec: QuestRecord | undefined = profile.questStates[questId];
    const def = getQuestDefinition(questId, profile.chapter);
    if (!rec || !def) return;
    // Never touch already completed_unclaimed or claimed quests!
    if (rec.status !== 'active') return;
    if (achieved >= def.target) {
      rec.progress = def.target;
      rec.status = 'completed_unclaimed';
      rec.completedAt = nowIso;
      newlyReady.push(def);
    }
  };

  if (raidProgress.hasGate4Log) {
    checkAndMark('ch1_gate4_log', 1);
  }
  checkAndMark('ch1_patrol_clearance', raidProgress.kills);
  if (raidProgress.bossKilled) {
    checkAndMark('ch1_boss_sal', 1);
  }
  if ((raidProgress.minersDestroyed ?? 0) > 0) {
    const prevMiner = profile.questStates.ch3_miners_sabotage;
    const totalMiners = Math.min(2, (prevMiner?.progress ?? 0) + (raidProgress.minersDestroyed ?? 0));
    if (prevMiner && prevMiner.status === 'active') {
      prevMiner.progress = totalMiners;
    }
    checkAndMark('ch3_miners_sabotage', totalMiners);
  }
  if (raidProgress.hasPayrollHdd) {
    checkAndMark('ch3_corsa_payroll', 1);
  }
  if (raidProgress.poligonoBossKilled) {
    checkAndMark('ch3_boss_rodrigo', 1);
  }
  if (raidProgress.stormCoreSecured) {
    checkAndMark('ch4_storm_core', 1);
  }
  if (raidProgress.kokoBossKilled) {
    checkAndMark('ch4_boss_koko', 1);
  }
  if (profile.activeContractId) {
    const attemptNum = Math.max(1, Number.parseInt(profile.activeContractId.split('#')[1] ?? '1', 10) || 1);
    const cSpec = resolveRepeatableContractSpec(attemptNum, profile.chapter);
    const achieved =
      cSpec.kind === 'kills'
        ? raidProgress.kills
        : cSpec.kind === 'headshots'
          ? (raidProgress.headshots ?? 0)
          : cSpec.kind === 'extract_value'
            ? (raidProgress.lootValue ?? 0)
            : cSpec.kind === 'boss_kills'
              ? raidProgress.bossKilled || raidProgress.poligonoBossKilled || raidProgress.kokoBossKilled
                ? 1
                : 0
              : raidProgress.containersOpened;
    checkAndMark(profile.activeContractId, achieved);
  }

  let pendingExp = 0;
  let pendingCash = 0;
  for (const q of newlyReady) {
    pendingExp += q.rewardExp;
    pendingCash += q.rewardCash;
  }

  // Advance campaign chapter metadata when Gate 4 log or Polígono milestones are extracted!
  if (raidProgress.hasGate4Log && profile.chapter < 2) {
    profile.chapter = 2;
    profile.lastSafePoint = 'Cap. 2 · Andén 6 (Registro recuperado)';
  }
  if (raidProgress.poligonoBossKilled && profile.chapter < 4) {
    profile.chapter = 4;
    profile.lastSafePoint = 'Cap. 4 · Andén 6 (Don Rodrigo baneado)';
  }
  if (raidProgress.kokoBossKilled && profile.chapter < 5) {
    profile.chapter = 5;
    profile.lastSafePoint = 'Epílogo · Núcleo 03:17 sellado';
  }

  return { newlyReady, pendingExp, pendingCash };
}

/**
 * Pays out a completed quest ONCE with Mara in Andén 6.
 * For repeatable contracts, claiming frees the player to take a fresh attempt with a new unique ID.
 */
export function claimQuestWithMara(
  profile: PlayerProfile,
  questId: string,
  computeLevel: (exp: number) => number,
  nowIso: string = new Date().toISOString()
): { ok: boolean; cash: number; exp: number; title: string } {
  ensureProfileQuests(profile);
  const rec = profile.questStates[questId];
  const def = getQuestDefinition(questId, profile.chapter);
  if (!rec || !def || rec.status !== 'completed_unclaimed') {
    return { ok: false, cash: 0, exp: 0, title: def?.title ?? questId };
  }

  rec.status = 'claimed';
  rec.progress = def.target;
  rec.claimedAt = nowIso;

  if (!def.repeatable && !profile.claimedQuests.includes(questId)) {
    profile.claimedQuests.push(questId);
  }

  profile.rubles += def.rewardCash;
  profile.totalExp += def.rewardExp;
  profile.level = computeLevel(profile.totalExp);

  // If this was the active repeatable contract, issue a fresh contract attempt for the next raid
  if (def.repeatable && profile.activeContractId === questId) {
    const nextNum = (profile.contractCounter || 1) + 1;
    const nextId = makeRepeatableContractId(nextNum);
    const nextSpec = resolveRepeatableContractSpec(nextNum, profile.chapter);
    profile.contractCounter = nextNum;
    profile.activeContractId = nextId;
    profile.questStates[nextId] = {
      id: nextId,
      status: 'active',
      progress: 0,
      target: nextSpec.target,
      attemptId: nextId,
    };
  }

  return { ok: true, cash: def.rewardCash, exp: def.rewardExp, title: def.title };
}

export function getDisplayQuestsForProfile(profile: PlayerProfile): QuestObjective[] {
  ensureProfileQuests(profile);
  const showCh3 =
    Boolean(profile.campaign?.poligonoUnlocked) ||
    profile.campaign?.oosStage === 'completed' ||
    profile.chapter >= 3;
  const showCh4 =
    Boolean(profile.campaign?.jlabUnlocked) ||
    profile.campaign?.poligonoStage === 'completed' ||
    profile.chapter >= 4;
  const campaignIds = CAMPAIGN_QUEST_DEFS.filter(
    (d) => (showCh3 || !d.id.startsWith('ch3_')) && (showCh4 || !d.id.startsWith('ch4_'))
  ).map((d) => d.id);
  const ids = [
    ...campaignIds,
    ...(profile.activeContractId ? [profile.activeContractId] : []),
  ];

  const out: QuestObjective[] = [];
  for (const id of ids) {
    const def = getQuestDefinition(id, profile.chapter);
    const rec = profile.questStates[id];
    if (!def || !rec) continue;
    out.push({
      id: def.id,
      title: def.title,
      description: def.description,
      current: rec.status === 'active' ? rec.progress : def.target,
      target: def.target,
      completed: rec.status !== 'active',
      claimed: rec.status === 'claimed',
      status: rec.status,
      rewardExp: def.rewardExp,
      rewardCash: def.rewardCash,
      repeatable: def.repeatable,
      attemptId: rec.attemptId,
      targetPos: def.targetPos,
    });
  }
  return out;
}

/**
 * Live in-raid progress tracker. Does NOT mutate profile or grant rewards;
 * only tracks current-raid progress for HUD display and passes final numbers to `settleQuestsOnExtraction`.
 */
export class QuestTracker {
  public objectives: QuestObjective[] = [];
  private notifiedReady = new Set<string>();

  public syncFromProfile(profile: PlayerProfile): void {
    this.notifiedReady.clear();
    this.objectives = getDisplayQuestsForProfile(profile).map((q) => ({
      ...q,
      current: q.status === 'active' ? 0 : q.target,
    }));
  }

  public recordGate4LogCollected(): QuestObjective[] {
    return this.bump('ch1_gate4_log', 1);
  }

  public recordKill(isBoss: boolean, bossSectorId?: string): QuestObjective[] {
    const out: QuestObjective[] = [];
    out.push(...this.bump('ch1_patrol_clearance', 1));
    for (const q of this.objectives) {
      if (!q.repeatable || q.status !== 'active') continue;
      const attemptNum = Math.max(1, Number.parseInt(q.id.split('#')[1] ?? '1', 10) || 1);
      const spec = resolveRepeatableContractSpec(attemptNum, 5);
      if (spec.kind === 'kills' || (isBoss && spec.kind === 'boss_kills')) {
        out.push(...this.bump(q.id, 1));
      }
    }
    if (isBoss) {
      if (bossSectorId === 'jlab_tormenta') {
        out.push(...this.bump('ch4_boss_koko', 1));
      } else if (bossSectorId === 'poligono_sal') {
        out.push(...this.bump('ch3_boss_rodrigo', 1));
      } else {
        out.push(...this.bump('ch1_boss_sal', 1));
      }
    }
    return out;
  }

  public recordHeadshot(): QuestObjective[] {
    const out: QuestObjective[] = [];
    for (const q of this.objectives) {
      if (!q.repeatable || q.status !== 'active') continue;
      const attemptNum = Math.max(1, Number.parseInt(q.id.split('#')[1] ?? '1', 10) || 1);
      const spec = resolveRepeatableContractSpec(attemptNum, 5);
      if (spec.kind === 'headshots') {
        out.push(...this.bump(q.id, 1));
      }
    }
    return out;
  }

  public recordLootValue(totalLootValue: number): QuestObjective[] {
    const out: QuestObjective[] = [];
    for (const q of this.objectives) {
      if (!q.repeatable || q.status !== 'active') continue;
      const attemptNum = Math.max(1, Number.parseInt(q.id.split('#')[1] ?? '1', 10) || 1);
      const spec = resolveRepeatableContractSpec(attemptNum, 5);
      if (spec.kind === 'extract_value' && totalLootValue > q.current) {
        out.push(...this.bump(q.id, totalLootValue - q.current));
      }
    }
    return out;
  }

  public recordStormCoreShutdown(): QuestObjective[] {
    return this.bump('ch4_storm_core', 1);
  }

  public recordMinerSabotaged(): QuestObjective[] {
    return this.bump('ch3_miners_sabotage', 1);
  }

  public recordPayrollCollected(): QuestObjective[] {
    return this.bump('ch3_corsa_payroll', 1);
  }

  public recordContainerOpened(): QuestObjective[] {
    const out: QuestObjective[] = [];
    for (const q of this.objectives) {
      if (q.repeatable && q.status === 'active') {
        const attemptNum = Math.max(1, Number.parseInt(q.id.split('#')[1] ?? '1', 10) || 1);
        const spec = resolveRepeatableContractSpec(attemptNum, 5);
        if (spec.kind === 'containers') {
          out.push(...this.bump(q.id, 1));
        }
      }
    }
    return out;
  }

  private bump(id: string, delta: number): QuestObjective[] {
    const newly: QuestObjective[] = [];
    for (const q of this.objectives) {
      if (q.id !== id || q.status !== 'active') continue;
      if (q.completed) continue;
      q.current = Math.min(q.target, q.current + delta);
      if (q.current >= q.target && !this.notifiedReady.has(q.id)) {
        q.completed = true;
        this.notifiedReady.add(q.id);
        newly.push(q);
      }
    }
    return newly;
  }
}
