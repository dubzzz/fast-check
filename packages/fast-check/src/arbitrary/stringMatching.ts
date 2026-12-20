import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { stringify } from '../utils/stringify.js';
import { digitChars, negatedClassRanges, spaceChars, wordChars } from './_internals/helpers/CharacterClassRanges.js';
import { clampRegexAst } from './_internals/helpers/ClampRegexAst.js';
import { expandClassStringDisjunctions } from './_internals/helpers/ExpandClassStringDisjunctionRegexAst.js';
import type { SizeForArbitrary } from './_internals/helpers/MaxLengthFromMinLength.js';
import { addMissingDotStar } from './_internals/helpers/SanitizeRegexAst.js';
import { assertUnmappable } from './_internals/helpers/SharedUnmapperError.js';
import { stringUnit } from './_internals/StringUnitArbitrary.js';
import type { RegexToken } from './_internals/helpers/TokenizeRegex.js';
import { tokenizeRegex } from './_internals/helpers/TokenizeRegex.js';
import {
  buildArbitraryForRanges,
  unicodePropertyArbitrary,
  unicodeSetsClassArbitrary,
} from './_internals/helpers/UnicodePropertyArbitraryHelper.js';
import { array } from './array.js';
import { constant } from './constant.js';
import { constantFrom } from './constantFrom.js';
import { integer } from './integer.js';
import { oneof } from './oneof.js';
import { string } from './string.js';
import { tuple } from './tuple.js';

/**
 * Constraints to be applied on the arbitrary {@link stringMatching}
 * @since 3.10.0
 */
export type StringMatchingConstraints = {
  /**
   * Upper bound of the generated string length (included)
   * @defaultValue 0x7fffffff
   * @since 4.6.0
   */
  maxLength?: number;
  /**
   * Define how large the generated values should be (at max)
   * @since 3.10.0
   */
  size?: SizeForArbitrary;
};

// Some predefined chars or groups of chars
const newLineChars = [...'\r\n'];
const terminatorChars = [...'\x1E\x15'];
const newLineAndTerminatorChars = [...newLineChars, ...terminatorChars, '\u2028', '\u2029'];

// Precomputed membership sets for faster lookups
const wordCharsSet = new Set(wordChars);
const digitCharsSet = new Set(digitChars);
const spaceCharsSet = new Set(spaceChars);
const terminatorCharsSet = new Set(terminatorChars);
const newLineAndTerminatorCharsSet = new Set(newLineAndTerminatorChars);

const defaultChar = (unicode: boolean) => stringUnit('binary', unicode ? 'full' : 'bmp');

function raiseUnsupportedASTNode(astNode: never): Error {
  return new Error(`Unsupported AST node! Received: ${stringify(astNode)}`);
}

type RegexFlags = {
  multiline: boolean;
  dotAll: boolean;
  unicode: boolean;
};

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;
type CapturingGroupsState = { opened: number; closed: Map<number | string, number[]> };

function resolveBackreferencesInAlternative(
  astNode: AlternativeRegexToken,
  groups: CapturingGroupsState,
): AlternativeRegexToken {
  // oxlint-disable-next-line no-use-before-define
  return { ...astNode, elements: astNode.elements.map((n) => resolveBackreferences(n, groups)) };
}

/**
 * Number the capturing groups and make the backreferences refer to them by number. It has to run on the tokens of the
 * whole regex: clamping may drop groups, and shift the numbers of the others.
 * The backreferences reached before the end of their group, as in \1(a) or (a\1), are replaced by (?:): they only
 * match ''. An earlier repetition cannot have set the group either, as each repetition starts by unsetting the groups it
 * holds (ECMA-262, RepeatMatcher: https://tc39.es/ecma262/#sec-runtime-semantics-repeatmatcher-abstract-operation).
 */
