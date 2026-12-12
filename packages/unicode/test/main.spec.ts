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

  it('should produce exactly N graphemes when used as unit of strings of exactly N units', async () => {
    await fc.assert(
      fc.property(
        fc
          .nat({ max: 20 })
          .chain((numUnits) =>
            fc.tuple(fc.constant(numUnits), fc.string({ unit: unicode(), minLength: numUnits, maxLength: numUnits })),
          ),
        ([numUnits, value]) => {
          expect(countGraphemes(value)).toBe(numUnits);
        },
      ),
    );
  });
});
