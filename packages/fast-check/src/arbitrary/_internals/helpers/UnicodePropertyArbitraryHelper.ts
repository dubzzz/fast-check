import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { nat } from '../../nat.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import { indexToCodePointRangesUnmapperFor } from '../mappers/IndexToCodePointRanges.js';
import { indexToMappedConstantMapperFor } from '../mappers/IndexToMappedConstant.js';
import { convertGraphemeRangeToMapToConstantEntry } from './GraphemeRangesHelpers.js';
import type { ResolvedUnicodeProperty } from './UnicodePropertyData.js';

function getPropertySpec(astNode: ResolvedUnicodeProperty): string {
  if (astNode.binary || astNode.shorthand) {
    return astNode.value;
  }
  return `${astNode.name}=${astNode.value}`;
}

export function appendRangesForRegex(regex: RegExp, from: number, to: number, ranges: GraphemeRange[]): void {
  let currentRangeStart = -1;
  for (let cp = from; cp <= to; ++cp) {
    if (regex.test(String.fromCodePoint(cp))) {
      if (currentRangeStart === -1) {
        currentRangeStart = cp;
      }
    } else if (currentRangeStart !== -1) {
      const rangeEnd = cp - 1;
      ranges.push(currentRangeStart === rangeEnd ? [rangeEnd] : [currentRangeStart, rangeEnd]);
      currentRangeStart = -1;
    }
  }
  if (currentRangeStart !== -1) {
    ranges.push(currentRangeStart === to ? [to] : [currentRangeStart, to]);
  }
}

function extractRangesForProperty(propertySpec: string, negative: boolean): GraphemeRange[] {
  const escape = negative ? 'P' : 'p';
  const regex = new RegExp(`^\\${escape}{${propertySpec}}$`, 'u');
  const ranges: GraphemeRange[] = [];
  appendRangesForRegex(regex, 0, 0xd7ff, ranges);
  appendRangesForRegex(regex, 0xe000, 0x10ffff, ranges);
  return ranges;
}

function buildArbitraryForProperty(propertySpec: string, negative: boolean): Arbitrary<string> {
  const ranges = extractRangesForProperty(propertySpec, negative);
  if (ranges.length === 0) {
    throw new Error(`No character matches the Unicode property \\${negative ? 'P' : 'p'}{${propertySpec}}`);
  }
  const entries = ranges.map((range) => convertGraphemeRangeToMapToConstantEntry(range));
  let numChoices = 0;
  for (const entry of entries) {
    numChoices += entry.num;
  }
  // Unmapping relies on the ranges: contrary to mapToConstant, it does not have to build a reverse mapping holding
  // every character of the property (more than a hundred thousand for some of them).
  return nat({ max: numChoices - 1 }).map(
    indexToMappedConstantMapperFor(entries),
    indexToCodePointRangesUnmapperFor(ranges),
  );
}

// Arbitraries are cached, not only their ranges: we want the work done lazily by an instance (on its first call to
// canShrinkWithoutContext or the slices computed by string for its units) to be reused by any later regex using the
// same property.
const cache = new Map<string, Arbitrary<string>>();

/**
 * Build an arbitrary producing characters matching a Unicode property (`\p{…}` / `\P{…}`).
 */
export function unicodePropertyArbitrary(astNode: ResolvedUnicodeProperty): Arbitrary<string> {
  const spec = getPropertySpec(astNode);
  const cacheKey = `${astNode.negative ? 'P' : 'p'}:${spec}`;
  const cachedArbitrary = cache.get(cacheKey);
  if (cachedArbitrary !== undefined) {
    return cachedArbitrary;
  }
  const arbitrary = buildArbitraryForProperty(spec, astNode.negative);
  cache.set(cacheKey, arbitrary);
  return arbitrary;
}
