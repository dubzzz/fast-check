import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { stringMatching } from './stringMatching.js';

import {
  assertProduceCorrectValues,
  assertProduceSameValueGivenSameSeed,
} from './__test-helpers__/ArbitraryAssertions.js';
import { RegexesOfInterest } from './_internals/helpers/__test-helpers__/RegexesOfInterest.js';

describe('stringMatching (integration)', () => {
  const extraParameters: fc.Arbitrary<Extra> = fc.oneof(hardcodedRegex(), regexBasedOnChunks());

  const stringMatchingBuilder = (extra: Extra) => stringMatching(extra.regex);

  // isCorrect has to clone the instance of RegExp to make sure not to depend on its internal state
  const isCorrect = (value: string, extra: Extra) => matches(extra.regex, value);

  it('should produce the same values given the same seed', async () => {
    await assertProduceSameValueGivenSameSeed(stringMatchingBuilder, { extraParameters });
  });

  it('should only produce correct values', async () => {
    await assertProduceCorrectValues(stringMatchingBuilder, isCorrect, { extraParameters });
  });

  it.each(
    RegexesOfInterest.filter(
      (i) =>
        !i.unmatchable &&
        !i.unsupportedByStringMatching &&
        !i.regex.flags.includes('u') &&
        !i.regex.flags.includes('v'),
    ),
  )('should only produce correct values for the regex $regex', async ({ regex }) => {
    const arb = stringMatching(regex);
    const isCorrect = (value: unknown) => typeof value === 'string' && regex.test(value);
    await assertProduceCorrectValues(() => arb, isCorrect, { extraParameters, assertParameters: { numRuns: 1 } });
  });

  it.each(
    RegexesOfInterest.filter(
      (i) =>
        !i.unmatchable && !i.unsupportedByStringMatching && !i.invalidInUnicodeMode && !i.regex.flags.includes('v'),
    ),
  )('should only produce correct values for the regex $regex in unicode mode', async ({ regex }) => {
    const unicodeRegex = new RegExp(regex, 'u');
    const arb = stringMatching(unicodeRegex);
    const isCorrect = (value: unknown) => typeof value === 'string' && matches(unicodeRegex, value);
    await assertProduceCorrectValues(() => arb, isCorrect, { extraParameters, assertParameters: { numRuns: 1 } });
  });

  it.each(
    RegexesOfInterest.filter(
      (i) =>
        !i.unmatchable &&
        !i.unsupportedByStringMatching &&
        (i.regex.flags.includes('v') || (!i.invalidInUnicodeMode && !i.invalidInUnicodeSetsMode)),
    ),
  )('should only produce correct values for the regex $regex in unicode sets mode', async ({ regex }) => {
    const unicodeSetsRegex = new RegExp(regex, 'v');
    const arb = stringMatching(unicodeSetsRegex);
    const isCorrect = (value: unknown) => typeof value === 'string' && unicodeSetsRegex.test(value);
    await assertProduceCorrectValues(() => arb, isCorrect, { extraParameters, assertParameters: { numRuns: 1 } });
  });

  it.each([{ regex: /[^\s\S]/ }, { regex: /[^\0-\uFFFF]/ }, { regex: /[^\p{Any}]/u }])(
    'should reject the negated class matching no character in $regex',
    ({ regex }) => {
      expect(() => stringMatching(regex)).toThrowError(/No character matches/);
    },
  );

  it('should reject classes relying on the syntax specific to unicode sets mode but matching no character', () => {
    expect(() => stringMatching(/[[a-z]&&[0-9]]/v)).toThrowError(/No character matches/);
  });

  /* oxlint-disable no-useless-backreference */
  it.each([
    { regex: /^\1(a)$/ },
    { regex: /^(?:\1(a)|b)+$/ },
    { regex: /^\2(a)(b)$/ },
    { regex: /^(a\1)+$/ },
    { regex: /^(?:\1b|(a))+$/ }, // (a) is unset at the start of each repetition, before \1 runs
    { regex: /^\k<n>(?<n>a)$/ },
    { regex: /^\1(a)$/u },
    { regex: /^\1(a)$/v },
  ])('should only produce correct values for the backreference to a group not set yet in $regex', async ({ regex }) => {
    const arb = stringMatching(regex);
    const isCorrect = (value: unknown) => typeof value === 'string' && matches(regex, value);
    await assertProduceCorrectValues(() => arb, isCorrect);
  });

  it.each([
    { regex: /^(a|b)\1$/ },
    { regex: /^(?<w>[a-z]+)-\k<w>$/ },
    { regex: /^(a(b))\2\1$/ },
    { regex: /^(a)\1\2(b)$/ },
    { regex: /^(a)?\1$/ }, // \1 is '' when (a) is skipped
    { regex: /^([ab])*\1$/ },
    { regex: /^(?:(a)|b)+\1$/ }, // each repetition unsets (a): \1 is '' when the last one is b
    { regex: /^(?:(a)|)+\1$/ }, // a repetition matching '' is rejected once the minimum is reached: it cannot unset (a)
    { regex: /^(?:(a)|){2}\1$/ }, // but it is accepted before
    { regex: /(a|b)\1$/ }, // the characters before the match are not part of (a|b)
    { regex: /(^a|b)\1/ }, // characters may only come before b
    { regex: /^(a)\1|(b)\2/ },
    { regex: /^(\w)\1$/m },
    { regex: /^(.)\1$/u },
    { regex: /^([\q{ab|c}])\1$/v },
  ])('should only produce correct values for the backreferences in $regex', async ({ regex }) => {
    const arb = stringMatching(regex);
    const isCorrect = (value: unknown) => typeof value === 'string' && matches(regex, value);
    await assertProduceCorrectValues(() => arb, isCorrect);
  });

  it.each([
    { regex: /^(?:(aaaa)|b)(c)\2$/, maxLength: 3 }, // clamping drops (aaaa), \2 still refers to (c)
    { regex: /^(a+)\1$/, maxLength: 6 },
    { regex: /^(?:(a)|b)\1{3}$/, maxLength: 2 }, // (a) may be unset: \1 must not count as 1 character
  ])(
    'should only produce correct values for the backreferences in $regex with maxLength $maxLength',
    async ({ regex, maxLength }) => {
      const arb = stringMatching(regex, { maxLength });
      const isCorrect = (value: unknown) =>
        typeof value === 'string' && value.length <= maxLength && matches(regex, value);
      await assertProduceCorrectValues(() => arb, isCorrect);
    },
  );

  it('should reject the backreferences that cannot fit in maxLength', () => {
    // Without counting \1 as (a{3}), the arbitrary would be built but never produce any value
    expect(() => stringMatching(/^(a{3})\1$/, { maxLength: 4 })).toThrowError();
  });
  /* oxlint-enable no-useless-backreference */

  const duplicateNamedGroups = regexIfSupported('^(?:(?<n>a)|b(?<n>c))\\k<n>$'); // Node 24+
  it.skipIf(duplicateNamedGroups === null)(
    'should only produce correct values for the backreferences to duplicate named groups',
    async () => {
      // oxlint-disable-next-line typescript/no-non-null-assertion
      const regex = duplicateNamedGroups!;
      const arb = stringMatching(regex);
      const isCorrect = (value: unknown) => typeof value === 'string' && matches(regex, value);
      await assertProduceCorrectValues(() => arb, isCorrect);
    },
  );
});

