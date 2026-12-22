import type { GraphemeRange } from '../data/GraphemeRanges.js';
import { classOfRanges, singleCharacterRanges, wordCharacterRanges } from './CharacterClassRanges.js';
import { intersectGraphemeRanges } from './GraphemeRangesHelpers.js';
import type { RegexToken } from './TokenizeRegex.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;
type Flags = { unicode: boolean; dotAll: boolean };

/** Kind of the character on one side of a word boundary, the start and the end of the string being non-word */
type Kind = 'word' | 'nonWord';
const kinds: Kind[] = ['word', 'nonWord'];

/** A character, a set or a class repeated from min to max times, with its word and non-word parts */
type Repetition = { element: RegexToken; min: number; max: number; parts: Map<Kind, RegexToken> };

/** How a repetition next to a word boundary is generated: empty, or starting and ending with characters of given kinds */
type Choice = 'empty' | { first?: Kind; last?: Kind; single?: boolean };

/** Choices taken so far, by index of element: -1 and elements.length stand for the bounds of the regex */
type Assignment = Map<number, Choice>;

type Context = { elements: RegexToken[]; atRoot: boolean; flags: Flags; repetitions: Map<number, Repetition | null> };

function unsupportedPosition(): Error {
  return new Error(
    'Word boundaries \\b and \\B are only supported next to characters, classes, their repetitions, ^, $ or the bounds of the regex',
  );
}

function size(ranges: GraphemeRange[]): number {
  return ranges.reduce((acc, [min, max]) => acc + max - min + 1, 0);
}

function repetitionAt(ctx: Context, index: number): Repetition | null {
  let repetition = ctx.repetitions.get(index);
  if (repetition === undefined) {
    const node = ctx.elements[index];
    const element = node.type === 'Quantifier' ? node.element : node;
    const ranges = singleCharacterRanges(element, ctx.flags.unicode, ctx.flags.dotAll);
    repetition = null;
    if (ranges !== null) {
      const parts = new Map<Kind, RegexToken>();
      for (const kind of kinds) {
        const partRanges = intersectGraphemeRanges(ranges, wordCharacterRanges(kind === 'nonWord'));
        if (partRanges.length !== 0) {
          parts.set(kind, size(partRanges) === size(ranges) ? element : classOfRanges(partRanges));
        }
      }
      const [min, max] = node.type === 'Quantifier' ? [node.min, node.max] : [1, 1];
      repetition = { element, min, max, parts };
    }
    ctx.repetitions.set(index, repetition);
  }
  return repetition;
}

function assign(assignment: Assignment, index: number, choice: Choice): Assignment {
  return new Map(assignment).set(index, choice);
}

/**
 * Kinds the character next to the element at index can have when walking in direction (-1: before, 1: after),
 * each with the choices it requires
 */
function readKind(ctx: Context, assignment: Assignment, index: number, direction: -1 | 1): [Assignment, Kind][] {
  const choice = assignment.get(index);
  if (index < 0 || index >= ctx.elements.length) {
    // Bounds of the regex: the start or the end of the string, or any character added around the match
    if (!ctx.atRoot) {
      throw unsupportedPosition();
    }
    if (choice !== undefined && choice !== 'empty') {
      return [[assignment, choice.first as Kind]];
    }
    return kinds.map((kind) => [assign(assignment, index, { first: kind, last: kind }), kind]);
  }
  const node = ctx.elements[index];
  if (node.type === 'Assertion') {
    if (node.kind === 'word') {
      return readKind(ctx, assignment, index + direction, direction); // both boundaries see the same characters
    }
    if (node.kind === (direction === -1 ? 'start' : 'end')) {
      return [[assignment, 'nonWord']];
    }
    throw unsupportedPosition();
  }
  const repetition = repetitionAt(ctx, index);
  if (repetition === null) {
    throw unsupportedPosition();
  }
  if (choice === 'empty') {
    return readKind(ctx, assignment, index + direction, direction);
  }
  const side = direction === 1 ? 'first' : 'last';
  if (choice !== undefined) {
    const known = choice[side];
    if (known !== undefined) {
      return [[assignment, known]];
    }
    // The other end is known already: both ends are the same character, or two distinct ones
    const other = (side === 'first' ? choice.last : choice.first) as Kind;
    const outcomes: [Assignment, Kind][] = [];
    if (repetition.min <= 1) {
      outcomes.push([assign(assignment, index, { first: other, last: other, single: true }), other]);
    }
    for (const kind of repetition.parts.keys()) {
      outcomes.push([
        assign(assignment, index, side === 'first' ? { ...choice, first: kind } : { ...choice, last: kind }),
        kind,
      ]);
    }
    return outcomes;
  }
  const outcomes =
    repetition.min === 0 ? readKind(ctx, assign(assignment, index, 'empty'), index + direction, direction) : [];
  if (repetition.max !== 0) {
    const bothEnds = repetition.parts.size === 1 || repetition.max === 1;
    for (const kind of repetition.parts.keys()) {
      const next: Choice = bothEnds ? { first: kind, last: kind } : side === 'first' ? { first: kind } : { last: kind };
      outcomes.push([assign(assignment, index, next), kind]);
    }
  }
  return outcomes;
}

