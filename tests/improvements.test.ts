import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';

import {
  aggregateBuildModifiers,
  BACKPACK_CATALOG,
  computeWeightState,
  DIFFICULTY_TUNINGS,
  getDifficultyTuning,
  SPECIAL_AMMO_SPECS,
  TOTEM_CATALOG,
} from '../src/data/buildSystem';
import { pickReactiveComment, sanitizeLifetimeStats } from '../src/data/campaign';
import { applyWeaponMods, createGameDatabase, makeLootItem, WORKBENCH_RECIPES } from '../src/data/catalog';
import {
  buildDeathCoachTips,
  consumeBarterItems,
  ensureBlackMarketOffers,
  evaluateShowcaseMilestones,
  grantBlackMarketOffer,
  resolveRepeatableContractSpec,
} from '../src/data/economySystem';
import {
  buildXavierDialogue,
  EXTRA_LORE_CODEX,
  FIELD_NOTES,
  getSecondaryEventForSector,
  pickSectorInterceptedRadio,
} from '../src/data/narrativeExpansion';
import {
  beginRaidSnapshot,
  computeLevelFromExp,
  createNewGameProfile,
  exportProfileJson,
  getBackpackCapacity,
  inspectImportedProfileJson,
  settleRaidOutcome,
} from '../src/data/profile';
import { createDefaultSettings, loadSettings, saveSettings } from '../src/data/settings';
import { BossPhaseController } from '../src/game/bossPhases';
import { OcclusionSystem } from '../src/game/occlusionSystem';
import { ProjectileSystem } from '../src/game/projectile';
import { claimQuestWithMara, ensureProfileQuests, getDisplayQuestsForProfile, settleQuestsOnExtraction } from '../src/game/quests';
import { WeaponRuntime } from '../src/game/weapon';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
}

