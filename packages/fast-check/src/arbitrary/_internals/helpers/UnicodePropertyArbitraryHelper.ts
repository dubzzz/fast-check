import type { Arbitrary } from '../../../check/arbitrary/definition/Arbitrary.js';
import { constantFrom } from '../../constantFrom.js';
import { nat } from '../../nat.js';
import { emojiSequences } from '../data/EmojiSequences.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import { indexToCodePointRangesUnmapperFor } from '../mappers/IndexToCodePointRanges.js';
import { indexToMappedConstantMapperFor } from '../mappers/IndexToMappedConstant.js';
import { convertGraphemeRangeToMapToConstantEntry } from './GraphemeRangesHelpers.js';
import { stringify } from '../../../utils/stringify.js';
import type { RegexToken } from './TokenizeRegex.js';
import type { ResolvedUnicodeProperty } from './UnicodePropertyData.js';
import { supportedPropertiesOfStrings } from './UnicodePropertyData.js';

function getPropertySpec(astNode: ResolvedUnicodeProperty): string {
  return astNode.value !== null ? `${astNode.key}=${astNode.value}` : astNode.key;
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
  const unicode = regex.unicode || regex.unicodeSets;
  const ranges: GraphemeRange[] = [];
  appendRangesForRegex(regex, 0, 0xd7ff, ranges);
  appendRangesForRegex(regex, 0xe000, unicode ? 0x10ffff : 0xffff, ranges);
  if (ranges.length === 0 && !unicode) {
    appendRangesForRegex(regex, 0xd800, 0xdfff, ranges); // lone surrogates, only when nothing else matches
  }
  return ranges;
}

const skinTones = ['🏻', '🏼', '🏽', '🏾', '🏿'];

