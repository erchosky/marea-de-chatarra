import * as THREE from 'three';
import type { ObstacleBox } from './types';

export interface OccluderVolume {
  mesh: THREE.Mesh;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
  targetOpacity: number;
  originalMaterial: THREE.Material;
  clonedMaterial: THREE.Material;
}

/**
 * Smoothly fades tall roofs, canopies, and overhanging walls when they sit between
 * the player duck and the isometric chase camera so combat remains readable indoors/under sheds.
 */
export class OcclusionSystem {
  private volumes: OccluderVolume[] = [];

  public reset(): void {
    for (const v of this.volumes) {
      if (v.mesh.material === v.clonedMaterial) v.mesh.material = v.originalMaterial;
      v.clonedMaterial.dispose();
    }
    this.volumes = [];
  }

  public registerFromObstacles(obstacles: ObstacleBox[]): void {
    this.reset();
    const seen = new Set<THREE.Mesh>();
    for (const box of obstacles) {
      if (!box.fadeMesh || seen.has(box.fadeMesh)) continue;
      seen.add(box.fadeMesh);
      this.addVolume(box.fadeMesh, box.minX, box.maxX, box.minZ, box.maxZ, box.height);
    }
  }

  public registerMesh(mesh: THREE.Mesh, minX: number, maxX: number, minZ: number, maxZ: number, maxY = 4): void {
    if (this.volumes.some((volume) => volume.mesh === mesh)) return;
    this.addVolume(mesh, minX, maxX, minZ, maxZ, maxY);
  }

  private addVolume(
    mesh: THREE.Mesh,
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    maxY: number
  ): void {
    // Ensure each fader uses its own material instance so fading one structure doesn't fade all walls.
    const original = mesh.material;
    if (!Array.isArray(original) && original) {
      const cloned = original.clone();
      mesh.material = cloned;
      this.volumes.push({
        mesh,
        minX,
        maxX,
        minZ,
        maxZ,
        maxY,
        targetOpacity: 1,
        originalMaterial: original,
        clonedMaterial: cloned,
      });
    }
  }

  public update(dt: number, playerPos: THREE.Vector3, cameraPos: THREE.Vector3): void {
    if (this.volumes.length === 0) return;
    const dx = cameraPos.x - playerPos.x;
    const dz = cameraPos.z - playerPos.z;
    const margin = 1.45;
    const blend = 1 - Math.exp(-10 * dt);

    for (const v of this.volumes) {
      const mat = v.clonedMaterial;

      let occludes = false;
      // Direct player inside/under tall canopy footprint
      if (
        playerPos.x >= v.minX - 0.6 &&
        playerPos.x <= v.maxX + 0.6 &&
        playerPos.z >= v.minZ - 0.6 &&
        playerPos.z <= v.maxZ + 0.6
      ) {
        occludes = true;
      } else {
        // Sample along first 65% of ray from player to camera (avoid fading distant foreground behind camera)
        for (let i = 1; i <= 4; i++) {
          const t = i * 0.14;
          const sx = playerPos.x + dx * t;
          const sz = playerPos.z + dz * t;
          if (
            sx >= v.minX - margin &&
            sx <= v.maxX + margin &&
            sz >= v.minZ - margin &&
            sz <= v.maxZ + margin
          ) {
            occludes = true;
            break;
          }
        }
      }

      const desired = occludes ? 0.24 : 1.0;
      const cur = mat.opacity ?? 1;
      const next = cur + (desired - cur) * blend;
      if (Math.abs(next - 1) < 0.015 && desired === 1) {
        mat.opacity = 1;
        mat.transparent = false;
        mat.depthWrite = true;
      } else {
        mat.transparent = true;
        mat.depthWrite = false;
        mat.opacity = Math.max(0.2, Math.min(1, next));
      }
    }
  }
}
