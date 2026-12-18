import { describe, it, expect } from 'vitest';
import type { RegexToken } from './TokenizeRegex.js';
import { tokenizeRegex } from './TokenizeRegex.js';
import { expandClassStringDisjunctions } from './ExpandClassStringDisjunctionRegexAst.js';

describe('expandClassStringDisjunctions', () => {
  it.each`
    regex
    ${/abc/v}
    ${/[a-z]+|(?:x[^y])?/v}
    ${/[[a-z]--\q{a|b}]/v}
  `('should return the same instance for $regex as it has no string literals to expand', ({ regex }) => {
    const ast = tokenizeRegex(regex);
    expect(expandClassStringDisjunctions(ast)).toBe(ast);
  });

  it('should only rebuild the nodes leading to string literals', () => {
    const ast = tokenizeRegex(/a(b)[\q{cd}]/v) as Extract<RegexToken, { type: 'Alternative' }>;
    const expanded = expandClassStringDisjunctions(ast) as Extract<RegexToken, { type: 'Alternative' }>;
    expect(expanded).not.toBe(ast);
    expect(expanded.expressions[0]).toBe(ast.expressions[0]); // a
    expect(expanded.expressions[1]).toBe(ast.expressions[1]); // (b)
    expect(expanded.expressions[2]).not.toBe(ast.expressions[2]); // [\q{cd}]
  });

  // Each equivalent holds as a whole regex. Within a larger regex, it stands for (?:...):
  // /^[a-e\q{xy|z}]$/v is the same as /^(?:[a-ez]|xy)$/v, not as /^[a-ez]|xy$/v
  it.each`
    regex                    | equivalent
    ${/[\q{abc}]/v}          | ${/abc/v}
    ${/[a-z\q{xy|z}]/v}      | ${/[a-zz]|xy/v}
    ${/[a-e\q{xy|z}]/v}      | ${/[a-ez]|xy/v}
    ${/[a\q{bc}d\q{e|fg}]/v} | ${/[ade]|bc|fg/v}
    ${/[^\q{a|b}c]/v}        | ${/[^abc]/v}
    ${/[\q{ab}]|c/v}         | ${/ab|c/v}
    ${/x([\q{ab}c])+y/v}     | ${/x([c]|ab)+y/v}
    ${/(?=[\q{ab}])/v}       | ${/(?=ab)/v}
  `('should expand the string literals of $regex as $equivalent', ({ regex, equivalent }) => {
    expect(expandClassStringDisjunctions(tokenizeRegex(regex))).toEqual(tokenizeRegex(equivalent));
  });

  it('should expand empty strings as empty alternatives', () => {
    expect(expandClassStringDisjunctions(tokenizeRegex(/[a\q{}]/v))).toEqual({
      type: 'Disjunction',
      left: tokenizeRegex(/[a]/v),
      right: { type: 'Alternative', expressions: [] },
    });
  });

  it('should reject string literals found out of a class', () => {
    expect(() => expandClassStringDisjunctions({ type: 'ClassStringDisjunction', alternatives: [] })).toThrowError(
      /only supposed to be found in classes/,
    );
  });
});
