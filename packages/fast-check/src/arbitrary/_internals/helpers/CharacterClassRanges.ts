import { stringify } from '../../../utils/stringify.js';
import type { GraphemeRange } from '../data/GraphemeRanges.js';
import { fullAlphabetRanges } from '../data/GraphemeRanges.js';
import { intersectGraphemeRanges } from './GraphemeRangesHelpers.js';
import type * as RegexAst from './RegexAst.js';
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

function escapeChars(kind: RegexAst.EscapeCharacterSet['kind']): string[] {
  switch (kind) {
    case 'digit':
      return digitChars;
    case 'word':
      return wordChars;
    case 'space':
      return spaceChars;
  }
}

const escapeRangesCache = new Map<string, GraphemeRange[]>();

function escapeRanges(astNode: RegexAst.EscapeCharacterSet): GraphemeRange[] {
  const escape = `${astNode.kind}:${astNode.negate}`;
  let ranges = escapeRangesCache.get(escape);
  if (ranges === undefined) {
    ranges = escapeChars(astNode.kind)
      .map((c) => c.charCodeAt(0))
      .sort((a, b) => a - b)
      .map((c) => [c, c]);
    if (astNode.negate) {
      ranges = complementRanges(ranges); // \D, \W, \S
    }
    escapeRangesCache.set(escape, ranges);
  }
  return ranges;
}

type ClassMember =
  | RegexAst.CharacterClassElement
  | RegexAst.ClassIntersection
  | RegexAst.ClassSubtraction
  | RegexAst.StringAlternative;

/**
 * Code points matched by none of the members
 */
function noneOfRanges(members: ClassMember[]): GraphemeRange[] {
  return members.reduce<GraphemeRange[]>(
    // oxlint-disable-next-line no-use-before-define
    (acc, n) => intersectGraphemeRanges(acc, complementRanges(classMemberRanges(n))),
    [[0, 0x10ffff]],
  );
}

function classMemberRanges(astNode: ClassMember): GraphemeRange[] {
  switch (astNode.type) {
    case 'CharacterClassRange':
      return [[astNode.min.value, astNode.max.value]];
    case 'CharacterSet':
      return astNode.kind === 'property' ? unicodePropertyRanges(astNode) : escapeRanges(astNode);
    case 'Character':
      return [[astNode.value, astNode.value]];
    case 'CharacterClass':
      return astNode.negate ? noneOfRanges(astNode.elements) : complementRanges(noneOfRanges(astNode.elements));
    case 'ExpressionCharacterClass': {
      const ranges = classMemberRanges(astNode.expression);
      return astNode.negate ? complementRanges(ranges) : ranges;
    }
    case 'ClassIntersection':
      return intersectGraphemeRanges(classMemberRanges(astNode.left), classMemberRanges(astNode.right));
    case 'ClassSubtraction':
      return intersectGraphemeRanges(
        classMemberRanges(astNode.left),
        complementRanges(classMemberRanges(astNode.right)),
      );
    case 'ClassStringDisjunction':
      return complementRanges(noneOfRanges(astNode.alternatives));
    case 'StringAlternative':
      if (astNode.elements.length === 1) {
        return classMemberRanges(astNode.elements[0]);
      }
      break; // eg.: [[a-z]--\q{ab}]
  }
  throw new Error(`Unsupported member of a class! Received: ${stringify(astNode)}`);
}

/**
 * Code points matched by a class, eg.: [^a-z] or [\p{L}--[a-z]]
 */
export function classRanges(
  astNode: RegexAst.CharacterClass | RegexAst.ExpressionCharacterClass,
  unicode: boolean,
): GraphemeRange[] {
  const ranges = intersectGraphemeRanges(classMemberRanges(astNode), [[0, unicode ? 0x10ffff : 0xffff]]);
  const rangesWithoutSurrogates = intersectGraphemeRanges(ranges, fullAlphabetRanges);
  // lone surrogates are only produced when the class matches nothing else, and never with u or v as they could pair
  return rangesWithoutSurrogates.length !== 0 || unicode ? rangesWithoutSurrogates : ranges;
}
