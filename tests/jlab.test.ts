import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createGameDatabase,
  createInjectorItem,
  createJlabRedKeycardItem,
  createKokoDriveItem,
  createStormCoreItem,
  getDismantleYield,
  rollEnemyLoot,
} from '../src/data/catalog';
import { sanitizeCampaignState, SECTORS } from '../src/data/campaign';
import { getActiveSectorMissions, getMissionById } from '../src/data/missionDefs';
import {
  applySkipPrologue,
  beginRaidSnapshot,
  createNewGameProfile,
  settleRaidOutcome,
} from '../src/data/profile';
import { createCampaignRuleset, decodeChallengeCode, encodeChallengeCode } from '../src/data/rulesets';
import { getOriginalIcon } from '../src/core/icons';
import { claimQuestWithMara } from '../src/game/quests';

describe('Sector 04 (Laboratorio J · Núcleo de Tormenta), Epílogo, Inyectores y Activos', () => {
  it('Desbloquea Laboratorio J automáticamente al migrar partidas con poligonoStage completed', () => {
    const legacyCompletedPoligono = {
      l2Stage: 'completed',
      bajamarUnlocked: true,
      oosStage: 'completed',
      poligonoUnlocked: true,
      poligonoStage: 'completed',
      selectedSector: 'poligono_sal',
    };
    const camp = sanitizeCampaignState(legacyCompletedPoligono, 8);
    assert.equal(camp.jlabUnlocked, true);
    assert.equal(camp.jlabStage, 'available');
    assert.deepEqual(camp.baseUpgrades, { miningLevel: 0, medStationLevel: 0, gymLevel: 0 });
    assert.ok(SECTORS.jlab_tormenta);
    assert.ok(getMissionById('mission_jlab_storm'));
  });

  it('Códigos de reto versionados soportan JL (Laboratorio J · Núcleo de Tormenta)', () => {
    const rs = createCampaignRuleset('jlab_tormenta', 'C', 'night', true, 3170);
    const code = encodeChallengeCode(rs);
    assert.ok(code.startsWith('MDC1-JL-'));
    const decoded = decodeChallengeCode(code);
    assert.equal(decoded.ok, true);
    if (decoded.ok) {
      assert.equal(decoded.ruleset.sectorId, 'jlab_tormenta');
      assert.equal(decoded.ruleset.doorConfig, 'C');
      assert.equal(decoded.ruleset.timeOfDay, 'night');
    }
  });

  it('Armas AUG-A3 / SV-98, Traje Tormenta Nv.6, Inyectores y Desmontaje del Banco funcionan', () => {
    const db = createGameDatabase();
    assert.ok(db.weaponsByKey.gun_aug);
    assert.ok(db.weaponsByKey.gun_sv98);
    assert.equal(db.weaponsByKey.gun_sv98.audioType, 'sniper');
    assert.equal(db.armorsById.get(885)?.armorRating, 6);
    assert.equal(db.armorsById.get(885)?.stormProtection, 0.6);
    assert.equal(db.armorsById.get(859)?.stormProtection, 0.45);

    const inj = createInjectorItem('injector_storm', true);
    assert.equal(inj.kind, 'injector_storm');
    assert.ok(inj.icon.startsWith('/assets/icons/'));

    const card = createJlabRedKeycardItem(true);
    assert.equal(card.itemId, 'item_keycard_jlab_red');
    assert.equal(getDismantleYield(card), null);

    const valuable = db.valuablesPool.find((v) => v.itemId === 'item_val_gpu');
    assert.ok(valuable);
    const dis = getDismantleYield(inj);
    assert.ok(dis && dis.materials >= 1 && dis.cash > 0);
  });

  it('Koko Tormenta suelta SV-98, Traje Tormenta Nv.6 y Bitcoin; extracción abona Minero y misiones Ch4', () => {
    const db = createGameDatabase();
    const drops = rollEnemyLoot(db, db.enemyPresets.kokoBoss, true, 'koko');
    assert.ok(drops.some((i) => i.itemId === 'item_koko_drive'));
    assert.ok(drops.some((i) => i.weaponKey === 'gun_sv98'));
    assert.ok(drops.some((i) => i.itemId === 'armor_storm_lv6'));
    assert.ok(drops.some((i) => i.kind === 'injector_storm'));
    assert.ok(drops.some((i) => i.itemId === 'item_val_bitcoin'));

    const p = createNewGameProfile();
    applySkipPrologue(p, 'service_route');
    p.campaign.poligonoUnlocked = true;
    p.campaign.poligonoStage = 'completed';
    p.campaign.jlabUnlocked = true;
    p.campaign.jlabStage = 'accepted';
    p.campaign.baseUpgrades = { miningLevel: 2, medStationLevel: 1, gymLevel: 1 };
    p.chapter = 4;

    const jlabMissions = getActiveSectorMissions('jlab_tormenta', p.campaign);
    assert.ok(jlabMissions.some((m) => m.id === 'mission_jlab_storm'));

    beginRaidSnapshot(p, 'jlab_tormenta', 'Laboratorio J');
    const bag = [...p.backpack, createStormCoreItem(), createKokoDriveItem()];
    const report = settleRaidOutcome(p, {
      outcome: 'extracted',
      raidBackpack: bag,
      raidSafeBox: [...p.safeBox],
      raidEquippedSlots: ['gun_sv98', 'gun_aug'],
      raidBodyArmor: db.armorsById.get(885)!,
      raidHeadArmor: db.armorsById.get(859)!,
      raidApAmmoRounds: 40,
      raidStats: {
        elapsedSec: 210,
        kills: 8,
        bossKilled: true,
        containersOpened: 5,
        exp: 900,
        shotsFired: 40,
        shotsHit: 31,
        headshots: 11,
        beaconActivated: false,
        stormCoreDestroyed: true,
        kokoBossKilled: true,
      },
    });
    assert.ok(report);
    assert.equal(report.bitcoinYield, 640);
    assert.ok(report.cashBanked >= 640);
    assert.ok(p.ownedWeapons.includes('gun_aug'));
    assert.ok(p.ownedWeapons.includes('gun_sv98'));
    assert.equal(p.chapter, 5);

    const claimCore = claimQuestWithMara(p, 'ch4_storm_core', () => 6);
    assert.equal(claimCore.ok, true);
    const claimKoko = claimQuestWithMara(p, 'ch4_boss_koko', () => 7);
    assert.equal(claimKoko.ok, true);
  });

  it('Todos los iconos PNG, modelos GLB, efectos WAV y pistas MP3 referenciados existen en public/', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const iconKey of [
      'gun_aug',
      'gun_sv98',
      'armor_storm',
      'helmet_storm',
      'injector_heal',
      'injector_armor',
      'injector_stamina',
      'injector_storm',
      'keycard_red',
      'gun_rotomartillo',
      'seal_stamp',
      'coffee',
    ]) {
      const iconPath = getOriginalIcon(iconKey);
      if (iconPath.startsWith('/assets/')) {
        const full = path.join(publicDir, iconPath.replace(/^\//, ''));
        assert.ok(fs.existsSync(full), `Falta icono: ${iconPath}`);
        assert.ok(fs.statSync(full).size > 200, `Icono vacío: ${iconPath}`);
      }
    }

    const coreFiles = ['src/core/assets.ts', 'src/core/audio.ts'];
    for (const rel of coreFiles) {
      const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      const matches = src.match(/\/assets\/[A-Za-z0-9_./-]+\.(?:glb|png|wav|mp3)/g) ?? [];
      assert.ok(matches.length > 0, `No se encontraron rutas /assets/ en ${rel}`);
      for (const assetUrl of matches) {
        const full = path.join(publicDir, assetUrl.replace(/^\//, ''));
        assert.ok(fs.existsSync(full), `Recurso faltante (${rel}): ${assetUrl}`);
        assert.ok(fs.statSync(full).size > 100, `Recurso vacío (${rel}): ${assetUrl}`);
      }
    }
  });
});
