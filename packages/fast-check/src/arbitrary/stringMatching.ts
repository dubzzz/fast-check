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
  classArbitrary,
  unicodePropertyArbitrary,
} from './_internals/helpers/UnicodePropertyArbitraryHelper.js';
import { constant } from './constant.js';
import { constantFrom } from './constantFrom.js';
import { integer } from './integer.js';
import { defaultToggleCase, mixedCase } from './mixedCase.js';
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
  ignoreCase: boolean;
  unicode: boolean;
  classFlags: string; // the ones changing what classes match: i, u and v
};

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
      if (flags.ignoreCase && (astNode.kind === 'word' || astNode.kind === 'property') && astNode.negate) {
        // Other cases of the rejected characters may be rejected too: a for \P{Lu} with /iv, ſ for \W with /iu
        return classArbitrary(astNode, flags.classFlags);
      }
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
        return classArbitrary(astNode, flags.classFlags); // nested classes, only with the v flag, are run by the regex engine
      }
      if (flags.ignoreCase && astNode.negate) {
        return classArbitrary(astNode, flags.classFlags); // [^a] rejects A as it is another case of a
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
      return classArbitrary(astNode, flags.classFlags); // differences and intersections are run by the regex engine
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
 * Only toggle the case when the flag i makes both versions equivalent for the regex engine,
 * eg.: ß never becomes SS, and ſ only becomes S with the u or v flag
 */
function buildToggleCase(unicode: boolean): (rawChar: string) => string {
  const equivalentCharsRegex = new RegExp('^(.)\\1$', unicode ? 'isu' : 'is');
  return (rawChar) => {
    const toggledChar = defaultToggleCase(rawChar);
    return equivalentCharsRegex.test(rawChar + toggledChar) ? toggledChar : rawChar;
  };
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
    //   i - case-insensitive
    //   m - multiline
    //   s - dot matches newline character
    //   u - unicode support
    //   v - unicode sets support
    // Not supported:
    //   y - search at the exact position in the text or sticky mode
    if (flag !== 'd' && flag !== 'g' && flag !== 'i' && flag !== 'm' && flag !== 's' && flag !== 'u' && flag !== 'v') {
      throw new Error(`Unable to use "stringMatching" against a regex using the flag ${flag}`);
    }
  }
  const maxLength = constraints.maxLength;
  const sanitizedConstraints: StringMatchingConstraints = { size: constraints.size, maxLength };
  const flags: RegexFlags = {
    multiline: regex.multiline,
    dotAll: regex.dotAll,
    ignoreCase: regex.ignoreCase,
    unicode: regex.unicode || regex.unicodeSets,
    classFlags: regex.flags.replace(/[^iuv]/g, ''),
  };
  const tokens = tokenizeRegex(regex);
  const regexRootToken = clampRegexAst(
    addMissingDotStar(regex.unicodeSets ? expandClassStringDisjunctions(tokens, flags.classFlags) : tokens),
    maxLength !== undefined ? maxLength : Number.POSITIVE_INFINITY,
    flags.multiline,
  );
  const matchingArbitrary = toMatchingArbitrary(regexRootToken, sanitizedConstraints, flags);
  const baseArbitrary = flags.ignoreCase
    ? mixedCase(matchingArbitrary, { toggleCase: buildToggleCase(flags.unicode) })
    : matchingArbitrary;
  if (maxLength !== undefined) {
    return flags.unicode
      ? baseArbitrary.filter((s) => [...s].length <= maxLength)
      : baseArbitrary.filter((s) => s.length <= maxLength);
  }
  return baseArbitrary;
}
