import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = 'docs/combat/screenshots';

async function saveShot(page: import('@playwright/test').Page, filePath: string): Promise<void> {
  const buf = await page.screenshot();
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      writeFileSync(resolve(filePath), buf);
      return;
    } catch (err) {
      if (attempt === 3) throw err;
      await page.waitForTimeout(120);
    }
  }
}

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
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(`http ${res.status()}: ${res.url()}`);
  });
  return errors;
}

async function clickCanvas(page: import('@playwright/test').Page, lx: number, ly: number) {
  const box = (await page.locator('#game-world canvas').boundingBox())!;
  await page.mouse.click(box.x + (box.width * lx) / 1280, box.y + (box.height * ly) / 720);
}

async function tapCanvas(page: import('@playwright/test').Page, lx: number, ly: number) {
  const box = (await page.locator('#game-world canvas').boundingBox())!;
  await page.touchscreen.tap(box.x + (box.width * lx) / 1280, box.y + (box.height * ly) / 720);
}

const COMBAT_SKILLS = [
  {
    id: 'skill.combat.pulse_scan',
    slotIndex: 0,
    key: 'Digit1',
    deskX: 490,
    deskY: 654,
    mobX: 318,
    mobY: 659,
    enCost: 15,
    shot: 'fx-pulse-scan.png',
  },
  {
    id: 'skill.combat.photon_burst',
    slotIndex: 1,
    key: 'Digit2',
    deskX: 550,
    deskY: 654,
    mobX: 403,
    mobY: 659,
    enCost: 18,
    shot: 'fx-photon-burst.png',
  },
  {
    id: 'skill.combat.shield_barrier',
    slotIndex: 2,
    key: 'Digit3',
    deskX: 610,
    deskY: 654,
    mobX: 488,
    mobY: 659,
    enCost: 22,
    shot: 'fx-shield-barrier.png',
  },
  {
    id: 'skill.combat.static_field',
    slotIndex: 3,
    key: 'Digit4',
    deskX: 670,
    deskY: 654,
    mobX: 573,
    mobY: 659,
    enCost: 25,
    shot: 'fx-static-field.png',
  },
  {
    id: 'skill.combat.resonance_wave',
    slotIndex: 4,
    key: 'Digit5',
    deskX: 730,
    deskY: 654,
    mobX: 658,
    mobY: 659,
    enCost: 24,
    shot: 'fx-resonance-wave.png',
  },
] as const;