// Helpers

// Node 26+ misses some /u matches ending with a class before $, a leading ^ avoids it
// See https://github.com/nodejs/node/issues/68197, not fixed as of v26.15.0 and v27.0.0-alpha.0.3.0
const nodeMissingSomeUnicodeMatches = Number(process.versions.node.split('.')[0]) >= 26;

function matches(regex: RegExp, value: string): boolean {
  const source =
    nodeMissingSomeUnicodeMatches && regex.flags.includes('u') ? `^[\\s\\S]*?(?:${regex.source})` : regex.source;
  return new RegExp(source, regex.flags).test(value);
}

function regexIfSupported(source: string): RegExp | null {
  try {
    return new RegExp(source);
  } catch {
    return null;
  }
}

type Extra = { regex: RegExp };

function hardcodedRegex(): fc.Arbitrary<Extra> {
  //
  return fc.constantFrom(
    // Hex Color
    { regex: /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/ },
    // RGB Color
    {
      regex:
        /^rgb\(\s*(?:\d|[1-9]\d|1\d\d|2[0-5]\d)\s*,\s*(?:\d|[1-9]\d|1\d\d|2[0-5]\d)\s*,\s*(?:\d|[1-9]\d|1\d\d|2[0-5]\d)\s*\)$/,
    },
    // CSS Color
    { regex: /^(?:#|0x)(?:[a-f0-9]{3}|[a-f0-9]{6})$|^(?:rgb|hsl)a?\([^)]*\)$/ },
    // IPv4
    { regex: /^\d+\.\d+\.\d+\.\d+$/ },
    // IPv4
    { regex: /^([0-9]{1,3}\.){3}\.([0-9]{1,3})$/ },
    // IPv4
    {
      regex: /^((?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?))*$/,
    },
    // IPv6
    {
      regex:
        /^((([0-9A-Fa-f]{1,4}:){7}[0-9A-Fa-f]{1,4})|(([0-9A-Fa-f]{1,4}:){6}:[0-9A-Fa-f]{1,4})|(([0-9A-Fa-f]{1,4}:){5}:([0-9A-Fa-f]{1,4}:)?[0-9A-Fa-f]{1,4})|(([0-9A-Fa-f]{1,4}:){4}:([0-9A-Fa-f]{1,4}:){0,2}[0-9A-Fa-f]{1,4})|(([0-9A-Fa-f]{1,4}:){3}:([0-9A-Fa-f]{1,4}:){0,3}[0-9A-Fa-f]{1,4})|(([0-9A-Fa-f]{1,4}:){2}:([0-9A-Fa-f]{1,4}:){0,4}[0-9A-Fa-f]{1,4})|(([0-9A-Fa-f]{1,4}:){6}((b((25[0-5])|(1d{2})|(2[0-4]d)|(d{1,2}))b).){3}(b((25[0-5])|(1d{2})|(2[0-4]d)|(d{1,2}))b))|(([0-9A-Fa-f]{1,4}:){0,5}:((b((25[0-5])|(1d{2})|(2[0-4]d)|(d{1,2}))b).){3}(b((25[0-5])|(1d{2})|(2[0-4]d)|(d{1,2}))b))|(::([0-9A-Fa-f]{1,4}:){0,5}((b((25[0-5])|(1d{2})|(2[0-4]d)|(d{1,2}))b).){3}(b((25[0-5])|(1d{2})|(2[0-4]d)|(d{1,2}))b))|([0-9A-Fa-f]{1,4}::([0-9A-Fa-f]{1,4}:){0,5}[0-9A-Fa-f]{1,4})|(::([0-9A-Fa-f]{1,4}:){0,6}[0-9A-Fa-f]{1,4})|(([0-9A-Fa-f]{1,4}:){1,7}:))$/,
    },
    // E-mail address based on RFC-1123
    {
      regex:
        /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/,
    },
    // E-mail address based on RFC-5322
    {
      regex:
        /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/,
    },
    // URL
    { regex: /^(((http|https|ftp):\/\/)?([[a-zA-Z0-9]-\.])+(\.)([[a-zA-Z0-9]]){2,4}([[a-zA-Z0-9]\/+=%&_\.~?-]*))*$/ },
    // GitHub profile
    { regex: /^https?:\/\/(www\.)?github\.com\/[A-Za-z0-9]+$/ },
    // Twitter profile
    { regex: /^https?:\/\/twitter.com\/[A-Za-z0-9_]+\/status\/[0-9]+$/ },
    // Emojis
    { regex: /^\p{Emoji}+$/u },
    // Non-emojis
    { regex: /^\P{Emoji}+$/u },
  );
}

function regexBasedOnChunks(): fc.Arbitrary<Extra> {
  const supportFlagD = (() => {
    try {
      new RegExp('.', 'd'); // Not supported in Node 14
      return true;
    } catch {
      return false;
    }
  })();
  const regexQuantifiableChunks = [
    '[s-z]', // any character in range s to z
    '[ace]', // any character from ace
    '[^s-z]', // any character not in range s to z
    '[^ace]', // any character not from ace
    '.', // 'any' character
    ...['w', 'd', 's' /*'b'*/].map((v) => `\\${v}`), // lower case meta characters
    ...['w', 'd', 's' /*'b'*/].map((v) => `\\${v.toUpperCase()}`), // upper case meta characters
    ...' \t\r\n\v\f', // spaces
    ...'\r\n\x1E\x15', // new lines and terminators
    ...'0123456789ABCDEFabcdef-', // some letters, digits... (just some hardcoded characters)
  ];
  return fc
    .record({
      disjunctions: fc.array(
        fc.record({
          startAssertion: fc.boolean(),
          endAssertion: fc.boolean(),
          chunks: fc.array(
            fc.record(
              {
                matcher: fc.constantFrom(...regexQuantifiableChunks),
                quantifier: fc.oneof(
                  fc.constantFrom('?', '*', '+'),
                  fc.nat({ max: 5 }),
                  fc.tuple(fc.nat({ max: 5 }), fc.option(fc.nat({ max: 5 }))),
                ),
              },
              { requiredKeys: ['matcher'] },
            ),
            { minLength: 1 },
          ),
        }),
        { minLength: 1, size: '-1' },
      ),
      flags: fc
        .record({
          // https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions#advanced_searching_with_flags
          d: fc.boolean(), // indices
          g: fc.boolean(), // global
          // i: fc.boolean(), // case-insensitive
          m: fc.boolean(), // multiline for ^ and $
          s: fc.boolean(), // multiline for .
          u: fc.boolean(), // unicode
          // y: fc.boolean(), // sticky
        })
        .map(
          (flags) =>
            `${flags.d && supportFlagD ? 'd' : ''}${flags.g ? 'g' : ''}${flags.m ? 'm' : ''}${flags.s ? 's' : ''}${
              flags.u ? 'u' : ''
            }`,
        ),
    })
    .map(({ disjunctions, flags }) => {
      return {
        regex: new RegExp(
          disjunctions
            .map(({ startAssertion, endAssertion, chunks }) => {
              const start = startAssertion ? '^' : '';
              const end = endAssertion ? '$' : '';
              const content = chunks
                .map((chunk) => {
                  const quantifier = chunk.quantifier;
                  const quantifierString =
                    quantifier === undefined
                      ? ''
                      : typeof quantifier === 'string'
                        ? quantifier
                        : typeof quantifier === 'number'
                          ? `{${quantifier}}`
                          : typeof quantifier[1] === 'number'
                            ? `{${Math.min(...(quantifier as [number, number]))},${Math.max(
                                ...(quantifier as [number, number]),
                              )}}`
                            : `{${quantifier[0]},}`;
                  return chunk.matcher + quantifierString;
                })
                .join('');
              return start + content + end;
            })
            .join('|'),
          flags,
        ),
      };
    });
}
