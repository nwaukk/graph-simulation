import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '..');
const distDir = path.join(repoRoot, 'dist');
const targetDir = path.join(desktopDir, 'app');

if (!fs.existsSync(distDir) || !fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error(
    `[copy-app] Could not find built web app at ${distDir}/index.html. Run "VITE_DESKTOP=1 npx vite build --base ./" first.`,
  );
  process.exit(1);
}

fs.rmSync(targetDir, { recursive: true, force: true });
fs.cpSync(distDir, targetDir, { recursive: true, force: true });
console.log(`[copy-app] Copied ${distDir} -> ${targetDir}`);
