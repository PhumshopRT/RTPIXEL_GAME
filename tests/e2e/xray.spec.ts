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

test.describe('Phase 3 XRayRoom Gate Checks', () => {
  test('deducts ALARA retake hearts down to 0-heart retryable debrief, then resets and passes Chest PA workflow', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=XRayRoomScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
    await page.evaluate(() => window.__RTPIXEL__!.setQuestState('q2-chest-pa', 'active'));
    await page.waitForTimeout(450);

    // Capture crisp 1280x720 XRayRoom screenshot for visual review vs REF-XRAY
    await page.screenshot({ path: 'test-results/e2e-screenshots/p3-xray-1280x720.png' });

    const initialMission = await page.evaluate(() => window.__RTPIXEL__!.getState().mission);
    expect(initialMission.heartsRemaining).toBe(3);

    // 1. Trigger 3 intentionally wrong exposures (75 kVp / 1 mAs -> DI < -3 mandatory retake) -> 3 -> 2 -> 1 -> 0 hearts
    await page.evaluate(() => window.__RTPIXEL__!.setTechnique(75, 1.0, 100));
    for (let attempt = 1; attempt <= 3; attempt++) {
      await clickCanvas(page, 1155, 626); // EXPOSE button
      await page.waitForTimeout(950);
      const afterMiss = await page.evaluate(() => window.__RTPIXEL__!.getState().mission);
      expect(afterMiss.heartsRemaining).toBe(3 - attempt);
      // Click Retry / Reset button (center at 610, 510)
      await clickCanvas(page, 610, 510);
      await page.waitForTimeout(220);
    }

    // After resetting at 0 hearts, case cleanly restores 3 retake hearts
    const resetState = await page.evaluate(() => window.__RTPIXEL__!.getState().mission);
    expect(resetState.heartsRemaining).toBe(3);
    expect(resetState.sessionFailedOut).toBe(false);

    // 2. Complete Station 1 (Patient Verify + Position + Breath Hold)
    await clickCanvas(page, 55, 319); // Click "1.ผู้ป่วย" tab
    await page.waitForTimeout(180);
    await clickCanvas(page, 380, 243); // Match Name + HN
    await clickCanvas(page, 380, 283); // Match DOB
    await clickCanvas(page, 357, 348); // Select Chest PA Erect
    await clickCanvas(page, 380, 399); // Remove metallic necklace

    // Right column positioning toggles
    await clickCanvas(page, 720, 200); // PA Erect stance
    await clickCanvas(page, 720, 242); // Shoulders forward
    await clickCanvas(page, 785, 310); // Center rotation 0°

    // Wait until breath wave enters peak 2nd-inspiration zone (>= 0.78) then click Hold Breath cleanly
    await page.waitForFunction(() => (window.__RTPIXEL__?.getState().mission.breathPhase ?? 0) >= 0.78);
    await clickCanvas(page, 909, 369); // Hold breath!
    await page.waitForTimeout(150);

    // 3. Open Station 2 Tube & Bucky
    await clickCanvas(page, 858, 450); // Click "ถัดไป: สถานีหลอดเอกซเรย์"
    await page.waitForTimeout(180);
    await clickCanvas(page, 380, 203); // Center T7
    await clickCanvas(page, 380, 281); // Standard PA Collimation bounds
    await clickCanvas(page, 870, 208); // Place L Marker
    await clickCanvas(page, 850, 450); // Next: walk to Console & close drawer
    await page.waitForTimeout(200);

    // 4. Dial ideal Chest PA technique via console steppers / hook verification & press EXPOSE!
    // Click ▲ on kVp twice + SID + set exact target technique (110 kVp, 2.5 mAs, 180 cm)
    await clickCanvas(page, 599, 632);
    await page.evaluate(() => window.__RTPIXEL__!.setTechnique(110, 2.5, 180));
    await page.waitForTimeout(200);
    await clickCanvas(page, 1155, 626); // EXPOSE!

    // Wait for scanner reveal + review modal
    await page.waitForTimeout(950);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p3-xray-review.png' });

    const finalState = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(finalState.mission.sessionComplete).toBe(true);
    expect(finalState.mission.lastEvaluation?.passed).toBe(true);
    expect(finalState.mission.lastEvaluation?.grade).toBe('S');
    expect(finalState.mission.lastEvaluation?.totalScore).toBe(100);
    expect(finalState.profile.questStates['q2-chest-pa']).toBe('ready_to_turn_in');

    // Return safely back to HospitalWorldScene
    await clickCanvas(page, 610, 510);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'HospitalWorldScene');
    expect(errors).toEqual([]);
  });

  test('renders XRayRoom cleanly without overlap at 844x390 landscape', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
    const page = await ctx.newPage();
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=XRayRoomScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
    await page.waitForTimeout(450);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p3-xray-844x390-live.png' });
    expect(errors).toEqual([]);
    await ctx.close();
  });

  test('renders Phase 1 14-joint PatientPoseRig in PA, AP & Lateral modes cleanly at 1280x720', async ({ page }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=XRayRoomScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
    await page.waitForTimeout(300);

    await page.evaluate(() => window.__RTPIXEL__?.setRigPreviewMode?.('chest_pa'));
    await page.waitForTimeout(150);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p1-rig-xray-pa-1280x720.png' });

    await page.evaluate(() => window.__RTPIXEL__?.setRigPreviewMode?.('chest_lat'));
    await page.waitForTimeout(150);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p1-rig-xray-lat-1280x720.png' });

    await page.evaluate(() => window.__RTPIXEL__?.setRigPreviewMode?.(null));
    expect(errors).toEqual([]);
  });
});
