import * as THREE from 'three';
import type { AssetLibrary } from '../core/assets';
import type { DuckovAudio, SoundKey } from '../core/audio';
import { evaluateDashSpeedCurve } from '../core/formulas';
import {
  aggregateBuildModifiers,
  computeWeightState,
  type AggregatedBuildModifiers,
  type WeightState,
} from '../data/buildSystem';
import { applyWeaponMods } from '../data/catalog';
import type {
  AmmoTypeId,
  ArmorEquip,
  BackpackId,
  BaseUpgrades,
  CharacterBaseStats,
  GunStats,
  LootItem,
  ObstacleBox,
  PerkLevels,
  SurfaceType,
  TotemId,
  WeaponKey,
  WeaponModId,
} from './types';
import { animateDuckRig, type DuckRig } from './duckAnimation';
import { WeaponRuntime } from './weapon';

export interface PlayerInputState {
  moveX: number;
  moveZ: number;
  sprint: boolean;
  crouch: boolean;
  ads: boolean;
  fireDown: boolean;
  firePressed?: boolean;
  dashPressed: boolean;
  reloadPressed: boolean;
  meleePressed: boolean;
  unburdened?: boolean;
  isSwimming?: boolean;
  tideDriftZ?: number;
  isBinoculars?: boolean;
  meleeOnly?: boolean;
  glassCannon?: boolean;
}

export type ActiveActionKind = 'bandage' | 'medkit' | 'drink' | 'food' | 'search' | 'injector';

export interface ActiveChannelAction {
  kind: ActiveActionKind;
  label: string;
  elapsed: number;
  duration: number;
  onComplete: () => void;
}

interface ForcedMoveState {
  from: THREE.Vector3;
  to: THREE.Vector3;
  elapsed: number;
  duration: number;
  arcHeight: number;
  onComplete?: () => void;
}

export class PlayerDuck {
  private static readonly FLASHLIGHT_INTENSITY = 9.5;
  /** Current "on" intensity of the flashlight (boosted at night by setFlashlightNightBoost). */
  private flashlightOnIntensity = PlayerDuck.FLASHLIGHT_INTENSITY;
  public readonly root = new THREE.Group();
  public readonly visualPivot = new THREE.Group();
  public readonly weaponMount = new THREE.Group();
  public readonly muzzlePoint = new THREE.Object3D();
  public readonly radius = 0.48;

  public health: number;
  public maxHealth: number;
  public stamina: number;
  public maxStamina: number;
  public energy = 100;
  public water = 100;
  public isDead = false;
  public isBleeding = false;
  public hasFracture = false;
  public isCrouching = false;
  public isSwimming = false;
  public flashlightOn = true;
  public energyBoostTimer = 0;
  public regenHealTimer = 0;
  public armorBuffTimer = 0;
  public staminaBuffTimer = 0;
  public stormShieldTimer = 0;
  public painkillerTimer = 0;
  private medStationLevel = 0;
  private gymLevel = 0;
  private mountedBodyArmorId: number | null = null;
  private mountedHeadArmorId: number | null = null;
  private timeSinceDamage = 10;

  public equippedTotems: TotemId[] = [];
  public equippedBackpackId: BackpackId = 'bp_courier';
  public buildModifiers: AggregatedBuildModifiers = aggregateBuildModifiers([], 'bp_courier');
  public weightState: WeightState = computeWeightState([], 26);

  private meleeCooldown = 0;
  private meleeSwingTimer = 0;
  private knifeMesh!: THREE.Object3D;
  private flashlightPivot = new THREE.Group();
  private flashlight!: THREE.SpotLight;
  private flashlightTarget = new THREE.Object3D();
  private visionWedge!: THREE.Mesh;

  public bodyArmor: ArmorEquip | null = null;
  public headArmor: ArmorEquip | null = null;

  public useApAmmo = false;
  public apAmmoRounds = 0;
  public ammoType: AmmoTypeId = 'std';
  public ammoReserves: { inc: number; hp: number } = { inc: 0, hp: 0 };

  public weapons: [WeaponRuntime, WeaponRuntime];
  public activeWeaponIndex = 0;

  public activeAction: ActiveChannelAction | null = null;

  public readonly dashStaminaCost = 10;
  public readonly dashDuration = 0.24;
  public readonly dashCooldown = 0.28;
  public isDashing = false;
  private dashTimer = 0;
  private dashCooldownTimer = 0;
  private dashDir = new THREE.Vector3(0, 0, 1);
  public invulnTimer = 0;

  // Polish #14: Reload input buffer during dash exit
  private bufferedReloadTimer = 0;
  private bufferedReloadWeaponKey: WeaponKey | null = null;
  // Polish #15: Player occluded silhouette mesh (visible behind tall walls)
  private occludedSilhouette!: THREE.Mesh;

  private forcedMove: ForcedMoveState | null = null;

  private staminaRecoverTimer = 0;
  private bleedTickAccum = 0;
  private survivalTickAccum = 0;

  public velocity = new THREE.Vector3();
  public aimDirection = new THREE.Vector3(0, 0, 1);
  private walkCycle = 0;
  private footstepAccum = 0;
  private hitFlashTimer = 0;
  private animElapsed = 0;
  private hitFlinch = 0;
  private recoilKick = 0;
  private recentDashTimer = 0;
  public inLowCover = false;

  private rig: DuckRig;
  private weaponMeshes = new Map<WeaponKey, THREE.Group>();
  private weaponStash = new Map<WeaponKey, WeaponRuntime>();
  private flashMaterials: THREE.MeshStandardMaterial[] = [];
  private helmetNode: THREE.Group;
  private armorNode: THREE.Group;

  public stats: CharacterBaseStats;

  constructor(
    private readonly baseStats: CharacterBaseStats,
    private weaponsByKey: Record<WeaponKey, GunStats>,
    initialSlots: [WeaponKey, WeaponKey],
    private assets: AssetLibrary,
    private audio: DuckovAudio
  ) {
    this.stats = { ...baseStats };
    this.maxHealth = this.stats.maxHealth;
    this.health = this.maxHealth;
    this.maxStamina = this.stats.stamina;
    this.stamina = this.maxStamina;

    this.weapons = [
      new WeaponRuntime(weaponsByKey[initialSlots[0]], 5),
      new WeaponRuntime(weaponsByKey[initialSlots[1]], 4),
    ];

    this.root.add(this.visualPivot);

    const built = this.assets.buildDuckCharacter('player');
    this.rig = built.rig;
    this.flashMaterials.push(...built.flashMaterials);
    this.helmetNode = built.helmetNode;
    this.armorNode = built.armorNode;
    this.visualPivot.add(built.group);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 24),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    this.root.add(shadowDisc);

