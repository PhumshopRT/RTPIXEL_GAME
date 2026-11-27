import Phaser from 'phaser';
import { segmentThaiWords, wrapThaiWords } from './thaiWrap';

export { segmentThaiWords, wrapThaiWords };

export const THAI_TEST_STRING = 'ปั๊ที่ฟุ้งฎฐฏ|MÉqgy';
export const FONT_FAMILY_THAI = '"Noto Sans Thai", system-ui, sans-serif';
export const FONT_FAMILY_DISPLAY = '"Silkscreen", "Noto Sans Thai", monospace';

export type ThaiTextPreset = 'heading' | 'body' | 'hud' | 'badge' | 'caption';

let activeFontScale: 'normal' | 'large' = 'normal';

/** Updates the global UI font scale setting (`normal` = 1.0x, `large` = 1.15x). */
export function setThaiFontScale(scale: 'normal' | 'large'): void {
  activeFontScale = scale;
}

/** Returns numeric multiplier for current global font scale setting. */
export function getThaiFontScaleFactor(): number {
  return activeFontScale === 'large' ? 1.15 : 1;
}

/** Scales a CSS px font string while preserving tiny world-space badges cleanly. */
export function resolveScaledFontSize(rawFontSize: string, factor = getThaiFontScaleFactor()): string {
  const px = Number.parseFloat(rawFontSize);
  if (!Number.isFinite(px) || px < 10 || factor === 1) return rawFontSize;
  return `${Math.round(px * factor)}px`;
}

const PRESET_MAP: Record<ThaiTextPreset, { fontFamily: string; fontSize: string; fontStyle?: string; color: string }> =
  {
    heading: { fontFamily: FONT_FAMILY_DISPLAY, fontSize: '18px', fontStyle: 'bold', color: '#ffffff' },
    body: { fontFamily: FONT_FAMILY_THAI, fontSize: '16px', color: '#f4f7ff' },
    hud: { fontFamily: FONT_FAMILY_THAI, fontSize: '14px', fontStyle: 'bold', color: '#ffffff' },
    badge: { fontFamily: FONT_FAMILY_DISPLAY, fontSize: '12px', fontStyle: 'bold', color: '#ffdf78' },
    caption: { fontFamily: FONT_FAMILY_THAI, fontSize: '12px', color: '#cbe1ff' },
  };

/** Loads self-hosted OFL fonts into document.fonts before Phaser creates Thai text objects. */
export async function ensureFontsLoaded(baseUrl = '/'): Promise<void> {
  if (typeof document === 'undefined' || typeof FontFace === 'undefined') return;
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const specs = [
    { family: 'Noto Sans Thai', weight: '400', file: 'assets/fonts/noto-sans-thai-thai-400.woff2' },
    { family: 'Noto Sans Thai', weight: '400', file: 'assets/fonts/noto-sans-thai-latin-400.woff2' },
    { family: 'Noto Sans Thai', weight: '700', file: 'assets/fonts/noto-sans-thai-thai-700.woff2' },
    { family: 'Noto Sans Thai', weight: '700', file: 'assets/fonts/noto-sans-thai-latin-700.woff2' },
    { family: 'Silkscreen', weight: '400', file: 'assets/fonts/silkscreen-latin-400.woff2' },
    { family: 'Silkscreen', weight: '700', file: 'assets/fonts/silkscreen-latin-700.woff2' },
  ];

  await Promise.all(
    specs.map(async ({ family, weight, file }) => {
      try {
        const face = new FontFace(family, `url(${cleanBase}${file})`, { weight, style: 'normal' });
        const loaded = await face.load();
        document.fonts.add(loaded);
      } catch {
        // Fallback safely when running in unit tests without full assets
      }
    }),
  );

  try {
    await Promise.all([
      document.fonts.load('16px "Noto Sans Thai"'),
      document.fonts.load('bold 16px "Noto Sans Thai"'),
      document.fonts.load('16px "Silkscreen"'),
      document.fonts.load('bold 16px "Silkscreen"'),
    ]);
  } catch {
    // No-op fallback for restricted browser contexts
  }
}

export interface ThaiTextOptions {
  preset?: ThaiTextPreset;
  wrapWidth?: number;
  fontSize?: string;
  color?: string;
  fontFamily?: string;
  fontStyle?: string;
  align?: 'left' | 'center' | 'right';
  stroke?: string;
  strokeThickness?: number;
  lineSpacing?: number;
}

/**
 * Creates a Phaser.GameObjects.Text pre-configured to prevent Thai vowel/tone-mark clipping
 * and wrap cleanly along Thai word boundaries using Intl.Segmenter.
 */
export function createThaiText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  opts: ThaiTextOptions = {},
): Phaser.GameObjects.Text {
  const presetStyle = PRESET_MAP[opts.preset ?? 'body'];
  const fontFamily = opts.fontFamily ?? presetStyle.fontFamily;
  const fontSize = resolveScaledFontSize(opts.fontSize ?? presetStyle.fontSize);
  const fontStyle = opts.fontStyle ?? presetStyle.fontStyle;
  const color = opts.color ?? presetStyle.color;

  const style: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily,
    fontSize,
    fontStyle,
    color,
    align: opts.align ?? 'left',
    testString: THAI_TEST_STRING,
    padding: { top: 6, bottom: 6, left: 3, right: 3 },
    lineSpacing: opts.lineSpacing ?? 4,
    resolution: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
    ...(opts.stroke ? { stroke: opts.stroke, strokeThickness: opts.strokeThickness ?? 2 } : {}),
  };

  if (opts.wrapWidth && opts.wrapWidth > 0) {
    style.wordWrap = {
      width: opts.wrapWidth,
      callback: (raw: string, textObj: Phaser.GameObjects.Text) => {
        const ctx = textObj.context;
        ctx.font = `${fontStyle ? `${fontStyle} ` : ''}${fontSize} ${fontFamily}`;
        return wrapThaiWords(raw, opts.wrapWidth!, (sample) => ctx.measureText(sample).width);
      },
    };
  }

  return scene.add.text(x, y, text, style);
}
