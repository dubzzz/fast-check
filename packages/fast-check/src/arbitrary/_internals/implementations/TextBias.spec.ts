import { describe, it, expect, vi } from 'vitest';
import * as fc from 'fast-check';
import { mersenne } from 'pure-rand/generator/mersenne';
import { Random } from '../../../random/generator/Random.js';
import { TextBias } from './TextBias.js';
import type { TextBiasData, TextBiasFamily, TextBiasShape } from '../data/TextBiasData.js';
import { textBiasData } from '../data/TextBiasData.js';
import { stringUnit } from '../StringUnitArbitrary.js';
import { constantFrom } from '../../constantFrom.js';

const noShapes: TextBiasData['shapes'] = {
  blank: { iid: 0, stratified: 0 },
  padded: { iid: 0, stratified: 0 },
  repeatedUnit: { iid: 0, stratified: 0 },
  repeatedChunk: { iid: 0, stratified: 0 },
  maxLength: { iid: 0, stratified: 0 },
};

function dataWith(families: TextBiasFamily[], shape?: TextBiasShape): TextBiasData {
  const shapes = { ...noShapes };
  if (shape !== undefined) {
    shapes[shape] = { iid: 1, stratified: 1 };
  }
  return { families, shapes, whitespaces: [' '] };
}

function family(kind: 'atom' | 'token', entries: string[], share: number): TextBiasFamily {
  return { name: 'test', kind, tiers: [{ share: { iid: share, stratified: share }, entries }] };
}

const asciiUnit = stringUnit('grapheme', 'ascii');
const seedArb = fc.integer({ min: -0x80000000, max: 0x7fffffff });
const selectorArb = fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true });
const biasFactorArb = fc.integer({ min: 2, max: 5 });

function generate(bias: TextBias, seed: number, selector: number, minLength: number, maxLength: number): string[] {
  return bias.generateItems(new Random(mersenne(seed)), selector, 3, minLength, maxLength).map((v) => v.value);
}

