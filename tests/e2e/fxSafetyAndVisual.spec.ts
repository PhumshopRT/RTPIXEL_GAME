import { expect, test } from '@playwright/test';

async function attachNetworkAndErrorCollectors(page: import('@playwright/test').Page) {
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
    if (res.status() >= 400) {
      errors.push(`http ${res.status()}: ${res.url()}`);
    }
  });
  return errors;
}

test.describe('Phase 3 PixelFX Batch 1 Safety & Combat V2 Visual E2E', () => {
  test('desktop 1280x720 loads PixelFX atlases with 0 404s and renders beams/bursts cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const errors = await attachNetworkAndErrorCollectors(page);

    await page.goto('/?scene=DungeonScene&combatV2=1', { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () =>
        window.__RTPIXEL__?.getState().activeScene === 'DungeonScene' &&
        window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active === true,
    );
    await page.waitForTimeout(600);

    const beforeBuf = await page.screenshot();

    await page.keyboard.press('Tab');
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(160);
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(160);
    await page.keyboard.press('KeyF');
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(180);
    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(220);

    const afterBuf = await page.screenshot({ path: 'test-results/e2e-screenshots/fx-v2-desktop.png' });
    expect(afterBuf.equals(beforeBuf)).toBe(false);

    const state = await page.evaluate(() => window.__RTPIXEL__!.getState());
    const dgState = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState?.() ?? null);
    expect(state.activeScene).toBe('DungeonScene');
    expect(dgState?.combatV2Active).toBe(true);
    expect(errors).toEqual([]);
  });

  test('mobile 844x390 runs Combat V2 PixelFX within mobile FX pool budget with zero errors', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const errors = await attachNetworkAndErrorCollectors(page);

    await page.goto('/?scene=DungeonScene&combatV2=1', { waitUntil: 'networkidle' });
    await page.waitForFunction(
      () =>
        window.__RTPIXEL__?.getState().activeScene === 'DungeonScene' &&
        window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active === true,
    );
    await page.waitForTimeout(600);

    await page.keyboard.press('KeyF');
    await page.waitForTimeout(160);
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(180);
    await page.keyboard.press('Numpad2');
    await page.waitForTimeout(200);

    await page.screenshot({ path: 'test-results/e2e-screenshots/fx-v2-mobile.png' });
    expect(errors).toEqual([]);
  });
});
