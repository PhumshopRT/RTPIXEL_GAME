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
  return errors;
}

async function clickCanvas(page: import('@playwright/test').Page, lx: number, ly: number) {
  const box = (await page.locator('#game-world canvas').boundingBox())!;
  await page.mouse.click(box.x + (box.width * lx) / 1280, box.y + (box.height * ly) / 720);
}

test.describe('Phase 4 Scatter Phantom Crypt, AI Fellows, Bursts & MVP Gate E2E', () => {
  test('visits Guild Hall Fellows Board, enters Scatter Crypt, clears 4 Stages + Clinical Bursts, claims Duty Tokens & persists', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(250);

    // 1. Open Key M Atlas -> Warp to Guild Hall -> Inspect AI Clinical Fellows & Async Ghosts Board
    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'map');
    await page.waitForTimeout(180);
    await clickCanvas(page, 655, 548); // zone_guild_hall node
    await page.waitForTimeout(150);
    await clickCanvas(page, 945, 581); // Porter fast travel
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().profile.currentZone === 'zone_guild_hall');
    await page.waitForTimeout(220);

    await page.evaluate(() => window.__RTPIXEL__!.teleport(280, 148));
    await page.waitForTimeout(180);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(240);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p4-guild-fellows-1280x720.png' });

    // Verify Lv.1 gate prevents entering Lv.12 Scatter Crypt from Guild Party Board
    await clickCanvas(page, 920, 584);
    await page.waitForTimeout(180);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getState().activeScene)).toBe('HospitalWorldScene');

    // Grant Lv.12+ XP -> Close & reopen Party Board (Key P) -> Launch Scatter Phantom Crypt
    await page.evaluate(() => window.__RTPIXEL__!.grantXp(6000));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(200);
    await clickCanvas(page, 920, 584);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'DungeonScene');
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()));
    await page.waitForTimeout(260);

    // 2. Fight through Stages 1 -> 4 with Collimator Beam + dodge right through corridors
    let combatShotTaken = false;
    for (let step = 0; step < 140; step++) {
      const dg = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!());
      if (!dg || dg.cleared) break;

      if (dg.burstActive) {
        const targetChoiceY = dg.activeBurstId === 'burst-positioning' ? 419 : 337;
        await clickCanvas(page, 640, targetChoiceY);
        await page.waitForTimeout(220);
        continue;
      }

      if (dg.stage === 4 && dg.playerX >= 820 && !combatShotTaken) {
        await page.screenshot({ path: 'test-results/e2e-screenshots/p4-dungeon-combat-1280x720.png' });
        combatShotTaken = true;
      }

      const stageTargetX = dg.stage === 1 ? 140 : dg.stage === 2 ? 390 : dg.stage === 3 ? 650 : 880;
      const moveRight = dg.playerX < stageTargetX;
      if (moveRight) await page.keyboard.down('KeyD');
      await page.keyboard.press('Space');
      await page.waitForTimeout(260);
      if (moveRight) await page.keyboard.up('KeyD');
    }

    // Wait cleanly until victory debrief appears
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.cleared), { timeout: 22000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p4-dungeon-debrief-1280x720.png' });

    // Verify rewards, achievement & FPS
    const afterClear = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(afterClear.profile.dutyTokens).toBeGreaterThanOrEqual(2);
    expect(afterClear.profile.achievements).toContain('scatter-crypt-clear');
    expect(afterClear.profile.legacyState.defeatedMonsters).toContain('boss.lord_scatter');
    expect(afterClear.actualFps).toBeGreaterThanOrEqual(30);

    // Click Return to Hospital (Garden) button (434, 565)
    await clickCanvas(page, 434, 565);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'HospitalWorldScene');
    await page.waitForTimeout(250);

    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    const persisted = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(persisted.profile.achievements).toContain('scatter-crypt-clear');
    expect(persisted.profile.dutyTokens).toBeGreaterThanOrEqual(2);
    expect(errors).toEqual([]);
  });
});
