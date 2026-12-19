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
type CapturingGroupsState = { opened: number; closed: Set<number | string> };

function replaceBackreferencesToUnsetGroupsInAlternative(
  astNode: AlternativeRegexToken,
  groups: CapturingGroupsState,
): AlternativeRegexToken {
  // oxlint-disable-next-line no-use-before-define
  return { ...astNode, elements: astNode.elements.map((n) => replaceBackreferencesToUnsetGroups(n, groups)) };
}

/**
 * Replace by (?:) the backreferences reached before the end of their group, as in \1(a) or (a\1): they only match ''.
 * An earlier repetition cannot have set the group either, as each repetition starts by unsetting the groups it holds
 * (ECMA-262, RepeatMatcher: https://tc39.es/ecma262/#sec-runtime-semantics-repeatmatcher-abstract-operation).
 * It has to run on the tokens of the whole regex: clamping may drop groups, and group numbers with them.
 */
function replaceBackreferencesToUnsetGroups(astNode: RegexToken, groups: CapturingGroupsState): RegexToken {
  switch (astNode.type) {
    case 'Quantifier':
      return { ...astNode, element: replaceBackreferencesToUnsetGroups(astNode.element, groups) };
    case 'Alternative':
      return replaceBackreferencesToUnsetGroupsInAlternative(astNode, groups);
    case 'Pattern':
    case 'Group':
      return {
        ...astNode,
        alternatives: astNode.alternatives.map((n) => replaceBackreferencesToUnsetGroupsInAlternative(n, groups)),
      };
    case 'CapturingGroup': {
      const index = ++groups.opened; // groups are numbered in the order of their opening parenthesis
      const alternatives = astNode.alternatives.map((n) => replaceBackreferencesToUnsetGroupsInAlternative(n, groups));
      groups.closed.add(index).add(astNode.name ?? index);
      return { ...astNode, alternatives };
    }
    case 'Assertion':
      if (astNode.kind === 'lookahead' || astNode.kind === 'lookbehind') {
        // Unsupported: only count their groups, their content stays as is as a lookbehind matches from right to left
        for (const n of astNode.alternatives) replaceBackreferencesToUnsetGroupsInAlternative(n, groups);
      }
      return astNode;
    case 'Backreference':
      return groups.closed.has(astNode.ref)
        ? astNode
        : { type: 'Group', alternatives: [{ type: 'Alternative', elements: [] }] };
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
      throw new Error(`Backreference nodes not implemented yet!`);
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
  const tokens = replaceBackreferencesToUnsetGroups(tokenizeRegex(regex), { opened: 0, closed: new Set() });
  let regexRootToken = addMissingDotStar(regex.unicodeSets ? expandClassStringDisjunctions(tokens) : tokens);
  if (maxLength !== undefined) {
    regexRootToken = clampRegexAst(regexRootToken, maxLength);
  }
  const baseArbitrary = toMatchingArbitrary(regexRootToken, sanitizedConstraints, flags);
  if (maxLength !== undefined) {
    return baseArbitrary.filter((s) => [...s].length <= maxLength);
  }
  return baseArbitrary;
}
