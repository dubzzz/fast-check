import type { Arbitrary } from '../../check/arbitrary/definition/Arbitrary.js';
import { mapToConstant } from '../mapToConstant.js';
import { nat } from '../nat.js';
import type { GraphemeRange } from './data/GraphemeRanges.js';
import {
  asciiAlphabetRanges,
  autonomousDecomposableGraphemeRanges,
  autonomousGraphemeRanges,
  fullAlphabetRanges,
} from './data/GraphemeRanges.js';
import type { GraphemeRangeEntry } from './helpers/GraphemeRangesHelpers.js';
import { convertGraphemeRangeToMapToConstantEntry, intersectGraphemeRanges } from './helpers/GraphemeRangesHelpers.js';
import { indexToCodePointRangesUnmapperFor } from './mappers/IndexToCodePointRanges.js';
import { indexToMappedConstantMapperFor } from './mappers/IndexToMappedConstant.js';

type StringUnitType = 'grapheme' | 'composite' | 'binary';
type StringUnitAlphabet = 'full' | 'ascii';
type StringUnitMapKey = `${StringUnitType}:${StringUnitAlphabet}`;

/**
 * Caching all already instanciated variations of stringUnit
 */
const registeredStringUnitInstancesMap: Partial<Record<StringUnitMapKey, Arbitrary<string>>> = Object.create(null);

/**
 * Pre-computed value of `intersectGraphemeRanges(asciiAlphabetRanges, autonomousGraphemeRanges)`,
 * no ascii grapheme being part of `autonomousDecomposableGraphemeRanges`.
 *
 * Having it pre-computed prevents the default unit of `string` (ie. 'grapheme-ascii') from
 * depending on the large tables of Unicode ranges.
 */
export const asciiAutonomousGraphemeRanges: GraphemeRange[] = [[0x20, 0x7e]];

function getOrCreateStringUnitInstance(key: StringUnitMapKey, build: () => Arbitrary<string>): Arbitrary<string> {
  const registered = registeredStringUnitInstancesMap[key];
  if (registered !== undefined) {
    return registered;
  }
  const stringUnitInstance = build();
  registeredStringUnitInstancesMap[key] = stringUnitInstance;
  return stringUnitInstance;
}

function getAlphabetRanges(alphabet: StringUnitAlphabet): GraphemeRange[] {
  switch (alphabet) {
    case 'full':
      return fullAlphabetRanges;
    case 'ascii':
      return asciiAlphabetRanges;
  }
}

function codePointFromRangesUnit(ranges: GraphemeRange[]): Arbitrary<string> {
  const entries: GraphemeRangeEntry[] = ranges.map((range) => convertGraphemeRangeToMapToConstantEntry(range));
  return nat({ max: entries.reduce((acc, entry) => acc + entry.num, 0) - 1 }).map(
    indexToMappedConstantMapperFor(entries),
    indexToCodePointRangesUnmapperFor(ranges),
  );
}

/**
 * Unit for 'binary' and 'binary-ascii'
 * (does not depend on the large tables of Unicode ranges)
 */
export function binaryStringUnit(alphabet: StringUnitAlphabet): Arbitrary<string> {
  return getOrCreateStringUnitInstance(`binary:${alphabet}`, () =>
    codePointFromRangesUnit(getAlphabetRanges(alphabet)),
  );
}

/**
 * Unit for 'grapheme-ascii'
 * (does not depend on the large tables of Unicode ranges)
 */
export function asciiGraphemeStringUnit(): Arbitrary<string> {
  return getOrCreateStringUnitInstance('grapheme:ascii', () =>
    mapToConstant(...asciiAutonomousGraphemeRanges.map((range) => convertGraphemeRangeToMapToConstantEntry(range))),
  );
}

function compositeStringUnit(alphabet: StringUnitAlphabet): Arbitrary<string> {
  return getOrCreateStringUnitInstance(`composite:${alphabet}`, () =>
    codePointFromRangesUnit(intersectGraphemeRanges(getAlphabetRanges(alphabet), autonomousGraphemeRanges)),
  );
}

function fullGraphemeStringUnit(): Arbitrary<string> {
  return getOrCreateStringUnitInstance('grapheme:full', () => {
    const alphabetRanges = getAlphabetRanges('full');
    const ranges = intersectGraphemeRanges(alphabetRanges, autonomousGraphemeRanges);
    const entries: GraphemeRangeEntry[] = ranges.map((range) => convertGraphemeRangeToMapToConstantEntry(range));
    const decomposedRanges = intersectGraphemeRanges(alphabetRanges, autonomousDecomposableGraphemeRanges);
    for (const range of decomposedRanges) {
      const rawEntry = convertGraphemeRangeToMapToConstantEntry(range);
      entries.push({
        num: rawEntry.num,
        build: (idInGroup) => rawEntry.build(idInGroup).normalize('NFD'),
      });
    }
    return mapToConstant(...entries);
  });
}

export function stringUnit(type: StringUnitType, alphabet: StringUnitAlphabet): Arbitrary<string> {
  switch (type) {
    case 'grapheme':
      return alphabet === 'ascii' ? asciiGraphemeStringUnit() : fullGraphemeStringUnit();
    case 'composite':
      return compositeStringUnit(alphabet);
    case 'binary':
      return binaryStringUnit(alphabet);
  }
}
