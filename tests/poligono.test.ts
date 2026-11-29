import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createGameDatabase, rollEnemyLoot } from '../src/data/catalog';
import {
  createCoffeeMachineItem,
  createPayrollHddItem,
  createRodrigoSealItem,
  getBunkerShopDiscountRate,
  getExtractionDurationMultiplier,
  markTrophyDelivered,
  sanitizeCampaignState,
  SECTORS,
} from '../src/data/campaign';
import { getActiveSectorMissions, getMissionById } from '../src/data/missionDefs';
import {
  applySkipPrologue,
  beginRaidSnapshot,
  createNewGameProfile,
  settleRaidOutcome,
} from '../src/data/profile';
import { createCampaignRuleset, decodeChallengeCode, encodeChallengeCode } from '../src/data/rulesets';
import { claimQuestWithMara, getDisplayQuestsForProfile } from '../src/game/quests';

describe('Sector 03 (Polígono de la Sal) y recompensas tangibles', () => {
  it('Desbloquea Polígono automáticamente al migrar partidas con oosStage completed', () => {
    const legacyCompletedOos = {
      l2Stage: 'completed',
      bajamarUnlocked: true,
      oosStage: 'completed',
      selectedSector: 'aduana_bajamar',
    };
    const camp = sanitizeCampaignState(legacyCompletedOos, 4);
    assert.equal(camp.poligonoUnlocked, true);
    assert.equal(camp.poligonoStage, 'available');
    assert.ok(SECTORS.poligono_sal);
    assert.ok(getMissionById('mission_corsa_rotonda'));
    assert.ok(getMissionById('mission_gestor_supremo'));
  });

  it('Códigos de reto versionados soportan PS (El Polígono de la Sal)', () => {
    const rs = createCampaignRuleset('poligono_sal', 'B', 'night', true, 7777);
    const code = encodeChallengeCode(rs);
    assert.ok(code.startsWith('MDC1-PS-'));
    const decoded = decodeChallengeCode(code);
    assert.equal(decoded.ok, true);
    if (decoded.ok) {
      assert.equal(decoded.ruleset.sectorId, 'poligono_sal');
      assert.equal(decoded.ruleset.doorConfig, 'B');
      assert.equal(decoded.ruleset.timeOfDay, 'night');
    }
  });

  it('Recompensas tangibles: descuentos progresivos de tienda y extracción -25 % con Braulio', () => {
    const p = createNewGameProfile();
    assert.equal(getBunkerShopDiscountRate(p), 0);
    assert.equal(getExtractionDurationMultiplier(p.campaign), 1.0);

    // Registro de Compuerta 4 -> -10%
    p.campaign.l2Stage = 'accepted';
    markTrophyDelivered(p.campaign, 'gate4_log');
    assert.equal(getBunkerShopDiscountRate(p), 0.1);

    // Disco Duro de Nóminas entregado -> -20%
    markTrophyDelivered(p.campaign, 'payroll_hdd');
    p.campaign.poligonoStage = 'rodrigo_down';
    assert.equal(getBunkerShopDiscountRate(p), 0.2);

    // Sello de Don Rodrigo -> -25% VIP
    p.campaign.poligonoStage = 'completed';
    markTrophyDelivered(p.campaign, 'rodrigo_seal');
    assert.equal(getBunkerShopDiscountRate(p), 0.25);

    // Braulio ayudado -> extracciones al 75% de duración
    p.campaign.worldState.braulioStage = 'helped';
    assert.equal(getExtractionDurationMultiplier(p.campaign), 0.75);
  });

  it('Don Rodrigo suelta Rotomartillo FC-9, Traje Nv.5 y Sello; extracción liquida misiones y Cafetera Nuclear', () => {
    const db = createGameDatabase();
    assert.ok(db.weaponsByKey.gun_rotomartillo);
    assert.equal(db.armorsById.get(35)?.armorRating, 5);
    assert.equal(db.armorsById.get(1147)?.armorRating, 4.5);

    const bossDrops = rollEnemyLoot(db, db.enemyPresets.rodrigo, true, 'rodrigo');
    assert.ok(bossDrops.some((i) => i.itemId === 'item_rodrigo_seal'));
    assert.ok(bossDrops.some((i) => i.weaponKey === 'gun_rotomartillo'));
    assert.ok(bossDrops.some((i) => i.itemId === 'armor_gestor_lv5'));

    const p = createNewGameProfile();
    applySkipPrologue(p, 'service_route');
    p.campaign.l2Stage = 'completed';
    p.campaign.bajamarUnlocked = true;
    p.campaign.oosStage = 'completed';
    p.campaign.poligonoUnlocked = true;
    p.campaign.poligonoStage = 'accepted';
    p.chapter = 3;

    const sector3Missions = getActiveSectorMissions('poligono_sal', p.campaign);
    assert.ok(sector3Missions.some((m) => m.id === 'mission_corsa_rotonda'));

    beginRaidSnapshot(p, 'poligono_sal', 'El Polígono de la Sal');
    const bag = [...p.backpack, createPayrollHddItem(), createCoffeeMachineItem(), createRodrigoSealItem()];
    const report = settleRaidOutcome(p, {
      outcome: 'extracted',
      raidBackpack: bag,
      raidSafeBox: [...p.safeBox],
      raidEquippedSlots: ['gun_rotomartillo', 'gun_ak47'],
      raidBodyArmor: p.bodyArmor,
      raidHeadArmor: p.headArmor,
      raidApAmmoRounds: p.apAmmoRounds,
      raidStats: {
        elapsedSec: 185,
        kills: 6,
        bossKilled: true,
        containersOpened: 4,
        exp: 420,
        shotsFired: 45,
        shotsHit: 32,
        headshots: 7,
        beaconActivated: false,
        minersDestroyed: 2,
        poligonoBossKilled: true,
        payrollSecured: true,
        coffeeSecured: true,
      },
    });
    assert.ok(report);
    assert.equal(p.campaign.coffeeMachineInstalled, true);
    assert.ok(p.ownedWeapons.includes('gun_rotomartillo'));
    assert.equal(p.chapter, 4);

    const visibleQuests = getDisplayQuestsForProfile(p);
    const payrollQ = visibleQuests.find((q) => q.id === 'ch3_corsa_payroll');
    const rodrigoQ = visibleQuests.find((q) => q.id === 'ch3_boss_rodrigo');
    const minersQ = visibleQuests.find((q) => q.id === 'ch3_miners_sabotage');
    assert.equal(payrollQ?.status, 'completed_unclaimed');
    assert.equal(rodrigoQ?.status, 'completed_unclaimed');
    assert.equal(minersQ?.status, 'completed_unclaimed');

    const claimRes = claimQuestWithMara(p, 'ch3_boss_rodrigo', (e) => Math.max(1, Math.floor(1 + Math.sqrt(e / 350))));
    assert.equal(claimRes.ok, true);
    assert.equal(claimRes.cash, 2600);
  });
});
