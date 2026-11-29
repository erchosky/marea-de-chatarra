import { computeCurrentScatterDeg, lerp, moveTowards } from '../core/formulas';
import type { CharacterBaseStats, GunStats } from './types';

export interface WeaponShotOutput {
  scatterAngleDeg: number;
  recoilKickZ: number;
  recoilYawRad: number;
  cameraShake: number;
}

export class WeaponRuntime {
  public magAmmo: number;
  public reserveAmmo: number;
  public isReloading = false;
  public reloadProgress = 0;
  public adsValue = 0;
  public recoilOffsetZ = 0;
  public recoilPitch = 0;

  // Active Tactical Reload sweet-spot window (52%..78%)
  public readonly activeWindowStart = 0.52;
  public readonly activeWindowEnd = 0.78;
  public activeReloadAttempted = false;
  public quickReloadBuffTimer = 0;

  private reloadElapsed = 0;
  private reloadDuration = 1;
  private fireCooldown = 0;
  private scatterBeforeControl: number;
  private triggerWasDown = false;
  private queuedShotTimer = 0;

  public readonly stats: GunStats;

  constructor(stats: GunStats, initialReserveMags = 5) {
    this.stats = stats;
    this.magAmmo = stats.capacity;
    this.reserveAmmo = stats.capacity * initialReserveMags;
    this.scatterBeforeControl = stats.defaultScatter;
  }

  public getCurrentScatterDeg(charStats: CharacterBaseStats): number {
    const buffMult = this.quickReloadBuffTimer > 0 ? 0.75 : 1;
    return (
      computeCurrentScatterDeg(
        this.stats,
        this.scatterBeforeControl,
        this.adsValue,
        charStats.gunScatterMultiplier
      ) * buffMult
    );
  }

  public update(
    dt: number,
    isAds: boolean,
    onReloadComplete?: () => void,
    scatterRecoveryMultiplier = 1
  ): void {
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }
    if (this.queuedShotTimer > 0) {
      this.queuedShotTimer = Math.max(0, this.queuedShotTimer - dt);
    }
    if (this.quickReloadBuffTimer > 0) {
      this.quickReloadBuffTimer = Math.max(0, this.quickReloadBuffTimer - dt);
    }

    // ADS transition (ItemAgent_Gun.UpdateAds)
    const adsRate = this.stats.adsTime > 0 ? dt / this.stats.adsTime : 10 * dt;
    this.adsValue = moveTowards(this.adsValue, isAds ? 1 : 0, adsRate);

    // Scatter recovery (exact ItemAgent_Gun.cs:731-736)
    const maxScatter = lerp(this.stats.maxScatter, this.stats.maxScatterADS, this.adsValue);
    const defaultScatter = lerp(this.stats.defaultScatter, this.stats.defaultScatterADS, this.adsValue);
    const recoverRate = lerp(this.stats.scatterRecover, this.stats.scatterRecoverADS, this.adsValue);

    if (this.scatterBeforeControl > maxScatter) {
      this.scatterBeforeControl = maxScatter;
    }
    const fastRecoverMult = this.scatterBeforeControl < defaultScatter ? 6 : 1;
    this.scatterBeforeControl = moveTowards(
      this.scatterBeforeControl,
      defaultScatter,
      recoverRate * dt * fastRecoverMult * scatterRecoveryMultiplier
    );

    // Visual recoil recovery
    this.recoilOffsetZ = moveTowards(this.recoilOffsetZ, 0, dt * 1.4);
    this.recoilPitch = moveTowards(this.recoilPitch, 0, dt * 4.5);