describe('TextBias', () => {
  it('should only produce units of the unit, within the requested lengths', async () => {
    await fc.assert(
      fc.property(
        fc.nat(5),
        fc.nat(15),
        selectorArb,
        biasFactorArb,
        seedArb,
        fc.boolean(),
        (minLength, gap, selector, biasFactor, seed, useAsciiUnit) => {
          // Arrange
          const unit = useAsciiUnit ? asciiUnit : constantFrom('a', 'b', 'cd', ' ', '$', '_');
          const bias = new TextBias(unit, textBiasData);

          // Act
          const items = bias.generateItems(
            new Random(mersenne(seed)),
            selector,
            biasFactor,
            minLength,
            minLength + gap,
          );

          // Assert
          expect(items.length).toBeGreaterThanOrEqual(minLength);
          expect(items.length).toBeLessThanOrEqual(minLength + gap);
          for (const item of items) {
            expect(unit.canShrinkWithoutContext(item.value)).toBe(true);
          }
        },
      ),
    );
  });

  it('should be a pure function of the selector and of the random generator', async () => {
    await fc.assert(
      fc.property(fc.nat(5), fc.nat(15), selectorArb, seedArb, (minLength, gap, selector, seed) => {
        // Arrange
        const biasA = new TextBias(asciiUnit, textBiasData);
        const biasB = new TextBias(asciiUnit, textBiasData);

        // Act
        const itemsA = generate(biasA, seed, selector, minLength, minLength + gap);
        const itemsB = generate(biasB, seed, selector, minLength, minLength + gap);

        // Assert
        expect(itemsA).toEqual(itemsB);
      }),
    );
  });

  it('should produce the atom owning the selector', () => {
    // Arrange
    const bias = new TextBias(asciiUnit, dataWith([family('atom', ['abc', 'de'], 0.5)]));

    // Act / Assert
    expect(generate(bias, 0, 0.1, 0, 10).join('')).toBe('abc');
    expect(generate(bias, 0, 0.3, 0, 10).join('')).toBe('de');
  });

  it('should give the share of atoms not fitting the lengths back to the legacy content', async () => {
    await fc.assert(
      fc.property(seedArb, fc.double({ min: 0, max: 0.5, maxExcluded: true, noNaN: true }), (seed, selector) => {
        // Arrange
        const bias = new TextBias(asciiUnit, dataWith([family('atom', ['abc', 'de'], 0.5)]));

        // Act
        const value = generate(bias, seed, selector, 0, 2).join('');

        // Assert
        if (selector < 0.25) {
          // 'abc' does not fit: legacy content instead
          expect(value).not.toBe('abc');
          expect(value.length).toBeLessThanOrEqual(2);
        } else {
          // 'de' keeps its share (0.25), it is neither scaled up nor moved
          expect(value).toBe('de');
        }
      }),
    );
  });

  it('should only split the entries it selects, once per unit', () => {
    // Arrange
    const unit = constantFrom('a', 'b', 'c', 'd', 'e');
    const canShrinkWithoutContext = vi.spyOn(unit, 'canShrinkWithoutContext');
    const data = dataWith([family('atom', ['abc', 'de', 'eda', 'bad'], 0.8)]);

    // Act
    const first = generate(new TextBias(unit, data), 0, 0.1, 0, 10).join('');
    const callsForFirst = canShrinkWithoutContext.mock.calls.length;
    const second = generate(new TextBias(unit, data), 1, 0.15, 0, 10).join('');

    // Assert
    expect(first).toBe('abc');
    expect(second).toBe('abc');
    expect(callsForFirst).toBe(3); // 'a', 'b' and 'c': the other entries have not been split
    expect(canShrinkWithoutContext).toHaveBeenCalledTimes(3); // already known for this unit
  });

  it('should never produce atoms the unit cannot produce', async () => {
    await fc.assert(
      fc.property(seedArb, selectorArb, (seed, selector) => {
        // Arrange
        const unit = constantFrom('a', 'b');
        const bias = new TextBias(unit, dataWith([family('atom', ['abc', 'ab', 'ba'], 0.9)]));

        // Act
        const value = generate(bias, seed, selector, 0, 10).join('');

        // Assert
        expect(value).toMatch(/^[ab]*$/);
      }),
    );
  });

  it('should splice tokens into random content, sometimes twice in a row', async () => {
    await fc.assert(
      fc.property(fc.nat(4), fc.nat(10), seedArb, selectorArb, (minLength, gap, seed, selector) => {
        // Arrange
        const maxLength = Math.max(2, minLength + gap);
        const bias = new TextBias(asciiUnit, dataWith([family('token', ['%s'], 1)]));

        // Act
        const value = generate(bias, seed, selector, minLength, maxLength).join('');

        // Assert
        expect(value).toContain('%s');
        expect(value.length).toBeGreaterThanOrEqual(minLength);
        expect(value.length).toBeLessThanOrEqual(maxLength);
        if (selector >= 0.75 && maxLength >= 4) {
          expect(value).toContain('%s%s');
        }
      }),
    );
  });

  it.each<{ shape: TextBiasShape; check: (units: string[], minLength: number, maxLength: number) => void }>([
    {
      shape: 'blank',
      check: (units) => {
        expect(units.length).toBeGreaterThan(0);
        expect(units.every((u) => u === ' ')).toBe(true);
      },
    },
    {
      shape: 'padded',
      check: (units) => {
        expect(units[0] === ' ' || units[units.length - 1] === ' ').toBe(true);
        expect(units.length).toBeGreaterThanOrEqual(2);
      },
    },
    {
      shape: 'repeatedUnit',
      check: (units, _minLength, maxLength) => {
        expect(new Set(units).size).toBe(1);
        expect(units.length).toBeGreaterThanOrEqual(Math.min(3, maxLength));
      },
    },
    {
      shape: 'repeatedChunk',
      check: (units) => {
        const isRepetitionOf = (chunkLength: number) =>
          units.length % chunkLength === 0 &&
          units.length >= 2 * chunkLength &&
          units.every((u, i) => u === units[i % chunkLength]);
        expect(isRepetitionOf(2) || isRepetitionOf(3)).toBe(true);
      },
    },
    {
      shape: 'maxLength',
      check: (units, _minLength, maxLength) => {
        expect(units).toHaveLength(maxLength);
      },
    },
  ])('should build the shape $shape', async ({ shape, check }) => {
    await fc.assert(
      fc.property(fc.nat(3), fc.nat(10), seedArb, selectorArb, (minLength, gap, seed, selector) => {
        // Arrange
        const maxLength = Math.max(6, minLength + gap);
        const bias = new TextBias(asciiUnit, dataWith([], shape));

        // Act
        const units = generate(bias, seed, selector, minLength, maxLength);

        // Assert
        expect(units.length).toBeGreaterThanOrEqual(minLength);
        expect(units.length).toBeLessThanOrEqual(maxLength);
        check(units, minLength, maxLength);
      }),
    );
  });

  it('should not build shapes made of whitespaces when the unit has none', async () => {
    await fc.assert(
      fc.property(seedArb, selectorArb, (seed, selector) => {
        // Arrange
        const bias = new TextBias(constantFrom('a', 'b'), dataWith([], 'blank'));

        // Act
        const value = generate(bias, seed, selector, 0, 10).join('');

        // Assert
        expect(value).toMatch(/^[ab]*$/);
      }),
    );
  });
});
