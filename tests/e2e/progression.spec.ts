import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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

test.describe('Phase 4 Progression, Skill Tree DAG, Menus & Schema-5 E2E', () => {
  test('levels up via XP, unlocks rp-alara-heart skill in DAG, sees +1 heart (4) in XRayRoom, completes quiz, switches locale, and persists across reload', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(300);

    // 1. Earn EXP to reach Lv.2 (1 SP) and complete Q1/Q2 prereq for Maya Q3 debrief
    await page.evaluate(() => {
      window.__RTPIXEL__!.grantXp(120);
      window.__RTPIXEL__!.setQuestState('q1-first-day', 'completed');
      window.__RTPIXEL__!.setQuestState('q2-chest-pa', 'completed');
      window.__RTPIXEL__!.setQuestState('q3-debrief-skills', 'active');
    });

    // 2. Open Skills modal via K shortcut (or dock button at 181,654)
    await page.keyboard.press('KeyK');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'skills');
    await page.waitForTimeout(250);

    // Select rp-alara-heart node (Tier 1, col 3 -> center ~750, 218)
    await clickCanvas(page, 750, 218);
    await page.waitForTimeout(180);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p4-skill-tree.png' });

    // Confirm unlock button (986, 481)
    await clickCanvas(page, 986, 481);
    await page.waitForTimeout(250);

    const afterSkill = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(afterSkill.profile.unlockedSkills).toContain('rp-alara-heart');
    expect(afterSkill.profile.achievements).toContain('skill-apprentice');

    // Close modal cleanly with Esc
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === null);

    // 3. Open Learning modal & pass Lesson 2 (Radiation Safety Quiz -> completes S2 + safety-scholar!)
    await page.keyboard.press('KeyL');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'learning');
    await page.waitForTimeout(200);
    await clickCanvas(page, 330, 272); // Select Lesson 2 (Radiation Safety)
    await page.waitForTimeout(150);
    await clickCanvas(page, 658, 564); // Start Quiz (3 Qs)
    await page.waitForTimeout(150);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p4-learning-quiz.png' });
    await clickCanvas(page, 800, 334); // Q1: Choice 0 (ALARA)
    await page.waitForTimeout(120);
    await clickCanvas(page, 800, 404); // Q2: Choice 1 (Justify)
    await page.waitForTimeout(120);
    await clickCanvas(page, 800, 404); // Q3: Choice 1 (Retakes waste dose)
    await page.waitForTimeout(220);

    const afterQuiz = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(afterQuiz.completedLessons).toContain('lesson-safety-alara');
    expect(afterQuiz.questStates['s2-safety-board']).toBe('completed');
    expect(afterQuiz.achievements).toContain('safety-scholar');
    await page.keyboard.press('Escape');

    // 4. Open Settings via Gear (1230, 44), switch Language to EN, verify HUD updates live
    await clickCanvas(page, 1230, 44);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'settings');
    await page.waitForTimeout(150);
    // English button at mx(140)+530=670, my(74)+166=240, 100x40 -> center (720, 260)
    await clickCanvas(page, 720, 260);
    await page.waitForTimeout(180);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getState().profile.settings.locale)).toBe('en');
    await page.keyboard.press('Escape');

    // 5. Enter XRayRoomScene -> observable skill effect: 4 ALARA retake hearts instead of 3!
    await page.evaluate(() => window.__RTPIXEL__!.goToScene('XRayRoomScene'));
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
    await page.waitForTimeout(250);
    const xrayMission = await page.evaluate(() => window.__RTPIXEL__!.getState().mission);
    expect(xrayMission.maxHearts).toBe(4);
    expect(xrayMission.heartsRemaining).toBe(4);

    // 6. Full browser reload verifies persistence of unlockedSkills & locale!
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState()));
    const reloaded = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(reloaded.unlockedSkills).toContain('rp-alara-heart');
    expect(reloaded.settings.locale).toBe('en');
    expect(reloaded.completedLessons).toContain('lesson-safety-alara');

    expect(errors).toEqual([]);
  });

  test('migrates real tests/fixtures/schema5.json end-to-end across boot reload with zero errors', async ({ page }) => {
    const errors = await attachErrorCollectors(page);
    const schema5Raw = readFileSync(resolve('tests/fixtures/schema5.json'), 'utf8');

    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'TitleScene');
    await page.evaluate((raw) => {
      localStorage.setItem('radtech-pixel-profile', raw);
    }, schema5Raw);

    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(300);

    const migrated = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(migrated.profile.schema).toBe(10);
    expect(migrated.profile.xp).toBe(140);
    expect(migrated.profile.coins).toBe(680);
    expect(migrated.profile.skillPoints).toBe(3); // 1 + 2 refunded legacy skills
    expect(migrated.profile.questStates['q1-first-day']).toBe('completed');
    expect(migrated.profile.questStates['s1-garden-marker']).toBe('completed');
    expect(migrated.profile.achievements).toContain('first-exposure');
    expect(migrated.profile.inventory['student-id']).toBeGreaterThanOrEqual(1);
    expect(migrated.playerPos).toBeTruthy();

    expect(errors).toEqual([]);
  });
});
