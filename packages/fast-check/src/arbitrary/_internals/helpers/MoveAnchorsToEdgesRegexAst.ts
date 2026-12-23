import type { RegexToken } from './TokenizeRegex.js';
import { unicodeSetsClassSource } from './UnicodePropertyArbitraryHelper.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;
type Flags = { multiline: boolean; dotAll: boolean };

/** null when nothing can match */
type MaybeToken = RegexToken | null;

const empty: RegexToken = { type: 'Alternative', elements: [] };

// https://tc39.es/ecma262/#prod-LineTerminator
const lineTerminators = [0x0a, 0x0d, 0x2028, 0x2029];

function toAlternative(astNode: RegexToken): AlternativeRegexToken {
  return astNode.type === 'Alternative' ? astNode : { type: 'Alternative', elements: [astNode] };
}

function concat(astNodes: MaybeToken[]): MaybeToken {
  return astNodes.every((n) => n !== null)
    ? { type: 'Alternative', elements: astNodes.flatMap((n) => toAlternative(n).elements) }
    : null;
}

function union(astNodes: MaybeToken[]): MaybeToken {
  const matching = astNodes.filter((n) => n !== null);
  return matching.length > 1 ? { type: 'Group', alternatives: matching.map(toAlternative) } : (matching[0] ?? null);
}

function repeat(astNode: MaybeToken, min: number, max: number): MaybeToken {
  if (max < min || max < 0) {
    return null;
  }
  if (astNode === null || max === 0) {
    return min <= 0 ? empty : null;
  }
  const element: RegexToken = astNode.type === 'Alternative' ? { type: 'Group', alternatives: [astNode] } : astNode;
  return { type: 'Quantifier', min: Math.max(0, min), max, element };
}

/** Restrict a token to what it matches without consuming any character */
function onlyEmpty(astNode: MaybeToken): MaybeToken {
  switch (astNode?.type) {
    case 'Assertion':
      return astNode;
    case 'Quantifier':
      return astNode.min === 0 ? empty : onlyEmpty(astNode.element);
    case 'Alternative':
      return concat(astNode.elements.map(onlyEmpty));
    case 'Group':
    case 'CapturingGroup':
      return union(astNode.alternatives.map(onlyEmpty));
    default:
      return null;
  }
}

/** Restrict a token to what it matches when ending with a new line, as ^ can follow it with the m flag */
function endingWithNewLine(astNode: MaybeToken, flags: Flags): MaybeToken {
  if (!flags.multiline) {
    return null;
  }
  switch (astNode?.type) {
    case 'Character':
      return lineTerminators.includes(astNode.value) ? astNode : null;
    case 'CharacterSet':
    case 'CharacterClass':
    case 'ExpressionCharacterClass': {
      const source = astNode.type === 'CharacterSet' && astNode.kind === 'any' ? '.' : unicodeSetsClassSource(astNode);
      const regex = new RegExp(source, flags.dotAll ? 'sv' : 'v');
      const newLines = lineTerminators.filter((c) => regex.test(String.fromCodePoint(c)));
      const elements = newLines.map((value): RegexToken => ({ type: 'Character', value }));
      return elements.length !== 0 ? { type: 'CharacterClass', negate: false, elements } : null;
    }
    case 'Quantifier':
      return concat([
        repeat(astNode.element, astNode.min - 1, astNode.max - 1),
        endingWithNewLine(astNode.element, flags),
      ]);
    case 'Alternative': {
      // The new line comes from the last element that cannot be empty or from one of the elements after it
      const lastIndex = astNode.elements.findLastIndex((n) => onlyEmpty(n) === null);
      const start = Math.max(0, lastIndex);
      const endings = astNode.elements
        .slice(start)
        .map((n, index, tail) =>
          concat([...tail.slice(0, index), endingWithNewLine(n, flags), ...tail.slice(index + 1).map(onlyEmpty)]),
        );
      return concat([...astNode.elements.slice(0, start), union(endings)]);
    }
    case 'Group':
    case 'CapturingGroup':
      return union(astNode.alternatives.map((n) => endingWithNewLine(n, flags)));
    default:
      return null;
  }
}

function hasInnerAnchor(astNode: RegexToken, isFirst: boolean, isLast: boolean): boolean {
  switch (astNode.type) {
    case 'Assertion':
      return (astNode.kind === 'start' && !isFirst) || (astNode.kind === 'end' && !isLast);
    case 'Quantifier':
      return hasInnerAnchor(astNode.element, false, false);
    case 'Alternative':
      return astNode.elements.some((n, index) =>
        hasInnerAnchor(n, isFirst && index === 0, isLast && index === astNode.elements.length - 1),
      );
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup':
      return astNode.alternatives.some((n) => hasInnerAnchor(n, isFirst, isLast));
    default:
      return false;
  }
}

