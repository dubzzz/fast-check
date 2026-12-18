import { describe, it, expect } from 'vitest';
import { textBiasData, textBiasDataForNonExactUnits } from './TextBiasData.js';
import type { TextBiasData, TextBiasWeighting } from './TextBiasData.js';

// Own property names of the built-in prototypes as of ES2025 (pinned on purpose: the data must not depend on the engine
// running the tests). Refresh with: Object.getOwnPropertyNames(Array.prototype) (and Object, Function) on a recent engine.
const objectPrototypeNames = [
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
  '__proto__',
  'constructor',
  'hasOwnProperty',
  'isPrototypeOf',
  'propertyIsEnumerable',
  'toLocaleString',
  'toString',
  'valueOf',
];
const functionPrototypeNames = [
  'apply',
  'arguments',
  'bind',
  'call',
  'caller',
  'constructor',
  'length',
  'name',
  'toString',
];
const arrayPrototypeNames = [
  'at',
  'concat',
  'constructor',
  'copyWithin',
  'entries',
  'every',
  'fill',
  'filter',
  'find',
  'findIndex',
  'findLast',
  'findLastIndex',
  'flat',
  'flatMap',
  'forEach',
  'includes',
  'indexOf',
  'join',
  'keys',
  'lastIndexOf',
  'length',
  'map',
  'pop',
  'push',
  'reduce',
  'reduceRight',
  'reverse',
  'shift',
  'slice',
  'some',
  'sort',
  'splice',
  'toLocaleString',
  'toReversed',
  'toSorted',
  'toSpliced',
  'toString',
  'unshift',
  'values',
  'with',
];

// Names injected by the slices of fast-check 5.0 (createSlicesForStringLegacy)
const legacyNames = [
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
  '__proto__',
  'constructor',
  'hasOwnProperty',
  'isPrototypeOf',
  'propertyIsEnumerable',
  'toLocaleString',
  'toString',
  'valueOf',
  'apply',
  'arguments',
  'bind',
  'call',
  'caller',
  'length',
  'name',
  'prototype',
  'key',
  'ref',
];

function entriesOf(data: TextBiasData, kind?: 'atom' | 'token'): string[] {
  return data.families
    .filter((f) => kind === undefined || f.kind === kind)
    .flatMap((f) => f.tiers.flatMap((t) => t.entries));
}

function totalShare(data: TextBiasData, weighting: TextBiasWeighting): number {
  let total = 0;
  for (const family of data.families) {
    for (const tier of family.tiers) {
      total += tier.share[weighting];
    }
  }
  for (const shape of Object.values(data.shapes)) {
    total += shape[weighting];
  }
  return total;
}

describe('textBiasData', () => {
  const propertyNames = new Set(
    textBiasData.families.filter((f) => f.name === 'property names').flatMap((f) => f.tiers.flatMap((t) => t.entries)),
  );

  it.each([
    { name: 'Object.prototype', expected: objectPrototypeNames },
    { name: 'Function.prototype', expected: functionPrototypeNames },
    { name: 'Array.prototype', expected: arrayPrototypeNames },
  ])('should list the own property names of $name', ({ expected }) => {
    for (const name of expected) {
      expect(propertyNames).toContain(name);
    }
  });

  it('should only contain non-empty printable ASCII entries', () => {
    for (const entry of [...entriesOf(textBiasData), ...textBiasData.whitespaces]) {
      expect(entry).toMatch(/^[\x20-\x7e]+$/);
    }
  });

  it('should not repeat an entry within a family', () => {
    for (const family of textBiasData.families) {
      const entries = family.tiers.flatMap((t) => t.entries);
      expect(new Set(entries).size).toBe(entries.length);
    }
  });

  it.each<TextBiasWeighting>(['iid', 'stratified'])('should leave room for the legacy content with %s', (weighting) => {
    const total = totalShare(textBiasData, weighting);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThan(1);
  });
});

describe('textBiasDataForNonExactUnits', () => {
  it('should only inject the names already injected by the legacy slices', () => {
    expect(new Set(entriesOf(textBiasDataForNonExactUnits, 'atom'))).toEqual(new Set(legacyNames));
    expect(new Set(entriesOf(textBiasDataForNonExactUnits, 'token'))).toEqual(new Set(legacyNames));
  });

  it('should not inject any whitespace', () => {
    expect(textBiasDataForNonExactUnits.whitespaces).toHaveLength(0);
    expect(textBiasDataForNonExactUnits.shapes.blank).toEqual({ iid: 0, stratified: 0 });
    expect(textBiasDataForNonExactUnits.shapes.padded).toEqual({ iid: 0, stratified: 0 });
  });

  it.each<TextBiasWeighting>(['iid', 'stratified'])(
    'should keep most of the biased branch for the legacy content with %s',
    (weighting) => {
      const total = totalShare(textBiasDataForNonExactUnits, weighting);
      expect(total).toBeGreaterThan(0);
      expect(total).toBeLessThan(0.5);
    },
  );
});