/**
 * Elements generating a repetition as requested by the choice
 */
function emitRepetition(repetition: Repetition, choice: Choice): RegexToken[] {
  if (choice === 'empty') {
    return [];
  }
  const { element, min, max, parts } = repetition;
  const { first, last, single } = choice;
  const part = (kind: Kind | undefined) => parts.get(kind as Kind) as RegexToken;
  const repeat = (consumed: number): RegexToken[] =>
    max > consumed ? [{ type: 'Quantifier', min: Math.max(min - consumed, 0), max: max - consumed, element }] : [];
  if (single === true || max === 1) {
    return [part(first)];
  }
  if (parts.size === 1) {
    return [{ type: 'Quantifier', min: Math.max(min, 1), max, element }];
  }
  if (first !== undefined && last !== undefined) {
    return [part(first), ...repeat(2), part(last)];
  }
  return first !== undefined ? [part(first), ...repeat(1)] : [...repeat(1), part(last)];
}

/**
 * Elements generating a character of the given kind, or no character, at a bound of the regex
 */
function emitBound(kind: Kind, before: boolean): RegexToken {
  if (kind === 'word') {
    return { type: 'CharacterSet', kind: 'word', negate: false };
  }
  const nonWord: AlternativeRegexToken = {
    type: 'Alternative',
    elements: [{ type: 'CharacterSet', kind: 'word', negate: true }],
  };
  const bound: AlternativeRegexToken = {
    type: 'Alternative',
    elements: [{ type: 'Assertion', kind: before ? 'start' : 'end' }],
  };
  return { type: 'Group', alternatives: before ? [bound, nonWord] : [nonWord, bound] };
}

function emitAlternative(ctx: Context, assignment: Assignment): AlternativeRegexToken {
  const elements: RegexToken[] = [];
  const before = assignment.get(-1);
  if (before !== undefined && before !== 'empty') {
    elements.push(emitBound(before.first as Kind, true));
  }
  ctx.elements.forEach((node, index) => {
    const choice = assignment.get(index);
    if (choice !== undefined) {
      elements.push(...emitRepetition(repetitionAt(ctx, index) as Repetition, choice));
    } else if (node.type !== 'Assertion' || node.kind !== 'word') {
      elements.push(node);
    }
  });
  const after = assignment.get(ctx.elements.length);
  if (after !== undefined && after !== 'empty') {
    elements.push(emitBound(after.first as Kind, false));
  }
  return { type: 'Alternative', elements };
}

/**
 * Alternatives free of word boundaries matching the same strings as the received one, none when it cannot match
 */
function expandAlternative(alternative: AlternativeRegexToken, atRoot: boolean, flags: Flags): AlternativeRegexToken[] {
  const elements: RegexToken[] = [];
  for (const node of alternative.elements) {
    // oxlint-disable-next-line no-use-before-define
    const expanded = expandNode(node, flags);
    if (expanded !== null) {
      elements.push(expanded);
    } else if (node.type !== 'Quantifier' || node.min !== 0) {
      return []; // this alternative cannot match, and the repetitions allowing it to be empty are dropped
    }
  }
  const ctx: Context = { elements, atRoot, flags, repetitions: new Map() };
  let assignments: Assignment[] = [new Map()];
  elements.forEach((node, index) => {
    if (node.type === 'Assertion' && node.kind === 'word') {
      // Keep the choices for which the kinds before and after the boundary differ, or are equal for \B
      assignments = assignments.flatMap((assignment) =>
        readKind(ctx, assignment, index - 1, -1).flatMap(([withBefore, before]) =>
          readKind(ctx, withBefore, index + 1, 1)
            .filter(([, after]) => (before !== after) !== node.negate)
            .map(([withAfter]) => withAfter),
        ),
      );
    }
  });
  return assignments.map((assignment) => emitAlternative(ctx, assignment));
}

function expandNode(node: RegexToken, flags: Flags): RegexToken | null {
  switch (node.type) {
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      const atRoot = node.type === 'Pattern';
      const alternatives = node.alternatives.flatMap((alternative) => expandAlternative(alternative, atRoot, flags));
      return alternatives.length !== 0 ? { ...node, alternatives } : null;
    }
    case 'Quantifier': {
      const element = expandNode(node.element, flags);
      return element !== null ? { ...node, element } : null;
    }
    default:
      return node; // lookarounds are left as is, they are not supported
  }
}

/**
 * Revamp a regex token tree into one free of word boundaries (\b and \B) matching the same strings.
 *
 * Each word boundary looks at the characters right before and after it: they have to be of distinct kinds
 * for \b (one in \w, the other not, the start and the end of the string being non-word), of the same kind for \B.
 * The characters, classes and repetitions of them next to it are split into their word and non-word parts,
 * and only the combinations of parts satisfying every boundary are kept, as distinct alternatives.
 *
 * WARNING: Must be called before addMissingDotStar, the bounds of the regex being open.
 */
export function expandWordBoundaries(astNode: RegexToken, flags: Flags): RegexToken {
  const expanded = expandNode(astNode, flags);
  if (expanded === null) {
    throw new Error('No string can satisfy the word boundaries of the regex');
  }
  return expanded;
}
