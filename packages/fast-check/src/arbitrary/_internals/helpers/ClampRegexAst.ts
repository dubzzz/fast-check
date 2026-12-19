import type { RegexToken } from './TokenizeRegex.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;

function endsSurrogatePair(elements: RegexToken[], index: number): boolean {
  if (index === 0) {
    return false;
  }
  const current = elements[index];
  const previous = elements[index - 1];
  return (
    current.type === 'Character' &&
    current.value >= 0xdc00 &&
    current.value <= 0xdfff &&
    previous.type === 'Character' &&
    previous.value >= 0xd800 &&
    previous.value <= 0xdbff
  );
}

function clampAlternative(
  astNode: AlternativeRegexToken,
  maxLength: number,
  multiline: boolean,
  unicode: boolean,
): { astNode: AlternativeRegexToken; minLength: number; onlyEmpty: boolean; impossible: boolean } {
  let totalMinLength = 0;
  // oxlint-disable-next-line no-use-before-define
  const extendedClampeds: { value: ReturnType<typeof clampRegexAstInternal>; allowance: number }[] = [];
  for (let index = 0; index !== astNode.elements.length; ++index) {
    const temporaryAllowance = maxLength - totalMinLength;
    // oxlint-disable-next-line no-use-before-define
    const clamped = clampRegexAstInternal(astNode.elements[index], temporaryAllowance, multiline, unicode);
    const minLength = !unicode && endsSurrogatePair(astNode.elements, index) ? 0 : clamped.minLength; // counted with the high surrogate before it
    totalMinLength += minLength;
    extendedClampeds.push({ value: { ...clamped, minLength }, allowance: temporaryAllowance });
  }
  const refinedExpressions: RegexToken[] = [];
  let onlyEmpty = true;
  let impossible = false;
  for (let index = 0; index !== extendedClampeds.length; ++index) {
    const current = extendedClampeds[index].value;
    const pastAllowance = extendedClampeds[index].allowance;
    const allowance = maxLength - totalMinLength + current.minLength;
    const reclamped =
      // oxlint-disable-next-line no-use-before-define
      allowance !== pastAllowance ? clampRegexAstInternal(current.astNode, allowance, multiline, unicode) : current;
    if (astNode.elements[index].type !== 'Quantifier' || !reclamped.onlyEmpty) {
      refinedExpressions.push(reclamped.astNode);
    }
    onlyEmpty = onlyEmpty && reclamped.onlyEmpty;
    impossible = impossible || reclamped.impossible;
  }
  return { astNode: { ...astNode, elements: refinedExpressions }, minLength: totalMinLength, onlyEmpty, impossible };
}

function clampRegexAstInternal(
  astNode: RegexToken,
  maxLength: number,
  multiline: boolean,
  unicode: boolean,
): { astNode: RegexToken; minLength: number; onlyEmpty: boolean; impossible: boolean } {
  switch (astNode.type) {
    case 'Character':
    case 'CharacterSet': {
      return { astNode, minLength: 1, onlyEmpty: false, impossible: false };
    }
    case 'Quantifier': {
      const scaledMaxLength = astNode.min > 1 ? Math.floor(maxLength / astNode.min) : maxLength;
      const clamped = clampRegexAstInternal(astNode.element, scaledMaxLength, multiline, unicode);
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
        return { astNode: emptyGroup, minLength: 0, onlyEmpty: true, impossible: false };
      }
      return {
        astNode: { ...astNode, max, element: clamped.astNode },
        minLength,
        onlyEmpty: false,
        impossible: astNode.min > max || clamped.impossible,
      };
    }
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
    case 'ClassSubtraction':
    case 'ClassIntersection':
    case 'CharacterClassRange': {
      return { astNode, minLength: 1, onlyEmpty: false, impossible: false };
    }
    case 'Pattern':
    case 'Group':
    case 'CapturingGroup': {
      // Drop the alternatives too long for maxLength, unless none fits
      const clampeds = astNode.alternatives.map((alternative) =>
        clampAlternative(alternative, maxLength, multiline, unicode),
      );
      const fitting = clampeds.filter((clamped) => clamped.minLength <= maxLength);
      const kept = fitting.length !== 0 ? fitting : clampeds;
      const alternatives = kept.map((clamped) => clamped.astNode);
      return {
        astNode: { ...astNode, alternatives },
        minLength: Math.min(...kept.map((clamped) => clamped.minLength)),
        onlyEmpty: kept.every((clamped) => clamped.onlyEmpty),
        impossible: kept.some((clamped) => clamped.impossible),
      };
    }
    case 'Assertion': {
      const onlyEmpty = !multiline && (astNode.kind === 'start' || astNode.kind === 'end');
      return { astNode, minLength: 0, onlyEmpty, impossible: false };
    }
    case 'Alternative': // Unreachable, alternatives are clamped by clampAlternative
    case 'Backreference': // Not supported
    case 'ClassStringDisjunction': {
      return { astNode, minLength: 0, onlyEmpty: false, impossible: false }; // Not supported, only found in classes before expandClassStringDisjunctions
    }
  }
}

/**
 * Adapt an AST Node to fit within a maxLength constraint
 * @param astNode - The AST to be adapted
 * @param maxLength - The max authorized length
 */
export function clampRegexAst(
  astNode: RegexToken,
  maxLength: number,
  multiline: boolean,
  unicode: boolean,
): RegexToken {
  const clamped = clampRegexAstInternal(astNode, maxLength, multiline, unicode);
  if (clamped.impossible) {
    throw new Error(`Repetitions too long for maxLength ${maxLength}`);
  }
  return clamped.astNode;
}
