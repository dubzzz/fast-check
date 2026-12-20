import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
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
    regex
    ${/[[\q{ab}]--\q{ab}]/v}
    ${/[[\q{ab|x}]--[x\q{ab}]]/v}
    ${/[[\q{ab|x}]&&[\q{cd|y}]]/v}
    ${/[[\q{ab|x}]&&\q{ab}&&x]/v}
    ${/[[\q{ab|x}]--\q{ab}--x]/v}
  `(
    'should reject $regex as it matches nothing once its nested classes or operations removed all its strings',
    ({ regex }) => {
      expect(() => expandClassStringDisjunctions(tokenizeRegex(regex))).toThrowError(/No character matches/);
    },
  );

  it('should leave no string literal once expanded', () => {
    const { classSource } = fc.letrec((tie) => ({
      classSource: fc.oneof(
        fc.array(tie('operand'), { minLength: 1, maxLength: 3 }).map((operands) => `[${operands.join('')}]`),
        fc
          .tuple(tie('operand'), fc.constantFrom('--', '&&'), tie('operand'))
          .map(([left, operator, right]) => `[${left}${operator}${right}]`),
      ),
      operand: fc.oneof(
        { depthSize: 'small' },
        fc.constantFrom('a', 'x', '[a-c]', '[x-z]'),
        fc
          .array(fc.constantFrom('', 'a', 'x', 'ab', 'xy', 'abc'), { minLength: 1, maxLength: 3 })
          .map((strings) => `\\q{${strings.join('|')}}`),
        tie('classSource'),
      ),
    }));
    fc.assert(
      fc.property(classSource, (source) => {
        let expanded: RegexToken;
        try {
          expanded = expandClassStringDisjunctions(tokenizeRegex(new RegExp(source, 'v')));
        } catch (err) {
          expect((err as Error).message).toMatch(/No character matches/);
          return;
        }
        expect(JSON.stringify(expanded)).not.toContain('ClassStringDisjunction');
      }),
    );
  });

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
