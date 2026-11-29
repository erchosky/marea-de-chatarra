import * as THREE from 'three';

/**
 * Painted textures and procedural set dressing for the Andén 6 refuge.
 * Everything is built from small canvases and shared materials so the refuge gains detail
 * without new asset files or extra dynamic lights.
 */

const hasCanvas = typeof document !== 'undefined';

function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options?: { repeat?: boolean; srgb?: boolean }
): THREE.Texture | null {
  if (!hasCanvas) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (options?.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  if (options?.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = 4;
  return tex;
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const texCache = new Map<string, THREE.Texture | null>();
function cached(key: string, make: () => THREE.Texture | null): THREE.Texture | null {
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key) ?? null;
}

/** Diagonal yellow/black safety stripes, tileable horizontally. */
export function hazardTexture(): THREE.Texture | null {
  return cached('hazard', () =>
    canvasTexture(
      128,
      32,
      (ctx, w, h) => {
        ctx.fillStyle = '#d9a21f';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#1b1b19';
        for (let x = -h; x < w + h; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, h);
          ctx.lineTo(x + 16, h);
          ctx.lineTo(x + 16 + h, 0);
          ctx.lineTo(x + h, 0);
          ctx.closePath();
          ctx.fill();
        }
        // wear
        const r = seeded(7);
        ctx.globalAlpha = 0.18;
        for (let i = 0; i < 70; i++) {
          ctx.fillStyle = r() > 0.5 ? '#000' : '#6b6658';
          ctx.fillRect(r() * w, r() * h, 1 + r() * 5, 1 + r() * 2);
        }
        ctx.globalAlpha = 1;
      },
      { repeat: true }
    )
  );
}

/** Soft station marker: faint fill, crisp rim and a short outer glow. White, tinted by material colour. */
export function stationRingTexture(): THREE.Texture | null {
  return cached('ring', () =>
    canvasTexture(
      256,
      256,
      (ctx, w) => {
        const c = w / 2;
        const g = ctx.createRadialGradient(c, c, 0, c, c, c);
        g.addColorStop(0, 'rgba(255,255,255,0.05)');
        g.addColorStop(0.72, 'rgba(255,255,255,0.10)');
        g.addColorStop(0.86, 'rgba(255,255,255,0.32)');
        g.addColorStop(0.9, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.93, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.96, 'rgba(255,255,255,0.25)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, w);
        // four notches, like a painted floor stencil
        ctx.globalCompositeOperation = 'destination-out';
        ctx.translate(c, c);
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.fillRect(-5, c * 0.84, 10, c * 0.16);
        }
      },
      { srgb: false }
    )
  );
}

/** Radial soft blob used for light pools, glows and stains. */
export function softBlobTexture(): THREE.Texture | null {
  return cached('blob', () =>
    canvasTexture(
      128,
      128,
      (ctx, w) => {
        const c = w / 2;
        const g = ctx.createRadialGradient(c, c, 0, c, c, c);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, w);
      },
      { srgb: false }
    )
  );
}

/** Linear fade (opaque at v=1, clear at v=0), used as fake contact shadow along wall bases. */
export function edgeShadeTexture(): THREE.Texture | null {
  return cached('edge', () =>
    canvasTexture(
      8,
      64,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, h, 0, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.7, 'rgba(255,255,255,0.45)');
        g.addColorStop(1, 'rgba(255,255,255,1)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      { srgb: false }
    )
  );
}

