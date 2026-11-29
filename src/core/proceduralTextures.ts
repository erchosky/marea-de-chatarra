import * as THREE from 'three';

export type TextureKey =
  | 'grass_c'
  | 'asphalt_c'
  | 'concrete_c'
  | 'wall_c'
  | 'metal_c'
  | 'sandbag_c'
  | 'dirt_c'
  | 'decal_heli'
  | 'decal_crack';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTex(canvas: HTMLCanvasElement, repeat = true, anisotropy = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates original procedural textures for «Marea de Chatarra» (Puerto Junco flooded docklands).
 * Zero external image dependencies; runs in milliseconds.
 */
export function buildProceduralTexture(key: TextureKey, anisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  if (key === 'concrete_c') {
    const rand = seededRand(101);
    ctx.fillStyle = '#6c7675';
    ctx.fillRect(0, 0, size, size);
    // Wet concrete slabs & seams
    for (let i = 0; i < 650; i++) {
      const shade = 92 + Math.floor(rand() * 34);
      ctx.fillStyle = `rgba(${shade}, ${shade + 5}, ${shade + 4}, 0.24)`;
      ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 14, 3 + rand() * 14);
    }
    ctx.strokeStyle = 'rgba(20, 28, 30, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    ctx.beginPath();
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
    return finalizeTex(canvas, true, anisotropy);
  }

  if (key === 'asphalt_c') {
    const rand = seededRand(202);
    ctx.fillStyle = '#384147';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1200; i++) {
      const v = 42 + Math.floor(rand() * 38);
      ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 8}, 0.32)`;
      ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 4, 2 + rand() * 4);
    }
    // Subtle damp puddles
    for (let i = 0; i < 6; i++) {
      const g = ctx.createRadialGradient(
        rand() * size,
        rand() * size,
        4,
        rand() * size,
        rand() * size,
        44
      );
      g.addColorStop(0, 'rgba(18, 28, 34, 0.32)');
      g.addColorStop(1, 'rgba(18, 28, 34, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
    return finalizeTex(canvas, true, anisotropy);
  }

  if (key === 'grass_c') {
    const rand = seededRand(303);
    // Coastal marsh & damp moss ground of Puerto Junco
    ctx.fillStyle = '#3e5246';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const g = 72 + Math.floor(rand() * 38);
      const r = 52 + Math.floor(rand() * 26);
      const b = 55 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.34)`;
      ctx.fillRect(rand() * size, rand() * size, 4 + rand() * 10, 4 + rand() * 10);
    }
    // Salt / sand flecks
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = 'rgba(186, 198, 184, 0.14)';
      ctx.fillRect(rand() * size, rand() * size, 2, 2);
    }
    return finalizeTex(canvas, true, anisotropy);
  }

  if (key === 'dirt_c') {
    const rand = seededRand(404);
    ctx.fillStyle = '#5a4e42';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const r = 74 + Math.floor(rand() * 35);
      const g = 62 + Math.floor(rand() * 30);
      const b = 48 + Math.floor(rand() * 24);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.32)`;
      ctx.fillRect(rand() * size, rand() * size, 3 + rand() * 9, 3 + rand() * 9);
    }
    return finalizeTex(canvas, true, anisotropy);
  }

  if (key === 'wall_c') {
    const rand = seededRand(505);
    ctx.fillStyle = '#5c6668';
    ctx.fillRect(0, 0, size, size);
    // Industrial salt-stained concrete blocks
    const rowH = 32;
    for (let y = 0; y < size; y += rowH) {
      const offset = (y / rowH) % 2 === 0 ? 0 : 32;
      for (let x = -32; x < size; x += 64) {
        const shade = 80 + Math.floor(rand() * 28);
        ctx.fillStyle = `rgb(${shade}, ${shade + 6}, ${shade + 8})`;
        ctx.fillRect(x + offset + 1, y + 1, 62, rowH - 2);
      }
    }
    // Salt water tide mark near bottom
    const tide = ctx.createLinearGradient(0, size * 0.65, 0, size);
    tide.addColorStop(0, 'rgba(210, 224, 226, 0)');
    tide.addColorStop(0.5, 'rgba(210, 224, 226, 0.16)');
    tide.addColorStop(1, 'rgba(30, 44, 42, 0.38)');
    ctx.fillStyle = tide;
    ctx.fillRect(0, size * 0.65, size, size * 0.35);
    return finalizeTex(canvas, true, anisotropy);
  }

  if (key === 'metal_c') {
    const rand = seededRand(606);
    ctx.fillStyle = '#6f7c82';
    ctx.fillRect(0, 0, size, size);
    // Corrugated cargo container ribs
    for (let x = 0; x < size; x += 16) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(x, 0, 5, size);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(x + 9, 0, 5, size);
    }
    // Rust patches
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(146, 72, 34, ${0.12 + rand() * 0.2})`;
      ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 26, 6 + rand() * 20);
    }
    return finalizeTex(canvas, true, anisotropy);
  }

  if (key === 'sandbag_c') {
    const rand = seededRand(707);
    ctx.fillStyle = '#8b7e66';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 32) {
      const off = (y / 32) % 2 === 0 ? 0 : 28;
      for (let x = -28; x < size; x += 56) {
        const s = 122 + Math.floor(rand() * 28);
        ctx.fillStyle = `rgb(${s}, ${s - 12}, ${s - 30})`;
        ctx.beginPath();
        ctx.roundRect(x + off + 2, y + 3, 52, 26, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(35, 28, 18, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    return finalizeTex(canvas, true, anisotropy);
  }

  if (key === 'decal_heli') {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 102, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.9)';
    ctx.lineWidth = 6;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 84, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 72px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXT', size / 2, size / 2 + 4);
    return finalizeTex(canvas, false, anisotropy);
  }

  // decal_crack
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(12, 16, 18, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(40, 128);
  ctx.lineTo(95, 118);
  ctx.lineTo(132, 146);
  ctx.lineTo(192, 122);
  ctx.lineTo(222, 134);
  ctx.moveTo(132, 146);
  ctx.lineTo(148, 202);
  ctx.moveTo(95, 118);
  ctx.lineTo(78, 72);
  ctx.stroke();
  return finalizeTex(canvas, false, anisotropy);
}
