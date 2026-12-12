import { describe, it, expect } from 'vitest';
import type { CodePointSet } from '../../src/internals/CodePointSet.js';
import { everyVersion } from '../../src/internals/data/UnicodeData.js';
import type { CodePointProperties } from '../../src/internals/UnicodeTables.js';
import { getUnicodeTables } from '../../src/internals/UnicodeTables.js';

const tables = getUnicodeTables();
const segmenter = new Intl.Segmenter();

// Code points with well-known properties, we use them to probe the other ones
const letter = 'a';
const accent = '\u{301}';
const prepend = '\u{600}';
const zeroWidthJoiner = '\u{200d}';
const pictographic = '\u{a9}';
const consonant = '\u{915}';
const linker = '\u{94d}';
const leadingJamo = '\u{1100}';
const vowelJamo = '\u{1161}';
const trailingJamo = '\u{11a8}';
const syllableLV = '\u{ac00}';
const syllableLVT = '\u{ac01}';

function countGraphemes(value: string): number {
  const segments = segmenter.segment(value)[Symbol.iterator]();
  let count = 0;
  while (segments.next().done !== true) {
    ++count;
  }
  return count;
}

function toHex(value: string): string {
  return Array.from(value, (codePoint) => codePoint.codePointAt(0)!.toString(16)).join(' ');
}

function* codePointsOf(set: CodePointSet): Generator<string> {
  for (let index = 0; index !== set.firsts.length; ++index) {
    for (let codePoint = set.firsts[index]; codePoint <= set.lasts[index]; ++codePoint) {
      yield String.fromCodePoint(codePoint);
    }
  }
}

/**
 * Build a sequence for each code point of the set and check that the runtime splits it into the expected number of graphemes.
 * Failing sequences are reported as code points in hexadecimal.
 */
function expectGraphemes(set: CodePointSet, build: (codePoint: string) => string, expectedCount: number): void {
  const unexpected: string[] = [];
  for (const codePoint of codePointsOf(set)) {
    const sequence = build(codePoint);
    if (countGraphemes(sequence) !== expectedCount) {
      unexpected.push(toHex(sequence));
    }
  }
  expect(unexpected).toEqual([]);
}

/**
 * Build a sequence for each code point of the set and check that the runtime splits it into the expected number of graphemes:
 * the count for joined when the property holds for all versions, the count for split when it holds for none.
 * Nothing is expected when the property depends on the version.
 */
function expectJoinedWhen(
  set: CodePointSet,
  build: (codePoint: string) => string,
  extractMask: (properties: CodePointProperties) => number,
  expectedCounts: { joined: number; split: number },
): void {
  const unexpected: string[] = [];
  for (const codePoint of codePointsOf(set)) {
    const mask = extractMask(tables.propertiesOf(codePoint));
    if (mask === everyVersion || mask === 0) {
      const sequence = build(codePoint);
      if (countGraphemes(sequence) !== (mask === everyVersion ? expectedCounts.joined : expectedCounts.split)) {
        unexpected.push(toHex(sequence));
      }
    }
  }
  expect(unexpected).toEqual([]);
}

