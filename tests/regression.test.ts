import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySkipPrologue,
  applyStarterKitOnce,
  BACKUP_STORAGE_KEY,
  beginRaidSnapshot,
  computeLevelFromExp,
  createNewGameProfile,
  inspectSave,
  LEGACY_V2_STORAGE_KEY,
  recoverBackupProfile,
  replaceProfileWithNew,
  resolveInterruptedRaid,
  saveProfile,
  settleRaidOutcome,
  STORAGE_KEY,
} from '../src/data/profile.ts';
import { createGate4LogbookItem, makeLootItem } from '../src/data/catalog.ts';
import { loadSettings, saveSettings, type StorageLike } from '../src/data/settings.ts';
import { claimQuestWithMara, settleQuestsOnExtraction } from '../src/game/quests.ts';

class MemoryStorage implements StorageLike {
  public map = new Map<string, string>();
  public writeCount = 0;
  public throwOnRead = false;
  public throwOnWrite = false;
  public failPrimaryWriteOnce = false;

  getItem(key: string): string | null {
    if (this.throwOnRead) throw new Error('SecurityError: storage blocked');
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.throwOnWrite) throw new Error('QuotaExceededError: storage full');
    if (this.failPrimaryWriteOnce && key === STORAGE_KEY) {
      this.failPrimaryWriteOnce = false;
      throw new Error('QuotaExceededError: simulated write failure');
    }
    this.writeCount++;
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('Guardado, inspección pura, migración v2 y recuperación', () => {
  it('inspectSave es una lectura pura sin efectos secundarios sobre almacenamiento válido o interrumpido', () => {
    const store = new MemoryStorage();
    const profile = createNewGameProfile('2026-11-26T08:00:00.000Z');
    applySkipPrologue(profile, 'service_route');
    beginRaidSnapshot(profile, 'Patio de Bombas');
    saveProfile(profile, { storage: store, tabId: 'tab-a' });

    const beforeRaw = store.getItem(STORAGE_KEY);
    const writesBefore = store.writeCount;

    const insp = inspectSave(store);
    assert.equal(insp.status, 'valid');
    assert.equal(insp.hasInterruptedRaid, true);
    assert.equal(store.writeCount, writesBefore, 'inspectSave no debe escribir nunca en localStorage');
    assert.equal(store.getItem(STORAGE_KEY), beforeRaw);
  });

  it('distingue ausente, válido, recuperable, corrupto, versión futura y almacenamiento bloqueado', () => {
    const store = new MemoryStorage();
    assert.equal(inspectSave(store).status, 'missing');

    // Save valid v3 + backup
    const p = createNewGameProfile();
    p.rubles = 2500;
    saveProfile(p, { storage: store, tabId: 'tab-a' });
    p.rubles = 3000;
    saveProfile(p, { storage: store, expectedRevision: p.revision, tabId: 'tab-a' });
    assert.ok(store.getItem(BACKUP_STORAGE_KEY), 'Debe existir copia de seguridad válida');

    // Corrupt primary -> recoverable
    store.map.set(STORAGE_KEY, '{broken_json');
    const recInsp = inspectSave(store);
    assert.equal(recInsp.status, 'recoverable');
    if (recInsp.status === 'recoverable') {
      assert.equal(recInsp.backupProfile.rubles, 2500);
    }

    // Recover backup explicitly
    const recovered = recoverBackupProfile({ storage: store, tabId: 'tab-a' });
    assert.equal(recovered.ok, true);
    assert.equal(inspectSave(store).status, 'valid');

    // Future schema version -> incompatible
    store.map.set(STORAGE_KEY, JSON.stringify({ schemaVersion: 99, rubles: 500, ownedWeapons: ['gun_glick'] }));
    const futInsp = inspectSave(store);
    assert.equal(futInsp.status, 'incompatible');
    if (futInsp.status === 'incompatible') {
      assert.equal(futInsp.reason, 'future_version');
    }

    // Corrupted without backup -> incompatible
    store.map.delete(BACKUP_STORAGE_KEY);
    store.map.set(STORAGE_KEY, 'not-json');
    const badInsp = inspectSave(store);
    assert.equal(badInsp.status, 'incompatible');
    if (badInsp.status === 'incompatible') {
      assert.equal(badInsp.reason, 'corrupted');
    }

    // Blocked storage -> storage_unavailable
    store.throwOnRead = true;
    assert.equal(inspectSave(store).status, 'storage_unavailable');
  });

  it('migra de forma conservadora un guardado antiguo duckov_web_profile_v2 sin tocarlo hasta Continuar', () => {
    const store = new MemoryStorage();
    const legacyV2 = {
      rubles: 4200,
      totalExp: 900,
      raidsCompleted: 3,
      raidsAttempted: 5,
      totalKills: 14,
      bossKills: 1,
      ownedWeapons: ['gun_glick', 'gun_ak47', 'gun_mp155'],
      equippedSlots: ['gun_ak47', 'gun_mp155'],
      backpack: [
        { uid: 'old-1', id: 17, name: 'Botiquín viejo', description: '', icon: '/assets/icons/medkit.png', value: 210, weight: 0.35, quality: 2, kind: 'medkit', amount: 1 },
      ],
      safeBox: [
        { uid: 'old-2', id: 546, name: 'Bitcoin viejo', description: '', icon: '/assets/icons/bitcoin.png', value: 4200, weight: 0.05, quality: 5, kind: 'valuable', amount: 1 },
      ],
      stash: [],
      perks: { vitality: 2, reload: 1, stamina: 0, firepower: 1, backpack: 1 },
      claimedQuests: ['q-kills', 'q-evac'],
      raidInProgress: false,
    };
    store.map.set(LEGACY_V2_STORAGE_KEY, JSON.stringify(legacyV2));

    const insp = inspectSave(store);
    assert.equal(insp.status, 'valid');
    assert.equal(insp.source, 'v2_legacy');
    assert.equal(insp.needsMigration, true);
    assert.equal(store.getItem(STORAGE_KEY), null, 'inspectSave no escribe v3 automáticamente');
    assert.equal(insp.profile.rubles, 4200);
    assert.equal(insp.profile.perks.vitality, 2);
    assert.equal(insp.profile.safeBox[0].itemId, 'item_val_tape_reel');
    assert.ok(
      insp.profile.safeBox[0].icon.startsWith('/assets/icons/') || insp.profile.safeBox[0].icon.startsWith('data:image/svg+xml'),
      'Iconos migrados usan recursos originales',
    );
  });

  it('conserva la partida anterior si falla la escritura al reemplazar y conserva ajustes por separado', () => {
    const store = new MemoryStorage();
    saveSettings({ masterVolume: 0.4, sfxVolume: 0.6, musicVolume: 0.2, quality: 'low', reducedCameraMotion: true }, store);

    const existing = createNewGameProfile();
    existing.rubles = 7777;
    saveProfile(existing, { storage: store, tabId: 'tab-a' });

    // Simulate failed write during New Game replacement
    store.failPrimaryWriteOnce = true;
    const fresh = createNewGameProfile();
    const res = replaceProfileWithNew(fresh, { storage: store, tabId: 'tab-a' });
    assert.equal(res.ok, false);

    // Previous save must still be intact!
    const afterFail = inspectSave(store);
    assert.equal(afterFail.status, 'valid');
    if (afterFail.status === 'valid') {
      assert.equal(afterFail.profile.rubles, 7777);
    }

    // Successful replacement keeps settings untouched
    const okRes = replaceProfileWithNew(createNewGameProfile(), { storage: store, tabId: 'tab-a' });
    assert.equal(okRes.ok, true);
    const settingsAfter = loadSettings(store);
    assert.equal(settingsAfter.quality, 'low');
    assert.equal(settingsAfter.reducedCameraMotion, true);
    assert.equal(settingsAfter.masterVolume, 0.4);
  });

  it('detecta conflicto entre dos pestañas y evita sobrescribir cambios más recientes sin avisar', () => {
    const store = new MemoryStorage();
    const pA = createNewGameProfile();
    saveProfile(pA, { storage: store, tabId: 'tab-a' });
    const revA = pA.revision;

    // Tab B loads and writes revision +1
    const inspB = inspectSave(store);
    assert.equal(inspB.status, 'valid');
    if (inspB.status !== 'valid') return;
    inspB.profile.rubles = 9999;
    const resB = saveProfile(inspB.profile, { storage: store, expectedRevision: inspB.revision, tabId: 'tab-b' });
    assert.equal(resB.ok, true);

    // Tab A tries to write with stale revision -> conflict!
    pA.rubles = 1234;
    const resA = saveProfile(pA, { storage: store, expectedRevision: revA, tabId: 'tab-a' });
    assert.equal(resA.ok, false);
    assert.equal(resA.reason, 'conflict');

    // Stored data still reflects Tab B!
    const verify = inspectSave(store);
    assert.equal(verify.status, 'valid');
    if (verify.status === 'valid') {
      assert.equal(verify.profile.rubles, 9999);
    }
  });
});

describe('Misiones, liquidación única, contratos repetibles y prólogo sin duplicados', () => {
  it('extraer -> recargar antes de cobrar -> cobrar una vez -> reextraer nunca duplica recompensas', () => {
    const store = new MemoryStorage();
    const p = createNewGameProfile();
    applySkipPrologue(p, 'service_route');
    const rublesStart = p.rubles;
    const expStart = p.totalExp;

    // Raid 1: extract with Gate 4 logbook and 3 containers
    beginRaidSnapshot(p, 'Patio de Bombas');
    const raidBag = [...p.backpack, createGate4LogbookItem()];
    const r1 = settleRaidOutcome(p, {
      outcome: 'extracted',
      raidBackpack: raidBag,
      raidSafeBox: [...p.safeBox],
      raidEquippedSlots: [...p.equippedSlots],
      raidBodyArmor: p.bodyArmor,
      raidHeadArmor: p.headArmor,
      raidApAmmoRounds: p.apAmmoRounds,
      raidStats: { elapsedSec: 120, kills: 2, bossKilled: false, containersOpened: 3, exp: 90, shotsFired: 10, shotsHit: 6, headshots: 1, beaconActivated: false },
    });
    assert.ok(r1);
    assert.equal(r1.combatExpGranted, 90);
    assert.equal(r1.pendingQuestExp, 500 + 250); // ch1_gate4_log + contract_salvage#1
    assert.equal(r1.pendingQuestCash, 550 + 360);
    assert.equal(p.totalExp, expStart + 90, 'Al extraer solo se abona EXP de combate; la de misión queda pendiente');
    assert.equal(p.chapter, 2);
    saveProfile(p, { storage: store, tabId: 'tab-a' });

    // Simulate reload BEFORE claiming with Mara
    const reloaded = inspectSave(store);
    assert.equal(reloaded.status, 'valid');
    if (reloaded.status !== 'valid') return;
    const p2 = reloaded.profile;
    assert.equal(p2.questStates.ch1_gate4_log.status, 'completed_unclaimed');

    // Claim ONCE with Mara
    const claim1 = claimQuestWithMara(p2, 'ch1_gate4_log', computeLevelFromExp);
    assert.equal(claim1.ok, true);
    assert.equal(claim1.cash, 550);
    assert.equal(claim1.exp, 500);
    assert.equal(p2.rubles, rublesStart + 550);
    assert.equal(p2.totalExp, expStart + 90 + 500);

    // Claiming again fails
    const claimAgain = claimQuestWithMara(p2, 'ch1_gate4_log', computeLevelFromExp);
    assert.equal(claimAgain.ok, false);

    // Repeat extraction with Gate 4 log must NOT re-grant ch1_gate4_log
    const repeatSettle = settleQuestsOnExtraction(p2, { hasGate4Log: true, kills: 0, bossKilled: false, containersOpened: 0 });
    assert.equal(repeatSettle.newlyReady.length, 0);

    // Repeatable contract #1 claim spawns unique attempt #2
    const contract1Id = p2.activeContractId!;
    assert.equal(contract1Id, 'contract_salvage#1');
    const cClaim = claimQuestWithMara(p2, contract1Id, computeLevelFromExp);
    assert.equal(cClaim.ok, true);
    assert.equal(p2.activeContractId, 'contract_salvage#2');
    assert.equal(p2.questStates['contract_salvage#2'].status, 'active');
  });

  it('prólogo omitido o repetido nunca duplica objetos ni kit inicial', () => {
    const p = createNewGameProfile();
    assert.equal(applyStarterKitOnce(p, 'courier_light'), true);
    const countAfterFirst = p.backpack.length;
    assert.equal(applyStarterKitOnce(p, 'service_route'), false);
    assert.equal(p.backpack.length, countAfterFirst);

    const pSkip = createNewGameProfile();
    applySkipPrologue(pSkip, 'service_route');
    assert.equal(pSkip.hasServiceRadio, true);
    assert.equal(pSkip.starterKitGranted, true);
    assert.equal(pSkip.prologueCompleted, true);
    const skipBagLen = pSkip.backpack.length;
    applySkipPrologue(pSkip, 'service_route');
    assert.equal(pSkip.backpack.length, skipBagLen);
  });
});

describe('Botín, riesgo e incursión interrumpida liquidada una sola vez', () => {
  it('morir o abandonar pierde mochila, efectivo no asegurado y armas encontradas, pero conserva Caja Segura y armas base', () => {
    const p = createNewGameProfile();
    applySkipPrologue(p, 'service_route');
    const baseRubles = p.rubles;
    const baseWeapons = [...p.ownedWeapons];
    beginRaidSnapshot(p, 'Patio de Bombas');

    const cashLoot = makeLootItem('cash', { id: 451, name: 'Fichas (400 ¤)', description: '', value: 400, weight: 0.05, quality: 2, amount: 400, foundInRaid: true });
    const safeValuable = makeLootItem('valuable', { itemId: 'item_val_tape_reel', id: 545, name: 'Carrete 03:17', description: '', value: 2450, weight: 0.35, quality: 5, foundInRaid: true });

    const report = settleRaidOutcome(p, {
      outcome: 'dead',
      raidBackpack: [...p.backpack, cashLoot],
      raidSafeBox: [...p.safeBox, safeValuable],
      raidEquippedSlots: ['gun_glick', 'gun_m14'], // Found gun_m14 mid-raid!
      raidBodyArmor: p.bodyArmor,
      raidHeadArmor: null,
      raidApAmmoRounds: 4,
      raidStats: { elapsedSec: 80, kills: 1, bossKilled: false, containersOpened: 1, exp: 50, shotsFired: 6, shotsHit: 3, headshots: 0, beaconActivated: false },
    });

    assert.ok(report);
    assert.equal(report.cashBanked, 0);
    assert.equal(report.cashLost, 400);
    assert.equal(report.emergencyKitGranted, true);
    assert.equal(p.rubles, baseRubles, 'Efectivo en mochila no se acredita al morir');
    assert.deepEqual(p.ownedWeapons, baseWeapons, 'Arma encontrada en incursión no se desbloquea al morir');
    assert.ok(p.safeBox.some((i) => i.itemId === 'item_val_tape_reel'), 'Caja Segura se conserva intacta');
    assert.equal(p.backpack.length, 4, 'Teo entrega kit de emergencia básico');
    assert.equal(p.raidsAttempted, 1);

    // Calling settle again on same raid returns null (no double penalty!)
    const second = settleRaidOutcome(p, {
      outcome: 'abandoned',
      raidBackpack: [],
      raidSafeBox: p.safeBox,
      raidEquippedSlots: p.equippedSlots,
      raidBodyArmor: p.bodyArmor,
      raidHeadArmor: null,
      raidApAmmoRounds: p.apAmmoRounds,
      raidStats: { elapsedSec: 80, kills: 0, bossKilled: false, containersOpened: 0, exp: 0, shotsFired: 0, shotsHit: 0, headshots: 0, beaconActivated: false },
    });
    assert.equal(second, null);
    assert.equal(p.raidsAttempted, 1);
  });

  it('cerrar la pestaña a mitad de incursión liquida UNA vez al pulsar Continuar, incluso tras recargar dos veces', () => {
    const store = new MemoryStorage();
    const p = createNewGameProfile();
    applySkipPrologue(p, 'service_route');
    beginRaidSnapshot(p, 'Patio de Bombas');
    saveProfile(p, { storage: store, tabId: 'tab-a' });

    // First Continue after tab close
    const i1 = inspectSave(store);
    assert.equal(i1.status, 'valid');
    if (i1.status !== 'valid') return;
    assert.equal(i1.hasInterruptedRaid, true);
    const rep1 = resolveInterruptedRaid(i1.profile);
    assert.ok(rep1);
    assert.equal(rep1.outcome, 'interrupted');
    assert.equal(i1.profile.raidsAttempted, 1);
    saveProfile(i1.profile, { storage: store, expectedRevision: i1.revision, tabId: 'tab-a' });

    // Second reload + Continue: must NOT penalize again!
    const i2 = inspectSave(store);
    assert.equal(i2.status, 'valid');
    if (i2.status !== 'valid') return;
    assert.equal(i2.hasInterruptedRaid, false);
    const rep2 = resolveInterruptedRaid(i2.profile);
    assert.equal(rep2, null);
    assert.equal(i2.profile.raidsAttempted, 1);
  });
});
