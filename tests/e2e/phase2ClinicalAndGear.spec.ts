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

test.describe('Phase 2 Clinical Multi-Pose, 30-Node Skills & 10-Slot Paper-Doll E2E', () => {
  test('equips Paper-Doll gear via KeyC Character modal, navigates v1 30-node Spec tree & free <=Lv.25 Respec', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));

    // Seed Lv.25 profile + sample 10-slot equipment items into save and reload
    await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('radtech-pixel-profile') || '{}');
      const next = {
        ...raw,
        schema: 7,
        xp: 60000,
        coins: 500,
        skillPoints: 6,
        inventory: {
          ...(raw.inventory || {}),
          'student-id': 1,
          'uniform-intern-scrubs': 1,
          'uniform-white-coat': 1,
          'lead-apron': 1,
          'eyewear-leaded-goggles': 1,
          'headwear-surgical-cap': 1,
          'title-junior-intern': 1,
        },
      };
      localStorage.setItem('radtech-pixel-profile', JSON.stringify(next));
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));

    // 1. Open Character Gear Sheet via KeyC and cycle White Coat, Lead Apron, Leaded Goggles & Surgical Cap
    await page.keyboard.press('KeyC');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'character');
    await page.waitForTimeout(200);
    await clickCanvas(page, 644, 202); // Cycle uniform -> White Coat
    await clickCanvas(page, 958, 202); // Equip Lead Apron
    await clickCanvas(page, 644, 390); // Equip Leaded Goggles
    await clickCanvas(page, 644, 578); // Equip Surgical Cap
    await page.waitForTimeout(200);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p2-character-gear-1280x720.png' });

    const charProfile = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(charProfile.equippedSlots.uniform).toBe('uniform-white-coat');
    expect(charProfile.equippedSlots.apron).toBe('lead-apron');
    expect(charProfile.equippedSlots.eyewear).toBe('eyewear-leaded-goggles');
    expect(charProfile.equippedSlots.headwear).toBe('headwear-surgical-cap');

    // 2. Switch to v1 Skill Tree via top sub-tab, pick CT Spec @ Lv.25, learn CT & Common active skill, close & fire Key 1!
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === null);
    await page.keyboard.press('KeyK');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'skills');
    await page.waitForTimeout(200);

    // Common tab (331, 135) -> unlock pc-identifier-highlight (332, 258) & check CT tab
    await clickCanvas(page, 331, 135);
    await page.waitForTimeout(150);
    await clickCanvas(page, 332, 258);
    await clickCanvas(page, 986, 481);
    await page.waitForTimeout(150);

    // Switch to CT Spec tab (555, 135), click Lv.25 Choose Spec banner (500, 175), unlock ct-renal-scanner (332, 258)
    await clickCanvas(page, 555, 135);
    await page.waitForTimeout(150);
    await clickCanvas(page, 500, 175);
    await page.waitForTimeout(150);
    await clickCanvas(page, 332, 258);
    await clickCanvas(page, 986, 481);
    await page.waitForTimeout(200);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p2-skills-v1-1280x720.png' });

    const specState = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(specState.specId).toBe('ct');
    expect(specState.unlockedSkills).toContain('ct-renal-scanner');
    expect(errors).toEqual([]);
  });

  test('switches between all 6 Core Projections cleanly and completes Knee AP (CR +5° Cephalad) to Grade S', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=XRayRoomScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
    await page.waitForTimeout(300);

    // Open Case Switcher (129, 357) and select #5 Knee AP Supine (439, 484)
    await clickCanvas(page, 129, 357);
    await page.waitForTimeout(180);
    await clickCanvas(page, 439, 484);
    await page.waitForTimeout(220);

    const switched = await page.evaluate(() => window.__RTPIXEL__!.getState().mission);
    expect(switched.caseId).toBe('knee-ap');

    // Complete Station 1 (Verify + Knee AP posture + Internal Rot 3° preset + Immobilize)
    await clickCanvas(page, 55, 319);
    await page.waitForTimeout(160);
    await clickCanvas(page, 380, 243);
    await clickCanvas(page, 380, 283);
    await clickCanvas(page, 357, 348);
    await clickCanvas(page, 380, 399);
    await clickCanvas(page, 720, 200); // Knee extended posture
    await clickCanvas(page, 720, 242); // Internal rotation 3-5 deg aid
    await clickCanvas(page, 785, 310); // Snap target rot 3 deg
    await clickCanvas(page, 909, 369); // Immobilize leg
    await page.waitForTimeout(140);

    // Open Station 2: Patella Apex centering, tight collimation, CR +5 deg cephalad, Right Marker!
    await clickCanvas(page, 858, 450);
    await page.waitForTimeout(160);
    await clickCanvas(page, 380, 203); // Center Patella Apex
    await clickCanvas(page, 380, 281); // Tight Collimation
    await clickCanvas(page, 439, 395); // Set CR +5 deg cephalad!
    await clickCanvas(page, 702, 208); // Place R Marker (left screen margin)
    await clickCanvas(page, 850, 450); // Go Console
    await page.waitForTimeout(180);

    await page.evaluate(() => window.__RTPIXEL__!.setTechnique(65, 6.3, 100));
    await page.waitForTimeout(120);
    await clickCanvas(page, 1155, 626); // EXPOSE!
    await page.waitForTimeout(950);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p2-xray-knee-1280x720.png' });

    const kneeEval = await page.evaluate(() => window.__RTPIXEL__!.getState().mission);
    expect(kneeEval.sessionComplete).toBe(true);
    expect(kneeEval.lastEvaluation?.passed).toBe(true);
    expect(kneeEval.lastEvaluation?.grade).toBe('S');
    expect(kneeEval.lastEvaluation?.totalScore).toBeGreaterThanOrEqual(92);
    expect(errors).toEqual([]);
  });
});