function resolveBackreferences(astNode: RegexToken, groups: CapturingGroupsState): RegexToken {
  switch (astNode.type) {
    case 'Quantifier':
      return { ...astNode, element: resolveBackreferences(astNode.element, groups) };
    case 'Alternative':
      return resolveBackreferencesInAlternative(astNode, groups);
    case 'Pattern':
    case 'Group':
      return {
        ...astNode,
        alternatives: astNode.alternatives.map((n) => resolveBackreferencesInAlternative(n, groups)),
      };
    case 'CapturingGroup': {
      const index = ++groups.opened; // groups are numbered in the order of their opening parenthesis
      const alternatives = astNode.alternatives.map((n) => resolveBackreferencesInAlternative(n, groups));
      groups.closed.set(index, [index]);
      if (astNode.name !== null) {
        groups.closed.set(astNode.name, [...(groups.closed.get(astNode.name) ?? []), index]);
      }
      return { ...astNode, index, alternatives };
    }
    case 'Assertion':
      if (astNode.kind === 'lookahead' || astNode.kind === 'lookbehind') {
        // Unsupported: only count their groups, their content stays as is as a lookbehind matches from right to left
        for (const n of astNode.alternatives) resolveBackreferencesInAlternative(n, groups);
      }
      return astNode;
    case 'Backreference': {
      // Groups sharing a name cannot be set together, and unset ones match '': \k<n> is (?:\1\2) when (?<n>) are 1 and 2
      const indices = groups.closed.get(astNode.ref) ?? [];
      const elements = indices.map((ref): RegexToken => ({ type: 'Backreference', ref }));
      return elements.length === 1 ? elements[0] : { type: 'Group', alternatives: [{ type: 'Alternative', elements }] };
    }
    case 'Character':
    case 'CharacterSet':
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
    case 'ClassSubtraction':
    case 'ClassIntersection':
    case 'CharacterClassRange':
    case 'ClassStringDisjunction':
      return astNode; // no group and no backreference in there
  }
}

/**
 * All the nodes of the AST, but the ones of classes and of lookarounds (not supported)
 */
function flattenNodes(astNode: RegexToken): RegexToken[] {
  switch (astNode.type) {
    case 'Quantifier':
      return [astNode, ...flattenNodes(astNode.element)];
    case 'Alternative':
      return [astNode, ...astNode.elements.flatMap((n) => flattenNodes(n))];
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup':
      return [astNode, ...astNode.alternatives.flatMap((n) => flattenNodes(n))];
    default:
      return [astNode];
  }
}

/**
 * Convert an AST of tokens into an arbitrary able to produce the requested pattern
 */
