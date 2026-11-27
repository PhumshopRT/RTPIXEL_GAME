import { spawnSync } from 'node:child_process';
import process from 'node:process';

const env = {
  ...process.env,
  GITHUB_ACTIONS: 'true',
  GITHUB_REPOSITORY: 'masterphum07-web/RTPIXEL_GAME',
  VITE_TEST_HOOKS: '0',
};

const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';
const npx = isWin ? 'npx.cmd' : 'npx';

const build = spawnSync(npm, ['run', 'build'], { stdio: 'inherit', env, shell: isWin });
if (build.status !== 0) process.exit(build.status ?? 1);

const publish = spawnSync(npx, ['gh-pages', '-d', 'dist', '-b', 'gh-pages'], {
  stdio: 'inherit',
  env,
  shell: isWin,
});
process.exit(publish.status ?? 1);
