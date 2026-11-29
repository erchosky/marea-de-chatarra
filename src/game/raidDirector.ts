import * as THREE from 'three';
import type { AssetLibrary } from '../core/assets';
import type { DuckovAudio } from '../core/audio';
import { getDifficultyTuning } from '../data/buildSystem';
import { createDeterministicRng } from '../data/rulesets';
import { makeLootItem, type GameDatabase } from '../data/catalog';
import { EnemyDuck } from './enemy';
import type { DifficultyId, EnemyArchetype, LootContainer, LootItem, SectorId } from './types';
import type { IRaidWorld } from './worldTypes';

export interface RaidDirectorEventOutput {
  announcement?: string;
  subtitle?: string;
  spawnedEnemies?: EnemyDuck[];
  spawnedContainer?: LootContainer;
  soundRipple?: { x: number; z: number; radius: number; color: number };
}

/**
 * Coordinates difficulty scaling, boss Phase-3 reinforcement squads, and
 * mid-raid dynamic extraction shooter events (supply flare drops & patrol waves).
 */
export class RaidDirector {
  private seed = 1;
  private supplyEventDone = false;
  private patrolEventDone = false;
  private supplyTriggerAt = 46;
  private patrolTriggerAt = 82;
  private bossBackupSpawned = new Set<string>();

  public resetForRaid(sectorId: SectorId, seed: number): void {
    this.seed = seed;
    this.bossBackupSpawned.clear();
    this.supplyEventDone = false;
    this.patrolEventDone = sectorId === 'zona_cero'; // gentler pacing for first Sector 01 run
    const rng = createDeterministicRng(seed ^ 0x51a7);
    this.supplyTriggerAt = 38 + Math.floor(rng() * 16);
    this.patrolTriggerAt = 74 + Math.floor(rng() * 18);
  }

  public applyDifficultyToEnemy(enemy: EnemyDuck, difficultyId?: DifficultyId): void {
    const tuning = getDifficultyTuning(difficultyId);
    enemy.maxHealth = Math.max(20, Math.round(enemy.maxHealth * tuning.enemyHealthFactor));
    enemy.health = enemy.maxHealth;
    enemy.difficultyReactionMult = tuning.enemyReactionFactor;
    enemy.difficultySpreadMult = tuning.enemySpreadFactor;
  }

  public applyDifficultyToLootItems(items: LootItem[], difficultyId?: DifficultyId): void {
    const tuning = getDifficultyTuning(difficultyId);
    if (Math.abs(tuning.lootValueMultiplier - 1) < 0.01) return;
    for (const it of items) {
      if (it.value > 0) {
        it.value = Math.max(1, Math.round(it.value * tuning.lootValueMultiplier));
      }
    }
  }

  public spawnBossReinforcements(
    boss: EnemyDuck,
    sectorId: SectorId,
    db: GameDatabase,
    world: IRaidWorld,
    assets: AssetLibrary,
    audio: DuckovAudio,
    difficultyId?: DifficultyId
  ): RaidDirectorEventOutput | null {
    if (this.bossBackupSpawned.has(boss.id)) return null;
    this.bossBackupSpawned.add(boss.id);

    const offsets: [number, number][] = [
      [-6.5, -4.5],
      [6.5, -4.5],
    ];
    const spawned: EnemyDuck[] = [];
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oz] = offsets[i];
      const sx = THREE.MathUtils.clamp(boss.root.position.x + ox, -world.arenaHalfSize + 4, world.arenaHalfSize - 4);
      const sz = THREE.MathUtils.clamp(boss.root.position.z + oz, -world.arenaHalfSize + 4, world.arenaHalfSize - 4);
      const pos = new THREE.Vector3(sx, world.getGroundHeight(sx, sz), sz);
      world.resolveCircleCollision(pos, 0.55);

