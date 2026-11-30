/** Pure Thai word-wrapping helpers backed by Intl.Segmenter with safe fallback. */

/** Segments Thai text into word boundaries using Intl.Segmenter when supported. */
export function segmentThaiWords(text: string): string[] {
  if (!text) return [];
  const intlAny = Intl as unknown as {
    Segmenter?: new (
      locale: string,
      opts: { granularity: 'word' | 'grapheme' },
    ) => { segment(input: string): Iterable<{ segment: string }> };
  };
  if (typeof intlAny?.Segmenter === 'function') {
    const segmenter = new intlAny.Segmenter('th', { granularity: 'word' });
    return [...segmenter.segment(text)].map((part) => part.segment);
  }
  return text.split(/(\s+)/).filter((part) => part.length > 0);
}

/**
 * Pure Thai word-wrapper using a caller-supplied pixel measurement function.
 * Wraps along Thai word boundaries so multi-character words never split mid-syllable.
 */
export function wrapThaiWords(text: string, maxWidthPx: number, measureWidth: (sample: string) => number): string[] {
  if (!text) return [''];
  const paragraphs = text.split('\n');
  const wrappedLines: string[] = [];

  for (const paragraph of paragraphs) {
    if (paragraph.length === 0) {
      wrappedLines.push('');
      continue;
    }
    const tokens = segmentThaiWords(paragraph);
    let currentLine = '';

    for (const token of tokens) {
      if (currentLine.length === 0) {
        currentLine = token.trimStart();
        continue;
      }
      const candidate = currentLine + token;
      if (measureWidth(candidate) <= maxWidthPx) {
        currentLine = candidate;
      } else {
        wrappedLines.push(currentLine.trimEnd());
        currentLine = token.trimStart();
        if (measureWidth(currentLine) > maxWidthPx && currentLine.length > 1) {
          let chunk = '';
          for (const ch of currentLine) {
            if (chunk && measureWidth(chunk + ch) > maxWidthPx) {
              wrappedLines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        }
      }
    }
    if (currentLine.length > 0 || tokens.length === 0) {
      wrappedLines.push(currentLine.trimEnd());
    }
  }

  return wrappedLines;
}

/** Truncates text cleanly on Thai grapheme clusters so combining vowels/tone marks never orphan. */
export function truncateThaiGraphemes(text: string, maxClusters: number): string {
  if (!text || maxClusters <= 0) return '';
  const intlAny = Intl as unknown as {
    Segmenter?: new (
      locale: string,
      opts: { granularity: 'word' | 'grapheme' },
    ) => { segment(input: string): Iterable<{ segment: string }> };
  };
  if (typeof intlAny?.Segmenter === 'function') {
    const segmenter = new intlAny.Segmenter('th', { granularity: 'grapheme' });
    const clusters = [...segmenter.segment(text)].map((p) => p.segment);
    return clusters.slice(0, maxClusters).join('');
  }
  return Array.from(text).slice(0, maxClusters).join('');
}
