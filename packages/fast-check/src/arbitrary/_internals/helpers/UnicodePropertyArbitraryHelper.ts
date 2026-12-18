import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { constantFrom } from '../../constantFrom.js';
import { buildIndexArbitrary } from '../builders/IndexArbitraryBuilder.js';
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

const emojiRegex = /^\p{Emoji}$/u;
const emojiComponentRegex = /^\p{Emoji_Component}$/u;

function buildArbitraryForPropertyOfStrings(propertySpec: string): Arbitrary<string> {
  // Each string is an emoji, alone or followed by U+FE0F, by U+FE0F U+20E3 or by an emoji component
  const regex = new RegExp(`^\\p{${propertySpec}}$`, 'v');
  const emojiRanges = extractRangesForProperty(emojiRegex);
  const suffixes = ['', '\uFE0F', '\uFE0F\u20E3'];
  for (const [from, to] of emojiRanges) {
    for (let cp = from; cp <= to; ++cp) {
      const emoji = String.fromCodePoint(cp);
      if (emojiComponentRegex.test(emoji)) {
        suffixes.push(emoji);
      }
    }
  }
  const strings: string[] = [];
  for (const [from, to] of emojiRanges) {
    for (let cp = from; cp <= to; ++cp) {
      const emoji = String.fromCodePoint(cp);
      for (const suffix of suffixes) {
        const candidate = emoji + suffix;
        if (regex.test(candidate)) {
          strings.push(candidate);
        }
      }
    }
  }
  return constantFrom(...strings);
}

export function buildArbitraryForRanges(ranges: GraphemeRange[]): Arbitrary<string> | null {
  if (ranges.length === 0) {
    return null;
  }
  const entries = ranges.map((range) => convertGraphemeRangeToMapToConstantEntry(range));
  let numChoices = 0;
  for (const entry of entries) {
    numChoices += entry.num;
  }
  return buildIndexArbitrary(0, numChoices - 1).map(
    indexToMappedConstantMapperFor(entries),
    indexToCodePointRangesUnmapperFor(ranges),
  );
}

const cache = new Map<string, Arbitrary<string> | null>();
const rangesCache = new Map<string, GraphemeRange[]>();

export function unicodePropertyRanges(astNode: ResolvedUnicodeProperty): GraphemeRange[] {
  const escape = astNode.negative ? 'P' : 'p';
  const spec = getPropertySpec(astNode);
  let ranges = rangesCache.get(`${escape}:${spec}`);
  if (ranges === undefined) {
    ranges = extractRangesForProperty(new RegExp(`^\\${escape}{${spec}}$`, 'u'));
    rangesCache.set(`${escape}:${spec}`, ranges);
  }
  return ranges;
}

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
      ? buildArbitraryForPropertyOfStrings(spec)
      : buildArbitraryForRanges(unicodePropertyRanges(astNode));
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
    arbitrary = buildArbitraryForRanges(extractRangesForProperty(new RegExp(`^${classSource}$`, 'v')));
    cache.set(classSource, arbitrary);
  }
  if (arbitrary === null) {
    throw new Error(`No character matches the class ${classSource}`);
  }
  return arbitrary;
}
