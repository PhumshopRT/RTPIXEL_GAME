import { defineConfig, type Plugin } from 'vite';
import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';

const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];
const base = process.env.GITHUB_ACTIONS === 'true' && repo ? `/${repo}/` : '/';

async function listFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) =>
      entry.isDirectory() ? listFiles(resolve(directory, entry.name)) : [resolve(directory, entry.name)],
    ),
  );
  return nested.flat();
}

const offlinePrecache: Plugin = {
  name: 'offline-precache',
  apply: 'build',
  async writeBundle() {
    const output = resolve('dist');
    const files = (await listFiles(output)).filter((file) => !file.endsWith(`${sep}sw.js`));
    const urls = [base, ...files.map((file) => `${base}${relative(output, file).split(sep).join('/')}`)];
    const sw = resolve(output, 'sw.js');
    const source = await readFile(sw, 'utf8');
    const version = Date.now().toString(36);
    await writeFile(sw, source.replace('__PRECACHE__', JSON.stringify(urls)).replace('__CACHE_VERSION__', version));
  },
};

const devRefOverlayPlugin: Plugin = {
  name: 'dev-reference-overlay',
  configureServer(server) {
    if (process.env.VITE_TEST_HOOKS !== '1' && process.env.NODE_ENV !== 'development') return;
    server.middlewares.use('/__dev_ref', async (req, res, next) => {
      const target = req.url === '/hospital.png' ? 'docs/reference/ref-hospital.png' : req.url === '/xray.png' ? 'docs/reference/ref-xray.png' : null;
      if (!target || !existsSync(resolve(target))) return next();
      res.setHeader('Content-Type', 'image/png');
      res.end(await readFile(resolve(target)));
    });
  },
  configurePreviewServer(server) {
    if (process.env.VITE_TEST_HOOKS !== '1') return;
    server.middlewares.use('/__dev_ref', async (req, res, next) => {
      const target = req.url === '/hospital.png' ? 'docs/reference/ref-hospital.png' : req.url === '/xray.png' ? 'docs/reference/ref-xray.png' : null;
      if (!target || !existsSync(resolve(target))) return next();
      res.setHeader('Content-Type', 'image/png');
      res.end(await readFile(resolve(target)));
    });
  },
};

export default defineConfig({
  base,
  plugins: [offlinePrecache, devRefOverlayPlugin],
  build: {
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-phaser',
              test: /node_modules[\\/]phaser/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
