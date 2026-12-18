import type { RegexToken } from './TokenizeRegex.js';

function clampRegexAstInternal(astNode: RegexToken, maxLength: number): { astNode: RegexToken; minLength: number } {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterSet': {
      return { astNode, minLength: 1 };
    }
    case 'Quantifier': {
      const scaledMaxLength = astNode.min > 1 ? Math.floor(maxLength / astNode.min) : maxLength;
      const clamped = clampRegexAstInternal(astNode.element, scaledMaxLength);
      const scaledClampedMinLength = clamped.minLength > 1 ? clamped.minLength : 1;
      const minLength = astNode.min * clamped.minLength;
      if (astNode.max * scaledClampedMinLength > maxLength) {
        // On unbounded quantifiers such as *, + or {3,} or on bounded ones with an upper bound too high for maxLength,
        // fallback to the number of repetitions of the element fitting in maxLength
        const max = Math.floor(maxLength / scaledClampedMinLength);
        return { astNode: { ...astNode, max, element: clamped.astNode }, minLength };
      }
      // Quantifier already bounded at or below maxLength, no adjustment needed on quantifier
      return { astNode: { ...astNode, element: clamped.astNode }, minLength };
    }
    case 'Alternative': {
      let totalMinLength = 0;
      const extendedClampeds: { value: ReturnType<typeof clampRegexAstInternal>; allowance: number }[] = [];
      for (let index = 0; index !== astNode.expressions.length; ++index) {
        const temporaryAllowance = maxLength - totalMinLength;
        const clamped = clampRegexAstInternal(astNode.expressions[index], temporaryAllowance);
        totalMinLength += clamped.minLength;
        extendedClampeds.push({ value: clamped, allowance: temporaryAllowance });
      }
      const refinedExpressions: RegexToken[] = [];
      for (let index = 0; index !== extendedClampeds.length; ++index) {
        const current = extendedClampeds[index].value;
        const pastAllowance = extendedClampeds[index].allowance;
        const allowance = maxLength - totalMinLength + current.minLength;
        const reclamped = allowance !== pastAllowance ? clampRegexAstInternal(current.astNode, allowance) : current;
        refinedExpressions.push(reclamped.astNode);
      }
      return { astNode: { ...astNode, expressions: refinedExpressions }, minLength: totalMinLength };
    }
    case 'CharacterClass': {
      return { astNode, minLength: 1 };
    }
    case 'CharacterClassRange': {
      return { astNode, minLength: 1 };
    }
    case 'Group': {
      const clamped = clampRegexAstInternal(astNode.expression, maxLength);
      return { astNode: { ...astNode, expression: clamped.astNode }, minLength: clamped.minLength };
    }
    case 'Disjunction': {
      if (astNode.left === null) {
        if (astNode.right === null) {
          return { astNode, minLength: 0 };
        }
        const clampedRight = clampRegexAstInternal(astNode.right, maxLength);
        const refinedRight = clampedRight.minLength > maxLength ? null : clampedRight.astNode;
        return {
          astNode: { ...astNode, left: null, right: refinedRight },
          minLength: 0,
        };
      }
      if (astNode.right === null) {
        const clampLeft = clampRegexAstInternal(astNode.left, maxLength);
        const refinedLeft = clampLeft.minLength > maxLength ? null : clampLeft.astNode;
        return {
          astNode: { ...astNode, left: refinedLeft, right: null },
          minLength: 0,
        };
      }
      const clampedLeft = clampRegexAstInternal(astNode.left, maxLength);
      const clampedRight = clampRegexAstInternal(astNode.right, maxLength);
      if (clampedLeft.minLength > maxLength) {
        return clampedRight;
      }
      if (clampedRight.minLength > maxLength) {
        return clampedLeft;
      }
      return {
        astNode: { ...astNode, left: clampedLeft.astNode, right: clampedRight.astNode },
        minLength: Math.min(clampedLeft.minLength, clampedRight.minLength),
      };
    }
    case 'Assertion': {
      return { astNode, minLength: 0 };
    }
    case 'Backreference': {
      return { astNode, minLength: 0 }; // Not supported
    }
    case 'UnicodeProperty': {
      return { astNode, minLength: 1 };
    }
    case 'ClassStringDisjunction': {
      return { astNode, minLength: 0 }; // Not supported, only found in classes before expandClassStringDisjunctions
    }
  }
}

/**
 * Adapt an AST Node to fit within a maxLength constraint
 * @param astNode - The AST to be adapted
 * @param maxLength - The max authorized length
 */
export function clampRegexAst(astNode: RegexToken, maxLength: number): RegexToken {
  return clampRegexAstInternal(astNode, maxLength).astNode;
}
