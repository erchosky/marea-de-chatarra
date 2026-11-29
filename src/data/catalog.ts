import { getOriginalIcon } from '../core/icons';
import type {
  ArmorEquip,
  BackpackId,
  CharacterBaseStats,
  ContainerType,
  EnemyPresetRaw,
  GunStats,
  LootItem,
  StarterKitId,
  TotemId,
  WeaponKey,
  WeaponModDef,
  WeaponModId,
} from '../game/types';

export interface WorkbenchRecipeDef {
  id: string;
  name: string;
  desc: string;
  needMat: number;
  cost: number;
  requiresTeoUpgrade?: boolean;
  requiresMedStation?: boolean;
  requiresBlueprint?: string;
  slotsNeeded: number;
}

/** Single source of truth for Teo's Workbench recipes (also shown in Material item tooltips). */
export const WORKBENCH_RECIPES: WorkbenchRecipeDef[] = [
  {
    id: 'craft_ap',
    name: 'Munición Perforante AP (×25)',
    desc: '+2.5 Perforación contra chalecos de la Guardia pagados con tus impuestos. Coste: 1 Material + 100 ¤.',
    needMat: 1,
    cost: 100,
    slotsNeeded: 0,
  },
  {
    id: 'craft_ammo_inc',
    name: 'Trazadora Incendiaria INC (×25)',
    desc: 'Prende enemigos 3.6 s ignorando blindaje (huele a pato asado). Coste: 1 Material + 135 ¤.',
    needMat: 1,
    cost: 135,
    slotsNeeded: 0,
  },
  {
    id: 'craft_ammo_hp',
    name: 'Punta Hueca HP (×25)',
    desc: '+24% daño y sangrado gordo contra becarios sin kevlar. Coste: 1 Material + 115 ¤.',
    needMat: 1,
    cost: 115,
    slotsNeeded: 0,
  },
  {
    id: 'craft_splint',
    name: 'Férula de Inmovilización',
    desc: 'Dos palos y cinta americana para seguir andando con la pata rota (+6 HP). Coste: 1 Material + 65 ¤.',
    needMat: 1,
    cost: 65,
    slotsNeeded: 1,
  },
  {
    id: 'craft_painkiller',
    name: 'Pack 2× Pastillas de Calma',
    desc: 'Anestesia dudosa: ignora fracturas y temblores 45 s para correr hasta la salida. Coste: 1 Material + 95 ¤.',
    needMat: 1,
    cost: 95,
    slotsNeeded: 2,
  },
  {
    id: 'craft_medkit_big',
    name: 'Botiquín de Campaña (G)',
    desc: 'Te recompone entero (+85 HP, corta sangrado y fractura) mejor que la Seguridad Social. Coste: 1 Material + 180 ¤.',
    needMat: 1,
    cost: 180,
    slotsNeeded: 1,
  },
  {
    id: 'craft_grenade',
    name: 'Pack 2× Granada de taller',
    desc: 'Latas rellenas de pólvora y tuercas para cerrar debates sindicales rápido. Coste: 1 Material + 120 ¤.',
    needMat: 1,
    cost: 120,
    slotsNeeded: 2,
  },
  {
    id: 'craft_drink',
    name: 'Pack 2× Tónico de muelle',
    desc: 'Bebida energética turbia de Teo (+Hidratación y 18 s de turbo). Coste: 1 Material + 80 ¤.',
    needMat: 1,
    cost: 80,
    slotsNeeded: 2,
  },
  {
    id: 'craft_ap_teo',
    name: 'Lote Calibrado AP de Teo (×40)',
    desc: 'Balas AP tuneadas tras recuperar sus herramientas buenas de Bajamar. Coste: 1 Material + 80 ¤.',
    needMat: 1,
    cost: 80,
    requiresTeoUpgrade: true,
    slotsNeeded: 0,
  },
  {
    id: 'craft_armor_kit',
    name: 'Refuerzo de Blindaje Exprés',
    desc: 'Soldadura a lo bestia: repara al 100 % y suma +15 durabilidad máxima. Coste: 1 Material + 60 ¤.',
    needMat: 1,
    cost: 60,
    requiresTeoUpgrade: true,
    slotsNeeded: 0,
  },
  {
    id: 'craft_inj_heal',
    name: 'Inyector de Recuperación',
    desc: 'Chute regenerativo (+65 HP en 8s y corta sangrado sin hacer preguntas). Req. Enfermería. Coste: 1 Material + 280 ¤.',
    needMat: 1,
    cost: 280,
    requiresMedStation: true,
    slotsNeeded: 1,
  },
  {
    id: 'craft_inj_armor',
    name: 'Inyector Piel de Piedra',
    desc: 'Te endurece el pellejo (+2.5 Armadura 25s) como un concejal ante preguntas incómodas. Coste: 1 Material + 340 ¤.',
    needMat: 1,
    cost: 340,
    requiresMedStation: true,
    slotsNeeded: 1,
  },
  {
    id: 'craft_inj_storm',
    name: 'Inyector Antitormenta J-Lab',
    desc: 'Anula el 100 % del daño radiactivo de Koko durante 75s para reírte en su Reactor. Coste: 2 Materiales + 450 ¤.',
    needMat: 2,
    cost: 450,
    requiresMedStation: true,
    slotsNeeded: 1,
  },
  {
    id: 'craft_armor_storm_bp',
    name: 'Plano: Chaleco Sellado Tormenta',
    desc: 'Monta un Traje J-Lab Nv.6 casero (+50% prot. tormenta) a base de plano robado. Coste: 3 Materiales + 680 ¤.',
    needMat: 3,
    cost: 680,
    requiresBlueprint: 'bp_armor_storm_craft',
    slotsNeeded: 1,
  },
  {
    id: 'craft_aug_bp',
    name: 'Plano: Fusil Táctico AUG + 25 INC',
    desc: 'Imprime en secreto un AUG entero + 25 incendiarias lejos de Intervención de Armas. Coste: 3 Materiales + 750 ¤.',
    needMat: 3,
    cost: 750,
    requiresBlueprint: 'bp_weapon_aug_craft',
    slotsNeeded: 0,
  },
  {
    id: 'craft_totem_bp',
    name: 'Plano: Tótem Filo Cortosal',
    desc: 'Forja el amuleto macarra de navajazos curativos según el manual Balicero. Coste: 2 Materiales + 420 ¤.',
    needMat: 2,
    cost: 420,
    requiresBlueprint: 'bp_totem_craft',
    slotsNeeded: 0,
  },
];

/** Dismantles non-essential loot/gear at Teo's workbench into salvage Materials + loose tokens. */
export function getDismantleYield(item: LootItem): { materials: number; cash: number; label: string } | null {
  if (
    item.kind === 'material' ||
    item.kind === 'cash' ||
    item.kind === 'quest' ||
    item.kind === 'keycard' ||
    item.isQuestItem
  ) {
    return null;
  }
  const materials = item.quality >= 4 ? 2 : 1;
  const cash = Math.max(25, Math.min(260, Math.round(item.value * 0.14)));
  return {
    materials,
    cash,
    label: `+${materials} Material${materials > 1 ? 'es' : ''} · +${cash} ¤`,
  };
}

