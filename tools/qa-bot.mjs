/* global fetch, window */
/**
 * Phase 5 Headless Endurance Random-Walk & Input Fuzz Bot.
 * Runs against local vite preview with VITE_TEST_HOOKS=1 for --duration-sec (default 180s).
 * Writes structured telemetry cleanly to test-results/qa-bot-metrics.json.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const durArg = args.find((a) => a.startsWith('--duration-sec='));
const durationSec = durArg ? Math.max(5, Number(durArg.split('=')[1]) || 180) : 180;
const port = 4179;

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // ignore
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for preview server at ${url}`);
}

async function main() {
  const isWin = process.platform === 'win32';
  const server = spawn(isWin ? 'npx.cmd' : 'npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    env: { ...process.env, VITE_TEST_HOOKS: '1' },
    shell: isWin,
    stdio: 'ignore',
  });

  const baseUrl = `http://127.0.0.1:${port}/?scene=HospitalWorldScene`;
  await waitForServer(`http://127.0.0.1:${port}/`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('requestfailed', (req) => failedRequests.push(`${req.url()}:${req.failure()?.errorText}`));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));

  const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
  const menuKeys = ['KeyB', 'KeyK', 'KeyU', 'KeyL', 'KeyM', 'KeyJ'];
  const fpsSamples = [];
  const listenerSamples = [];
  let actions = 0;
  let held = null;

  const startMs = Date.now();
  const endMs = startMs + durationSec * 1000;

  while (Date.now() < endMs) {
    const r = Math.random();
    if (r < 0.62) {
      if (held) await page.keyboard.up(held);
      held = moveKeys[Math.floor(Math.random() * moveKeys.length)];
      await page.keyboard.down(held);
    } else if (r < 0.78) {
      if (held) {
        await page.keyboard.up(held);
        held = null;
      }
      await page.keyboard.press('KeyE');
    } else if (r < 0.9) {
      if (held) {
        await page.keyboard.up(held);
        held = null;
      }
      const mk = menuKeys[Math.floor(Math.random() * menuKeys.length)];
      await page.keyboard.press(mk);
      await sleep(140);
      await page.keyboard.press('Escape');
    } else {
      // Random courtyard / lobby click walk
      const rx = 280 + Math.random() * 720;
      const ry = 240 + Math.random() * 240;
      await page.mouse.click(rx, ry);
    }
    actions++;

    const st = await page.evaluate(() => window.__RTPIXEL__?.getState());
    if (st) {
      fpsSamples.push(st.actualFps);
      listenerSamples.push(st.totalListeners);
      if (st.playerPos) {
        if (st.playerPos.x < 0 || st.playerPos.y < 0 || st.playerPos.x > 672 || st.playerPos.y > 416) {
          throw new Error(`Player escaped world bounds: ${JSON.stringify(st.playerPos)}`);
        }
      }
    }
    await sleep(220);
  }

  if (held) await page.keyboard.up(held);
  const elapsedSec = Math.round((Date.now() - startMs) / 100) / 10;
  const avgFps = fpsSamples.length ? Math.round((fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length) * 10) / 10 : 0;
  const minFps = fpsSamples.length ? Math.min(...fpsSamples) : 0;
  const maxListeners = listenerSamples.length ? Math.max(...listenerSamples) : 0;

  const summary = {
    elapsedSec,
    totalActions: actions,
    avgFps,
    minFps,
    maxListeners,
    consoleErrorCount: consoleErrors.length,
    pageErrorCount: pageErrors.length,
    failedRequestCount: failedRequests.length,
    consoleErrors,
    pageErrors,
  };

  mkdirSync('test-results', { recursive: true });
  writeFileSync('test-results/qa-bot-metrics.json', JSON.stringify(summary, null, 2));
  console.log('QA_BOT_SUMMARY', JSON.stringify(summary));

  await browser.close();
  server.kill();

  if (consoleErrors.length > 0 || pageErrors.length > 0 || failedRequests.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
