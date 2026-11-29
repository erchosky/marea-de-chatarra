/**
 * Fórmulas fieles al código C# decompilado de Escape from Duckov:
 * - ItemStatsSystem/Stat.cs (Stat.Recalculate)
 * - TeamSoda.Duckov.Core/Health.cs (Health.Hurt)
 * - TeamSoda.Duckov.Core/ItemAgent_Gun.cs (ShootOneBullet, UpdateGun, CurrentScatter)
 * - TeamSoda.Duckov.Core/Projectile.cs (caída de daño a partir de BulletDistance / 2)
 * - TeamSoda.Duckov.Core/CA_Dash.cs (curva de velocidad y coste de estamina)
 */

import type { GunStats, Team } from '../game/types';

export type StatModifierType = 'Add' | 'PercentageAdd' | 'PercentageMultiply';

export interface StatModifier {
  type: StatModifierType;
  value: number;
  order: number;
}

/**
 * Exact port of ItemStatsSystem/Stat.cs:Recalculate (lines 106-160).
 */
export function recalculateStat(baseValue: number, modifiers: StatModifier[]): number {
  const sorted = [...modifiers].sort((a, b) => a.order - b.order);
  let value = baseValue;
  let i = 0;

  while (i < sorted.length) {
    const currentOrder = sorted[i].order;
    let pctAddSum = 0;
    let hasPctAdd = false;

    while (i < sorted.length && sorted[i].order === currentOrder) {
      const mod = sorted[i];
      if (mod.type === 'Add') {
        value += mod.value;
      } else if (mod.type === 'PercentageAdd') {
        pctAddSum += mod.value;
        hasPctAdd = true;
      } else if (mod.type === 'PercentageMultiply') {
        value *= 1 + mod.value;
      }
      i++;
    }

    if (hasPctAdd) {
      value *= 1 + pctAddSum;
    }
  }

  return value;
}

export interface DamageCalculationInput {
  baseDamage: number;
  bulletDamageMultiplier?: number;
  characterDamageMultiplier?: number;
  shotCount?: number;
  traveledDistance: number;
  maxDistance: number;
  dmgOverDistance: number;
  isPlayerShooter: boolean;
  aimingEnemyHead: boolean;
  critRate: number;
  critDamageFactor: number;
  targetTeam: Team;
  damageFactorToPlayer?: number;
  bodyArmor: number;
  headArmor: number;
  armorPiercing: number;
  elementFactor?: number;
}

export interface DamageCalculationResult {
  finalDamage: number;
  isCrit: boolean;
  isFalloff: boolean;
  armorMultiplier: number;
}

/**
 * Exact port of ItemAgent_Gun.ShootOneBullet + Projectile falloff + Health.Hurt (lines 358-420).
 */
export function computeDuckovDamage(input: DamageCalculationInput): DamageCalculationResult {
  const bulletMult = input.bulletDamageMultiplier ?? 1;
  const charMult = input.characterDamageMultiplier ?? 1;
  const shotCount = Math.max(1, input.shotCount ?? 1);

  // ItemAgent_Gun.cs:1162-1167
  let damageValue = (input.baseDamage * bulletMult * charMult) / shotCount;
  if (input.baseDamage > 1 && damageValue < 1) {
    damageValue = 1;
  }

  // Projectile.cs: halfDamageDistance = distance * 0.5f; beyond that multiply by dmgOverDistance (default 0.5)
  const halfDamageDistance = input.maxDistance * 0.5;
  const isFalloff = input.traveledDistance > halfDamageDistance;
  if (isFalloff) {
    const falloffMult = input.dmgOverDistance > 0 ? input.dmgOverDistance : 0.5;
    damageValue *= falloffMult;
  }

  // ItemAgent_Gun.cs:1171-1174: Player crit is 100% if AimingEnemyHead, 0% otherwise. Enemies roll critRate.
  const effectiveCritRate = input.isPlayerShooter
    ? input.aimingEnemyHead
      ? 1
      : 0
    : input.critRate;
  const isCrit = Math.random() < effectiveCritRate;

  // Health.cs:360-363: Difficulty factor to player
  if (input.targetTeam === 'player') {
    damageValue *= input.damageFactorToPlayer ?? 1;
  }

  // Health.cs:364: Crit damage factor
  let dmg = damageValue * (isCrit ? input.critDamageFactor : 1);

  // Health.cs:371-394: Armor mitigation: 2 / (clamp(armor - armorPiercing, 0, 999) + 2)
  const armor = isCrit ? input.headArmor : input.bodyArmor;
  let armorMultiplier = 1;
  if (armor > 0) {
    const effectiveArmor = Math.max(0, Math.min(999, armor - input.armorPiercing));
    armorMultiplier = 2 / (effectiveArmor + 2);
  }
  dmg *= armorMultiplier;

  // Health.cs:405-409: Element resistance & minimum 1 damage clamp
  const elemFactor = input.elementFactor ?? 1;
  let finalDamage = dmg * elemFactor;
  if (finalDamage < 1 && finalDamage > 0 && elemFactor > 0) {
    finalDamage = 1;
  }

  return {
    finalDamage: Math.round(finalDamage * 10) / 10,
    isCrit,
    isFalloff,
    armorMultiplier,
  };
}

/**
 * Exact port of ItemAgent_Gun.cs:736 (UpdateGun scatter recovery)
 */
export function moveTowards(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

export function computeCurrentScatterDeg(
  gun: GunStats,
  scatterBeforeControl: number,
  adsValue: number,
  characterScatterMult: number
): number {
  const factor = lerp(gun.scatterFactor, gun.scatterFactorADS, adsValue);
  return scatterBeforeControl * factor * characterScatterMult;
}

/**
 * CA_Dash.cs speedCurve evaluation (burst at start, tapering smoothly into run speed)
 */
export function evaluateDashSpeedCurve(tNormalized: number): number {
  const t = Math.max(0, Math.min(1, tNormalized));
  // Smooth ease-out burst matching Unity CA_Dash curve (1.45 -> 0.55)
  return 1.45 - 0.9 * (t * t);
}
