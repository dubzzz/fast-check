import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { constantFrom } from '../../constantFrom.js';
import { nat } from '../../nat.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import { indexToCodePointRangesUnmapperFor } from '../mappers/IndexToCodePointRanges.js';
import { indexToMappedConstantMapperFor } from '../mappers/IndexToMappedConstant.js';
import { convertGraphemeRangeToMapToConstantEntry } from './GraphemeRangesHelpers.js';
import type { ResolvedUnicodeProperty } from './UnicodePropertyData.js';
import { supportedPropertiesOfStrings } from './UnicodePropertyData.js';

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
      ranges.push([currentRangeStart, cp - 1]);
      currentRangeStart = -1;
    }
  }
  if (currentRangeStart !== -1) {
    ranges.push([currentRangeStart, to]);
  }
}

function extractRangesForProperty(regex: RegExp): GraphemeRange[] {
  const ranges: GraphemeRange[] = [];
  appendRangesForRegex(regex, 0, 0xd7ff, ranges);
  appendRangesForRegex(regex, 0xe000, 0x10ffff, ranges);
  return ranges;
}

function extractStringsForProperty(propertySpec: string): string[] {
  // Each string is an emoji, alone or followed by U+FE0F, by U+FE0F U+20E3 or by an emoji component
  const regex = new RegExp(`^\\p{${propertySpec}}$`, 'v');
  const emojis = extractRangesForProperty(/^\p{Emoji}$/u).flatMap(([from, to]) =>
    Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i)),
  );
  const suffixes = ['', '\uFE0F', '\uFE0F\u20E3', ...emojis.filter((c) => /^\p{Emoji_Component}$/u.test(c))];
  return emojis.flatMap((c) => suffixes.map((s) => c + s)).filter((s) => regex.test(s));
}

function buildArbitraryForProperty(regex: RegExp): Arbitrary<string> | null {
  const ranges = extractRangesForProperty(regex);
  if (ranges.length === 0) {
    return null;
  }
  const entries = ranges.map((range) => convertGraphemeRangeToMapToConstantEntry(range));
  let numChoices = 0;
  for (const entry of entries) {
    numChoices += entry.num;
  }
  return nat({ max: numChoices - 1 }).map(
    indexToMappedConstantMapperFor(entries),
    indexToCodePointRangesUnmapperFor(ranges),
  );
}

const cache = new Map<string, Arbitrary<string> | null>();

/**
 * Build an arbitrary producing characters matching a Unicode property (`\p{…}` / `\P{…}`).
 */
export function unicodePropertyArbitrary(astNode: ResolvedUnicodeProperty): Arbitrary<string> {
  const spec = getPropertySpec(astNode);
  const escape = astNode.negative ? 'P' : 'p';
  const cacheKey = `${escape}:${spec}`;
  let arbitrary = cache.get(cacheKey);
  if (arbitrary === undefined) {
    arbitrary = supportedPropertiesOfStrings.includes(spec)
      ? constantFrom(...extractStringsForProperty(spec))
      : buildArbitraryForProperty(new RegExp(`^\\${escape}{${spec}}$`, 'u'));
    cache.set(cacheKey, arbitrary);
  }
  if (arbitrary === null) {
    throw new Error(`No character matches the Unicode property \\${escape}{${spec}}`);
  }
  return arbitrary;
}

export function unicodeSetsClassArbitrary(classSource: string): Arbitrary<string> {
  let arbitrary = cache.get(classSource);
  if (arbitrary === undefined) {
    arbitrary = buildArbitraryForProperty(new RegExp(`^${classSource}$`, 'v'));
    cache.set(classSource, arbitrary);
  }
  if (arbitrary === null) {
    throw new Error(`No character matches the class ${classSource}`);
  }
  return arbitrary;
}
