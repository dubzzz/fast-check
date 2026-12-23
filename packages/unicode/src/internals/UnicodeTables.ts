import type { CodePointSet } from './CodePointSet.js';
import { codePointSetFromRanges, decodeCodePointSet, lastIndexNotAbove, mergeCodePointSets } from './CodePointSet.js';
import {
  bases,
  controls,
  everyVersion,
  leadingJamos,
  marks,
  prepends,
  regionalIndicators,
  trailingJamos,
  vowelJamos,
} from './data/UnicodeData.js';
import { assertUnmappable } from './Unmappable.js';

/**
 * The role played by a code point when splitting text into graphemes
 */
export type CodePointKind =
  | 'control'
  | 'prepend'
  | 'regionalIndicator'
  | 'leadingJamo'
  | 'vowelJamo'
  | 'trailingJamo'
  | 'syllableLV'
  | 'syllableLVT'
  | 'base'
  | 'mark';

/**
 * Details on how a code point behaves regarding graphemes.
 *
 * Except kind, all the properties are masks made of one bit per supported version of Unicode:
 * the bit is set whenever the property holds for the version.
 */
export type CodePointProperties = {
  kind: CodePointKind;
  /** Only for base: versions for which the code point is Extended_Pictographic, such code points can be joined by a ZWJ */
  pictographic: number;
  /** Only for base: versions for which the code point is a consonant able to form conjuncts */
  consonant: number;
  /** Only for mark: versions for which the code point is Extend, such code points can stand between a pictographic and a ZWJ */
  extend: number;
  /** Only for mark: versions for which the code point can stand between the consonants of a conjunct */
  transparent: number;
  /** Only for mark: versions for which the code point links the consonants of a conjunct together */
  linker: number;
};

/**
 * All the code points we know how to deal with, sorted by the role they play in graphemes.
 * Each of them behaves the exact same way whatever the supported version of Unicode.
 */
export type UnicodeTables = {
  control: CodePointSet;
  prepend: CodePointSet;
  regionalIndicator: CodePointSet;
  leadingJamo: CodePointSet;
  vowelJamo: CodePointSet;
  trailingJamo: CodePointSet;
  syllableLV: CodePointSet;
  syllableLVT: CodePointSet;
  /** Bases never getting joined to the next base, at least not for all versions */
  base: CodePointSet;
  /** Bases being pictographic for all versions */
  pictographic: CodePointSet;
  /** Bases being consonant for all versions */
  consonant: CodePointSet;
  /** Any mark */
  mark: CodePointSet;
  /** Marks being extend for all versions */
  extend: CodePointSet;
  /** Marks being transparent for all versions */
  transparent: CodePointSet;
  /** Marks being transparent for all versions, without the ones being linker for all versions */
  transparentNotLinker: CodePointSet;
  /** Marks being linker for all versions */
  linker: CodePointSet;
  /** Extract the properties of a code point received as a string, throw if we do not support this code point */
  propertiesOf: (codePoint: string) => CodePointProperties;
};

const firstSyllable = 0xac00;
const numSyllablesLV = 399;
const numSyllablesPerLV = 28; // one LV followed by 27 LVT

function buildUnicodeTables(): UnicodeTables {
  const registered: { set: CodePointSet; properties: CodePointProperties }[] = [];
  function register(set: CodePointSet, kind: CodePointKind, masks: Partial<CodePointProperties> = {}): CodePointSet {
    const properties = { kind, pictographic: 0, consonant: 0, extend: 0, transparent: 0, linker: 0, ...masks };
    registered.push({ set, properties });
    return set;
  }
  function select(kind: CodePointKind, predicate: (properties: CodePointProperties) => boolean): CodePointSet {
    return mergeCodePointSets(
      registered.filter(({ properties }) => properties.kind === kind && predicate(properties)).map(({ set }) => set),
    );
  }

  const lineFeed = codePointSetFromRanges([[0x0a, 0x0a]]); // behaves as controls as we never produce a lonely carriage return
  const syllablesLV: [number, number][] = [];
  const syllablesLVT: [number, number][] = [];
  for (let index = 0; index !== numSyllablesLV; ++index) {
    const syllableLV = firstSyllable + index * numSyllablesPerLV;
    syllablesLV.push([syllableLV, syllableLV]);
    syllablesLVT.push([syllableLV + 1, syllableLV + numSyllablesPerLV - 1]);
  }
  for (const { codePoints, ...masks } of bases) {
    register(decodeCodePointSet(codePoints), 'base', masks);
  }
  for (const { codePoints, ...masks } of marks) {
    register(decodeCodePointSet(codePoints), 'mark', masks);
  }
  const tables = {
    control: register(mergeCodePointSets([decodeCodePointSet(controls), lineFeed]), 'control'),
    prepend: register(decodeCodePointSet(prepends), 'prepend'),
    regionalIndicator: register(decodeCodePointSet(regionalIndicators), 'regionalIndicator'),
    leadingJamo: register(decodeCodePointSet(leadingJamos), 'leadingJamo'),
    vowelJamo: register(decodeCodePointSet(vowelJamos), 'vowelJamo'),
    trailingJamo: register(decodeCodePointSet(trailingJamos), 'trailingJamo'),
    syllableLV: register(codePointSetFromRanges(syllablesLV), 'syllableLV'),
    syllableLVT: register(codePointSetFromRanges(syllablesLVT), 'syllableLVT'),
    base: select(
      'base',
      (properties) => properties.pictographic !== everyVersion && properties.consonant !== everyVersion,
    ),
    pictographic: select('base', (properties) => properties.pictographic === everyVersion),
    consonant: select('base', (properties) => properties.consonant === everyVersion),
    mark: select('mark', () => true),
    extend: select('mark', (properties) => properties.extend === everyVersion),
    transparent: select('mark', (properties) => properties.transparent === everyVersion),
    transparentNotLinker: select(
      'mark',
      (properties) => properties.transparent === everyVersion && properties.linker !== everyVersion,
    ),
    linker: select('mark', (properties) => properties.linker === everyVersion),
  };

  // Ranges of all the registered sets with their properties, sorted to be able to look for a code point
  const ranges: { first: number; last: number; properties: CodePointProperties }[] = [];
  for (const { set, properties } of registered) {
    for (let index = 0; index !== set.firsts.length; ++index) {
      ranges.push({ first: set.firsts[index], last: set.lasts[index], properties });
    }
  }
  ranges.sort((rangeA, rangeB) => rangeA.first - rangeB.first);
  const firsts = ranges.map((range) => range.first);

  function propertiesOf(codePoint: string): CodePointProperties {
    const value = codePoint.codePointAt(0);
    assertUnmappable(value !== undefined);
    const range = ranges[lastIndexNotAbove(firsts, value)];
    assertUnmappable(range !== undefined && value <= range.last);
    return range.properties;
  }
  return { ...tables, propertiesOf };
}

let cachedUnicodeTables: UnicodeTables | undefined;

/**
 * Access the tables describing the code points, they are built when requested for the first time
 */
export function getUnicodeTables(): UnicodeTables {
  return (cachedUnicodeTables ??= buildUnicodeTables());
}
