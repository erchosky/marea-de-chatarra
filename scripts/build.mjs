import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

function listFiles(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() || entry.isSymbolicLink())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)));
}

function publishBuild(staging, dist) {
  mkdirSync(dist, { recursive: true });
  const nextFiles = new Set(listFiles(staging));
  const oldFiles = listFiles(dist);
  const updateFile = (file) => {
    const target = join(dist, file);
    const contents = readFileSync(join(staging, file));
    if (existsSync(target) && contents.equals(readFileSync(target))) return;
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, contents);
  };

  // Preserve unchanged assets so a synced folder doesn't recreate them as numbered copies.
  // Keep the existing page usable until all assets for the new one have been written.
  for (const file of nextFiles) {
    if (file !== 'index.html') updateFile(file);
  }
  if (nextFiles.has('index.html')) updateFile('index.html');
  for (const file of oldFiles) {
    if (!nextFiles.has(file)) rmSync(join(dist, file), { force: true });
  }
}

async function buildDefaultOutput() {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const staging = mkdtempSync(join(tmpdir(), '.marea-build-'));
  try {
    await build({ root, build: { outDir: staging } });
    publishBuild(staging, join(root, 'dist'));
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

const args = process.argv.slice(2);
if (args.length) {
  const cli = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
  execFileSync(process.execPath, [cli, 'build', ...args], { stdio: 'inherit' });
} else {
  await buildDefaultOutput();
}
