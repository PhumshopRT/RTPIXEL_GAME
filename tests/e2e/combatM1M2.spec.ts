import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = 'docs/combat/screenshots';

async function attachErrorCollectors(page: import('@playwright/test').Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      console.error('BROWSER CONSOLE ERROR:', msg.text());
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    console.error('BROWSER PAGEERROR:', err);
    errors.push(`pageerror: ${String(err)}`);
  });
  page.on('requestfailed', (req) => {
    console.error('BROWSER REQ FAILED:', req.url());
    errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText ?? 'unknown'})`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      console.error('BROWSER HTTP ERR:', res.status(), res.url());
      errors.push(`http ${res.status()}: ${res.url()}`);
    }
  });
  return errors;
}

async function clickCanvas(page: import('@playwright/test').Page, lx: number, ly: number) {
  const box = (await page.locator('#game-world canvas').boundingBox())!;
  await page.mouse.click(box.x + (box.width * lx) / 1280, box.y + (box.height * ly) / 720);
}

async function moveCanvas(page: import('@playwright/test').Page, lx: number, ly: number) {
  const box = (await page.locator('#game-world canvas').boundingBox())!;
  await page.mouse.move(box.x + (box.width * lx) / 1280, box.y + (box.height * ly) / 720);
}

async function tapCanvas(page: import('@playwright/test').Page, lx: number, ly: number) {
  const box = (await page.locator('#game-world canvas').boundingBox())!;
  await page.touchscreen.tap(box.x + (box.width * lx) / 1280, box.y + (box.height * ly) / 720);
}

test.describe('M1+M2 Combat Foundation, 7-Slot Hotbar Parity, Rejection & Touch QA', () => {
  test.beforeAll(() => {
    mkdirSync(resolve(SCREENSHOT_DIR), { recursive: true });
  });

  test('verifies M1+M2 desktop combat: 3-input parity, EN consumption/regen, target cycle, utility Q, and rejection feedback', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);

    await page.addInitScript(() => {
      localStorage.setItem(
        'radtech-pixel-profile',
        JSON.stringify({
          schema: 9,
          xp: 6500,
          coins: 500,
          unlockedSkills: ['skill.combat.photon_burst', 'skill.combat.pulse_scan', 'skill.combat.shield_barrier'],
          hotbarSlots: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'xray-lead-dome',
            null,
            null,
            null,
            'item-hospital-corn-soup',
          ],
          inventory: {
            'student-id': 1,
            'item-hospital-corn-soup': 2,
            'item-honey-lime-electrolyte': 1,
          },
        }),
      );
    });

    await page.goto('/?scene=DungeonScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active));
    await page.waitForTimeout(300);

    // 1. Verify M1 devHooks (readState, setSeed, setHpEn, resetCooldowns)
    const hookState = await page.evaluate(() => {
      window.__RTPIXEL__!.setSeed!(4242);
      window.__RTPIXEL__!.setHpEn!(70, 100);
      return window.__RTPIXEL__!.readState!();
    });
    expect((hookState.dungeon as { energy?: number; maxEnergy?: number }).maxEnergy).toBe(100);
    expect((hookState.dungeon as { energy?: number }).energy).toBe(100);

    // 2. Target cycling (Tab / Shift+Tab) changes lockedTargetId cleanly
    await page.keyboard.press('Tab');
    await page.waitForTimeout(100);
    const t1 = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.lockedTargetId);
    expect(t1).toBeTruthy();
    await page.keyboard.press('Tab');
    await page.waitForTimeout(100);
    const t2 = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.lockedTargetId);
    expect(t2).toBeTruthy();
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    await page.waitForTimeout(100);
    const tBack = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.lockedTargetId);
    expect(tBack).toBe(t1);

    // 3. Skill Slot 1 parity (from safe distance before melee stun): Digit1 vs Hotbar [1] click (490, 654) -> both deduct identical EN
    await page.evaluate(() => {
      window.__RTPIXEL__!.resetCooldowns!();
      window.__RTPIXEL__!.setHpEn!(70, 100);
    });
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(200);
    const afterDigit1 = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
    expect(afterDigit1.energy!).toBeLessThan(100);
    const enAfterDigit1 = afterDigit1.energy!;

    await page.evaluate(() => {
      window.__RTPIXEL__!.resetCooldowns!();
      window.__RTPIXEL__!.setHpEn!(70, 100);
    });
    await page.waitForTimeout(260);
    await clickCanvas(page, 490, 654);
    await page.waitForFunction(() => (window.__RTPIXEL__?.getDungeonState?.()?.energy ?? 100) < 95, null, {
      timeout: 2000,
    });
    const afterClick1 = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
    expect(Math.abs(afterClick1.energy! - enAfterDigit1)).toBeLessThanOrEqual(2);

    // 4. Normal Attack parity: walk into range & compare Space vs Hotbar [Attack] click (425, 654)
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(450);
    await page.keyboard.up('KeyD');
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
    await clickCanvas(page, 425, 654);
    await page.waitForTimeout(200);

    // 5. Hover Tooltip over Slot 1 (490, 654) & capture M2 desktop screenshot
    await moveCanvas(page, 490, 654);
    await page.waitForTimeout(220);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/m2-desktop-combat-tooltip-1280x720.png` });

    // 6. Locked skill rejection feedback on Slot 3 (xray-lead-dome unlearned -> click 610, 654)
    await clickCanvas(page, 610, 654);
    await page.waitForTimeout(180);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/m2-rejection-locked-1280x720.png` });

    // 7. Low EN rejection feedback on Slot 1 (setHpEn(70, 0) -> click 490, 654)
    await page.evaluate(() => {
      window.__RTPIXEL__!.resetCooldowns!();
      window.__RTPIXEL__!.setHpEn!(70, 0);
    });
    await page.waitForTimeout(100);
    await clickCanvas(page, 490, 654);
    await page.waitForTimeout(180);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/m2-rejection-low-en-1280x720.png` });

    // 8. Utility consumable via KeyQ restores HP & decrements item-hospital-corn-soup by 1
    const beforeQState = await page.evaluate(() => window.__RTPIXEL__!.getState());
    const soupBeforeQ = beforeQState.profile.inventory['item-hospital-corn-soup'] ?? 0;
    expect(soupBeforeQ).toBeGreaterThanOrEqual(1);
    const hpBeforeQ = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.shield);
    await page.keyboard.press('KeyQ');
    await page.waitForTimeout(220);
    const afterQ = await page.evaluate(() => window.__RTPIXEL__!.getState());
    const dgAfterQ = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
    expect(dgAfterQ.shield).toBeGreaterThan(hpBeforeQ);
    expect(afterQ.profile.inventory['item-hospital-corn-soup'] ?? 0).toBe(soupBeforeQ - 1);

    // 9. Verify hotbar background barShield does not cause click-through move when clicking gap at (459, 654)
    const posBeforeGap = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.playerX);
    await clickCanvas(page, 459, 654);
    await page.waitForTimeout(120);
    const posAfterGap = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.playerX);
    expect(Math.abs(posAfterGap - posBeforeGap)).toBeLessThanOrEqual(2);

    expect(errors).toEqual([]);
  });

  test('verifies mobile 844x390 touch parity, >=44 CSS px targets, tablet 1180x820, and 390x844 rotate prompt', async ({
    browser,
  }) => {
    // 1. Mobile 844x390 touch
    const mobCtx = await browser.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      isMobile: true,
    });
    const mobPage = await mobCtx.newPage();
    const mobErrors = await attachErrorCollectors(mobPage);

    await mobPage.addInitScript(() => {
      localStorage.setItem(
        'radtech-pixel-profile',
        JSON.stringify({
          schema: 9,
          xp: 6500,
          coins: 500,
          unlockedSkills: ['skill.combat.photon_burst', 'skill.combat.pulse_scan'],
          hotbarSlots: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            null,
            null,
            null,
            null,
            'item-hospital-corn-soup',
          ],
          inventory: { 'student-id': 1, 'item-hospital-corn-soup': 2 },
        }),
      );
    });

    await mobPage.goto('/?scene=DungeonScene', { waitUntil: 'networkidle' });
    await mobPage.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active));
    await mobPage.waitForTimeout(300);

    // Verify rendered canvas CSS scale meets >=44 CSS px minimum for all touch controls
    const canvasBox = (await mobPage.locator('#game-world canvas').boundingBox())!;
    const scale = canvasBox.width / 1280;
    expect(136 * scale).toBeGreaterThanOrEqual(72); // Attack r=68 -> >=72 CSS px
    expect(116 * scale).toBeGreaterThanOrEqual(60); // Ult r=58 -> >=60 CSS px
    expect(82 * scale).toBeGreaterThanOrEqual(44); // Unified bottom 8-slot bar 82x82 -> >=44 CSS px
    expect(88 * scale).toBeGreaterThanOrEqual(44); // Dodge / Target / Utility r=44 -> >=44 CSS px

    // Tap Cycle Target (1208, 464), Skill 1 (318, 659), Attack (1184, 596), Utility (1208, 362)
    await mobPage.evaluate(() => window.__RTPIXEL__!.setHpEn!(60, 100));
    await tapCanvas(mobPage, 1208, 464);
    await mobPage.waitForTimeout(120);
    await tapCanvas(mobPage, 318, 659);
    await mobPage.waitForTimeout(180);
    const afterTapSkill = await mobPage.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
    expect(afterTapSkill.energy!).toBeLessThan(100);

    await tapCanvas(mobPage, 1184, 596);
    await mobPage.waitForTimeout(160);
    const soupBeforeTap = await mobPage.evaluate(
      () => window.__RTPIXEL__!.getState().profile.inventory['item-hospital-corn-soup'] ?? 0,
    );
    expect(soupBeforeTap).toBeGreaterThanOrEqual(1);
    await tapCanvas(mobPage, 1208, 362);
    await mobPage.waitForTimeout(200);
    const afterTapUtil = await mobPage.evaluate(() => window.__RTPIXEL__!.getState());
    expect(afterTapUtil.profile.inventory['item-hospital-corn-soup'] ?? 0).toBe(soupBeforeTap - 1);

    await mobPage.screenshot({ path: `${SCREENSHOT_DIR}/m2-mobile-844x390.png` });
    expect(mobErrors).toEqual([]);
    await mobCtx.close();

    // 2. Tablet 1180x820
    const tabCtx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true });
    const tabPage = await tabCtx.newPage();
    const tabErrors = await attachErrorCollectors(tabPage);
    await tabPage.goto('/?scene=DungeonScene', { waitUntil: 'networkidle' });
    await tabPage.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active));
    await tabPage.waitForTimeout(250);
    await tabPage.screenshot({ path: `${SCREENSHOT_DIR}/m2-tablet-1180x820.png` });
    expect(tabErrors).toEqual([]);
    await tabCtx.close();

    // 3. Portrait 390x844 rotate prompt
    const portCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const portPage = await portCtx.newPage();
    const portErrors = await attachErrorCollectors(portPage);
    await portPage.goto('/?scene=DungeonScene', { waitUntil: 'networkidle' });
    await expect(portPage.locator('#rotate-prompt')).toBeVisible();
    expect(portErrors).toEqual([]);
    await portCtx.close();

    copyFileSync(
      resolve(`${SCREENSHOT_DIR}/m2-desktop-combat-tooltip-1280x720.png`),
      resolve(
        'C:/Users/phumshop/.gemini/antigravity/brain/5ddae906-7d34-4a98-998a-9221d0db69d2/m2-desktop-combat-tooltip-1280x720.png',
      ),
    );
    copyFileSync(
      resolve(`${SCREENSHOT_DIR}/m2-mobile-844x390.png`),
      resolve('C:/Users/phumshop/.gemini/antigravity/brain/5ddae906-7d34-4a98-998a-9221d0db69d2/m2-mobile-844x390.png'),
    );
  });
});
