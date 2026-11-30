import Phaser from 'phaser';

export type TelegraphShapeKind = 'circle' | 'line' | 'cross' | 'donut' | 'cone';

function quantize(val: number, step: number, min: number, max: number): number {
  const clamped = Math.max(min, Math.min(max, val));
  return Math.max(min, Math.round(clamped / step) * step);
}

function hexCss(colorHex: number): string {
  return `#${(colorHex & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** Pre-bakes and caches a 1-3px square pixel texture for Phaser.CANVAS-safe particle bursts. */
export function ensurePixelSwatchTexture(scene: Phaser.Scene, size: 1 | 2 | 3, colorHex: number): string | null {
  const key = `__fx_px_${size}_${(colorHex & 0xffffff).toString(16).padStart(6, '0')}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return null;
  const ctx = tex.getContext();
  ctx.fillStyle = hexCss(colorHex);
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
  return key;
}

/** Pre-bakes a crisp pixel-art target reticle ring with cardinal corner brackets. */
export function ensureTargetReticleTexture(scene: Phaser.Scene): string | null {
  const key = '__fx_target_reticle_48';
  if (scene.textures.exists(key)) return key;
  const size = 48;
  const tex = scene.textures.createCanvas(key, size, size);
  if (!tex) return null;
  const ctx = tex.getContext();
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);
  // Subtle dark rim for readability on bright floors
  ctx.strokeStyle = 'rgba(20, 26, 51, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(c, c + 4, 18, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Gold dashed ground ring
  ctx.strokeStyle = '#ffd447';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.ellipse(c, c + 4, 18, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 4 pixel corner ticks (cyan accent)
  ctx.fillStyle = '#52cfff';
  ctx.fillRect(4, c - 4, 5, 2);
  ctx.fillRect(size - 9, c - 4, 5, 2);
  ctx.fillStyle = '#ffd447';
  ctx.fillRect(c - 1, 8, 2, 4);
  ctx.fillRect(c - 1, size - 6, 2, 4);

  tex.refresh();
  return key;
}

/**
 * Pre-bakes reusable, colorblind-safe telegraph textures (outline+pattern base + progress fill)
 * so DungeonScene/FxManager never clears or redraws Graphics every frame.
 */
