import type {
  AmmoTypeId,
  BackpackDef,
  BackpackId,
  DifficultyId,
  LootItem,
  TotemDef,
  TotemId,
  WeightTier,
} from '../game/types';

export interface DifficultyTuning {
  id: DifficultyId;
  name: string;
  subtitle: string;
  damageFactorToPlayer: number;
  enemyHealthFactor: number;
  enemyReactionFactor: number;
  enemySpreadFactor: number;
  lootValueMultiplier: number;
  extractionTimeMultiplier: number;
  advancedDebuffMode: boolean;
}

/**
 * Difficulty rulesets inspired by Escape from Duckov's Ruleset system.
 * Scaling rewards risk without breaking baseline Estándar balance.
 */
export const DIFFICULTY_TUNINGS: Record<DifficultyId, DifficultyTuning> = {
  explorador: {
    id: 'explorador',
    name: 'Modo Turista',
    subtitle: 'La Guardia dispara mirando el TikTok, menos pupa y extracción exprés.',
    damageFactorToPlayer: 0.72,
    enemyHealthFactor: 0.85,
    enemyReactionFactor: 1.26,
    enemySpreadFactor: 1.3,
    lootValueMultiplier: 0.9,
    extractionTimeMultiplier: 0.85,
    advancedDebuffMode: false,
  },
  estandar: {
    id: 'estandar',
    name: 'Estándar',
    subtitle: 'La experiencia normal de Puerto Junco: balas justas y burocracia moderada.',
    damageFactorToPlayer: 1.0,
    enemyHealthFactor: 1.0,
    enemyReactionFactor: 1.0,
    enemySpreadFactor: 1.0,
    lootValueMultiplier: 1.0,
    extractionTimeMultiplier: 1.0,
    advancedDebuffMode: false,
  },
  veterano: {
    id: 'veterano',
    name: 'Veterano Quemado',
    subtitle: 'Puntería cabrona, te parten los huesos si te rozan y +25% botín en B.',
    damageFactorToPlayer: 1.22,
    enemyHealthFactor: 1.15,
    enemyReactionFactor: 0.84,
    enemySpreadFactor: 0.86,
    lootValueMultiplier: 1.25,
    extractionTimeMultiplier: 1.1,
    advancedDebuffMode: true,
  },
  furia: {
    id: 'furia',
    name: 'Furia Duckov',
    subtitle: 'Masoquismo puro, fracturas cada dos pasos, IA con café doble y +50% pasta.',
    damageFactorToPlayer: 1.48,
    enemyHealthFactor: 1.35,
    enemyReactionFactor: 0.7,
    enemySpreadFactor: 0.72,
    lootValueMultiplier: 1.5,
    extractionTimeMultiplier: 1.2,
    advancedDebuffMode: true,
  },
};

export function getDifficultyTuning(id?: DifficultyId): DifficultyTuning {
  return DIFFICULTY_TUNINGS[id ?? 'estandar'] ?? DIFFICULTY_TUNINGS.estandar;
}

export interface SpecialAmmoSpec {
  id: AmmoTypeId;
  shortLabel: string;
  name: string;
  description: string;
  damageMult: number;
  apBonus: number;
  apBreakMult: number;
  bleedChance: number;
  burnDurationSec: number;
}

/** Special ammunition types inspired by Escape from Duckov's Bullet tiers. */
export const SPECIAL_AMMO_SPECS: Record<AmmoTypeId, SpecialAmmoSpec> = {
  std: {
    id: 'std',
    shortLabel: 'STD',
    name: 'Munición Estándar',
    description: 'Calibre reglamentario equilibrado e ilimitado para no quedarte vendido.',
    damageMult: 1.0,
    apBonus: 0,
    apBreakMult: 1.0,
    bleedChance: 0,
    burnDurationSec: 0,
  },
  ap: {
    id: 'ap',
    shortLabel: 'AP',
    name: 'Munición Perforante (AP)',
    description: '+2.5 perforación y +30% ruptura de blindaje contra chalecos pesados.',
    damageMult: 0.96,
    apBonus: 2.5,
    apBreakMult: 1.3,
    bleedChance: 0,
    burnDurationSec: 0,
  },
  inc: {
    id: 'inc',
    shortLabel: 'INC',
    name: 'Trazadora Incendiaria (INC)',
    description: 'Prende al objetivo durante 3.6 s (daño térmico continuo que ignora blindaje).',
    damageMult: 0.88,
    apBonus: 0.6,
    apBreakMult: 1.15,
    bleedChance: 0.08,
    burnDurationSec: 3.6,
  },
  hp: {
    id: 'hp',
    shortLabel: 'HP',
    name: 'Punta Hueca (HP)',
    description: '+24% daño directo y hemorragia alta contra objetivos poco blindados (-1.0 perf.).',
    damageMult: 1.24,
    apBonus: -1.0,
    apBreakMult: 0.75,
    bleedChance: 0.48,
    burnDurationSec: 0,
  },
};

