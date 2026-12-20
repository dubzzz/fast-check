import type { RegexToken } from './TokenizeRegex.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;

function clampAlternative(
  astNode: AlternativeRegexToken,
  maxLength: number,
): { astNode: AlternativeRegexToken; minLength: number } {
  let totalMinLength = 0;
  // oxlint-disable-next-line no-use-before-define
  const extendedClampeds: { value: ReturnType<typeof clampRegexAstInternal>; allowance: number }[] = [];
  for (let index = 0; index !== astNode.elements.length; ++index) {
    const temporaryAllowance = maxLength - totalMinLength;
    // oxlint-disable-next-line no-use-before-define
    const clamped = clampRegexAstInternal(astNode.elements[index], temporaryAllowance);
    totalMinLength += clamped.minLength;
    extendedClampeds.push({ value: clamped, allowance: temporaryAllowance });
  }
  const refinedExpressions: RegexToken[] = [];
  for (let index = 0; index !== extendedClampeds.length; ++index) {
    const current = extendedClampeds[index].value;
    const pastAllowance = extendedClampeds[index].allowance;
    const allowance = maxLength - totalMinLength + current.minLength;
    // oxlint-disable-next-line no-use-before-define
    const reclamped = allowance !== pastAllowance ? clampRegexAstInternal(current.astNode, allowance) : current;
    refinedExpressions.push(reclamped.astNode);
  }
  return { astNode: { ...astNode, elements: refinedExpressions }, minLength: totalMinLength };
}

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
        const fittingMax = Math.floor(maxLength / scaledClampedMinLength);
        // An element that can be empty still fits its minimal number of repetitions
        const max = clamped.minLength === 0 ? Math.max(astNode.min, fittingMax) : fittingMax;
        return { astNode: { ...astNode, max, element: clamped.astNode }, minLength };
      }
      // Quantifier already bounded at or below maxLength, no adjustment needed on quantifier
      return { astNode: { ...astNode, element: clamped.astNode }, minLength };
    }
    case 'Alternative': {
      return clampAlternative(astNode, maxLength);
    }
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
    case 'ClassSubtraction':
    case 'ClassIntersection': {
      return { astNode, minLength: 1 };
    }
    case 'CharacterClassRange': {
      return { astNode, minLength: 1 };
    }
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      // Drop the alternatives too long for maxLength, unless none fits
      const clampeds = astNode.alternatives.map((alternative) => clampAlternative(alternative, maxLength));
      const fitting = clampeds.filter((clamped) => clamped.minLength <= maxLength);
      const kept = fitting.length !== 0 ? fitting : clampeds;
      const alternatives = kept.map((clamped) => clamped.astNode);
      return {
        astNode: { ...astNode, alternatives },
        minLength: Math.min(...kept.map((clamped) => clamped.minLength)),
      };
    }
    case 'Assertion': {
      return { astNode, minLength: 0 };
    }
    case 'Backreference': {
      return { astNode, minLength: astNode.minLength ?? 0 }; // the one of its group, 0 if it may be reached with it unset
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

/**
 * Compute the minimal length of the strings matching an AST Node
 * @param astNode - The AST to be measured
 */
export function minLengthOfRegexAst(astNode: RegexToken): number {
  return clampRegexAstInternal(astNode, Number.POSITIVE_INFINITY).minLength;
}
