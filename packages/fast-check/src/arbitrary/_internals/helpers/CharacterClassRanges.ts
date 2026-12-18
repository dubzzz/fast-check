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

function escapeChars(escape: string): string[] | undefined {
  switch (escape.toLowerCase()) {
    case '\\d':
      return digitChars;
    case '\\w':
      return wordChars;
    case '\\s':
      return spaceChars;
  }
  return undefined;
}

const escapeRangesCache = new Map<string, GraphemeRange[]>();

function escapeRanges(escape: string): GraphemeRange[] | undefined {
  let ranges = escapeRangesCache.get(escape);
  if (ranges === undefined) {
    const chars = escapeChars(escape);
    if (chars === undefined) {
      return undefined;
    }
    ranges = chars
      .map((c) => c.charCodeAt(0))
      .sort((a, b) => a - b)
      .map((c) => [c, c]);
    if (escape !== escape.toLowerCase()) {
      ranges = complementRanges(ranges); // \D, \W, \S
    }
    escapeRangesCache.set(escape, ranges);
  }
  return ranges;
}

function classMemberRanges(astNode: RegexToken): GraphemeRange[] {
  switch (astNode.type) {
    case 'CharacterClassRange':
      if (astNode.min.codePoint <= astNode.max.codePoint) {
        return [[astNode.min.codePoint, astNode.max.codePoint]];
      }
      break; // eg.: [^a-\d]
    case 'UnicodeProperty':
      return unicodePropertyRanges(astNode);
    case 'Char': {
      const ranges = escapeRanges(astNode.value);
      if (ranges !== undefined || !Number.isNaN(astNode.codePoint)) {
        return ranges ?? [[astNode.codePoint, astNode.codePoint]];
      }
    }
  }
  throw new Error(`Unsupported member of a negated class! Received: ${stringify(astNode)}`);
}

export function negatedClassRanges(elements: RegexToken[], unicode: boolean): GraphemeRange[] {
  const ranges = elements.reduce<GraphemeRange[]>(
    (acc, n) => intersectGraphemeRanges(acc, complementRanges(classMemberRanges(n))),
    [[0, unicode ? 0x10ffff : 0xffff]],
  );
  const rangesWithoutSurrogates = intersectGraphemeRanges(ranges, fullAlphabetRanges);
  // lone surrogates are only produced when the class matches nothing else, and never with u or v as they could pair
  return rangesWithoutSurrogates.length !== 0 || unicode ? rangesWithoutSurrogates : ranges;
}
