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

/**
 * Convert an AST of tokens into an arbitrary able to produce the requested pattern
 */
function toMatchingArbitrary(
  astNode: RegexToken,
  constraints: Readonly<StringMatchingConstraints>,
  flags: RegexFlags,
): Arbitrary<string> {
  switch (astNode.type) {
    case 'Char': {
      if (astNode.kind === 'meta') {
        switch (astNode.value) {
          case '\\w': {
            return constantFrom(...wordChars);
          }
          case '\\W': {
            return defaultChar(flags.unicode).filter((c) => !wordCharsSet.has(c));
          }
          case '\\d': {
            return constantFrom(...digitChars);
          }
          case '\\D': {
            return defaultChar(flags.unicode).filter((c) => !digitCharsSet.has(c));
          }
          case '\\s': {
            return constantFrom(...spaceChars);
          }

          case '\\S': {
            return defaultChar(flags.unicode).filter((c) => !spaceCharsSet.has(c));
          }
          case '\\b':
          case '\\B': {
            throw new Error(`Meta character ${astNode.value} not implemented yet!`);
          }
          case '.': {
            const forbiddenChars = flags.dotAll ? terminatorCharsSet : newLineAndTerminatorCharsSet;
            return defaultChar(flags.unicode).filter((c) => !forbiddenChars.has(c));
          }
        }
      }
      if (astNode.symbol === undefined) {
        throw new Error(`Unexpected undefined symbol received for non-meta Char! Received: ${stringify(astNode)}`);
      }
      return constant(astNode.symbol);
    }
    case 'Repetition': {
      const node = toMatchingArbitrary(astNode.expression, constraints, flags);
      switch (astNode.quantifier.kind) {
        case '*': {
          return string({ ...constraints, unit: node });
        }
        case '+': {
          return string({ ...constraints, minLength: 1, unit: node });
        }
        case '?': {
          return string({ ...constraints, minLength: 0, maxLength: 1, unit: node });
        }
        case 'Range': {
          return string({
            ...constraints,
            minLength: astNode.quantifier.from,
            maxLength: astNode.quantifier.to,
            unit: node,
          });
        }
        default: {
          throw raiseUnsupportedASTNode(astNode.quantifier);
        }
      }
    }
    case 'Quantifier': {
      throw new Error(`Wrongly defined AST tree, Quantifier nodes not supposed to be scanned!`);
    }
    case 'Alternative': {
      // Glue consecutive Char nodes (and drop ^/$ assertions in no-multiline mode) into fewer children, so we generate faster.
      const childrenArbitraries: Arbitrary<string>[] = [];
      let pendingAggregatedValue = '';
      for (const n of astNode.expressions) {
        if (n.type === 'Char' && n.kind !== 'meta' && n.symbol !== undefined) {
          // Plain char: accumulate it into the pending run instead of a dedicated child leading to a constant of one Char
          pendingAggregatedValue += n.symbol;
        } else if (flags.multiline || n.type !== 'Assertion' || (n.kind !== '^' && n.kind !== '$')) {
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
      if (astNode.unicodeSetsSource !== undefined) {
        return unicodeSetsClassArbitrary(astNode.unicodeSetsSource);
      }
      if (astNode.negate) {
        const arbitrary = buildArbitraryForRanges(negatedClassRanges(astNode.elements, flags.unicode));
        if (arbitrary === null) {
          throw new Error(`No character matches the negated class ${stringify(astNode)}`);
        }
        return arbitrary;
      }
      return oneof(...astNode.elements.map((n) => toMatchingArbitrary(n, constraints, flags)));
    case 'CharacterClassRange': {
      const min = astNode.min.codePoint;
      const max = astNode.max.codePoint;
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
    case 'Group': {
      return toMatchingArbitrary(astNode.expression, constraints, flags);
    }
    case 'Disjunction': {
      const stack = [astNode.left, astNode.right];
      const branches: Arbitrary<string>[] = [];
      for (let i = 0; i !== stack.length; ++i) {
        const node = stack[i];
        if (node === null) {
          branches.push(constant(''));
        } else if (node.type === 'Disjunction') {
          stack.push(node.left);
          stack.push(node.right);
        } else {
          branches.push(toMatchingArbitrary(node, constraints, flags));
        }
      }
      return oneof(...branches);
    }
    case 'Assertion': {
      if (astNode.kind === '^' || astNode.kind === '$') {
        if (flags.multiline) {
          if (astNode.kind === '^') {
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
    case 'UnicodeProperty': {
      return unicodePropertyArbitrary(astNode);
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
  const tokens = tokenizeRegex(regex);
  // String literals \q{...} only exist with the v flag: no need to look for them otherwise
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
