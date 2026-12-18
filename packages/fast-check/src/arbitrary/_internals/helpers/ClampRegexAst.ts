import { noSuchValue } from '../../../utils/noSuchValue.js';
import type * as RegexAst from './RegexAst.js';

type Clamped<TNode> = { astNode: TNode; minLength: number };

function clampAlternative(astNode: RegexAst.Alternative, maxLength: number): Clamped<RegexAst.Alternative> {
  let totalMinLength = 0;
  const extendedClampeds: { value: Clamped<RegexAst.Element>; allowance: number }[] = [];
  for (let index = 0; index !== astNode.elements.length; ++index) {
    const temporaryAllowance = maxLength - totalMinLength;
    // oxlint-disable-next-line no-use-before-define
    const clamped = clampRegexAstInternal(astNode.elements[index], temporaryAllowance);
    totalMinLength += clamped.minLength;
    extendedClampeds.push({ value: clamped, allowance: temporaryAllowance });
  }
  const refinedElements: RegexAst.Element[] = [];
  for (let index = 0; index !== extendedClampeds.length; ++index) {
    const current = extendedClampeds[index].value;
    const pastAllowance = extendedClampeds[index].allowance;
    const allowance = maxLength - totalMinLength + current.minLength;
    // oxlint-disable-next-line no-use-before-define
    const reclamped = allowance !== pastAllowance ? clampRegexAstInternal(current.astNode, allowance) : current;
    refinedElements.push(reclamped.astNode);
  }
  return { astNode: { ...astNode, elements: refinedElements }, minLength: totalMinLength };
}

function clampAlternatives(astNodes: RegexAst.Alternative[], maxLength: number): Clamped<RegexAst.Alternative[]> {
  const clampeds = astNodes.map((astNode) => clampAlternative(astNode, maxLength));
  // Drop the alternatives too large to fit within maxLength, if some of them fit
  const fittingClampeds = clampeds.filter((clamped) => clamped.minLength <= maxLength);
  const keptClampeds = fittingClampeds.length !== 0 ? fittingClampeds : clampeds;
  return {
    astNode: keptClampeds.map((clamped) => clamped.astNode),
    minLength: Math.min(...keptClampeds.map((clamped) => clamped.minLength)),
  };
}

function clampCharacterClass(astNode: RegexAst.CharacterClass, maxLength: number): Clamped<RegexAst.CharacterClass> {
  // Strings of \q{...} are alternatives on their own: drop the ones too large to fit within maxLength, if some fit
  const lengths = astNode.elements.flatMap((n) =>
    n.type === 'ClassStringDisjunction' ? n.alternatives.map((string) => string.elements.length) : [1],
  );
  const fittingLengths = lengths.filter((length) => length <= maxLength);
  if (fittingLengths.length === 0 || fittingLengths.length === lengths.length) {
    return { astNode, minLength: lengths.length !== 0 ? Math.min(...lengths) : 1 };
  }
  const elements = astNode.elements.flatMap((n): RegexAst.CharacterClassElement[] => {
    if (n.type !== 'ClassStringDisjunction') {
      return [n];
    }
    const alternatives = n.alternatives.filter((string) => string.elements.length <= maxLength);
    return alternatives.length !== 0 ? [{ ...n, alternatives }] : [];
  });
  return { astNode: { ...astNode, elements }, minLength: Math.min(...fittingLengths) };
}

function clampRegexAstInternal(astNode: RegexAst.Element, maxLength: number): Clamped<RegexAst.Element> {
  switch (astNode.type) {
    case 'Character': {
      return { astNode, minLength: 1 };
    }
    case 'CharacterSet': {
      return { astNode, minLength: 1 };
    }
    case 'Quantifier': {
      const kind =
        astNode.max === Number.POSITIVE_INFINITY && astNode.min <= 1
          ? astNode.min === 0
            ? '*'
            : '+'
          : astNode.min === 0 && astNode.max === 1
            ? '?'
            : 'Range';
      const clampElement = (allowance: number) =>
        clampRegexAstInternal(astNode.element, allowance) as Clamped<RegexAst.QuantifiableElement>;
      switch (kind) {
        case '*': {
          const clamped = clampElement(maxLength);
          return {
            astNode: { ...astNode, min: 0, max: maxLength, element: clamped.astNode },
            minLength: 0,
          };
        }
        case '+': {
          const clamped = clampElement(maxLength);
          const scaledClampedMinLength = clamped.minLength > 1 ? clamped.minLength : 1;
          return {
            astNode: {
              ...astNode,
              min: 1,
              max: Math.floor(maxLength / scaledClampedMinLength),
              element: clamped.astNode,
            },
            minLength: clamped.minLength,
          };
        }
        case '?': {
          const clamped = clampElement(maxLength);
          if (maxLength < clamped.minLength) {
            return {
              astNode: { ...astNode, min: 0, max: 0, element: clamped.astNode },
              minLength: 0,
            };
          }
          return { astNode: { ...astNode, element: clamped.astNode }, minLength: 0 };
        }
        case 'Range': {
          const scaledMaxLength = astNode.min > 1 ? Math.floor(maxLength / astNode.min) : maxLength;
          const clamped = clampElement(scaledMaxLength);
          const scaledClampedMinLength = clamped.minLength > 1 ? clamped.minLength : 1;
          if (astNode.max * scaledClampedMinLength > maxLength) {
            // On unbounded range like {3,} or on bounded range with upper bound strictly higher than the requested maxLength,
            // fallback to the requested maxLength
            return {
              astNode: {
                ...astNode,
                max: Math.floor(maxLength / scaledClampedMinLength),
                element: clamped.astNode,
              },
              minLength: astNode.min * clamped.minLength,
            };
          }
          // Quantifier already bounded at or below maxLength, no adjustment needed on quantifier
          return {
            astNode: { ...astNode, element: clamped.astNode },
            minLength: astNode.min * clamped.minLength,
          };
        }
        default: {
          return noSuchValue(kind, { astNode, minLength: 0 });
        }
      }
    }
    case 'CharacterClass': {
      return clampCharacterClass(astNode, maxLength);
    }
    case 'ExpressionCharacterClass': {
      return { astNode, minLength: 1 };
    }
    case 'Group':
    case 'CapturingGroup': {
      const clamped = clampAlternatives(astNode.alternatives, maxLength);
      return { astNode: { ...astNode, alternatives: clamped.astNode }, minLength: clamped.minLength };
    }
    case 'Assertion': {
      return { astNode, minLength: 0 };
    }
    case 'Backreference': {
      return { astNode, minLength: 0 }; // Not supported
    }
  }
}

/**
 * Adapt an AST Node to fit within a maxLength constraint
 * @param astNode - The AST to be adapted
 * @param maxLength - The max authorized length
 */
export function clampRegexAst(astNode: RegexAst.Pattern, maxLength: number): RegexAst.Pattern {
  return { ...astNode, alternatives: clampAlternatives(astNode.alternatives, maxLength).astNode };
}
