import type { RegexToken } from './TokenizeRegex.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;

function clampAlternative(
  astNode: AlternativeRegexToken,
  maxLength: number,
  multiline: boolean,
): { astNode: AlternativeRegexToken; minLength: number; onlyEmpty: boolean } {
  let totalMinLength = 0;
  // oxlint-disable-next-line no-use-before-define
  const extendedClampeds: { value: ReturnType<typeof clampRegexAstInternal>; allowance: number }[] = [];
  for (let index = 0; index !== astNode.elements.length; ++index) {
    const temporaryAllowance = maxLength - totalMinLength;
    // oxlint-disable-next-line no-use-before-define
    const clamped = clampRegexAstInternal(astNode.elements[index], temporaryAllowance, multiline);
    totalMinLength += clamped.minLength;
    extendedClampeds.push({ value: clamped, allowance: temporaryAllowance });
  }
  const refinedExpressions: RegexToken[] = [];
  let onlyEmpty = true;
  for (let index = 0; index !== extendedClampeds.length; ++index) {
    const current = extendedClampeds[index].value;
    const pastAllowance = extendedClampeds[index].allowance;
    const allowance = maxLength - totalMinLength + current.minLength;
    const reclamped =
      // oxlint-disable-next-line no-use-before-define
      allowance !== pastAllowance ? clampRegexAstInternal(current.astNode, allowance, multiline) : current;
    refinedExpressions.push(reclamped.astNode);
    onlyEmpty = onlyEmpty && reclamped.onlyEmpty;
  }
  return { astNode: { ...astNode, elements: refinedExpressions }, minLength: totalMinLength, onlyEmpty };
}

function clampRegexAstInternal(
  astNode: RegexToken,
  maxLength: number,
  multiline: boolean,
): { astNode: RegexToken; minLength: number; onlyEmpty: boolean } {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterSet': {
      return { astNode, minLength: 1, onlyEmpty: false };
    }
    case 'Quantifier': {
      const scaledMaxLength = astNode.min > 1 ? Math.floor(maxLength / astNode.min) : maxLength;
      const clamped = clampRegexAstInternal(astNode.element, scaledMaxLength, multiline);
      const scaledClampedMinLength = clamped.minLength > 1 ? clamped.minLength : 1;
      const minLength = astNode.min * clamped.minLength;
      let max = astNode.max;
      if (astNode.max * scaledClampedMinLength > maxLength) {
        // On unbounded quantifiers such as *, + or {3,} or on bounded ones with an upper bound too high for maxLength,
        // fallback to the number of repetitions of the element fitting in maxLength
        const fittingMax = Math.floor(maxLength / scaledClampedMinLength);
        // An element that can be empty still fits its minimal number of repetitions
        max = clamped.minLength === 0 ? Math.max(astNode.min, fittingMax) : fittingMax;
      }
      if (astNode.min <= max && (max === 0 || clamped.onlyEmpty)) {
        const emptyGroup: RegexToken = { type: 'Group', alternatives: [{ type: 'Alternative', elements: [] }] };
        return { astNode: emptyGroup, minLength: 0, onlyEmpty: true };
      }
      return { astNode: { ...astNode, max, element: clamped.astNode }, minLength, onlyEmpty: false };
    }
    case 'Alternative': {
      return clampAlternative(astNode, maxLength, multiline);
    }
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
    case 'ClassSubtraction':
    case 'ClassIntersection': {
      return { astNode, minLength: 1, onlyEmpty: false };
    }
    case 'CharacterClassRange': {
      return { astNode, minLength: 1, onlyEmpty: false };
    }
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      // Drop the alternatives too long for maxLength, unless none fits
      const clampeds = astNode.alternatives.map((alternative) => clampAlternative(alternative, maxLength, multiline));
      const fitting = clampeds.filter((clamped) => clamped.minLength <= maxLength);
      const kept = fitting.length !== 0 ? fitting : clampeds;
      const alternatives = kept.map((clamped) => clamped.astNode);
      return {
        astNode: { ...astNode, alternatives },
        minLength: Math.min(...kept.map((clamped) => clamped.minLength)),
        onlyEmpty: kept.every((clamped) => clamped.onlyEmpty),
      };
    }
    case 'Assertion': {
      return { astNode, minLength: 0, onlyEmpty: !multiline && (astNode.kind === 'start' || astNode.kind === 'end') };
    }
    case 'Backreference': {
      return { astNode, minLength: 0, onlyEmpty: false }; // Not supported
    }
    case 'ClassStringDisjunction': {
      return { astNode, minLength: 0, onlyEmpty: false }; // Not supported, only found in classes before expandClassStringDisjunctions
    }
  }
}

/**
 * Adapt an AST Node to fit within a maxLength constraint
 * @param astNode - The AST to be adapted
 * @param maxLength - The max authorized length
 */
export function clampRegexAst(astNode: RegexToken, maxLength: number, multiline = false): RegexToken {
  return clampRegexAstInternal(astNode, maxLength, multiline).astNode;
}
