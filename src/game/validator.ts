import { DATA_MISSIONS } from '../data/missionDefs';
import { SECTORS } from '../data/campaign';
import type { IRaidWorld } from './worldTypes';

export interface ValidationIssue {
  severity: 'error' | 'warn';
  file: string;
  id: string;
  message: string;
}

/**
 * Pre-load data & sector validator (Polish #58):
 * Checks duplicate IDs, broken references, missing spawn/extraction, blocked spawn clearance,
 * and missions pointing to nonexistent sectors. Reports exact file + identifier!
 */
export function validateSectorAndMissions(world: IRaidWorld): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const worldFile =
    world.sectorId === 'jlab_tormenta'
      ? 'src/game/jlabWorld.ts'
      : world.sectorId === 'poligono_sal'
        ? 'src/game/poligonoWorld.ts'
        : world.sectorId === 'aduana_bajamar'
          ? 'src/game/bajamarWorld.ts'
          : 'src/game/world.ts';

  // 1. Validate mission data definitions
  const seenMissionIds = new Set<string>();
  for (const m of DATA_MISSIONS) {
    if (seenMissionIds.has(m.id)) {
      issues.push({
        severity: 'error',
        file: 'src/data/missionDefs.ts',
        id: m.id,
        message: `Identificador de encargo duplicado: "${m.id}".`,
      });
    }
    seenMissionIds.add(m.id);

    if (!SECTORS[m.sectorId]) {
      issues.push({
        severity: 'error',
        file: 'src/data/missionDefs.ts',
        id: m.id,
        message: `El encargo "${m.id}" apunta a un sector inexistente ("${m.sectorId}").`,
      });
    }

    const seenObjIds = new Set<string>();
    for (const o of m.objectives) {
      if (seenObjIds.has(o.id)) {
        issues.push({
          severity: 'error',
          file: 'src/data/missionDefs.ts',
          id: `${m.id}/${o.id}`,
          message: `Objetivo duplicado "${o.id}" dentro del encargo "${m.id}".`,
        });
      }
      seenObjIds.add(o.id);
      if (o.fallbackToObjectiveId && !m.objectives.some((x) => x.id === o.fallbackToObjectiveId)) {
        issues.push({
          severity: 'error',
          file: 'src/data/missionDefs.ts',
          id: `${m.id}/${o.id}`,
          message: `Referencia de respaldo rota: "${o.fallbackToObjectiveId}" no existe en "${m.id}".`,
        });
      }
    }
  }

  // 2. Validate world extractions
  if (world.extractions.length === 0) {
    issues.push({
      severity: 'error',
      file: worldFile,
      id: world.sectorId,
      message: `El sector "${world.sectorId}" no tiene ninguna zona de extracción.`,
    });
  }
  const seenExIds = new Set<string>();
  for (const ex of world.extractions) {
    if (seenExIds.has(ex.id)) {
      issues.push({
        severity: 'error',
        file: worldFile,
        id: ex.id,
        message: `Zona de extracción duplicada: "${ex.id}".`,
      });
    }
    seenExIds.add(ex.id);
  }

  // 3. Validate interactable IDs & mission interactable references
  const seenInterIds = new Set<string>();
  for (const inter of world.interactables) {
    if (seenInterIds.has(inter.id)) {
      issues.push({
        severity: 'error',
        file: worldFile,
        id: inter.id,
        message: `Interactuable duplicado en el mapa: "${inter.id}".`,
      });
    }
    seenInterIds.add(inter.id);
  }

  for (const m of DATA_MISSIONS) {
    if (m.sectorId !== world.sectorId) continue;
    for (const o of m.objectives) {
      if (o.interactableId.startsWith('c-') || o.interactableId.startsWith('boss_')) continue; // container or boss objective
      if (!seenInterIds.has(o.interactableId)) {
        issues.push({
          severity: 'error',
          file: 'src/data/missionDefs.ts',
          id: `${m.id}/${o.interactableId}`,
          message: `El objetivo "${o.id}" referencia un interactuable ausente en ${worldFile}: "${o.interactableId}".`,
        });
      }
    }
  }

  // 4. Validate spawn point is clear of obstacles (Polish #42)
  const sp = world.spawnPos;
  if (Math.abs(sp.x) >= world.arenaHalfSize - 1 || Math.abs(sp.z) >= world.arenaHalfSize - 1) {
    issues.push({
      severity: 'error',
      file: worldFile,
      id: 'spawnPos',
      message: `El punto de aparición (${sp.x}, ${sp.z}) está fuera de los límites del mapa.`,
    });
  }
  for (const obs of world.obstacles) {
    if (obs.active === false) continue;
    if (
      sp.x + 0.52 > obs.minX &&
      sp.x - 0.52 < obs.maxX &&
      sp.z + 0.52 > obs.minZ &&
      sp.z - 0.52 < obs.maxZ
    ) {
      issues.push({
        severity: 'error',
        file: worldFile,
        id: obs.id ?? 'spawn_obstacle',
        message: `El punto inicial (${sp.x}, ${sp.z}) colisiona con un obstáculo (${obs.minX}..${obs.maxX}, ${obs.minZ}..${obs.maxZ}).`,
      });
    }
  }

  return issues;
}
