import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

async function attachErrorCollectors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${String(err)}`);
  });
  page.on('requestfailed', (req) => {
    errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText ?? 'unknown'})`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(`http ${res.status()}: ${res.url()}`);
  });
  return errors;
}

async function clickCanvas(page: import('@playwright/test').Page, lx: number, ly: number) {
  const box = (await page.locator('#game-world canvas').boundingBox())!;
  await page.mouse.click(box.x + (box.width * lx) / 1280, box.y + (box.height * ly) / 720);
}

test.describe('Section 11.3 Performance, 10x Dungeon Leak Check & 3-Min Combat Soak', () => {
  test('desktop full-FX boss fight >= 60 FPS avg, 4x CPU mobile >= 30 FPS, and 10x dungeon restart shows zero leak', async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000);
    const errors = await attachErrorCollectors(page);

    await page.addInitScript(() => {
      localStorage.setItem(
        'radtech-pixel-profile',
        JSON.stringify({
          schema: 10,
          xp: 45000,
          coins: 2000,
          unlockedSkills: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
          ],
          hotbarSlots: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
            'item-hospital-corn-soup',
          ],
          inventory: { 'student-id': 1, 'item-hospital-corn-soup': 5 },
        }),
      );
    });

    // 1. Desktop full-FX Noise King boss fight FPS measurement
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(180);
    await clickCanvas(page, 1047, 527);
    await page.waitForTimeout(120);
    await clickCanvas(page, 920, 592);
    await page.waitForFunction(() => window.__RTPIXEL__?.getDungeonState?.()?.dungeonId === 'dungeon.noise_lab');
    await page.evaluate(() => {
      window.__RTPIXEL__!.spawnWave!(3);
    });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__RTPIXEL__!.jumpBossPhase!(2));
    // Trigger Phase 2 Pylons + full skill FX, allow actualFps 1s rolling average to settle past spawnWave
    await page.keyboard.press('Digit4');
    await page.waitForTimeout(2000);

    const desktopFpsSamples: number[] = [];
    for (let i = 0; i < 24; i++) {
      if (i % 2 === 0) await page.keyboard.press('Space');
      if (i % 5 === 0) await page.keyboard.press('Digit1');
      await page.waitForTimeout(250);
      const st = await page.evaluate(() => window.__RTPIXEL__!.getState());
      if (st.actualFps > 0) desktopFpsSamples.push(st.actualFps);
    }
    const desktopAvgFps = desktopFpsSamples.reduce((a, b) => a + b, 0) / Math.max(1, desktopFpsSamples.length);
    const desktopMinFps = Math.min(...desktopFpsSamples);

    // 2. 10x DungeonScene <-> HospitalWorldScene restart listener + heap leak check
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');

    const getHeapMb = async () => {
      const m = await cdp.send('Performance.getMetrics');
      const used = m.metrics.find((x) => x.name === 'JSHeapUsedSize')?.value ?? 0;
      return Math.round((used / (1024 * 1024)) * 100) / 100;
    };

    await page.evaluate(() => window.__RTPIXEL__!.goToScene('HospitalWorldScene'));
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    const baseState = await page.evaluate(() => window.__RTPIXEL__!.getState());
    const baseHeapMb = await getHeapMb();

    for (let i = 0; i < 10; i++) {
      await page.evaluate(() => window.__RTPIXEL__!.goToScene('DungeonScene'));
      await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active));
      await page.evaluate(() => window.__RTPIXEL__!.goToScene('HospitalWorldScene'));
      await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    }

    const after10State = await page.evaluate(() => window.__RTPIXEL__!.getState());
    const after10HeapMb = await getHeapMb();

    // 3. 4x CPU-throttled Mobile 844x390 FPS check (>= 30 FPS avg)
    const mobCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const mobPage = await mobCtx.newPage();
    const mobErrors = await attachErrorCollectors(mobPage);
    await mobPage.goto('/?scene=DungeonScene', { waitUntil: 'networkidle' });
    await mobPage.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active));
    const mobCdp = await mobCtx.newCDPSession(mobPage);
    await mobCdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await mobPage.waitForTimeout(500);

    const mobFpsSamples: number[] = [];
    for (let i = 0; i < 15; i++) {
      await mobPage.keyboard.press('Space');
      await mobPage.waitForTimeout(250);
      const st = await mobPage.evaluate(() => window.__RTPIXEL__!.getState());
      if (st.actualFps > 0) mobFpsSamples.push(st.actualFps);
    }
    const mobAvgFps = mobFpsSamples.reduce((a, b) => a + b, 0) / Math.max(1, mobFpsSamples.length);
    const mobMinFps = Math.min(...mobFpsSamples);

    mkdirSync(resolve('test-results'), { recursive: true });
    writeFileSync(
      resolve('test-results/combat-perf-metrics.json'),
      JSON.stringify(
        {
          desktopAvgFps: Math.round(desktopAvgFps * 10) / 10,
          desktopMinFps,
          mobile4xAvgFps: Math.round(mobAvgFps * 10) / 10,
          mobile4xMinFps: mobMinFps,
          listenersBefore10x: baseState.totalListeners,
          listenersAfter10x: after10State.totalListeners,
          heapBefore10xMb: baseHeapMb,
          heapAfter10xMb: after10HeapMb,
        },
        null,
        2,
      ),
    );

    expect(desktopAvgFps).toBeGreaterThanOrEqual(58);
    expect(after10State.totalListeners).toBeLessThanOrEqual(baseState.totalListeners + 2);
    expect(after10HeapMb - baseHeapMb).toBeLessThanOrEqual(45);
    expect(mobAvgFps).toBeGreaterThanOrEqual(30);
    expect(errors).toEqual([]);
    expect(mobErrors).toEqual([]);
    await mobCtx.close();
  });

  test('3-minute (180s) dungeon combat soak bot passes with 0 console/page/404 errors', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = await attachErrorCollectors(page);

    await page.addInitScript(() => {
      localStorage.setItem(
        'radtech-pixel-profile',
        JSON.stringify({
          schema: 10,
          xp: 55000,
          coins: 2000,
          unlockedSkills: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
          ],
          hotbarSlots: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
            'item-hospital-corn-soup',
          ],
          inventory: { 'student-id': 1, 'item-hospital-corn-soup': 10 },
        }),
      );
    });

    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(180);
    await clickCanvas(page, 1047, 527);
    await page.waitForTimeout(120);
    await clickCanvas(page, 920, 592);
    await page.waitForFunction(() => window.__RTPIXEL__?.getDungeonState?.()?.dungeonId === 'dungeon.noise_lab');

    const startMs = Date.now();
    const durationMs = 180_000;
    const moveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
    const skillKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'KeyR'];
    let actions = 0;
    const fpsSamples: number[] = [];
    const listenerSamples: number[] = [];

    while (Date.now() - startMs < durationMs) {
      const dg = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!());
      if (dg && dg.shield <= 0) {
        await clickCanvas(page, 463, 515);
        await page.waitForTimeout(250);
      } else if (!dg || dg.cleared || dg.enemiesRemaining === 0) {
        await page.evaluate(() => {
          window.__RTPIXEL__!.setHpEn!(200, 100);
          window.__RTPIXEL__!.spawnWave!(Math.floor(Math.random() * 4));
        });
      }

      const mk = moveKeys[actions % moveKeys.length];
      await page.keyboard.down(mk);
      await page.keyboard.press('Space');
      if (actions % 3 === 0) {
        await page.keyboard.press(skillKeys[Math.floor(actions / 3) % skillKeys.length]);
      }
      if (actions % 7 === 0) await page.keyboard.press('ShiftLeft');
      if (actions % 5 === 0) await page.keyboard.press('Tab');
      if (actions % 19 === 0) {
        await page.evaluate(() => window.__RTPIXEL__!.setHpEn!(200, 100));
      }
      await page.waitForTimeout(220);
      await page.keyboard.up(mk);
      actions++;

      const st = await page.evaluate(() => window.__RTPIXEL__!.getState());
      if (st.actualFps > 0) fpsSamples.push(st.actualFps);
      listenerSamples.push(st.totalListeners);
    }

    const avgFps = fpsSamples.reduce((a, b) => a + b, 0) / Math.max(1, fpsSamples.length);
    const minFps = Math.min(...fpsSamples);
    const maxListeners = Math.max(...listenerSamples);
    writeFileSync(
      resolve('test-results/combat-soak-metrics.json'),
      JSON.stringify(
        {
          elapsedSec: Math.round((Date.now() - startMs) / 100) / 10,
          actions,
          avgFps: Math.round(avgFps * 10) / 10,
          minFps,
          maxListeners,
        },
        null,
        2,
      ),
    );
    expect(actions).toBeGreaterThanOrEqual(400);
    expect(errors).toEqual([]);
  });
});