function toMatchingArbitrary(
  astNode: RegexToken,
  constraints: Readonly<StringMatchingConstraints>,
  flags: RegexFlags,
): Arbitrary<string> {
  switch (astNode.type) {
    case 'Character': {
      return constant(String.fromCodePoint(astNode.value));
    }
    case 'CharacterSet': {
      switch (astNode.kind) {
        case 'any': {
          const forbiddenChars = flags.dotAll ? terminatorCharsSet : newLineAndTerminatorCharsSet;
          return defaultChar(flags.unicode).filter((c) => !forbiddenChars.has(c));
        }
        case 'word': {
          return astNode.negate
            ? defaultChar(flags.unicode).filter((c) => !wordCharsSet.has(c))
            : constantFrom(...wordChars);
        }
        case 'digit': {
          return astNode.negate
            ? defaultChar(flags.unicode).filter((c) => !digitCharsSet.has(c))
            : constantFrom(...digitChars);
        }
        case 'space': {
          return astNode.negate
            ? defaultChar(flags.unicode).filter((c) => !spaceCharsSet.has(c))
            : constantFrom(...spaceChars);
        }
        case 'property': {
          return unicodePropertyArbitrary(astNode);
        }
        default: {
          throw raiseUnsupportedASTNode(astNode);
        }
      }
    }
    case 'Quantifier': {
      if (astNode.max === 0) {
        if (astNode.min > 0) {
          throw new Error('Cannot have min>max on Quantifier nodes');
        }
        return constant(''); // Never build an element repeated zero times
      }
      const node = toMatchingArbitrary(astNode.element, constraints, flags);
      const maxLength = astNode.max !== Number.POSITIVE_INFINITY ? astNode.max : undefined;
      return string({ ...constraints, minLength: astNode.min, maxLength, unit: node });
    }
    case 'Alternative': {
      // Glue consecutive Char nodes (and drop ^/$ assertions in no-multiline mode) into fewer children, so we generate faster.
      const childrenArbitraries: Arbitrary<string>[] = [];
      let pendingAggregatedValue = '';
      for (const n of astNode.elements) {
        if (n.type === 'Character') {
          // Plain character: accumulate it into the pending run instead of a dedicated child leading to a constant
          pendingAggregatedValue += String.fromCodePoint(n.value);
        } else if (flags.multiline || n.type !== 'Assertion' || (n.kind !== 'start' && n.kind !== 'end')) {
          // Any other node, except ^/$ assertions when in no-multiline mode
          if (pendingAggregatedValue !== '') {
            childrenArbitraries.push(constant(pendingAggregatedValue));
            pendingAggregatedValue = '';
          }
          childrenArbitraries.push(toMatchingArbitrary(n, constraints, flags));
        }
      }
      if (pendingAggregatedValue !== '') {
        childrenArbitraries.push(constant(pendingAggregatedValue));
      }
      // With 0 or 1 child we skip the tuple to avoid extra post-generate work
      if (childrenArbitraries.length === 0) {
        return constant(''); // e.g. ^$ in no-multiline mode
      }
      if (childrenArbitraries.length === 1) {
        return childrenArbitraries[0];
      }
      // Otherwise join their results
      // TODO - No unmap implemented yet!
      return tuple(...childrenArbitraries).map((vs) => vs.join(''));
    }
    case 'CharacterClass':
      if (astNode.elements.some((n) => n.type === 'CharacterClass' || n.type === 'ExpressionCharacterClass')) {
        return unicodeSetsClassArbitrary(astNode); // nested classes, only with the v flag, are run by the regex engine
      }
      if (astNode.negate) {
        const arbitrary = buildArbitraryForRanges(negatedClassRanges(astNode.elements, flags.unicode));
        if (arbitrary === null) {
          throw new Error(`No character matches the negated class ${stringify(astNode)}`);
        }
        return arbitrary;
      }
      return oneof(...astNode.elements.map((n) => toMatchingArbitrary(n, constraints, flags)));
    case 'ExpressionCharacterClass':
      return unicodeSetsClassArbitrary(astNode); // differences and intersections are run by the regex engine
    case 'ClassSubtraction':
    case 'ClassIntersection':
      throw new Error(`Wrongly defined AST tree, ${astNode.type} nodes are only supposed to be found in classes!`);
    case 'CharacterClassRange': {
      const min = astNode.min.value;
      const max = astNode.max.value;
      return integer({ min, max }).map(
        (n) => String.fromCodePoint(n),
        (c) => {
          assertUnmappable(typeof c === 'string');
          assertUnmappable([...c].length === 1);
          // oxlint-disable-next-line typescript/no-non-null-assertion
          return c.codePointAt(0)!;
        },
      );
    }
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      if (astNode.alternatives.length === 1) {
        return toMatchingArbitrary(astNode.alternatives[0], constraints, flags);
      }
      return oneof(...astNode.alternatives.map((n) => toMatchingArbitrary(n, constraints, flags)));
    }
    case 'Assertion': {
      if (astNode.kind === 'start' || astNode.kind === 'end') {
        if (flags.multiline) {
          if (astNode.kind === 'start') {
            return oneof(
              constant(''),
              tuple(string({ unit: defaultChar(flags.unicode) }), constantFrom(...newLineChars)).map(
                (t) => `${t[0]}${t[1]}`,
                (value) => {
                  assertUnmappable(typeof value === 'string' && value.length !== 0);
                  return [value.substring(0, value.length - 1), value[value.length - 1]];
                },
              ),
            );
          } else {
            return oneof(
              constant(''),
              tuple(constantFrom(...newLineChars), string({ unit: defaultChar(flags.unicode) })).map(
                (t) => `${t[0]}${t[1]}`,
                (value) => {
                  assertUnmappable(typeof value === 'string' && value.length !== 0);
                  return [value[0], value.substring(1)];
                },
              ),
            );
          }
        }
        return constant('');
      }
      if (astNode.kind === 'word') {
        throw new Error(`Meta character ${astNode.negate ? '\\B' : '\\b'} not implemented yet!`);
      }
      throw new Error(`Assertions of kind ${astNode.kind} not implemented yet!`);
    }
    case 'Backreference': {
      throw new Error(`Wrongly defined AST tree, Backreference nodes are only supposed to be built as derivations!`);
    }
    case 'ClassStringDisjunction': {
      throw new Error(`Wrongly defined AST tree, ClassStringDisjunction nodes not supposed to be scanned!`);
    }
    default: {
      throw raiseUnsupportedASTNode(astNode);
    }
  }
}

