import type { Arbitrary } from '../check/arbitrary/definition/Arbitrary.js';
import { stringify } from '../utils/stringify.js';
import { classRanges, digitChars, spaceChars, wordChars } from './_internals/helpers/CharacterClassRanges.js';
import { clampRegexAst } from './_internals/helpers/ClampRegexAst.js';
import type { SizeForArbitrary } from './_internals/helpers/MaxLengthFromMinLength.js';
import { addMissingDotStar } from './_internals/helpers/SanitizeRegexAst.js';
import { assertUnmappable } from './_internals/helpers/SharedUnmapperError.js';
import { stringUnit } from './_internals/StringUnitArbitrary.js';
import type * as RegexAst from './_internals/helpers/RegexAst.js';
import { tokenizeRegex } from './_internals/helpers/TokenizeRegex.js';
import {
  buildArbitraryForRanges,
  unicodePropertyArbitrary,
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

function classArbitrary(
  astNode: RegexAst.CharacterClass | RegexAst.ExpressionCharacterClass,
  flags: RegexFlags,
): Arbitrary<string> {
  const arbitrary = buildArbitraryForRanges(classRanges(astNode, flags.unicode));
  if (arbitrary === null) {
    throw new Error(`No character matches the class ${stringify(astNode)}`);
  }
  return arbitrary;
}

/**
 * Combine the arbitraries of the alternatives of a disjunction
 */
function disjunctionArbitrary(branches: Arbitrary<string>[]): Arbitrary<string> {
  if (branches.length === 1) {
    return branches[0];
  }
  // Order of the branches of the binary tree of disjunctions previously used to represent them, it keeps generated values unchanged
  return oneof(...branches.slice(2).reverse(), branches[0], branches[1]);
}

/**
 * Convert an AST of tokens into an arbitrary able to produce the requested pattern
 */
function toMatchingArbitrary(
  astNode: RegexAst.Pattern | RegexAst.Alternative | RegexAst.Element | RegexAst.CharacterClassRange,
  constraints: Readonly<StringMatchingConstraints>,
  flags: RegexFlags,
): Arbitrary<string> {
  switch (astNode.type) {
    case 'CharacterSet': {
      switch (astNode.kind) {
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
        case 'any': {
          const forbiddenChars = flags.dotAll ? terminatorCharsSet : newLineAndTerminatorCharsSet;
          return defaultChar(flags.unicode).filter((c) => !forbiddenChars.has(c));
        }
        case 'property': {
          return unicodePropertyArbitrary(astNode);
        }
        default: {
          throw raiseUnsupportedASTNode(astNode);
        }
      }
    }
    case 'Character': {
      return constant(String.fromCodePoint(astNode.value));
    }
    case 'Quantifier': {
      const node = toMatchingArbitrary(astNode.element, constraints, flags);
      return string({
        ...constraints,
        minLength: astNode.min,
        maxLength: astNode.max !== Number.POSITIVE_INFINITY ? astNode.max : constraints.maxLength,
        unit: node,
      });
    }
    case 'Alternative': {
      // Glue consecutive Character nodes (and drop ^/$ assertions in no-multiline mode) into fewer children, so we generate faster.
      const childrenArbitraries: Arbitrary<string>[] = [];
      let pendingAggregatedValue = '';
      for (const n of astNode.elements) {
        if (n.type === 'Character') {
          // Plain char: accumulate it into the pending run instead of a dedicated child leading to a constant of one Character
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
      if (
        !astNode.negate &&
        astNode.elements.every((n) => n.type !== 'CharacterClass' && n.type !== 'ExpressionCharacterClass')
      ) {
        // Strings of \q{...} not made of exactly one character are alternatives to the class, the others are members of it
        const members: Arbitrary<string>[] = [];
        const strings: Arbitrary<string>[] = [];
        for (const n of astNode.elements) {
          if (n.type !== 'ClassStringDisjunction') {
            members.push(toMatchingArbitrary(n, constraints, flags));
          } else {
            for (const { elements } of n.alternatives) {
              const value = elements.map((c) => String.fromCodePoint(c.value)).join('');
              (elements.length === 1 ? members : strings).push(constant(value));
            }
          }
        }
        return disjunctionArbitrary(
          members.length !== 0 || strings.length === 0 ? [oneof(...members), ...strings] : strings,
        );
      }
      return classArbitrary(astNode, flags);
    case 'ExpressionCharacterClass':
      return classArbitrary(astNode, flags);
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
      return disjunctionArbitrary(astNode.alternatives.map((n) => toMatchingArbitrary(n, constraints, flags)));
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
      throw new Error(`Assertions of kind ${astNode.kind} not implemented yet!`);
    }
    case 'Backreference': {
      throw new Error(`Backreference nodes not implemented yet!`);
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
  let regexRootToken = addMissingDotStar(tokenizeRegex(regex));
  if (maxLength !== undefined) {
    regexRootToken = clampRegexAst(regexRootToken, maxLength);
  }
  const baseArbitrary = toMatchingArbitrary(regexRootToken, sanitizedConstraints, flags);
  if (maxLength !== undefined) {
    return baseArbitrary.filter((s) => [...s].length <= maxLength);
  }
  return baseArbitrary;
}
