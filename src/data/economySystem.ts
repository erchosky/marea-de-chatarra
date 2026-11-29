import { getOriginalIcon } from '../core/icons';
import type {
  BackpackId,
  BlackMarketOffer,
  PlayerProfile,
  RaidStats,
  SectorId,
  TotemId,
  WeaponModId,
} from '../game/types';
import { BACKPACK_CATALOG, BLUEPRINT_CATALOG, TOTEM_CATALOG } from './buildSystem';
import { createSeededRng, makeLootItem, WEAPON_MOD_CATALOG } from './catalog';

export interface ShowcaseMilestoneDef {
  id: string;
  title: string;
  description: string;
  bonusCash: number;
  check: (p: PlayerProfile) => boolean;
}

/** Persistent Hideout Vitrina milestones granting long-term collection goals & retention rewards. */
export const SHOWCASE_MILESTONES: ShowcaseMilestoneDef[] = [
  {
    id: 'vit_first_boss',
    title: 'Sindicato Armado',
    description: 'Manda al hoyo al menos a 1 Jefe de Sector en incursión real.',
    bonusCash: 450,
    check: (p) => p.bossKills >= 1,
  },
  {
    id: 'vit_arsenal_4',
    title: 'Síndrome de Estocolmo Armero',
    description: 'Reúne 4 armas distintas desbloqueadas en tu taquilla clandestina.',
    bonusCash: 550,
    check: (p) => p.ownedWeapons.length >= 4,
  },
  {
    id: 'vit_arsenal_all',
    title: 'Coleccionista de Chatarra Letal',
    description: 'Desbloquea las 7 armas principales del puerto (sin declarar a Hacienda).',
    bonusCash: 1200,
    check: (p) => p.ownedWeapons.length >= 7,
  },
  {
    id: 'vit_totem_pair',
    title: 'Chamán de Polígono',
    description: 'Consigue al menos 2 Tótems de brujería cutre en tu colección.',
    bonusCash: 500,
    check: (p) => (p.ownedTotems?.length ?? 0) >= 2,
  },
  {
    id: 'vit_codex_6',
    title: 'Cotilla Oficial de Puerto Junco',
    description: 'Fisgonea al menos 4 notas o circulares vergonzosas por los sectores.',
    bonusCash: 500,
    check: (p) => (p.campaign.worldState.discoveredNoteIds?.length ?? 0) >= 4,
  },
  {
    id: 'vit_stealth_master',
    title: 'Rata Sin Papeles ni Ruido',
    description: 'Completa una extracción sin activar ninguna alarma como un auténtico escaqueado.',
    bonusCash: 600,
    check: (p) => (p.stats?.stealthExtracts ?? 0) >= 1,
  },
];

export function evaluateShowcaseMilestones(profile: PlayerProfile): ShowcaseMilestoneDef[] {
  const unlockedIds = new Set(profile.showcaseMilestones ?? []);
  const newlyUnlocked: ShowcaseMilestoneDef[] = [];
  for (const m of SHOWCASE_MILESTONES) {
    if (!unlockedIds.has(m.id) && m.check(profile)) {
      unlockedIds.add(m.id);
      newlyUnlocked.push(m);
    }
  }
  profile.showcaseMilestones = Array.from(unlockedIds);
  return newlyUnlocked;
}

export interface ContractFlavorSpec {
  id: string;
  kind: 'containers' | 'kills' | 'headshots' | 'extract_value' | 'boss_kills';
  title: string;
  description: string;
  target: number;
  rewardExp: number;
  rewardCash: number;
}

/**
 * Keeps contract #1 identical for onboarding/regression compatibility and rotates varied tactical
 * contracts for subsequent repeatable attempts (#2+).
 */