describe('getUnicodeTables', () => {
  it('should always return the same tables', () => {
    expect(getUnicodeTables()).toBe(tables);
  });

  it.each`
    name                                       | codePoint      | expected
    ${'a letter'}                              | ${'a'}         | ${{ kind: 'base', pictographic: 0, consonant: 0 }}
    ${'an emoji'}                              | ${'\u{1f600}'} | ${{ kind: 'base', pictographic: everyVersion, consonant: 0 }}
    ${'a devanagari consonant'}                | ${'\u{915}'}   | ${{ kind: 'base', pictographic: 0, consonant: everyVersion }}
    ${'an accent'}                             | ${'\u{301}'}   | ${{ kind: 'mark', extend: everyVersion, transparent: everyVersion, linker: 0 }}
    ${'a devanagari linker'}                   | ${'\u{94d}'}   | ${{ kind: 'mark', extend: everyVersion, transparent: everyVersion, linker: everyVersion }}
    ${'a spacing mark'}                        | ${'\u{903}'}   | ${{ kind: 'mark', extend: 0, transparent: 0, linker: 0 }}
    ${'a zero width joiner'}                   | ${'\u{200d}'}  | ${{ kind: 'mark', extend: 0, transparent: everyVersion, linker: 0 }}
    ${'a zero width non-joiner'}               | ${'\u{200c}'}  | ${{ kind: 'mark', extend: everyVersion, transparent: 0, linker: 0 }}
    ${'a line feed'}                           | ${'\n'}        | ${{ kind: 'control' }}
    ${'a zero width space'}                    | ${'\u{200b}'}  | ${{ kind: 'control' }}
    ${'an arabic number sign'}                 | ${'\u{600}'}   | ${{ kind: 'prepend' }}
    ${'a regional indicator'}                  | ${'\u{1f1eb}'} | ${{ kind: 'regionalIndicator' }}
    ${'a leading jamo'}                        | ${'\u{1100}'}  | ${{ kind: 'leadingJamo' }}
    ${'a vowel jamo'}                          | ${'\u{1161}'}  | ${{ kind: 'vowelJamo' }}
    ${'a trailing jamo'}                       | ${'\u{11a8}'}  | ${{ kind: 'trailingJamo' }}
    ${'a syllable without trailing consonant'} | ${'\u{ac00}'}  | ${{ kind: 'syllableLV' }}
    ${'a syllable with trailing consonant'}    | ${'\u{ac01}'}  | ${{ kind: 'syllableLVT' }}
    ${'the last syllable'}                     | ${'\u{d7a3}'}  | ${{ kind: 'syllableLVT' }}
  `('should know the properties of $name', ({ codePoint, expected }) => {
    expect(tables.propertiesOf(codePoint)).toMatchObject(expected);
  });

  it.each`
    name                                                      | codePoint     | property
    ${'a symbol having lost its pictographic status in 17.0'} | ${'\u{2605}'} | ${'pictographic'}
    ${'a myanmar consonant becoming a consonant in 17.0'}     | ${'\u{1000}'} | ${'consonant'}
    ${'a myanmar linker becoming a linker in 17.0'}           | ${'\u{1039}'} | ${'linker'}
    ${'an emoji selector becoming transparent in 16.0'}       | ${'\u{fe0f}'} | ${'transparent'}
    ${'a kannada vowel becoming an extend in 16.0'}           | ${'\u{cc0}'}  | ${'extend'}
  `('should flag $name as depending on the version', ({ codePoint, property }) => {
    const properties: Record<string, unknown> = tables.propertiesOf(codePoint);
    expect(properties[property]).not.toBe(0);
    expect(properties[property]).not.toBe(everyVersion);
  });

  it.each`
    name                                          | codePoint
    ${'a carriage return'}                        | ${'\r'}
    ${'a code point not assigned yet'}            | ${'\u{378}'}
    ${'a non-character'}                          | ${'\u{ffff}'}
    ${'half a surrogate pair'}                    | ${'\u{1f600}'.substring(0, 1)}
    ${'a mark added by Unicode 16.0'}             | ${'\u{897}'}
    ${'a mark added by Unicode 17.0'}             | ${'\u{1acf}'}
    ${'a prepend having lost its status in 17.0'} | ${'\u{11a3a}'}
  `('should not know $name', ({ codePoint }) => {
    expect(() => tables.propertiesOf(codePoint)).toThrow();
  });

  it.each`
    name                      | kind                   | isExpected
    ${'control'}              | ${'control'}           | ${() => true}
    ${'prepend'}              | ${'prepend'}           | ${() => true}
    ${'regionalIndicator'}    | ${'regionalIndicator'} | ${() => true}
    ${'leadingJamo'}          | ${'leadingJamo'}       | ${() => true}
    ${'vowelJamo'}            | ${'vowelJamo'}         | ${() => true}
    ${'trailingJamo'}         | ${'trailingJamo'}      | ${() => true}
    ${'syllableLV'}           | ${'syllableLV'}        | ${() => true}
    ${'syllableLVT'}          | ${'syllableLVT'}       | ${() => true}
    ${'base'}                 | ${'base'}              | ${(p: CodePointProperties) => p.pictographic !== everyVersion && p.consonant !== everyVersion}
    ${'pictographic'}         | ${'base'}              | ${(p: CodePointProperties) => p.pictographic === everyVersion}
    ${'consonant'}            | ${'base'}              | ${(p: CodePointProperties) => p.consonant === everyVersion}
    ${'mark'}                 | ${'mark'}              | ${() => true}
    ${'extend'}               | ${'mark'}              | ${(p: CodePointProperties) => p.extend === everyVersion}
    ${'transparent'}          | ${'mark'}              | ${(p: CodePointProperties) => p.transparent === everyVersion}
    ${'transparentNotLinker'} | ${'mark'}              | ${(p: CodePointProperties) => p.transparent === everyVersion && p.linker !== everyVersion}
    ${'linker'}               | ${'mark'}              | ${(p: CodePointProperties) => p.linker === everyVersion}
  `('should only put code points with the expected properties into $name', ({ name, kind, isExpected }) => {
    const set = tables[name as 'control'];
    expect(set.size).toBeGreaterThan(0);
    for (const codePoint of codePointsOf(set)) {
      const properties = tables.propertiesOf(codePoint);
      if (properties.kind !== kind || !isExpected(properties)) {
        expect.fail(`Unexpected code point ${toHex(codePoint)} in ${name}`);
      }
    }
  });

  it('should put each mark and each base in one of the sets', () => {
    expect(tables.transparentNotLinker.size + tables.linker.size).toBe(tables.transparent.size);
    expect(tables.extend.size).toBeLessThan(tables.mark.size);
    expect(tables.transparent.size).toBeLessThan(tables.mark.size);
    expect(tables.base.size).toBeGreaterThan(tables.pictographic.size + tables.consonant.size);
  });

  // The following tests confront the tables to the Intl.Segmenter of the runtime: they have to agree for all code points.
  // They are expected to pass for any of the versions of Unicode the tables have been built for.
  describe('against the runtime', () => {
    it('should have controls never joined to anything', () => {
      expectGraphemes(tables.control, (control) => control, 1);
      expectGraphemes(tables.control, (control) => letter + control + letter, 3);
      expectGraphemes(tables.control, (control) => control + accent, 2);
      expectGraphemes(tables.control, (control) => prepend + control, 2);
    });

    it('should have prepends only joined to the code point coming after them', () => {
      expectGraphemes(tables.prepend, (codePoint) => codePoint + letter, 1);
      expectGraphemes(tables.prepend, (codePoint) => letter + codePoint, 2);
      expectGraphemes(tables.prepend, (codePoint) => codePoint + accent + letter, 2);
    });

    it('should have regional indicators joined by pairs', () => {
      expectGraphemes(tables.regionalIndicator, (indicator) => indicator + indicator, 1);
      expectGraphemes(tables.regionalIndicator, (indicator) => indicator + indicator + indicator + indicator, 2);
      expectGraphemes(tables.regionalIndicator, (indicator) => indicator + accent + indicator + indicator, 2);
      expectGraphemes(tables.regionalIndicator, (indicator) => letter + indicator + indicator, 2);
    });

    it.each(['base', 'pictographic', 'consonant', 'syllableLV', 'syllableLVT'] as const)(
      'should have code points of %s starting new graphemes that can be extended by marks',
      (name) => {
        // Only the prepend and the accent are joined to a base, letters and other bases stay apart
        expectGraphemes(tables[name], (base) => prepend + base + accent + base + base + letter + base, 5);
      },
    );

    it('should have marks joined to the code point coming before them', () => {
      expectGraphemes(tables.mark, (mark) => letter + mark, 1);
      expectGraphemes(tables.mark, (mark) => letter + mark + letter, 2);
      expectGraphemes(tables.mark, (mark) => prepend + mark + letter, 2);
      expectGraphemes(tables.mark, (mark) => syllableLVT + mark + trailingJamo, 2);
    });

    it.each(['base', 'pictographic', 'consonant'] as const)(
      'should have code points of %s joined by zero width joiners only when pictographic',
      (name) => {
        // Joined on both sides: base + joiner + pictographic, letter, pictographic + joiner + base
        expectJoinedWhen(
          tables[name],
          (base) => base + zeroWidthJoiner + pictographic + letter + pictographic + zeroWidthJoiner + base,
          (properties) => properties.pictographic,
          { joined: 3, split: 5 },
        );
      },
    );

    it.each(['base', 'pictographic', 'consonant'] as const)(
      'should have code points of %s joined by linkers only when consonant',
      (name) => {
        // Joined on both sides: base + linker + consonant, letter, consonant + linker + base
        expectJoinedWhen(
          tables[name],
          (base) => base + linker + consonant + letter + consonant + linker + base,
          (properties) => properties.consonant,
          { joined: 3, split: 5 },
        );
      },
    );

    it('should have pictographics joined by zero width joiners only when separated by extends', () => {
      expectJoinedWhen(
        tables.mark,
        (mark) => pictographic + mark + zeroWidthJoiner + pictographic,
        (properties) => properties.extend,
        { joined: 1, split: 2 },
      );
    });

    it('should have consonants joined by linkers only when separated by transparents', () => {
      expectJoinedWhen(
        tables.mark,
        (mark) => consonant + mark + linker + consonant + letter + consonant + linker + mark + consonant,
        (properties) => properties.transparent,
        { joined: 3, split: 5 },
      );
    });

    it('should have consonants only joined by linkers', () => {
      expectJoinedWhen(
        tables.mark,
        (mark) => consonant + mark + consonant,
        (properties) => properties.linker,
        {
          joined: 1,
          split: 2,
        },
      );
    });

    it('should have leading jamos joined to the jamos and syllables coming after them', () => {
      expectGraphemes(tables.leadingJamo, (leading) => leading + leading + vowelJamo, 1);
      expectGraphemes(tables.leadingJamo, (leading) => leading + syllableLV, 1);
      expectGraphemes(tables.leadingJamo, (leading) => leading + syllableLVT, 1);
      expectGraphemes(tables.leadingJamo, (leading) => leading + trailingJamo, 2);
      expectGraphemes(tables.leadingJamo, (leading) => letter + leading + vowelJamo, 2);
      expectGraphemes(tables.leadingJamo, (leading) => syllableLVT + leading + vowelJamo, 2);
    });

    it('should have vowel jamos joined to leading jamos, vowel jamos and syllables without trailing consonant', () => {
      expectGraphemes(tables.vowelJamo, (vowel) => leadingJamo + vowel + vowel + trailingJamo, 1);
      expectGraphemes(tables.vowelJamo, (vowel) => syllableLV + vowel, 1);
      expectGraphemes(tables.vowelJamo, (vowel) => syllableLVT + vowel, 2);
      expectGraphemes(tables.vowelJamo, (vowel) => leadingJamo + vowel + leadingJamo + vowel, 2);
    });

    it('should have trailing jamos joined to vowel jamos, trailing jamos and syllables', () => {
      expectGraphemes(tables.trailingJamo, (trailing) => leadingJamo + vowelJamo + trailing + trailing, 1);
      expectGraphemes(tables.trailingJamo, (trailing) => syllableLV + trailing, 1);
      expectGraphemes(tables.trailingJamo, (trailing) => syllableLVT + trailing, 1);
      expectGraphemes(tables.trailingJamo, (trailing) => syllableLVT + trailing + leadingJamo + vowelJamo, 2);
      expectGraphemes(tables.trailingJamo, (trailing) => syllableLVT + trailing + vowelJamo, 2);
    });

    it('should have syllables joined to the jamos coming after them', () => {
      expectGraphemes(tables.syllableLV, (syllable) => syllable + vowelJamo + trailingJamo, 1);
      expectGraphemes(tables.syllableLVT, (syllable) => syllable + trailingJamo, 1);
      expectGraphemes(tables.syllableLVT, (syllable) => syllable + vowelJamo, 2);
    });
  });
});
