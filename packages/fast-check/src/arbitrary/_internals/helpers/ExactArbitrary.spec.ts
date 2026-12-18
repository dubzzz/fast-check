import { describe, it, expect } from 'vitest';
import { isExact, markAsExact } from './ExactArbitrary.js';
import { constant } from '../../constant.js';
import { constantFrom } from '../../constantFrom.js';
import { mapToConstant } from '../../mapToConstant.js';
import { nat } from '../../nat.js';
import { oneof } from '../../oneof.js';
import { stringUnit } from '../StringUnitArbitrary.js';

describe('isExact', () => {
  it.each([
    { label: 'constant', arb: constant('a') },
    { label: 'constantFrom', arb: constantFrom('a', 'b', 'cd') },
    { label: 'mapToConstant', arb: mapToConstant({ num: 26, build: (v) => String.fromCharCode(v + 0x61) }) },
    { label: 'built-in unit grapheme-ascii', arb: stringUnit('grapheme', 'ascii') },
    { label: 'built-in unit binary', arb: stringUnit('binary', 'full') },
    { label: 'built-in unit grapheme-composite', arb: stringUnit('composite', 'full') },
    { label: 'oneof of exact arbitraries', arb: oneof(constantFrom('a', 'b'), constant('c')) },
    { label: 'flagged arbitrary', arb: markAsExact(nat(9).map(String, Number)) },
  ])('should consider $label as exact', ({ arb }) => {
    expect(isExact(arb)).toBe(true);
  });

  it.each([
    { label: 'map with a lenient unmapper', arb: nat(9).map(String, Number) },
    { label: 'oneof with a non exact arbitrary', arb: oneof(constantFrom('a', 'b'), nat(9).map(String, Number)) },
    { label: 'oneof with a maximal depth', arb: oneof({ maxDepth: 1 }, constant('a'), constant('b')) },
    { label: 'filter', arb: constantFrom('a', 'b').filter((v) => v !== 'a') },
  ])('should not consider $label as exact', ({ arb }) => {
    expect(isExact(arb)).toBe(false);
  });
});
