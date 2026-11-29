import type { RaidPostcardData } from '../game/types';

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * Idea 30: Local Extraction Postcard rendered on a 960x540 canvas.
 * Shows route polyline, time, sector name, titles, and a radio quote — exportable as PNG.
 */
export function renderExtractionPostcard(canvas: HTMLCanvasElement, data: RaidPostcardData): void {
  const w = 960;
  const h = 540;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Vintage harbor postcard background
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0c1824');
  grad.addColorStop(0.55, '#132433');
  grad.addColorStop(1, '#1d2d34');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper frame border
  ctx.strokeStyle = 'rgba(248, 224, 168, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Left side: Tactical route map card
  const mapX = 48;
  const mapY = 56;
  const mapSize = 372;
  ctx.fillStyle = '#09141d';
  ctx.fillRect(mapX, mapY, mapSize, mapSize);
  ctx.strokeStyle = '#335066';
  ctx.lineWidth = 2;
  ctx.strokeRect(mapX, mapY, mapSize, mapSize);

  // Grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const gx = mapX + (mapSize / 6) * i;
    const gy = mapY + (mapSize / 6) * i;
    ctx.beginPath();
    ctx.moveTo(gx, mapY);
    ctx.lineTo(gx, mapY + mapSize);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mapX, gy);
    ctx.lineTo(mapX + mapSize, gy);
    ctx.stroke();
  }

  // Draw route polyline
  const half = Math.max(20, data.arenaHalfSize || 44);
  const toMx = (wx: number) => mapX + ((wx + half) / (half * 2)) * mapSize;
  const toMy = (wz: number) => mapY + ((wz + half) / (half * 2)) * mapSize;

  if (data.routePoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    data.routePoints.forEach(([px, pz], idx) => {
      const mx = Math.max(mapX + 6, Math.min(mapX + mapSize - 6, toMx(px)));
      const my = Math.max(mapY + 6, Math.min(mapY + mapSize - 6, toMy(pz)));
      if (idx === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.stroke();

    // Start marker
    const [sx, sz] = data.routePoints[0];
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(toMx(sx), toMy(sz), 6, 0, Math.PI * 2);
    ctx.fill();

    // End marker
    const [ex, ez] = data.routePoints[data.routePoints.length - 1];
    ctx.fillStyle = data.outcome === 'extracted' ? '#4ade80' : '#f87171';
    ctx.beginPath();
    ctx.arc(toMx(ex), toMy(ez), 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#64748b';
    ctx.font = '14px ui-monospace, monospace';
    ctx.fillText('Sin trazado registrado', mapX + 95, mapY + mapSize / 2);
  }

  // Legend below map
  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('● Inicio   ● Salida   — Recorrido de Nueve', mapX + 12, mapY + mapSize + 28);

  // Right side: Postcard Stamp, Sector Title, Time, Titles & Quote
  const rx = 452;
  const rw = w - rx - 48;

  // Stamp box top-right
  const stampX = w - 168;
  const stampY = 52;
  ctx.strokeStyle = data.outcome === 'extracted' ? '#4ade80' : '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(stampX, stampY, 118, 66);
  ctx.fillStyle = data.outcome === 'extracted' ? '#4ade80' : '#f59e0b';
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillText('PUERTO JUNCO', stampX + 11, stampY + 24);
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.fillText(data.outcome === 'extracted' ? 'EXTRAÍDO' : 'INFORME', stampX + 14, stampY + 48);

  // Brand tag
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText('POSTAL DE EXTRACCIÓN · MAREA DE CHATARRA', rx, 72);

  // Sector name
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText(data.sectorName, rx, 118, rw - 130);

  // Date & Ruleset
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`${data.dateLabel} · ${data.rulesetLabel}`, rx, 146, rw);

  // Big duration readout
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(rx, 168, rw, 74);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rx, 168, rw, 74);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillText('TIEMPO DE INCURSIÓN', rx + 18, 192);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 34px ui-monospace, monospace';
  ctx.fillText(formatDuration(data.durationSec), rx + 18, 229);

  // Playstyle titles badges
  let ty = 272;
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillText('TÍTULOS OBTENIDOS', rx, ty);
  ty += 14;
  for (const title of data.titles.slice(0, 3)) {
    ctx.fillStyle = 'rgba(30, 58, 76, 0.85)';
    ctx.fillRect(rx, ty, rw, 40);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`★ ${title.label}`, rx + 12, ty + 18);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(title.reason, rx + 12, ty + 34, rw - 24);
    ty += 46;
  }

  // Radio quote footer
  const qy = 434;
  ctx.strokeStyle = 'rgba(248, 224, 168, 0.3)';
  ctx.beginPath();
  ctx.moveTo(rx, qy);
  ctx.lineTo(rx + rw, qy);
  ctx.stroke();

  ctx.fillStyle = '#fde68a';
  ctx.font = 'italic 15px Georgia, serif';
  const words = `«${data.quote}»`.split(' ');
  let line = '';
  let ly = qy + 26;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > rw) {
      ctx.fillText(line, rx, ly);
      line = word;
      ly += 21;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, rx, ly);
}

export function exportPostcardPng(canvas: HTMLCanvasElement, sectorId: string): void {
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `postal-${sectorId}-${new Date().toISOString().slice(0, 10)}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