/**
 * The choices made to build a string matching a regex holding backreferences: the values of its groups, so of its
 * backreferences, are only known once all the choices preceding them are resolved, from left to right
 */
type Derivation =
  | string
  | Derivation[]
  | { group: number; value: Derivation }
  | { ref: number | string }
  | { anchor: 'start' | 'end'; value: string }
  | { repetitions: Derivation[]; min: number; groups: number[] };

/**
 * Whether the node has to be built as a derivation: groups and backreferences need the values of the groups, ^ and $
 * decide whether the string may start or end with other characters than the ones of the match
 */
function isDerivationNode(astNode: RegexToken): boolean {
  return (
    astNode.type === 'CapturingGroup' ||
    astNode.type === 'Backreference' ||
    (astNode.type === 'Assertion' && (astNode.kind === 'start' || astNode.kind === 'end'))
  );
}

/**
 * Convert an AST of tokens holding backreferences into an arbitrary able to produce derivations of the requested pattern,
 * the parts without groups, backreferences, ^ or $ being built as plain strings by toMatchingArbitrary
 */
function toDerivationArbitrary(
  astNode: RegexToken,
  constraints: Readonly<StringMatchingConstraints>,
  flags: RegexFlags,
): Arbitrary<Derivation> {
  if (!flattenNodes(astNode).some(isDerivationNode)) {
    return toMatchingArbitrary(astNode, constraints, flags);
  }
  switch (astNode.type) {
    case 'Quantifier': {
      if (astNode.max === 0) {
        return toMatchingArbitrary(astNode, constraints, flags);
      }
      const element = toDerivationArbitrary(astNode.element, constraints, flags);
      const maxLength = astNode.max !== Number.POSITIVE_INFINITY ? astNode.max : undefined;
      const groups = flattenNodes(astNode.element).flatMap((n) =>
        // oxlint-disable-next-line typescript/no-non-null-assertion
        n.type === 'CapturingGroup' ? [n.index!] : [],
      );
      return array(element, { minLength: astNode.min, maxLength, size: constraints.size }).map((repetitions) => ({
        repetitions,
        min: astNode.min,
        groups,
      }));
    }
    case 'Alternative':
      return tuple(...astNode.elements.map((n) => toDerivationArbitrary(n, constraints, flags)));
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      const alternatives = astNode.alternatives.map((n) => toDerivationArbitrary(n, constraints, flags));
      const content = alternatives.length === 1 ? alternatives[0] : oneof(...alternatives);
      // oxlint-disable-next-line typescript/no-non-null-assertion
      return astNode.type === 'CapturingGroup' ? content.map((value) => ({ group: astNode.index!, value })) : content;
    }
    case 'Backreference':
      return constant({ ref: astNode.ref });
    case 'Assertion': {
      const anchor = astNode.kind === 'start' ? 'start' : 'end'; // the other assertions are not derivation nodes
      return toMatchingArbitrary(astNode, constraints, flags).map((value) => ({ anchor, value }));
    }
    default:
      return toMatchingArbitrary(astNode, constraints, flags); // never reached: the other nodes hold no derivation node
  }
}

type DerivationState = {
  value: string;
  captures: Map<number | string, string>;
  startReached: boolean;
  endReached: boolean;
};

/**
 * Append the string of a derivation, as the regex engine matches it: from left to right, setting the value of a group
 * once its content is matched (ECMA-262, CompileAtom: https://tc39.es/ecma262/#sec-compileatom)
 */
