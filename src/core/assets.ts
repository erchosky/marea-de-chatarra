import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { DuckRig } from '../game/duckAnimation';
import { buildProceduralTexture, type TextureKey } from './proceduralTextures';

export type { TextureKey };

export type ModelKey =
  | 'gun_glick'
  | 'gun_ak47'
  | 'gun_mp155'
  | 'gun_m14'
  | 'gun_rotomartillo'
  | 'gun_aug'
  | 'gun_sv98'
  | 'loot_bag'
  | 'loot_chest'
  | 'loot_bluebox'
  | 'loot_bossbox'
  | 'loot_medbox'
  | 'loot_archive'
  | 'prop_box'
  | 'prop_fence'
  | 'prop_tree_1'
  | 'prop_tree_2'
  | 'prop_bush'
  | 'prop_rock'
  | 'prop_guardrail'
  | 'prop_lamp'
  | 'prop_roadblock'
  | 'prop_roadblock_part'
  | 'prop_sandbags'
  | 'prop_barbedwire'
  | 'prop_metalwall'
  | 'prop_workbench'
  | 'bunker_atm'
  | 'bunker_gunrack'
  | 'bunker_market'
  | 'bunker_table'
  | 'prop_oil_barrel'
  | 'prop_grenade'
  | 'prop_knife'
  | 'prop_radio'
  | 'prop_buoy'
  | 'prop_beacon'
  | 'prop_corsa_car'
  | 'prop_server_rack'
  | 'prop_coffee_machine'
  | 'prop_stamp_desk'
  | 'prop_laser_post'
  | 'prop_printer'
  | 'prop_med_station'
  | 'prop_teleporter'
  | 'prop_jlab_wall'
  | 'prop_jlab_door'
  | 'prop_office_desk'
  | 'prop_bitcoin'
  | 'prop_gpu'
  | 'prop_keycard';

export type DuckVariant =
  | 'player'
  | 'mara'
  | 'teo'
  | 'scav'
  | 'melee'
  | 'merc'
  | 'boss'
  | 'survivor'
  | 'braulio'
  | 'becario'
  | 'rodrigo'
  | 'storm_guard'
  | 'koko_boss';

const GLB_ASSET_PATHS: Partial<Record<ModelKey | string, string>> = {
  // Duck character anatomy & wearables
  duck_body: '/assets/models/duck_body.glb',
  duck_beak: '/assets/models/duck_beak.glb',
  duck_eye_l: '/assets/models/duck_eye_l.glb',
  duck_eye_r: '/assets/models/duck_eye_r.glb',
  duck_foot_l: '/assets/models/duck_foot_l.glb',
  duck_foot_r: '/assets/models/duck_foot_r.glb',
  gear_backpack: '/assets/models/gear_backpack.glb',
  gear_cap: '/assets/models/gear_cap.glb',
  gear_boss_helmet: '/assets/models/gear_boss_helmet.glb',
  ig_armor_lv2: '/assets/models/ig_armor_lv2.glb',
  ig_armor_lv4: '/assets/models/ig_armor_lv4.glb',
  ig_armor_lv5: '/assets/models/ig_armor_lv5.glb',
  ig_armor_storm: '/assets/models/ig_armor_storm.glb',
  ig_helmet_lv2: '/assets/models/ig_helmet_lv2.glb',
  ig_helmet_un: '/assets/models/ig_helmet_un.glb',
  ig_helmet_boss: '/assets/models/ig_helmet_boss.glb',
  ig_helmet_killa: '/assets/models/ig_helmet_killa.glb',
  ig_helmet_storm: '/assets/models/ig_helmet_storm.glb',

  // Weapons
  gun_glick: '/assets/models/gun_glick.glb',
  gun_ak47: '/assets/models/gun_ak47.glb',
  gun_mp155: '/assets/models/gun_mp155.glb',
  gun_m14: '/assets/models/gun_m14.glb',
  gun_rotomartillo: '/assets/models/gun_rotomartillo.glb',
  gun_aug: '/assets/models/gun_aug.glb',
  gun_sv98: '/assets/models/gun_sv98.glb',
  prop_knife: '/assets/models/prop_knife.glb',
  prop_grenade: '/assets/models/prop_grenade.glb',

  // Loot & Bunker & World props
  loot_bag: '/assets/models/loot_bag.glb',
  loot_chest: '/assets/models/loot_chest.glb',
  loot_bluebox: '/assets/models/loot_bluebox.glb',
  loot_bossbox: '/assets/models/loot_bossbox.glb',
  loot_medbox: '/assets/models/loot_medbox.glb',
  prop_box: '/assets/models/prop_box.glb',
  prop_fence: '/assets/models/prop_fence.glb',
  prop_tree_1: '/assets/models/prop_tree_1.glb',
  prop_tree_2: '/assets/models/prop_tree_2.glb',
  prop_bush: '/assets/models/prop_bush.glb',
  prop_rock: '/assets/models/prop_rock.glb',
  prop_guardrail: '/assets/models/prop_guardrail.glb',
  prop_lamp: '/assets/models/prop_lamp.glb',
  prop_roadblock: '/assets/models/prop_roadblock.glb',
  prop_roadblock_part: '/assets/models/prop_roadblock_part.glb',
  prop_sandbags: '/assets/models/prop_sandbags.glb',
  prop_barbedwire: '/assets/models/prop_barbedwire.glb',
  prop_metalwall: '/assets/models/prop_metalwall.glb',
  prop_workbench: '/assets/models/prop_workbench.glb',
  bunker_atm: '/assets/models/bunker_atm.glb',
  bunker_gunrack: '/assets/models/bunker_gunrack.glb',
  bunker_market: '/assets/models/bunker_market.glb',
  bunker_table: '/assets/models/bunker_table.glb',
  prop_oil_barrel: '/assets/models/prop_oil_barrel.glb',
  prop_corsa_car: '/assets/models/prop_corsa_car.glb',
  prop_server_rack: '/assets/models/prop_server_rack.glb',
  prop_printer: '/assets/models/prop_printer.glb',
  prop_med_station: '/assets/models/prop_med_station.glb',
  prop_teleporter: '/assets/models/prop_teleporter.glb',
  prop_jlab_wall: '/assets/models/prop_jlab_wall.glb',
  prop_jlab_door: '/assets/models/prop_jlab_door.glb',
  prop_office_desk: '/assets/models/prop_office_desk.glb',
  prop_bitcoin: '/assets/models/prop_bitcoin.glb',
  prop_gpu: '/assets/models/prop_gpu.glb',
  prop_keycard: '/assets/models/prop_keycard.glb',
};