describe('Combat, Gunplay, Difficulty y Boss Phases', () => {
  it('buffer de disparo semiautomático evita tragarse clics rápidos al salir de cadencia', () => {
    const db = createGameDatabase();
    const gun = db.weaponsByKey.gun_m14; // semi-auto (shootSpeed: 4.1 => ~0.244s cooldown)
    const runtime = new WeaponRuntime(gun, 4);
    const charStats = db.characterStats;
    const cooldown = 1 / (gun.shootSpeed * charStats.gunShootSpeedMultiplier);

    // 1er disparo entra inmediato
    const first = runtime.tryShoot(true, charStats);
    assert.equal(first.fired, true);
    assert.equal(runtime.magAmmo, gun.capacity - 1);

    // Clic rápido 0.08s antes de terminar cooldown se guarda en buffer incluso tras soltar
    runtime.update(Math.max(0.02, cooldown - 0.08), false);
    const bufferedClick = runtime.tryShoot(false, charStats);
    assert.equal(bufferedClick.fired, false);
    const quickTap = runtime.tryShoot(true, charStats);
    assert.equal(quickTap.fired, false); // todavía en cooldown

    // El jugador suelta y avanza el cooldown restante -> el disparo en cola sale automáticamente
    runtime.update(0.09, false);
    const flushed = runtime.tryShoot(false, charStats);
    assert.equal(flushed.fired, true);
    assert.equal(runtime.magAmmo, gun.capacity - 2);

    // Mantener pulsado sin un clic nuevo NO dispara automáticamente en semiautomática
    runtime.update(0.5, false);
    const heldAfter = runtime.tryShoot(true, charStats);
    assert.equal(heldAfter.fired, true); // clic nuevo entra
    runtime.update(0.5, false);
    const stillHeld = runtime.tryShoot(true, charStats);
    assert.equal(stillHeld.fired, false);
  });

  it('registra un clic completo entre fotogramas y descarta disparos pendientes al pausar', () => {
    const { weaponsByKey, characterStats } = createGameDatabase();
    const gun = weaponsByKey.gun_m14;
    const cooldown = 1 / (gun.shootSpeed * characterStats.gunShootSpeedMultiplier);
    const runtime = new WeaponRuntime(gun);
    assert.equal(runtime.tryShoot(true, characterStats).fired, true);

    runtime.update(cooldown - 0.08, false);
    assert.equal(runtime.tryShoot(true, characterStats, true).fired, false);
    runtime.update(0.09, false);
    assert.equal(runtime.tryShoot(false, characterStats).fired, true);

    runtime.update(cooldown - 0.08, false);
    assert.equal(runtime.tryShoot(false, characterStats, true).fired, false);
    runtime.clearFireInput();
    runtime.update(0.09, false);
    assert.equal(runtime.tryShoot(false, characterStats).fired, false);
    assert.equal(runtime.tryShoot(false, characterStats, true).fired, true);
  });

  it('penetración balística del SV-98 alcanza a dos enemigos alineados y munición INC aplica quemadura', () => {
    const db = createGameDatabase();
    const sv98 = db.weaponsByKey.gun_sv98;
    assert.equal(sv98.penetrate >= 1, true);

    const mockAudio = { play: () => {} } as any;
    const mockVfx = { spawnImpact: () => {}, spawnCoverDeflect: () => {} } as any;
    const proj = new ProjectileSystem(mockAudio, mockVfx);

    const hits: Array<{ id: string; dmg: number }> = [];
    let burnedTarget = '';
    const mkEnemy = (id: string, z: number) => ({
      id,
      isDead: false,
      radius: 0.5,
      bodyArmor: 1,
      headArmor: 1,
      root: { position: new THREE.Vector3(0, 0, z) },
      getHeadWorldCenter: () => new THREE.Vector3(0, 1.3, z),
      getBodyWorldCenter: () => new THREE.Vector3(0, 0.8, z),
      applyDamage: (amount: number) => {
        hits.push({ id, dmg: amount });
        return false;
      },
      applyBurn: () => {
        burnedTarget = id;
      },
    });

    const e1 = mkEnemy('front', 5);
    const e2 = mkEnemy('back', 8);
    const mockWorld = { segmentHitsObstacle: () => null } as any;
    const mockPlayer = {
      isDead: false,
      radius: 0.48,
      invulnTimer: 0,
      inLowCover: false,
      bonusArmorPiercing: 0,
      effectiveBodyArmor: 0,
      effectiveHeadArmor: 0,
      root: { position: new THREE.Vector3(0, 0, 0) },
    } as any;

    proj.spawn({
      origin: new THREE.Vector3(0, 1, 2),
      direction: new THREE.Vector3(0, 0, 1),
      team: 'player',
      gun: sv98,
      speedMultiplier: 1,
      distanceMultiplier: 1,
      charDamageMult: 1,
      headTarget: null,
      ammoType: 'inc',
    });

    for (let step = 0; step < 10; step++) {
      proj.update(0.03, mockWorld, mockPlayer, [e1 as any, e2 as any], {
        onDamagePop: () => {},
        onEnemyKilled: () => {},
        onPlayerHit: () => {},
        onPlayerKilled: () => {},
        onShotHit: () => {},
      });
    }

    assert.equal(hits.some((h) => h.id === 'front'), true);
    assert.equal(hits.some((h) => h.id === 'back'), true);
    assert.equal(burnedTarget.length > 0, true);
    assert.equal(SPECIAL_AMMO_SPECS.hp.damageMult > SPECIAL_AMMO_SPECS.inc.damageMult, true);
  });

  it('BossPhaseController transiciona Fase I -> Fase II -> Fase III según vida y activa refuerzos en Fase III', () => {
    const rodrigo = new BossPhaseController('don_rodrigo');
    assert.equal(rodrigo.currentPhase.phase, 1);

    const p2 = rodrigo.evaluateHealthRatio(0.6);
    assert.equal(p2.changed, true);
    assert.equal(p2.phase.phase, 2);
    assert.equal(p2.phase.armorBoostOnEnter > 0, true);
    assert.equal(p2.phase.wantsReinforcements, false);

    const p3 = rodrigo.evaluateHealthRatio(0.25);
    assert.equal(p3.changed, true);
    assert.equal(p3.phase.phase, 3);
    assert.equal(p3.phase.wantsReinforcements, true);
    assert.equal(p3.phase.speedMult > 1.2, true);
  });

  it('Dificultad y ajustes persisten correctamente con valores por defecto seguros', () => {
    const def = createDefaultSettings();
    assert.equal(def.difficulty, 'estandar');
    assert.equal(def.autoPauseOnBlur, true);
    assert.equal(def.colorblindMarkers, true);

    const storage = memoryStorage();
    saveSettings({ ...def, difficulty: 'furia', autoPauseOnBlur: false }, storage);
    const loaded = loadSettings(storage);
    assert.equal(loaded.difficulty, 'furia');
    assert.equal(loaded.autoPauseOnBlur, false);
    assert.equal(getDifficultyTuning('furia').lootValueMultiplier, 1.5);
    assert.equal(DIFFICULTY_TUNINGS.veterano.advancedDebuffMode, true);
    assert.equal(DIFFICULTY_TUNINGS.explorador.damageFactorToPlayer < 1, true);
  });
});

