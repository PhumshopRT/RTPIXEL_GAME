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

test.describe('Phase 3 Multi-Zone Atlas, Porter Fast Travel, Shops, Crafting & QA Lab', () => {
  test('warps Plaza -> QA Lab -> solves defect -> crafts Espresso Kit -> visits Supply Mall Cafe -> consumes item -> persists reload', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(250);

    // 1. Open Interactive World Atlas (Key M) & select QA/Noise Lab (atlasPos 318,164 -> screen 655,316)
    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'map');
    await page.waitForTimeout(200);
    await clickCanvas(page, 655, 316);
    await page.waitForTimeout(200);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p3-atlas-1280x720.png' });

    // Click Fast Travel CTA button (945, 581) -> Porter transfers directly into zone_ward_qa
    await clickCanvas(page, 945, 581);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().profile.currentZone === 'zone_ward_qa');
    await page.waitForTimeout(250);

    const qaArrival = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(qaArrival.profile.visitedZones).toContain('zone_ward_qa');
    expect(qaArrival.profile.unlockedPorters).toContain('zone_ward_qa');

    // 2. Interact with QA / Noise Lab Terminal -> Diagnose Case #1 (Quantum Mottle)
    await page.evaluate(() => window.__RTPIXEL__!.teleport(264, 150));
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(220);

    // Click Choice 1 ("Quantum Mottle -> Double mAs...") at (819, 326)
    await clickCanvas(page, 819, 326);
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p3-qa-lab-1280x720.png' });

    const afterQa = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(afterQa.profile.completedCases).toContain('qa-quantum-mottle');
    expect(afterQa.profile.coins).toBe(640); // 500 starter + 140 QA reward
    expect(afterQa.profile.dutyTokens).toBe(1);
    expect(afterQa.profile.inventory['mat-phantom-wax']).toBe(1);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(180);

    // 3. Interact with Craft Workbench in zone_ward_qa -> Craft Night-Shift Espresso Kit (100% success)
    await page.evaluate(() => window.__RTPIXEL__!.teleport(408, 198));
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(220);

    // Select 5th blueprint (Brew Night-Shift Espresso Kit) at (346, 545), then Craft button at (828, 586)
    await clickCanvas(page, 346, 545);
    await page.waitForTimeout(160);
    await clickCanvas(page, 828, 586);
    await page.waitForTimeout(220);

    const afterCraft = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(afterCraft.profile.inventory['item-espresso']).toBe(2);
    expect(afterCraft.profile.coins).toBe(540); // 640 - 100 craft cost
    expect(afterCraft.profile.inventory['mat-phantom-wax']).toBeUndefined();

    await page.keyboard.press('Escape');
    await page.waitForTimeout(160);

    // 4. Open Atlas & Fast Travel to Supply Mall -> Inspect Cafeteria Shop
    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'map');
    await page.waitForTimeout(180);
    await clickCanvas(page, 287, 548); // zone_supply_mall node
    await page.waitForTimeout(150);
    await clickCanvas(page, 945, 581); // Fast Travel CTA
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().profile.currentZone === 'zone_supply_mall');
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p6-supply-mall-warps-1280x720.png' });

    await page.evaluate(() => window.__RTPIXEL__!.teleport(328, 148));
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(220);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p3-supply-mall-1280x720.png' });

    await page.keyboard.press('Escape');
    await page.waitForTimeout(160);

    // 5. Open Bag (Key B), select Espresso (slot index 3 -> 601,257) and consume 1
    await page.keyboard.press('KeyB');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'bag');
    await page.waitForTimeout(180);
    await clickCanvas(page, 601, 257);
    await page.waitForTimeout(150);
    await clickCanvas(page, 942, 508);
    await page.waitForTimeout(200);

    // 6. Reload & verify zone + inventory + QA progress persistence
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    const persisted = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(persisted.profile.currentZone).toBe('zone_supply_mall');
    expect(persisted.profile.completedCases).toContain('qa-quantum-mottle');
    expect(persisted.profile.inventory['item-espresso']).toBe(1);
    expect(persisted.profile.unlockedPorters).toContain('zone_ward_qa');
    expect(persisted.profile.unlockedPorters).toContain('zone_supply_mall');
    expect(errors).toEqual([]);
  });
});
