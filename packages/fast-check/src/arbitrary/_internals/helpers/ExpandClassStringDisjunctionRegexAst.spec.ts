import { describe, it, expect } from 'vitest';
import type { RegexToken } from './TokenizeRegex.js';
import { tokenizeRegex } from './TokenizeRegex.js';
import { expandClassStringDisjunctions } from './ExpandClassStringDisjunctionRegexAst.js';

describe('expandClassStringDisjunctions', () => {
  it('should only rebuild the nodes leading to string literals', () => {
    type Pattern = Extract<RegexToken, { type: 'Pattern' }>;
    const ast = tokenizeRegex(/a(b)[\q{cd}]/v) as Pattern;
    const expanded = expandClassStringDisjunctions(ast) as Pattern;
    expect(expanded).not.toBe(ast);
    const [elements, expandedElements] = [ast.alternatives[0].elements, expanded.alternatives[0].elements];
    expect(expandedElements[0]).toBe(elements[0]); // a
    expect(expandedElements[1]).toBe(elements[1]); // (b)
    expect(expandedElements[2]).not.toBe(elements[2]); // [\q{cd}]
  });

  it.each`
    regex                    | equivalent
    ${/[\q{abc}]/v}          | ${/abc/v}
    ${/[a-z\q{xy|z}]/v}      | ${/xy|[a-zz]/v}
    ${/[a-e\q{xy|z}]/v}      | ${/xy|[a-ez]/v}
    ${/[\q{a|bc|def}]/v}     | ${/def|bc|[a]/v}
    ${/[a\q{bc}d\q{e|fg}]/v} | ${/bc|fg|[ade]/v}
    ${/[a\q{}]/v}            | ${/[a]|/v}
    ${/[\q{|bc}a]/v}         | ${/bc|[a]|/v}
    ${/[^\q{a|b}c]/v}        | ${/[^abc]/v}
    ${/[\q{ab}]|c/v}         | ${/ab|c/v}
    ${/x([\q{ab}c])+y/v}     | ${/x(ab|[c])+y/v}
    ${/(?=[\q{ab}])/v}       | ${/(?=ab)/v}
    ${/x[\q{ab}c]y/v}        | ${/x(?:ab|[c])y/v}
    ${/[\q{ab}c]+/v}         | ${/(?:ab|[c])+/v}
    ${/(?:[\q{ab}]|c)|d/v}   | ${/(?:ab|c)|d/v}
  `('should expand the string literals of $regex as $equivalent', ({ regex, equivalent }) => {
    expect(expandClassStringDisjunctions(tokenizeRegex(regex))).toEqual(tokenizeRegex(equivalent));
  });

  it.each`
    regex                                          | equivalent
    ${/[[\q{abc}]x]/v}                             | ${/abc|[x]/v}
    ${/[[\q{ab}]]/v}                               | ${/ab/v}
    ${/[\q{abc|x}--x]/v}                           | ${/abc/v}
    ${/[[\q{abc|ab}]&&\q{ab}]/v}                   | ${/ab/v}
    ${/[[\q{abc|xy|z}]--[a-z]]/v}                  | ${/abc|xy/v}
    ${/[[\q{ab|cd}x]&&[\q{ab}x]]/v}                | ${/ab|[x]/v}
    ${/[[\q{ab}][\q{ab|c}]]/v}                     | ${/ab|[c]/v}
    ${/[[\q{a|bc|def}]x]/v}                        | ${/def|bc|[ax]/v}
    ${/[[\q{ab|}]x]/v}                             | ${/ab|[x]|/v}
    ${/x[[\q{a|}]--a]y/v}                          | ${/x(?:)y/v}
    ${/x[[\q{ab}]c]+y/v}                           | ${/x(?:ab|[c])+y/v}
    ${/[\p{RGI_Emoji_Flag_Sequence}&&\q{🇫🇷|ab}]/v} | ${/🇫🇷/v}
    ${/[[a-z]--\q{ab}]/v}                          | ${/[a-z]/v}
    ${/[[\q{ab|x}]--\q{ab}]/v}                     | ${/[x]/v}
    ${/[[a-z]--\q{a|b}]/v}                         | ${/[c-z]/v}
  `(
    'should expand the string literals within nested classes or operations of $regex as $equivalent',
    ({ regex, equivalent }) => {
      expect(expandClassStringDisjunctions(tokenizeRegex(regex))).toEqual(tokenizeRegex(equivalent));
    },
  );

  it.each`
    regex                                 | equivalent
    ${/(?:[[\q{ab}]--\q{ab}]|c)/v}        | ${/(?:c)/v}
    ${/[[\q{ab}]--\q{ab}]|c/v}            | ${/c/v}
    ${/x(?:[[\q{ab|x}]&&\q{ab}&&x]|y)z/v} | ${/x(?:y)z/v}
    ${/x(?:[[\q{ab}]--\q{ab}])?y/v}       | ${/x(?:)y/v}
    ${/(?=[[\q{ab}]--\q{ab}])a|b/v}       | ${/b/v}
    ${/(?![[\q{ab}]--\q{ab}])a/v}         | ${/(?:)a/v}
  `('should drop the parts of $regex that can never match as $equivalent', ({ regex, equivalent }) => {
    expect(expandClassStringDisjunctions(tokenizeRegex(regex))).toEqual(tokenizeRegex(equivalent));
  });

  it.each`
    regex
    ${/[[\q{ab}]--\q{ab}]/v}
    ${/[[\q{ab|x}]--[x\q{ab}]]/v}
    ${/[[\q{ab|x}]&&[\q{cd|y}]]/v}
    ${/[[\q{ab|x}]&&\q{ab}&&x]/v}
    ${/[[\q{ab|x}]--\q{ab}--x]/v}
    ${/(?:[[\q{ab}]--\q{ab}]|[[\q{cd}]--\q{cd}])/v}
    ${/x[[\q{ab}]--\q{ab}]+/v}
  `(
    'should reject $regex as it matches nothing once its nested classes or operations removed all its strings',
    ({ regex }) => {
      expect(() => expandClassStringDisjunctions(tokenizeRegex(regex))).toThrowError(/No character matches/);
    },
  );

  it.each([{ regex: /(?![\p{RGI_Emoji_Flag_Sequence}--\q{ab}])a/v }, { regex: /(?![[\q{ab}\u{D800}]--\q{ab}])a/v }])(
    'should keep rejecting $regex as its class may still match values with no code point listed',
    ({ regex }) => {
      const ast = tokenizeRegex(regex);
      expect(() => expandClassStringDisjunctions(ast)).toThrowError(/No character matches/);
    },
  );

  it.each(['&&', '--'])('should go through classes chaining thousands of %s operations', (operator) => {
    const operations = `${operator}[a-y]`.repeat(20_000);
    const ast = tokenizeRegex(new RegExp(`[[a-z]${operations}]`, 'v'));
    expect(expandClassStringDisjunctions(ast)).toBe(ast);
  });

  it.each`
    operator | last            | equivalent
    ${'--'}  | ${'\\q{ab}'}    | ${/[z]/v}
    ${'&&'}  | ${'[b\\q{ab}]'} | ${/[b]/v}
  `(
    'should simplify classes chaining thousands of $operator operations when they remove all their strings',
    ({ operator, last, equivalent }) => {
      const operations = `${operator}[a-y]`.repeat(20_000);
      const astWithString = tokenizeRegex(new RegExp(`[[a-z]${operations}${operator}${last}]`, 'v'));
      expect(expandClassStringDisjunctions(astWithString)).toEqual(tokenizeRegex(equivalent));
    },
  );
});
