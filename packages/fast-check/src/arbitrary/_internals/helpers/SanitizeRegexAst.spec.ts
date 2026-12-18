import { describe, it, expect } from 'vitest';
import { addMissingDotStar } from './SanitizeRegexAst.js';
import { tokenizeRegex } from './TokenizeRegex.js';

describe('addMissingDotStar', () => {
  it.each`
    source              | target
    ${/a/}              | ${/(?:^.*a.*$)/}
    ${/abc/}            | ${/(?:^.*a)b(?:c.*$)/}
    ${/[a-z]/}          | ${/(?:^.*[a-z].*$)/}
    ${/a|b/}            | ${/(?:^.*a.*$)|(?:^.*b.*$)/}
    ${/(a)/}            | ${/(?:^.*(a).*$)/}
    ${/(a|b)/}          | ${/((?:^.*a.*$)|(?:^.*b.*$))/ /* original group altered */}
    ${/(a|^b$)/}        | ${/((?:^.*a.*$)|^b$)/ /* original group altered */}
    ${/(^|b)a($|c)/}    | ${/(^|(?:^.*b))a($|(?:c.*$))/ /* original group altered */}
    ${/(?<toto>a)/}     | ${/(?:^.*(?<toto>a).*$)/}
    ${/(^|\s)a+(\s|$)/} | ${/(^|(?:^.*\s))a+((?:\s.*$)|$)/}
    ${/^a$(?:)/}        | ${/^a$(?:)/ /* empty groups do not hide ^ and $ */}
    ${/(?:)^a$/}        | ${/(?:)^a$/}
    ${/()^a$(?<n>)/}    | ${/(?:)^a$(?:)/ /* original groups dropped */}
    ${/(?:x{0})^a$/}    | ${/(?:)^a$/}
    ${/(?:)a(?:)/}      | ${/(?:)(?:^.*a.*$)(?:)/ /* missing ^ and $ still added */}
    ${/(a$|b$)()/}      | ${/((?:^.*a)$|(?:^.*b)$)(?:)/ /* original groups altered */}
    ${/(a?)^b$/}        | ${/(?:)^b$/ /* only the empty string can be found before ^ */}
    ${/^a$(?:b|c*)/}    | ${/^a$(?:)/ /* only the empty string can be found after $ */}
    ${/a*^$b*/}         | ${/(?:)^$(?:)/}
    ${/(?:(?!a))^b$/}   | ${/(?:(?!a))^b$/ /* assertions are kept */}
    ${/^b$(?:(?<!a))/}  | ${/^b$(?:(?<!a))/}
    ${/(?:\b){0}^b$/}   | ${/(?:)^b$/ /* unless repeated zero times */}
    ${/(?:a|^)^b$/}     | ${/(?:^)^b$/ /* but not what they hold able to consume characters */}
    ${/^b$(?:a|$)/}     | ${/^b$(?:$)/}
    ${/(?:a\b|^)^b$/}   | ${/(?:a\b|^)^b$/ /* kept whole if they hold unsupported assertions */}
    ${/(?:a|$)^b$/}     | ${/(?:a|$)^b$/ /* or anchors of the other side */}
    ${/^b$(?:^|a)/}     | ${/^b$(?:^|a)/}
    ${/(?:a\n|$)^b$/m}  | ${/(?:a\n|$)^b$/m /* kept as is in multiline mode */}
    ${/^b$(?:^|\na)/m}  | ${/^b$(?:^|\na)/m}
    ${/(a?)^b$/m}       | ${/(a?)^b$/m}
  `('should transform $source into $target', ({ source, target }) => {
    const sourceAst = tokenizeRegex(source);
    const targetAst = tokenizeRegex(target);

    const transformedSourceAst = addMissingDotStar(sourceAst, source.multiline);
    expect(transformedSourceAst).toEqual(targetAst);

    const twiceTransformedSourceAst = addMissingDotStar(transformedSourceAst, source.multiline);
    expect(twiceTransformedSourceAst).toEqual(transformedSourceAst);
  });

  it.each([{ source: /(?:a\n(?=b)|$)^b$/m }, { source: /^b$(?:^|(?<=b)\na)/m }])(
    'should keep the elements holding unsupported assertions before ^ or after $ in $source',
    ({ source }) => {
      expect(addMissingDotStar(tokenizeRegex(source), source.multiline)).toEqual(tokenizeRegex(source));
    },
  );

  it.each`
    source                                    | target
    ${new RegExp(`^(?:${nested(22)}){0}^c$`)} | ${/^(?:)^c$/}
    ${new RegExp(`^c$(?:${nested(22)}){0}$`)} | ${/^c$(?:)$/}
  `('should drop the elements found before ^ or after $ without traversing them', ({ source, target }) => {
    expect(addMissingDotStar(tokenizeRegex(source))).toEqual(tokenizeRegex(target));
  });
});

// Helpers

function nested(depth: number): string {
  return '('.repeat(depth) + 'a' + 'b)'.repeat(depth);
}