const DEFAULT_MAT_TINTS: Partial<Record<ModelKey, number>> = {
  prop_oil_barrel: 0xdc2626,
  prop_grenade: 0x3f6212,
  prop_knife: 0x94a3b8,
  prop_corsa_car: 0x991b1b,
  prop_jlab_door: 0x334155,
  prop_office_desk: 0x7c5432,
  prop_teleporter: 0x38bdf8,
};

/** True when a geometry's vertex colours are (near) black in RGB, i.e. a mask channel, not a tint. */
function hasBlackVertexColors(geometry: THREE.BufferGeometry): boolean {
  const attr = geometry.getAttribute('color');
  if (!attr || attr.count === 0) return false;
  const step = Math.max(1, Math.floor(attr.count / 256));
  let max = 0;
  for (let i = 0; i < attr.count; i += step) {
    max = Math.max(max, attr.getX(i), attr.getY(i), attr.getZ(i));
    if (max > 0.04) return false;
  }
  return true;
}

const STRIP_NODE_RE = /^(Collider|Col_|UCX_|FowBlocker|NevmeshCut|GroundPoint|ZeroPoint|SodaPointLight|FakeAO|ShellEmitter|SM_Tree_LOD_0[23]|Spot Light|Point Light|Decal_)/i;

/**
 * 3D asset library for «Marea de Chatarra».
 * Loads real Escape from Duckov GLB models, PBR textures, and character parts,
 * with clean procedural fallback whenever a resource is unavailable.
 */
export class AssetLibrary {
  private texCache = new Map<TextureKey, THREE.Texture>();
  private tiledTexCache = new Map<string, THREE.Texture>();
  private normalTexCache = new Map<TextureKey, THREE.Texture>();
  private tiledNormalCache = new Map<string, THREE.Texture>();
  private decalTexCache = new Map<TextureKey, THREE.Texture>();
  private glbCache = new Map<string, THREE.Group>();
  private gltfLoader = new GLTFLoader();
  public maxAnisotropy = 4;
  public decorativeWarnings: string[] = [];

