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
  const ranges: GraphemeRange[] = [];
  appendRangesForRegex(regex, 0, 0xd7ff, ranges);
  appendRangesForRegex(regex, 0xe000, 0x10ffff, ranges);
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
 * With the flag i, addMissingCases replaces the characters of the strings \q{...} by classes holding all their cases.
 * These cases are ordered so the first one can stand for all of them: \q{ab} and \q{AB} are both seen as \q{AB}.
 */
export function stringCharacter(astNode: RegexToken): RegexToken {
  return astNode.type === 'CharacterClass' ? astNode.elements[0] : astNode;
}

export function unicodeSetsClassSource(astNode: RegexToken): string {
  switch (astNode.type) {
    case 'Character':
      return `\\u{${astNode.value.toString(16)}}`;
    case 'CharacterClassRange':
      return `${unicodeSetsClassSource(astNode.min)}-${unicodeSetsClassSource(astNode.max)}`;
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
      const strings = astNode.alternatives.map((string) =>
        string.elements.map((n) => unicodeSetsClassSource(stringCharacter(n))).join(''),
      );
      return `\\q{${strings.join('|')}}`;
    }
    case 'CharacterClass':
      return `[${astNode.negate ? '^' : ''}${astNode.elements.map((n) => unicodeSetsClassSource(n)).join('')}]`;
    case 'ExpressionCharacterClass':
      return `[${astNode.negate ? '^' : ''}${unicodeSetsClassSource(astNode.expression)}]`;
    case 'ClassSubtraction':
      return classSetOperands(astNode)
        .map((n) => unicodeSetsClassSource(n))
        .join('--');
    case 'ClassIntersection':
      return classSetOperands(astNode)
        .map((n) => unicodeSetsClassSource(n))
        .join('&&');
  }
  throw new Error(`Unexpected member of a class! Received: ${stringify(astNode)}`);
}

export function unicodeSetsClassRanges(astNode: RegexToken): GraphemeRange[] {
  const classSource = unicodeSetsClassSource(astNode);
  let ranges = rangesCache.get(classSource);
  if (ranges === undefined) {
    ranges = extractRangesForProperty(new RegExp(`^${classSource}$`, 'v'));
    rangesCache.set(classSource, ranges);
  }
  return ranges;
}

export function unicodeSetsClassArbitrary(astNode: RegexToken): Arbitrary<string> {
  const classSource = unicodeSetsClassSource(astNode);
  let arbitrary = cache.get(classSource);
  if (arbitrary === undefined) {
    arbitrary = buildArbitraryForRanges(unicodeSetsClassRanges(astNode));
    cache.set(classSource, arbitrary);
  }
  if (arbitrary === null) {
    throw new Error(`No character matches the class ${classSource}`);
  }
  return arbitrary;
}
