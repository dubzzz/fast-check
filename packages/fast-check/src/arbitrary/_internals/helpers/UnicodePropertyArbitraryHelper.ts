import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { constantFrom } from '../../constantFrom.js';
import { nat } from '../../nat.js';
import { emojiSequences } from '../data/EmojiSequences.js';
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
const tones = ['', ...Array.from('🏻🏼🏽🏾🏿')];

function buildArbitraryForPropertyOfStrings(propertySpec: string): Arbitrary<string> {
  // RGI_Emoji is the union of the other properties, and is much faster to test as such
  const specs =
    propertySpec === 'RGI_Emoji' ? supportedPropertiesOfStrings.filter((p) => p !== 'RGI_Emoji') : [propertySpec];
  const regex = new RegExp(`^(?:\\p{${specs.join('}|\\p{')}})$`, 'v');
  const emojis: string[] = [];
  // Emojis are below U+3300 or between U+1F000 and U+1FFFF
  for (let cp = 0; cp !== 0x20000; cp = cp !== 0x32ff ? cp + 1 : 0x1f000) {
    if (emojiRegex.test(String.fromCodePoint(cp))) {
      emojis.push(String.fromCodePoint(cp));
    }
  }
  const components = emojis.filter((c) => emojiComponentRegex.test(c));
  const candidates = [
    // Basic_Emoji and RGI_Emoji_Modifier_Sequence: emojis alone, with U+FE0F or with a skin tone
    ...emojis.flatMap((c) => ['\uFE0F', ...tones].map((s) => c + s)),
    // Emoji_Keycap_Sequence and RGI_Emoji_Flag_Sequence
    ...components.flatMap((a) => [...components, '\uFE0F\u20E3'].map((b) => a + b)),
    // RGI_Emoji_Tag_Sequence and RGI_Emoji_ZWJ_Sequence
    ...emojiSequences.flatMap((row) => {
      const [prefixes, suffixes] = row.replaceAll('-', '\u200D').split(':');
      return prefixes.split(',').flatMap((prefix) =>
        suffixes.split(',').flatMap((suffix) => {
          const [first, ...rest] = (prefix + suffix).split('🏻');
          return rest.reduce((acc, part) => acc.flatMap((a) => tones.map((t) => a + t + part)), [first]);
        }),
      );
    }),
  ];
  return constantFrom(...candidates.filter((c) => regex.test(c)));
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
  return nat({ max: numChoices - 1 }).map(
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
