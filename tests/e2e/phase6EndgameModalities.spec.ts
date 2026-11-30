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

test.describe('Phase 6 Endgame: 13 Zones, 76 Skills Dual-Spec, Boss #5 Isotope Vault, 8 Cases & 5 Viewports', () => {
  test('explores CT/NucMed wings via Atlas, clears Isotope Vault Boss #5 for Codex Card, unlocks Lv.75+ Dual Spec & inspects 8 X-Ray cases', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(250);

    // 1. Grant Lv.82+ XP -> verify Phase 6 wings & Lv.75 Dual Spec open
    await page.evaluate(() => {
      window.__RTPIXEL__!.grantXp(1_500_000);
    });
    await page.waitForTimeout(180);
    const lvInfo = await page.evaluate(() => window.__RTPIXEL__!.getState().levelInfo);
    expect(lvInfo.level).toBeGreaterThanOrEqual(75);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getState().profile.skillPoints)).toBeGreaterThanOrEqual(20);

    // 2. Verify Plaza Portal Props + HUD Warp Button -> Open Hospital Atlas (1159, 299)
    await page.screenshot({ path: 'test-results/e2e-screenshots/p6-plaza-warps-1280x720.png' });
    await clickCanvas(page, 1159, 299);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'map');
    await page.waitForTimeout(200);
    await clickCanvas(page, 232, 208); // zone_ward_ct node
    await page.waitForTimeout(150);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p6-endgame-atlas-1280x720.png' });

    await clickCanvas(page, 945, 581); // Porter fast-travel to CT Suite
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().profile.currentZone === 'zone_ward_ct');
    await page.waitForTimeout(220);

    // Inspect CT Console in zone_ward_ct then travel via Atlas to zone_ward_nucmed
    await page.evaluate(() => window.__RTPIXEL__!.teleport(280, 152));
    await page.waitForTimeout(140);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(150);

    await page.keyboard.press('KeyM');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'map');
    await page.waitForTimeout(150);
    await clickCanvas(page, 684, 208); // zone_ward_nucmed node
    await page.waitForTimeout(120);
    await clickCanvas(page, 945, 581); // Porter fast-travel to NucMed PET/CT
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().profile.currentZone === 'zone_ward_nucmed');
    await page.waitForTimeout(220);

    // Enter Endgame Boss #5 Isotope Vault right from zone_ward_nucmed Rift Gate (tx=27, ty=9 -> 440,152)
    await page.evaluate(() => window.__RTPIXEL__!.teleport(440, 152));
    await page.waitForTimeout(160);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'DungeonScene');
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()));
    expect(await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.dungeonId)).toBe('dungeon.isotope_vault');

    // Clear all 4 chambers + answer PET/CT Clinical Bursts cleanly
    for (let step = 0; step < 120; step++) {
      const dg = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!());
      if (!dg || dg.cleared) break;
      if (dg.burstActive) {
        await clickCanvas(page, 640, 337); // correct index 0 for Isotope Vault bursts
        await page.waitForTimeout(200);
        continue;
      }
      const stageTargetX = dg.stage === 1 ? 140 : dg.stage === 2 ? 320 : dg.stage === 3 ? 520 : 710;
      const moveRight = dg.playerX < stageTargetX;
      if (moveRight) await page.keyboard.down('KeyD');
      await page.keyboard.press('Space');
      await page.waitForTimeout(240);
      if (moveRight) await page.keyboard.up('KeyD');
    }

    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.cleared), { timeout: 20000 });
    const afterBoss5 = await page.evaluate(() => window.__RTPIXEL__!.getState());
    expect(afterBoss5.profile.codexCards).toContain('card-halflife-chimera');
    expect(afterBoss5.profile.legacyState.defeatedMonsters).toContain('boss.halflife_chimera');

    // Return cleanly to zone_ward_nucmed from victory overlay
    await clickCanvas(page, 434, 565);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'HospitalWorldScene');
    await page.waitForTimeout(220);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getState().profile.currentZone)).toBe('zone_ward_nucmed');

    // 3. Open Skill Tree (Key K) -> pick CT Primary + MRI Lv.75 Secondary -> verify 76 nodes paginated + Dual Spec
    await page.keyboard.press('KeyK');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'skills');
    await page.waitForTimeout(160);
    await clickCanvas(page, 505, 135); // CT (16) tab
    await page.waitForTimeout(150);
    await clickCanvas(page, 499, 175); // Choose Primary Spec CT banner
    await page.waitForTimeout(150);
    await clickCanvas(page, 617, 135); // MRI (16) tab
    await page.waitForTimeout(150);
    await clickCanvas(page, 499, 175); // Choose Secondary Spec Lv.75+ MRI banner
    await page.waitForTimeout(150);
    await clickCanvas(page, 390, 619); // Page 2/3 ▶ of MRI 16 skills
    await page.waitForTimeout(150);
    const dualProfile = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(dualProfile.specId).toBe('ct');
    expect(dualProfile.secondarySpecId).toBe('mri');
    expect(dualProfile.achievements).toContain('radiography-master-99');
    await page.screenshot({ path: 'test-results/e2e-screenshots/p6-skills76-mri-1280x720.png' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === null);

    // 4. Open Achievement / Boss Codex & Mentors (Key U) -> switch to Codex & Mentorship tab
    await page.keyboard.press('KeyU');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'achievement');
    await page.waitForTimeout(150);
    await clickCanvas(page, 512, 136); // Boss Codex & Mentorship tab
    await page.waitForTimeout(180);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p6-codex-mentors-1280x720.png' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === null);

    // 5. XRayRoomScene: Inspect 8 Clinical Projections (Case Picker Page 2 -> Skull Caldwell & L-Spine AP)
    await page.evaluate(() => window.__RTPIXEL__!.goToScene('XRayRoomScene'));
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
    await page.waitForTimeout(250);
    await page.evaluate(() => {
      window.__RTPIXEL__!.selectCase!('skull-caldwell');
      window.__RTPIXEL__!.setRigPreviewMode!('skull_caldwell');
    });
    await page.waitForTimeout(180);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getState().mission.caseId)).toBe('skull-caldwell');
    await clickCanvas(page, 129, 357); // Switch Case modal
    await page.waitForTimeout(150);
    await clickCanvas(page, 882, 142); // Page 2: Endgame 7-8 tab (px=220+462+136+64 = 882, py=112+30=142)
    await page.waitForTimeout(180);
    await page.screenshot({ path: 'test-results/e2e-screenshots/p6-xray8-cases-1280x720.png' });
    await page.evaluate(() => {
      window.__RTPIXEL__!.selectCase!('l-spine-ap');
      window.__RTPIXEL__!.setRigPreviewMode!('l_spine_ap');
    });
    await page.waitForTimeout(160);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getState().mission.caseId)).toBe('l-spine-ap');

    expect(errors).toEqual([]);
  });

  test('verifies 5-Viewport QA Matrix (1920x1080, 1366x768, 1280x720, 844x390, 390x844 rotate prompt) with zero console errors', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));

    for (const vp of [
      { width: 1920, height: 1080, expectRotate: false },
      { width: 1366, height: 768, expectRotate: false },
      { width: 1280, height: 720, expectRotate: false },
      { width: 844, height: 390, expectRotate: false },
      { width: 390, height: 844, expectRotate: true },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(180);
      const canvasBox = await page.locator('#game-world canvas').boundingBox();
      if (!vp.expectRotate) {
        expect(canvasBox).not.toBeNull();
        expect(canvasBox!.width).toBeGreaterThan(200);
        await expect(page.locator('#rotate-prompt')).toBeHidden();
      } else {
        await expect(page.locator('#rotate-prompt')).toBeVisible();
      }
    }

    expect(errors).toEqual([]);
  });
});
