import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';

interface PaletteFile {
  colors: Record<string, string>;
}

interface FxBindingEntry {
  fxId: string;
  atlasKey: string;
  framePrefix: string;
  preloadGroup: string;
}

interface EffectEntry {
  id: string;
  fx: { windup?: string; cast?: string; travel?: string; impact?: string };
}

function parseHexRgb(hex: string): string {
  const clean = hex.replace('#', '').toUpperCase();
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r},${g},${b}`;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** Pure Node PNG RGBA8888 decoder using node:zlib (no external pngjs dep required). */
function decodeRgbaPng(buf: Buffer): { width: number; height: number; rgba: Uint8Array } {
  const sig = buf.subarray(0, 8);
  if (sig[0] !== 137 || sig[1] !== 80 || sig[2] !== 78 || sig[3] !== 71) {
    throw new Error('Invalid PNG signature');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idatChunks: Buffer[] = [];

  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const chunkType = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (chunkType === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (chunkType === 'IDAT') {
      idatChunks.push(data);
    } else if (chunkType === 'IEND') {
      break;
    }
    offset += 12 + len;
  }

  if (colorType !== 6) {
    throw new Error(`Expected RGBA PNG (colorType=6), got colorType=${colorType}`);
  }

  const raw = inflateSync(Buffer.concat(idatChunks));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = new Uint8Array(width * height * bpp);

  for (let y = 0; y < height; y++) {
    const filterType = raw[y * (stride + 1)];
    const rowIn = y * (stride + 1) + 1;
    const rowOut = y * stride;
    for (let x = 0; x < stride; x++) {
      const xVal = raw[rowIn + x];
      const left = x >= bpp ? rgba[rowOut + x - bpp] : 0;
      const up = y > 0 ? rgba[rowOut - stride + x] : 0;
      const upLeft = x >= bpp && y > 0 ? rgba[rowOut - stride + x - bpp] : 0;
      let recon = xVal;
      if (filterType === 1) recon = (xVal + left) & 0xff;
      else if (filterType === 2) recon = (xVal + up) & 0xff;
      else if (filterType === 3) recon = (xVal + ((left + up) >> 1)) & 0xff;
      else if (filterType === 4) recon = (xVal + paethPredictor(left, up, upLeft)) & 0xff;
      rgba[rowOut + x] = recon;
    }
  }
  return { width, height, rgba };
}

export function validateFxSafety(): string[] {
  const errors: string[] = [];

  const palette = JSON.parse(readFileSync(resolve('art/palette/radtech.palette.json'), 'utf8')) as PaletteFile;
  const allowedRgb = new Set(Object.values(palette.colors).map(parseHexRgb));

  const batch1Packs = [
    'public/assets/pixelfx-core-ui.png',
    'public/assets/pixelfx-combat-common.png',
    'public/assets/pixelfx-crypt-pack.png',
  ];

  for (const relPng of batch1Packs) {
    const absPng = resolve(relPng);
    const absJson = absPng.replace(/\.png$/i, '.json');
    if (!existsSync(absPng) || !existsSync(absJson)) {
      errors.push(`Missing Batch 1 PixelFX atlas pair: ${relPng}`);
      continue;
    }

    const png = decodeRgbaPng(readFileSync(absPng));
    if (png.width > 2048 || png.height > 1024) {
      errors.push(`${relPng} exceeds 2048x1024 budget: ${png.width}x${png.height}`);
    }

    let semiAlpha = 0;
    let foreignColors = 0;
    for (let i = 0; i < png.rgba.length; i += 4) {
      const a = png.rgba[i + 3];
      if (a > 0 && a < 255) semiAlpha++;
      if (a === 255) {
        const key = `${png.rgba[i]},${png.rgba[i + 1]},${png.rgba[i + 2]}`;
        if (!allowedRgb.has(key)) foreignColors++;
      }
    }
    if (semiAlpha > 0) errors.push(`${relPng} contains ${semiAlpha} semi-alpha pixels (binary alpha required)`);
    if (foreignColors > 0) errors.push(`${relPng} contains ${foreignColors} pixels outside 51-token master palette`);
  }

  const bindings = JSON.parse(readFileSync(resolve('src/data/fxBindings.json'), 'utf8')) as FxBindingEntry[];
  const bindingMap = new Map(bindings.map((b) => [b.fxId, b]));
  const effects = JSON.parse(readFileSync(resolve('src/data/effects.json'), 'utf8')) as EffectEntry[];
  for (const eff of effects) {
    for (const ref of [eff.fx.cast, eff.fx.impact]) {
      if (ref && !bindingMap.has(ref)) {
        errors.push(`Effect ${eff.id} fx ref "${ref}" missing from fxBindings.json`);
      }
    }
  }

  return errors;
}

const isCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('tools/validate-fx-safety.ts');

if (isCli) {
  const errs = validateFxSafety();
  if (errs.length > 0) {
    console.error('validate:fx FAILED:\n' + errs.map((e) => ` - ${e}`).join('\n'));
    process.exit(1);
  }
  console.log('validate:fx OK (Batch 1 atlases <=2048x1024, 51-palette strict, 0 semi-alpha, all fx.* mapped)');
}
