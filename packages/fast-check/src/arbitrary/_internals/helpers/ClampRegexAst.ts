import type { RegexToken } from './TokenizeRegex.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;

/** Check that no quantifier of a clamped AST asks for more repetitions than it allows */
function isBuildable(astNode: RegexToken): boolean {
  switch (astNode.type) {
    case 'Quantifier':
      return astNode.min <= astNode.max && isBuildable(astNode.element);
    case 'Alternative':
      return astNode.elements.every(isBuildable);
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup':
      return astNode.alternatives.every(isBuildable);
    default:
      return true;
  }
}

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
    case 'Character': {
      // Without the u flag, a low surrogate may end the code point started by the previous character
      return { astNode, minLength: astNode.value >= 0xdc00 && astNode.value <= 0xdfff ? 0 : 1 };
    }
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
      let kept = clampeds.filter((clamped) => clamped.minLength <= maxLength);
      if (kept.length === 0) {
        // Still drop the ones that can no longer be built, such as a{2} clamped to a{2,0}
        const buildable = clampeds.filter((clamped) => isBuildable(clamped.astNode));
        kept = buildable.length !== 0 ? buildable : clampeds;
      }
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
      return { astNode, minLength: 0 }; // Not supported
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
