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

test.describe('Phase 1 Foundation & Boot Checks', () => {
  test('boots TitleScene cleanly, starts game via canvas click, moves player, and resets keys on blur', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/', { waitUntil: 'networkidle' });

    const canvas = page.locator('#game-world canvas');
    await expect(canvas).toBeVisible();
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().sceneReady));
    await page.waitForTimeout(250);

    await page.screenshot({ path: 'test-results/e2e-screenshots/p1-title.png' });
    const titleState = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(titleState.activeScene).toBe('TitleScene');

    // Click New Game button centered at logical (640, 398) inside 1280x720 canvas
    const box = (await canvas.boundingBox())!;
    await page.mouse.click(box.x + (box.width * 640) / 1280, box.y + (box.height * 398) / 720);
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p1-hospital-1280x720.png' });

    const initial = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(initial.activeScene).toBe('HospitalWorldScene');

    await page.keyboard.down('KeyD');
    await page.waitForTimeout(400);
    const movedRight = await page.evaluate(() => window.__RTPIXEL__!.getState().playerPos!);
    expect(movedRight.x).toBeGreaterThan(initial.playerPos!.x);

    // Trigger blur while key is held; verify player stops cleanly without runaway movement
    await page.evaluate(() => window.__RTPIXEL__!.triggerBlur());
    await page.keyboard.up('KeyD');
    await page.waitForTimeout(100);
    const afterBlur = await page.evaluate(() => window.__RTPIXEL__!.getState().playerPos!);
    await page.waitForTimeout(350);
    const afterWait = await page.evaluate(() => window.__RTPIXEL__!.getState().playerPos!);
    expect(Math.abs(afterWait.x - afterBlur.x)).toBeLessThanOrEqual(2);

    const fontStatus = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].map((f) => ({ family: f.family, status: f.status }));
    });
    expect(fontStatus.some((f) => f.family.includes('Noto Sans Thai') && f.status === 'loaded')).toBe(true);
    expect(fontStatus.some((f) => f.family.includes('Silkscreen') && f.status === 'loaded')).toBe(true);
    expect(errors).toEqual([]);
  });

  test('recovers cleanly from corrupt localStorage save into .bak without crashing', async ({ page }) => {
    const errors = await attachErrorCollectors(page);
    await page.addInitScript(() => {
      localStorage.setItem('radtech-pixel-profile', '{BROKEN_SAVE_JSON');
    });
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));

    const backupAndState = await page.evaluate(() => ({
      backup: localStorage.getItem('radtech-pixel-profile.bak'),
      profile: window.__RTPIXEL__!.getState().profile,
    }));
    expect(backupAndState.backup).toBe('{BROKEN_SAVE_JSON');
    expect(backupAndState.profile.schema).toBe(10);
    expect(backupAndState.profile.coins).toBe(500);
    expect(errors).toEqual([]);
  });

  test('renders rotate prompt at portrait mobile 390x844 and stays clean at 844x390 & 1920x1080', async ({
    browser,
  }) => {
    const portraitCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const portraitPage = await portraitCtx.newPage();
    const portraitErrors = await attachErrorCollectors(portraitPage);
    await portraitPage.goto('/', { waitUntil: 'networkidle' });
    await expect(portraitPage.locator('#rotate-prompt')).toBeVisible();
    await expect(portraitPage.locator('#rotate-prompt-text')).toContainText('กรุณาหมุนจอ');
    expect(portraitErrors).toEqual([]);
    await portraitCtx.close();

    const landCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
    const landPage = await landCtx.newPage();
    const landErrors = await attachErrorCollectors(landPage);
    await landPage.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await expect(landPage.locator('#rotate-prompt')).toBeHidden();
    expect(landErrors).toEqual([]);
    await landCtx.close();

    const fullHdCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const fullHdPage = await fullHdCtx.newPage();
    const fullHdErrors = await attachErrorCollectors(fullHdPage);
    await fullHdPage.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await expect(fullHdPage.locator('#game-world canvas')).toBeVisible();
    expect(fullHdErrors).toEqual([]);
    await fullHdCtx.close();
  });
});
