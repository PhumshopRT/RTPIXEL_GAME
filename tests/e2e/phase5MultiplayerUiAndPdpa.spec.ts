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

test.describe('Phase 5 Multiplayer Channels, Quick-Chat, PDPA Shield & Save v8 E2E', () => {
  test('opens Key P Multiplayer Hub, configures PDPA consent, switches SG channels, tests PHI redaction & Quick-Chat, and persists v8 save', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(240);

    // 1. Open Multiplayer / Fellows / PDPA Hub via Key P
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(220);

    // 2. Click Tab 3 ("PDPA & Cloud Save v8") -> (140+26+572+138, 74+52+15) = (876, 141)
    await clickCanvas(page, 876, 141);
    await page.waitForTimeout(180);

    // Select "20+ yrs" tier (mx+46+616+147 = 949, my+170+22 = 266)
    await clickCanvas(page, 949, 266);
    await page.waitForTimeout(160);

    // Accept PDPA Consent toggle (mx+46+220 = 406, my+228+24 = 326)
    await clickCanvas(page, 406, 326);
    await page.waitForTimeout(160);

    // Sync Save v8 Cloud Snapshot (mx+506+223 = 869, my+228+24 = 326)
    await clickCanvas(page, 869, 326);
    await page.waitForTimeout(180);

    // 3. Switch to Tab 2 ("Channels & Quick-Chat") -> (140+26+286+138, 74+52+15) = (590, 141)
    await clickCanvas(page, 590, 141);
    await page.waitForTimeout(180);

    // Click Channel 2 ("SG-Ch2") at (336, 294)
    await clickCanvas(page, 336, 294);
    await page.waitForTimeout(140);

    // Click first Clinical Quick-Chat preset (rx=522+16+136 = 674, ry=172+48+23 = 243)
    await clickCanvas(page, 674, 243);
    await page.waitForTimeout(140);

    // Click "Test Party PHI Filter (13-Digit ID)" at (336, 441)
    await clickCanvas(page, 336, 441);
    await page.waitForTimeout(200);

    await page.screenshot({ path: 'test-results/e2e-screenshots/p5-multiplayer-pdpa-1280x720.png' });

    const beforeReload = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(beforeReload.schema).toBe(10);
    expect(beforeReload.pdpa.ageGroup).toBe('adult');
    expect(beforeReload.pdpa.consented).toBe(true);
    expect(beforeReload.pdpa.quickChatOnly).toBe(false);
    expect(beforeReload.cloudLastSyncAt).toBeGreaterThan(0);

    // 4. Reload & verify Schema v10 PDPA + cloudLastSyncAt persistence
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    const persisted = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(persisted.schema).toBe(10);
    expect(persisted.pdpa.ageGroup).toBe('adult');
    expect(persisted.pdpa.consented).toBe(true);
    expect(persisted.cloudLastSyncAt).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