function resolveDerivation(derivation: Derivation, state: DerivationState): void {
  if (typeof derivation === 'string') {
    state.value += derivation;
  } else if (Array.isArray(derivation)) {
    for (const d of derivation) resolveDerivation(d, state);
  } else if ('ref' in derivation) {
    state.value += state.captures.get(derivation.ref) ?? ''; // a group not set matches ''
  } else if ('group' in derivation) {
    const start = state.value.length;
    resolveDerivation(derivation.value, state);
    state.captures.set(derivation.group, state.value.substring(start));
  } else if ('anchor' in derivation) {
    state.startReached ||= derivation.anchor === 'start' && state.value === '';
    state.endReached ||= derivation.anchor === 'end';
    state.value += derivation.value;
  } else {
    let count = 0;
    for (const repetition of derivation.repetitions) {
      // Each repetition starts by unsetting the groups it holds, and the engine rejects one matching '' once the minimum
      // is reached: it is skipped, groups included (ECMA-262, RepeatMatcher:
      // https://tc39.es/ecma262/#sec-runtime-semantics-repeatmatcher-abstract-operation)
      const { value, captures } = state;
      state.captures = new Map(captures);
      for (const group of derivation.groups) state.captures.delete(group);
      resolveDerivation(repetition, state);
      if (state.value.length === value.length && count >= derivation.min) {
        state.captures = captures;
      } else {
        ++count;
      }
    }
  }
}

/**
 * Convert an AST of tokens holding backreferences into an arbitrary able to produce the requested pattern.
 * Contrary to addMissingDotStar, never puts the characters allowed before and after the match into its groups: they are
 * added around the resolved derivation, unless it reached ^ at its start or $.
 */
function toBackreferencesArbitrary(
  astNode: RegexToken,
  constraints: Readonly<StringMatchingConstraints>,
  flags: RegexFlags,
): Arbitrary<string> {
  const max = constraints.maxLength !== undefined ? constraints.maxLength : Number.POSITIVE_INFINITY;
  const dotStar: RegexToken = {
    type: 'Quantifier',
    min: 0,
    max,
    greedy: true,
    element: { type: 'CharacterSet', kind: 'any' },
  };
  const surrounding = toMatchingArbitrary(dotStar, constraints, flags);
  return tuple(surrounding, toDerivationArbitrary(astNode, constraints, flags), surrounding).map(
    ([before, derivation, after]) => {
      const state: DerivationState = { value: '', captures: new Map(), startReached: false, endReached: false };
      resolveDerivation(derivation, state);
      return `${state.startReached ? '' : before}${state.value}${state.endReached ? '' : after}`;
    },
  );
}

/**
 * For strings matching the provided regex
 *
 * @param regex - Arbitrary able to generate random strings (possibly multiple characters)
 * @param constraints - Constraints to apply when building instances
 *
 * @since 3.10.0
 */
export function stringMatching(
  regex: RegExp,
  constraints: Readonly<StringMatchingConstraints> = {},
): Arbitrary<string> {
  for (const flag of regex.flags) {
    // Supported:
    //   d - generate indices for substring matches
    //   g - all matches, not limited to first match
    //   m - multiline
    //   s - dot matches newline character
    //   u - unicode support
    //   v - unicode sets support
    // Not supported:
    //   i - case-insensitive
    //   y - search at the exact position in the text or sticky mode
    if (flag !== 'd' && flag !== 'g' && flag !== 'm' && flag !== 's' && flag !== 'u' && flag !== 'v') {
      throw new Error(`Unable to use "stringMatching" against a regex using the flag ${flag}`);
    }
  }
  const maxLength = constraints.maxLength;
  const sanitizedConstraints: StringMatchingConstraints = { size: constraints.size, maxLength };
  const flags: RegexFlags = {
    multiline: regex.multiline,
    dotAll: regex.dotAll,
    unicode: regex.unicode || regex.unicodeSets,
  };
  const resolvedTokens = resolveBackreferences(tokenizeRegex(regex), { opened: 0, closed: new Map() });
  const tokens = regex.unicodeSets ? expandClassStringDisjunctions(resolvedTokens) : resolvedTokens;
  const hasBackreferences = flattenNodes(tokens).some((n) => n.type === 'Backreference');
  let regexRootToken = hasBackreferences ? tokens : addMissingDotStar(tokens);
  if (maxLength !== undefined) {
    regexRootToken = clampRegexAst(regexRootToken, maxLength);
  }
  const baseArbitrary = hasBackreferences
    ? toBackreferencesArbitrary(regexRootToken, sanitizedConstraints, flags)
    : toMatchingArbitrary(regexRootToken, sanitizedConstraints, flags);
  if (maxLength !== undefined) {
    return baseArbitrary.filter((s) => [...s].length <= maxLength);
  }
  return baseArbitrary;
}
