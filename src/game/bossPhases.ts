import type { EnemyPresetRaw } from './types';

export type BossPhaseId = 1 | 2 | 3;

export interface BossPhaseConfig {
  phase: BossPhaseId;
  label: string;
  speedMult: number;
  shootCooldownMult: number;
  dashCooldownMult: number;
  grenadeCooldownMult: number;
  burstCount: number;
  damageMult: number;
  armorBoostOnEnter: number;
  enterBark: string;
  wantsReinforcements: boolean;
}

/**
 * Multi-phase tactical progression for sector bosses (Capitán Salmuera,
 * Don Rodrigo «El Moderador Supremo», Sujeto-03:17 «Koko Tormenta»).
 * Phase 1 (>65% HP): tactical discipline.
 * Phase 2 (<=65% HP): dash/grenade surge + tighter bursts + armor bump.
 * Phase 3 (<=32% HP): desperation overload + summons reinforcement guards once.
 */
export class BossPhaseController {
  public currentPhase: BossPhaseConfig;
  private phase2Triggered = false;
  private phase3Triggered = false;
  private readonly bossKey: string;

  constructor(preset: EnemyPresetRaw | string) {
    this.bossKey = typeof preset === 'string' ? preset : preset.clave;
    this.currentPhase = this.buildPhaseConfig(1);
  }

  public evaluateHealthRatio(ratio: number): { changed: boolean; phase: BossPhaseConfig } {
    if (!this.phase2Triggered && ratio <= 0.65 && ratio > 0) {
      this.phase2Triggered = true;
      this.currentPhase = this.buildPhaseConfig(2);
      return { changed: true, phase: this.currentPhase };
    }
    if (!this.phase3Triggered && ratio <= 0.32 && ratio > 0) {
      this.phase3Triggered = true;
      this.currentPhase = this.buildPhaseConfig(3);
      return { changed: true, phase: this.currentPhase };
    }
    return { changed: false, phase: this.currentPhase };
  }

  private buildPhaseConfig(phase: BossPhaseId): BossPhaseConfig {
    if (phase === 1) {
      return {
        phase: 1,
        label: 'Fase I · Control',
        speedMult: 1.0,
        shootCooldownMult: 1.0,
        dashCooldownMult: 1.0,
        grenadeCooldownMult: 1.0,
        burstCount: this.bossKey === 'don_rodrigo' ? 5 : 4,
        damageMult: 1.0,
        armorBoostOnEnter: 0,
        enterBark: '',
        wantsReinforcements: false,
      };
    }
    if (phase === 2) {
      const enterBark =
        this.bossKey === 'don_rodrigo'
          ? '¡FASE II: CIERRE DE HILO Y EMBARGO SIN PREAVISO!'
          : this.bossKey === 'koko_tormenta'
            ? '¡CHUTE CUÁNTICO! ¡NO ME TOQUES EL ROUTER, PRINGAO!'
            : '¡SE ACABÓ LA CORTESÍA! ¡VOY A MULTAR HASTA A TU MADRE!';
      return {
        phase: 2,
        label: 'Fase II · Ofensiva',
        speedMult: 1.12,
        shootCooldownMult: 0.85,
        dashCooldownMult: 0.8,
        grenadeCooldownMult: 0.85,
        burstCount: 5,
        damageMult: 1.08,
        armorBoostOnEnter: 0.5,
        enterBark,
        wantsReinforcements: false,
      };
    }
    const enterBark =
      this.bossKey === 'don_rodrigo'
        ? '¡DERRAMA FINAL! ¡BECARIOS SIN SUELDO, AL MATADERO!'
        : this.bossKey === 'koko_tormenta'
          ? '¡LAS 03:17 SON MI RELIGIÓN! ¡CENTINELAS, QUEMAD AL HEREJE!'
          : '¡SI ME CAIGO YO NO COBRA NI DIOS! ¡REFUERZOS AL MUELLE!';
    return {
      phase: 3,
      label: 'Fase III · Sobrecarga',
      speedMult: 1.24,
      shootCooldownMult: 0.72,
      dashCooldownMult: 0.65,
      grenadeCooldownMult: 0.7,
      burstCount: 6,
      damageMult: 1.15,
      armorBoostOnEnter: 0.75,
      enterBark,
      wantsReinforcements: true,
    };
  }
}
