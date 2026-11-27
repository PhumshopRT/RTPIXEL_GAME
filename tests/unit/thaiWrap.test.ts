import { describe, expect, it } from 'vitest';
import { getThaiFontScaleFactor, resolveScaledFontSize, setThaiFontScale } from '../../src/core/ThaiText';
import { segmentThaiWords, wrapThaiWords } from '../../src/core/thaiWrap';

describe('ThaiText segmentation, font scaling and wrapping', () => {
  it('scales normal vs large accessibility font presets cleanly', () => {
    setThaiFontScale('normal');
    expect(getThaiFontScaleFactor()).toBe(1);
    expect(resolveScaledFontSize('14px')).toBe('14px');
    setThaiFontScale('large');
    expect(getThaiFontScaleFactor()).toBe(1.15);
    expect(resolveScaledFontSize('14px')).toBe('16px');
    expect(resolveScaledFontSize('8px')).toBe('8px'); // keeps tiny world labels unscaled
    setThaiFontScale('normal');
  });
  it('segments Thai words without splitting vowel/tone clusters mid-word', () => {
    const sample = 'ไปที่แผนกรังสีวิทยาและรับเคสแรกของคุณ';
    const segments = segmentThaiWords(sample);
    expect(segments.length).toBeGreaterThan(3);
    expect(segments).toContain('แผนก');
    expect(segments).toContain('เคส');
  });

  it('wraps long Thai string cleanly within max width without splitting words needlessly', () => {
    const sample = 'ไปที่แผนกรังสีวิทยาและรับเคสแรกของคุณ ปั๊ที่ฟุ้งฎฐฏ';
    const measureMonospace = (s: string) => s.length * 8;
    const lines = wrapThaiWords(sample, 160, measureMonospace);

    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(measureMonospace(line)).toBeLessThanOrEqual(160);
    }
    expect(lines.join('').replace(/\s+/g, '')).toBe(sample.replace(/\s+/g, ''));
  });
});