    // Reload timer
    if (this.isReloading) {
      this.reloadElapsed += dt;
      this.reloadProgress = Math.min(1, this.reloadElapsed / Math.max(0.1, this.reloadDuration));
      if (this.reloadElapsed >= this.reloadDuration) {
        this.finishReload();
        onReloadComplete?.();
      }
    }
  }

  public startReload(charStats: CharacterBaseStats): boolean {
    if (this.isReloading) return false;
    if (this.magAmmo >= this.stats.capacity || this.reserveAmmo <= 0) return false;
    this.queuedShotTimer = 0;
    this.isReloading = true;
    this.activeReloadAttempted = false;
    this.reloadElapsed = 0;
    this.reloadProgress = 0;
    const speedFactor = Math.max(0.4, 1 + charStats.reloadSpeedGain);
    this.reloadDuration = this.stats.reloadTime / speedFactor;
    return true;
  }

  /**
   * Skill-based Active Tactical Reload: pressing [R] inside the sweet spot finishes instantly
   * and grants a 2.6s handling buff (+18% ROF, -25% scatter). Missing just completes normal reload.
   */
  public tryActiveReload(): 'hit' | 'miss' | 'ignored' {
    if (!this.isReloading || this.activeReloadAttempted || this.reloadProgress < 0.22) {
      return 'ignored';
    }
    this.activeReloadAttempted = true;
    if (this.reloadProgress >= this.activeWindowStart && this.reloadProgress <= this.activeWindowEnd) {
      this.finishReload();
      this.quickReloadBuffTimer = 2.6;
      return 'hit';
    }
    return 'miss';
  }

  public cancelReload(): void {
    this.isReloading = false;
    this.activeReloadAttempted = false;
    this.reloadProgress = 0;
    this.reloadElapsed = 0;
    this.queuedShotTimer = 0;
  }

  private finishReload(): void {
    const needed = this.stats.capacity - this.magAmmo;
    const taken = Math.min(needed, this.reserveAmmo);
    this.magAmmo += taken;
    this.reserveAmmo -= taken;
    this.isReloading = false;
    this.activeReloadAttempted = false;
    this.reloadProgress = 0;
  }

  public addReserveAmmo(amount: number): void {
    this.reserveAmmo += amount;
  }

  public clearFireInput(): void {
    this.triggerWasDown = false;
    this.queuedShotTimer = 0;
  }

  public tryShoot(
    triggerDown: boolean,
    charStats: CharacterBaseStats,
    triggerPressed = false
  ): { fired: boolean; dryFire: boolean; shot?: WeaponShotOutput } {
    const freshPress = triggerPressed || (triggerDown && !this.triggerWasDown);
    this.triggerWasDown = triggerDown;

    const wantsShot = freshPress || this.queuedShotTimer > 0 || (this.stats.automatic && triggerDown);
    if (!wantsShot) {
      return { fired: false, dryFire: false };
    }

    if (this.isReloading || this.fireCooldown > 0) {
      if (freshPress && this.magAmmo > 0 && (!this.stats.automatic || !this.isReloading)) {
        this.queuedShotTimer = this.stats.automatic ? 0.12 : 0.14;
      }
      return { fired: false, dryFire: false };
    }

    this.queuedShotTimer = 0;

    if (this.magAmmo <= 0) {
      this.fireCooldown = 0.25;
      return { fired: false, dryFire: freshPress };
    }

    this.magAmmo -= 1;
    const rofBuff = this.quickReloadBuffTimer > 0 ? 1.18 : 1;
    const effectiveRof = Math.max(0.5, this.stats.shootSpeed * charStats.gunShootSpeedMultiplier * rofBuff);
    this.fireCooldown = 1 / effectiveRof;

    // Scatter angle before growing scatter (exact ItemAgent_Gun.cs:1118)
    const scatterAngleDeg = this.getCurrentScatterDeg(charStats);

    // Grow scatter
    const grow = lerp(this.stats.scatterGrow, this.stats.scatterGrowADS, this.adsValue);
    const maxScatter = lerp(this.stats.maxScatter, this.stats.maxScatterADS, this.adsValue);
    this.scatterBeforeControl = Math.min(maxScatter, this.scatterBeforeControl + grow);

    // Recoil kick controlled by RecoilControl
    const ctrl = Math.max(0.4, charStats.recoilControl);
    const vRand = lerp(this.stats.recoilVMin, this.stats.recoilVMax, Math.random());
    const hRand = lerp(this.stats.recoilHMin, this.stats.recoilHMax, Math.random());
    const recoilKickZ = Math.min(0.22, (vRand * this.stats.recoilScaleV) / (260 * ctrl));
    const recoilYawRad = ((hRand * this.stats.recoilScaleH) / (900 * ctrl)) * (1 - this.adsValue * 0.35);

    this.recoilOffsetZ = Math.min(0.24, this.recoilOffsetZ + recoilKickZ);
    this.recoilPitch = Math.min(0.38, this.recoilPitch + recoilKickZ * 1.4);

    return {
      fired: true,
      dryFire: false,
      shot: {
        scatterAngleDeg,
        recoilKickZ,
        recoilYawRad,
        cameraShake: Math.min(0.35, 0.08 + recoilKickZ * 0.9),
      },
    };
  }
}