export const TOTEM_CATALOG: Record<TotemId, TotemDef> = {
  totem_aegis: {
    id: 'totem_aegis',
    name: 'Tótem Égida de Plomo',
    tier: 'Común',
    shortTag: '+Blindaje / -Sangrado',
    description: 'Trozo de hierro de barco pesquero colgado al cuello. Para balas, aunque andes como un pingüino con ciática.',
    pros: ['+1.5 blindaje corporal efectivo', '-25% duración de sangrado'],
    cons: ['-5% velocidad de movimiento'],
    icon: 'totem',
    price: 950,
    armorBonus: 1.5,
    bleedDurationMult: 0.75,
    speedMult: 0.95,
  },
  totem_assault: {
    id: 'totem_assault',
    name: 'Tótem Muelle de Asalto',
    tier: 'Táctico',
    shortTag: '+Daño / +Estabilidad',
    description: 'Muelle robado del asiento del Opel Corsa de Don Rodrigo. Estabiliza ráfagas por pura inercia cuñada.',
    pros: ['+12% daño con armas de fuego', '-15% dispersión al caminar'],
    cons: [],
    icon: 'totem',
    price: 1650,
    damageMult: 1.12,
    moveScatterMult: 0.85,
  },
  totem_marathon: {
    id: 'totem_marathon',
    name: 'Tótem Zancada de Muelle',
    tier: 'Común',
    shortTag: '+Velocidad / +Dash',
    description: 'Amuleto de caucho oloroso para salir echando leches cuando se pone feo el tiroteo.',
    pros: ['+10% velocidad base', '+25% estamina máxima', '-20% coste de dash'],
    cons: [],
    icon: 'totem',
    price: 1100,
    speedMult: 1.1,
    staminaMult: 1.25,
    dashCostMult: 0.8,
  },
  totem_edge: {
    id: 'totem_edge',
    name: 'Tótem Filo Cortosal',
    tier: 'Táctico',
    shortTag: 'Build Cuerpo a Cuerpo',
    description: 'Navaja de estibador cabreado: conviértete en el tarado del cuchillo que todos odian en el metro.',
    pros: ['+40% daño de cuchillo', 'Cura +14 PV al matar cuerpo a cuerpo', '-18% recarga de dash'],
    cons: [],
    icon: 'totem',
    price: 1450,
    meleeDamageMult: 1.4,
    meleeKillHeal: 14,
    dashCooldownMult: 0.82,
  },
  totem_vulture: {
    id: 'totem_vulture',
    name: 'Tótem Carroñero de Carga',
    tier: 'Táctico',
    shortTag: '+Peso / +Saqueo',
    description: 'Gancho de carnicero para llevarte hasta el cobre de las paredes sin quejarte de la lumbalgia.',
    pros: ['+8 kg límite de peso cómodo', '+15% valor de chatarra y objetos', '-18% tiempo de registro'],
    cons: [],
    icon: 'totem',
    price: 1750,
    maxWeightBonusKg: 8,
    sellValueMult: 1.15,
    searchSpeedMult: 0.82,
  },
  totem_hemostat: {
    id: 'totem_hemostat',
    name: 'Tótem Torniquete de Lina',
    tier: 'Reliquia',
    shortTag: 'Anti-Fractura / +Cura',
    description: 'Sello médico robado del botiquín de concejales. Se ríe en la cara de las fracturas.',
    pros: ['Inmunidad a fracturas', '+30% velocidad de curación', '+1.0 PV/s fuera de combate'],
    cons: [],
    icon: 'totem',
    price: 2200,
    fractureImmune: true,
    healSpeedMult: 1.3,
    outOfCombatRegenPerSec: 1.0,
  },
  totem_sniper: {
    id: 'totem_sniper',
    name: 'Tótem Lente de Ojo Seco',
    tier: 'Reliquia',
    shortTag: '+Alcance / +Crítico lejano',
    description: 'Monóculo de cotilla supremo para borrar enemigos del mapa antes de que carguen la textura.',
    pros: ['+22% alcance de bala', '+0.28x daño crítico'],
    cons: ['-4% velocidad de movimiento'],
    icon: 'totem',
    price: 2100,
    rangeMult: 1.22,
    farCritBonus: 0.28,
    speedMult: 0.96,
  },
  totem_storm: {
    id: 'totem_storm',
    name: 'Tótem Pararrayos J-Lab',
    tier: 'Reliquia',
    shortTag: '+Res. Tormenta / +Recarga',
    description: 'Cacharro robado de Laboratorio J que hace de pararrayos mientras Koko llora por su factura eléctrica.',
    pros: ['+45% resistencia a tormenta eléctrica', '+12% velocidad de recarga'],
    cons: [],
    icon: 'totem',
    price: 2450,
    stormResistBonus: 0.45,
    reloadSpeedBonus: 0.12,
  },
};

