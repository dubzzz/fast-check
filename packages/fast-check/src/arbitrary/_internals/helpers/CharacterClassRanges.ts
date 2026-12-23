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
  throw new Error(`Unsupported member of a class! Received: ${stringify(astNode)}`);
}

// lone surrogates are only produced when the class matches nothing else, and never with u or v as they could pair
function dropSurrogates(ranges: GraphemeRange[], unicode: boolean): GraphemeRange[] {
  const rangesWithoutSurrogates = ranges.flatMap((range) => intersectGraphemeRanges([range], fullAlphabetRanges));
  return rangesWithoutSurrogates.length !== 0 || unicode ? rangesWithoutSurrogates : ranges;
}

/**
 * Ranges matched by a class, without any overlap and following the order of its elements
 */
export function classRanges(elements: RegexToken[], unicode: boolean): GraphemeRange[] {
  const ranges: GraphemeRange[] = [];
  let remainingRanges: GraphemeRange[] = [[0, unicode ? 0x10ffff : 0xffff]];
  for (const n of elements) {
    const memberRanges = classMemberRanges(n);
    ranges.push(...intersectGraphemeRanges(remainingRanges, memberRanges));
    remainingRanges = intersectGraphemeRanges(remainingRanges, complementRanges(memberRanges));
  }
  return dropSurrogates(ranges, unicode);
}

export function negatedClassRanges(elements: RegexToken[], unicode: boolean): GraphemeRange[] {
  const ranges = elements.reduce<GraphemeRange[]>(
    (acc, n) => intersectGraphemeRanges(acc, complementRanges(classMemberRanges(n))),
    [[0, unicode ? 0x10ffff : 0xffff]],
  );
  return dropSurrogates(ranges, unicode);
}
