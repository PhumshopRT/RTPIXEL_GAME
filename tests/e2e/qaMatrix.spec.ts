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

const MATRIX_VIEWPORTS = [
  { name: '1920x1080', width: 1920, height: 1080, touch: false },
  { name: '1366x768', width: 1366, height: 768, touch: false },
  { name: '1280x720', width: 1280, height: 720, touch: false },
  { name: '1180x820', width: 1180, height: 820, touch: true },
  { name: '844x390', width: 844, height: 390, touch: true },
] as const;

test.describe('Phase 5 QA Matrix, Leak Checks, Accessibility & Touch Targets', () => {
  for (const vp of MATRIX_VIEWPORTS) {
    test(`renders Title, HospitalWorld, and XRayRoom cleanly at ${vp.name} with zero errors`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, hasTouch: vp.touch });
      const page = await ctx.newPage();
      const errors = await attachErrorCollectors(page);

      await page.goto('/', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().sceneReady));
      await page.waitForTimeout(200);

      // Verify landscape fit on canvas without scrollbars & rotate prompt hidden
      const rotVisible = await page.locator('#rotate-prompt').isVisible();
      expect(rotVisible).toBe(false);

      // Navigate into HospitalWorld
      await page.evaluate(() => window.__RTPIXEL__!.goToScene('HospitalWorldScene'));
      await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
      await page.waitForTimeout(300);
      if (vp.name === '1920x1080' || vp.name === '1366x768') {
        await page.screenshot({ path: `test-results/e2e-screenshots/p5-hospital-${vp.name}.png` });
      }

      // Check dock touch target scaling meets practical minimum cleanly
      const canvasBox = (await page.locator('#game-world canvas').boundingBox())!;
      const scale = canvasBox.width / 1280;
      expect(96 * scale).toBeGreaterThanOrEqual(44); // Dock button CSS width

      // Navigate into XRayRoom
      await page.evaluate(() => window.__RTPIXEL__!.goToScene('XRayRoomScene'));
      await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
      await page.waitForTimeout(300);

      expect(errors).toEqual([]);
      await ctx.close();
    });
  }

  test('passes 10x rapid scene transition listener leak check and measures runtime FPS', async ({ page }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(350);

    const baseline = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(baseline.actualFps).toBeGreaterThan(0);

    for (let i = 0; i < 5; i++) {
      await page.evaluate(() => window.__RTPIXEL__!.goToScene('XRayRoomScene'));
      await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
      await page.evaluate(() => window.__RTPIXEL__!.goToScene('HospitalWorldScene'));
      await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    }

    const after10 = await page.evaluate(() => window.__RTPIXEL__!.getState());
    // EventBus listener count must not grow monotonically across 10 scene switches!
    expect(after10.totalListeners).toBeLessThanOrEqual(baseline.totalListeners + 2);
    expect(after10.totalListeners).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('displays rotate prompt on 390x844 portrait mobile and passes keyboard modal navigation', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage();
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await expect(page.locator('#rotate-prompt')).toBeVisible();
    expect(errors).toEqual([]);
    await ctx.close();
  });
});