export const BACKPACK_CATALOG: Record<BackpackId, BackpackDef> = {
  bp_courier: {
    id: 'bp_courier',
    name: 'Mochila de Reparto Base',
    description: 'Mochila de Glovo descolorida del búnker. Cumple el expediente sin pedir convenio.',
    icon: 'backpack_gear',
    price: 0,
    extraSlots: 0,
    maxWeightKg: 26,
    speedMult: 1.0,
    dashCostMult: 1.0,
    armorBonus: 0,
    stormProtection: 0,
  },
  bp_scav: {
    id: 'bp_scav',
    name: 'Mochila Táctica de Lona',
    description: 'Bolsillos gigantes para meter chatarra ajena sin parecer sospechoso (+2 huecos, 32 kg).',
    icon: 'backpack_gear',
    price: 1150,
    extraSlots: 2,
    maxWeightKg: 32,
    speedMult: 0.99,
    dashCostMult: 1.0,
    armorBonus: 0.15,
    stormProtection: 0.05,
  },
  bp_lightwing: {
    id: 'bp_lightwing',
    name: 'Mochila Alas Ligeras',
    description: 'Para huir antes que nadie cuando empiezan los tiros: +8% velocidad y dash barato.',
    icon: 'backpack_gear',
    price: 1550,
    extraSlots: 1,
    maxWeightKg: 24,
    speedMult: 1.08,
    dashCostMult: 0.85,
    armorBonus: 0,
    stormProtection: 0,
  },
  bp_expedition: {
    id: 'bp_expedition',
    name: 'Mochila Blindada de Expedición',
    description: 'Bunker con cremalleras (+4 huecos, 40 kg): ideal para llevarte hasta el cobre de los muros.',
    icon: 'backpack_gear',
    price: 2400,
    extraSlots: 4,
    maxWeightKg: 40,
    speedMult: 0.95,
    dashCostMult: 1.08,
    armorBonus: 0.65,
    stormProtection: 0.08,
  },
  bp_storm: {
    id: 'bp_storm',
    name: 'Mochila Sellada J-Lab',
    description: 'Aislante espacial robado de J-Lab (+3 huecos, +35% prot. tormenta) por si brilla el cielo.',
    icon: 'backpack_gear',
    price: 2900,
    extraSlots: 3,
    maxWeightKg: 35,
    speedMult: 1.0,
    dashCostMult: 0.96,
    armorBonus: 0.35,
    stormProtection: 0.35,
  },
};

export interface BlueprintDef {
  id: string;
  name: string;
  description: string;
  resultLabel: string;
}

export const BLUEPRINT_CATALOG: Record<string, BlueprintDef> = {
  bp_armor_storm_craft: {
    id: 'bp_armor_storm_craft',
    name: 'Plano: Chaleco Sellado Tormenta',
    description: 'Esquemas industriales del Laboratorio J para ensamblar blindaje dieléctrico en tu mesa.',
    resultLabel: 'Desbloquea fabricación de Chaleco Tormenta + Botiquín Quirúrgico en Mesa.',
  },
  bp_weapon_aug_craft: {
    id: 'bp_weapon_aug_craft',
    name: 'Plano: Fusil Táctico AUG',
    description: 'Plantilla de fresado de precisión para ensamblar un AUG completo y munición INC/HP.',
    resultLabel: 'Desbloquea fabricación de Fusil AUG + lote de Munición Trazadora.',
  },
  bp_totem_craft: {
    id: 'bp_totem_craft',
    name: 'Plano: Tótems de Campaña',
    description: 'Manual de los Baliceros para forjar Tótems tácticos reutilizables en la Mesa de Teo.',
    resultLabel: 'Desbloquea fabricación de Tótem Filo Cortosal y Tótem Carroñero.',
  },
};