      const arch: EnemyArchetype =
        sectorId === 'jlab_tormenta'
          ? 'storm_guard'
          : sectorId === 'poligono_sal'
            ? 'merc'
            : 'scav';
      const preset =
        arch === 'storm_guard'
          ? db.enemyPresets.stormGuard
          : arch === 'merc'
            ? db.enemyPresets.merc
            : db.enemyPresets.scav;
      const gun =
        arch === 'storm_guard'
          ? db.weaponsByKey.gun_aug
          : arch === 'merc'
            ? db.weaponsByKey.gun_ak47
            : db.weaponsByKey.gun_mp155;

      const guard = new EnemyDuck(
        `reinf-${boss.id}-${i}`,
        arch,
        preset,
        gun,
        pos,
        [
          [0, 0],
          [i === 0 ? -4 : 4, 4],
        ],
        assets,
        audio
      );
      this.applyDifficultyToEnemy(guard, difficultyId);
      guard.forceAlertTo(boss.root.position);
      spawned.push(guard);
    }

    return {
      announcement: `⚠️ ${boss.preset.nombre} ha pedido refuerzos de sector (+2 guardias).`,
      subtitle: `[JEFE · REFUERZOS] Patrulla de escolta entra en combate alrededor de ${boss.preset.nombre}.`,
      spawnedEnemies: spawned,
      soundRipple: {
        x: boss.root.position.x,
        z: boss.root.position.z,
        radius: 18,
        color: 0xf97316,
      },
    };
  }

  public update(
    elapsedSec: number,
    sectorId: SectorId,
    db: GameDatabase,
    world: IRaidWorld,
    assets: AssetLibrary,
    audio: DuckovAudio,
    scene: THREE.Scene,
    difficultyId?: DifficultyId
  ): RaidDirectorEventOutput | null {
    if (!this.supplyEventDone && elapsedSec >= this.supplyTriggerAt) {
      this.supplyEventDone = true;
      return this.spawnSupplyDrop(sectorId, db, world, difficultyId, scene);
    }

    if (!this.patrolEventDone && elapsedSec >= this.patrolTriggerAt) {
      this.patrolEventDone = true;
      return this.spawnRoamingPatrol(sectorId, db, world, assets, audio, difficultyId);
    }

    return null;
  }

  private spawnSupplyDrop(
    sectorId: SectorId,
    db: GameDatabase,
    world: IRaidWorld,
    difficultyId: DifficultyId | undefined,
    scene: THREE.Scene
  ): RaidDirectorEventOutput {
    const spotsBySector: Record<SectorId, [number, number][]> = {
      zona_cero: [
        [-6, 6],
        [10, -4],
      ],
      aduana_bajamar: [
        [2, 6],
        [22, -4],
      ],
      poligono_sal: [
        [0, 4],
        [-14, -8],
      ],
      jlab_tormenta: [
        [-2, 10],
        [-22, 10],
      ],
    };
    const pool = spotsBySector[sectorId];
    const [rawX, rawZ] = pool[Math.abs(this.seed) % pool.length];
    const pos = new THREE.Vector3(rawX, world.getGroundHeight(rawX, rawZ), rawZ);
    world.resolveCircleCollision(pos, 0.9);

    const mesh = new THREE.Group();
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.72, 0.85),
      new THREE.MeshStandardMaterial({ color: 0x065f46, roughness: 0.5, metalness: 0.4 })
    );
    crate.position.y = 0.36;
    crate.castShadow = true;
    mesh.add(crate);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.65 })
    );
    beacon.position.y = 1.45;
    mesh.add(beacon);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.02, 24),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.04;
    mesh.add(halo);
    mesh.position.copy(pos);
    scene.add(mesh);

    const items: LootItem[] = [
      makeLootItem('cash', {
        id: 1,
        name: 'Fajo de fichas sellado (140 ¤)',
        description: 'Fichas de emergencia de Puerto Junco.',
        value: 140,
        amount: 140,
        weight: 0.05,
        quality: 3,
        foundInRaid: true,
      }),
      makeLootItem('medkit', {
        itemId: 'item_medkit_s',
        id: 17,
        name: 'Botiquín de campaña',
        description: 'Restaura +50 HP y detiene sangrado.',
        value: 210,
        weight: 0.35,
        quality: 2,
        foundInRaid: true,
      }),
      makeLootItem('ammo_ap', {
        itemId: 'item_ammo_ap',
        id: 210,
        name: 'Caja AP de emergencia (20)',
        description: 'Munición perforante de repuesto (+2.5 AP).',
        value: 240,
        amount: 20,
        weight: 0.3,
        quality: 3,
        foundInRaid: true,
      }),
      makeLootItem(
        sectorId === 'zona_cero' ? 'material' : 'valuable',
        {
          itemId: sectorId === 'zona_cero' ? 'item_mat_coil' : 'item_val_chrono',
          id: sectorId === 'zona_cero' ? 339 : 536,
          name: sectorId === 'zona_cero' ? 'Bobina de cobre sellada' : 'Cronómetro marino intacto',
          description: 'Componente de suministro de emergencia de alta demanda.',
          value: sectorId === 'zona_cero' ? 220 : 480,
          weight: 0.35,
          quality: 3,
          foundInRaid: true,
        }
      ),
    ];
    void db;
    this.applyDifficultyToLootItems(items, difficultyId);

    const container: LootContainer = {
      id: `event-supply-${this.seed}`,
      label: 'Baliza de Suministro de Emergencia ★',
      type: 'chest',
      position: pos,
      mesh,
      halo,
      items,
      opened: false,
      searchDuration: 1.4,
      marked: true,
    };

    return {
      announcement: '📦 Lanzamiento de suministro detectado con bengala verde — las patrullas se acercan.',
      subtitle: `[EVENTO] Cápsula de suministro aterrizó cerca de (${Math.round(pos.x)}, ${Math.round(pos.z)}).`,
      spawnedContainer: container,
      soundRipple: { x: pos.x, z: pos.z, radius: 22, color: 0x34d399 },
    };
  }

  private spawnRoamingPatrol(
    sectorId: SectorId,
    db: GameDatabase,
    world: IRaidWorld,
    assets: AssetLibrary,
    audio: DuckovAudio,
    difficultyId?: DifficultyId
  ): RaidDirectorEventOutput {
    const entryPoints: Record<SectorId, [number, number]> = {
      zona_cero: [24, -22],
      aduana_bajamar: [32, -20],
      poligono_sal: [30, 18],
      jlab_tormenta: [28, -26],
    };
    const [bx, bz] = entryPoints[sectorId];
    const spawned: EnemyDuck[] = [];
    for (let i = 0; i < 2; i++) {
      const px = bx + (i === 0 ? -2.2 : 2.2);
      const pz = bz;
      const pos = new THREE.Vector3(px, world.getGroundHeight(px, pz), pz);
      world.resolveCircleCollision(pos, 0.55);
      const arch: EnemyArchetype = sectorId === 'jlab_tormenta' ? 'storm_guard' : i === 0 ? 'merc' : 'scav';
      const preset =
        arch === 'storm_guard'
          ? db.enemyPresets.stormGuard
          : arch === 'merc'
            ? db.enemyPresets.merc
            : db.enemyPresets.scav;
      const gun = arch === 'storm_guard' ? db.weaponsByKey.gun_aug : db.weaponsByKey.gun_ak47;
      const unit = new EnemyDuck(
        `dyn-patrol-${this.seed}-${i}`,
        arch,
        preset,
        gun,
        pos,
        [
          [0, 0],
          [-12, 8],
          [-22, 16],
        ],
        assets,
        audio
      );
      this.applyDifficultyToEnemy(unit, difficultyId);
      spawned.push(unit);
    }

    return {
      announcement: '📻 Alerta de perímetro: patrulla de relevo entrando en el sector.',
      subtitle: '[EVENTO] Guardia de Sal ha desplegado una ronda de relevo en la zona.',
      spawnedEnemies: spawned,
    };
  }
}