export function resolveRepeatableContractSpec(
  attemptNumber: number,
  chapter = 1
): ContractFlavorSpec {
  if (attemptNumber <= 1) {
    return {
      id: `contract_salvage#${attemptNumber}`,
      kind: 'containers',
      title: 'Contrato Libre · Barrido de Suministros',
      description:
        'Contrato repetible de Mara: abre 3 contenedores distintos en una incursión y vuelve con vida para recibir prima logística.',
      target: 3,
      rewardExp: 250,
      rewardCash: 360,
    };
  }

  const pool: Array<Omit<ContractFlavorSpec, 'id'>> = [
    {
      kind: 'containers',
      title: 'Contrato · Rebusca en Basura Ajena',
      description: 'Desvalija 4 contenedores distintos en cualquier sector y vuelve antes de que te demanden.',
      target: 4,
      rewardExp: 310,
      rewardCash: 430,
    },
    {
      kind: 'kills',
      title: 'Contrato · Recorte de Plantilla',
      description: 'Manda al limbo burocrático a 4 enemigos en una misma incursión y extrae.',
      target: 4,
      rewardExp: 340,
      rewardCash: 460,
    },
    {
      kind: 'headshots',
      title: 'Contrato · Dolor de Cabeza Gratis',
      description: 'Mete 2 tiros limpios en toda la testa y regresa al Andén 6.',
      target: 2,
      rewardExp: 360,
      rewardCash: 500,
    },
    {
      kind: 'extract_value',
      title: 'Contrato · Contrabando con Clase',
      description: 'Saca al menos 1.400 ¤ en botín de dudosa procedencia en una sola incursión.',
      target: 1400,
      rewardExp: 390,
      rewardCash: 540,
    },
  ];

  if (chapter >= 2) {
    pool.push({
      kind: 'boss_kills',
      title: 'Contrato · Ajuste con el Juez',
      description: 'Tumba a cualquier Jefe de Sector y vuelve entero para cobrar el sobre en B.',
      target: 1,
      rewardExp: 580,
      rewardCash: 820,
    });
  }

  const chosen = pool[(attemptNumber - 2) % pool.length];
  return {
    id: `contract_salvage#${attemptNumber}`,
    ...chosen,
  };
}

function makeSeedHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) + 1;
}

function pickSeeded<T>(items: readonly T[], rand: () => number): T {
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(rand() * items.length)));
  return items[idx];
}

/** Generates rotating Black Market & Barter offers inspired by Duckov's BlackMarket & Mystery Merchant. */
export function generateBlackMarketOffers(
  refreshKey: string,
  blackMarketLevel = 0,
  chapter = 1
): BlackMarketOffer[] {
  const rng = makeSeedHash(refreshKey + ':' + blackMarketLevel + ':' + chapter);
  const rand = createSeededRng(rng);
  const offers: BlackMarketOffer[] = [];

  // 1. Rotating Totem Slot
  const totemIds = Object.keys(TOTEM_CATALOG) as TotemId[];
  const t1 = TOTEM_CATALOG[pickSeeded(totemIds, rand)];
  const discount = Math.max(0.78, 1 - blackMarketLevel * 0.08);
  offers.push({
    id: `bm_totem_${t1.id}_${refreshKey}`,
    itemId: `item_${t1.id}`,
    kind: 'totem',
    name: t1.name,
    description: `${t1.description} (${t1.shortTag})`,
    icon: getOriginalIcon('totem'),
    cashPrice: Math.round(t1.price * discount),
    stock: 1,
    quality: t1.tier === 'Reliquia' ? 5 : 4,
    payloadKey: t1.id,
  });

  // 2. Rotating Backpack Slot
  const bpIds: BackpackId[] =
    chapter >= 3
      ? ['bp_scav', 'bp_lightwing', 'bp_expedition', 'bp_storm']
      : ['bp_scav', 'bp_lightwing', 'bp_expedition'];
  const bp = BACKPACK_CATALOG[pickSeeded(bpIds, rand)];
  offers.push({
    id: `bm_bp_${bp.id}_${refreshKey}`,
    itemId: `item_${bp.id}`,
    kind: 'backpack_gear',
    name: bp.name,
    description: bp.description,
    icon: getOriginalIcon('backpack_gear'),
    cashPrice: Math.round(bp.price * discount),
    stock: 1,
    quality: 4,
    payloadKey: bp.id,
  });

  // 3. Special Ammo & Medical Cache
  const ammoChoice = rand() < 0.5 ? 'inc' : 'hp';
  offers.push({
    id: `bm_ammo_${ammoChoice}_${refreshKey}`,
    itemId: ammoChoice === 'inc' ? 'item_ammo_inc' : 'item_ammo_hp',
    kind: ammoChoice === 'inc' ? 'ammo_inc' : 'ammo_hp',
    name: ammoChoice === 'inc' ? 'Caja Incendiaria INC (×40)' : 'Caja Punta Hueca HP (×40)',
    description:
      ammoChoice === 'inc'
        ? 'Lote militar incendiario de contrabando. Quema 3.6 s por impacto.'
        : 'Lote de expansión controlada: +24% daño y sangrado.',
    icon: getOriginalIcon(ammoChoice === 'inc' ? 'ammo_inc' : 'ammo_hp'),
    cashPrice: Math.round(320 * discount),
    stock: 3,
    quality: 4,
    payloadKey: ammoChoice,
  });

  // 4. Barter Deal #1 (Rare Mod or Blueprint using extracted collectibles!)
  const newModPool: WeaponModId[] = ['tac_stock', 'heavy_barrel', 'laser_grip', 'thermal_optic'];
  const chosenModId = pickSeeded(newModPool, rand);
  const mDef = WEAPON_MOD_CATALOG.find((m) => m.id === chosenModId) ?? WEAPON_MOD_CATALOG[0];
  offers.push({
    id: `bm_barter_mod_${mDef.id}_${refreshKey}`,
    itemId: `mod_${mDef.id}`,
    kind: 'mod',
    name: `Trueque: ${mDef.name}`,
    description: `${mDef.statsSummary}. Acepta 1 Reloj de Contrabandista.`,
    icon: mDef.icon,
    cashPrice: Math.round(mDef.price * discount),
    barterItemId: 'item_val_watch',
    barterItemLabel: '1× Reloj de Contrabandista',
    barterCount: 1,
    stock: 1,
    quality: 5,
    payloadKey: mDef.id,
  });

  // 5. Blueprint or Reliquia Barter Deal
  const bpKeys = Object.keys(BLUEPRINT_CATALOG);
  const bpKey = pickSeeded(bpKeys, rand);
  const bpDef = BLUEPRINT_CATALOG[bpKey];
  offers.push({
    id: `bm_barter_bp_${bpKey}_${refreshKey}`,
    itemId: `item_${bpKey}`,
    kind: 'blueprint',
    name: bpDef.name,
    description: bpDef.resultLabel,
    icon: getOriginalIcon('blueprint'),
    cashPrice: Math.round(1450 * discount),
    barterItemId: 'item_val_phone',
    barterItemLabel: '1× Teléfono Encriptado',
    barterCount: 1,
    stock: 1,
    quality: 5,
    payloadKey: bpKey,
  });

  if (blackMarketLevel >= 1) {
    const relic = TOTEM_CATALOG.totem_hemostat;
    offers.push({
      id: `bm_vip_hemo_${refreshKey}`,
      itemId: `item_${relic.id}`,
      kind: 'totem',
      name: `Lote VIP · ${relic.name}`,
      description: relic.description,
      icon: getOriginalIcon('totem'),
      cashPrice: Math.round(relic.price * discount),
      barterItemId: 'item_val_ring',
      barterItemLabel: '1× Anillo de Sello Salino',
      barterCount: 1,
      stock: 1,
      quality: 5,
      payloadKey: relic.id,
    });
  }

  return offers;
}