  private loadTextureAsync(url: string, isColor: boolean): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader();
      loader.load(
        url,
        (tex) => {
          tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          tex.anisotropy = this.maxAnisotropy;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        (err) => reject(err)
      );
    });
  }

  private sanitizeGlbScene(root: THREE.Group, key: string): THREE.Group {
    const toRemove: THREE.Object3D[] = [];
    root.traverse((obj) => {
      if (STRIP_NODE_RE.test(obj.name) || (obj as THREE.Light).isLight) {
        toRemove.push(obj);
        return;
      }
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        // Some exported models carry Unity mask data in COLOR_0 with RGB at zero. GLTFLoader turns
        // vertexColors on for them, which multiplies the albedo by black (the ATM rendered as a void).
        const blackVertexColors = hasBlackVertexColors(mesh.geometry);
        for (const m of mats) {
          if (blackVertexColors && 'vertexColors' in m && m.vertexColors) {
            m.vertexColors = false;
            m.needsUpdate = true;
          }
          if (m instanceof THREE.MeshStandardMaterial) {
            if (!m.map && (m.name === 'DefaultMaterial' || !m.name)) {
              const tint = DEFAULT_MAT_TINTS[key as ModelKey];
              if (tint !== undefined) {
                m.color.setHex(tint);
              }
            }
            m.needsUpdate = true;
          }
        }
      }
    });
    for (const node of toRemove) {
      node.parent?.remove(node);
    }
    return root;
  }

  public async preloadCore(
    onProgress?: (pct: number, label: string) => void,
    options?: { simulateDecorativeFailure?: boolean }
  ): Promise<void> {
    const texKeys: TextureKey[] = [
      'grass_c',
      'asphalt_c',
      'concrete_c',
      'wall_c',
      'metal_c',
      'sandbag_c',
      'dirt_c',
      'decal_heli',
      'decal_crack',
    ];
    const glbEntries = Object.entries(GLB_ASSET_PATHS).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    );
    const normalKeys: TextureKey[] = [
      'grass_c',
      'asphalt_c',
      'concrete_c',
      'wall_c',
      'metal_c',
      'sandbag_c',
      'dirt_c',
    ];
    const total = texKeys.length + glbEntries.length;
    let done = 0;

    // 1b. Load PBR normal maps asynchronously without failing core boot if missing
    const normalLoadPromise = Promise.all(
      normalKeys.map(async (key) => {
        const isBrowser = typeof window !== 'undefined' && typeof Image !== 'undefined';
        if (!isBrowser) return;
        const nName = key.replace('_c', '_n');
        try {
          const tex = await this.loadTextureAsync(`/assets/textures/${nName}.jpg`, false);
          this.normalTexCache.set(key, tex);
        } catch {
          // Optional surface relief map
        }
      })
    );

    // 1. Load PBR diffuse textures (with procedural canvas fallback)
    await Promise.all([
      normalLoadPromise,
      ...texKeys.map(async (key) => {
        try {
          if (options?.simulateDecorativeFailure && key === 'decal_crack') {
            throw new Error('Textura decorativa omitida en prueba');
          }
          const isBrowser = typeof window !== 'undefined' && typeof Image !== 'undefined';
          const tex = isBrowser
            ? // Opaque surfaces ship as JPEG (~6× smaller); decals keep PNG for their alpha.
              await this.loadTextureAsync(`/assets/textures/${key}.${key.startsWith('decal_') ? 'png' : 'jpg'}`, true)
            : buildProceduralTexture(key, this.maxAnisotropy);
          this.texCache.set(key, tex);
        } catch (err) {
          try {
            const fallback = buildProceduralTexture(key, this.maxAnisotropy);
            this.texCache.set(key, fallback);
          } catch {
            // ignore if headless without canvas
          }
          if (options?.simulateDecorativeFailure) {
            this.decorativeWarnings.push(
              `Recurso decorativo "${key}" sustituido por material plano (${err instanceof Error ? err.message : String(err)}).`
            );
          }
        } finally {
          done++;
          onProgress?.(
            15 + Math.round((done / total) * 80),
            `Cargando texturas y modelos originales (${done}/${total})…`
          );
        }
      })
    ]);

    // 2. Load real Escape from Duckov GLB meshes in batches of 8
    const isBrowser = typeof window !== 'undefined' && typeof fetch === 'function';
    if (!isBrowser) return;

    const batchSize = 8;
    for (let i = 0; i < glbEntries.length; i += batchSize) {
      const slice = glbEntries.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async ([key, url]) => {
          try {
            const gltf = await this.gltfLoader.loadAsync(url);
            const clean = this.sanitizeGlbScene(gltf.scene, key);
            this.glbCache.set(key, clean);
          } catch (err) {
            this.decorativeWarnings.push(
              `Modelo "${key}" usa geometría alternativa (${err instanceof Error ? err.message : String(err)}).`
            );
          } finally {
            done++;
            onProgress?.(
              15 + Math.round((done / total) * 80),
              `Cargando modelos 3D originales (${done}/${total})…`
            );
          }
        })
      );
    }
  }

  public hasGlb(key: string): boolean {
    return this.glbCache.has(key);
  }

  public getTexture(key: TextureKey): THREE.Texture | undefined {
    return this.texCache.get(key);
  }

  public getTiledTexture(key: TextureKey, repeatX: number, repeatY: number): THREE.Texture | undefined {
    const base = this.texCache.get(key);
    if (!base) return undefined;
    const rx = Math.round(repeatX * 10) / 10;
    const ry = Math.round(repeatY * 10) / 10;
    const cacheKey = `${key}:${rx}x${ry}`;
    const cached = this.tiledTexCache.get(cacheKey);
    if (cached) return cached;
    const cloned = base.clone();
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.repeat.set(rx, ry);
    cloned.anisotropy = this.maxAnisotropy;
    cloned.needsUpdate = true;
    this.tiledTexCache.set(cacheKey, cloned);
    return cloned;
  }

  public getTiledNormalTexture(key: TextureKey, repeatX: number, repeatY: number): THREE.Texture | undefined {
    const base = this.normalTexCache.get(key);
    if (!base) return undefined;
    const rx = Math.round(repeatX * 10) / 10;
    const ry = Math.round(repeatY * 10) / 10;
    const cacheKey = `${key}:n:${rx}x${ry}`;
    const cached = this.tiledNormalCache.get(cacheKey);
    if (cached) return cached;
    const cloned = base.clone();
    cloned.wrapS = THREE.RepeatWrapping;
    cloned.wrapT = THREE.RepeatWrapping;
    cloned.repeat.set(rx, ry);
    cloned.anisotropy = this.maxAnisotropy;
    cloned.needsUpdate = true;
    this.tiledNormalCache.set(cacheKey, cloned);
    return cloned;
  }

  public getDecalTexture(key: TextureKey): THREE.Texture | undefined {
    const base = this.texCache.get(key);
    if (!base) return undefined;
    const cached = this.decalTexCache.get(key);
    if (cached) return cached;
    const cloned = base.clone();
    cloned.wrapS = THREE.ClampToEdgeWrapping;
    cloned.wrapT = THREE.ClampToEdgeWrapping;
    cloned.anisotropy = this.maxAnisotropy;
    cloned.needsUpdate = true;
    this.decalTexCache.set(key, cloned);
    return cloned;
  }

  public dispose(): void {
    this.texCache.forEach((t) => t.dispose());
    this.tiledTexCache.forEach((t) => t.dispose());
    this.normalTexCache.forEach((t) => t.dispose());
    this.tiledNormalCache.forEach((t) => t.dispose());
    this.decalTexCache.forEach((t) => t.dispose());
    this.texCache.clear();
    this.tiledTexCache.clear();
    this.normalTexCache.clear();
    this.tiledNormalCache.clear();
    this.decalTexCache.clear();
    this.glbCache.clear();
  }

  private cloneGlbWithMat(key: string, mat?: THREE.Material): THREE.Group | null {
    const src = this.glbCache.get(key);
    if (!src) return null;
    const cloned = src.clone(true);
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mat) {
          mesh.material = mat;
        }
      }
    });
    return cloned;
  }

  /**
   * Builds a 3D duck character using real Escape from Duckov GLB anatomy & gear
   * (with procedural fallback if GLBs are not yet loaded), mounted on the articulated DuckRig.
   */
  public buildDuckCharacter(variant: DuckVariant): {
    group: THREE.Group;
    flashMaterials: THREE.MeshStandardMaterial[];
    helmetNode: THREE.Group;
    armorNode: THREE.Group;
    rig: DuckRig;
  } {
    const group = new THREE.Group();
    const flashMaterials: THREE.MeshStandardMaterial[] = [];

    const palette: Record<
      DuckVariant,
      { feather: number; beak: number; foot: number; accent: number; scale: number }
    > = {
      player: { feather: 0xf4cf57, beak: 0xea6a1f, foot: 0xd95f18, accent: 0x0f766e, scale: 1.24 },
      mara: { feather: 0xe7dfd1, beak: 0xd97706, foot: 0xb45309, accent: 0x0d9488, scale: 1.22 },
      teo: { feather: 0xc2b29b, beak: 0xea580c, foot: 0xc2410c, accent: 0xb45309, scale: 1.25 },
      scav: { feather: 0x8d9aa0, beak: 0xd97706, foot: 0x9a3412, accent: 0x334155, scale: 1.2 },
      melee: { feather: 0x7c6f64, beak: 0xf59e0b, foot: 0x9a3412, accent: 0x991b1b, scale: 1.24 },
      merc: { feather: 0x5d7285, beak: 0xea580c, foot: 0x9a3412, accent: 0x1e3a5f, scale: 1.3 },
      boss: { feather: 0x2f3e4e, beak: 0xf59e0b, foot: 0xb45309, accent: 0xf59e0b, scale: 1.56 },
      survivor: { feather: 0xdbeafe, beak: 0xf59e0b, foot: 0xb45309, accent: 0x0284c7, scale: 1.18 },
      braulio: { feather: 0xb8a894, beak: 0xd97706, foot: 0x9a3412, accent: 0xca8a04, scale: 1.24 },
      becario: { feather: 0xcbe3d3, beak: 0xf59e0b, foot: 0x9a3412, accent: 0x16a34a, scale: 1.16 },
      rodrigo: { feather: 0x1e293b, beak: 0xfacc15, foot: 0xd97706, accent: 0xdc2626, scale: 1.62 },
      storm_guard: { feather: 0x1e3a4c, beak: 0xf59e0b, foot: 0x9a3412, accent: 0x22d3ee, scale: 1.32 },
      koko_boss: { feather: 0x31102f, beak: 0xfacc15, foot: 0xea580c, accent: 0xa855f7, scale: 1.72 },
    };

    const cfg = palette[variant];
    const featherMat = new THREE.MeshStandardMaterial({
      color: cfg.feather,
      roughness: 0.62,
      metalness: 0.04,
    });
    const beakMat = new THREE.MeshStandardMaterial({
      color: cfg.beak,
      roughness: 0.36,
      metalness: 0.06,
    });
    const footMat = new THREE.MeshStandardMaterial({
      color: cfg.foot,
      roughness: 0.55,
      metalness: 0.05,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0x0b0f14,
      roughness: 0.1,
      metalness: 0.25,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: cfg.accent,
      roughness: 0.52,
      metalness: 0.22,
    });
    flashMaterials.push(featherMat, beakMat, accentMat);

    const hipsPivot = new THREE.Group();
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.22, 0);
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.66, 0);
    const leftWing = new THREE.Group();
    leftWing.position.set(0.31, 0.28, -0.02);
    const rightWing = new THREE.Group();
    rightWing.position.set(-0.31, 0.28, -0.02);
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.14, -0.3);
    const leftFoot = new THREE.Group();
    leftFoot.position.set(0.12, 0.14, 0);
    const rightFoot = new THREE.Group();
    rightFoot.position.set(-0.12, 0.14, 0);

    group.add(hipsPivot);
    hipsPivot.add(torsoGroup, leftFoot, rightFoot);
    torsoGroup.add(headGroup, leftWing, rightWing, tailGroup);

    const helmetNode = new THREE.Group();
    const armorNode = new THREE.Group();
    headGroup.add(helmetNode);
    torsoGroup.add(armorNode);

    const hasRealDuck =
      this.hasGlb('duck_body') &&
      this.hasGlb('duck_beak') &&
      this.hasGlb('duck_eye_l') &&
      this.hasGlb('duck_eye_r') &&
      this.hasGlb('duck_foot_l') &&
      this.hasGlb('duck_foot_r');

    if (hasRealDuck) {
      // Real Escape from Duckov anatomy (Blender Z-up -> Three Y-up via rotation.x = -PI/2)
      const bodyGlb = this.cloneGlbWithMat('duck_body', featherMat)!;
      bodyGlb.rotation.x = -Math.PI / 2;
      bodyGlb.position.set(0, -0.22, 0);
      torsoGroup.add(bodyGlb);

      const beakGlb = this.cloneGlbWithMat('duck_beak', beakMat)!;
      beakGlb.rotation.x = -Math.PI / 2;
      headGroup.add(beakGlb);

      const eyeLGlb = this.cloneGlbWithMat('duck_eye_l', eyeMat)!;
      eyeLGlb.rotation.x = -Math.PI / 2;
      const eyeRGlb = this.cloneGlbWithMat('duck_eye_r', eyeMat)!;
      eyeRGlb.rotation.x = -Math.PI / 2;
      headGroup.add(eyeLGlb, eyeRGlb);

      const footLGlb = this.cloneGlbWithMat('duck_foot_l', footMat)!;
      footLGlb.rotation.x = -Math.PI / 2;
      footLGlb.position.set(-0.12, -0.1, 0);
      leftFoot.add(footLGlb);

      const footRGlb = this.cloneGlbWithMat('duck_foot_r', footMat)!;
      footRGlb.rotation.x = -Math.PI / 2;
      footRGlb.position.set(0.12, -0.1, 0);
      rightFoot.add(footRGlb);

      // Offset helmetNode & armorNode back to world neutral height inside their parent bones
      helmetNode.position.set(0, -0.88, 0);
      armorNode.position.set(0, -0.22, 0);
    } else {
      // Procedural fallback if GLBs are unavailable
      headGroup.position.set(0, 0.5, 0);
      const addShadowMesh = (
        parent: THREE.Group,
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        pos: [number, number, number],
        scale?: [number, number, number]
      ) => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(pos[0], pos[1], pos[2]);
        if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
      addShadowMesh(torsoGroup, new THREE.SphereGeometry(0.32, 16, 14), featherMat, [0, 0.22, 0], [1.0, 1.12, 1.08]);
      const tail = addShadowMesh(tailGroup, new THREE.ConeGeometry(0.12, 0.24, 8), featherMat, [0, 0, -0.04]);
      tail.rotation.x = -Math.PI * 0.42;
      addShadowMesh(leftWing, new THREE.SphereGeometry(0.14, 10, 10), featherMat, [0, -0.04, 0], [0.52, 1.15, 1.1]);
      addShadowMesh(rightWing, new THREE.SphereGeometry(0.14, 10, 10), featherMat, [0, -0.04, 0], [0.52, 1.15, 1.1]);
      addShadowMesh(headGroup, new THREE.SphereGeometry(0.24, 16, 14), featherMat, [0, 0.16, 0.02]);
      addShadowMesh(headGroup, new THREE.BoxGeometry(0.22, 0.09, 0.24), beakMat, [0, 0.12, 0.24]);
      addShadowMesh(headGroup, new THREE.SphereGeometry(0.042, 8, 8), eyeMat, [0.1, 0.22, 0.2]);
      addShadowMesh(headGroup, new THREE.SphereGeometry(0.042, 8, 8), eyeMat, [-0.1, 0.22, 0.2]);
      addShadowMesh(leftFoot, new THREE.BoxGeometry(0.14, 0.05, 0.22), footMat, [0, -0.11, 0.05]);
      addShadowMesh(rightFoot, new THREE.BoxGeometry(0.14, 0.05, 0.22), footMat, [0, -0.11, 0.05]);
    }

    const collectFlashMats = (obj: THREE.Object3D) => {
      obj.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const mat = (c as THREE.Mesh).material;
          if (mat instanceof THREE.MeshStandardMaterial && !flashMaterials.includes(mat)) {
            flashMaterials.push(mat);
          }
        }
      });
    };

    const mountNormalizedInNode = (node: THREE.Group, key: string, targetH: number, yCenter: number, zOff = 0) => {
      const m = this.cloneGlbWithMat(key);
      if (!m) return false;
      m.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(m);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const sc = targetH / Math.max(size.y, 0.001);
      m.scale.setScalar(sc);
      m.position.set(-center.x * sc, yCenter - center.y * sc, zOff - center.z * sc);
      node.add(m);
      collectFlashMats(m);
      return true;
    };

    if (variant === 'player') {
      const pack = this.cloneGlbWithMat('gear_backpack');
      if (pack) {
        pack.position.set(0, hasRealDuck ? 0.26 : 0.26, -0.32);
        torsoGroup.add(pack);
      } else {
        const boxPack = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.38, 0.2),
          new THREE.MeshStandardMaterial({ color: 0x3b4d44, roughness: 0.78 })
        );
        boxPack.position.set(0, 0.26, -0.32);
        torsoGroup.add(boxPack);
      }

      const vest = this.cloneGlbWithMat('ig_armor_lv2');
      if (vest) {
        armorNode.add(vest);
        collectFlashMats(vest);
      } else {
        const vestMat = new THREE.MeshStandardMaterial({ color: 0x3f5e36, roughness: 0.72, metalness: 0.14 });
        const vm = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.34, 0.36, 12), vestMat);
        vm.position.set(0, hasRealDuck ? 0.46 : 0.24, 0.01);
        flashMaterials.push(vestMat);
        armorNode.add(vm);
      }
      armorNode.visible = false;

      const helm = this.cloneGlbWithMat('ig_helmet_lv2');
      if (helm) {
        helmetNode.add(helm);
        collectFlashMats(helm);
      } else {
        const helmMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.35 });
        const hm = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), helmMat);
        hm.position.set(0, hasRealDuck ? 0.92 : 0.19, 0.01);
        flashMaterials.push(helmMat);
        helmetNode.add(hm);
      }
      helmetNode.visible = false;
    } else if (variant === 'mara') {
      const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.32, 12), accentMat);
      jacket.position.set(0, hasRealDuck ? 0.24 : 0.23, 0);
      torsoGroup.add(jacket);
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.025, 8, 20, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 })
      );
      band.position.set(0, hasRealDuck ? 0.22 : 0.18, 0.02);
      headGroup.add(band);
    } else if (variant === 'teo') {
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.14), accentMat);
      apron.position.set(0, hasRealDuck ? 0.2 : 0.2, 0.22);
      torsoGroup.add(apron);
      const goggleMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.5 });
      for (const side of [-1, 1]) {
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), goggleMat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(side * 0.09, hasRealDuck ? 0.32 : 0.31, 0.18);
        headGroup.add(lens);
      }
    } else if (variant === 'scav') {
      if (!mountNormalizedInNode(helmetNode, 'gear_cap', 0.24, hasRealDuck ? 1.11 : 0.36, 0.04)) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.14, 12), accentMat);
        cap.position.set(0, hasRealDuck ? 1.1 : 0.36, 0.01);
        helmetNode.add(cap);
      }
    } else if (variant === 'melee') {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 8, 20), accentMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(0, hasRealDuck ? 1.02 : 0.26, 0.02);
      helmetNode.add(band);
    } else if (variant === 'merc') {
      const helm = this.cloneGlbWithMat('ig_helmet_un');
      if (helm) {
        helmetNode.add(helm);
        collectFlashMats(helm);
      }
      const vest = this.cloneGlbWithMat('ig_armor_lv2');
      if (vest) {
        armorNode.add(vest);
        collectFlashMats(vest);
      }
    } else if (variant === 'boss') {
      if (!mountNormalizedInNode(helmetNode, 'ig_helmet_boss', 0.44, hasRealDuck ? 0.98 : 0.26, 0)) {
        const helm = this.cloneGlbWithMat('gear_boss_helmet');
        if (helm) helmetNode.add(helm);
      }
      const vest = this.cloneGlbWithMat('ig_armor_lv4');
      if (vest) {
        armorNode.add(vest);
        collectFlashMats(vest);
      }
    } else if (variant === 'becario') {
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.2), accentMat);
      visor.position.set(0, hasRealDuck ? 1.04 : 0.27, 0.19);
      helmetNode.add(visor);
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.04), accentMat);
      badge.position.set(0.1, hasRealDuck ? 0.45 : 0.23, 0.31);
      armorNode.add(badge);
    } else if (variant === 'rodrigo') {
      if (!mountNormalizedInNode(helmetNode, 'ig_helmet_killa', 0.48, hasRealDuck ? 0.98 : 0.25, 0)) {
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.28, metalness: 0.65 });
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.18, 8), goldMat);
        crown.position.set(0, hasRealDuck ? 1.12 : 0.35, 0.01);
        helmetNode.add(crown);
      }
      const vest = this.cloneGlbWithMat('ig_armor_lv5') ?? this.cloneGlbWithMat('ig_armor_lv4');
      if (vest) {
        armorNode.add(vest);
        collectFlashMats(vest);
      }
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.05), accentMat);
      tie.position.set(0, hasRealDuck ? 0.44 : 0.24, 0.36);
      armorNode.add(tie);
    } else if (variant === 'storm_guard') {
      const helm = this.cloneGlbWithMat('ig_helmet_storm');
      if (helm) {
        helmetNode.add(helm);
        collectFlashMats(helm);
      }
      const vest = this.cloneGlbWithMat('ig_armor_storm') ?? this.cloneGlbWithMat('ig_armor_lv4');
      if (vest) {
        armorNode.add(vest);
        collectFlashMats(vest);
      }
    } else if (variant === 'koko_boss') {
      const helm = this.cloneGlbWithMat('ig_helmet_storm');
      if (helm) {
        helm.traverse((c) => {
          if ((c as THREE.Mesh).isMesh && (c as THREE.Mesh).material instanceof THREE.MeshStandardMaterial) {
            const m = ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();
            m.color.lerp(new THREE.Color(0xc084fc), 0.45);
            (c as THREE.Mesh).material = m;
          }
        });
        helmetNode.add(helm);
        collectFlashMats(helm);
      }
      const vest = this.cloneGlbWithMat('ig_armor_storm') ?? this.cloneGlbWithMat('ig_armor_lv5');
      if (vest) {
        armorNode.add(vest);
        collectFlashMats(vest);
      }
    }

    group.scale.setScalar(cfg.scale);
    return {
      group,
      flashMaterials,
      helmetNode,
      armorNode,
      rig: { hipsPivot, torsoGroup, headGroup, leftWing, rightWing, leftFoot, rightFoot, tailGroup },
    };
  }

  /**
   * Builds dynamic equipped body armor or helmet visual matching the armor item's tier ID.
   */
  public buildEquipmentVisual(slot: 'body' | 'head', armorId: number): THREE.Object3D | null {
    if (slot === 'body') {
      const key =
        armorId === 885
          ? 'ig_armor_storm'
          : armorId === 35
            ? 'ig_armor_lv5'
            : armorId === 34
              ? 'ig_armor_lv4'
              : 'ig_armor_lv2';
      const mesh =
        this.cloneGlbWithMat(key) ??
        (key === 'ig_armor_storm' ? this.cloneGlbWithMat('ig_armor_lv5') : null) ??
        this.cloneGlbWithMat('ig_armor_lv2');
      if (mesh) return mesh;
      const color = armorId === 885 ? 0x7c3aed : armorId === 35 ? 0x1e293b : armorId === 34 ? 0x0f766e : 0x3f5e36;
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.33, 0.34, 0.36, 12),
        new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.2 })
      );
      m.position.set(0, 0.46, 0.01);
      return m;
    }
    const key =
      armorId === 859
        ? 'ig_helmet_storm'
        : armorId === 1147
          ? 'ig_helmet_killa'
          : armorId === 1146
            ? 'ig_helmet_un'
            : 'ig_helmet_lv2';
    if (key === 'ig_helmet_killa' && this.glbCache.has('ig_helmet_killa')) {
      const killa = this.cloneGlbWithMat('ig_helmet_killa');
      if (killa) {
        const box = new THREE.Box3().setFromObject(killa);
        const size = box.getSize(new THREE.Vector3());
        const scale = 0.46 / Math.max(0.001, size.y);
        killa.scale.multiplyScalar(scale);
        const sb = new THREE.Box3().setFromObject(killa);
        const c = sb.getCenter(new THREE.Vector3());
        killa.position.set(-c.x, 0.98 - c.y, -c.z);
        return killa;
      }
    }
    const mesh =
      this.cloneGlbWithMat(key) ??
      (key === 'ig_helmet_storm' ? this.cloneGlbWithMat('ig_helmet_un') : null) ??
      this.cloneGlbWithMat('ig_helmet_lv2');
    if (mesh) return mesh;
    const color = armorId === 859 ? 0x7c3aed : armorId === 1147 ? 0xfacc15 : armorId === 1146 ? 0x38bdf8 : 0x334155;
    const hm = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.35 })
    );
    hm.position.set(0, 0.92, 0.01);
    return hm;
  }

  /**
   * Instantiates real GLB props/weapons (or procedural fallback) normalized to targetHeight.
   */
  public instantiateNormalized(
    key: ModelKey,
    targetHeight: number,
    options?: {
      groundY?: boolean;
      centerXZ?: boolean;
      rotateY?: number;
      tintHex?: number;
      tintMix?: number;
      freezeStatic?: boolean;
      castShadow?: boolean;
      receiveShadow?: boolean;
    }
  ): THREE.Group {
    const raw = this.cloneGlbWithMat(key) ?? this.createProceduralModel(key);
    const wrapper = new THREE.Group();
    const tintColor = options?.tintHex !== undefined ? new THREE.Color(options.tintHex) : null;
    const tintMix = options?.tintMix ?? 0.35;

    raw.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = options?.castShadow ?? true;
        mesh.receiveShadow = options?.receiveShadow ?? true;
        if (tintColor && mesh.material instanceof THREE.MeshStandardMaterial) {
          const cloned = mesh.material.clone();
          cloned.color.lerp(tintColor, tintMix);
          mesh.material = cloned;
        }
      }
    });

    raw.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(raw);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.y, 0.001);
    const scale = targetHeight / maxDim;
    raw.scale.setScalar(scale);

    if (options?.centerXZ !== false) {
      raw.position.x = -center.x * scale;
      raw.position.z = -center.z * scale;
    }
    if (options?.groundY !== false) {
      raw.position.y = -box.min.y * scale;
    } else {
      raw.position.y = -center.y * scale;
    }

    if (options?.rotateY) {
      const rotPivot = new THREE.Group();
      rotPivot.rotation.y = options.rotateY;
      rotPivot.add(raw);
      wrapper.add(rotPivot);
    } else {
      wrapper.add(raw);
    }

    if (options?.freezeStatic) {
      wrapper.traverse((o) => {
        o.updateMatrix();
        o.matrixAutoUpdate = false;
      });
    }

    return wrapper;
  }

  private createProceduralModel(key: ModelKey): THREE.Group {
    const g = new THREE.Group();
    const metalDark = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 });
    const metalLight = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.38, metalness: 0.55 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.78, metalness: 0.06 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x9a4a2a, roughness: 0.72, metalness: 0.35 });
    const accentAmber = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.25 });

    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };

    switch (key) {
      case 'gun_glick':
        add(new THREE.BoxGeometry(0.14, 0.18, 0.65), metalDark, 0, 0.14, 0.1);
        add(new THREE.BoxGeometry(0.12, 0.26, 0.16), woodMat, 0, -0.04, -0.1);
        break;
      case 'gun_ak47':
        add(new THREE.BoxGeometry(0.14, 0.18, 1.1), metalDark, 0, 0.12, 0.15);
        add(new THREE.BoxGeometry(0.12, 0.16, 0.4), woodMat, 0, 0.1, -0.46);
        add(new THREE.BoxGeometry(0.1, 0.36, 0.18), rustMat, 0, -0.1, 0.2);
        break;
      case 'gun_mp155':
        add(new THREE.BoxGeometry(0.16, 0.18, 0.95), metalDark, 0, 0.1, 0.15);
        add(new THREE.BoxGeometry(0.18, 0.14, 0.34), woodMat, 0, 0.04, 0.36);
        break;
      case 'gun_m14':
        add(new THREE.BoxGeometry(0.14, 0.18, 1.35), metalDark, 0, 0.12, 0.22);
        add(new THREE.BoxGeometry(0.11, 0.28, 0.16), metalLight, 0, -0.06, 0.18);
        break;
      case 'gun_rotomartillo':
        add(new THREE.BoxGeometry(0.17, 0.22, 0.88), accentAmber, 0, 0.12, 0.1);
        add(new THREE.BoxGeometry(0.12, 0.24, 0.15), metalDark, 0, -0.08, 0.12);
        break;
      case 'gun_aug':
        add(new THREE.BoxGeometry(0.15, 0.2, 1.0), new THREE.MeshStandardMaterial({ color: 0x3f6212 }), 0, 0.12, 0.1);
        break;
      case 'gun_sv98':
        add(new THREE.BoxGeometry(0.14, 0.18, 1.45), new THREE.MeshStandardMaterial({ color: 0x15803d }), 0, 0.12, 0.22);
        break;
      case 'prop_knife':
        add(new THREE.BoxGeometry(0.05, 0.07, 0.22), woodMat, 0, 0, -0.12);
        add(new THREE.BoxGeometry(0.03, 0.09, 0.42), metalLight, 0, 0.01, 0.2);
        break;
      case 'prop_grenade':
        add(new THREE.SphereGeometry(0.24, 10, 10), new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.55 }), 0, 0.24, 0);
        break;
      case 'loot_chest':
        add(new THREE.BoxGeometry(1.2, 0.68, 0.72), new THREE.MeshStandardMaterial({ color: 0x3e5238, roughness: 0.72 }), 0, 0.34, 0);
        add(new THREE.BoxGeometry(1.24, 0.14, 0.76), accentAmber, 0, 0.68, 0);
        break;
      case 'loot_bluebox':
        add(new THREE.BoxGeometry(0.95, 0.72, 0.68), new THREE.MeshStandardMaterial({ color: 0x255778, roughness: 0.55 }), 0, 0.36, 0);
        break;
      case 'loot_medbox':
        add(new THREE.BoxGeometry(0.75, 0.42, 0.52), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48 }), 0, 0.21, 0);
        break;
      case 'loot_bossbox':
        add(new THREE.BoxGeometry(1.3, 0.78, 0.84), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 }), 0, 0.39, 0);
        add(new THREE.BoxGeometry(1.34, 0.14, 0.88), accentAmber, 0, 0.76, 0);
        break;
      case 'loot_archive':
        add(new THREE.BoxGeometry(0.9, 1.35, 0.7), new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.55, metalness: 0.35 }), 0, 0.675, 0);
        add(new THREE.BoxGeometry(0.76, 0.24, 0.06), accentAmber, 0, 1.05, 0.36);
        add(new THREE.BoxGeometry(0.76, 0.24, 0.06), metalLight, 0, 0.68, 0.36);
        add(new THREE.BoxGeometry(0.76, 0.24, 0.06), metalLight, 0, 0.32, 0.36);
        break;
      case 'loot_bag':
        add(new THREE.DodecahedronGeometry(0.38, 0), new THREE.MeshStandardMaterial({ color: 0x7c5b3b, roughness: 0.85 }), 0, 0.34, 0);
        break;
      case 'prop_radio':
        add(new THREE.BoxGeometry(0.62, 0.36, 0.34), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.45 }), 0, 0.18, 0);
        add(new THREE.BoxGeometry(0.42, 0.14, 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 0.85) }), 0, 0.22, 0.175);
        add(new THREE.CylinderGeometry(0.015, 0.02, 0.75, 6), metalLight, -0.22, 0.68, -0.06);
        break;
      case 'prop_buoy': {
        const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42, metalness: 0.15 });
        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
        add(new THREE.CylinderGeometry(0.32, 0.46, 0.65, 14), orangeMat, 0, 0.325, 0);
        add(new THREE.CylinderGeometry(0.35, 0.38, 0.16, 14), whiteMat, 0, 0.48, 0);
        add(new THREE.CylinderGeometry(0.06, 0.06, 0.72, 8), metalDark, 0, 0.96, 0);
        add(new THREE.SphereGeometry(0.12, 10, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.3, 0.2) }), 0, 1.36, 0);
        break;
      }
      case 'prop_beacon':
        add(new THREE.CylinderGeometry(0.38, 0.48, 0.28, 12), metalDark, 0, 0.14, 0);
        add(new THREE.CylinderGeometry(0.08, 0.11, 2.1, 10), metalLight, 0, 1.15, 0);
        add(new THREE.BoxGeometry(0.42, 0.28, 0.28), new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 }), 0, 1.1, 0.12);
        add(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.4, 0.25) }), 0, 2.32, 0);
        break;
      case 'prop_oil_barrel':
        add(new THREE.CylinderGeometry(0.38, 0.38, 1.15, 16), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.38 }), 0, 0.575, 0);
        break;
      case 'prop_coffee_machine':
        add(new THREE.BoxGeometry(0.76, 0.92, 0.62), metalDark, 0, 0.46, 0);
        add(new THREE.CylinderGeometry(0.18, 0.2, 0.34, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.4, 0.9) }), 0, 0.48, 0.24);
        add(new THREE.BoxGeometry(0.64, 0.16, 0.1), accentAmber, 0, 0.84, 0.27);
        break;
      case 'prop_stamp_desk':
        add(new THREE.BoxGeometry(1.6, 0.9, 0.95), woodMat, 0, 0.45, 0);
        add(new THREE.CylinderGeometry(0.16, 0.2, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }), 0, 1.06, 0.1);
        break;
      case 'prop_laser_post':
        add(new THREE.CylinderGeometry(0.16, 0.22, 2.35, 10), metalDark, 0, 1.175, 0);
        add(new THREE.CylinderGeometry(0.2, 0.2, 0.22, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.3, 0.3) }), 0, 2.15, 0);
        break;
      case 'prop_corsa_car': {
        const redCoat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.45, metalness: 0.32 });
        add(new THREE.BoxGeometry(2.15, 0.68, 4.15), redCoat, 0, 0.54, 0);
        add(new THREE.BoxGeometry(1.85, 0.58, 2.05), redCoat, 0, 1.12, -0.2);
        break;
      }
      case 'prop_server_rack':
      case 'prop_printer':
      case 'prop_med_station':
      case 'prop_teleporter':
        add(new THREE.BoxGeometry(1.15, 2.1, 0.85), metalDark, 0, 1.05, 0);
        add(new THREE.BoxGeometry(0.85, 0.18, 0.06), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.7, 2.5) }), 0, 1.35, 0.43);
        break;
      case 'prop_jlab_wall':
      case 'prop_jlab_door':
      case 'prop_metalwall':
        add(new THREE.BoxGeometry(3.4, 2.8, 0.42), metalDark, 0, 1.4, 0);
        break;
      case 'prop_bitcoin':
      case 'prop_gpu':
      case 'prop_keycard':
        add(new THREE.BoxGeometry(0.45, 0.25, 0.3), accentAmber, 0, 0.25, 0);
        break;
      default:
        add(new THREE.BoxGeometry(1.1, 1.0, 1.1), woodMat, 0, 0.5, 0);
        break;
    }

    return g;
  }
}
