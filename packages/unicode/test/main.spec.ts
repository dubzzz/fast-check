import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { unicode } from '../src/main.js';

const segmenter = new Intl.Segmenter();

function countGraphemes(value: string): number {
  return [...segmenter.segment(value)].length;
}

describe('unicode', () => {
  it('should only produce single graphemes', async () => {
    await fc.assert(
      fc.property(unicode(), (grapheme) => {
        expect(countGraphemes(grapheme)).toBe(1);
      }),
    );
  });

  it('should be accepted as unit by string', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: unicode(), minLength: 1, maxLength: 1 }), (value) => {
        expect(countGraphemes(value)).toBe(1);
      }),
    );
  });
});
