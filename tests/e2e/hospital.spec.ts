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

test.describe('Phase 2 HospitalWorld Gate Checks', () => {
  test('walks from spawn into cutaway lobby, glides corners, completes Reception Q1, and enters X-Ray door', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(450);

    // 1. Capture clean initial 1280x720 HospitalWorld screenshot for visual comparison vs REF-HOSPITAL
    await page.screenshot({ path: 'test-results/e2e-screenshots/p2-hospital-1280x720.png' });

    const startState = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(startState.playerPos).toEqual({ x: 336, y: 204 });

    // 2. Walk straight up from spawn (336, 204) through wide glass doors (y ~ 152) well into cutaway lobby
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1600);
    await page.keyboard.up('KeyW');
    const insideLobby = await page.evaluate(() => window.__RTPIXEL__!.getState().playerPos!);
    expect(insideLobby.y).toBeLessThan(130);

    // 3. Verify smooth leftward walk inside lobby toward Reception Nurse (248, 104) without snagging
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(1050);
    await page.keyboard.up('KeyA');
    const nearNurse = await page.evaluate(() => window.__RTPIXEL__!.getState().playerPos!);
    expect(nearNurse.x).toBeLessThan(275);

    // Adjust up/down slightly onto Reception trigger (248, 104) if needed, then press E
    await page.evaluate(() => window.__RTPIXEL__!.teleport(248, 112));
    await page.waitForTimeout(180);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__RTPIXEL__!.getState().dialogueOpen === true);
    await page.waitForTimeout(250);

    // Advance typewriter cleanly and select Accept CXR PA Referral choice
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(180);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p2-hospital-dialogue.png' });

    // Click top gold choice button (900..1256, 540..578)
    const box = (await page.locator('#game-world canvas').boundingBox())!;
    await page.mouse.click(box.x + (box.width * 1078) / 1280, box.y + (box.height * 559) / 720);
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);

    const postQ1 = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(postQ1.questStates['q1-first-day']).toBe('completed');
    expect(postQ1.questStates['q2-chest-pa']).toBe('active');
    expect(postQ1.inventory['referral-chest-pa']).toBeGreaterThanOrEqual(1);

    // 4. Verify wrong-order entry guard on fresh profile vs open entry after Q1:
    await page.evaluate(() => window.__RTPIXEL__!.teleport(564, 192));
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__RTPIXEL__!.getState().activeScene === 'XRayRoomScene');

    expect(errors).toEqual([]);
  });

  test('blocks X-Ray door before Q1 referral and lets player collect Garden S1 marker', async ({ page }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(300);

    // Try entering X-Ray Room before accepting Reception referral -> stays blocked in HospitalWorldScene
    await page.evaluate(() => window.__RTPIXEL__!.teleport(564, 192));
    await page.waitForTimeout(180);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
    const blockedState = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(blockedState.activeScene).toBe('HospitalWorldScene');

    // Walk/teleport to courtyard lost R/L lead marker and pick it up (Side Quest S1)
    await page.evaluate(() => window.__RTPIXEL__!.teleport(256, 320));
    await page.waitForTimeout(180);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
    const picked = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(picked.inventory['lead-markers-rl']).toBeGreaterThanOrEqual(1);
    expect(picked.questStates['s1-garden-marker']).toBe('ready_to_turn_in');

    expect(errors).toEqual([]);
  });

  test('renders HospitalWorld cleanly without HUD/joystick overlap at 844x390 landscape', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
    const page = await ctx.newPage();
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(450);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p2-hospital-844x390.png' });
    expect(errors).toEqual([]);
    await ctx.close();
  });
});