export function ensureBlackMarketOffers(profile: PlayerProfile, dayOrCycleKey: string): BlackMarketOffer[] {
  const lvl = profile.campaign.baseUpgrades?.blackMarketLevel ?? 0;
  const targetKey = `${dayOrCycleKey}_bm${lvl}_ch${profile.chapter}`;
  if (
    !profile.blackMarketOffers ||
    profile.blackMarketOffers.length === 0 ||
    profile.blackMarketRefreshKey !== targetKey
  ) {
    profile.blackMarketOffers = generateBlackMarketOffers(dayOrCycleKey, lvl, profile.chapter);
    profile.blackMarketRefreshKey = targetKey;
  }
  return profile.blackMarketOffers;
}

export function countItemInPools(profile: PlayerProfile, itemId: string): number {
  let count = 0;
  for (const list of [profile.backpack, profile.safeBox, profile.stash]) {
    for (const it of list) {
      if (it.itemId === itemId) count += Math.max(1, it.amount || 1);
    }
  }
  return count;
}

export function consumeBarterItems(profile: PlayerProfile, itemId: string, needed: number): boolean {
  if (countItemInPools(profile, itemId) < needed) return false;
  let remaining = needed;
  for (const list of [profile.stash, profile.backpack, profile.safeBox]) {
    for (let i = list.length - 1; i >= 0 && remaining > 0; i--) {
      const item = list[i];
      if (item.itemId !== itemId) continue;
      const amount = Math.max(1, item.amount || 1);
      const used = Math.min(amount, remaining);
      if (used === amount) list.splice(i, 1);
      else item.amount = amount - used;
      remaining -= used;
    }
  }
  return remaining === 0;
}