    // Polish #15: Subtle X-ray silhouette shown only when occluded behind a tall wall
    this.occludedSilhouette = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.34, 0.56, 6, 12),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.36,
        depthTest: false,
        depthWrite: false,
      })
    );
    this.occludedSilhouette.position.y = 0.68;
    this.occludedSilhouette.renderOrder = 999;
    this.occludedSilhouette.visible = false;
    this.root.add(this.occludedSilhouette);

    this.weaponMount.position.set(0.42, 0.66, 0.28);
    this.visualPivot.add(this.weaponMount);

    const weaponSizes: Record<WeaponKey, [number, number]> = {
      gun_glick: [0.22, 0.16],
      gun_ak47: [0.34, 0.26],
      gun_mp155: [0.3, 0.28],
      gun_m14: [0.34, 0.3],
      gun_rotomartillo: [0.3, 0.23],
      gun_aug: [0.34, 0.25],
      gun_sv98: [0.38, 0.32],
    };

    (Object.keys(weaponSizes) as WeaponKey[]).forEach((key) => {
      const [h, zOff] = weaponSizes[key];
      const gunMesh = this.assets.instantiateNormalized(key, h, { groundY: false, centerXZ: true });
      gunMesh.position.set(0, 0, zOff);
      gunMesh.visible = false;
      this.weaponMount.add(gunMesh);
      this.weaponMeshes.set(key, gunMesh);
    });

    this.muzzlePoint.position.set(0, 0.04, 0.72);
    this.weaponMount.add(this.muzzlePoint);

    this.knifeMesh = this.assets.instantiateNormalized('prop_knife', 0.45, { groundY: false, centerXZ: true });
    this.knifeMesh.position.set(-0.2, 0.08, 0.42);
    this.knifeMesh.rotation.x = Math.PI * 0.45;
    this.knifeMesh.visible = false;
    this.weaponMount.add(this.knifeMesh);

    this.visualPivot.add(this.flashlightPivot);

    this.flashlight = new THREE.SpotLight(0xfff4d6, PlayerDuck.FLASHLIGHT_INTENSITY, 24, Math.PI * 0.28, 0.55, 1.3);
    this.flashlight.position.set(0, 1.15, 0.35);
    this.flashlightTarget.position.set(0, 0.2, 11);
    this.flashlightPivot.add(this.flashlight);
    this.flashlightPivot.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    // CircleGeometry(+Y = +PI/2) rotated -PI/2 around X maps -PI/2 to +Z (forward)!
    const wedgeGeo = new THREE.CircleGeometry(14.5, 28, -Math.PI * 0.5 - 0.85, 1.7);
    wedgeGeo.rotateX(-Math.PI / 2);
    this.visionWedge = new THREE.Mesh(
      wedgeGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.055,
        depthWrite: false,
      })
    );
    this.visionWedge.position.y = 0.04;
    this.flashlightPivot.add(this.visionWedge);

    this.syncWeaponVisual();
  }

  public get isInForcedMove(): boolean {
    return this.forcedMove !== null;
  }

  public startForcedMove(
    to: THREE.Vector3,
    duration: number,
    arcHeight = 0.65,
    onComplete?: () => void
  ): boolean {
    if (this.isDead || this.forcedMove || this.isDashing) return false;
    this.activeAction = null;
    this.activeWeapon.cancelReload();
    this.forcedMove = {
      from: this.root.position.clone(),
      to: to.clone(),
      elapsed: 0,
      duration: Math.max(0.15, duration),
      arcHeight,
      onComplete,
    };
    this.velocity.set(0, 0, 0);
    return true;
  }

  public setFlashlightNightBoost(isNight: boolean): void {
    this.flashlightOnIntensity = isNight ? 18.0 : PlayerDuck.FLASHLIGHT_INTENSITY;
    this.flashlight.intensity = this.flashlightOn ? this.flashlightOnIntensity : 0;
    this.flashlight.distance = isNight ? 32 : 24;
  }

  public applyPerks(perks: PerkLevels, glassCannon = false, baseUpgrades?: BaseUpgrades): void {
    this.medStationLevel = baseUpgrades?.medStationLevel ?? 0;
    this.gymLevel = baseUpgrades?.gymLevel ?? 0;
    this.buildModifiers = aggregateBuildModifiers(this.equippedTotems, this.equippedBackpackId);
    const gymSpeedMult = (1 + this.gymLevel * 0.08) * this.buildModifiers.speedMult;
    const gymStamMult = (1 + this.gymLevel * 0.1) * this.buildModifiers.staminaMult;
    const baseMaxHp = this.baseStats.maxHealth + perks.vitality * 20;
    this.stats = {
      ...this.baseStats,
      walkSpeed: this.baseStats.walkSpeed * gymSpeedMult,
      runSpeed: this.baseStats.runSpeed * gymSpeedMult,
      maxHealth: glassCannon ? Math.round(baseMaxHp * 0.65) : baseMaxHp,
      stamina: Math.round((this.baseStats.stamina + perks.stamina * 25) * gymStamMult),
      staminaRecoverRate: this.baseStats.staminaRecoverRate * (1 + perks.stamina * 0.15) * gymStamMult,
      reloadSpeedGain: this.baseStats.reloadSpeedGain + perks.reload * 0.15 + this.buildModifiers.reloadSpeedBonus,
      gunDamageMultiplier:
        this.baseStats.gunDamageMultiplier *
        (1 + perks.firepower * 0.1) *
        this.buildModifiers.damageMult *
        (glassCannon ? 1.4 : 1),
      gunDistanceMultiplier: this.baseStats.gunDistanceMultiplier * this.buildModifiers.rangeMult,
      gunScatterMultiplier: this.baseStats.gunScatterMultiplier * this.buildModifiers.moveScatterMult,
    };
    this.maxHealth = this.stats.maxHealth;
    this.maxStamina = this.stats.stamina;
    this.health = Math.min(this.health, this.maxHealth);
    this.stamina = Math.min(this.stamina, this.maxStamina);
    if (this.buildModifiers.fractureImmune) this.hasFracture = false;
  }

  public applyBuildLoadout(
    totems: TotemId[],
    backpackId: BackpackId,
    backpackItems: LootItem[],
    perks: PerkLevels,
    glassCannon = false,
    baseUpgrades?: BaseUpgrades
  ): void {
    this.equippedTotems = [...totems];
    this.equippedBackpackId = backpackId;
    this.buildModifiers = aggregateBuildModifiers(this.equippedTotems, this.equippedBackpackId);
    this.weightState = computeWeightState(backpackItems, this.buildModifiers.maxWeightKg);
    this.applyPerks(perks, glassCannon, baseUpgrades);
  }

  public updateCarryWeight(backpackItems: LootItem[]): WeightState {
    this.weightState = computeWeightState(backpackItems, this.buildModifiers.maxWeightKg);
    return this.weightState;
  }

  public get activeWeapon(): WeaponRuntime {
    return this.weapons[this.activeWeaponIndex];
  }

  public get canDash(): boolean {
    return (
      !this.isDashing &&
      !this.isSwimming &&
      !this.forcedMove &&
      this.dashCooldownTimer <= 0 &&
      this.stamina >= this.dashStaminaCost
    );
  }

  public toggleWeapon(): void {
    this.switchWeapon(this.activeWeaponIndex === 0 ? 1 : 0);
  }

  public get effectiveBodyArmor(): number {
    const base = this.bodyArmor && this.bodyArmor.durability > 0 ? this.bodyArmor.armorRating : 0;
    return base + this.buildModifiers.armorBonus + (this.armorBuffTimer > 0 ? 2.5 : 0);
  }

  public get effectiveHeadArmor(): number {
    const base = this.headArmor && this.headArmor.durability > 0 ? this.headArmor.armorRating : 0;
    return base + (this.armorBuffTimer > 0 ? 2.0 : 0);
  }

  public get stormResistance(): number {
    if (this.stormShieldTimer > 0) return 1.0;
    const bodyProt =
      this.bodyArmor && this.bodyArmor.durability > 0 ? this.bodyArmor.stormProtection ?? 0 : 0;
    const headProt =
      this.headArmor && this.headArmor.durability > 0 ? this.headArmor.stormProtection ?? 0 : 0;
    return Math.min(1, Math.max(0, bodyProt + headProt + this.buildModifiers.stormProtectionBonus));
  }

  public getEffectiveAmmoType(): AmmoTypeId {
    if (this.ammoType === 'ap' && this.apAmmoRounds > 0) return 'ap';
    if (this.ammoType === 'inc' && this.ammoReserves.inc > 0) return 'inc';
    if (this.ammoType === 'hp' && this.ammoReserves.hp > 0) return 'hp';
    if (this.useApAmmo && this.apAmmoRounds > 0) return 'ap';
    return 'std';
  }

  public cycleAmmoType(): { type: AmmoTypeId; remaining: number } {
    const order: AmmoTypeId[] = ['std', 'ap', 'inc', 'hp'];
    const cur = this.getEffectiveAmmoType();
    const startIdx = order.indexOf(cur);
    for (let offset = 1; offset <= order.length; offset++) {
      const candidate = order[(startIdx + offset) % order.length];
      if (candidate === 'std') {
        this.ammoType = 'std';
        this.useApAmmo = false;
        return { type: 'std', remaining: -1 };
      }
      if (candidate === 'ap' && this.apAmmoRounds > 0) {
        this.ammoType = 'ap';
        this.useApAmmo = true;
        return { type: 'ap', remaining: this.apAmmoRounds };
      }
      if (candidate === 'inc' && this.ammoReserves.inc > 0) {
        this.ammoType = 'inc';
        this.useApAmmo = false;
        return { type: 'inc', remaining: this.ammoReserves.inc };
      }
      if (candidate === 'hp' && this.ammoReserves.hp > 0) {
        this.ammoType = 'hp';
        this.useApAmmo = false;
        return { type: 'hp', remaining: this.ammoReserves.hp };
      }
    }
    this.ammoType = 'std';
    this.useApAmmo = false;
    return { type: 'std', remaining: -1 };
  }

  public get bonusArmorPiercing(): number {
    return this.useApAmmo && this.apAmmoRounds > 0 ? 2.5 : 0;
  }

  public syncArmorVisuals(): void {
    const hasHead = this.headArmor !== null && this.headArmor.durability > 0;
    const hasBody = this.bodyArmor !== null && this.bodyArmor.durability > 0;
    if (hasHead && this.headArmor && this.mountedHeadArmorId !== this.headArmor.id) {
      this.helmetNode.clear();
      const vis = this.assets.buildEquipmentVisual('head', this.headArmor.id);
      if (vis) this.helmetNode.add(vis);
      this.mountedHeadArmorId = this.headArmor.id;
    }
    if (hasBody && this.bodyArmor && this.mountedBodyArmorId !== this.bodyArmor.id) {
      this.armorNode.clear();
      const vis = this.assets.buildEquipmentVisual('body', this.bodyArmor.id);
      if (vis) this.armorNode.add(vis);
      this.mountedBodyArmorId = this.bodyArmor.id;
    }
    this.helmetNode.visible = hasHead;
    this.armorNode.visible = hasBody;
  }

  private syncWeaponVisual(): void {
    const activeKey = this.activeWeapon.stats.modelKey;
    const hideAll = this.isSwimming;
    this.weaponMeshes.forEach((mesh, key) => {
      mesh.visible = !hideAll && key === activeKey;
    });
    const muzzleZ =
      activeKey === 'gun_glick'
        ? 0.56
        : activeKey === 'gun_sv98'
          ? 1.04
          : activeKey === 'gun_m14'
            ? 0.92
            : activeKey === 'gun_rotomartillo'
              ? 0.78
              : 0.86;
    this.muzzlePoint.position.set(0, 0.04, muzzleZ);
  }

  public equipWeaponInSlot(
    slotIndex: 0 | 1,
    weaponKey: WeaponKey,
    extraReserveMags = 4,
    mods: WeaponModId[] = []
  ): boolean {
    const current = this.weapons[slotIndex];
    if (current.stats.modelKey === weaponKey) {
      const prevMag = current.magAmmo;
      const prevRes = current.reserveAmmo;
      const next = new WeaponRuntime(applyWeaponMods(this.weaponsByKey[weaponKey], mods), extraReserveMags);
      next.magAmmo = Math.min(next.stats.capacity, prevMag);
      next.reserveAmmo = Math.max(next.reserveAmmo, prevRes);
      this.weapons[slotIndex] = next;
      return true;
    }
    const otherIndex: 0 | 1 = slotIndex === 0 ? 1 : 0;
    current.cancelReload();
    if (this.weapons[otherIndex].stats.modelKey === weaponKey) {
      this.weapons[slotIndex] = this.weapons[otherIndex];
      this.weapons[otherIndex] = current;
    } else {
      this.weaponStash.set(current.stats.modelKey, current);
      const stashed = this.weaponStash.get(weaponKey);
      this.weaponStash.delete(weaponKey);
      this.weapons[slotIndex] =
        stashed ?? new WeaponRuntime(applyWeaponMods(this.weaponsByKey[weaponKey], mods), extraReserveMags);
    }
    this.syncWeaponVisual();
    this.audio.play('ui_equip', 0.48, 0.04);
    return true;
  }

  public refreshEquippedWeaponMods(equippedMods: Partial<Record<WeaponKey, WeaponModId[]>>): void {
    for (const slot of [0, 1] as const) {
      const cur = this.weapons[slot];
      const key = cur.stats.modelKey;
      const modded = applyWeaponMods(this.weaponsByKey[key], equippedMods[key] ?? []);
      const next = new WeaponRuntime(modded, 5);
      next.magAmmo = modded.capacity;
      next.reserveAmmo = Math.max(cur.reserveAmmo, modded.capacity * 4);
      this.weapons[slot] = next;
    }
    this.weaponStash.clear();
  }

  public toggleFlashlight(): boolean {
    this.flashlightOn = !this.flashlightOn;
    this.audio.play('ui_equip', 0.35, 0.15);
    return this.flashlightOn;
  }

  /** Sets the light state for a location up front so shaders can be precompiled for it. */
  public applyLocationLighting(isBaseLevel: boolean): void {
    this.flashlight.visible = !isBaseLevel;
  }

  public resetForLocation(
    spawnPos: THREE.Vector3,
    slots: [WeaponKey, WeaponKey],
    bodyArmor: ArmorEquip | null,
    headArmor: ArmorEquip | null,
    perks: PerkLevels,
    apAmmoRounds: number,
    fullRestore: boolean,
    equippedMods: Partial<Record<WeaponKey, WeaponModId[]>> = {},
    glassCannon = false,
    baseUpgrades?: BaseUpgrades
  ): void {
    this.applyPerks(perks, glassCannon, baseUpgrades);
    this.root.position.copy(spawnPos);
    if (fullRestore) {
      this.health = this.maxHealth;
      this.stamina = this.maxStamina;
      this.energy = 100;
      this.water = 100;
      this.isBleeding = false;
      this.hasFracture = false;
    }
    this.isDead = false;
    this.isCrouching = false;
    this.isSwimming = false;
    this.forcedMove = null;
    this.energyBoostTimer = 0;
    this.regenHealTimer = 0;
    this.armorBuffTimer = 0;
    this.staminaBuffTimer = 0;
    this.stormShieldTimer = 0;
    this.painkillerTimer = 0;
    this.timeSinceDamage = 10;
    this.activeAction = null;
    this.bleedTickAccum = 0;
    this.survivalTickAccum = 0;
    this.staminaRecoverTimer = 0;
    this.footstepAccum = 0;
    this.hitFlashTimer = 0;
    this.hitFlinch = 0;
    this.recoilKick = 0;
    this.recentDashTimer = 0;
    this.inLowCover = false;
    this.meleeCooldown = 0;
    this.meleeSwingTimer = 0;
    for (const m of this.flashMaterials) m.emissive.setRGB(0, 0, 0);
    this.useApAmmo = false;
    this.isDashing = false;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.invulnTimer = 0;
    this.velocity.set(0, 0, 0);
    this.visualPivot.rotation.set(0, 0, 0);
    this.flashlightPivot.rotation.set(0, 0, 0);
    this.visualPivot.position.set(0, 0, 0);
    this.visualPivot.scale.set(1, 1, 1);

    this.bodyArmor = bodyArmor;
    this.headArmor = headArmor;
    this.syncArmorVisuals();

    this.apAmmoRounds = apAmmoRounds;
    this.useApAmmo = this.ammoType === 'ap' && apAmmoRounds > 0;
    if (this.getEffectiveAmmoType() === 'std') this.ammoType = 'std';
    this.weaponStash.clear();
    this.weapons = [
      new WeaponRuntime(applyWeaponMods(this.weaponsByKey[slots[0]], equippedMods[slots[0]] ?? []), 5),
      new WeaponRuntime(applyWeaponMods(this.weaponsByKey[slots[1]], equippedMods[slots[1]] ?? []), 4),
    ];
    this.activeWeaponIndex = 0;
    this.syncWeaponVisual();
  }

  public setOccludedBehindWall(occluded: boolean): void {
    if (this.occludedSilhouette) this.occludedSilhouette.visible = occluded && !this.isDead;
  }

  public clearBufferedReload(): void {
    this.bufferedReloadTimer = 0;
    this.bufferedReloadWeaponKey = null;
  }

  public switchWeapon(index: number, silent = false): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.weapons.length) return;
    if (index === this.activeWeaponIndex && !silent) return;
    this.clearBufferedReload();
    this.activeWeapon.cancelReload();
    this.activeWeaponIndex = index;
    this.syncWeaponVisual();
    if (!silent) this.audio.play('equip_gun', 0.45, 0.05);
  }

  public startChannelAction(action: ActiveChannelAction): boolean {
    if (this.isDead || this.isDashing || this.forcedMove || this.activeAction) return false;
    this.activeWeapon.cancelReload();
    this.activeAction = action;
    return true;
  }

  public consumeItem(
    item: LootItem,
    removeFn: () => void,
    onFeedback: (msg: string) => void
  ): boolean {
    if (this.activeAction || this.isDead || this.isSwimming) return false;

    if (item.kind === 'bandage') {
      this.audio.play('use_bandage', 0.55, 0.04);
      const dur = 0.45 / this.buildModifiers.healSpeedMult;
      return this.startChannelAction({
        kind: 'bandage',
        label: 'Aplicando Venda…',
        elapsed: 0,
        duration: dur,
        onComplete: () => {
          removeFn();
          this.isBleeding = false;
          const h = this.heal(14);
          onFeedback(`Venda aplicada: sangrado detenido (+${h} HP)`);
        },
      });
    }

    if (item.kind === 'splint') {
      this.audio.play('use_bandage', 0.55, 0.06);
      const dur = 0.48 / this.buildModifiers.healSpeedMult;
      return this.startChannelAction({
        kind: 'bandage',
        label: 'Entablillando fractura…',
        elapsed: 0,
        duration: dur,
        onComplete: () => {
          removeFn();
          this.hasFracture = false;
          const h = this.heal(6);
          onFeedback(`Férula aplicada: fractura corregida${h > 0 ? ` (+${h} HP)` : ''}`);
        },
      });
    }

    if (item.kind === 'painkiller') {
      this.audio.play('use_drink', 0.52, 0.08);
      return this.startChannelAction({
        kind: 'injector',
        label: `Tomando ${item.name}…`,
        elapsed: 0,
        duration: 0.32,
        onComplete: () => {
          removeFn();
          this.painkillerTimer = 45.0;
          onFeedback('Analgésico activo (45 s): ignora penalización de fractura y reduce retroceso por impacto');
        },
      });
    }

    if (item.kind === 'medkit' || item.kind === 'medkit_big') {
      const healAmt = item.kind === 'medkit_big' ? 85 : 50;
      this.audio.play('use_medkit', 0.55, 0.04);
      const dur = (item.kind === 'medkit_big' ? 0.85 : 0.7) / this.buildModifiers.healSpeedMult;
      return this.startChannelAction({
        kind: 'medkit',
        label: `Usando ${item.name}…`,
        elapsed: 0,
        duration: dur,
        onComplete: () => {
          removeFn();
          this.isBleeding = false;
          const curedFrac = this.hasFracture;
          this.hasFracture = false;
          const h = this.heal(healAmt);
          onFeedback(`${item.name}: +${h} HP${curedFrac ? ' · Fractura curada' : ''}`);
        },
      });
    }

    if (item.kind === 'drink') {
      this.audio.play('use_drink', 0.55, 0.04);
      return this.startChannelAction({
        kind: 'drink',
        label: `Bebiendo ${item.name}…`,
        elapsed: 0,
        duration: 0.4,
        onComplete: () => {
          removeFn();
          this.water = Math.min(100, this.water + 45);
          this.stamina = this.maxStamina;
          this.energyBoostTimer = 18;
          onFeedback(`${item.name}: +45 Hidratación + 18 s de impulso`);
        },
      });
    }

    if (item.kind === 'food') {
      this.audio.play('use_drink', 0.48, 0.1);
      const isWater = item.name.toLowerCase().includes('agua');
      return this.startChannelAction({
        kind: 'food',
        label: isWater ? `Bebiendo ${item.name}…` : `Comiendo ${item.name}…`,
        elapsed: 0,
        duration: 0.45,
        onComplete: () => {
          removeFn();
          if (isWater) {
            this.water = Math.min(100, this.water + 50);
            this.stamina = Math.min(this.maxStamina, this.stamina + 25);
            onFeedback(`${item.name}: +50 Hidratación`);
          } else {
            this.energy = Math.min(100, this.energy + 40);
            this.heal(10);
            onFeedback(`${item.name}: +40 Energía (+10 HP)`);
          }
        },
      });
    }

    if (
      item.kind === 'injector_heal' ||
      item.kind === 'injector_armor' ||
      item.kind === 'injector_stamina' ||
      item.kind === 'injector_storm'
    ) {
      this.audio.play('use_medkit', 0.55, 0.06);
      return this.startChannelAction({
        kind: 'injector',
        label: `Inyectando ${item.name}…`,
        elapsed: 0,
        duration: 0.3,
        onComplete: () => {
          removeFn();
          if (item.kind === 'injector_heal') {
            this.isBleeding = false;
            this.regenHealTimer = 8.0;
            const burst = this.heal(12);
            onFeedback(`Inyector de Recuperación (+${burst} HP + 8s regeneración)`);
          } else if (item.kind === 'injector_armor') {
            this.armorBuffTimer = 25.0;
            onFeedback('Piel de Piedra activa: +2.5 blindaje durante 25s');
          } else if (item.kind === 'injector_stamina') {
            this.staminaBuffTimer = 25.0;
            this.stamina = this.maxStamina;
            onFeedback('Resistencia activa: sprint infinito +16% vel. (25s)');
          } else {
            this.stormShieldTimer = 75.0;
            onFeedback('Antitormenta activo: inmunidad ambiental total (75s)');
          }
        },
      });
    }

    return false;
  }

  public quack(): void {
    if (this.isDead) return;
    this.audio.play('quack', 0.58, 0.08);
  }

  public useStamina(amount: number): void {
    if (amount <= 0 || this.staminaBuffTimer > 0) return;
    this.staminaRecoverTimer = 0;
    this.stamina = Math.max(0, this.stamina - amount);
  }

  public heal(amount: number): number {
    const scaled = amount * (1 + this.medStationLevel * 0.1);
    const before = this.health;
    this.health = Math.min(this.maxHealth, this.health + scaled);
    return Math.round((this.health - before) * 10) / 10;
  }

  public applyDamage(
    amount: number,
    isCrit: boolean,
    armorBreak: number,
    bleedChance: number,
    fractureChance = 0
  ): {
    applied: boolean;
    died: boolean;
    startedBleeding: boolean;
    startedFracture?: boolean;
  } {
    if (this.isDead || this.invulnTimer > 0) return { applied: false, died: false, startedBleeding: false };
    this.timeSinceDamage = 0;
    this.health = Math.max(0, this.health - amount);
    this.hitFlashTimer = 0.14;
    if (this.painkillerTimer <= 0) {
      this.hitFlinch = Math.min(1, this.hitFlinch + (isCrit ? 0.9 : 0.65));
    }

    // armorBreak 0 = environmental damage (storm hazard): it bypasses armor and must not wear it down.
    const piece = isCrit ? this.headArmor : this.bodyArmor;
    if (armorBreak > 0 && piece && piece.durability > 0) {
      piece.durability = Math.max(0, piece.durability - Math.max(2, armorBreak));
      if (piece.durability <= 0) this.syncArmorVisuals();
    }

    let startedBleeding = false;
    if (!this.isBleeding && bleedChance > 0 && Math.random() < bleedChance) {
      this.isBleeding = true;
      startedBleeding = true;
    }

    let startedFracture = false;
    if (
      !this.hasFracture &&
      !this.buildModifiers.fractureImmune &&
      fractureChance > 0 &&
      Math.random() < fractureChance
    ) {
      this.hasFracture = true;
      startedFracture = true;
    }

    if (this.health <= 0) {
      this.die();
      return { applied: true, died: true, startedBleeding, startedFracture };
    }
    return { applied: true, died: false, startedBleeding, startedFracture };
  }

  private die(): void {
    this.isDead = true;
    this.isDashing = false;
    this.forcedMove = null;
    this.activeAction = null;
    this.velocity.set(0, 0, 0);
    this.activeWeapon.cancelReload();
    this.visualPivot.rotation.x = 0;
    this.visualPivot.rotation.z = Math.PI * 0.45;
    this.visualPivot.position.y = 0.25;
    this.flashlight.intensity = 0;
    this.visionWedge.visible = false;
    this.audio.play('duck_death', 0.6, 0.06);
  }

  public getMuzzleWorldPosition(): THREE.Vector3 {
    const out = new THREE.Vector3();
    this.muzzlePoint.getWorldPosition(out);
    return out;
  }

  private getShootSoundKey(type: GunStats['audioType']): SoundKey {
    if (type === 'sniper') return 'shoot_sniper';
    if (type === 'rifle') return 'shoot_ak47';
    if (type === 'shotgun') return 'shoot_shotgun';
    if (type === 'marksman') return 'shoot_m14';
    if (type === 'smg') return 'shoot_smg';
    return 'shoot_pistol';
  }

  private getReloadSoundKeys(type: GunStats['audioType']): [SoundKey, SoundKey] {
    if (type === 'shotgun') return ['reload_shotgun', 'reload_shotgun'];
    if (type === 'rifle' || type === 'marksman' || type === 'sniper') {
      return ['reload_rifle_start', 'reload_rifle_end'];
    }
    return ['reload_pistol_start', 'reload_pistol_end'];
  }

  private checkNearLowCover(obstacles?: ObstacleBox[]): boolean {
    if (!obstacles || obstacles.length === 0) return false;
    const px = this.root.position.x;
    const pz = this.root.position.z;
    const checkR = this.radius + 0.85;
    const checkRSq = checkR * checkR;
    for (const box of obstacles) {
      if (box.active === false || !box.blocksBullets) continue;
      if (box.height < 0.65 || box.height > 2.35) continue;
      const cx = Math.max(box.minX, Math.min(px, box.maxX));
      const cz = Math.max(box.minZ, Math.min(pz, box.maxZ));
      const dx = px - cx;
      const dz = pz - cz;
      if (dx * dx + dz * dz <= checkRSq) return true;
    }
    return false;
  }

  public update(
    dt: number,
    input: PlayerInputState,
    aimWorldPoint: THREE.Vector3,
    isBaseLevel: boolean,
    resolveCollisionFn: (pos: THREE.Vector3, radius: number) => void,
    options?: { surface?: SurfaceType; allowPracticeFire?: boolean; speedMultiplier?: number; obstacles?: ObstacleBox[] }
  ): {
    didShoot: boolean;
    sampledFireInput?: boolean;
    didDash: boolean;
    didMelee: boolean;
    didDashMelee: boolean;
    cancelledActionByDash: boolean;
    activeReloadHit: boolean;
    inLowCover: boolean;
    footstepNoiseRange: number;
    scatterDeg: number;
    cameraShake: number;
    reloadDone: boolean;
    bledOut: boolean;
  } {
    this.animElapsed += dt;
    if (this.hitFlinch > 0) this.hitFlinch = Math.max(0, this.hitFlinch - dt * 5.2);
    if (this.recoilKick > 0) this.recoilKick = Math.max(0, this.recoilKick - dt * 6.5);
    if (this.recentDashTimer > 0) this.recentDashTimer = Math.max(0, this.recentDashTimer - dt);

    if (this.isDead) {
      // Dim instead of hiding: changing the scene's light count recompiles every lit shader (~300 ms freeze)
      this.flashlight.intensity = 0;
      this.visionWedge.visible = false;
      this.inLowCover = false;
      animateDuckRig(this.rig, {
        dt,
        elapsed: this.animElapsed,
        vx: 0,
        vz: 0,
        facingYaw: this.visualPivot.rotation.y,
        walkPhase: this.walkCycle,
        isDead: true,
      });
      return {
        didShoot: false,
        didDash: false,
        didMelee: false,
        didDashMelee: false,
        cancelledActionByDash: false,
        activeReloadHit: false,
        inLowCover: false,
        footstepNoiseRange: 0,
        scatterDeg: 0,
        cameraShake: 0,
        reloadDone: false,
        bledOut: false,
      };
    }

    // Swimming weapon holster sync (Idea 16)
    const nowSwimming = !isBaseLevel && input.isSwimming === true;
    if (nowSwimming !== this.isSwimming) {
      this.isSwimming = nowSwimming;
      if (this.isSwimming) {
        this.activeWeapon.cancelReload();
      }
      this.syncWeaponVisual();
    }

    // Forced movement animation (Vault low fence / One-way drop)
    if (this.forcedMove) {
      const fm = this.forcedMove;
      fm.elapsed += dt;
      const t = Math.min(1, fm.elapsed / fm.duration);
      this.root.position.lerpVectors(fm.from, fm.to, t);
      this.root.position.y = THREE.MathUtils.lerp(fm.from.y, fm.to.y, t) + Math.sin(t * Math.PI) * fm.arcHeight;
      this.visualPivot.rotation.x = Math.sin(t * Math.PI) * 0.35;
      animateDuckRig(this.rig, {
        dt,
        elapsed: this.animElapsed,
        vx: 0,
        vz: 0,
        facingYaw: this.visualPivot.rotation.y,
        walkPhase: this.walkCycle,
        isDashing: true,
        dashProgress: t,
      });
      if (t >= 1) {
        this.root.position.copy(fm.to);
        this.visualPivot.rotation.x = 0;
        const done = fm.onComplete;
        this.forcedMove = null;
        done?.();
      }
      return {
        didShoot: false,
        didDash: false,
        didMelee: false,
        didDashMelee: false,
        cancelledActionByDash: false,
        activeReloadHit: false,
        inLowCover: false,
        footstepNoiseRange: 0,
        scatterDeg: 0,
        cameraShake: 0,
        reloadDone: false,
        bledOut: false,
      };
    }

    // Visibility only changes with the location (a loading moment); on/off is done via intensity so
    // toggling the flashlight mid-raid doesn't change the light count and stall on shader recompiles.
    this.flashlight.visible = !isBaseLevel;
    this.flashlight.intensity = this.flashlightOn ? this.flashlightOnIntensity : 0;
    this.visionWedge.visible = !isBaseLevel;
    this.isCrouching = !isBaseLevel && !this.isSwimming && input.crouch && !this.isDashing;
    this.inLowCover = this.isCrouching && this.checkNearLowCover(options?.obstacles);

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.dashCooldownTimer > 0) this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
    if (this.meleeCooldown > 0) this.meleeCooldown = Math.max(0, this.meleeCooldown - dt);
    if (this.energyBoostTimer > 0) this.energyBoostTimer = Math.max(0, this.energyBoostTimer - dt);
    if (this.armorBuffTimer > 0) this.armorBuffTimer = Math.max(0, this.armorBuffTimer - dt);
    if (this.staminaBuffTimer > 0) {
      this.staminaBuffTimer = Math.max(0, this.staminaBuffTimer - dt);
      this.stamina = this.maxStamina;
    }
    if (this.stormShieldTimer > 0) this.stormShieldTimer = Math.max(0, this.stormShieldTimer - dt);
    if (this.painkillerTimer > 0) this.painkillerTimer = Math.max(0, this.painkillerTimer - dt);
    if (this.regenHealTimer > 0) {
      this.regenHealTimer = Math.max(0, this.regenHealTimer - dt);
      this.health = Math.min(this.maxHealth, this.health + 6.8 * dt);
    }
    this.timeSinceDamage += dt;
    if (!isBaseLevel && this.buildModifiers.outOfCombatRegenPerSec > 0 && this.timeSinceDamage >= 7.0) {
      this.health = Math.min(this.maxHealth, this.health + this.buildModifiers.outOfCombatRegenPerSec * dt);
    }

    if (this.meleeSwingTimer > 0) {
      this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
      const t = 1 - this.meleeSwingTimer / 0.24;
      this.knifeMesh.visible = true;
      this.knifeMesh.rotation.y = -1.3 + t * 2.6;
      if (this.meleeSwingTimer <= 0) this.knifeMesh.visible = false;
    }

    if (!isBaseLevel) {
      this.survivalTickAccum += dt;
      if (this.survivalTickAccum >= 2.0) {
        this.survivalTickAccum = 0;
        this.energy = Math.max(0, this.energy - 0.35);
        this.water = Math.max(0, this.water - 0.42);
      }
    } else {
      this.health = Math.min(this.maxHealth, this.health + 15 * dt);
      this.stamina = this.maxStamina;
      this.isBleeding = false;
    }

    if (!isBaseLevel && this.isBleeding) {
      this.bleedTickAccum += dt;
      if (this.bleedTickAccum >= 1.0) {
        this.bleedTickAccum = 0;
        this.health = Math.max(0, this.health - 1.8 * this.buildModifiers.bleedDurationMult);
        this.hitFlashTimer = 0.08;
        if (this.health <= 0) {
          this.die();
          return {
            didShoot: false,
            didDash: false,
            didMelee: false,
            didDashMelee: false,
            cancelledActionByDash: false,
            activeReloadHit: false,
            inLowCover: false,
            footstepNoiseRange: 0,
            scatterDeg: 0,
            cameraShake: 0,
            reloadDone: false,
            bledOut: true,
          };
        }
      }
    }

    if (this.activeAction) {
      this.activeAction.elapsed += dt;
      if (this.activeAction.elapsed >= this.activeAction.duration) {
        const done = this.activeAction;
        this.activeAction = null;
        done.onComplete();
      }
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const intensity = this.hitFlashTimer > 0 ? 0.55 : 0;
      for (const m of this.flashMaterials) {
        m.emissive.setRGB(intensity, 0, 0);
      }
    } else if (this.invulnTimer > 0) {
      const shimmer = 0.14 + Math.sin(this.animElapsed * 42) * 0.08;
      for (const m of this.flashMaterials) {
        m.emissive.setRGB(shimmer * 0.35, shimmer * 0.9, shimmer * 1.1);
      }
    } else {
      for (const m of this.flashMaterials) {
        if (m.emissive.r !== 0 || m.emissive.g !== 0 || m.emissive.b !== 0) {
          m.emissive.setRGB(0, 0, 0);
        }
      }
    }

    const toAimX = aimWorldPoint.x - this.root.position.x;
    const toAimZ = aimWorldPoint.z - this.root.position.z;
    if (toAimX * toAimX + toAimZ * toAimZ > 0.01) {
      this.aimDirection.set(toAimX, 0, toAimZ).normalize();
    }

    const moveInput = new THREE.Vector3(input.moveX, 0, input.moveZ);
    const hasMove = moveInput.lengthSq() > 0.001;
    if (hasMove) moveInput.normalize();

    if (this.activeAction?.kind === 'search' && hasMove) {
      this.activeAction = null;
    }

    // Idea 3: Dropped backpack mobility buff (+22% speed, -35% sprint stamina, -25% dash CD)
    const unburdenedSpeedMult = !isBaseLevel && input.unburdened ? 1.22 : this.weightState.speedMult;
    const unburdenedStaminaMult =
      (!isBaseLevel && input.unburdened ? 0.65 : this.weightState.staminaDrainMult);
    const dashCostMult =
      (!isBaseLevel && input.unburdened ? 0.75 : this.weightState.dashCostMult) *
      this.buildModifiers.dashCostMult;
    const dashCdMult =
      (!isBaseLevel && input.unburdened ? 0.75 : 1.0) *
      (input.meleeOnly ? 0.72 : 1.0) *
      this.buildModifiers.dashCooldownMult;

    let didDash = false;
    let cancelledActionByDash = false;
    if (!isBaseLevel && input.dashPressed && this.canDash) {
      if (this.activeAction) {
        this.activeAction = null;
        cancelledActionByDash = true;
      }
      this.useStamina(this.dashStaminaCost * dashCostMult);
      this.isDashing = true;
      didDash = true;
      this.dashTimer = 0;
      this.invulnTimer = 0.24;
      this.recentDashTimer = 0.42;
      this.dashDir.copy(hasMove ? moveInput : this.aimDirection).normalize();
      this.audio.play('dash', 0.55, 0.08);
    }

    const fractureSpeedMult =
      !isBaseLevel && this.hasFracture && this.painkillerTimer <= 0 ? 0.78 : 1.0;
    const lowHungerPenalty = !isBaseLevel && (this.energy <= 5 || this.water <= 5) ? 0.78 : 1;
    const speedBoost =
      (this.energyBoostTimer > 0 ? 1.2 : 1) *
      (this.staminaBuffTimer > 0 ? 1.16 : 1) *
      lowHungerPenalty *
      fractureSpeedMult *
      unburdenedSpeedMult;
    const actionSlow = this.activeAction ? 0.75 : input.isBinoculars ? 0.45 : 1;

    let staminaUsedThisFrame = false;
    let footstepNoiseRange = 0;
    let isRunning = false;
    if (this.isDashing) {
      this.dashTimer += dt;
      const t = Math.min(1, this.dashTimer / this.dashDuration);
      const speed = this.stats.dashSpeed * 1.15 * speedBoost * evaluateDashSpeedCurve(t);
      this.velocity.copy(this.dashDir).multiplyScalar(speed);
      this.root.position.addScaledVector(this.velocity, dt);
      this.visualPivot.position.y = Math.sin(t * Math.PI) * 0.14;

      if (this.dashTimer >= this.dashDuration) {
        this.isDashing = false;
        this.dashCooldownTimer = this.dashCooldown * dashCdMult;
        this.visualPivot.position.y = 0;
        // Smooth momentum carry-over on dash exit instead of stopping dead
        const carryDir = hasMove ? moveInput : this.dashDir;
        const carrySpd = hasMove ? this.stats.runSpeed * 0.85 * speedBoost : 2.6;
        this.velocity.copy(carryDir).multiplyScalar(carrySpd);
      }
    } else {
      const gun = this.activeWeapon.stats;
      isRunning =
        input.sprint &&
        !this.isCrouching &&
        !this.isSwimming &&
        !input.isBinoculars &&
        hasMove &&
        !input.ads &&
        !this.activeAction &&
        (isBaseLevel || this.stamina > 2);
      if (isRunning && !isBaseLevel) {
        this.useStamina(
          this.stats.staminaDrainRate * (this.energyBoostTimer > 0 ? 0.5 : 1) * unburdenedStaminaMult * dt
        );
        staminaUsedThisFrame = true;
      }

      const swimMult = this.isSwimming ? 0.48 : 1;
      const crouchMult = this.isCrouching ? 0.62 : 1;
      const terrainMult = options?.speedMultiplier ?? 1;
      const baseSpeed =
        (isRunning
          ? this.stats.runSpeed
          : this.stats.walkSpeed * (input.ads && !isBaseLevel && !this.isSwimming ? gun.adsWalkSpeedMultiplier : 1) * crouchMult * swimMult) * 1.18;
      const finalSpeed = baseSpeed * (isBaseLevel ? 1 : gun.moveSpeedMultiplier) * speedBoost * actionSlow * terrainMult;

      const targetVx = hasMove ? moveInput.x * finalSpeed : 0;
      const targetVz = (hasMove ? moveInput.z * finalSpeed : 0) + (this.isSwimming ? input.tideDriftZ ?? 0 : 0);
      const accelRate = this.isSwimming ? 8 : hasMove ? 23 : 17;
      const blend = 1 - Math.exp(-accelRate * dt);

      this.velocity.x += (targetVx - this.velocity.x) * blend;
      this.velocity.z += (targetVz - this.velocity.z) * blend;
      this.root.position.addScaledVector(this.velocity, dt);

      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (this.isSwimming) {
        this.walkCycle += dt * (2.5 + horizSpeed * 1.6);
        this.footstepAccum += horizSpeed * dt;
        if (this.footstepAccum >= 2.2) {
          this.footstepAccum = 0;
          this.audio.play('water_splash', 0.14, 0.16);
          footstepNoiseRange = 2.0; // Very discreet!
        }
      } else if (horizSpeed > 0.3) {
        this.walkCycle += dt * horizSpeed * 2.35;
        this.footstepAccum += horizSpeed * dt;
        const stepInterval = isRunning ? 1.95 : this.isCrouching ? 2.1 : 1.6;
        if (this.footstepAccum >= stepInterval) {
          this.footstepAccum = 0;
          const surf: SurfaceType = options?.surface ?? 'concrete';
          this.audio.playFootstepForSurface(surf, isRunning ? 0.28 : this.isCrouching ? 0.07 : 0.16);
          footstepNoiseRange = isRunning ? 12.5 : this.isCrouching ? 2.5 : 6.5;
        }
      }
    }

    if (!staminaUsedThisFrame && !this.isDashing && !isBaseLevel) {
      this.staminaRecoverTimer += dt;
      const recDelay = this.energyBoostTimer > 0 ? 0.32 : 0.68;
      const recRate = this.stats.staminaRecoverRate * (this.energyBoostTimer > 0 ? 1.9 : 1.32);
      if (this.staminaRecoverTimer >= recDelay) {
        this.stamina = Math.min(this.maxStamina, this.stamina + recRate * dt);
      }
    }

    resolveCollisionFn(this.root.position, this.radius);

    const allowPractice = isBaseLevel && options?.allowPracticeFire === true;
    const lookDir = this.isDashing
      ? this.dashDir
      : isBaseLevel && !allowPractice && hasMove
        ? moveInput
        : this.aimDirection;
    const targetYaw = Math.atan2(lookDir.x, lookDir.z);
    let diff = targetYaw - this.visualPivot.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const turnRate = isBaseLevel ? 15 : input.ads ? 32 : 20;
    this.visualPivot.rotation.y += diff * (1 - Math.exp(-turnRate * dt));

    // Head aims directly toward cursor lead while torso turns smoothly
    let aimYawDelta = Math.atan2(this.aimDirection.x, this.aimDirection.z) - this.visualPivot.rotation.y;
    while (aimYawDelta > Math.PI) aimYawDelta -= Math.PI * 2;
    while (aimYawDelta < -Math.PI) aimYawDelta += Math.PI * 2;

    // Synchronize flashlight + ground cone directly with where the duck is looking/aiming
    // and focus the beam smoothly onto aimWorldPoint when aiming down sights (ADS).
    const adsFrac = (!isBaseLevel || allowPractice) && !this.isDashing ? this.activeWeapon.adsValue : 0;
    this.flashlightPivot.rotation.y = (!isBaseLevel || allowPractice) && !this.isDashing ? aimYawDelta : 0;
    this.flashlight.position.y = this.isCrouching ? 0.88 : this.isSwimming ? 0.72 : 1.15;
    const aimDist = THREE.MathUtils.clamp(Math.hypot(toAimX, toAimZ), 4.5, 22);
    const targetRelY = THREE.MathUtils.clamp((aimWorldPoint.y - this.root.position.y) * 0.35, 0.15, 2.4);
    this.flashlightTarget.position.set(0, targetRelY, aimDist);
    this.flashlight.angle = THREE.MathUtils.lerp(Math.PI * 0.28, Math.PI * 0.16, adsFrac);
    this.flashlight.distance = THREE.MathUtils.lerp(24, 31, adsFrac);
    this.flashlight.intensity = this.flashlightOn ? this.flashlightOnIntensity * (1 + adsFrac * 0.45) : 0;
    this.visionWedge.scale.set(1 - adsFrac * 0.36, 1, 1 + adsFrac * 0.28);
    (this.visionWedge.material as THREE.MeshBasicMaterial).opacity = this.flashlightOn
      ? 0.055 + adsFrac * 0.045
      : 0.018;

    let reloadDone = false;
    let activeReloadHit = false;
    let didShoot = false;
    let sampledFireInput = false;
    let didMelee = false;
    let didDashMelee = false;
    let scatterDeg = 0;
    let cameraShake = 0;

    if (this.bufferedReloadTimer > 0) {
      this.bufferedReloadTimer = Math.max(0, this.bufferedReloadTimer - dt);
      if (this.bufferedReloadTimer <= 0) this.bufferedReloadWeaponKey = null;
    }

    if ((!isBaseLevel && !this.isSwimming && !input.isBinoculars) || allowPractice) {
      if (!isBaseLevel && input.meleePressed && !this.isDashing && !this.activeAction && this.meleeCooldown <= 0 && this.stamina >= 8) {
        this.useStamina(8);
        this.meleeCooldown = input.meleeOnly ? 0.36 : 0.48;
        this.meleeSwingTimer = 0.24;
        didMelee = true;
        didDashMelee = this.recentDashTimer > 0;
        // Tactical melee lunge toward aim direction
        this.velocity.addScaledVector(this.aimDirection, didDashMelee ? 8.2 : 6.2);
        this.audio.play('melee_slash', 0.6, 0.1);
      }

      if (!input.meleeOnly) {
        const [relStart, relEnd] = this.getReloadSoundKeys(this.activeWeapon.stats.audioType);
        if (input.reloadPressed && this.isDashing) {
          this.bufferedReloadTimer = 0.34;
          this.bufferedReloadWeaponKey = this.activeWeapon.stats.modelKey;
        }
        const bufferedReady =
          !this.isDashing &&
          this.bufferedReloadTimer > 0 &&
          this.bufferedReloadWeaponKey === this.activeWeapon.stats.modelKey;

        if ((input.reloadPressed || bufferedReady) && !this.isDashing && !this.activeAction) {
          if (this.activeWeapon.isReloading && input.reloadPressed) {
            const activeRes = this.activeWeapon.tryActiveReload();
            if (activeRes === 'hit') {
              reloadDone = true;
              activeReloadHit = true;
              this.audio.play('active_reload_hit', 0.62, 0.03);
              this.clearBufferedReload();
            } else if (activeRes === 'miss') {
              this.audio.play('ui_cancel', 0.26, 0.05);
            }
          } else {
            if (allowPractice && this.activeWeapon.reserveAmmo < this.activeWeapon.stats.capacity) {
              this.activeWeapon.addReserveAmmo(this.activeWeapon.stats.capacity * 2);
            }
            if (this.activeWeapon.startReload(this.stats)) {
              this.audio.play(relStart, 0.5, 0.04);
              this.clearBufferedReload();
            } else if (
              input.reloadPressed &&
              this.activeWeapon.reserveAmmo > 0 &&
              this.activeWeapon.magAmmo >= this.activeWeapon.stats.capacity
            ) {
              // Reload is resolved before firing: a shot fired or queued in the same frame
              // would otherwise swallow this press. Keep it briefly so it applies right after.
              this.bufferedReloadTimer = 0.34;
              this.bufferedReloadWeaponKey = this.activeWeapon.stats.modelKey;
            }
          }
        }

        // Extra scatter recovery boost when crouched or braced in low cover
        const scatterRecoveryMultiplier = this.inLowCover ? 1.32 : this.isCrouching ? 1.15 : 1;
        this.activeWeapon.update(dt, input.ads && !this.isDashing && !this.activeAction, () => {
          reloadDone = true;
          this.audio.play(relEnd, 0.52, 0.04);
        }, scatterRecoveryMultiplier);

        const crouchY = this.isCrouching ? (this.inLowCover ? -0.18 : -0.14) : this.isSwimming ? -0.22 : 0;
        this.weaponMount.position.y = 0.66 + crouchY + this.rig.hipsPivot.position.y * 0.25;
        this.weaponMount.position.z = 0.28 - this.activeWeapon.recoilOffsetZ;
        this.weaponMount.rotation.x = -this.activeWeapon.recoilPitch;

        if (!this.isDashing && !this.activeAction && this.meleeSwingTimer <= 0) {
          sampledFireInput = true;
          const result = this.activeWeapon.tryShoot(input.fireDown, this.stats, input.firePressed);
          if (result.fired && result.shot) {
            didShoot = true;
            this.recoilKick = Math.min(1, this.recoilKick + 0.65);
            const coverMult = this.inLowCover ? 0.52 : this.isCrouching ? 0.62 : 1;
            const fractureScatter = !isBaseLevel && this.hasFracture && this.painkillerTimer <= 0 ? 1.22 : 1;
            scatterDeg = result.shot.scatterAngleDeg * coverMult * fractureScatter;
            cameraShake = result.shot.cameraShake;
            if (!allowPractice) {
              const effAmmo = this.getEffectiveAmmoType();
              if (effAmmo === 'ap' && this.apAmmoRounds > 0) {
                this.apAmmoRounds--;
                if (this.apAmmoRounds <= 0) {
                  this.useApAmmo = false;
                  this.ammoType = 'std';
                }
              } else if (effAmmo === 'inc' && this.ammoReserves.inc > 0) {
                this.ammoReserves.inc--;
                if (this.ammoReserves.inc <= 0) this.ammoType = 'std';
              } else if (effAmmo === 'hp' && this.ammoReserves.hp > 0) {
                this.ammoReserves.hp--;
                if (this.ammoReserves.hp <= 0) this.ammoType = 'std';
              }
            }
            const sndKey: SoundKey = this.activeWeapon.stats.silenced
              ? 'gun_silenced'
              : this.getShootSoundKey(this.activeWeapon.stats.audioType);
            this.audio.play(sndKey, this.activeWeapon.stats.silenced ? 0.42 : 0.5, 0.07);
          } else if (result.dryFire) {
            this.audio.play('dry_fire', 0.45, 0.05);
            if (allowPractice) {
              this.activeWeapon.addReserveAmmo(this.activeWeapon.stats.capacity * 2);
            }
            if (this.activeWeapon.reserveAmmo > 0 && this.activeWeapon.startReload(this.stats)) {
              this.audio.play(relStart, 0.45, 0.04);
            }
          }
        }
      }
    }

    // Drive articulated procedural animation after state updates
    animateDuckRig(this.rig, {
      dt,
      elapsed: this.animElapsed,
      vx: this.velocity.x,
      vz: this.velocity.z,
      facingYaw: this.visualPivot.rotation.y,
      walkPhase: this.walkCycle,
      aimLeadYaw: isBaseLevel ? 0 : aimYawDelta,
      isCrouching: this.isCrouching,
      isSwimming: this.isSwimming,
      isDashing: this.isDashing,
      dashProgress: this.isDashing ? Math.min(1, this.dashTimer / this.dashDuration) : 0,
      isSprinting: isRunning,
      isAds: (!isBaseLevel || allowPractice) && input.ads && !this.isDashing && !this.activeAction,
      isReloading: this.activeWeapon.isReloading,
      hitFlinch: this.hitFlinch,
      recoilKick: this.recoilKick,
      meleeSwing: this.meleeSwingTimer > 0 ? this.meleeSwingTimer / 0.24 : 0,
      inLowCover: this.inLowCover,
    });

    return {
      didShoot,
      sampledFireInput,
      didDash,
      didMelee,
      didDashMelee,
      cancelledActionByDash,
      activeReloadHit,
      inLowCover: this.inLowCover,
      footstepNoiseRange,
      scatterDeg,
      cameraShake,
      reloadDone,
      bledOut: false,
    };
  }
}
