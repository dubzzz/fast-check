import { describe, it, expect } from 'vitest';
import type { RegexToken } from './TokenizeRegex.js';
import { tokenizeRegex } from './TokenizeRegex.js';
import { clampRegexAst } from './ClampRegexAst.js';
import { expandClassStringDisjunctions } from './ExpandClassStringDisjunctionRegexAst.js';
import { addMissingDotStar } from './SanitizeRegexAst.js';

// No regex literal holds a single empty alternative: new RegExp('') is (?:)
const onlyEmptyAlternative: RegexToken = { type: 'Pattern', alternatives: [{ type: 'Alternative', elements: [] }] };
const impossibleRepetitions: RegexToken = {
  type: 'Pattern',
  alternatives: [
    {
      type: 'Alternative',
      elements: [
        {
          type: 'Quantifier',
          min: 2,
          max: 1,
          greedy: true,
          element: {
            type: 'Group',
            alternatives: [
              {
                type: 'Alternative',
                elements: [
                  { type: 'Quantifier', min: 1, max: 0, greedy: true, element: { type: 'Character', value: 97 } },
                ],
              },
            ],
          },
        },
      ],
    },
  ],
};

describe('clampRegexAst', () => {
  it.each([
    { source: /a/, target: /a/, maxLength: 10 }, // nothing can be clamped
    { source: /a{2,}/, target: /a{2,10}/, maxLength: 10 }, // unbound range must be clamped
    { source: /a{2,50}/, target: /a{2,10}/, maxLength: 10 }, // bound range with higher bound too high must be clamped
    { source: /a{2,50}/, target: /a{2,10}/, maxLength: 10 }, // bound range with acceptable higher bound must be unchanged
    { source: /a*/, target: /a{0,10}/, maxLength: 10 }, // unbound "*" range must be clamped
    { source: /a+/, target: /a{1,10}/, maxLength: 10 }, // unbound "+" range must be clamped
    { source: /(abc)*/, target: /(abc){0,3}/, maxLength: 10 }, // unbound "*" range must only allow repetitions fitting in maxLength
    { source: /(abc){0,}/, target: /(abc){0,3}/, maxLength: 10 }, // same as "*"
    { source: /a?/, target: /a?/, maxLength: 10 }, // optional must be unchanged when length >0
    { source: /a?/, target: /(?:)/, maxLength: 0 }, // optional must be dropped when length=0
    { source: /(a*)?/, target: /(?:)/, maxLength: 0 }, // optional must be dropped when length=0, even if it can be empty
    { source: /(a*)/, target: /(a{0,10})/, maxLength: 10 }, // forward clamping through "(<something>)"
    { source: /a*|b*/, target: /a{0,10}|b{0,10}/, maxLength: 10 }, // forward clamping through "<something>|<something>"
    { source: /a*b*/, target: /a{0,10}b{0,10}/, maxLength: 10 }, // forward clamping through "<something><something>"
    { source: /[a-z]*/, target: /[a-z]{0,10}/, maxLength: 10 }, // unbound "*" range must be clamped
    { source: /[^a-z]*/, target: /[^a-z]{0,10}/, maxLength: 10 }, // unbound "*" range must be clamped
    { source: /ab|cde/, target: /ab/, maxLength: 2 }, // drop too large static parts from "Disjunction"
    { source: /a|b|cde/, target: /a|b/, maxLength: 2 }, // drop too large static parts from "Disjunction"
    { source: /|cde/, target: onlyEmptyAlternative, maxLength: 2 }, // drop too large static parts even when mixed with empty parts
    { source: /cde|/, target: onlyEmptyAlternative, maxLength: 2 }, // drop too large static parts even when mixed with empty parts
    { source: /a|bc|def|hijk|lmn|op|q/, target: /a|bc|op|q/, maxLength: 2 }, // drop too large static parts from "Disjunction"
    { source: /abcd*|efg*h|i*jkl*|mn*o*p*/, target: /(?:)jk(?:)|mn{0,1}o{0,1}p{0,1}/, maxLength: 2 }, // drop too large "*" parts from "Disjunction"
    { source: /(abc)+/, target: /(abc){1,3}/, maxLength: 10 }, // restrict non-unitary repetetions
    { source: /(abc)+/, target: /(abc){1,3}/, maxLength: 11 }, // restrict non-unitary repetetions
    { source: /(abc)+/, target: /(abc){1,4}/, maxLength: 12 }, // restrict non-unitary repetetions
    { source: /(abc|de)+/, target: /(abc|de){1,6}/, maxLength: 12 }, // restrict non-unitary repetetions of a Disjunction
    { source: /a{2,}b{3,}/, target: /a{2,7}b{3,8}/, maxLength: 10 }, // distribute allowance to all parts: a takes at least 2 slots, b can take up to 8 ; same logic gives a can take up to 7
    { source: /a{2,}b{3,}c{2,5}d+/, target: /a{2,14}b{3,15}c{2,5}d{1,13}/, maxLength: 20 }, // distribute allowance to all parts
    { source: /a{2,}b{3,}c{2,5}d+/, target: /a{2,4}b{3,5}c{2,4}d{1,3}/, maxLength: 10 }, // distribute allowance to all parts, we have to restrict c to max 4, given 5 cannot make it
    { source: /(a|bc){2,}(de|fgh){3,}/, target: /(a|bc){2,4}(de){3,4}/, maxLength: 10 }, // distribute allowance to all parts even with Disjunction running
    { source: /(a|bc){2,}(de|fgh){3,}/, target: /(a|bc){2,5}(de|fgh){3,4}/, maxLength: 11 }, // distribute allowance to all parts even with Disjunction running
    { source: /((a{2,}){3,}){5,}/, target: /((a{2,2}){3,3}){5,5}/, maxLength: 30 }, // restrict range repetition on range repetition on range repetion when no capping in source
    { source: /((a{2,}){3,}){5,}/, target: /((a{2,2}){3,3}){5,6}/, maxLength: 36 }, // restrict range repetition on range repetition on range repetion when no capping in source and slightly larger flexibility
    { source: /((a{2,}){3,}){5,}/, target: /((a{2,2}){3,3}){5,5}/, maxLength: 35 }, // restrict range repetition on range repetition on range repetion when no capping in source and slightly larger flexibility minus one
    { source: /((a{2,}){3,}){5,}/, target: /((a{2,2}){3,3}){5,6}/, maxLength: 37 }, // restrict range repetition on range repetition on range repetion when no capping in source and slightly larger flexibility plus one
    { source: /((a{2,}){3,}){5,}/, target: /((a{2,3}){3,4}){5,7}/, maxLength: 45 }, // restrict range repetition on range repetition on range repetion when no capping in source and even larger flexibility
    { source: /((a{2,3}){3,4}){5,6}/, target: /((a{2,2}){3,3}){5,5}/, maxLength: 30 }, // restrict range repetition on range repetition on range repetion when short capping in source
    { source: /((a{2,100}){3,100}){5,100}/, target: /((a{2,2}){3,3}){5,5}/, maxLength: 30 }, // restrict range repetition on range repetition on range repetion when large capping in source
    { source: /(cd){5,}/, target: /(cd){5,5}/, maxLength: 10 }, // complex mix A (step 1)
    { source: /(h?iZk*){5,}/, target: /((?:)iZ(?:)){5,5}/, maxLength: 10 }, // complex mix A (step 2)
    { source: /(h?i[a-z]k*){5,}/, target: /((?:)i[a-z](?:)){5,5}/, maxLength: 10 }, // complex mix A (step 3)
    { source: /(cd|efg|h?i[a-z]k*){5,}/, target: /(cd|(?:)i[a-z](?:)){5,5}/, maxLength: 10 }, // complex mix A (step 4)
    { source: /(ab|(cd|efg|h?i[a-z]k*){5,}){2,}/, target: /(ab|(cd|(?:)i[a-z](?:)){5,5}){2,10}/, maxLength: 20 }, // complex mix A (step 5)
    { source: /(ab|(cd|efg|h?i[a-z]k*){5,}){2,}/, target: /(ab|(cd|(?:)i[a-z](?:)){5,6}){2,12}/, maxLength: 25 }, // complex mix A (step 6)
    { source: /(\b){2,}/, target: /(\b){2,2}/, maxLength: 1 }, // an element that can be empty keeps its minimal number of repetitions
    { source: /(?:a?\b){2}/, target: /(?:(?:)\b){2,2}/, maxLength: 1 }, // an element that can be empty keeps its minimal number of repetitions
    { source: /[\q{abc|d}]+/v, target: /(?:[d]){1,2}/v, maxLength: 2 }, // drop strings longer than maxLength
  ])('should transform $source into $target for $maxLength', ({ source, target, maxLength }) => {
    // As done by stringMatching, string literals \q{...} are expanded before clamping
    const sourceAst = expandClassStringDisjunctions(tokenizeRegex(source));
    const targetAst = target instanceof RegExp ? expandClassStringDisjunctions(tokenizeRegex(target)) : target;
    expect(clampRegexAst(sourceAst, maxLength)).toEqual(targetAst);
  });

  it.each([
    { source: /^(){10}$/, target: /^(?:)$/, maxLength: Number.POSITIVE_INFINITY },
    { source: /^(?:x{0}){10}$/, target: /^(?:)$/, maxLength: Number.POSITIVE_INFINITY },
    { source: /^(?:^|$){10}a$/, target: /^(?:)a$/, maxLength: Number.POSITIVE_INFINITY },
    { source: /^(?:^|$){10}a$/m, target: /^(?:^|$){10}a$/m, maxLength: Number.POSITIVE_INFINITY },
    { source: /^(?:a?){3}$/, target: /^(?:a?){3}$/, maxLength: Number.POSITIVE_INFINITY },
    { source: /^(a?)\1{10}$/, target: /^(a?)\1{10}$/, maxLength: Number.POSITIVE_INFINITY },
    { source: /^(?:a?){1000000}$/, target: /^(?:)$/, maxLength: 1 },
    { source: /(?:a{1}){2}/, target: impossibleRepetitions, maxLength: 1 },
  ])(
    'should only replace repetitions producing empty strings in $source for $maxLength',
    ({ source, target, maxLength }) => {
      const targetAst = target instanceof RegExp ? tokenizeRegex(target) : target;
      expect(clampRegexAst(tokenizeRegex(source), maxLength, source.multiline)).toEqual(targetAst);
    },
  );

  it('should integrate well within the full flow', () => {
    // Arrange
    const maxLength = 10;
    const sourceAst = addMissingDotStar(tokenizeRegex(/a/));
    const targetAst = tokenizeRegex(/^.{0,9}a.{0,9}$/);

    // Act
    const transformedAst = clampRegexAst(sourceAst, maxLength);

    // Assert
    expect(transformedAst).toEqual(targetAst);
  });
});