export function grantBlackMarketOffer(
  profile: PlayerProfile,
  offer: BlackMarketOffer,
  useBarter: boolean
): { ok: boolean; msg: string } {
  if (offer.stock <= 0) return { ok: false, msg: 'Lote agotado hasta el próximo relevo.' };

  if (useBarter) {
    if (!offer.barterItemId || !offer.barterCount) {
      return { ok: false, msg: 'Esta oferta no acepta trueque.' };
    }
    if (!consumeBarterItems(profile, offer.barterItemId, offer.barterCount)) {
      return { ok: false, msg: `Necesitas ${offer.barterItemLabel} en mochila o taquilla.` };
    }
  } else {
    if (profile.rubles < offer.cashPrice) {
      return { ok: false, msg: `Saldo insuficiente (necesitas ${offer.cashPrice} ¤).` };
    }
    profile.rubles -= offer.cashPrice;
  }

  if (offer.kind === 'totem') {
    const tid = offer.payloadKey as TotemId;
    profile.ownedTotems = profile.ownedTotems ?? [];
    if (!profile.ownedTotems.includes(tid)) profile.ownedTotems.push(tid);
    profile.equippedTotems = profile.equippedTotems ?? [];
    if (profile.equippedTotems.length < 2 && !profile.equippedTotems.includes(tid)) {
      profile.equippedTotems.push(tid);
    }
  } else if (offer.kind === 'backpack_gear') {
    const bpId = offer.payloadKey as BackpackId;
    profile.ownedBackpackIds = profile.ownedBackpackIds ?? ['bp_courier'];
    if (!profile.ownedBackpackIds.includes(bpId)) profile.ownedBackpackIds.push(bpId);
    profile.equippedBackpackId = bpId;
  } else if (offer.kind === 'blueprint') {
    profile.unlockedBlueprints = profile.unlockedBlueprints ?? [];
    if (!profile.unlockedBlueprints.includes(offer.payloadKey)) {
      profile.unlockedBlueprints.push(offer.payloadKey);
    }
  } else if (offer.kind === 'mod') {
    const modId = offer.payloadKey as WeaponModId;
    if (!profile.ownedMods.includes(modId)) profile.ownedMods.push(modId);
  } else if (offer.kind === 'ammo_inc') {
    profile.ammoReserves = profile.ammoReserves ?? { inc: 0, hp: 0 };
    profile.ammoReserves.inc += 40;
  } else if (offer.kind === 'ammo_hp') {
    profile.ammoReserves = profile.ammoReserves ?? { inc: 0, hp: 0 };
    profile.ammoReserves.hp += 40;
  } else {
    profile.stash.push(
      makeLootItem('valuable', {
        itemId: offer.itemId,
        id: 9700,
        name: offer.name,
        description: offer.description,
        value: offer.cashPrice,
        weight: 0.3,
        quality: offer.quality,
        icon: offer.icon,
      })
    );
  }

  offer.stock = Math.max(0, offer.stock - 1);
  return { ok: true, msg: `${offer.name} entregado a tu equipamiento.` };
}

/** Generates actionable tactical advice when a raid goes south ("Death Coach"). */
export function buildDeathCoachTips(params: {
  outcome: 'extracted' | 'dead' | 'abandoned' | 'interrupted';
  stats: RaidStats;
  sectorId: SectorId;
  wasBleeding: boolean;
  hadFracture: boolean;
  hadArmor: boolean;
  hadMedkit: boolean;
  overweight: boolean;
}): string[] {
  if (params.outcome === 'extracted') return [];
  const tips: string[] = [];
  if (params.wasBleeding) {
    tips.push('Te desangraste entero por listo: lleva Vendas [3] o Botiquín a mano y úsalos a cubierto en vez de mirar el paisaje.');
  }
  if (params.hadFracture) {
    tips.push('Fuiste cojeando (-22% velocidad) con una fractura abierta: mete Férulas o Pastillas de Calma antes de hacerte el valiente en Veterano/Furia.');
  }
  if (!params.hadArmor && params.sectorId !== 'zona_cero') {
    tips.push('Saliste en pelotas donde disparan de verdad: pilla Chaleco Nv.2-4 en el bazar o equipate el Tótem Égida.');
  }
  if (!params.hadMedkit) {
    tips.push('Sin curas en la barra al palmar: fabrícate un Botiquín o Inyector antes de volver a morir con glamour.');
  }
  if (params.overweight) {
    tips.push('Cargado como un burro con veinte tostadoras: pulsa [X] para soltar la mochila en tiroteos o pilla una Mochila mayor.');
  }
  const hitRate =
    params.stats.shotsFired > 5 ? params.stats.shotsHit / params.stats.shotsFired : 1;
  if (hitRate < 0.28) {
    tips.push('No le das ni a un autobús parado (<28% puntería): agáchate [C] tras cobertura y apunta con [Clic Derecho], crack.');
  }
  if ((params.stats.damageTaken ?? 0) > 0 && (params.stats.spottedCount ?? 0) >= 3) {
    tips.push('Alertaste a todo el vecindario y sus primos: usa prismáticos [4/rueda] o el Supresor de Muelle para ir uno a uno.');
  }
  if (tips.length === 0) {
    tips.push('Cúbrete en las esquinas, mete lo caro en la Caja Segura al instante y deja de esprintar directo al matadero.');
  }
  return tips.slice(0, 3);
}
