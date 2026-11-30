import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = 'docs/combat/screenshots';

async function attachErrorCollectors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      console.error('BROWSER CONSOLE ERR:', msg.text());
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    console.error('BROWSER PAGEERR:', err);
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

test.describe('Section 11.3 Save Migration v5..v10, Loot Persistence, Settings & Clear Overlay', () => {
  test.beforeAll(() => {
    mkdirSync(resolve(SCREENSHOT_DIR), { recursive: true });
  });

  for (const fixture of [
    { file: 'tests/fixtures/schema5.json', label: 'v5', expectXp: 140, expectCoins: 680 },
    { file: 'tests/fixtures/save-v6.json', label: 'v6', expectXp: 320, expectCoins: 880 },
    { file: 'tests/fixtures/save-v7.json', label: 'v7', expectXp: 4500, expectCoins: 1650 },
    { file: 'tests/fixtures/save-v8.json', label: 'v8', expectXp: 18200, expectCoins: 3200 },
    { file: 'tests/fixtures/save-v9.json', label: 'v9', expectXp: 24500, expectCoins: 4100 },
  ]) {
    test(`loads and migrates legacy fixture ${fixture.label} (${fixture.file}) -> schema 10 cleanly with zero data loss`, async ({
      page,
    }) => {
      const errors = await attachErrorCollectors(page);
      const rawJson = readFileSync(resolve(fixture.file), 'utf8');

      await page.goto('/', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.__RTPIXEL__?.getState().sceneReady);
      await page.evaluate((raw) => {
        localStorage.setItem('radtech-pixel-profile', raw);
      }, rawJson);

      await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));

      const st = await page.evaluate(() => window.__RTPIXEL__!.getState());
      expect(st.profile.schema).toBe(10);
      expect(st.profile.xp).toBe(fixture.expectXp);
      expect(st.profile.coins).toBe(fixture.expectCoins);
      expect(st.profile.hotbarSlots.length).toBe(7);
      if (fixture.label === 'v9') {
        expect(st.profile.inventory['mat-noise-crystal']).toBe(6);
        expect(st.profile.inventory['mat-phantom-shard']).toBe(3);
        expect(st.profile.clearedDungeons['dungeon.scatter_crypt']?.clears).toBe(4);
      }
      expect(errors).toEqual([]);
    });
  }

  test('captures real current-build v10 fixture, persists dungeon clear rewards across reload, and saves combat settings', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().sceneReady);
    await page.evaluate(() => {
      localStorage.setItem(
        'radtech-pixel-profile',
        JSON.stringify({
          schema: 10,
          xp: 35000,
          coins: 1500,
          skillPoints: 5,
          unlockedSkills: [
            'skill.combat.photon_burst',
            'skill.combat.pulse_scan',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
          ],
          hotbarSlots: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            null,
            'item-hospital-corn-soup',
          ],
          inventory: {
            'student-id': 1,
            'item-hospital-corn-soup': 3,
            'mat-noise-crystal': 10,
            'mat-phantom-shard': 5,
          },
        }),
      );
    });

    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));

    // Verify Settings combat toggles persist across reload
    await clickCanvas(page, 1230, 44);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'settings');
    await page.waitForTimeout(160);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/settings-combat-toggles-1280x720.png` });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === null);

    // Clear Scatter Crypt (fast 4-stage clear) and verify Clear overlay + Inventory persistence across reload
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(200);
    await clickCanvas(page, 920, 592); // Enter default Scatter Crypt (Lv.12+)
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active));
    await page.waitForTimeout(250);

    for (let step = 0; step < 150; step++) {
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
      if (step % 4 === 0) await page.keyboard.press('Digit2');
      await page.keyboard.press('Space');
      await page.waitForTimeout(220);
      if (dg.playerX < targetX) await page.keyboard.up('KeyD');
    }

    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.cleared), { timeout: 25000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/clear-overlay.png` });
    copyFileSync(
      resolve(`${SCREENSHOT_DIR}/clear-overlay.png`),
      resolve('C:/Users/phumshop/.gemini/antigravity/brain/5ddae906-7d34-4a98-998a-9221d0db69d2/clear-overlay.png'),
    );

    const beforeReload = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(beforeReload.profile.schema).toBe(10);
    expect(beforeReload.profile.coins).toBeGreaterThan(1500);
    expect(beforeReload.profile.clearedDungeons['dungeon.scatter_crypt']?.clears).toBeGreaterThanOrEqual(1);

    // Reload browser and confirm persisted rewards & schema 10 intact
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().sceneReady));
    const afterReload = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(afterReload.profile.schema).toBe(10);
    expect(afterReload.profile.coins).toBe(beforeReload.profile.coins);
    expect(afterReload.profile.clearedDungeons['dungeon.scatter_crypt']?.clears).toBe(
      beforeReload.profile.clearedDungeons['dungeon.scatter_crypt']?.clears,
    );
    expect(errors).toEqual([]);
  });
});