export function ensureTelegraphTextures(
  scene: Phaser.Scene,
  shape: TelegraphShapeKind,
  radiusOrLengthPx: number,
  widthOrAngleOrInner = 0,
): { baseKey: string; fillKey: string; texWidth: number; texHeight: number } | null {
  const qMain = quantize(radiusOrLengthPx, 16, 32, 320);
  const qSub =
    shape === 'cone'
      ? quantize(widthOrAngleOrInner || 90, 15, 30, 180)
      : shape === 'donut'
        ? quantize(widthOrAngleOrInner || Math.round(qMain * 0.45), 8, 16, Math.max(16, qMain - 16))
        : quantize(widthOrAngleOrInner || 28, 8, 16, 128);

  const baseKey = `__fx_tel_base_${shape}_${qMain}_${qSub}`;
  const fillKey = `__fx_tel_fill_${shape}_${qMain}_${qSub}`;

  let texWidth = qMain * 2 + 8;
  let texHeight = qMain * 2 + 8;
  if (shape === 'line') {
    texWidth = qMain + 8;
    texHeight = qSub + 8;
  }

  if (scene.textures.exists(baseKey) && scene.textures.exists(fillKey)) {
    return { baseKey, fillKey, texWidth, texHeight };
  }

  const baseTex = scene.textures.createCanvas(baseKey, texWidth, texHeight);
  const fillTex = scene.textures.createCanvas(fillKey, texWidth, texHeight);
  if (!baseTex || !fillTex) return null;

  const b = baseTex.getContext();
  const f = fillTex.getContext();
  b.clearRect(0, 0, texWidth, texHeight);
  f.clearRect(0, 0, texWidth, texHeight);

  const cx = Math.floor(texWidth / 2);
  const cy = Math.floor(texHeight / 2);

  if (shape === 'circle') {
    // Base: dashed outer ring + diagonal hatch pattern + cardinal pips
    b.save();
    b.beginPath();
    b.arc(cx, cy, qMain, 0, Math.PI * 2);
    b.clip();
    b.fillStyle = 'rgba(239, 77, 101, 0.14)';
    b.fillRect(0, 0, texWidth, texHeight);
    b.strokeStyle = 'rgba(255, 212, 71, 0.28)';
    b.lineWidth = 1;
    for (let d = -texWidth; d < texWidth * 2; d += 10) {
      b.beginPath();
      b.moveTo(d, 0);
      b.lineTo(d + texHeight, texHeight);
      b.stroke();
    }
    b.restore();

    b.strokeStyle = '#ef4d65';
    b.lineWidth = 2;
    b.setLineDash([6, 4]);
    b.beginPath();
    b.arc(cx, cy, qMain - 1, 0, Math.PI * 2);
    b.stroke();
    b.setLineDash([]);

    b.fillStyle = '#ffd447';
    b.fillRect(cx - 1, cy - qMain - 1, 3, 5);
    b.fillRect(cx - 1, cy + qMain - 4, 3, 5);
    b.fillRect(cx - qMain - 1, cy - 1, 5, 3);
    b.fillRect(cx + qMain - 4, cy - 1, 5, 3);

    // Fill: solid danger tint + crisp inner progress ring
    f.fillStyle = 'rgba(239, 77, 101, 0.28)';
    f.beginPath();
    f.arc(cx, cy, qMain - 2, 0, Math.PI * 2);
    f.fill();
    f.strokeStyle = '#ffd447';
    f.lineWidth = 2;
    f.beginPath();
    f.arc(cx, cy, qMain - 2, 0, Math.PI * 2);
    f.stroke();
  } else if (shape === 'donut') {
    const innerR = Math.min(qMain - 12, qSub);
    // Base: danger annulus with radial warning spokes + safe inner ring
    b.save();
    b.beginPath();
    b.arc(cx, cy, qMain - 1, 0, Math.PI * 2);
    b.arc(cx, cy, innerR, 0, Math.PI * 2, true);
    b.clip();
    b.fillStyle = 'rgba(239, 77, 101, 0.16)';
    b.fillRect(0, 0, texWidth, texHeight);
    b.strokeStyle = 'rgba(255, 212, 71, 0.32)';
    b.lineWidth = 1.5;
    for (let a = 0; a < 12; a++) {
      const rad = (a * Math.PI) / 6;
      b.beginPath();
      b.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      b.lineTo(cx + Math.cos(rad) * qMain, cy + Math.sin(rad) * qMain);
      b.stroke();
    }
    b.restore();

    b.strokeStyle = '#ef4d65';
    b.lineWidth = 2;
    b.beginPath();
    b.arc(cx, cy, qMain - 1, 0, Math.PI * 2);
    b.stroke();

    // Inner safe zone boundary in distinct cyan/green dashed ring
    b.strokeStyle = '#4ce08a';
    b.lineWidth = 2;
    b.setLineDash([4, 3]);
    b.beginPath();
    b.arc(cx, cy, innerR, 0, Math.PI * 2);
    b.stroke();
    b.setLineDash([]);

    // Fill annulus
    f.beginPath();
    f.arc(cx, cy, qMain - 2, 0, Math.PI * 2);
    f.arc(cx, cy, innerR + 1, 0, Math.PI * 2, true);
    f.fillStyle = 'rgba(239, 77, 101, 0.34)';
    f.fill();
    f.strokeStyle = '#ffd447';
    f.lineWidth = 2;
    f.beginPath();
    f.arc(cx, cy, qMain - 2, 0, Math.PI * 2);
    f.stroke();
  } else if (shape === 'line') {
    const x0 = 4;
    const y0 = 4;
    const w = qMain;
    const h = qSub;
    b.fillStyle = 'rgba(239, 77, 101, 0.16)';
    b.fillRect(x0, y0, w, h);

    // Parallel border rails
    b.strokeStyle = '#ef4d65';
    b.lineWidth = 2;
    b.strokeRect(x0, y0, w, h);

    // Non-color forward chevrons (>>>)
    b.strokeStyle = 'rgba(255, 212, 71, 0.72)';
    b.lineWidth = 1.5;
    for (let px = x0 + 10; px < x0 + w - 8; px += 18) {
      b.beginPath();
      b.moveTo(px - 4, y0 + 4);
      b.lineTo(px + 3, y0 + h / 2);
      b.lineTo(px - 4, y0 + h - 4);
      b.stroke();
    }

    // Fill bar
    f.fillStyle = 'rgba(239, 77, 101, 0.36)';
    f.fillRect(x0 + 1, y0 + 1, w - 2, h - 2);
    f.fillStyle = '#ffd447';
    f.fillRect(x0 + w - 4, y0 + 1, 3, h - 2);
  } else if (shape === 'cross') {
    const armHalfW = Math.max(8, Math.floor(qSub / 2));
    const span = qMain * 2;
    const ox = cx - qMain;
    const oy = cy - qMain;

    const drawCrossPath = (ctx: CanvasRenderingContext2D) => {
      ctx.beginPath();
      ctx.rect(ox, cy - armHalfW, span, armHalfW * 2);
      ctx.rect(cx - armHalfW, oy, armHalfW * 2, span);
    };

    b.save();
    drawCrossPath(b);
    b.fillStyle = 'rgba(239, 77, 101, 0.16)';
    b.fill();
    b.restore();

    // Crisp outer cross outline (horizontal + vertical rails)
    b.strokeStyle = '#ef4d65';
    b.lineWidth = 2;
    b.strokeRect(ox, cy - armHalfW, span, armHalfW * 2);
    b.strokeRect(cx - armHalfW, oy, armHalfW * 2, span);

    // Center X hatch & end caps
    b.strokeStyle = '#ffd447';
    b.lineWidth = 1.5;
    b.beginPath();
    b.moveTo(cx - armHalfW + 2, cy - armHalfW + 2);
    b.lineTo(cx + armHalfW - 2, cy + armHalfW - 2);
    b.moveTo(cx + armHalfW - 2, cy - armHalfW + 2);
    b.lineTo(cx - armHalfW + 2, cy + armHalfW - 2);
    b.stroke();

    // Fill cross
    drawCrossPath(f);
    f.fillStyle = 'rgba(239, 77, 101, 0.34)';
    f.fill();
    f.strokeStyle = '#ffd447';
    f.lineWidth = 2;
    f.strokeRect(ox + 2, cy - armHalfW + 2, span - 4, armHalfW * 2 - 4);
    f.strokeRect(cx - armHalfW + 2, oy + 2, armHalfW * 2 - 4, span - 4);
  } else {
    // cone (pointing right at 0 rad)
    const halfRad = Phaser.Math.DegToRad(qSub / 2);
    b.save();
    b.beginPath();
    b.moveTo(cx, cy);
    b.arc(cx, cy, qMain - 2, -halfRad, halfRad, false);
    b.closePath();
    b.fillStyle = 'rgba(239, 77, 101, 0.16)';
    b.fill();
    b.strokeStyle = '#ef4d65';
    b.lineWidth = 2;
    b.stroke();

    // Non-color bisector & hatch ribs
    b.strokeStyle = 'rgba(255, 212, 71, 0.78)';
    b.lineWidth = 1.5;
    b.beginPath();
    b.moveTo(cx, cy);
    b.lineTo(cx + qMain - 2, cy);
    b.stroke();
    b.restore();

    f.beginPath();
    f.moveTo(cx, cy);
    f.arc(cx, cy, qMain - 3, -halfRad, halfRad, false);
    f.closePath();
    f.fillStyle = 'rgba(239, 77, 101, 0.34)';
    f.fill();
    f.strokeStyle = '#ffd447';
    f.lineWidth = 2;
    f.stroke();
  }

  baseTex.refresh();
  fillTex.refresh();
  return { baseKey, fillKey, texWidth, texHeight };
}

