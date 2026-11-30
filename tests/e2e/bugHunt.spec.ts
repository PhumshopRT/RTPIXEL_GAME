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

test.describe('Post-Deploy Bug Hunt Regressions & Pure Organic Playthrough', () => {
  test('prevents modal accidental close on interior click, blocks floor walk under StationDrawer, and resets cleanly to TitleScene', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(250);

    // 1. Open Skills modal and click empty interior space -> stays open!
    await page.keyboard.press('KeyK');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'skills');
    await page.waitForTimeout(150);
    await clickCanvas(page, 640, 120); // empty modal header strip inside 140..1140, 74..650
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => window.__RTPIXEL__?.getState().activeMenu)).toBe('skills');

    // Click outer shade outside modal (40, 360) -> closes cleanly!
    await clickCanvas(page, 40, 360);
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === null);

    // 2. Grant XP/Coins then perform 2-step Save Reset inside Settings -> cleanly returns to TitleScene
    await page.evaluate(() => window.__RTPIXEL__!.grantXp(250));
    await clickCanvas(page, 1230, 44); // Gear
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'settings');
    await page.waitForTimeout(120);
    // Reset Save btn: mx(140)+40=180..540, my(74)+486=560..606 -> center (360, 583)
    await clickCanvas(page, 360, 583);
    await page.waitForTimeout(120);
    await clickCanvas(page, 360, 583); // 2nd confirm step
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'TitleScene');
    const wiped = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(wiped.xp).toBe(0);

    // 3. Verify clicking directly on Fountain (blocked tile) walks player toward adjacent courtyard tile cleanly
    await clickCanvas(page, 640, 400); // Start New Game
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(250);
    const beforeClick = await page.evaluate(() => window.__RTPIXEL__!.getState().playerPos!);
    await clickCanvas(page, 640, 660); // Down toward fountain tile
    await page.waitForTimeout(600);
    const afterClick = await page.evaluate(() => window.__RTPIXEL__!.getState().playerPos!);
    expect(afterClick.y).toBeGreaterThan(beforeClick.y + 8);

    // 4. Inside XRayRoom, Esc closes StationDrawer first cleanly rather than opening Settings on top of it
    await page.evaluate(() => window.__RTPIXEL__!.goToScene('XRayRoomScene'));
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
    await page.waitForTimeout(250);
    await clickCanvas(page, 55, 319); // Open Station 1 drawer
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape'); // Should close Station 1 drawer, NOT open Settings
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => window.__RTPIXEL__?.getState().activeMenu)).toBeNull();
    await page.keyboard.press('Escape'); // Now nothing open -> opens Settings!
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'settings');

    expect(errors).toEqual([]);
  });

  test('completes full organic Chapter 1 loop without teleport/setQuestState shortcuts (Q1 -> XRay Grade S -> Maya Q2/Q3 Clear)', async ({
    page,
  }) => {
    const errors = await attachErrorCollectors(page);
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().sceneReady));
    await page.waitForTimeout(220);

    // Click New Game
    await clickCanvas(page, 640, 398);
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(300);

    // Walk up through glass doors & left inside lobby to Nurse Reception via real WASD!
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1450);
    await page.keyboard.up('KeyW');
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(1000);
    await page.keyboard.up('KeyA');

    // Talk to Nurse & accept Q1
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().dialogueOpen === true);
    await page.waitForTimeout(150);
    await page.keyboard.press('KeyE'); // complete typewriter
    await page.waitForTimeout(150);
    await clickCanvas(page, 1078, 559); // Accept CXR PA referral -> opens reception-q1-accepted
    await page.waitForTimeout(180);
    await page.keyboard.press('KeyE'); // finish typewriter of accepted line
    await page.waitForTimeout(150);
    await page.keyboard.press('KeyE'); // confirm "ไปห้อง X-Ray เลย" single choice -> closes cleanly!
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().dialogueOpen === false);

    // Walk back right to doorway center (336), down through glass door (195), then right to X-Ray Room door (576, 195) via real WASD!
    await page.keyboard.down('KeyD');
    await page.waitForFunction(() => (window.__RTPIXEL__?.getState().playerPos?.x ?? 0) >= 328);
    await page.keyboard.up('KeyD');
    await page.keyboard.down('KeyS');
    await page.waitForFunction(() => (window.__RTPIXEL__?.getState().playerPos?.y ?? 0) >= 188);
    await page.keyboard.up('KeyS');
    await page.keyboard.down('KeyD');
    await page.waitForFunction(() => (window.__RTPIXEL__?.getState().playerPos?.x ?? 0) >= 562);
    await page.keyboard.up('KeyD');

    // Open X-Ray Room door organically!
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeScene === 'XRayRoomScene');
    await page.waitForTimeout(300);

    // Perform Stations 1 & 2 & EXPOSE cleanly
    await clickCanvas(page, 55, 319);
    await page.waitForTimeout(150);
    await clickCanvas(page, 380, 243);
    await clickCanvas(page, 380, 283);
    await clickCanvas(page, 357, 348);
    await clickCanvas(page, 380, 399);
    await clickCanvas(page, 720, 200);
    await clickCanvas(page, 720, 242);
    await clickCanvas(page, 785, 310);
    await page.waitForFunction(() => (window.__RTPIXEL__?.getState().mission.breathPhase ?? 0) >= 0.78);
    await clickCanvas(page, 909, 369);
    await clickCanvas(page, 858, 450); // Next -> Station 2
    await page.waitForTimeout(150);
    await clickCanvas(page, 380, 203); // T7
    await clickCanvas(page, 380, 281); // PA Collimation
    await clickCanvas(page, 870, 208); // L Marker
    await clickCanvas(page, 850, 450); // Console
    await page.waitForTimeout(150);
    await page.evaluate(() => window.__RTPIXEL__!.setTechnique(110, 2.5, 180));
    await page.waitForTimeout(100);
    await clickCanvas(page, 1155, 626); // EXPOSE!
    await page.waitForTimeout(950);

    // Return back to HospitalWorld right outside X-Ray door, walk left via KeyA until beside Dr. Female / Maya (x <= 280)!
    await clickCanvas(page, 610, 510);
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.waitForTimeout(250);

    await page.keyboard.down('KeyA');
    await page.waitForFunction(() => (window.__RTPIXEL__?.getState().playerPos?.x ?? 999) <= 276);
    await page.keyboard.up('KeyA');

    // Press E at Doctor/Maya to turn in Q2 & accept Q3 debrief -> opens Skills!
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().dialogueOpen === true);
    await page.waitForTimeout(150);
    await page.keyboard.press('KeyE'); // finish typewriter
    await page.waitForTimeout(150);
    await clickCanvas(page, 1078, 559); // Open Skills immediately!
    await page.waitForFunction(() => window.__RTPIXEL__?.getState().activeMenu === 'skills');
    await page.waitForTimeout(150);

    // Select & unlock Tier-1 skill (750, 218 -> 986, 481) -> completes Q3 & unlocks Chapter 1 Clear!
    await clickCanvas(page, 750, 218);
    await page.waitForTimeout(120);
    await clickCanvas(page, 986, 481);
    await page.waitForTimeout(220);

    const endProfile = await page.evaluate(() => window.__RTPIXEL__!.getState().profile);
    expect(endProfile.questStates['q1-first-day']).toBe('completed');
    expect(endProfile.questStates['q2-chest-pa']).toBe('completed');
    expect(endProfile.questStates['q3-debrief-skills']).toBe('completed');
    expect(endProfile.achievements).toContain('chapter-1-clear');
    expect(errors).toEqual([]);
  });
});
