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

test.describe('Phase 4 MVP Vertical Slice — Scatter Crypt & 5-Viewport QA', () => {
  test('activates CombatCore V2 by default, clears 68x22 Scatter Crypt w/ Boss Chest, Bestiary & materials persisted', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const errors = await attachErrorCollectors(page);

    await page.goto('/?scene=DungeonScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () =>
        window.__RTPIXEL__?.getState().activeScene === 'DungeonScene' &&
        window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active === true,
    );
    await page.waitForTimeout(300);

    // Ensure high enough Lv/skills to soak cleanly through MVP loop
    await page.evaluate(() => {
      window.__RTPIXEL__!.grantXp(5000);
    });

    const initialDg = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!());
    expect(initialDg?.combatV2Active).toBe(true);
    expect(typeof initialDg?.alaraFocus).toBe('number');
    expect(typeof initialDg?.dashCharges).toBe('number');

    for (let step = 0; step < 140; step++) {
      const dg = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!());
      if (!dg || dg.cleared) break;

      if (dg.burstActive) {
        const choiceY = dg.activeBurstId === 'burst-positioning' ? 419 : 337;
        await clickCanvas(page, 640, choiceY);
        await page.waitForTimeout(200);
        continue;
      }

      const targetX = dg.stage === 1 ? 145 : dg.stage === 2 ? 390 : dg.stage === 3 ? 650 : 900;
      if (dg.playerX < targetX) await page.keyboard.down('KeyD');
      if (step % 5 === 0) await page.keyboard.press('Digit1');
      await page.keyboard.press('Space');
      await page.waitForTimeout(240);
      if (dg.playerX < targetX) await page.keyboard.up('KeyD');
    }

    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.cleared), { timeout: 22000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p4-mvp-debrief.png' });

    const finalState = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(finalState.profile.schema).toBe(10);
    expect(finalState.profile.dungeonBestiarySeen.length).toBeGreaterThanOrEqual(4);
    expect(finalState.profile.clearedDungeons['dungeon.scatter_crypt']?.clears).toBeGreaterThanOrEqual(1);
    expect(finalState.actualFps).toBeGreaterThanOrEqual(30);
    expect(errors).toEqual([]);
  });

  test('verifies DungeonScene across 5 viewports (1920x1080, 1366x768, 1280x720, 844x390, 390x844 rotate)', async ({
    browser,
  }) => {
    const viewports = [
      { width: 1920, height: 1080, rotatePrompt: false },
      { width: 1366, height: 768, rotatePrompt: false },
      { width: 1280, height: 720, rotatePrompt: false },
      { width: 844, height: 390, rotatePrompt: false },
      { width: 390, height: 844, rotatePrompt: true },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      const errors = await attachErrorCollectors(page);

      await page.goto('/?scene=DungeonScene', { waitUntil: 'networkidle' });
      if (vp.rotatePrompt) {
        const display = await page.locator('#rotate-prompt').evaluate((el) => getComputedStyle(el).display);
        expect(display).not.toBe('none');
      } else {
        await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active));
        await page.waitForTimeout(200);
        await page.screenshot({ path: `test-results/e2e-screenshots/mvp-crypt-${vp.width}x${vp.height}.png` });
      }
      expect(errors).toEqual([]);
      await ctx.close();
    }
  });
});
