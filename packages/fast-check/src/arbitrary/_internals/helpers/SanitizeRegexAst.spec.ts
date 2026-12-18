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
    ${/()^a$(?<n>)/}    | ${/()^a$(?<n>)/}
    ${/(?:x{0})^a$/}    | ${/(?:x{0})^a$/}
    ${/(?:)a(?:)/}      | ${/(?:)(?:^.*a.*$)(?:)/ /* missing ^ and $ still added */}
    ${/(a$|b$)()/}      | ${/((?:^.*a)$|(?:^.*b)$)()/ /* original group altered */}
    ${/(a?)^b$/}        | ${/(a{0,0})^b$/ /* only the empty string can be found before ^ */}
    ${/^a$(?:b|c*)/}    | ${/^a$(?:c{0,0})/ /* only the empty string can be found after $ */}
    ${/a*^$b*/}         | ${/a{0,0}^$b{0,0}/}
  `('should transform $source into $target', ({ source, target }) => {
    const sourceAst = tokenizeRegex(source);
    const targetAst = tokenizeRegex(target);

    const transformedSourceAst = addMissingDotStar(sourceAst);
    expect(transformedSourceAst).toEqual(targetAst);

    const twiceTransformedSourceAst = addMissingDotStar(transformedSourceAst);
    expect(twiceTransformedSourceAst).toEqual(transformedSourceAst);
  });
});