/** Irregular oil / damp stain (alpha mask). */
export function stainTexture(seed: number): THREE.Texture | null {
  return cached(`stain${seed}`, () =>
    canvasTexture(
      128,
      128,
      (ctx, w) => {
        const r = seeded(seed);
        for (let i = 0; i < 14; i++) {
          const x = w * (0.3 + r() * 0.4);
          const y = w * (0.3 + r() * 0.4);
          const rad = w * (0.08 + r() * 0.22);
          const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
          g.addColorStop(0, 'rgba(255,255,255,0.35)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, w);
        }
      },
      { srgb: false }
    )
  );
}

/** Stencilled text on transparent background (for walls and floors). */
export function stencilTexture(text: string, color: string, opts?: { w?: number; h?: number; font?: string; bg?: string; worn?: boolean }): THREE.Texture | null {
  const w = opts?.w ?? 512;
  const h = opts?.h ?? 128;
  return cached(`stencil:${text}:${color}:${w}x${h}:${opts?.bg ?? ''}`, () =>
    canvasTexture(w, h, (ctx) => {
      if (opts?.bg) {
        ctx.fillStyle = opts.bg;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.fillStyle = color;
      ctx.font = opts?.font ?? `900 ${Math.floor(h * 0.72)}px "Arial Black", Impact, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + h * 0.04);
      if (opts?.worn !== false) {
        const r = seeded(text.length * 31 + 5);
        ctx.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 260; i++) {
          ctx.globalAlpha = 0.25 + r() * 0.6;
          ctx.fillRect(r() * w, r() * h, 1 + r() * 4, 1 + r() * 3);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    })
  );
}

/** Warm woven rug with border. */
export function rugTexture(): THREE.Texture | null {
  return cached('rug', () =>
    canvasTexture(256, 192, (ctx, w, h) => {
      ctx.fillStyle = '#6e2a22';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c9934a';
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.strokeStyle = '#2a3b3a';
      ctx.lineWidth = 4;
      ctx.strokeRect(22, 22, w - 44, h - 44);
      ctx.fillStyle = '#c9934a';
      for (let i = 0; i < 5; i++) {
        const cx = w / 2;
        const cy = h / 2;
        const s = 52 - i * 10;
        ctx.globalAlpha = i % 2 ? 0.55 : 0.9;
        ctx.fillStyle = i % 2 ? '#2a3b3a' : '#c9934a';
        ctx.beginPath();
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s * 1.5, cy);
        ctx.lineTo(cx, cy + s);
        ctx.lineTo(cx - s * 1.5, cy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const r = seeded(19);
      ctx.globalAlpha = 0.12;
      for (let y = 0; y < h; y += 2) {
        ctx.fillStyle = r() > 0.5 ? '#000' : '#fff';
        ctx.fillRect(0, y, w, 1);
      }
      ctx.globalAlpha = 1;
    })
  );
}

/** Shooting lane floor: dark paint, lane dividers, distance ticks and a hazard frame. */
export function laneTexture(): THREE.Texture | null {
  return cached('lane', () =>
    canvasTexture(512, 292, (ctx, w, h) => {
      ctx.fillStyle = '#2b3236';
      ctx.fillRect(0, 0, w, h);
      const r = seeded(3);
      ctx.globalAlpha = 0.16;
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = r() > 0.5 ? '#000' : '#7a858a';
        ctx.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
      }
      ctx.globalAlpha = 1;
      // lane dividers (lanes run along X)
      ctx.strokeStyle = 'rgba(226,232,240,0.55)';
      ctx.lineWidth = 3;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.moveTo(40, h / 2);
      ctx.lineTo(w - 20, h / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // distance ticks
      ctx.fillStyle = 'rgba(226,232,240,0.6)';
      ctx.font = '700 18px Arial, sans-serif';
      ctx.textAlign = 'center';
      const marks = ['5', '10', '15'];
      for (let i = 0; i < marks.length; i++) {
        const x = 150 + i * 105;
        ctx.fillRect(x - 1, 18, 3, 26);
        ctx.fillRect(x - 1, h - 44, 3, 26);
        ctx.fillText(marks[i], x, 64);
      }
      // hazard frame
      const stripe = 12;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.rect(stripe, stripe, w - stripe * 2, h - stripe * 2);
      ctx.clip('evenodd');
      ctx.fillStyle = '#d9a21f';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1b1b19';
      for (let x = -h; x < w + h; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + 12, h);
        ctx.lineTo(x + 12 + h, 0);
        ctx.lineTo(x + h, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    })
  );
}

/** Cork board with pinned notes, a map and photos. */
export function corkBoardTexture(): THREE.Texture | null {
  return cached('cork', () =>
    canvasTexture(256, 160, (ctx, w, h) => {
      ctx.fillStyle = '#8a6239';
      ctx.fillRect(0, 0, w, h);
      const r = seeded(11);
      ctx.globalAlpha = 0.3;
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = r() > 0.5 ? '#5c3f22' : '#b48a58';
        ctx.fillRect(r() * w, r() * h, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#4a3420';
      ctx.lineWidth = 10;
      ctx.strokeRect(0, 0, w, h);
      // harbour map
      ctx.fillStyle = '#d7d0b8';
      ctx.fillRect(98, 18, 110, 76);
      ctx.fillStyle = '#6b8fa3';
      ctx.fillRect(98, 66, 110, 28);
      ctx.strokeStyle = '#9b2c2c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(110, 40);
      ctx.lineTo(140, 52);
      ctx.lineTo(170, 34);
      ctx.lineTo(196, 60);
      ctx.stroke();
      // notes
      const notes = ['#f2e394', '#f5f0e1', '#cfe3d4', '#f2c6a0', '#f5f0e1'];
      const spots: [number, number, number, number][] = [
        [16, 18, 60, 48],
        [24, 82, 56, 58],
        [96, 104, 50, 40],
        [158, 104, 44, 42],
        [214, 30, 32, 92],
      ];
      spots.forEach(([x, y, nw, nh], i) => {
        ctx.save();
        ctx.translate(x + nw / 2, y + nh / 2);
        ctx.rotate((r() - 0.5) * 0.18);
        ctx.fillStyle = notes[i];
        ctx.fillRect(-nw / 2, -nh / 2, nw, nh);
        ctx.fillStyle = 'rgba(40,40,40,0.55)';
        for (let l = 0; l < 4; l++) ctx.fillRect(-nw / 2 + 5, -nh / 2 + 8 + l * 8, nw - 10 - r() * 14, 2);
        ctx.fillStyle = i % 2 ? '#c0392b' : '#2d6a8a';
        ctx.beginPath();
        ctx.arc(0, -nh / 2 + 4, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    })
  );
}

/** Corrugated steel for the blast door (vertical ribs). */
export function doorTexture(): THREE.Texture | null {
  return cached('door', () =>
    canvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#4a5452';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 32) {
        const g = ctx.createLinearGradient(0, y, 0, y + 32);
        g.addColorStop(0, '#5f6b68');
        g.addColorStop(0.5, '#3c4544');
        g.addColorStop(1, '#2b3231');
        ctx.fillStyle = g;
        ctx.fillRect(0, y, w, 30);
      }
      // rivets
      ctx.fillStyle = '#7f8b88';
      for (let y = 16; y < h; y += 32) {
        for (const x of [10, w - 10]) {
          ctx.beginPath();
          ctx.arc(x, y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // rust streaks
      const r = seeded(23);
      for (let i = 0; i < 18; i++) {
        ctx.globalAlpha = 0.18 + r() * 0.2;
        ctx.fillStyle = '#7a3b1d';
        ctx.fillRect(r() * w, r() * h * 0.6, 2 + r() * 3, 20 + r() * 70);
      }
      ctx.globalAlpha = 1;
      // painted number
      ctx.fillStyle = 'rgba(232,226,210,0.85)';
      ctx.font = '900 64px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('04', w / 2, h * 0.27);
    })
  );
}

// ─── procedural props ──────────────────────────────────────────────────────────

const matCache = new Map<string, THREE.Material>();
export function stdMat(color: number, roughness = 0.8, metalness = 0.1): THREE.MeshStandardMaterial {
  const key = `std:${color}:${roughness}:${metalness}`;
  let m = matCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    matCache.set(key, m);
  }
  return m;
}

/** Emissive-looking material that blooms (colour above 1 in linear space). */
export function glowMat(color: number, boost = 2.2): THREE.MeshBasicMaterial {
  const key = `glow:${color}:${boost}`;
  let m = matCache.get(key) as THREE.MeshBasicMaterial | undefined;
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost) });
    matCache.set(key, m);
  }
  return m;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** Flat decal plane lying on the floor. */
export function floorDecal(
  w: number,
  d: number,
  map: THREE.Texture | null,
  color: number | THREE.Color,
  opacity: number,
  y = 0.021,
  blending: THREE.Blending = THREE.NormalBlending
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color,
    map: map ?? null,
    transparent: true,
    opacity,
    depthWrite: false,
    blending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.renderOrder = 1;
  return m;
}

/** Lit floor paint (receives light and shadows), for stripes and rugs. */
export function floorPaint(w: number, d: number, map: THREE.Texture | null, color: number, y = 0.022, roughness = 0.85): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    color,
    map: map ?? null,
    roughness,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

/** Metal shelving unit stocked with boxes, jars and cans. Front faces +Z. */
export function buildShelf(width: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const frame = stdMat(0x3f4a4c, 0.55, 0.6);
  const board = stdMat(0x6b5a45, 0.85, 0.05);
  const h = 2.1;
  const d = 0.55;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(box(0.06, h, 0.06, frame, (sx * (width - 0.06)) / 2, h / 2, (sz * (d - 0.06)) / 2));
    }
  }
  const r = seeded(seed);
  const goods = [0x8b6b43, 0x6f7d5a, 0xa8562e, 0x4f6d7a, 0xc9b28a, 0x7b2f2f, 0x3e5f4a];
  for (const y of [0.18, 0.86, 1.54]) {
    g.add(box(width, 0.05, d, board, 0, y, 0));
    let x = -width / 2 + 0.08;
    while (x < width / 2 - 0.2) {
      const bw = 0.18 + r() * 0.32;
      const bh = 0.16 + r() * 0.38;
      if (r() > 0.18) {
        const color = goods[Math.floor(r() * goods.length)];
        if (r() > 0.6) {
          const can = new THREE.Mesh(new THREE.CylinderGeometry(bw * 0.35, bw * 0.35, bh, 10), stdMat(color, 0.45, 0.5));
          can.position.set(x + bw / 2, y + 0.025 + bh / 2, (r() - 0.5) * 0.15);
          can.castShadow = true;
          g.add(can);
        } else {
          g.add(box(bw * 0.92, bh, d * (0.6 + r() * 0.3), stdMat(color, 0.85, 0.03), x + bw / 2, y + 0.025 + bh / 2, (r() - 0.5) * 0.1));
        }
      }
      x += bw + 0.03;
    }
  }
  return g;
}

/** Row of lockers along an axis. Front faces +Z before rotation. */
export function buildLockers(count: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const colors = [0x3d5c55, 0x4b5f4a, 0x3d5c55, 0x5a5340, 0x3d5c55];
  const handle = stdMat(0xb8b8a8, 0.35, 0.8);
  const vent = stdMat(0x1d2524, 0.9, 0.2);
  const r = seeded(seed);
  const w = 0.62;
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * (w + 0.02);
    const body = box(w, 1.95, 0.52, stdMat(colors[i % colors.length], 0.6, 0.45), x, 0.975, 0);
    g.add(body);
    for (let v = 0; v < 3; v++) g.add(box(w * 0.55, 0.03, 0.01, vent, x, 1.7 - v * 0.07, 0.265, false));
    g.add(box(0.04, 0.16, 0.03, handle, x + w * 0.32, 1.05, 0.27, false));
    if (r() > 0.75) {
      // a sticker or tag
      g.add(box(0.16, 0.12, 0.01, stdMat(r() > 0.5 ? 0xd9a21f : 0xe8e2d2, 0.8, 0), x - 0.1, 1.35, 0.266, false));
    }
  }
  return g;
}

/** Worn three-seat sofa. Front faces +Z. */
export function buildSofa(): THREE.Group {
  const g = new THREE.Group();
  const fabric = stdMat(0x5b4a3a, 0.95, 0);
  const cushion = stdMat(0x6d5843, 0.95, 0);
  const patch = stdMat(0x3f5a52, 0.95, 0);
  g.add(box(2.2, 0.42, 0.9, fabric, 0, 0.21, 0));
  g.add(box(2.2, 0.62, 0.22, fabric, 0, 0.62, -0.34));
  g.add(box(0.2, 0.62, 0.9, fabric, -1.0, 0.42, 0));
  g.add(box(0.2, 0.62, 0.9, fabric, 1.0, 0.42, 0));
  for (const x of [-0.6, 0, 0.6]) g.add(box(0.6, 0.14, 0.62, cushion, x, 0.49, 0.06));
  g.add(box(0.3, 0.02, 0.24, patch, 0.55, 0.57, 0.1, false));
  // folded blanket
  g.add(box(0.5, 0.08, 0.4, stdMat(0x8a3b2c, 0.95, 0), -0.62, 0.6, 0.1));
  return g;
}

/** Wall-mounted caged lamp. Faces +Z. Returns the group; the bulb blooms. */
export function buildWallLamp(color = 0xffc77a): THREE.Group {
  const g = new THREE.Group();
  const metal = stdMat(0x2b3130, 0.5, 0.7);
  g.add(box(0.26, 0.34, 0.06, metal, 0, 0, 0.03, false));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), glowMat(color, 3.2));
  bulb.position.set(0, -0.02, 0.17);
  g.add(bulb);
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.26, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0x2b3130, wireframe: true }));
  cage.rotation.x = Math.PI / 2;
  cage.position.set(0, -0.02, 0.15);
  g.add(cage);
  return g;
}

/** Sagging string of warm bulbs between two points (both on the same wall). */
export function buildStringLights(points: THREE.Vector3[], sag: number, spacing: number, palette: number[]): THREE.Group {
  const g = new THREE.Group();
  const positions: THREE.Vector3[] = [];
  const wire: THREE.Vector3[] = [];
  for (let s = 0; s < points.length - 1; s++) {
    const a = points[s];
    const b = points[s + 1];
    const len = a.distanceTo(b);
    const n = Math.max(2, Math.round(len / spacing));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      wire.push(p.clone());
      if (i > 0 && i < n) positions.push(p.clone().add(new THREE.Vector3(0, -0.06, 0)));
    }
  }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicMaterial({ color: 0x1a1a18 }));
  g.add(line);

  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.055, 8, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.6, 2.6) }),
    positions.length
  );
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  positions.forEach((p, i) => {
    m.makeTranslation(p.x, p.y, p.z);
    bulbs.setMatrixAt(i, m);
    bulbs.setColorAt(i, c.setHex(palette[i % palette.length]));
  });
  bulbs.instanceMatrix.needsUpdate = true;
  if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
  g.add(bulbs);
  g.userData.bulbs = bulbs;
  return g;
}

/** Wooden pallet with a strapped load of boxes. */
export function buildPallet(seed: number): THREE.Group {
  const g = new THREE.Group();
  const wood = stdMat(0x8a6a44, 0.9, 0.02);
  for (const z of [-0.45, 0, 0.45]) g.add(box(1.2, 0.1, 0.12, wood, 0, 0.05, z));
  for (const x of [-0.5, -0.17, 0.17, 0.5]) g.add(box(0.14, 0.03, 1.05, wood, x, 0.115, 0));
  const r = seeded(seed);
  const cardboard = [0xa07b4f, 0x8e6c45, 0xb08a5a];
  for (let i = 0; i < 4; i++) {
    const bx = (i % 2 ? 0.27 : -0.27) + (r() - 0.5) * 0.05;
    const bz = (i < 2 ? -0.24 : 0.24) + (r() - 0.5) * 0.05;
    const bh = 0.38 + r() * 0.2;
    const crate = box(0.5, bh, 0.46, stdMat(cardboard[i % 3], 0.92, 0), bx, 0.13 + bh / 2, bz);
    crate.rotation.y = (r() - 0.5) * 0.12;
    g.add(crate);
  }
  if (r() > 0.4) g.add(box(0.48, 0.32, 0.44, stdMat(0x4f6d4a, 0.85, 0.1), 0, 0.13 + 0.6 + 0.16, 0));
  return g;
}

/** Floor drain grate. */
export function buildDrain(): THREE.Group {
  const g = new THREE.Group();
  const dark = stdMat(0x111515, 0.9, 0.3);
  const iron = stdMat(0x3a4140, 0.5, 0.7);
  g.add(box(0.7, 0.012, 0.7, dark, 0, 0.012, 0, false));
  for (let i = -3; i <= 3; i++) g.add(box(0.06, 0.02, 0.62, iron, i * 0.09, 0.02, 0, false));
  return g;
}

/** Wall electrical panel with conduit and a red warning lamp. Faces +Z. */
export function buildFuseBox(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.8, 1.0, 0.18, stdMat(0x5d6b66, 0.55, 0.55), 0, 0, 0.09));
  g.add(box(0.7, 0.9, 0.02, stdMat(0x6f7d78, 0.5, 0.5), 0, 0, 0.19, false));
  g.add(box(0.26, 0.1, 0.01, stdMat(0xd9a21f, 0.7, 0), 0, 0.3, 0.205, false));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), glowMat(0xff3b2f, 2.6));
  lamp.position.set(0.26, 0.38, 0.22);
  g.add(lamp);
  g.add(box(0.08, 1.6, 0.08, stdMat(0x4b5553, 0.5, 0.6), -0.25, 1.3, 0.06));
  g.userData.lamp = lamp;
  return g;
}

/** Fire extinguisher on a wall bracket. Faces +Z. */
export function buildExtinguisher(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 12), stdMat(0xb3261e, 0.4, 0.3));
  body.position.set(0, 0.25, 0.12);
  body.castShadow = true;
  g.add(body);
  g.add(box(0.1, 0.08, 0.1, stdMat(0x222222, 0.6, 0.5), 0, 0.53, 0.12));
  g.add(box(0.26, 0.38, 0.02, stdMat(0xe8e2d2, 0.8, 0), 0, 0.85, 0.01, false));
  return g;
}

/** Sandbag backstop for the shooting lane. */
export function buildSandbagWall(length: number, rows: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const r = seeded(seed);
  const tones = [0x8f8160, 0x7f7355, 0x9a8b68];
  const geo = new THREE.CapsuleGeometry(0.15, 0.38, 3, 8);
  for (let row = 0; row < rows; row++) {
    const n = Math.floor(length / 0.6);
    const offset = row % 2 ? 0.3 : 0;
    for (let i = 0; i < n; i++) {
      const bag = new THREE.Mesh(geo, stdMat(tones[Math.floor(r() * tones.length)], 0.95, 0));
      bag.rotation.z = Math.PI / 2;
      bag.rotation.y = (r() - 0.5) * 0.15;
      bag.scale.set(1, 1, 1.35);
      bag.position.set(-length / 2 + 0.3 + i * 0.6 + offset - (row % 2 ? 0.3 : 0) * 0.5, 0.14 + row * 0.24, (r() - 0.5) * 0.06);
      bag.castShadow = true;
      bag.receiveShadow = true;
      g.add(bag);
    }
  }
  return g;
}
