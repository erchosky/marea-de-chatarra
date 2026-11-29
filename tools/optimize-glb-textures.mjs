#!/usr/bin/env node
/**
 * Recompresses the textures embedded in .glb models (no npm dependencies; uses macOS `sips`).
 *
 *  - Opaque textures (everything not used as base colour by an alphaMode BLEND/MASK material)
 *    are re-encoded as JPEG (core glTF, no extension needed). Normal maps get a higher quality.
 *  - Textures that need alpha stay PNG.
 *  - Optional resolution cap per model (small props/guns are a few dozen pixels on screen in the
 *    top-down camera; 1024² textures there only cost download, decode time and VRAM).
 *  - A texture is only replaced when the new encoding is actually smaller.
 *
 * Usage:
 *   node tools/optimize-glb-textures.mjs <inputDir> <outputDir> [--dry]
 * Keep the originals: run it from a pristine copy (e.g. asset-originals/models) into public/assets/models.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [inDir, outDir, ...flags] = process.argv.slice(2);
if (!inDir || !outDir) {
  console.error('Usage: node tools/optimize-glb-textures.mjs <inputDir> <outputDir> [--dry]');
  process.exit(1);
}
const dry = flags.includes('--dry');

/** Large scenery keeps 1024 px; everything else is capped at 512 px. */
function capFor(file) {
  if (/^(map_|bunker_)/.test(file) || file === 'prop_med_station.glb') return 1024;
  return 512;
}

const JPEG_QUALITY = 84;
const JPEG_QUALITY_NORMAL = 92;

function pngDims(buf) {
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}
function jpegDims(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc2) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  return [0, 0];
}

function readGlb(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`);
  const jsonLen = b.readUInt32LE(12);
  const json = JSON.parse(b.subarray(20, 20 + jsonLen).toString('utf8'));
  const binHeader = 20 + jsonLen;
  const bin = binHeader < b.length ? b.subarray(binHeader + 8, binHeader + 8 + b.readUInt32LE(binHeader)) : Buffer.alloc(0);
  return { json, bin, size: b.length };
}

function writeGlb(file, json, bin) {
  const pad4 = (n) => (4 - (n % 4)) % 4;
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(pad4(jsonBuf.length), 0x20)]);
  const binBuf = Buffer.concat([bin, Buffer.alloc(pad4(bin.length), 0)]);
  const total = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binBuf.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([header, jh, jsonBuf, bh, binBuf]));
  return total;
}

/** Image indices that must keep an alpha channel, and the ones used as normal maps. */
function classifyImages(json) {
  const alphaImages = new Set();
  const normalImages = new Set();
  const texSource = (ti) => json.textures?.[ti]?.source;
  for (const m of json.materials ?? []) {
    const bc = m.pbrMetallicRoughness?.baseColorTexture?.index;
    if (bc !== undefined && (m.alphaMode === 'BLEND' || m.alphaMode === 'MASK')) alphaImages.add(texSource(bc));
    if (m.normalTexture?.index !== undefined) normalImages.add(texSource(m.normalTexture.index));
  }
  return { alphaImages, normalImages };
}

function sips(args) {
  execFileSync('sips', args, { stdio: 'ignore' });
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'glbtex-'));
if (!dry) fs.mkdirSync(outDir, { recursive: true });

let totalIn = 0;
let totalOut = 0;
for (const file of fs.readdirSync(inDir).filter((f) => f.endsWith('.glb')).sort()) {
  const src = path.join(inDir, file);
  const { json, bin, size } = readGlb(src);
  totalIn += size;
  const cap = capFor(file);
  const { alphaImages, normalImages } = classifyImages(json);
  const replacement = new Map(); // bufferView index -> { data, mime }

  (json.images ?? []).forEach((img, idx) => {
    if (img.bufferView === undefined) return;
    const bv = json.bufferViews[img.bufferView];
    const data = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    const isPng = img.mimeType === 'image/png';
    const [w, h] = isPng ? pngDims(data) : jpegDims(data);
    const needsResize = Math.max(w, h) > cap;
    const keepAlpha = alphaImages.has(idx);
    if (!isPng && !needsResize) return; // already JPEG at an acceptable size

    const inPath = path.join(tmp, `in_${idx}${isPng ? '.png' : '.jpg'}`);
    fs.writeFileSync(inPath, data);
    const outExt = keepAlpha ? '.png' : '.jpg';
    const outPath = path.join(tmp, `out_${idx}${outExt}`);
    const args = [];
    if (keepAlpha) args.push('-s', 'format', 'png');
    else args.push('-s', 'format', 'jpeg', '-s', 'formatOptions', String(normalImages.has(idx) ? JPEG_QUALITY_NORMAL : JPEG_QUALITY));
    if (needsResize) args.push('-Z', String(cap));
    sips([...args, inPath, '--out', outPath]);
    const out = fs.readFileSync(outPath);
    if (out.length < data.length) {
      replacement.set(img.bufferView, { data: out, mime: keepAlpha ? 'image/png' : 'image/jpeg', imgIdx: idx });
    }
  });

  // Repack the binary buffer with the new image payloads (4-byte aligned views).
  const parts = [];
  let offset = 0;
  json.bufferViews.forEach((bv, i) => {
    if ((bv.buffer ?? 0) !== 0) return;
    const rep = replacement.get(i);
    const data = rep ? rep.data : bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
    const pad = (4 - (offset % 4)) % 4;
    if (pad) {
      parts.push(Buffer.alloc(pad));
      offset += pad;
    }
    bv.byteOffset = offset;
    bv.byteLength = data.length;
    parts.push(data);
    offset += data.length;
  });
  for (const rep of replacement.values()) json.images[rep.imgIdx].mimeType = rep.mime;
  const newBin = Buffer.concat(parts);
  if (json.buffers?.[0]) json.buffers[0].byteLength = newBin.length;

  let outSize = size;
  if (!dry) outSize = writeGlb(path.join(outDir, file), json, newBin);
  else outSize = 12 + 8 + Buffer.byteLength(JSON.stringify(json)) + 8 + newBin.length;
  totalOut += outSize;
  console.log(`${file.padEnd(28)} ${(size / 1024).toFixed(0).padStart(6)} KB -> ${(outSize / 1024).toFixed(0).padStart(6)} KB  (${replacement.size} tex)`);
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`TOTAL ${(totalIn / 1048576).toFixed(1)} MB -> ${(totalOut / 1048576).toFixed(1)} MB${dry ? ' (dry run)' : ''}`);