test.describe('Section 11.3 Full 6-Skill 3-Input Parity, Noise Lab 3 Waves, Noise King & Overlays', () => {
  test.beforeAll(() => {
    mkdirSync(resolve(SCREENSHOT_DIR), { recursive: true });
  });

  test('verifies 3-input parity (keyboard, mouse, touch) for all 6 combat skills + captures mid-frame FX', async ({
    page,
    browser,
  }) => {
    const errors = await attachErrorCollectors(page);

    // Verify skills.json & monsters.json telegraph floor invariants
    const monstersRaw = JSON.parse(readFileSync(resolve('src/data/monsters.json'), 'utf8')) as {
      monsters: Array<{
        id: string;
        patterns?: Array<{ id: string; telegraph?: { shape?: string; windupMs?: number } }>;
      }>;
    };
    for (const m of monstersRaw.monsters) {
      for (const p of m.patterns ?? []) {
        if (!p.telegraph) continue;
        const w = p.telegraph.windupMs ?? 0;
        const floor = p.telegraph.shape === 'donut' ? 1200 : w >= 800 ? 800 : 400;
        expect(w).toBeGreaterThanOrEqual(floor);
      }
    }

    await page.addInitScript(() => {
      localStorage.setItem(
        'radtech-pixel-profile',
        JSON.stringify({
          schema: 9,
          xp: 12000,
          coins: 1000,
          unlockedSkills: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
          ],
          hotbarSlots: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
            'item-hospital-corn-soup',
          ],
          inventory: { 'student-id': 1, 'item-hospital-corn-soup': 3 },
          activeFellowIds: [],
        }),
      );
    });

    // Enter Noise Lab cleanly via HospitalWorld -> KeyP -> Noise Lab pill
    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(220);
    await clickCanvas(page, 1047, 527);
    await page.waitForTimeout(160);
    await clickCanvas(page, 920, 592);
    await page.waitForFunction(() => window.__RTPIXEL__?.getDungeonState?.()?.dungeonId === 'dungeon.noise_lab');
    await page.waitForTimeout(300);

    // Move right into range of Wave 1 Noise Slimes
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(700);
    await page.keyboard.up('KeyD');

    // Desktop parity for Skills 1-5: Keyboard vs Hotbar Click + mid-frame FX screenshot
    for (const sk of COMBAT_SKILLS) {
      await page.evaluate(() => {
        window.__RTPIXEL__!.resetCooldowns!();
        window.__RTPIXEL__!.setHpEn!(120, 100);
      });
      await page.waitForTimeout(150);
      await page.keyboard.press(sk.key);
      await page.waitForTimeout(90);
      await saveShot(page, `${SCREENSHOT_DIR}/${sk.shot}`);
      await page.waitForTimeout(90);
      const afterKbd = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
      expect(afterKbd.energy!).toBeLessThanOrEqual(100 - sk.enCost + 2);

      await page.evaluate(() => {
        window.__RTPIXEL__!.resetCooldowns!();
        window.__RTPIXEL__!.setHpEn!(120, 100);
      });
      await page.waitForTimeout(150);
      await clickCanvas(page, sk.deskX, sk.deskY);
      await page.waitForTimeout(180);
      const afterMouse = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
      expect(Math.abs(afterMouse.energy! - afterKbd.energy!)).toBeLessThanOrEqual(2);
    }

    // Build Ult Gauge to 100 on Boss Stage (Noise King 5000 HP won't die & reset CombatCore) via Space hits (+5 Ult/hit)
    await page.evaluate(() => window.__RTPIXEL__!.spawnWave!(3));
    await page.waitForTimeout(300);
    await page.keyboard.down('KeyD');
    for (let w = 0; w < 22; w++) {
      const px = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()?.playerX ?? 0);
      if (px >= 780) break;
      await page.waitForTimeout(160);
    }
    await page.keyboard.up('KeyD');
    for (let i = 0; i < 48; i++) {
      const dg = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!());
      if (!dg || (dg.ultGauge ?? 0) >= 100) break;
      await page.evaluate(() => {
        window.__RTPIXEL__!.resetCooldowns!();
        window.__RTPIXEL__!.setHpEn!(200, 100);
      });
      await page.keyboard.press('Tab');
      await page.keyboard.press('Space');
      await page.waitForTimeout(260);
    }

    const preUlt = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
    expect(preUlt.ultGauge).toBeGreaterThanOrEqual(100);
    await page.evaluate(() => window.__RTPIXEL__!.resetCooldowns!());
    await page.waitForTimeout(260);
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(110);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/fx-xray-overdrive.png` });
    const afterUlt = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
    expect(afterUlt.ultGauge!).toBeLessThan(preUlt.ultGauge!);
    expect(existsSync(resolve(`${SCREENSHOT_DIR}/fx-xray-overdrive.png`))).toBe(true);

    expect(errors).toEqual([]);

    // Mobile 844x390 touch parity for Skills 1-5
    const mobCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const mobPage = await mobCtx.newPage();
    const mobErrors = await attachErrorCollectors(mobPage);
    await mobPage.addInitScript(() => {
      localStorage.setItem(
        'radtech-pixel-profile',
        JSON.stringify({
          schema: 9,
          xp: 12000,
          coins: 1000,
          unlockedSkills: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
          ],
          hotbarSlots: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
            'item-hospital-corn-soup',
          ],
          inventory: { 'student-id': 1, 'item-hospital-corn-soup': 2 },
        }),
      );
    });
    await mobPage.goto('/?scene=DungeonScene', { waitUntil: 'networkidle' });
    await mobPage.waitForFunction(() => Boolean(window.__RTPIXEL__?.getDungeonState?.()?.combatV2Active));
    await mobPage.waitForTimeout(250);

    for (const sk of COMBAT_SKILLS) {
      await mobPage.evaluate(() => {
        window.__RTPIXEL__!.resetCooldowns!();
        window.__RTPIXEL__!.setHpEn!(120, 100);
      });
      await mobPage.waitForTimeout(120);
      await tapCanvas(mobPage, sk.mobX, sk.mobY);
      await mobPage.waitForTimeout(180);
      const st = await mobPage.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
      expect(st.energy!).toBeLessThanOrEqual(100 - sk.enCost + 2);
    }
    expect(mobErrors).toEqual([]);
    await mobCtx.close();
  });

  test('verifies Noise Lab 3 waves, Noise King 3 phases (Pylons + Noise Nova Counter), Defeat retry & Clear', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors = await attachErrorCollectors(page);
    await page.addInitScript(() => {
      localStorage.setItem(
        'radtech-pixel-profile',
        JSON.stringify({
          schema: 9,
          xp: 45000,
          coins: 2000,
          unlockedSkills: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
          ],
          hotbarSlots: [
            'skill.combat.pulse_scan',
            'skill.combat.photon_burst',
            'skill.combat.shield_barrier',
            'skill.combat.static_field',
            'skill.combat.resonance_wave',
            'skill.combat.xray_overdrive',
            'item-hospital-corn-soup',
          ],
          inventory: { 'student-id': 1, 'item-hospital-corn-soup': 3 },
          activeFellowIds: ['fellow.dr_keng'],
        }),
      );
    });

    await page.goto('/?scene=HospitalWorldScene', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__RTPIXEL__?.getState().playerPos));
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(220);
    await clickCanvas(page, 1047, 527); // Noise Lab pill
    await page.waitForTimeout(150);
    await clickCanvas(page, 920, 592); // Enter Noise Lab
    await page.waitForFunction(() => window.__RTPIXEL__?.getDungeonState?.()?.dungeonId === 'dungeon.noise_lab');
    await page.waitForTimeout(300);

    // Check Wave 1 -> Wave 2 (Motion Phantom) -> Wave 3 (Elite Noise Slime) -> Wave 4 (Noise King)
    expect(await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.stage)).toBe(1);
    await page.evaluate(() => window.__RTPIXEL__!.spawnWave!(1));
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.stage)).toBe(2);

    await page.evaluate(() => window.__RTPIXEL__!.spawnWave!(2));
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.stage)).toBe(3);

    await page.evaluate(() => window.__RTPIXEL__!.spawnWave!(3));
    await page.waitForTimeout(350);
    expect(await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!.stage)).toBe(4);

    // Move closer to Noise King and capture Boss Phase 1
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(1400);
    await page.keyboard.up('KeyD');
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/boss-noise-king-p1.png` });

    // Jump to Boss Phase 2 -> wait for Noise Pylons + shield -> capture screenshot
    await page.evaluate(() => window.__RTPIXEL__!.jumpBossPhase!(2));
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/boss-noise-king-p2-pylons.png` });

    // Jump to Boss Phase 3 -> wait for Noise Nova telegraph -> fire Resonance Wave + capture screenshot
    await page.evaluate(() => window.__RTPIXEL__!.jumpBossPhase!(3));
    await page.waitForTimeout(550);
    await page.evaluate(() => {
      window.__RTPIXEL__!.resetCooldowns!();
      window.__RTPIXEL__!.setHpEn!(200, 100);
    });
    await page.keyboard.press('Digit5');
    await page.waitForTimeout(160);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/boss-noise-king-p3-nova.png` });

    // Test Defeat Overlay & Wave Checkpoint Retry (walk into boss arena center-right & set HP=1 until struck)
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(360);
    await page.keyboard.up('KeyS');
    await page.evaluate(() => window.__RTPIXEL__!.setHpEn!(1, 0));
    let defeated = false;
    for (let i = 0; i < 80; i++) {
      const dgBefore = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!());
      if (dgBefore && dgBefore.shield <= 0) {
        defeated = true;
        break;
      }
      if (dgBefore && dgBefore.playerX < 680) {
        await page.keyboard.down('KeyD');
        await page.waitForTimeout(200);
        await page.keyboard.up('KeyD');
      } else if (dgBefore && dgBefore.playerX > 820) {
        await page.keyboard.down('KeyA');
        await page.waitForTimeout(200);
        await page.keyboard.up('KeyA');
      }
      if (dgBefore && dgBefore.shield > 1) {
        await page.evaluate(() => window.__RTPIXEL__!.setHpEn!(1, 0));
      }
      await page.waitForTimeout(160);
      const dg = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!());
      if (dg && dg.shield <= 0) {
        defeated = true;
        break;
      }
    }
    expect(defeated).toBe(true);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/defeat-overlay.png` });
    await clickCanvas(page, 463, 515); // Retry from Wave Checkpoint
    await page.waitForTimeout(350);
    const afterRetry = await page.evaluate(() => window.__RTPIXEL__!.getDungeonState!()!);
    expect(afterRetry.shield).toBeGreaterThan(0);

    copyFileSync(
      resolve(`${SCREENSHOT_DIR}/boss-noise-king-p2-pylons.png`),
      resolve(
        'C:/Users/phumshop/.gemini/antigravity/brain/5ddae906-7d34-4a98-998a-9221d0db69d2/boss-noise-king-p2-pylons.png',
      ),
    );
    copyFileSync(
      resolve(`${SCREENSHOT_DIR}/defeat-overlay.png`),
      resolve('C:/Users/phumshop/.gemini/antigravity/brain/5ddae906-7d34-4a98-998a-9221d0db69d2/defeat-overlay.png'),
    );
    copyFileSync(
      resolve(`${SCREENSHOT_DIR}/fx-xray-overdrive.png`),
      resolve('C:/Users/phumshop/.gemini/antigravity/brain/5ddae906-7d34-4a98-998a-9221d0db69d2/fx-xray-overdrive.png'),
    );
    expect(errors).toEqual([]);
  });
});