describe('Builds (Tótems / Mochilas / Peso), Economía, Mercado Negro y Contratos', () => {
  it('Tótems, mochilas, tiers de peso y accesorios nuevos modifican el build de manera coherente', () => {
    const profile = createNewGameProfile();
    assert.equal(getBackpackCapacity(profile), 12);

    profile.equippedBackpackId = 'bp_expedition';
    assert.equal(getBackpackCapacity(profile), 16);

    const mods = aggregateBuildModifiers(['totem_aegis', 'totem_vulture'], 'bp_expedition');
    assert.equal(mods.armorBonus > 2, true);
    assert.equal(mods.maxWeightKg, BACKPACK_CATALOG.bp_expedition.maxWeightKg + (TOTEM_CATALOG.totem_vulture.maxWeightBonusKg ?? 0));
    assert.equal(mods.sellValueMult, 1.15);

    const light = computeWeightState([], 30);
    assert.equal(light.tier, 'agil');
    assert.equal(light.speedMult > 1, true);

    const heavyItems = [
      makeLootItem('valuable', {
        itemId: 'item_heavy_test',
        id: 566,
        name: 'Carga pesada',
        description: 'Prueba',
        value: 100,
        weight: 28,
        quality: 3,
      }),
    ];
    const heavy = computeWeightState(heavyItems, 26);
    assert.equal(heavy.tier, 'sobrepeso');
    assert.equal(heavy.speedMult < 0.85, true);

    const db = createGameDatabase();
    const baseGun = db.weaponsByKey.gun_ak47;
    const modded = applyWeaponMods(baseGun, ['heavy_barrel', 'thermal_optic', 'tac_stock', 'laser_grip']);
    assert.equal(modded.damage > baseGun.damage, true);
    assert.equal(modded.critRate > baseGun.critRate, true);
    assert.equal(modded.armorPiercing > baseGun.armorPiercing, true);
    assert.equal(WORKBENCH_RECIPES.some((r) => r.id === 'craft_splint'), true);
    assert.equal(WORKBENCH_RECIPES.some((r) => r.requiresBlueprint === 'bp_armor_storm_craft'), true);
  });

  it('Mercado Negro, trueque clandestino, Vitrina y Death Coach operan de principio a fin', () => {
    const profile = createNewGameProfile();
    profile.rubles = 9000;
    profile.stash.push(
      makeLootItem('valuable', {
        itemId: 'item_val_watch',
        id: 560,
        name: 'Reloj de Contrabandista',
        description: 'Reloj',
        value: 740,
        weight: 0.12,
        quality: 3,
        amount: 3,
      })
    );
    const offers = ensureBlackMarketOffers(profile, '2026-11-27');
    assert.equal(offers.length >= 5, true);

    const barterOffer = offers.find((o) => o.barterItemId === 'item_val_watch');
    assert.ok(barterOffer);
    const okBarter = grantBlackMarketOffer(profile, barterOffer, true);
    assert.equal(okBarter.ok, true);
    assert.equal(profile.stash.find((item) => item.itemId === 'item_val_watch')?.amount, 2);
    assert.equal(consumeBarterItems(profile, 'item_val_watch', 3), false);
    assert.equal(consumeBarterItems(profile, 'item_val_watch', 2), true);
    assert.equal(consumeBarterItems(profile, 'item_val_watch', 1), false);

    const totemOffer = offers.find((o) => o.kind === 'totem');
    assert.ok(totemOffer);
    const okCash = grantBlackMarketOffer(profile, totemOffer, false);
    assert.equal(okCash.ok, true);
    assert.equal((profile.ownedTotems?.length ?? 0) >= 1, true);

    // Showcase milestone unlock check
    profile.bossKills = 1;
    const unlocked = evaluateShowcaseMilestones(profile);
    assert.equal(unlocked.some((m) => m.id === 'vit_first_boss'), true);

    // Death Coach
    const tips = buildDeathCoachTips({
      outcome: 'dead',
      stats: {
        elapsedSec: 40,
        kills: 1,
        bossKilled: false,
        containersOpened: 1,
        exp: 40,
        lootValue: 0,
        shotsFired: 20,
        shotsHit: 3,
        headshots: 0,
        questRewardCash: 0,
        questRewardExp: 0,
        recoveredGate4Log: false,
        beaconActivated: false,
        alarmTriggered: true,
        spottedCount: 4,
        damageTaken: 100,
      },
      sectorId: 'poligono_sal',
      wasBleeding: true,
      hadFracture: true,
      hadArmor: false,
      hadMedkit: false,
      overweight: true,
    });
    assert.equal(tips.length, 3);
  });

  it('Contratos repetibles conservan #1 clásico y rotan objetivos tácticos en #2-#5', () => {
    const profile = createNewGameProfile();
    profile.chapter = 3;
    ensureProfileQuests(profile);
    assert.equal(profile.activeContractId, 'contract_salvage#1');

    // Liquida #1 y verifica avance a #2 con objetivo distinto (ej. Limpieza de Patrulla)
    settleQuestsOnExtraction(profile, {
      hasGate4Log: false,
      kills: 0,
      bossKilled: false,
      containersOpened: 3,
    });
    const c1 = claimQuestWithMara(profile, 'contract_salvage#1', computeLevelFromExp);
    assert.equal(c1.ok, true);
    assert.equal(profile.activeContractId, 'contract_salvage#2');

    const spec2 = resolveRepeatableContractSpec(2, 3);
    const spec3 = resolveRepeatableContractSpec(3, 3);
    const spec4 = resolveRepeatableContractSpec(4, 3);
    assert.notEqual(spec2.kind, spec3.kind);
    assert.equal(spec3.kind, 'kills');
    assert.equal(spec4.kind, 'headshots');

    const visible = getDisplayQuestsForProfile(profile);
    assert.equal(visible.some((q) => q.id === 'contract_salvage#2'), true);
  });

  it('Planos, tótems, mochilas y munición especial sobreviven extracción y export/import v3', () => {
    const p = createNewGameProfile();
    beginRaidSnapshot(p, 'jlab_tormenta', 'Laboratorio J');
    const bpLoot = makeLootItem('blueprint', {
      itemId: 'item_bp_armor_storm_craft',
      id: 9600,
      blueprintId: 'bp_armor_storm_craft',
      name: 'Plano: Chaleco Tormenta',
      description: 'Plano',
      value: 520,
      weight: 0.1,
      quality: 5,
      foundInRaid: true,
    });
    const totemLoot = makeLootItem('totem', {
      itemId: 'item_totem_edge',
      id: 9500,
      totemId: 'totem_edge',
      name: 'Tótem Filo Cortosal',
      description: 'Tótem',
      value: 780,
      weight: 0.2,
      quality: 4,
      foundInRaid: true,
    });

    settleRaidOutcome(p, {
      outcome: 'extracted',
      raidBackpack: [bpLoot, totemLoot],
      raidSafeBox: [],
      raidEquippedSlots: ['gun_glick', 'gun_aug'],
      raidBodyArmor: null,
      raidHeadArmor: null,
      raidApAmmoRounds: 12,
      raidAmmoReserves: { inc: 18, hp: 9 },
      raidAmmoType: 'inc',
      raidStats: {
        elapsedSec: 55,
        kills: 3,
        bossKilled: false,
        containersOpened: 2,
        exp: 400,
        shotsFired: 18,
        shotsHit: 10,
        headshots: 2,
        beaconActivated: false,
      },
    });

    assert.equal(p.unlockedBlueprints?.includes('bp_armor_storm_craft'), true);
    assert.equal(p.ownedTotems?.includes('totem_edge'), true);
    assert.equal(p.ammoReserves?.inc, 18);
    assert.equal(p.ammoType, 'inc');

    const exported = exportProfileJson(p);
    const reimported = inspectImportedProfileJson(exported);
    assert.equal(reimported.ok, true);
    if (reimported.ok) {
      assert.equal(reimported.profile.unlockedBlueprints?.includes('bp_armor_storm_craft'), true);
      assert.equal(reimported.profile.ownedTotems?.includes('totem_edge'), true);
      assert.equal(reimported.profile.ammoReserves?.inc, 18);
      assert.equal(reimported.profile.ammoType, 'inc');
    }
  });
});