export interface AggregatedBuildModifiers {
  speedMult: number;
  damageMult: number;
  armorBonus: number;
  stormProtectionBonus: number;
  staminaMult: number;
  dashCostMult: number;
  dashCooldownMult: number;
  meleeDamageMult: number;
  meleeKillHeal: number;
  maxWeightKg: number;
  extraBackpackSlots: number;
  sellValueMult: number;
  searchSpeedMult: number;
  moveScatterMult: number;
  bleedDurationMult: number;
  fractureImmune: boolean;
  healSpeedMult: number;
  outOfCombatRegenPerSec: number;
  rangeMult: number;
  farCritBonus: number;
  reloadSpeedBonus: number;
}

export function aggregateBuildModifiers(
  equippedTotems: TotemId[] | undefined,
  backpackId: BackpackId | undefined
): AggregatedBuildModifiers {
  const bp = BACKPACK_CATALOG[backpackId ?? 'bp_courier'] ?? BACKPACK_CATALOG.bp_courier;
  const out: AggregatedBuildModifiers = {
    speedMult: bp.speedMult,
    damageMult: 1.0,
    armorBonus: bp.armorBonus,
    stormProtectionBonus: bp.stormProtection,
    staminaMult: 1.0,
    dashCostMult: bp.dashCostMult,
    dashCooldownMult: 1.0,
    meleeDamageMult: 1.0,
    meleeKillHeal: 0,
    maxWeightKg: bp.maxWeightKg,
    extraBackpackSlots: bp.extraSlots,
    sellValueMult: 1.0,
    searchSpeedMult: 1.0,
    moveScatterMult: 1.0,
    bleedDurationMult: 1.0,
    fractureImmune: false,
    healSpeedMult: 1.0,
    outOfCombatRegenPerSec: 0,
    rangeMult: 1.0,
    farCritBonus: 0,
    reloadSpeedBonus: 0,
  };

  for (const tid of equippedTotems ?? []) {
    const t = TOTEM_CATALOG[tid];
    if (!t) continue;
    if (t.speedMult) out.speedMult *= t.speedMult;
    if (t.damageMult) out.damageMult *= t.damageMult;
    if (t.armorBonus) out.armorBonus += t.armorBonus;
    if (t.stormResistBonus) out.stormProtectionBonus += t.stormResistBonus;
    if (t.staminaMult) out.staminaMult *= t.staminaMult;
    if (t.dashCostMult) out.dashCostMult *= t.dashCostMult;
    if (t.dashCooldownMult) out.dashCooldownMult *= t.dashCooldownMult;
    if (t.meleeDamageMult) out.meleeDamageMult *= t.meleeDamageMult;
    if (t.meleeKillHeal) out.meleeKillHeal += t.meleeKillHeal;
    if (t.maxWeightBonusKg) out.maxWeightKg += t.maxWeightBonusKg;
    if (t.sellValueMult) out.sellValueMult *= t.sellValueMult;
    if (t.searchSpeedMult) out.searchSpeedMult *= t.searchSpeedMult;
    if (t.moveScatterMult) out.moveScatterMult *= t.moveScatterMult;
    if (t.bleedDurationMult) out.bleedDurationMult *= t.bleedDurationMult;
    if (t.fractureImmune) out.fractureImmune = true;
    if (t.healSpeedMult) out.healSpeedMult *= t.healSpeedMult;
    if (t.outOfCombatRegenPerSec) out.outOfCombatRegenPerSec += t.outOfCombatRegenPerSec;
    if (t.rangeMult) out.rangeMult *= t.rangeMult;
    if (t.farCritBonus) out.farCritBonus += t.farCritBonus;
    if (t.reloadSpeedBonus) out.reloadSpeedBonus += t.reloadSpeedBonus;
  }

  return out;
}

export interface WeightState {
  currentKg: number;
  maxKg: number;
  ratio: number;
  tier: WeightTier;
  label: string;
  speedMult: number;
  staminaDrainMult: number;
  dashCostMult: number;
}

