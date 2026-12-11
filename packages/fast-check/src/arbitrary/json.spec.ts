import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';

import type { JsonSharedConstraints } from './json.js';
import { json } from './json.js';
import {
  assertProduceCorrectValues,
  assertProduceSameValueGivenSameSeed,
  assertProduceValuesShrinkableWithoutContext,
} from './__test-helpers__/ArbitraryAssertions.js';
import { computeObjectDepth } from './__test-helpers__/ComputeObjectDepth.js';
import { sizeArb } from './__test-helpers__/SizeHelpers.js';

describe('json (integration)', () => {
  type Extra = JsonSharedConstraints | undefined;
  const extraParameters: fc.Arbitrary<Extra> = fc.option(
    fc
      .record(
        {
          depthSize: sizeArb,
          maxDepth: fc.nat({ max: 5 }),
          stringUnit: fc.constantFrom<JsonSharedConstraints['stringUnit']>(
            'grapheme',
            'grapheme-composite',
            'grapheme-ascii',
            'binary',
            'binary-ascii',
          ),
        },
        { requiredKeys: [] },
      )
      .filter((ct) => ct.depthSize === undefined || ct.maxDepth !== undefined),
    { nil: undefined },
  );

  const isCorrect = (v: string, extra: Extra) => {
    // JSON.parse not throwing validates the output is valid JSON
    const parsed = JSON.parse(v);

    if (extra !== undefined && extra.maxDepth !== undefined) {
      expect(computeObjectDepth(parsed)).toBeLessThanOrEqual(extra.maxDepth);
    }
  };

  const jsonBuilder = (extra: Extra) => json(extra);

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(jsonBuilder, { extraParameters });
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(jsonBuilder, isCorrect, { extraParameters });
  });

  it('should produce values seen as shrinkable without any context', async () => {
    await assertProduceValuesShrinkableWithoutContext(jsonBuilder, { extraParameters });
  });

  it('should be able to shrink without context any JSON text of a shrinkable JSON value', async () => {
    const whitespaces = fc.string({ unit: fc.constantFrom(' ', '\t', '\n', '\r') });
    await fc.assert(
      fc.property(
        fc.jsonValue(),
        whitespaces,
        whitespaces,
        fc.constantFrom(undefined, 2, '\t'),
        (value, before, after, indent) => {
          // Arrange
          const text = before + JSON.stringify(value, null, indent) + after;
          const arb = json();

          // Act / Assert
          expect(arb.canShrinkWithoutContext(text)).toBe(true);
        },
      ),
    );
  });

  it.each`
    rawValue           | expected
    ${'null'}          | ${true}
    ${' -1 '}          | ${true}
    ${'"a"'}           | ${true}
    ${'\n[true]\t'}    | ${true}
    ${'{"a":false}'}   | ${true}
    ${''}              | ${false}
    ${'hello'}         | ${false}
    ${'1.2.3.4'}       | ${false}
    ${'[1,'}           | ${false}
    ${'"unterminated'} | ${false}
  `('should answer $expected when asked if it can shrink $rawValue without context', ({ rawValue, expected }) => {
    // Arrange
    const arb = json();

    // Act
    const out = arb.canShrinkWithoutContext(rawValue);

    // Assert
    expect(out).toBe(expected);
  });

  // assertShrinkProducesSameValueWithoutInitialContext is not applicable:
  // JSON.stringify(-0) produces "0" but JSON.parse("0") gives 0 (not -0), and
  // numeric keys get reordered by Object.keys — both cause divergent shrink paths.
});
