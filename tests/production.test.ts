import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { buildDeathCoachTips, getDifficultyTuning } from '../src/data/buildSystem';
import { evaluateShowcaseMilestones } from '../src/data/economySystem';
import { applySkipPrologue, beginRaidSnapshot, createNewGameProfile, settleRaidOutcome } from '../src/data/profile';
import { t } from '../src/data/localization';
import { EXTRA_LORE_CODEX } from '../src/data/narrativeExpansion';
import { loadSettings, SETTINGS_STORAGE_KEY } from '../src/data/settings';
import { createGameDatabase } from '../src/data/catalog';
import { BossPhaseController } from '../src/game/bossPhases';
import { GamepadPoller } from '../src/game/gamepad';
import { RaidNavGrid } from '../src/game/navGrid';
import { OcclusionSystem } from '../src/game/occlusionSystem';
import type { IRaidWorld } from '../src/game/worldTypes';
import { WeaponRuntime } from '../src/game/weapon';

function createMockMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

describe('Suite de Producción — IA A*, Boss Phases, Accesibilidad, Economía y Build', () => {
  it('RaidNavGrid calcula rutas A* rodeando muros en U y evitando marea alta dinámica', () => {
    let tidePhase: 'low' | 'high' = 'low';
    const world = {
      sectorId: 'aduana_bajamar',
      arenaHalfSize: 28,
      spawnPos: new THREE.Vector3(0, 0, 20),
      obstacles: [
        // Wide U-shaped barrier between z=10 and z=-10 blocking straight north-south movement
        { minX: -10, maxX: 10, minZ: -1.5, maxZ: 1.5, height: 3.0, blocksBullets: true, active: true },
        { minX: -10, maxX: -7, minZ: 1.5, maxZ: 7, height: 3.0, blocksBullets: true, active: true },
        { minX: 7, maxX: 10, minZ: 1.5, maxZ: 7, height: 3.0, blocksBullets: true, active: true },
      ],
      getGroundHeight: () => 0,
      isSwimmableWater: (x: number, z: number) => tidePhase === 'high' && x > 10 && x < 24 && Math.abs(z) < 4,
      getTideSnapshot: () => ({
        enabled: true,
        phase: tidePhase,
        secondsToHigh: 0,
        pumpActive: false,
        waterLevelY: tidePhase === 'high' ? 0.5 : -0.6,
        playerInFloodedCanal: false,
      }),
    } as unknown as IRaidWorld;

    const nav = new RaidNavGrid(world, { cellSize: 2.0 });
    const path1 = nav.findPath(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -8));
    assert.ok(path1.length >= 2, 'Debe devolver múltiples puntos de ruta rodeando el muro en U');
    for (const wp of path1) {
      const insideMainWall = wp.x > -9.5 && wp.x < 9.5 && wp.z > -1.2 && wp.z < 1.2;
      assert.equal(insideMainWall, false, `Waypoint (${wp.x.toFixed(1)}, ${wp.z.toFixed(1)}) no puede atravesar muro`);
    }

    // Now raise high tide across East lane x in (10,24) and force dynamic cache refresh
    tidePhase = 'high';
    nav.refreshDynamicIfNeeded();
    const floodedCellX = Math.floor((16 + nav.halfSize) / (nav.halfSize * 2) * nav.gridDim);
    const floodedCellZ = Math.floor((0 + nav.halfSize) / (nav.halfSize * 2) * nav.gridDim);
    assert.equal(nav.isCellPassable(floodedCellX, floodedCellZ), false, 'Canal inundado debe quedar bloqueado en NavGrid');
  });

  it('BossPhaseController transiciona por 3 fases con refuerzos únicos en Fase III', () => {
    const db = createGameDatabase();
    const ctrl = new BossPhaseController(db.enemyPresets.kokoBoss);
    assert.equal(ctrl.currentPhase.phase, 1);

    const stay1 = ctrl.evaluateHealthRatio(0.8);
    assert.equal(stay1.changed, false);

    const p2 = ctrl.evaluateHealthRatio(0.62);
    assert.equal(p2.changed, true);
    assert.equal(p2.phase.phase, 2);
    assert.ok(p2.phase.speedMult > 1 && p2.phase.armorBoostOnEnter > 0);
    assert.equal(p2.phase.wantsReinforcements, false);

    const stay2 = ctrl.evaluateHealthRatio(0.45);
    assert.equal(stay2.changed, false);

    const p3 = ctrl.evaluateHealthRatio(0.3);
    assert.equal(p3.changed, true);
    assert.equal(p3.phase.phase, 3);
    assert.equal(p3.phase.wantsReinforcements, true);
    assert.ok(p3.phase.enterBark.includes('03:17'));

    const stay3 = ctrl.evaluateHealthRatio(0.15);
    assert.equal(stay3.changed, false);
  });

  it('WeaponRuntime amortigua clics rápidos semiautomáticos sin repetir al mantener pulsado', () => {
    const db = createGameDatabase();
    const glick = db.weaponsByKey.gun_glick;
    const wp = new WeaponRuntime(glick, 3);
    const s = db.characterStats;
    const cd = 1 / glick.shootSpeed;

    const first = wp.tryShoot(true, s);
    assert.equal(first.fired, true);

    // Advance partway through fireCooldown, release & click within the 0.14s buffer window
    wp.update(Math.max(0.02, cd - 0.08), false);
    wp.tryShoot(false, s);
    const bufferedAttempt = wp.tryShoot(true, s);
    assert.equal(bufferedAttempt.fired, false);

    // Finish cooldown within 0.14s window (even with trigger released, buffered click fires once!)
    wp.update(0.09, false);
    const releasedFire = wp.tryShoot(false, s);
    assert.equal(releasedFire.fired, true, 'El buffer semiautomático debe ejecutar el disparo en cola');

    // Subsequent held/idle ticks must NOT fire again
    wp.update(cd + 0.1, false);
    const secondIdle = wp.tryShoot(false, s);
    assert.equal(secondIdle.fired, false);
  });

  it('Accesibilidad, dificultad, localización ES/EN y Post-Death Coaching funcionan end-to-end', () => {
    const exp = getDifficultyTuning('explorador');
    const std = getDifficultyTuning('estandar');
    const fur = getDifficultyTuning('furia');
    assert.ok(exp.damageFactorToPlayer < std.damageFactorToPlayer);
    assert.ok(fur.damageFactorToPlayer > std.damageFactorToPlayer);
    assert.ok(fur.lootValueMultiplier > std.lootValueMultiplier);

    const store = createMockMemoryStorage({
      [SETTINGS_STORAGE_KEY]: JSON.stringify({
        difficulty: 'veterano',
        colorblindMode: 'deuteranopia',
        locale: 'en',
        autoPauseOnBlur: false,
        colorblindMarkers: true,
      }),
    });
    const loaded = loadSettings(store);
    assert.equal(loaded.difficulty, 'veterano');
    assert.equal(loaded.colorblindMode, 'deuteranopia');
    assert.equal(loaded.locale, 'en');
    assert.equal(loaded.autoPauseOnBlur, false);
    assert.equal(t('es', 'menu.continue'), 'Continuar partida');
    assert.equal(t('en', 'menu.continue'), 'Continue run');

    const badStore = createMockMemoryStorage({
      [SETTINGS_STORAGE_KEY]: JSON.stringify({ difficulty: 'hacked', colorblindMode: 'x', locale: 'fr' }),
    });
    const sanitized = loadSettings(badStore);
    assert.equal(sanitized.difficulty, 'estandar');
    assert.equal(sanitized.colorblindMode, 'none');
    assert.equal(sanitized.locale, 'es');

    const tips = buildDeathCoachTips({
      outcome: 'dead',
      sectorId: 'aduana_bajamar',
      difficultyId: 'veterano',
      hasBodyArmor: false,
      wasBleeding: true,
      lowEnergyOrWater: false,
      inFloodedCanal: true,
      accuracyPct: 20,
      shotsFired: 20,
      overweight: true,
      nearBoss: true,
      usedSpecialAmmo: false,
    });
    assert.equal(tips.length, 3);
    assert.ok(tips.some((tip) => tip.includes('hemorragia')));
    assert.equal(
      buildDeathCoachTips({
        outcome: 'extracted',
        sectorId: 'zona_cero',
        hasBodyArmor: true,
        wasBleeding: false,
        lowEnergyOrWater: false,
        inFloodedCanal: false,
        accuracyPct: 70,
        shotsFired: 12,
        overweight: false,
        nearBoss: false,
        usedSpecialAmmo: false,
      }).length,
      0
    );
  });

  it('Desbloqueo de Códice por notas de campo y simulación de balance económico a 20 incursiones', () => {
    const db = createGameDatabase();
    const profile = createNewGameProfile();
    applySkipPrologue(profile, 'service_route');
    profile.campaign.worldState.discoveredNoteIds.push('note_z0_pump', 'note_annex_code');

    const unlockedNotes = EXTRA_LORE_CODEX.filter((e) => !e.unlockedWhen || e.unlockedWhen(profile.campaign));
    assert.ok(unlockedNotes.some((e) => e.id === 'codex_z0_pump_note'));
    assert.ok(unlockedNotes.some((e) => e.id === 'codex_bajamar_annex'));

    // Simulate 20 realistic raids (15 extracts, 5 deaths) ensuring balanced economy without NaN or softlock
    for (let i = 0; i < 20; i++) {
      beginRaidSnapshot(profile, 'aduana_bajamar', 'Bajamar');
      const isDeath = i % 4 === 3;
      const bagLoot = [
        { ...db.valuablesPool[0], uid: `sim-${i}`, itemId: 'item_copper', id: 339, kind: 'material' as const, name: 'Cobre', description: '', icon: '', value: 260, weight: 0.4, quality: 2, amount: 2 },
      ];
      settleRaidOutcome(profile, {
        outcome: isDeath ? 'dead' : 'extracted',
        raidBackpack: bagLoot,
        droppedBackpackItems: [],
        raidSafeBox: profile.safeBox,
        raidEquippedSlots: profile.equippedSlots,
        raidBodyArmor: profile.bodyArmor,
        raidHeadArmor: profile.headArmor,
        raidApAmmoRounds: profile.apAmmoRounds,
        raidStats: {
          elapsedSec: 180,
          kills: isDeath ? 2 : 5,
          bossKilled: i === 18,
          containersOpened: 4,
          exp: 240,
          shotsFired: 40,
          shotsHit: 22,
          headshots: 6,
          beaconActivated: i % 2 === 0,
        },
        weaponNameLookup: (k) => db.weaponsByKey[k].name,
      });
    }
    evaluateShowcaseMilestones(profile);
    assert.ok(Number.isFinite(profile.rubles) && profile.rubles >= 0);
    assert.ok(profile.raidsCompleted === 15);
    assert.ok(profile.rubles > 1000, `Saldo tras 20 incursiones debe reflejar progreso neto (${profile.rubles})`);
    assert.ok((profile.showcaseMilestones ?? []).includes('vit_first_boss'));
  });

  it('GamepadPoller y OcclusionSystem operan de forma segura sin controlador ni context perdido', () => {
    const pad = new GamepadPoller();
    const snap = pad.poll();
    assert.equal(snap.connected, false);
    assert.equal(snap.moveX, 0);
    assert.equal(snap.fireHeld, false);

    const occ = new OcclusionSystem();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 4), mat);
    occ.registerFromObstacles([
      { minX: -2, maxX: 2, minZ: -2, maxZ: 2, height: 3, blocksBullets: true, active: true, fadeMesh: mesh },
    ]);
    occ.update(0.25, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 12, 10));
    assert.ok((mesh.material as THREE.MeshStandardMaterial).opacity < 0.99, 'Muro sobre jugador debe volverse translúcido');
    occ.reset();
    assert.equal((mesh.material as THREE.MeshStandardMaterial).opacity, 1);
  });

  it('El paquete de producción dist/ excluye el puente debug __MAREA__ y carece de duplicados Finder', () => {
    const rootDir = fileURLToPath(new URL('..', import.meta.url));
    const distAssets = path.join(rootDir, 'dist', 'assets');
    if (fs.existsSync(distAssets)) {
      const entries = fs.readdirSync(path.join(rootDir, 'dist'), { recursive: true, withFileTypes: true });
      for (const entry of entries) {
        if (entry.isFile()) assert.doesNotMatch(entry.name, /\s(?:[2-9]|[1-9]\d+)\./, `Duplicado de Finder: ${entry.name}`);
      }
      const files = fs.readdirSync(distAssets).filter((f) => f.endsWith('.js'));
      assert.ok(files.length >= 2, 'Manual chunking debe generar al menos el chunk de three y el de app');
      for (const f of files) {
        if (f.startsWith('index-')) {
          const content = fs.readFileSync(path.join(distAssets, f), 'utf8');
          for (const hook of ['__MAREA__', 'render_game_to_text', 'advanceTime']) {
            assert.ok(!content.includes(hook), `El bundle de producción debe excluir ${hook}`);
          }
        }
      }
    }
  });
});