/**
 * Generates and caches a solid-color silhouette CanvasTexture matching a Sprite/Image frame.
 * Used as a crisp Phaser.CANVAS-safe hit-flash overlay where setTintFill is unsupported.
 */
export function ensureHitFlashTexture(
  scene: Phaser.Scene,
  sourceTexKey: string,
  frameName: string | number,
  colorHex = 0xffffff,
): string | null {
  if (!scene.textures.exists(sourceTexKey)) return null;
  const frame = scene.textures.getFrame(sourceTexKey, frameName);
  if (!frame || frame.cutWidth <= 0 || frame.cutHeight <= 0) return null;

  const hexKey = (colorHex & 0xffffff).toString(16).padStart(6, '0');
  const key = `__fx_flash_${sourceTexKey}_${String(frameName)}_${hexKey}`;
  if (scene.textures.exists(key)) return key;

  const w = Math.max(1, frame.realWidth || frame.cutWidth);
  const h = Math.max(1, frame.realHeight || frame.cutHeight);
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return null;

  const ctx = tex.getContext();
  const img = frame.source.image as CanvasImageSource | undefined;
  if (!img) return null;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(
    img,
    frame.cutX,
    frame.cutY,
    frame.cutWidth,
    frame.cutHeight,
    frame.x,
    frame.y,
    frame.cutWidth,
    frame.cutHeight,
  );
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = hexCss(colorHex);
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  tex.refresh();
  return key;
}