function buildArbitraryForPropertyOfStrings(propertySpec: string): Arbitrary<string> {
  const specs =
    propertySpec === 'RGI_Emoji'
      ? supportedPropertiesOfStrings.filter((p) => p !== 'RGI_Emoji') // Much faster to test as the union of the other properties
      : [propertySpec];
  const specsSet = new Set(specs);
  const regex = new RegExp(`^(?:\\p{${specs.join('}|\\p{')}})$`, 'v');
  const strings: string[] = [];
  const tryPush = (candidate: string): void => {
    if (regex.test(candidate)) {
      strings.push(candidate);
    }
  };
  if (specsSet.has('Basic_Emoji') || specsSet.has('RGI_Emoji_Modifier_Sequence')) {
    const emojiRegex = /^\p{Emoji}$/u;
    const emojiModifierBaseRegex = /^\p{Emoji_Modifier_Base}$/u;
    for (let cp = 0; cp !== 0x20000; cp = cp !== 0x32ff ? cp + 1 : 0x1f000) {
      // From 0 (included) to 0x3300 (excluded) and from 0x1F000 (included) to 0x1FFFF (included)
      const emoji = String.fromCodePoint(cp);
      if (emojiRegex.test(emoji)) {
        tryPush(emoji);
        tryPush(emoji + '\uFE0F');
        if (emojiModifierBaseRegex.test(emoji)) {
          for (const tone of skinTones) {
            tryPush(emoji + tone);
          }
        }
      }
    }
  }
  if (specsSet.has('Emoji_Keycap_Sequence')) {
    for (const key of '#*0123456789') {
      tryPush(key + '\uFE0F\u20E3');
    }
  }
  if (specsSet.has('RGI_Emoji_Flag_Sequence')) {
    for (let first = 0x1f1e6; first <= 0x1f1ff; ++first) {
      for (let second = 0x1f1e6; second <= 0x1f1ff; ++second) {
        tryPush(String.fromCodePoint(first, second)); // Pairs of regional indicators
      }
    }
  }
  if (specsSet.has('RGI_Emoji_Tag_Sequence') || specsSet.has('RGI_Emoji_ZWJ_Sequence')) {
    const tryPushWithSkinTones = (shape: string, from: number): void => {
      const index = shape.indexOf('🏻', from); //  🏻 stands for any or no skin tone
      if (index === -1) {
        tryPush(shape);
        return;
      }
      const before = shape.slice(0, index);
      const after = shape.slice(index + 2);
      tryPushWithSkinTones(before + after, index);
      for (const tone of skinTones) {
        tryPushWithSkinTones(before + tone + after, index + 2);
      }
    };
    for (const row of emojiSequences) {
      const [prefixes, suffixes] = row.replaceAll('-', '\u200D').split(':');
      for (const prefix of prefixes.split(',')) {
        for (const suffix of suffixes.split(',')) {
          tryPushWithSkinTones(prefix + suffix, 0);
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
  return nat({ max: numChoices - 1 }).map(
    indexToMappedConstantMapperFor(entries),
    indexToCodePointRangesUnmapperFor(ranges),
  );
}

const cache = new Map<string, Arbitrary<string> | null>();
const rangesCache = new Map<string, GraphemeRange[]>();

export function unicodePropertyRanges(astNode: ResolvedUnicodeProperty): GraphemeRange[] {
  const escape = astNode.negate ? 'P' : 'p';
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
  const escape = astNode.negate ? 'P' : 'p';
  const cacheKey = `${escape}:${spec}`;
  let arbitrary = cache.get(cacheKey);
  if (arbitrary === undefined) {
    arbitrary = astNode.strings
      ? buildArbitraryForPropertyOfStrings(spec)
      : buildArbitraryForRanges(unicodePropertyRanges(astNode));
    cache.set(cacheKey, arbitrary);
  }
  if (arbitrary === null) {
    throw new Error(`No character matches the Unicode property \\${escape}{${spec}}`);
  }
  return arbitrary;
}

type ClassSetOperation = Extract<RegexToken, { type: 'ClassSubtraction' | 'ClassIntersection' }>;

// a--b--c is (a--b)--c: walk the left-deep chain without recursion, it may be longer than the stack is deep
export function classSetOperands(astNode: ClassSetOperation): RegexToken[] {
  const operands: RegexToken[] = [];
  let node: RegexToken = astNode;
  for (; node.type === astNode.type; node = node.left) {
    operands.push(node.right);
  }
  operands.push(node);
  return operands.reverse();
}

/**
 * Rebuild the source of a class, or of one of its members
 * @param flags - Flags of the regex changing what classes match: i, u and v
 */
export function classSource(astNode: RegexToken, flags: string): string {
  switch (astNode.type) {
    case 'Character': {
      const hexa = astNode.value.toString(16);
      return flags === 'i' ? `\\u${hexa.padStart(4, '0')}` : `\\u{${hexa}}`; // \u{61} needs the u or v flag
    }
    case 'CharacterClassRange':
      return `${classSource(astNode.min, flags)}-${classSource(astNode.max, flags)}`;
    case 'CharacterSet':
      switch (astNode.kind) {
        case 'digit':
          return astNode.negate ? '\\D' : '\\d';
        case 'space':
          return astNode.negate ? '\\S' : '\\s';
        case 'word':
          return astNode.negate ? '\\W' : '\\w';
        case 'property':
          return `\\${astNode.negate ? 'P' : 'p'}{${getPropertySpec(astNode)}}`;
      }
      break; // . cannot be part of a class
    case 'ClassStringDisjunction': {
      const strings = astNode.alternatives.map((string) => string.elements.map((n) => classSource(n, flags)).join(''));
      return `\\q{${strings.join('|')}}`;
    }
    case 'CharacterClass':
      return `[${astNode.negate ? '^' : ''}${astNode.elements.map((n) => classSource(n, flags)).join('')}]`;
    case 'ExpressionCharacterClass':
      return `[${astNode.negate ? '^' : ''}${classSource(astNode.expression, flags)}]`;
    case 'ClassSubtraction':
      return classSetOperands(astNode)
        .map((n) => classSource(n, flags))
        .join('--');
    case 'ClassIntersection':
      return classSetOperands(astNode)
        .map((n) => classSource(n, flags))
        .join('&&');
  }
  throw new Error(`Unexpected member of a class! Received: ${stringify(astNode)}`);
}

export function classRanges(astNode: RegexToken, flags: string): GraphemeRange[] {
  const source = classSource(astNode, flags);
  const cacheKey = `${flags}:${source}`;
  let ranges = rangesCache.get(cacheKey);
  if (ranges === undefined) {
    ranges = extractRangesForProperty(new RegExp(`^${source}$`, flags));
    rangesCache.set(cacheKey, ranges);
  }
  return ranges;
}

export function classArbitrary(astNode: RegexToken, flags: string): Arbitrary<string> {
  const source = classSource(astNode, flags);
  const cacheKey = `${flags}:${source}`;
  let arbitrary = cache.get(cacheKey);
  if (arbitrary === undefined) {
    arbitrary = buildArbitraryForRanges(classRanges(astNode, flags));
    cache.set(cacheKey, arbitrary);
  }
  if (arbitrary === null) {
    throw new Error(`No character matches the class ${source}`);
  }
  return arbitrary;
}
