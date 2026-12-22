import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopDir, '..');
const isWin = process.platform === 'win32';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

function run(cmd, args, cwd, env = process.env) {
  const result = spawnSync(cmd, args, {
    cwd,
    env,
    stdio: 'inherit',
    shell: isWin,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run(process.execPath, [path.join(__dirname, 'build-icon.mjs')], desktopDir);
run(npxCmd, ['vite', 'build', '--base', './'], repoRoot, {
  ...process.env,
  VITE_DESKTOP: '1',
});
run(process.execPath, [path.join(__dirname, 'copy-app.mjs')], desktopDir);
run(
  npxCmd,
  ['electron-builder', '--config', 'electron-builder.yml', '--publish', 'never', ...process.argv.slice(2)],
  desktopDir,
);
