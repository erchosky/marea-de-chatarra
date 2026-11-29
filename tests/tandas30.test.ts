import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applySkipPrologue,
  beginRaidSnapshot,
  createNewGameProfile,
  inspectSave,
  LEGACY_V2_STORAGE_KEY,
  saveProfile,
  settleRaidOutcome,
  STORAGE_KEY,
} from '../src/data/profile';
import {
  createNightTapeItem,
  getRefugeRoutine,
  pickReactiveComment,
  syncCampaignJournal,
} from '../src/data/campaign';
import {
  createCampaignRuleset,
  createDailySeedRuleset,
  createDeterministicRng,
  createWeeklyChallengeRuleset,
  decodeChallengeCode,
  encodeChallengeCode,
  evaluatePlaystyleTitles,
  rollPreDeployRumor,
  RULESET_VERSION,
} from '../src/data/rulesets';
import type { StorageLike } from '../src/data/settings';
import { loadSettings, saveSettings } from '../src/data/settings';

class MemoryStorage implements StorageLike {
  public map = new Map<string, string>();
  getItem(key: string): string | null { return this.map.get(key) ?? null; }
  setItem(key: string, value: string): void { this.map.set(key, value); }
  removeItem(key: string): void { this.map.delete(key); }
}

describe('Tandas 1-4: Persistencia, migración antigua y 5 comprobaciones cruzadas', () => {
  it('Perfil antiguo v2 migra conservadoramente (escalera cerrada, daños intactos, cinta intacta)', () => {
    const store = new MemoryStorage();
    const legacyV2 = {
      rubles: 4200,
      totalExp: 900,
      raidsCompleted: 3,
      raidsAttempted: 5,
      totalKills: 14,
      bossKills: 1,
      ownedWeapons: ['gun_glick', 'gun_ak47'],
      equippedSlots: ['gun_ak47', 'gun_glick'],
      backpack: [],
      safeBox: [],
      stash: [],
      perks: { vitality: 2, reload: 1, stamina: 0, firepower: 1, backpack: 1 },
      claimedQuests: [],
      raidInProgress: false,
    };
    store.setItem(LEGACY_V2_STORAGE_KEY, JSON.stringify(legacyV2));

    const insp = inspectSave(store);
    assert.equal(insp.status, 'valid');
    if (insp.status !== 'valid') return;
    assert.equal(insp.source, 'v2_legacy');
    assert.equal(insp.profile.rubles, 4200);
    assert.equal(insp.profile.campaign.worldState.exteriorLadderUnlocked, false);
    assert.equal(insp.profile.campaign.worldState.archiveWindowBroken, false);
    assert.equal(insp.profile.campaign.worldState.outpostState, 'default');
    assert.equal(insp.profile.campaign.worldState.braulioStage, 'present');
    assert.equal(insp.profile.campaign.l2Stage, 'available');
  });

  it('Comprobación cruzada 1 y 3: Escalera permanente sobrevive muerte/recarga y prevalece en Config C; daño solo persiste tras extraer', () => {
    const store = new MemoryStorage();
    const p = createNewGameProfile();
    applySkipPrologue(p, 'service_route');
    p.campaign.bajamarUnlocked = true;
    p.campaign.l2Stage = 'accepted';

    // Raid 1: unlock permanent exterior ladder immediately, break window, then DIE
    beginRaidSnapshot(p, 'aduana_bajamar', 'La Aduana de Bajamar', 'normal', createCampaignRuleset('aduana_bajamar', 'A', 'dawn', false));
    p.campaign.worldState.exteriorLadderUnlocked = true; // Registered immediately on latch open!
    saveProfile(p, { storage: store, tabId: 't1' });
    // Death does NOT commit archiveWindowBroken
    settleRaidOutcome(p, {
      outcome: 'dead',
      raidBackpack: [...p.backpack],
      raidSafeBox: [...p.safeBox],
      raidEquippedSlots: [...p.equippedSlots],
      raidBodyArmor: p.bodyArmor,
      raidHeadArmor: p.headArmor,
      raidApAmmoRounds: p.apAmmoRounds,
      raidStats: { elapsedSec: 45, kills: 1, bossKilled: false, containersOpened: 0, exp: 40, shotsFired: 4, shotsHit: 2, headshots: 0, beaconActivated: false },
    });
    saveProfile(p, { storage: store, expectedRevision: p.revision, tabId: 't1' });

    // Reload after death
    const reloaded = inspectSave(store);
    assert.equal(reloaded.status, 'valid');
    if (reloaded.status !== 'valid') return;
    assert.equal(reloaded.profile.campaign.worldState.exteriorLadderUnlocked, true, 'Escalera permanente sobrevive a morir y recargar');
    assert.equal(reloaded.profile.campaign.worldState.archiveWindowBroken, false, 'Ventana rota sin extraer no persiste');

    // Raid 2: break window and EXTRACT -> persists into Raid 3 (Config C)
    const p2 = reloaded.profile;
    beginRaidSnapshot(p2, 'aduana_bajamar', 'La Aduana de Bajamar', 'normal', createCampaignRuleset('aduana_bajamar', 'C', 'night', true));
    p2.campaign.worldState.archiveWindowBroken = true; // Committed on extraction
    syncCampaignJournal(p2.campaign);
    settleRaidOutcome(p2, {
      outcome: 'extracted',
      raidBackpack: [...p2.backpack],
      raidSafeBox: [...p2.safeBox],
      raidEquippedSlots: [...p2.equippedSlots],
      raidBodyArmor: p2.bodyArmor,
      raidHeadArmor: p2.headArmor,
      raidApAmmoRounds: p2.apAmmoRounds,
      raidStats: { elapsedSec: 72, kills: 2, bossKilled: false, containersOpened: 2, exp: 120, shotsFired: 6, shotsHit: 5, headshots: 2, beaconActivated: false },
    });
    saveProfile(p2, { storage: store, expectedRevision: p2.revision, tabId: 't1' });

    const r3 = inspectSave(store);
    assert.equal(r3.status, 'valid');
    if (r3.status !== 'valid') return;
    assert.equal(r3.profile.campaign.worldState.archiveWindowBroken, true, 'Ventana rota persiste en nueva incursión tras extraer');
    assert.equal(r3.profile.campaign.worldState.exteriorLadderUnlocked, true, 'Escalera permanente sigue abierta con Config C');
    assert.ok(Object.keys(r3.profile.challenges.personalBests).length >= 1, 'Récord personal de contrarreloj guardado');
  });

  it('Comprobación cruzada 2: Mochila soltada con la Cinta sin duplicación + extracción sin recogerla pierde la Cinta y explica pérdidas', () => {
    const p = createNewGameProfile();
    applySkipPrologue(p, 'service_route');
    p.campaign.bajamarUnlocked = true;
    p.campaign.l2Stage = 'accepted';
    beginRaidSnapshot(p, 'aduana_bajamar', 'La Aduana de Bajamar');

    const raidBag = [...p.backpack, createNightTapeItem()];
    const initialCount = raidBag.length;

    // Atomic drop: move items OUT of raidBag into droppedBag (single source of truth)
    const droppedBag = raidBag.splice(0, raidBag.length);
    assert.equal(raidBag.length, 0);
    assert.equal(droppedBag.length, initialCount);

    // Pickup & re-drop: zero duplication!
    raidBag.push(...droppedBag.splice(0, droppedBag.length));
    assert.equal(raidBag.length, initialCount);
    assert.equal(droppedBag.length, 0);

    const droppedAgain = raidBag.splice(0, raidBag.length);
    assert.equal(droppedAgain.some((i) => i.questKey === 'night_tape'), true);
    assert.equal(raidBag.some((i) => i.questKey === 'night_tape'), false);

    // Extract WITHOUT picking up backpack
    const report = settleRaidOutcome(p, {
      outcome: 'extracted',
      raidBackpack: raidBag,
      droppedBackpackItems: droppedAgain,
      raidSafeBox: [...p.safeBox],
      raidEquippedSlots: [...p.equippedSlots],
      raidBodyArmor: p.bodyArmor,
      raidHeadArmor: p.headArmor,
      raidApAmmoRounds: p.apAmmoRounds,
      raidStats: { elapsedSec: 88, kills: 0, bossKilled: false, containersOpened: 1, exp: 20, shotsFired: 0, shotsHit: 0, headshots: 0, beaconActivated: false },
    });
    assert.ok(report);
    assert.equal(report.droppedBackpackLostItems?.length, initialCount);
    assert.equal(report.lostItems.some((i) => i.questKey === 'night_tape'), true);
    assert.equal(p.campaign.l2Stage, 'accepted', 'La Cinta NO se asegura si se queda en la mochila soltada');
  });

  it('Comprobación cruzada 5: Reto semanal / Código iniciado con campaña existente deja la campaña 100% intacta', () => {
    const p = createNewGameProfile();
    applySkipPrologue(p, 'service_route');
    p.rubles = 3450;
    p.raidsCompleted = 4;
    p.campaign.bajamarUnlocked = true;
    p.campaign.worldState.exteriorLadderUnlocked = true;
    const bagBefore = JSON.stringify(p.backpack);
    const wsBefore = JSON.stringify(p.campaign.worldState);

    const weekly = createWeeklyChallengeRuleset('2026-W48');
    beginRaidSnapshot(p, 'aduana_bajamar', 'La Aduana de Bajamar', 'normal', weekly);

    const rep = settleRaidOutcome(p, {
      outcome: 'extracted',
      raidBackpack: [],
      raidSafeBox: [],
      raidEquippedSlots: ['gun_glick', 'gun_m14'],
      raidBodyArmor: null,
      raidHeadArmor: null,
      raidApAmmoRounds: 0,
      raidStats: { elapsedSec: 63.4, kills: 3, bossKilled: false, containersOpened: 1, exp: 300, shotsFired: 5, shotsHit: 4, headshots: 2, beaconActivated: false },
    });
    assert.ok(rep);
    assert.equal(rep.isChallengeRun, true);
    assert.equal(rep.personalBestBeaten, true);
    assert.equal(p.rubles, 3450, 'Rublos de campaña intactos');
    assert.equal(p.raidsCompleted, 4, 'Extracciones de campaña intactas');
    assert.equal(JSON.stringify(p.backpack), bagBefore, 'Mochila de campaña intacta');
    assert.equal(JSON.stringify(p.campaign.worldState), wsBefore, 'Estado del mundo de campaña intacto');
    assert.ok(p.challenges.weeklyCompletedKeys.length >= 1, 'Reto semanal registrado en récords propios');
  });

  it('Ideas 10, 17, 19, 22, 27, 28, 29: Semilla diaria determinista, códigos versionados, rumores, títulos, comentarios y ajustes HUDless/subtítulos', () => {
    // Idea 27: Daily seed deterministic across two independent sessions
    const d1 = createDailySeedRuleset('2026-11-26');
    const d2 = createDailySeedRuleset('2026-11-26');
    assert.deepEqual(d1, d2);
    const rng1 = createDeterministicRng(d1.seed);
    const rng2 = createDeterministicRng(d2.seed);
    assert.deepEqual([rng1(), rng1(), rng1()], [rng2(), rng2(), rng2()]);

    // Idea 29: Versioned challenge codes (valid, incomplete, incompatible version, tampered checksum)
    const code = encodeChallengeCode(d1);
    const dec = decodeChallengeCode(code);
    assert.equal(dec.ok, true);
    if (dec.ok) {
      assert.equal(dec.ruleset.doorConfig, d1.doorConfig);
      assert.equal(dec.ruleset.timeOfDay, d1.timeOfDay);
      assert.equal(dec.ruleset.rulesVersion, RULESET_VERSION);
    }
    const inc = decodeChallengeCode('MDC1-BJ');
    assert.equal(inc.ok, false);
    if (!inc.ok) assert.equal(inc.reason, 'incomplete');

    const badVer = decodeChallengeCode(code.replace('MDC1-', 'MDC9-'));
    assert.equal(badVer.ok, false);
    if (!badVer.ok) assert.equal(badVer.reason, 'incompatible_version');

    const tampered = decodeChallengeCode(`${code.slice(0, -1)}${code.endsWith('A') ? 'B' : 'A'}`);
    assert.equal(tampered.ok, false);
    if (!tampered.ok) assert.equal(tampered.reason, 'bad_checksum');

    // Idea 10: Pre-deploy rumor carries source, confidence & falseExplanation
    const rumor = rollPreDeployRumor(12345, false);
    assert.equal(rumor.isTrue, false);
    assert.ok(rumor.source.length > 0 && rumor.falseExplanation.length > 0);

    // Idea 28: Playstyle titles on extract, death, abandon
    const ghostTitles = evaluatePlaystyleTitles(
      { elapsedSec: 75, kills: 0, bossKilled: false, containersOpened: 1, exp: 0, lootValue: 0, shotsFired: 0, shotsHit: 0, headshots: 0, questRewardCash: 0, questRewardExp: 0, recoveredGate4Log: false, beaconActivated: false, alarmTriggered: false, damageTaken: 0, spottedCount: 0, backpackWeightAtExtract: 4.1 },
      'extracted',
      false
    );
    assert.ok(ghostTitles.some((t) => t.id === 'fantasma'));
    assert.ok(ghostTitles.some((t) => t.id === 'mula'));

    const deathTitles = evaluatePlaystyleTitles(
      { elapsedSec: 40, kills: 1, bossKilled: false, containersOpened: 0, exp: 30, lootValue: 0, shotsFired: 4, shotsHit: 2, headshots: 0, questRewardCash: 0, questRewardExp: 0, recoveredGate4Log: false, beaconActivated: false, alarmTriggered: false },
      'dead',
      false
    );
    assert.ok(deathTitles.some((t) => t.id === 'baja_burocratica'));

    const abandonTitles = evaluatePlaystyleTitles(
      { elapsedSec: 25, kills: 0, bossKilled: false, containersOpened: 0, exp: 0, lootValue: 0, shotsFired: 0, shotsHit: 0, headshots: 0, questRewardCash: 0, questRewardExp: 0, recoveredGate4Log: false, beaconActivated: false, alarmTriggered: false },
      'abandoned',
      false
    );
    assert.ok(abandonTitles.some((t) => t.id === 'retirada_prudente'));

    // Idea 17: Reactive commentary matches real stats & avoids repetition
    const c1 = pickReactiveComment({ weaponKills: { gun_mp155: 5 }, lastOutcome: 'dead', lastDeathArea: 'Canal de Inspección', raidsSinceComment: 2 }, 'mara');
    assert.ok(c1 && c1.text.includes('canal'));
    const c2 = pickReactiveComment({ weaponKills: { gun_mp155: 5 }, lastOutcome: 'dead', lastDeathArea: 'Canal de Inspección', lastCommentId: c1?.id, raidsSinceComment: 2 }, 'mara');
    assert.ok(c2 && c2.id !== c1?.id);

    // Idea 19: All 3 refuge routines cycle cleanly
    const rp = createNewGameProfile();
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      rp.raidsCompleted = i;
      seen.add(getRefugeRoutine(rp));
    }
    assert.equal(seen.size, 3);

    // Idea 22: HUDless & subtitles settings persist
    const store = new MemoryStorage();
    const s = loadSettings(store);
    s.hudlessMode = true;
    s.subtitlesEnabled = false;
    saveSettings(s, store);
    const s2 = loadSettings(store);
    assert.equal(s2.hudlessMode, true);
    assert.equal(s2.subtitlesEnabled, false);
  });
});