describe('Narrativa, Códice Ambiental, Diálogo Reactivo y Eventos por Sector', () => {
  it('Códice extra se desbloquea con notas reales, Xavier dialoga y radios/eventos cubren los 4 sectores', () => {
    const p = createNewGameProfile();
    p.campaign.worldState.discoveredNoteIds.push('note_z0_pump', 'note_ps_memo', 'note_jl_log');
    const pumpEntry = EXTRA_LORE_CODEX.find((e) => e.id === 'codex_z0_pump_note');
    const psEntry = EXTRA_LORE_CODEX.find((e) => e.id === 'codex_ps_memo');
    const jlEntry = EXTRA_LORE_CODEX.find((e) => e.id === 'codex_jl_log');
    assert.equal(pumpEntry?.unlockedWhen?.(p.campaign), true);
    assert.equal(psEntry?.unlockedWhen?.(p.campaign), true);
    assert.equal(jlEntry?.unlockedWhen?.(p.campaign), true);
    assert.ok(FIELD_NOTES.note_z0_pump);
    assert.ok(FIELD_NOTES.note_jl_log);

    const xav = buildXavierDialogue(p.campaign);
    assert.equal(xav.choices.some((c) => c.id === 'open_black_market'), true);

    for (const sector of ['zona_cero', 'aduana_bajamar', 'poligono_sal', 'jlab_tormenta'] as const) {
      const radio = pickSectorInterceptedRadio(sector);
      const secEv = getSecondaryEventForSector(sector);
      assert.ok(radio.text.length > 10);
      assert.equal(secEv.sectorId, sector);
      assert.equal(secEv.rewardCash > 0, true);
    }

    // Reactive commentary & sanitizeLifetimeStats cover all 7 weapons (including glick, aug, sv98, rotomartillo)
    const sanitized = sanitizeLifetimeStats({
      weaponKills: { gun_glick: 4, gun_aug: 5, gun_sv98: 3, gun_rotomartillo: 6 },
      lastWeaponUsed: 'gun_sv98',
      raidsSinceComment: 2,
    });
    assert.equal(sanitized.lastWeaponUsed, 'gun_sv98');
    assert.equal(sanitized.weaponKills.gun_aug, 5);
    const comment = pickReactiveComment(sanitized, 'teo');
    assert.ok(comment);
  });
});

describe('Oclusión de techos', () => {
  it('restaura el material original y libera la copia al volver a cargar un sector', () => {
    const material = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
    const occlusion = new OcclusionSystem();
    let originalDisposals = 0;
    material.addEventListener('dispose', () => originalDisposals++);

    for (let visit = 0; visit < 2; visit++) {
      occlusion.registerMesh(mesh, -1, 1, -1, 1);
      const fadeMaterial = mesh.material;
      assert.notEqual(fadeMaterial, material);
      occlusion.registerMesh(mesh, -1, 1, -1, 1);
      assert.equal(mesh.material, fadeMaterial);
      let fadeDisposals = 0;
      fadeMaterial.addEventListener('dispose', () => fadeDisposals++);

      occlusion.update(1, new THREE.Vector3(), new THREE.Vector3(3, 10, 3));
      assert.ok(fadeMaterial.opacity < 0.3);
      assert.equal(material.opacity, 1);

      occlusion.reset();
      assert.equal(mesh.material, material);
      assert.equal(fadeDisposals, 1);
    }
    assert.equal(originalDisposals, 0);
  });
});
