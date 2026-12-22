import { stringify } from '../../../utils/stringify.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import { fullAlphabetRanges } from '../data/GraphemeRanges.js';
import { intersectGraphemeRanges } from './GraphemeRangesHelpers.js';
import type { RegexToken } from './TokenizeRegex.js';
import { unicodePropertyRanges } from './UnicodePropertyArbitraryHelper.js';

// https://www.w3schools.com/jsref/jsref_regexp_whitespace.asp
export const wordChars: string[] = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_'];
export const digitChars: string[] = [...'0123456789'];
export const spaceChars: string[] = [
  ...' \t\r\n\v\f\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff',
];

function complementRanges(ranges: GraphemeRange[]): GraphemeRange[] {
  const complement: GraphemeRange[] = [];
  let from = 0;
  for (const [min, max] of ranges) {
    if (min > from) {
      complement.push([from, min - 1]);
    }
    from = max + 1;
  }
  if (from <= 0x10ffff) {
    complement.push([from, 0x10ffff]);
  }
  return complement;
}

const characterSetChars = { digit: digitChars, space: spaceChars, word: wordChars };

const characterSetRangesCache = new Map<string, GraphemeRange[]>();

function characterSetRanges(kind: 'digit' | 'space' | 'word', negate: boolean): GraphemeRange[] {
  const cacheKey = `${kind}:${negate}`;
  let ranges = characterSetRangesCache.get(cacheKey);
  if (ranges === undefined) {
    ranges = characterSetChars[kind]
      .map((c) => c.charCodeAt(0))
      .sort((a, b) => a - b)
      .map((c) => [c, c]);
    if (negate) {
      ranges = complementRanges(ranges); // \D, \W, \S
    }
    characterSetRangesCache.set(cacheKey, ranges);
  }
  return ranges;
}

function classMemberRanges(astNode: RegexToken): GraphemeRange[] {
  switch (astNode.type) {
    case 'CharacterClassRange':
      if (astNode.min.value <= astNode.max.value) {
        return [[astNode.min.value, astNode.max.value]];
      }
      break;
    case 'Character':
      return [[astNode.value, astNode.value]];
    case 'CharacterSet':
      if (astNode.kind === 'property') {
        return unicodePropertyRanges(astNode);
      }
      if (astNode.kind !== 'any') {
        return characterSetRanges(astNode.kind, astNode.negate);
      }
      break;
  }
  throw new Error(`Unsupported member of a negated class! Received: ${stringify(astNode)}`);
}

function rangesOutsideMembers(elements: RegexToken[], unicode: boolean): GraphemeRange[] {
  return elements.reduce<GraphemeRange[]>(
    (acc, n) => intersectGraphemeRanges(acc, complementRanges(classMemberRanges(n))),
    [[0, unicode ? 0x10ffff : 0xffff]],
  );
}

export function negatedClassRanges(elements: RegexToken[], unicode: boolean): GraphemeRange[] {
  const ranges = rangesOutsideMembers(elements, unicode);
  const rangesWithoutSurrogates = intersectGraphemeRanges(ranges, fullAlphabetRanges);
  // lone surrogates are only produced when the class matches nothing else, and never with u or v as they could pair
  return rangesWithoutSurrogates.length !== 0 || unicode ? rangesWithoutSurrogates : ranges;
}

const lineTerminatorRanges: GraphemeRange[] = [
  [0x0a, 0x0a],
  [0x0d, 0x0d],
  [0x2028, 0x2029],
];

function isSingleCharacterMember(astNode: RegexToken): boolean {
  if (astNode.type === 'CharacterSet') {
    return astNode.kind !== 'any' && (astNode.kind !== 'property' || !astNode.strings);
  }
  return astNode.type === 'Character' || astNode.type === 'CharacterClassRange';
}

/**
 * Ranges of the characters matched by a token consuming exactly one character: a character, a set or a class.
 * Null for any other token, including the nested classes and the strings of the v flag.
 */
export function singleCharacterRanges(astNode: RegexToken, unicode: boolean, dotAll: boolean): GraphemeRange[] | null {
  const allRanges: GraphemeRange[] = [[0, unicode ? 0x10ffff : 0xffff]];
  if (astNode.type === 'CharacterSet' && astNode.kind === 'any') {
    return dotAll ? allRanges : intersectGraphemeRanges(allRanges, complementRanges(lineTerminatorRanges));
  }
  if (astNode.type === 'CharacterClass') {
    if (!astNode.elements.every(isSingleCharacterMember)) {
      return null;
    }
    return astNode.negate
      ? negatedClassRanges(astNode.elements, unicode)
      : intersectGraphemeRanges(allRanges, complementRanges(rangesOutsideMembers(astNode.elements, unicode)));
  }
  if (astNode.type === 'CharacterClassRange' || !isSingleCharacterMember(astNode)) {
    return null;
  }
  return intersectGraphemeRanges(allRanges, classMemberRanges(astNode));
}

/**
 * Ranges of the characters of \w, or of \W when negated
 */
export function wordCharacterRanges(negate: boolean): GraphemeRange[] {
  return characterSetRanges('word', negate);
}

/**
 * Build a class matching exactly the characters of the given ranges
 */
export function classOfRanges(ranges: GraphemeRange[]): RegexToken {
  const elements = complementRanges(ranges).map(([min, max]): RegexToken => ({
    type: 'CharacterClassRange',
    min: { type: 'Character', value: min },
    max: { type: 'Character', value: max },
  }));
  // As a negated class, it is generated from its exact ranges
  return { type: 'CharacterClass', negate: true, elements };
}