/** Computes weight ratio and Escape-from-Duckov-style mobility tiers. */
export function computeWeightState(items: LootItem[], maxWeightKg: number): WeightState {
  let raw = 0;
  for (const item of items) {
    raw += Math.max(0.05, (item.weight ?? 0.3) * Math.max(1, item.amount ?? 1));
  }
  const currentKg = Math.round(raw * 10) / 10;
  const maxKg = Math.max(12, maxWeightKg);
  const ratio = currentKg / maxKg;

  if (ratio <= 0.45) {
    return {
      currentKg,
      maxKg,
      ratio,
      tier: 'agil',
      label: 'Ágil',
      speedMult: 1.05,
      staminaDrainMult: 0.88,
      dashCostMult: 0.9,
    };
  }
  if (ratio <= 0.8) {
    return {
      currentKg,
      maxKg,
      ratio,
      tier: 'normal',
      label: 'Normal',
      speedMult: 1.0,
      staminaDrainMult: 1.0,
      dashCostMult: 1.0,
    };
  }
  if (ratio <= 1.05) {
    return {
      currentKg,
      maxKg,
      ratio,
      tier: 'pesado',
      label: 'Pesado',
      speedMult: 0.9,
      staminaDrainMult: 1.25,
      dashCostMult: 1.18,
    };
  }
  return {
    currentKg,
    maxKg,
    ratio,
    tier: 'sobrepeso',
    label: 'Sobrepeso',
    speedMult: 0.76,
    staminaDrainMult: 1.6,
    dashCostMult: 1.4,
  };
}

export interface DeathCoachContext {
  outcome: 'extracted' | 'dead' | 'abandoned' | 'interrupted';
  sectorId: string;
  difficultyId?: DifficultyId;
  hasBodyArmor: boolean;
  wasBleeding: boolean;
  lowEnergyOrWater: boolean;
  inFloodedCanal: boolean;
  accuracyPct: number;
  shotsFired: number;
  overweight: boolean;
  nearBoss: boolean;
  usedSpecialAmmo: boolean;
}

/** Generates concise actionable coaching feedback after failed or abandoned raids. */
export function buildDeathCoachTips(ctx: DeathCoachContext): string[] {
  if (ctx.outcome === 'extracted' || ctx.outcome === 'interrupted') return [];
  const tips: string[] = [];

  if (ctx.wasBleeding) {
    tips.push('Te desangraste entero por vago: tuviste hemorragia activa y no usaste Vendas en [3] tras cubrirte.');
  }
  if (!ctx.hasBodyArmor) {
    tips.push('Saliste en camiseta de tirantes frente a peña armada: cómprate un chaleco en la Tienda de Andén 6 antes de volver a hacer el ridículo.');
  }
  if (ctx.inFloodedCanal) {
    tips.push('Te comiste la crecida del canal con patatas: haz caso a la sirena o enciende las Bombas antes de chapotear.');
  }
  if (ctx.nearBoss && !ctx.usedSpecialAmmo) {
    tips.push('¿Balas normales contra un jefe blindado? Pulsa [B] para meter AP o Incendiaria, que no le haces ni cosquillas.');
  }
  if (ctx.overweight) {
    tips.push('Moriste por avaricioso cargando veinte tostadoras: pulsa [K] para soltar la mochila cuando empiecen los tiros.');
  }
  if (ctx.lowEnergyOrWater) {
    tips.push('Ibas tieso de agua y comida: tómate una Cantimplora ([5]) antes de ponerte a hacer maratones bajo fuego.');
  }
  if (ctx.shotsFired >= 10 && ctx.accuracyPct < 28) {
    tips.push('Puntería de menos del 28 %, macho: apunta con Click Derecho (ADS) y agáchate ([C]) en vez de vaciar el cargador al aire.');
  }
  if (tips.length === 0) {
    if (ctx.difficultyId === 'veterano' || ctx.difficultyId === 'furia') {
      tips.push('En dificultad alta los enemigos flanquean con mala leche: usa los Prismáticos ([F]) antes de cruzar como pollo sin cabeza.');
    } else {
      tips.push('Mete lo caro en la Caja Segura de 4 huecos ([Tab]) nada más cogerlo y busca muro antes de recargar, crack.');
    }
  }
  return tips.slice(0, 3);
}
