import { describe, expect, it } from 'vitest';
import type { UnicodeFlag } from './AddMissingCasesRegexAst.js';
import { addMissingCases } from './AddMissingCasesRegexAst.js';
import { expandClassStringDisjunctions } from './ExpandClassStringDisjunctionRegexAst.js';
import type { RegexToken } from './TokenizeRegex.js';
import { tokenizeRegex } from './TokenizeRegex.js';
import { unicodeSetsClassSource } from './UnicodePropertyArbitraryHelper.js';

function addMissingCasesFor(regex: RegExp) {
  return addMissingCases(tokenizeRegex(regex), regex.flags.replace('i', '') as UnicodeFlag);
}

describe('addMissingCases', () => {
  it.each`
    regex                        | equivalent
    ${/a/i}                      | ${/[aA]/}
    ${/A/i}                      | ${/[Aa]/}
    ${/^a-1.\d\b$/i}             | ${/^[aA]-1.\d\b$/}
    ${/a+|(b(?:c))(?<name>d)/i}  | ${/[aA]+|([bB](?:[cC]))(?<name>[dD])/}
    ${/(?=a)(?!b)(?<=c)(?<!d)/i} | ${/(?=[aA])(?![bB])(?<=[cC])(?<![dD])/}
    ${/(a)\1/i}                  | ${/([aA])\1/}
    ${/[a-z0-9_]/i}              | ${/[a-z0-9_A-Z]/}
    ${/[a-zA-F]/i}               | ${/[a-zA-FG-Z]/}
    ${/[a-zA-Z]/i}               | ${/[a-zA-Z]/}
    ${/[^a-cx]/i}                | ${/[^a-cxA-CX]/}
    ${/[\wé]/i}                  | ${/[\wéÉ]/}
    ${/[\W\S\D]/i}               | ${/[\W\S\D]/}
    ${new RegExp('[]|[^]', 'i')} | ${new RegExp('[]|[^]')}
    ${/σ/i}                      | ${/[σΣς]/}
    ${/ß/i}                      | ${/ß/}
    ${/s/i}                      | ${/[sS]/}
    ${/𐐀/i}                      | ${/𐐀/}
    ${/ß/iu}                     | ${/[ßẞ]/u}
    ${/s/iu}                     | ${/[sSſ]/u}
    ${/𐐀/iu}                     | ${/[𐐀𐐨]/u}
    ${/\w/iu}                    | ${/[\wſ\u{212a}]/u}
    ${/\W/iu}                    | ${/[^\wſ\u{212a}]/u}
    ${/[\W_]/iu}                 | ${/[[^\wſ\u{212a}]_]/v}
    ${/[^\w\s]/iu}               | ${/[^\w\sſ\u{212a}]/u}
    ${/\d\s\p{Nd}\P{Nd}/iu}      | ${/\d\s\p{Nd}\P{Nd}/u}
    ${/\p{ASCII}/iu}             | ${/[\p{ASCII}ſ\u{212a}]/u}
    ${/\P{ASCII}/iu}             | ${/[\P{ASCII}KSks]/u}
    ${/[a[^b]]/iv}               | ${/[a[^bB]A]/v}
    ${/[[a-c]--[AB]--c]/iv}      | ${/[[a-cA-C]--[ABa-b]--[cC]]/v}
    ${/[^\w&&[a-c]]/iv}          | ${/[^[\wſ\u{212a}]&&[a-cA-C]]/v}
    ${/[\q{b|1||A}c]/iv}         | ${/[\q{B|b|1||A|a}cC]/v}
  `('should replace $regex by $equivalent', ({ regex, equivalent }) => {
    expect(addMissingCasesFor(regex)).toEqual(tokenizeRegex(equivalent));
  });

  it.each`
    regex                              | equivalent
    ${/[\q{ab|1c}d]/iv}                | ${/[Aa][Bb]|[1][Cc]|[dD]/v}
    ${/[\q{ab|cd}--\q{AB}]/iv}         | ${/[Cc][Dd]/v}
    ${/[\q{ab|cd}&&\q{Ab|aB}]/iv}      | ${/[Aa][Bb]/v}
    ${/[[[a-c]\q{ab}]--\q{A|B|AB}]/iv} | ${/[Cc]/v}
  `('should let string literals of $regex be expanded as $equivalent', ({ regex, equivalent }) => {
    expect(expandClassStringDisjunctions(addMissingCasesFor(regex))).toEqual(tokenizeRegex(equivalent));
  });

  it.each(['&&', '--'])('should go through classes chaining thousands of %s operations', (operator) => {
    const operations = `${operator}[1-9]`.repeat(20_000);
    const ast = addMissingCasesFor(new RegExp(`[[a-c]${operations}]`, 'iv')) as Extract<
      RegexToken,
      { type: 'Pattern' }
    >;
    expect(unicodeSetsClassSource(ast.alternatives[0].elements[0])).toBe(
      `[[a-cA-C]${operations}]`.replace(/[\w]/g, (c) => `\\u{${c.charCodeAt(0).toString(16)}}`),
    );
  });
});