export function createSeededRng(seed: number): () => number {
  let s = Math.floor(Math.abs(seed)) % 2147483647;
  if (s <= 0) s = 1337;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const WEAPON_MOD_CATALOG: WeaponModDef[] = [
  {
    id: 'silencer',
    name: 'Supresor de Muelle',
    slotLabel: 'BOCA · SIGILO',
    description: 'Tubo de escape soldado por Teo para mandar guardias al hoyo sin despertar a Don Rodrigo.',
    statsSummary: '-65% Ruido · -20% Dispersión · Disparo atenuado',
    icon: getOriginalIcon('mod_silencer'),
    price: 750,
  },
  {
    id: 'holo_scope',
    name: 'Óptica de Canal',
    slotLabel: 'ÓPTICA · PRECISIÓN',
    description: 'Catalejo mangado de una grúa portuaria para meter críticos entre la niebla de Puerto Junco.',
    statsSummary: '+35% Velocidad ADS · +35% Daño Crítico · +18% Alcance',
    icon: getOriginalIcon('mod_scope'),
    price: 840,
  },
  {
    id: 'ext_mag',
    name: 'Cargador de Tambor',
    slotLabel: 'CARGADOR · CAPACIDAD',
    description: 'Para repartir el doble de plomo sindical sin parar a recargar delante del becario.',
    statsSummary: '+50% Balas/Cargador · +12% Vel. Recarga',
    icon: getOriginalIcon('mod_mag'),
    price: 680,
  },
  {
    id: 'compensator',
    name: 'Freno de Chatarra',
    slotLabel: 'CAÑÓN · CONTROL',
    description: 'Desvía gases para domar la patada y perforar los chalecos que paga la junta directiva.',
    statsSummary: '-38% Retroceso · +1.5 Perforación Balística',
    icon: getOriginalIcon('mod_compensator'),
    price: 890,
  },
  {
    id: 'tac_stock',
    name: 'Culata Táctica Ajustable',
    slotLabel: 'CULATA · ESTABILIDAD',
    description: 'Culata robada que aguanta ráfagas largas sin que el arma baile más que Teo en la verbena.',
    statsSummary: '-24% Dispersión máx. · +22% Recuperación de mira',
    icon: getOriginalIcon('mod_tac_stock'),
    price: 940,
  },
  {
    id: 'heavy_barrel',
    name: 'Cañón Pesado Estriado',
    slotLabel: 'CAÑÓN · POTENCIA',
    description: 'Tubería de caldera gruesa para mandar balas con extra de rabia laboral (+1.0 Perf.).',
    statsSummary: '+14% Daño · +1.0 Perforación · +15% Vel. Bala · -4% Vel.',
    icon: getOriginalIcon('mod_heavy_barrel'),
    price: 1220,
  },
  {
    id: 'laser_grip',
    name: 'Empuñadura Láser Roja',
    slotLabel: 'ACOPLE · REACCIÓN',
    description: 'Puntero láser de los chinos con cinta aislante: encaras antes y disparas desde la cadera como un chulo.',
    statsSummary: '-28% Dispersión cadera · +24% Vel. ADS · +4% Crítico',
    icon: getOriginalIcon('mod_laser_grip'),
    price: 980,
  },
  {
    id: 'thermal_optic',
    name: 'Visor Térmico J-Lab',
    slotLabel: 'ÓPTICA · ÉLITE',
    description: 'Mira militar de Koko para cazar calores humanos aunque apaguen las farolas por recortes.',
    statsSummary: '+15% Prob. Crítico · +35% Daño Crítico · +24% Alcance',
    icon: getOriginalIcon('mod_thermal_optic'),
    price: 1650,
  },
];

export function applyWeaponMods(base: GunStats, mods: WeaponModId[] = []): GunStats {
  const g: GunStats = { ...base, installedMods: [...mods] };
  if (mods.includes('silencer')) {
    g.silenced = true;
    g.soundRange = Math.max(5, Math.round(g.soundRange * 0.35));
    g.defaultScatter *= 0.8;
    g.defaultScatterADS *= 0.8;
  }
  if (mods.includes('holo_scope')) {
    g.adsTime *= 0.65;
    g.critDamageFactor += 0.35;
    g.bulletDistance *= 1.18;
  }
  if (mods.includes('ext_mag')) {
    g.capacity = Math.max(g.capacity + 2, Math.round(g.capacity * 1.5));
    g.reloadTime *= 0.88;
  }
  if (mods.includes('compensator')) {
    g.recoilScaleV *= 0.62;
    g.recoilScaleH *= 0.62;
    g.armorPiercing += 1.5;
  }
  if (mods.includes('tac_stock')) {
    g.maxScatter *= 0.76;
    g.maxScatterADS *= 0.76;
    g.scatterRecover *= 1.22;
    g.recoilRecover *= 1.18;
  }
  if (mods.includes('heavy_barrel')) {
    g.damage = Math.round(g.damage * 1.14 * 10) / 10;
    g.armorPiercing += 1.0;
    g.bulletSpeed *= 1.15;
    g.moveSpeedMultiplier *= 0.96;
  }
  if (mods.includes('laser_grip')) {
    g.defaultScatter *= 0.72;
    g.scatterGrow *= 0.8;
    g.adsTime *= 0.76;
    g.critRate = Math.min(0.95, g.critRate + 0.04);
  }
  if (mods.includes('thermal_optic')) {
    g.critRate = Math.min(0.95, g.critRate + 0.15);
    g.critDamageFactor += 0.35;
    g.bulletDistance *= 1.24;
  }
  return g;
}

export interface GameDatabase {
  characterStats: CharacterBaseStats;
  weaponsByKey: Record<WeaponKey, GunStats>;
  armorsById: Map<number, ArmorEquip>;
  enemyPresets: {
    scavLow: EnemyPresetRaw;
    scav: EnemyPresetRaw;
    scavMelee: EnemyPresetRaw;
    merc: EnemyPresetRaw;
    boss: EnemyPresetRaw;
    becario: EnemyPresetRaw;
    rodrigo: EnemyPresetRaw;
    stormGuard: EnemyPresetRaw;
    kokoBoss: EnemyPresetRaw;
  };
  valuablesPool: Array<{
    itemId: string;
    id: number;
    name: string;
    desc: string;
    value: number;
    weight: number;
    quality: number;
    icon: string;
    kind: 'valuable' | 'material' | 'food' | 'painkiller' | 'splint';
  }>;
}

let lootUidCounter = 1;
export function nextLootUid(prefix = 'it'): string {
  return `${prefix}-${Date.now().toString(36)}-${lootUidCounter++}`;
}

/** Stable mapping from canonical itemId / legacy numeric id to current original icon. */
export function iconForItemKind(
  kind: LootItem['kind'],
  weaponKey?: WeaponKey,
  id?: number,
  itemId?: string
): string {
  if (itemId === 'item_keycard_jlab_red') return getOriginalIcon('keycard_red');
  if (kind === 'keycard' || itemId === 'item_keycard_aduana') return getOriginalIcon('keycard');
  if (itemId === 'item_corsa_key') return getOriginalIcon('corsa_key');
  if (itemId === 'item_payroll_hdd') return getOriginalIcon('hdd');
  if (itemId === 'item_coffee_machine') return getOriginalIcon('coffee');
  if (itemId === 'item_rodrigo_seal' || itemId === 'item_val_pole_trophy' || itemId === 'item_koko_drive') {
    return getOriginalIcon('seal_stamp');
  }
  if (itemId === 'item_storm_core') return getOriginalIcon('beacon_core');
  if (itemId === 'item_val_salcoin_rig' || itemId === 'item_val_gpu') return getOriginalIcon('miner_gpu');
  if (itemId === 'item_val_bitcoin') return getOriginalIcon('bitcoin');
  if (itemId === 'item_val_watch') return getOriginalIcon('watch');
  if (itemId === 'item_val_ring') return getOriginalIcon('ring');
  if (itemId === 'item_val_crown') return getOriginalIcon('crown');
  if (itemId === 'item_val_gold') return getOriginalIcon('gold');
  if (itemId === 'item_val_phone') return getOriginalIcon('phone');
  if (itemId === 'item_ration_choco') return getOriginalIcon('chocolate');
  if (itemId === 'item_mat_car_battery') return getOriginalIcon('car_battery');
  if (itemId === 'item_val_coins') return getOriginalIcon('coins');
  if (kind === 'painkiller') return getOriginalIcon('pill');
  if (kind === 'splint') return getOriginalIcon('splint');
  if (kind === 'ammo_inc') return getOriginalIcon('ammo_inc');
  if (kind === 'ammo_hp') return getOriginalIcon('ammo_hp');
  if (kind === 'totem') return getOriginalIcon('totem');
  if (kind === 'backpack_gear') return getOriginalIcon('backpack_gear');
  if (kind === 'blueprint') return getOriginalIcon('blueprint');
  if (kind === 'contraband') return getOriginalIcon('contraband');
  if (itemId === 'item_logbook_gate4' || kind === 'quest') return getOriginalIcon('logbook');
  if (itemId === 'item_val_tape_reel') return getOriginalIcon('tape');
  if (itemId === 'item_val_salt_badge') return getOriginalIcon('badge');
  if (itemId === 'item_mat_cell' || itemId === 'item_mat_coil') return getOriginalIcon('battery');
  if (itemId === 'item_water') return getOriginalIcon('water');
  if (kind === 'injector_heal') return getOriginalIcon('injector_heal');
  if (kind === 'injector_armor') return getOriginalIcon('injector_armor');
  if (kind === 'injector_stamina') return getOriginalIcon('injector_stamina');
  if (kind === 'injector_storm') return getOriginalIcon('injector_storm');
  if (kind === 'weapon' && weaponKey) return getOriginalIcon(weaponKey);
  if (kind === 'armor') {
    if (id === 885) return getOriginalIcon('armor_storm');
    if (id === 35) return getOriginalIcon('armor_lv5');
    return id === 34 ? getOriginalIcon('armor_lv4') : getOriginalIcon('armor_lv2');
  }
  if (kind === 'helmet') {
    if (id === 859) return getOriginalIcon('helmet_storm');
    if (id === 1147) return getOriginalIcon('helmet_lv4');
    return id === 1146 ? getOriginalIcon('helmet_lv3') : getOriginalIcon('helmet_lv2');
  }
  if (kind === 'cash') return getOriginalIcon('cash');
  if (kind === 'ammo') return getOriginalIcon('ammo');
  if (kind === 'ammo_ap') return getOriginalIcon('ammo_ap');
  if (kind === 'bandage') return getOriginalIcon('bandage');
  if (kind === 'medkit') return getOriginalIcon('medkit');
  if (kind === 'medkit_big') return getOriginalIcon('medkit_big');
  if (kind === 'drink') return getOriginalIcon('drink');
  if (kind === 'food') return getOriginalIcon('food');
  if (kind === 'grenade') return getOriginalIcon('grenade');
  if (kind === 'material') return getOriginalIcon('bolt');
  return getOriginalIcon('valuable');
}

/** Resolves stable itemId from legacy Duckov numeric IDs during migration. */
export function resolveCanonicalItemId(kind: LootItem['kind'], numericId: number, weaponKey?: WeaponKey): string {
  if (kind === 'weapon' && weaponKey) return `weapon_${weaponKey}`;
  if (numericId === 9904 || kind === 'quest') return 'item_logbook_gate4';
  switch (numericId) {
    case 10: return 'item_bandage';
    case 17: return 'item_medkit_s';
    case 15: return 'item_medkit_l';
    case 20: return 'item_drink_saline';
    case 88: return 'item_ration_crackers';
    case 89: return 'item_ration_bar';
    case 90: return 'item_water';
    case 610: return 'item_grenade_frag';
    case 451: return 'item_cash_tokens';
    case 9001: return 'item_ammo_std';
    case 9002: return 'item_ammo_ap';
    case 33: return 'armor_lona_lv2';
    case 34: return 'armor_sal_lv4';
    case 35: return 'armor_gestor_lv5';
    case 885: return 'armor_storm_lv6';
    case 43: return 'helmet_puerto_lv2';
    case 1146: return 'helmet_compuerta_lv3';
    case 1147: return 'helmet_moderador_lv4';
    case 859: return 'helmet_storm_lv5';
    case 875: return 'item_inj_heal';
    case 797: return 'item_inj_armor';
    case 798: return 'item_inj_stamina';
    case 856: return 'item_inj_storm';
    case 802: return 'item_keycard_jlab_red';
    case 328: return 'item_val_gpu';
    case 388: return 'item_val_bitcoin';
    case 550: return 'item_val_salcoin_rig';
    case 552: return 'item_val_corsa_emblem';
    case 554: return 'item_val_pole_trophy';
    case 9904: return 'item_logbook_gate4';
    case 9911: return 'item_corsa_key';
    case 9912: return 'item_payroll_hdd';
    case 9913: return 'item_coffee_machine';
    case 9914: return 'item_rodrigo_seal';
    case 9920: return 'item_storm_core';
    case 9921: return 'item_koko_drive';
    case 362: return 'item_mat_bolts';
    case 340: return 'item_mat_cell';
    case 339: return 'item_mat_coil';
    case 531: return 'item_val_radio_tube';
    case 536: return 'item_val_chrono';
    case 538: return 'item_val_seal';
    case 540: return 'item_val_ledger_key';
    case 542: return 'item_val_beacon_core';
    case 545: return 'item_val_tape_reel';
    case 546: return 'item_val_tape_reel';
    case 548: return 'item_val_salt_badge';
    case 890: return 'item_val_salt_badge';
    default: return `item_${kind}_${numericId || 0}`;
  }
}

export function createGameDatabase(): GameDatabase {
  const characterStats: CharacterBaseStats = {
    walkSpeed: 4.3,
    runSpeed: 6.4,
    aimTurnSpeed: 1200,
    turnSpeed: 220,
    walkAcc: 50,
    runAcc: 70,
    maxHealth: 100,
    stamina: 100,
    staminaDrainRate: 7,
    staminaRecoverRate: 22,
    staminaRecoverTime: 1.3,
    dashSpeed: 10.5,
    bodyArmor: 0,
    headArmor: 0,
    gunDamageMultiplier: 1,
    gunDistanceMultiplier: 1,
    gunShootSpeedMultiplier: 1,
    gunCritRateGain: 0,
    gunCritDamageGain: 0,
    gunScatterMultiplier: 1,
    recoilControl: 1,
    reloadSpeedGain: 0,
    bulletSpeedMultiplier: 1,
  };

  const weaponsByKey: Record<WeaponKey, GunStats> = {
    gun_glick: {
      id: 254,
      itemId: 'weapon_gun_glick',
      name: 'Remachadora 9',
      description: 'Pistola de plástico reglamentaria de repartidor. Sirve para abrir latas y discutir en la cola del paro.',
      icon: getOriginalIcon('gun_glick'),
      modelKey: 'gun_glick',
      audioType: 'pistol',
      automatic: false,
      price: 820,
      damage: 16,
      dmgOverDistance: 0.55,
      shootSpeed: 6.5,
      capacity: 13,
      reloadTime: 1.25,
      bulletSpeed: 74,
      bulletDistance: 19,
      penetrate: 0,
      critRate: 0.22,
      critDamageFactor: 1.45,
      armorPiercing: 0.5,
      armorBreak: 4,
      shotCount: 1,
      shotAngle: 0,
      soundRange: 18,
      adsTime: 0.25,
      moveSpeedMultiplier: 1.04,
      adsWalkSpeedMultiplier: 0.62,
      defaultScatter: 0.34,
      maxScatter: 1.0,
      scatterGrow: 0.32,
      scatterRecover: 0.55,
      defaultScatterADS: 0.22,
      maxScatterADS: 0.78,
      scatterGrowADS: 0.24,
      scatterRecoverADS: 0.7,
      scatterFactor: 15,
      scatterFactorADS: 8,
      recoilVMin: 0.6,
      recoilVMax: 1.0,
      recoilHMin: -0.3,
      recoilHMax: 0.3,
      recoilScaleV: 24,
      recoilScaleH: 24,
      recoilRecover: 500,
    },
    gun_ak47: {
      id: 240,
      itemId: 'weapon_gun_ak47',
      name: 'Carabina Muelle-47',
      description: 'Carabina soldada por Teo tras tres cervezas. Escupe balas rápido, aunque a veces salta algún tornillo.',
      icon: getOriginalIcon('gun_ak47'),
      modelKey: 'gun_ak47',
      audioType: 'rifle',
      automatic: true,
      price: 1650,
      damage: 18,
      dmgOverDistance: 0.62,
      shootSpeed: 8.2,
      capacity: 26,
      reloadTime: 1.75,
      bulletSpeed: 82,
      bulletDistance: 26,
      penetrate: 0,
      critRate: 0.2,
      critDamageFactor: 1.5,
      armorPiercing: 1.2,
      armorBreak: 5.5,
      shotCount: 1,
      shotAngle: 0,
      soundRange: 25,
      adsTime: 0.34,
      moveSpeedMultiplier: 0.96,
      adsWalkSpeedMultiplier: 0.52,
      defaultScatter: 0.42,
      maxScatter: 1.25,
      scatterGrow: 0.34,
      scatterRecover: 0.45,
      defaultScatterADS: 0.26,
      maxScatterADS: 0.85,
      scatterGrowADS: 0.24,
      scatterRecoverADS: 0.65,
      scatterFactor: 17,
      scatterFactorADS: 9,
      recoilVMin: 0.8,
      recoilVMax: 1.3,
      recoilHMin: -0.45,
      recoilHMax: 0.45,
      recoilScaleV: 30,
      recoilScaleH: 30,
      recoilRecover: 480,
    },
    gun_mp155: {
      id: 250,
      itemId: 'weapon_gun_mp155',
      name: 'Escopeta Rompeolas',
      description: 'Escopeta de perdigones para resolver malentendidos con la junta de vecinos a menos de cinco metros.',
      icon: getOriginalIcon('gun_mp155'),
      modelKey: 'gun_mp155',
      audioType: 'shotgun',
      automatic: false,
      price: 1480,
      damage: 42,
      dmgOverDistance: 0.38,
      shootSpeed: 2.1,
      capacity: 6,
      reloadTime: 1.9,
      bulletSpeed: 68,
      bulletDistance: 14,
      penetrate: 0,
      critRate: 0.15,
      critDamageFactor: 1.35,
      armorPiercing: 0.8,
      armorBreak: 6.5,
      shotCount: 6,
      shotAngle: 14,
      soundRange: 28,
      adsTime: 0.32,
      moveSpeedMultiplier: 0.98,
      adsWalkSpeedMultiplier: 0.56,
      defaultScatter: 0.45,
      maxScatter: 1.15,
      scatterGrow: 0.45,
      scatterRecover: 0.5,
      defaultScatterADS: 0.32,
      maxScatterADS: 0.85,
      scatterGrowADS: 0.35,
      scatterRecoverADS: 0.6,
      scatterFactor: 14,
      scatterFactorADS: 9,
      recoilVMin: 1.3,
      recoilVMax: 1.8,
      recoilHMin: -0.5,
      recoilHMax: 0.5,
      recoilScaleV: 42,
      recoilScaleH: 34,
      recoilRecover: 440,
    },
    gun_m14: {
      id: 786,
      itemId: 'weapon_gun_m14',
      name: 'Rifle Compuerta M4',
      description: 'Fusil de la Guardia de Sal pagado con fondos reservados de guardería. Perfora chalecos y egos frágiles.',
      icon: getOriginalIcon('gun_m14'),
      modelKey: 'gun_m14',
      audioType: 'marksman',
      automatic: false,
      price: 2550,
      damage: 34,
      dmgOverDistance: 0.78,
      shootSpeed: 4.1,
      capacity: 14,
      reloadTime: 1.85,
      bulletSpeed: 96,
      bulletDistance: 34,
      penetrate: 0,
      critRate: 0.28,
      critDamageFactor: 1.7,
      armorPiercing: 2.4,
      armorBreak: 7.5,
      shotCount: 1,
      shotAngle: 0,
      soundRange: 30,
      adsTime: 0.38,
      moveSpeedMultiplier: 0.92,
      adsWalkSpeedMultiplier: 0.48,
      defaultScatter: 0.3,
      maxScatter: 0.95,
      scatterGrow: 0.36,
      scatterRecover: 0.52,
      defaultScatterADS: 0.16,
      maxScatterADS: 0.65,
      scatterGrowADS: 0.22,
      scatterRecoverADS: 0.72,
      scatterFactor: 14,
      scatterFactorADS: 7,
      recoilVMin: 1.1,
      recoilVMax: 1.5,
      recoilHMin: -0.35,
      recoilHMax: 0.35,
      recoilScaleV: 36,
      recoilScaleH: 26,
      recoilRecover: 470,
    },
    gun_rotomartillo: {
      id: 799,
      itemId: 'weapon_gun_rotomartillo',
      name: 'Subfusil Rotomartillo FC-9',
      description: 'El taladro percutor de tu cuñado reconvertido en subfusil de 9mm. Cadencia indecente contra morosos.',
      icon: getOriginalIcon('gun_rotomartillo'),
      modelKey: 'gun_rotomartillo',
      audioType: 'smg',
      automatic: true,
      price: 3150,
      damage: 18,
      dmgOverDistance: 0.56,
      shootSpeed: 11.4,
      capacity: 36,
      reloadTime: 1.45,
      bulletSpeed: 76,
      bulletDistance: 21,
      penetrate: 0,
      critRate: 0.22,
      critDamageFactor: 1.55,
      armorPiercing: 1.85,
      armorBreak: 6.2,
      shotCount: 1,
      shotAngle: 0,
      soundRange: 25,
      adsTime: 0.2,
      moveSpeedMultiplier: 1.0,
      adsWalkSpeedMultiplier: 0.62,
      defaultScatter: 0.42,
      maxScatter: 1.25,
      scatterGrow: 0.16,
      scatterRecover: 0.72,
      defaultScatterADS: 0.26,
      maxScatterADS: 0.85,
      scatterGrowADS: 0.11,
      scatterRecoverADS: 0.9,
      scatterFactor: 19,
      scatterFactorADS: 10,
      recoilVMin: 0.42,
      recoilVMax: 0.68,
      recoilHMin: -0.3,
      recoilHMax: 0.3,
      recoilScaleV: 22,
      recoilScaleH: 20,
      recoilRecover: 520,
    },
    gun_aug: {
      id: 654,
      itemId: 'weapon_gun_aug',
      name: 'Fusil AUG-A3 J-Lab',
      description: 'Carabina pijotera de Laboratorio J comprada con subvenciones I+D. Precisa hasta disparando con resaca.',
      icon: getOriginalIcon('gun_aug'),
      modelKey: 'gun_aug',
      audioType: 'rifle',
      automatic: true,
      price: 4250,
      damage: 21,
      dmgOverDistance: 0.72,
      shootSpeed: 10.6,
      capacity: 30,
      reloadTime: 1.6,
      bulletSpeed: 102,
      bulletDistance: 29,
      penetrate: 0,
      critRate: 0.24,
      critDamageFactor: 1.55,
      armorPiercing: 2.2,
      armorBreak: 7.2,
      shotCount: 1,
      shotAngle: 0,
      soundRange: 27,
      adsTime: 0.28,
      moveSpeedMultiplier: 0.94,
      adsWalkSpeedMultiplier: 0.54,
      defaultScatter: 0.24,
      maxScatter: 0.88,
      scatterGrow: 0.19,
      scatterRecover: 0.55,
      defaultScatterADS: 0.14,
      maxScatterADS: 0.62,
      scatterGrowADS: 0.15,
      scatterRecoverADS: 0.75,
      scatterFactor: 13,
      scatterFactorADS: 6.5,
      recoilVMin: 0.65,
      recoilVMax: 0.95,
      recoilHMin: -0.25,
      recoilHMax: 0.25,
      recoilScaleV: 24,
      recoilScaleH: 20,
      recoilRecover: 540,
    },
    gun_sv98: {
      id: 782,
      itemId: 'weapon_gun_sv98',
      name: 'Francotirador SV-98',
      description: 'Cerrojo pesado para anular suscripciones vitales desde dos calles atrás sin levantar la voz.',
      icon: getOriginalIcon('gun_sv98'),
      modelKey: 'gun_sv98',
      audioType: 'sniper',
      automatic: false,
      price: 5400,
      damage: 68,
      dmgOverDistance: 0.92,
      shootSpeed: 1.15,
      capacity: 10,
      reloadTime: 2.2,
      bulletSpeed: 138,
      bulletDistance: 42,
      penetrate: 1,
      critRate: 0.55,
      critDamageFactor: 2.25,
      armorPiercing: 4.5,
      armorBreak: 12,
      shotCount: 1,
      shotAngle: 0,
      soundRange: 38,
      adsTime: 0.44,
      moveSpeedMultiplier: 0.88,
      adsWalkSpeedMultiplier: 0.42,
      defaultScatter: 0.48,
      maxScatter: 1.15,
      scatterGrow: 0.65,
      scatterRecover: 0.48,
      defaultScatterADS: 0.08,
      maxScatterADS: 0.45,
      scatterGrowADS: 0.42,
      scatterRecoverADS: 0.85,
      scatterFactor: 18,
      scatterFactorADS: 4,
      recoilVMin: 2.0,
      recoilVMax: 2.7,
      recoilHMin: -0.4,
      recoilHMax: 0.4,
      recoilScaleV: 58,
      recoilScaleH: 36,
      recoilRecover: 380,
    },
  };

  const armorsById = new Map<number, ArmorEquip>([
    [
      33,
      {
        id: 33,
        itemId: 'armor_lona_lv2',
        name: 'Chaleco de Lona Nv. 2',
        icon: getOriginalIcon('armor_lv2'),
        slot: 'body',
        armorRating: 2,
        durability: 60,
        maxDurability: 60,
        price: 740,
      },
    ],
    [
      34,
      {
        id: 34,
        itemId: 'armor_sal_lv4',
        name: 'Coraza Guardia de Sal Nv. 4',
        icon: getOriginalIcon('armor_lv4'),
        slot: 'body',
        armorRating: 4,
        durability: 95,
        maxDurability: 95,
        price: 2600,
      },
    ],
    [
      43,
      {
        id: 43,
        itemId: 'helmet_puerto_lv2',
        name: 'Casco Portuario Nv. 2',
        icon: getOriginalIcon('helmet_lv2'),
        slot: 'head',
        armorRating: 2,
        durability: 50,
        maxDurability: 50,
        price: 960,
      },
    ],
    [
      1146,
      {
        id: 1146,
        itemId: 'helmet_compuerta_lv3',
        name: 'Casco Compuerta Nv. 3',
        icon: getOriginalIcon('helmet_lv3'),
        slot: 'head',
        armorRating: 3.5,
        durability: 75,
        maxDurability: 75,
        price: 1650,
      },
    ],
    [
      35,
      {
        id: 35,
        itemId: 'armor_gestor_lv5',
        name: 'Traje Ignífugo de Gestor Nv. 5',
        icon: getOriginalIcon('armor_lv5'),
        slot: 'body',
        armorRating: 5,
        durability: 115,
        maxDurability: 115,
        price: 3850,
      },
    ],
    [
      1147,
      {
        id: 1147,
        itemId: 'helmet_moderador_lv4',
        name: 'Casco Moderador Baneo-Proof Nv. 4',
        icon: getOriginalIcon('helmet_lv4'),
        slot: 'head',
        armorRating: 4.5,
        durability: 92,
        maxDurability: 92,
        price: 2450,
      },
    ],
    [
      885,
      {
        id: 885,
        itemId: 'armor_storm_lv6',
        name: 'Traje Espacial de Tormenta Nv. 6',
        icon: getOriginalIcon('armor_storm'),
        slot: 'body',
        armorRating: 6,
        durability: 145,
        maxDurability: 145,
        price: 5800,
        stormProtection: 0.6,
      },
    ],
    [
      859,
      {
        id: 859,
        itemId: 'helmet_storm_lv5',
        name: 'Casco Hermético Tormenta Nv. 5',
        icon: getOriginalIcon('helmet_storm'),
        slot: 'head',
        armorRating: 5,
        durability: 115,
        maxDurability: 115,
        price: 3900,
        stormProtection: 0.45,
      },
    ],
  ]);

  const enemyPresets: GameDatabase['enemyPresets'] = {
    scavLow: {
      preset: 'sal_vigia',
      clave: 'sal_vigia',
      nombre: 'Vigía de Sal',
      jefe: false,
      bando: 'GuardiaDeSal',
      vida: 38,
      exp: 35,
      mult_dano: 0.9,
      extra_crit: 0,
      vista_dist: 15,
      vista_angulo: 105,
      reaccion: 0.62,
      oido: 0.9,
      dispersion: 0.68,
      velocidad: 0.95,
      dinero: [70, 150],
    },
    scav: {
      preset: 'sal_patrulla',
      clave: 'sal_patrulla',
      nombre: 'Patrullero de Sal',
      jefe: false,
      bando: 'GuardiaDeSal',
      vida: 48,
      exp: 50,
      mult_dano: 1.0,
      extra_crit: 0.04,
      vista_dist: 16.5,
      vista_angulo: 112,
      reaccion: 0.55,
      oido: 1.0,
      dispersion: 0.58,
      velocidad: 1.0,
      dinero: [95, 210],
    },
    scavMelee: {
      preset: 'sal_choque',
      clave: 'sal_choque',
      nombre: 'Estibador de Choque',
      jefe: false,
      bando: 'GuardiaDeSal',
      vida: 62,
      exp: 55,
      mult_dano: 1.0,
      extra_crit: 0,
      vista_dist: 14,
      vista_angulo: 115,
      reaccion: 0.48,
      oido: 1.05,
      dispersion: 0.6,
      velocidad: 1.08,
      dinero: [80, 180],
    },
    merc: {
      preset: 'sal_tirador',
      clave: 'sal_tirador',
      nombre: 'Tirador de Compuerta',
      jefe: false,
      bando: 'GuardiaDeSal',
      vida: 64,
      exp: 85,
      mult_dano: 1.08,
      extra_crit: 0.08,
      vista_dist: 19,
      vista_angulo: 118,
      reaccion: 0.44,
      oido: 1.15,
      dispersion: 0.42,
      velocidad: 1.02,
      dinero: [150, 290],
    },
    boss: {
      preset: 'capitan_salmuera',
      clave: 'capitan_salmuera',
      nombre: 'Capitán Salmuera',
      jefe: true,
      bando: 'GuardiaDeSal',
      vida: 165,
      exp: 260,
      mult_dano: 1.15,
      extra_crit: 0.1,
      vista_dist: 20,
      vista_angulo: 125,
      reaccion: 0.36,
      oido: 1.2,
      dispersion: 0.34,
      velocidad: 1.05,
      dinero: [280, 420],
    },
    becario: {
      preset: 'becario_sin_pagar',
      clave: 'becario_sin_pagar',
      nombre: 'Becario en Prácticas',
      jefe: false,
      bando: 'GuardiaDeSal',
      vida: 44,
      exp: 58,
      mult_dano: 0.96,
      extra_crit: 0.04,
      vista_dist: 16,
      vista_angulo: 115,
      reaccion: 0.5,
      oido: 1.05,
      dispersion: 0.55,
      velocidad: 1.12,
      dinero: [110, 220],
    },
    rodrigo: {
      preset: 'don_rodrigo',
      clave: 'don_rodrigo',
      nombre: 'Don Rodrigo «El Moderador»',
      jefe: true,
      bando: 'GuardiaDeSal',
      vida: 215,
      exp: 420,
      mult_dano: 1.22,
      extra_crit: 0.12,
      vista_dist: 21,
      vista_angulo: 130,
      reaccion: 0.3,
      oido: 1.25,
      dispersion: 0.32,
      velocidad: 1.08,
      dinero: [480, 690],
    },
    stormGuard: {
      preset: 'jlab_centinela',
      clave: 'jlab_centinela',
      nombre: 'Centinela de Tormenta J-Lab',
      jefe: false,
      bando: 'NucleoTormenta',
      vida: 128,
      exp: 145,
      mult_dano: 1.24,
      extra_crit: 0.1,
      vista_dist: 22,
      vista_angulo: 130,
      reaccion: 0.34,
      oido: 1.2,
      dispersion: 0.34,
      velocidad: 1.1,
      dinero: [240, 420],
    },
    kokoBoss: {
      preset: 'koko_tormenta',
      clave: 'koko_tormenta',
      nombre: 'Sujeto-03:17 «Koko Tormenta»',
      jefe: true,
      bando: 'NucleoTormenta',
      vida: 340,
      exp: 750,
      mult_dano: 1.35,
      extra_crit: 0.15,
      vista_dist: 24,
      vista_angulo: 140,
      reaccion: 0.25,
      oido: 1.35,
      dispersion: 0.26,
      velocidad: 1.12,
      dinero: [850, 1250],
    },
  };

  const valuablesPool: GameDatabase['valuablesPool'] = [
    {
      itemId: 'item_mat_bolts',
      id: 362,
      name: 'Pernos de bronce',
      desc: 'Chatarra útil para fabricar munición y botiquines en el taller de Teo.',
      value: 160,
      weight: 0.4,
      quality: 2,
      icon: getOriginalIcon('bolt'),
      kind: 'material',
    },
    {
      itemId: 'item_mat_cell',
      id: 340,
      name: 'Celda de baliza',
      desc: 'Batería estanca de boya naranja. Muy apreciada por Teo y los Baliceros.',
      value: 520,
      weight: 1.1,
      quality: 3,
      icon: getOriginalIcon('battery'),
      kind: 'material',
    },
    {
      itemId: 'item_mat_coil',
      id: 339,
      name: 'Bobina de bomba',
      desc: 'Componente pesado de cobre rescatado de las estaciones de drenaje.',
      value: 760,
      weight: 2.1,
      quality: 3,
      icon: getOriginalIcon('battery'),
      kind: 'material',
    },
    {
      itemId: 'item_val_radio_tube',
      id: 531,
      name: 'Válvula de radio',
      desc: 'Tubo de vacío intacto de frecuencia portuaria. Buen valor en el puesto de trueque.',
      value: 440,
      weight: 0.25,
      quality: 2,
      icon: getOriginalIcon('radio'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_chrono',
      id: 536,
      name: 'Cronómetro de turno',
      desc: 'Reloj detenido a las 03:17. Reliquia codiciada por coleccionistas de Puerto Junco.',
      value: 740,
      weight: 0.2,
      quality: 3,
      icon: getOriginalIcon('valuable'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_seal',
      id: 538,
      name: 'Sello municipal',
      desc: 'Cuño metálico del archivador de Puerto Junco. Ligero y muy rentable.',
      value: 1050,
      weight: 0.1,
      quality: 4,
      icon: getOriginalIcon('badge'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_ledger_key',
      id: 540,
      name: 'Llave de compuerta',
      desc: 'Llave maestra oxidada de la red de servicio. Ideal para guardar en la Caja Segura.',
      value: 1380,
      weight: 0.15,
      quality: 4,
      icon: getOriginalIcon('valuable'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_tape_reel',
      id: 545,
      name: 'Carrete magnético 03:17',
      desc: 'Cinta intacta de vigilancia portuaria. ¡Protégela en la Caja Segura!',
      value: 2450,
      weight: 0.35,
      quality: 5,
      icon: getOriginalIcon('tape'),
      kind: 'valuable',
    },
    {
      itemId: 'item_ration_crackers',
      id: 88,
      name: 'Galletas de muelle',
      desc: 'Restaura +40 Energía y +10 Salud.',
      value: 110,
      weight: 0.2,
      quality: 1,
      icon: getOriginalIcon('food'),
      kind: 'food',
    },
    {
      itemId: 'item_water',
      id: 90,
      name: 'Agua filtrada',
      desc: 'Restaura +50 Hidratación y +25 Estamina.',
      value: 110,
      weight: 0.35,
      quality: 1,
      icon: getOriginalIcon('water'),
      kind: 'food',
    },
    {
      itemId: 'item_val_salcoin_rig',
      id: 550,
      name: 'Gráfica RX-580 Chamuscada',
      desc: 'Minó 0.0002 Salcoins mientras echaba humo en una garrafa de Bezoya.',
      value: 1180,
      weight: 0.65,
      quality: 4,
      icon: getOriginalIcon('miner_gpu'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_corsa_emblem',
      id: 552,
      name: 'Insignia Opel Corsa 1.2 Swing',
      desc: 'Arrancada de la rotonda inundada. Suma +10 de respeto cuñao en cualquier taller.',
      value: 890,
      weight: 0.15,
      quality: 3,
      icon: getOriginalIcon('corsa_key'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_pole_trophy',
      id: 554,
      name: 'Trofeo Dorado «POLE +prv»',
      desc: 'Estampilla conmemorativa para quien llega primero al hilo antes que la Guardia.',
      value: 1650,
      weight: 0.25,
      quality: 5,
      icon: getOriginalIcon('seal_stamp'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_gpu',
      id: 328,
      name: 'Tarjeta Gráfica Militar',
      desc: 'Módulo intacto de cálculo de Laboratorio J. Sirve para vender cara o financiar el Minero.',
      value: 2450,
      weight: 0.75,
      quality: 5,
      icon: getOriginalIcon('miner_gpu'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_bitcoin',
      id: 388,
      name: 'Moneda Fría 0.2 BTC',
      desc: 'Billetera fría de un criptobro que juraba que «esto nunca baja» antes de comerse un escopetazo.',
      value: 3600,
      weight: 0.1,
      quality: 6,
      icon: getOriginalIcon('bitcoin'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_watch',
      id: 560,
      name: 'Reloj de Contrabandista',
      desc: 'Trolex bañado en salitre que algún concejal declaró «regalo institucional». Oro para trueques.',
      value: 740,
      weight: 0.12,
      quality: 3,
      icon: getOriginalIcon('watch'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_ring',
      id: 561,
      name: 'Anillo de Sello Salino',
      desc: 'Anillo hortera de jefe de aduanas para besarle la mano o cambiarlo en el Mercado Negro.',
      value: 920,
      weight: 0.08,
      quality: 4,
      icon: getOriginalIcon('ring'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_crown',
      id: 562,
      name: 'Corona de Latón de Feria',
      desc: 'Corona cutre de Rey del Marisco 2004. Horrenda de cojones, pero Xavier paga pastón por ella.',
      value: 1480,
      weight: 0.35,
      quality: 5,
      icon: getOriginalIcon('crown'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_gold',
      id: 563,
      name: 'Lingote de Cobre Prensado',
      desc: 'Cobre pelado de farolas del Polígono. Patrimonio cultural de la extracción ibérica.',
      value: 1120,
      weight: 1.1,
      quality: 4,
      icon: getOriginalIcon('gold'),
      kind: 'valuable',
    },
    {
      itemId: 'item_val_phone',
      id: 564,
      name: 'Teléfono Encriptado de Aduana',
      desc: 'Móvil lleno de grupos de Telegram turbios y nudes de concejales. Xavier lo compra sin preguntar.',
      value: 860,
      weight: 0.2,
      quality: 4,
      icon: getOriginalIcon('phone'),
      kind: 'valuable',
    },
    {
      itemId: 'item_ration_choco',
      id: 565,
      name: 'Tableta Energética Duckov',
      desc: 'Chocolate denso de ración táctica: restaura +40 Energía y +10 HP.',
      value: 190,
      weight: 0.15,
      quality: 2,
      icon: getOriginalIcon('chocolate'),
      kind: 'food',
    },
    {
      itemId: 'item_mat_car_battery',
      id: 566,
      name: 'Batería de Remolcador',
      desc: 'Pesada batería de plomo-ácido intacta para el banco eléctrico del Mercado Negro.',
      value: 780,
      weight: 2.4,
      quality: 4,
      icon: getOriginalIcon('car_battery'),
      kind: 'valuable',
    },
    {
      itemId: 'item_painkiller',
      id: 567,
      name: 'Pastillas de Calma',
      desc: 'Anula durante 45s la penalización de movilidad por fractura y el temblor de impactos.',
      value: 180,
      weight: 0.1,
      quality: 2,
      icon: getOriginalIcon('pill'),
      kind: 'painkiller',
    },
    {
      itemId: 'item_splint',
      id: 568,
      name: 'Férula de Dique',
      desc: 'Entablilla fracturas óseas al instante (+6 HP).',
      value: 130,
      weight: 0.25,
      quality: 2,
      icon: getOriginalIcon('splint'),
      kind: 'splint',
    },
  ];

  return {
    characterStats,
    weaponsByKey,
    armorsById,
    enemyPresets,
    valuablesPool,
  };
}

export function cloneArmor(db: GameDatabase, id: number | null): ArmorEquip | null {
  if (id === null) return null;
  const src = db.armorsById.get(id);
  return src ? { ...src } : null;
}

export function makeLootItem(
  kind: LootItem['kind'],
  opts: {
    itemId?: string;
    id: number;
    name: string;
    description: string;
    value: number;
    weight: number;
    quality: number;
    amount?: number;
    icon?: string;
    weaponKey?: WeaponKey;
    armorRating?: number;
    stormProtection?: number;
    totemId?: TotemId;
    backpackId?: BackpackId;
    blueprintId?: string;
    foundInRaid?: boolean;
    isQuestItem?: boolean;
    questKey?: string;
    pinned?: boolean;
  }
): LootItem {
  const itemId = opts.itemId ?? resolveCanonicalItemId(kind, opts.id, opts.weaponKey);
  return {
    uid: nextLootUid(kind),
    itemId,
    id: opts.id,
    name: opts.name,
    description: opts.description,
    icon: opts.icon ?? iconForItemKind(kind, opts.weaponKey, opts.id, itemId),
    value: opts.value,
    weight: opts.weight,
    quality: opts.quality,
    kind,
    amount: opts.amount ?? 1,
    weaponKey: opts.weaponKey,
    armorRating: opts.armorRating,
    stormProtection: opts.stormProtection,
    totemId: opts.totemId,
    backpackId: opts.backpackId,
    blueprintId: opts.blueprintId,
    foundInRaid: opts.foundInRaid,
    isQuestItem: opts.isQuestItem,
    questKey: opts.questKey,
    pinned: opts.pinned,
  };
}

export function createGate4LogbookItem(): LootItem {
  return makeLootItem('quest', {
    itemId: 'item_logbook_gate4',
    id: 9904,
    name: 'Registro de Compuerta 4',
    description:
      'Libro de mantenimiento de la caseta de báscula. Contiene la última ruta del turno de las 03:17. Llévalo a Mara en el Andén 6.',
    value: 500,
    weight: 0.3,
    quality: 5,
    icon: getOriginalIcon('logbook'),
    foundInRaid: true,
    isQuestItem: true,
  });
}

export function createCorsaKeyItem(): LootItem {
  return makeLootItem('quest', {
    itemId: 'item_corsa_key',
    id: 9911,
    name: 'Llave del Opel Corsa de Cuenca',
    description:
      'Estaba en la guantera inundada junto a un casete de Camela. Abre el portón VIP del Polígono y desbloquea rebaja de taller al entregarla.',
    value: 850,
    weight: 0.1,
    quality: 5,
    icon: getOriginalIcon('corsa_key'),
    foundInRaid: true,
    isQuestItem: true,
  });
}

export function createPayrollHddItem(): LootItem {
  return makeLootItem('quest', {
    itemId: 'item_payroll_hdd',
    id: 9912,
    name: 'Disco Duro de Nóminas e Hilos +18',
    description:
      'Contiene la contabilidad B del Polígono y los memes censurados de la Guardia de Sal. Mara lo necesita para auditar el sector.',
    value: 1600,
    weight: 0.45,
    quality: 5,
    icon: getOriginalIcon('hdd'),
    foundInRaid: true,
    isQuestItem: true,
  });
}

export function createCoffeeMachineItem(): LootItem {
  return makeLootItem('quest', {
    itemId: 'item_coffee_machine',
    id: 9913,
    name: 'Cafetera Nuclear de Salas VIP',
    description:
      'Máquina de espresso presurizada con agua pesada. Si se la llevas a Teo la monta en el Andén 6 y tendréis café táctico gratis.',
    value: 1950,
    weight: 1.35,
    quality: 5,
    icon: getOriginalIcon('coffee'),
    foundInRaid: true,
    isQuestItem: true,
  });
}

export function createRodrigoSealItem(): LootItem {
  return makeLootItem('quest', {
    itemId: 'item_rodrigo_seal',
    id: 9914,
    name: 'Sello Oficial de Baneo Preventivo',
    description:
      'El cuño rojo de Don Rodrigo «El Moderador». Entrégalo en el Andén 6 para cerrar el expediente del Polígono con copia sellada.',
    value: 2600,
    weight: 0.2,
    quality: 5,
    icon: getOriginalIcon('seal_stamp'),
    foundInRaid: true,
    isQuestItem: true,
  });
}

export function createCustomsKeycardItem(foundInRaid = true): LootItem {
  return makeLootItem('keycard', {
    itemId: 'item_keycard_aduana',
    id: 9510,
    name: 'Credencial de Almacén (Aduana)',
    description:
      'Pase magnético sellado de Bajamar. Abre la puerta blindada del Almacén Opcional en el Anexo Este de la Aduana de Bajamar (se conserva al extraer o en Caja Segura).',
    value: 1450,
    weight: 0.05,
    quality: 5,
    icon: getOriginalIcon('keycard'),
    foundInRaid,
  });
}

export function createJlabRedKeycardItem(foundInRaid = true): LootItem {
  return makeLootItem('keycard', {
    itemId: 'item_keycard_jlab_red',
    id: 802,
    name: 'Tarjeta Roja del Lab J',
    description:
      'Credencial maestra del Laboratorio J. Abre la Bóveda de Contención Este y la terminal del Núcleo 03:17.',
    value: 3200,
    weight: 0.05,
    quality: 6,
    icon: getOriginalIcon('keycard_red'),
    foundInRaid,
  });
}

export function createStormCoreItem(): LootItem {
  return makeLootItem('quest', {
    itemId: 'item_storm_core',
    id: 9920,
    name: 'Núcleo Colapsado 03:17',
    description:
      'Celda maestra desconectada del reactor de Laboratorio J. Entrégasela a Mara para cerrar para siempre la brecha de la marea.',
    value: 4500,
    weight: 1.4,
    quality: 6,
    icon: getOriginalIcon('beacon_core'),
    foundInRaid: true,
    isQuestItem: true,
  });
}

export function createKokoDriveItem(): LootItem {
  return makeLootItem('quest', {
    itemId: 'item_koko_drive',
    id: 9921,
    name: 'Caja Negra de Koko Tormenta',
    description:
      'Registro encriptado de Sujeto-03:17. Prueba definitiva de la caída del director de experimentos de Laboratorio J.',
    value: 4200,
    weight: 0.35,
    quality: 6,
    icon: getOriginalIcon('seal_stamp'),
    foundInRaid: true,
    isQuestItem: true,
  });
}

export type InjectorKind = 'injector_heal' | 'injector_armor' | 'injector_stamina' | 'injector_storm';

export function createInjectorItem(kind: InjectorKind, foundInRaid = true): LootItem {
  if (kind === 'injector_armor') {
    return makeLootItem(kind, {
      itemId: 'item_inj_armor',
      id: 797,
      name: 'Inyector Piel de Piedra',
      description: 'Endurece fibras (+2.5 blindaje efectivo) durante 25 segundos. Úsalo con clic o [6].',
      value: 720,
      weight: 0.2,
      quality: 3,
      icon: getOriginalIcon('injector_armor'),
      foundInRaid,
    });
  }
  if (kind === 'injector_stamina') {
    return makeLootItem(kind, {
      itemId: 'item_inj_stamina',
      id: 798,
      name: 'Inyector de Resistencia',
      description: 'Estamina infinita y +16 % velocidad táctica durante 25 segundos. Úsalo con clic o [6].',
      value: 690,
      weight: 0.2,
      quality: 3,
      icon: getOriginalIcon('injector_stamina'),
      foundInRaid,
    });
  }
  if (kind === 'injector_storm') {
    return makeLootItem(kind, {
      itemId: 'item_inj_storm',
      id: 856,
      name: 'Inyector Antitormenta J-Lab',
      description: 'Neutraliza al 100 % el daño de Tormenta Espacial durante 75 segundos. Vital en el Reactor J-Lab.',
      value: 1250,
      weight: 0.2,
      quality: 4,
      icon: getOriginalIcon('injector_storm'),
      foundInRaid,
    });
  }
  return makeLootItem('injector_heal', {
    itemId: 'item_inj_heal',
    id: 875,
    name: 'Inyector de Recuperación',
    description: 'Regenera +65 HP en 8 segundos y detiene el sangrado de inmediato. Úsalo con clic o [6].',
    value: 680,
    weight: 0.2,
    quality: 3,
    icon: getOriginalIcon('injector_heal'),
    foundInRaid,
  });
}

export interface StarterKitDefinition {
  id: StarterKitId;
  title: string;
  tagline: string;
  weapons: [WeaponKey, WeaponKey];
  summary: string;
  makeBackpack: () => LootItem[];
}

export const STARTER_KITS: Record<StarterKitId, StarterKitDefinition> = {
  service_route: {
    id: 'service_route',
    title: 'Kit Currito Armado',
    tagline: 'Para bajar a discutir la nómina a tiros',
    weapons: ['gun_glick', 'gun_ak47'],
    summary: 'Remachadora 9 + Carabina Muelle-47 soldada tras tres cervezas, Chaleco Nv. 2, 2 Vendas, 1 Botiquín, 1 Tónico y 1 Granada.',
    makeBackpack: () => [
      makeLootItem('bandage', {
        itemId: 'item_bandage',
        id: 10,
        name: 'Venda estanca',
        description: 'Detiene hemorragias y cura +14 HP.',
        value: 80,
        weight: 0.15,
        quality: 1,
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
      makeLootItem('medkit', {
        itemId: 'item_medkit_s',
        id: 17,
        name: 'Botiquín de andén',
        description: 'Restaura +50 HP y detiene sangrado.',
        value: 210,
        weight: 0.35,
        quality: 2,
      }),
      makeLootItem('drink', {
        itemId: 'item_drink_saline',
        id: 20,
        name: 'Tónico de muelle',
        description: 'Restaura hidratación, estamina al 100% y 18s de impulso.',
        value: 160,
        weight: 0.25,
        quality: 2,
      }),
      makeLootItem('food', {
        itemId: 'item_ration_crackers',
        id: 88,
        name: 'Galletas de muelle',
        description: 'Restaura +40 Energía y +10 Salud.',
        value: 110,
        weight: 0.2,
        quality: 1,
      }),
      makeLootItem('grenade', {
        itemId: 'item_grenade_frag',
        id: 610,
        name: 'Granada de taller',
        description: 'Mantén [G] para apuntar la parábola y suelta para lanzar.',
        value: 240,
        weight: 0.45,
        quality: 3,
      }),
    ],
  },
  courier_light: {
    id: 'courier_light',
    title: 'Kit Repartidor Cabreado',
    tagline: 'Corre por las boyas y revienta caras de cerca',
    weapons: ['gun_glick', 'gun_mp155'],
    summary: 'Remachadora 9 + Escopeta Rompeolas para juntas de vecinos, Chaleco Nv. 2, 2 Vendas, 1 Botiquín, 1 Tónico y 2 Granadas.',
    makeBackpack: () => [
      makeLootItem('bandage', {
        itemId: 'item_bandage',
        id: 10,
        name: 'Venda estanca',
        description: 'Detiene hemorragias y cura +14 HP.',
        value: 80,
        weight: 0.15,
        quality: 1,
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
      makeLootItem('medkit', {
        itemId: 'item_medkit_s',
        id: 17,
        name: 'Botiquín de andén',
        description: 'Restaura +50 HP y detiene sangrado.',
        value: 210,
        weight: 0.35,
        quality: 2,
      }),
      makeLootItem('drink', {
        itemId: 'item_drink_saline',
        id: 20,
        name: 'Tónico de muelle',
        description: 'Restaura hidratación, estamina al 100% y 18s de impulso.',
        value: 160,
        weight: 0.25,
        quality: 2,
      }),
      makeLootItem('grenade', {
        itemId: 'item_grenade_frag',
        id: 610,
        name: 'Granada de taller',
        description: 'Mantén [G] para apuntar la parábola y suelta para lanzar.',
        value: 240,
        weight: 0.45,
        quality: 3,
      }),
      makeLootItem('grenade', {
        itemId: 'item_grenade_frag',
        id: 610,
        name: 'Granada de taller',
        description: 'Mantén [G] para apuntar la parábola y suelta para lanzar.',
        value: 240,
        weight: 0.45,
        quality: 3,
      }),
    ],
  },
};

/** Emergency kit Teo hands over if the player returns empty-handed after dying/abandoning. */
export function createEmergencyBackpack(): LootItem[] {
  return [
    makeLootItem('bandage', {
      itemId: 'item_bandage',
      id: 10,
      name: 'Venda estanca',
      description: 'Kit de emergencia de Teo. Detiene hemorragias y cura +14 HP.',
      value: 80,
      weight: 0.15,
      quality: 1,
    }),
    makeLootItem('bandage', {
      itemId: 'item_bandage',
      id: 10,
      name: 'Venda estanca',
      description: 'Kit de emergencia de Teo. Detiene hemorragias y cura +14 HP.',
      value: 80,
      weight: 0.15,
      quality: 1,
    }),
    makeLootItem('medkit', {
      itemId: 'item_medkit_s',
      id: 17,
      name: 'Botiquín de andén',
      description: 'Kit de emergencia de Teo. Restaura +50 HP y detiene sangrado.',
      value: 210,
      weight: 0.35,
      quality: 2,
    }),
    makeLootItem('food', {
      itemId: 'item_ration_crackers',
      id: 88,
      name: 'Galletas de muelle',
      description: 'Kit de emergencia de Teo. Restaura +40 Energía y +10 Salud.',
      value: 110,
      weight: 0.2,
      quality: 1,
    }),
  ];
}

function pickWeightedValuable(db: GameDatabase, highTier: boolean, rng: () => number = Math.random): LootItem {
  const pool = highTier
    ? db.valuablesPool.filter((v) => v.quality >= 3)
    : db.valuablesPool.filter((v) => v.quality <= 4);
  const pick = pool[Math.floor(rng() * pool.length)] ?? db.valuablesPool[0];
  return makeLootItem(pick.kind, {
    itemId: pick.itemId,
    id: pick.id,
    name: pick.name,
    description: pick.desc,
    value: pick.value,
    weight: pick.weight,
    quality: pick.quality,
    icon: pick.icon,
    foundInRaid: true,
  });
}

export function rollEnemyLoot(
  db: GameDatabase,
  preset: EnemyPresetRaw,
  isBoss: boolean,
  bossVariant: 'salmuera' | 'rodrigo' | 'koko' = 'salmuera',
  // Seeded in challenge runs so the same daily/weekly code drops the same loot from the same enemy.
  rng: () => number = Math.random
): LootItem[] {
  const drops: LootItem[] = [];
  const minCash = preset.dinero?.[0] ?? 80;
  const maxCash = preset.dinero?.[1] ?? 200;
  const cashAmount = Math.round(minCash + rng() * Math.max(20, maxCash - minCash)) * (isBoss ? 2 : 1);

  drops.push(
    makeLootItem('cash', {
      itemId: 'item_cash_tokens',
      id: 451,
      name: `Fichas de puerto (${cashAmount} ¤)`,
      description: 'Se ingresan en tu cuenta del Andén 6 solo al extraer (o si van en Caja Segura).',
      value: cashAmount,
      weight: 0.05,
      quality: isBoss ? 4 : 1,
      amount: cashAmount,
      foundInRaid: true,
    })
  );

  drops.push(
    makeLootItem(isBoss ? 'ammo_ap' : 'ammo', {
      itemId: isBoss ? 'item_ammo_ap' : 'item_ammo_std',
      id: isBoss ? 9002 : 9001,
      name: isBoss ? 'Munición Perforante AP (×20)' : 'Munición de servicio (×18)',
      description: isBoss
        ? 'Balas AP (+2.5 perforación). Guárdalas en la mochila o úsalas en incursión.'
        : 'Cartuchos de reserva para tu arma activa.',
      value: isBoss ? 320 : 120,
      weight: 0.3,
      quality: isBoss ? 4 : 2,
      amount: isBoss ? 20 : 18,
      foundInRaid: true,
    })
  );

  if (isBoss && bossVariant === 'rodrigo') {
    drops.push(createRodrigoSealItem());
    const roto = db.weaponsByKey.gun_rotomartillo;
    drops.push(
      makeLootItem('weapon', {
        itemId: roto.itemId,
        id: roto.id,
        name: roto.name,
        description: `${roto.description} (Se desbloquea para siempre en tu arsenal al extraer.)`,
        value: roto.price,
        weight: 2.9,
        quality: 5,
        weaponKey: 'gun_rotomartillo',
        foundInRaid: true,
      })
    );
    const arm5 = db.armorsById.get(35);
    if (arm5) {
      drops.push(
        makeLootItem('armor', {
          itemId: arm5.itemId,
          id: arm5.id,
          name: arm5.name,
          description: 'Traje blindado Nv.5 de Gestoría Central. Anti-baneos y anti-metralla.',
          value: arm5.price,
          weight: 3.8,
          quality: 5,
          armorRating: arm5.armorRating,
          foundInRaid: true,
        })
      );
    }
    drops.push(pickWeightedValuable(db, true, rng));
    return drops;
  }

  if (isBoss && bossVariant === 'koko') {
    drops.push(createKokoDriveItem());
    const sv98 = db.weaponsByKey.gun_sv98;
    drops.push(
      makeLootItem('weapon', {
        itemId: sv98.itemId,
        id: sv98.id,
        name: sv98.name,
        description: `${sv98.description} (Se desbloquea permanentemente al extraer.)`,
        value: sv98.price,
        weight: 3.8,
        quality: 6,
        weaponKey: 'gun_sv98',
        foundInRaid: true,
      })
    );
    const stormSuit = db.armorsById.get(885);
    if (stormSuit) {
      drops.push(
        makeLootItem('armor', {
          itemId: stormSuit.itemId,
          id: stormSuit.id,
          name: stormSuit.name,
          description: 'Coraza Nv.6 sellada con aislamiento de Tormenta.',
          value: stormSuit.price,
          weight: 5.5,
          quality: 6,
          armorRating: stormSuit.armorRating,
          stormProtection: stormSuit.stormProtection,
          foundInRaid: true,
        })
      );
    }
    drops.push(createInjectorItem('injector_storm', true));
    drops.push(
      makeLootItem('valuable', {
        itemId: 'item_val_bitcoin',
        id: 388,
        name: 'Moneda Fría 0.2 BTC',
        description: 'Billetera fría cifrada recuperada de Koko Tormenta.',
        value: 3600,
        weight: 0.1,
        quality: 6,
        icon: getOriginalIcon('bitcoin'),
        foundInRaid: true,
      })
    );
    return drops;
  }

  if (isBoss) {
    drops.push(
      makeLootItem('valuable', {
        itemId: 'item_val_salt_badge',
        id: 890,
        name: 'Insignia del Capitán Salmuera',
        description: 'Prueba oficial de baja del comandante del Patio de Bombas. Protégela en Caja Segura.',
        value: 2000,
        weight: 0.1,
        quality: 5,
        icon: getOriginalIcon('badge'),
        foundInRaid: true,
      })
    );
    const m4 = db.weaponsByKey.gun_m14;
    drops.push(
      makeLootItem('weapon', {
        itemId: m4.itemId,
        id: m4.id,
        name: m4.name,
        description: `${m4.description} (Se desbloquea de forma permanente al extraer con ella.)`,
        value: m4.price,
        weight: 4.1,
        quality: 4,
        weaponKey: 'gun_m14',
        foundInRaid: true,
      })
    );
    const arm4 = db.armorsById.get(34)!;
    drops.push(
      makeLootItem('armor', {
        itemId: arm4.itemId,
        id: arm4.id,
        name: arm4.name,
        description: 'Blindaje pesado Nv.4 de la Guardia de Sal.',
        value: arm4.price,
        weight: 3.5,
        quality: 4,
        armorRating: arm4.armorRating,
        foundInRaid: true,
      })
    );
    drops.push(pickWeightedValuable(db, true, rng));
    return drops;
  }

  if (rng() < 0.5) {
    drops.push(
      makeLootItem('bandage', {
        itemId: 'item_bandage',
        id: 10,
        name: 'Venda estanca',
        description: 'Detiene hemorragias y recupera +14 HP.',
        value: 80,
        weight: 0.15,
        quality: 1,
        foundInRaid: true,
      })
    );
  }
  if (rng() < 0.35) {
    drops.push(
      makeLootItem('medkit', {
        itemId: 'item_medkit_s',
        id: 17,
        name: 'Botiquín de andén',
        description: 'Restaura +50 HP y detiene sangrado.',
        value: 210,
        weight: 0.35,
        quality: 2,
        foundInRaid: true,
      })
    );
  }
  drops.push(pickWeightedValuable(db, false, rng));
  return drops;
}

export function rollContainerLoot(
  db: GameDatabase,
  type: ContainerType,
  opts?: {
    guaranteedWeapon?: WeaponKey;
    guaranteedArmorId?: number;
    includeGate4Log?: boolean;
    includeKeycard?: boolean;
    rng?: () => number;
  }
): LootItem[] {
  const rng = opts?.rng ?? Math.random;
  const items: LootItem[] = [];

  if (opts?.includeGate4Log) {
    items.push(createGate4LogbookItem());
  }
  if (opts?.includeKeycard) {
    items.push(createCustomsKeycardItem(true));
  }

  if (opts?.guaranteedWeapon) {
    const w = db.weaponsByKey[opts.guaranteedWeapon];
    items.push(
      makeLootItem('weapon', {
        itemId: w.itemId,
        id: w.id,
        name: w.name,
        description: `${w.description} (Se desbloquea al extraer.)`,
        value: w.price,
        weight: 3.4,
        quality: 3,
        weaponKey: opts.guaranteedWeapon,
        foundInRaid: true,
      })
    );
  }

  if (opts?.guaranteedArmorId) {
    const a = db.armorsById.get(opts.guaranteedArmorId);
    if (a) {
      items.push(
        makeLootItem(a.slot === 'head' ? 'helmet' : 'armor', {
          itemId: a.itemId,
          id: a.id,
          name: a.name,
          description: `${a.slot === 'head' ? 'Casco' : 'Chaleco'} con Armadura ${a.armorRating}.`,
          value: a.price,
          weight: 2.2,
          quality: 3,
          armorRating: a.armorRating,
          foundInRaid: true,
        })
      );
    }
  }

  if (type === 'medbox') {
    items.push(
      makeLootItem('medkit', {
        itemId: 'item_medkit_s',
        id: 17,
        name: 'Botiquín de andén',
        description: 'Restaura +50 HP, detiene sangrado y cura fractura.',
        value: 210,
        weight: 0.35,
        quality: 2,
        foundInRaid: true,
      }),
      makeLootItem('bandage', {
        itemId: 'item_bandage',
        id: 10,
        name: 'Venda estanca',
        description: 'Detiene sangrado y cura +14 HP.',
        value: 80,
        weight: 0.15,
        quality: 1,
        foundInRaid: true,
      }),
      makeLootItem(rng() < 0.5 ? 'painkiller' : 'splint', {
        itemId: rng() < 0.5 ? 'item_painkiller' : 'item_splint',
        id: rng() < 0.5 ? 567 : 568,
        name: rng() < 0.5 ? 'Pastillas de Calma' : 'Férula de Dique',
        description:
          rng() < 0.5
            ? 'Anula penalización por fractura y flinch durante 45s.'
            : 'Entablilla fracturas al instante (+6 HP).',
        value: 150,
        weight: 0.2,
        quality: 2,
        foundInRaid: true,
      }),
      makeLootItem('drink', {
        itemId: 'item_drink_saline',
        id: 20,
        name: 'Tónico de muelle',
        description: 'Restaura +45 Hidratación, estamina al máximo y 18s de impulso.',
        value: 160,
        weight: 0.25,
        quality: 2,
        foundInRaid: true,
      })
    );
    return items;
  }

  const cash = Math.round((type === 'chest' ? 280 : 140) + rng() * 220);
  items.push(
    makeLootItem('cash', {
      itemId: 'item_cash_tokens',
      id: 451,
      name: `Fichas de puerto (${cash} ¤)`,
      description: 'Efectivo de puerto. Se abona en tu cuenta al extraer o al guardarlo en Caja Segura.',
      value: cash,
      weight: 0.05,
      quality: 2,
      amount: cash,
      foundInRaid: true,
    })
  );

  const ammoRoll = rng();
  if (type === 'bossbox' || (type === 'chest' && ammoRoll < 0.55)) {
    const kindRoll = ammoRoll < 0.2 ? 'ammo_inc' : ammoRoll < 0.36 ? 'ammo_hp' : 'ammo_ap';
    items.push(
      makeLootItem(kindRoll, {
        itemId: `item_${kindRoll}`,
        id: kindRoll === 'ammo_inc' ? 9003 : kindRoll === 'ammo_hp' ? 9004 : 9002,
        name:
          kindRoll === 'ammo_inc'
            ? 'Trazadora Incendiaria (×20)'
            : kindRoll === 'ammo_hp'
              ? 'Punta Hueca HP (×20)'
              : 'Munición AP (×24)',
        description:
          kindRoll === 'ammo_inc'
            ? 'Prende objetivos con daño térmico continuo.'
            : kindRoll === 'ammo_hp'
              ? '+24% daño y sangrado contra enemigos ligeros.'
              : 'Balas perforantes (+2.5 perforación).',
        value: 260,
        weight: 0.35,
        quality: 4,
        amount: kindRoll === 'ammo_ap' ? 24 : 20,
        foundInRaid: true,
      })
    );
  } else {
    items.push(
      makeLootItem('ammo', {
        itemId: 'item_ammo_std',
        id: 9001,
        name: type === 'chest' ? 'Munición de servicio (×40)' : 'Munición de servicio (×24)',
        description: 'Munición de reserva para tus armas.',
        value: 150,
        weight: 0.4,
        quality: 2,
        amount: type === 'chest' ? 40 : 24,
        foundInRaid: true,
      })
    );
  }

  items.push(pickWeightedValuable(db, type === 'chest' || type === 'archive' || type === 'bossbox', rng));
  if ((type === 'bossbox' || type === 'archive') && rng() < 0.38) {
    const bpKeys = ['bp_armor_storm_craft', 'bp_weapon_aug_craft', 'bp_totem_craft'] as const;
    const bpId = bpKeys[Math.floor(rng() * bpKeys.length)];
    items.push(
      makeLootItem('blueprint', {
        itemId: `item_${bpId}`,
        id: 9600,
        blueprintId: bpId,
        name:
          bpId === 'bp_armor_storm_craft'
            ? 'Plano: Chaleco Tormenta'
            : bpId === 'bp_weapon_aug_craft'
              ? 'Plano: Fusil Táctico AUG'
              : 'Plano: Tótems de Campaña',
        description: 'Esquema técnico recuperado. Úsalo o extrae con él para desbloquear receta permanente en Mesa.',
        value: 520,
        weight: 0.1,
        quality: 5,
        foundInRaid: true,
      })
    );
  } else if (type === 'chest' && rng() < 0.22) {
    const tIds = ['totem_aegis', 'totem_marathon', 'totem_edge', 'totem_vulture'] as const;
    const tid = tIds[Math.floor(rng() * tIds.length)];
    items.push(
      makeLootItem('totem', {
        itemId: `item_${tid}`,
        id: 9500,
        totemId: tid,
        name:
          tid === 'totem_aegis'
            ? 'Tótem Égida de Plomo'
            : tid === 'totem_marathon'
              ? 'Tótem Zancada de Muelle'
              : tid === 'totem_edge'
                ? 'Tótem Filo Cortosal'
                : 'Tótem Carroñero de Carga',
        description: 'Reliquia portátil equipable en ranura de Tótems para definir tu build.',
        value: 780,
        weight: 0.2,
        quality: 4,
        foundInRaid: true,
      })
    );
  } else if (type === 'chest' || rng() < 0.35) {
    items.push(
      makeLootItem('grenade', {
        itemId: 'item_grenade_frag',
        id: 610,
        name: 'Granada de taller',
        description: 'Mantén [G] para apuntar la parábola y suelta para lanzar.',
        value: 240,
        weight: 0.45,
        quality: 3,
        foundInRaid: true,
      })
    );
  }
  return items;
}
