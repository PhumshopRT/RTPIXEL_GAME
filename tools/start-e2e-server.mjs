import { spawn, spawnSync } from 'node:child_process';
import process from 'node:process';

const env = { ...process.env, VITE_TEST_HOOKS: '1' };
const isWin = process.platform === 'win32';
const npx = isWin ? 'npx.cmd' : 'npx';

const build = spawnSync(npx, ['vite', 'build'], { stdio: 'inherit', env, shell: isWin });
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

const server = spawn(npx, ['vite', 'preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort'], {
  stdio: 'inherit',
  env,
  shell: isWin,
});

const shutdown = () => {
  server.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
server.on('exit', (code) => process.exit(code ?? 0));