/** What a token matches when it goes through ^, with ^ to be added before it, and what it matches otherwise */
type SplitToken = { anchored: MaybeToken; others: MaybeToken };

function splitOnStart(astNode: RegexToken, flags: Flags): SplitToken {
  switch (astNode.type) {
    case 'Quantifier': {
      const { min, max } = astNode;
      const { anchored, others } = splitOnStart(astNode.element, flags);
      const endingAnchored = endingWithNewLine(anchored, flags);
      const endingOthers = endingWithNewLine(others, flags);
      // Past the first repetition, ^ can only follow repetitions that are empty or end with a new line
      const following = concat([repeat(union([endingAnchored, endingOthers]), min - 2, max - 2), anchored]);
      return {
        anchored: union([
          concat([anchored, repeat(others, min - 1, max - 1)]),
          concat([onlyEmpty(anchored), anchored, repeat(others, 0, min - 2)]),
          concat([endingAnchored, following]),
        ]),
        others: union([repeat(others, min, max), concat([endingOthers, following])]),
      };
    }
    case 'Alternative': {
      const index = astNode.elements.findLastIndex((n) => hasInnerAnchor(n, false, false));
      if (index === -1) {
        return { anchored: null, others: astNode };
      }
      const before = splitOnStart({ ...astNode, elements: astNode.elements.slice(0, index) }, flags);
      const { anchored, others } = splitOnStart(astNode.elements[index], flags);
      const after: RegexToken = { ...astNode, elements: astNode.elements.slice(index + 1) };
      // ^ can only follow elements that are empty or end with a new line
      return {
        anchored: union([
          concat([before.anchored, others, after]),
          concat([onlyEmpty(union([before.anchored, before.others])), anchored, after]),
          concat([endingWithNewLine(before.anchored, flags), anchored, after]),
        ]),
        others: union([
          concat([before.others, others, after]),
          concat([endingWithNewLine(before.others, flags), anchored, after]),
        ]),
      };
    }
    case 'Group':
    case 'CapturingGroup': {
      const alternatives = astNode.alternatives.map((n) => splitOnStart(n, flags));
      return {
        anchored: union(alternatives.map((n) => n.anchored)),
        others: union(alternatives.map((n) => n.others)),
      };
    }
    default:
      return astNode.type === 'Assertion' && astNode.kind === 'start'
        ? { anchored: empty, others: null }
        : { anchored: null, others: astNode };
  }
}

/** Swap the start and the end of a token */
function mirror(astNode: RegexToken): RegexToken {
  switch (astNode.type) {
    case 'Assertion':
      if (astNode.kind === 'start' || astNode.kind === 'end') {
        return { ...astNode, kind: astNode.kind === 'start' ? 'end' : 'start' };
      }
      return astNode;
    case 'Quantifier':
      return { ...astNode, element: mirror(astNode.element) };
    case 'Alternative':
      return { ...astNode, elements: astNode.elements.map(mirror).reverse() };
    case 'Group':
    case 'CapturingGroup':
      return { ...astNode, alternatives: astNode.alternatives.map((n) => toAlternative(mirror(n))) };
    default:
      return astNode;
  }
}

function moveStartToEdge(alternatives: RegexToken[], flags: Flags): RegexToken[] {
  return alternatives.flatMap((alternative) => {
    const { anchored, others } = splitOnStart(alternative, flags);
    return [others, concat([{ type: 'Assertion', kind: 'start' }, anchored])].filter((n) => n !== null);
  });
}

/**
 * Revamp a regex token tree so that ^ and $ are only found as first and last elements of the alternatives of the pattern.
 * A tree only having them on its edges is left untouched.
 *
 * WARNING: The produced tree may not define the same groups.
 * With the m flag, it may also match fewer strings when ^ or $ are part of a repetition.
 */
export function moveAnchorsToEdges(astNode: RegexToken, flags: Flags): RegexToken {
  if (astNode.type !== 'Pattern' || !hasInnerAnchor(astNode, true, true)) {
    return astNode;
  }
  const startMoved = moveStartToEdge(astNode.alternatives, flags);
  const endMoved = moveStartToEdge(startMoved.map(mirror), flags); // once mirrored, $ is ^
  if (endMoved.length === 0) {
    throw new Error('Unable to satisfy the anchors of the regex');
  }
  return { ...astNode, alternatives: endMoved.map((n) => toAlternative(mirror(n))) };
}
