import { parseRegExpLiteral } from '@eslint-community/regexpp';
import type { AST } from '@eslint-community/regexpp';
import type { RegexToken } from '../TokenizeRegex.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;

/**
 * Reference implementation of tokenizeRegex for its tests: parse the regex with regexpp,
 * then convert the resulting AST into the tokens tokenizeRegex is expected to produce.
 *
 * Nodes that tokenizeRegex already builds as regexpp does are copied field for field,
 * the others are converted into the shapes tokenizeRegex still builds for them.
 */
export function tokenizeRegexWithRegexpp(regex: RegExp): RegexToken {
  const { pattern } = parseRegExpLiteral(regex);
  return { type: 'Pattern', alternatives: fromAlternatives(pattern.alternatives) };
}

function fromAlternatives(alternatives: AST.Alternative[]): AlternativeRegexToken[] {
  return alternatives.map((alternative) => ({
    type: 'Alternative',
    elements: alternative.elements.map((element) => fromElement(element)),
  }));
}

function fromElement(node: AST.Element): RegexToken {
  switch (node.type) {
    case 'Character':
      return fromCharacter(node);
    case 'CharacterSet':
      return fromCharacterSet(node);
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
      return fromCharacterClass(node);
    case 'Assertion':
      return fromAssertion(node);
    case 'Group': {
      if (node.modifiers !== null) {
        throw new Error(`Unsupported modifiers in ${node.raw}`);
      }
      return { type: 'Group', alternatives: fromAlternatives(node.alternatives) };
    }
    case 'CapturingGroup':
      return { type: 'CapturingGroup', name: node.name, alternatives: fromAlternatives(node.alternatives) };
    case 'Quantifier':
      return {
        type: 'Quantifier',
        min: node.min,
        max: node.max,
        greedy: node.greedy,
        element: fromElement(node.element),
      };
    case 'Backreference':
      return { type: 'Backreference', ref: node.ref };
  }
}

function fromCharacter(node: AST.Character): Extract<RegexToken, { type: 'Character' }> {
  return { type: 'Character', value: node.value };
}

function fromCharacterSet(node: AST.CharacterSet): RegexToken {
  switch (node.kind) {
    case 'any':
      return { type: 'CharacterSet', kind: 'any' };
    case 'digit':
    case 'space':
    case 'word':
      return { type: 'CharacterSet', kind: node.kind, negate: node.negate };
    case 'property':
      return {
        type: 'CharacterSet',
        kind: 'property',
        key: node.key,
        value: node.value,
        negate: node.negate,
        strings: node.strings,
      };
  }
}

function fromAssertion(node: AST.Assertion): RegexToken {
  switch (node.kind) {
    case 'start':
    case 'end':
      return { type: 'Assertion', kind: node.kind };
    case 'word':
      return { type: 'Assertion', kind: 'word', negate: node.negate };
    case 'lookahead':
    case 'lookbehind':
      return {
        type: 'Assertion',
        kind: node.kind,
        negate: node.negate,
        alternatives: fromAlternatives(node.alternatives),
      };
  }
}

function fromClassRange(node: AST.CharacterClassRange): RegexToken {
  return { type: 'CharacterClassRange', min: fromCharacter(node.min), max: fromCharacter(node.max) };
}

function fromCharacterClass(node: AST.CharacterClass | AST.ExpressionCharacterClass): RegexToken {
  if (node.type === 'ExpressionCharacterClass') {
    // oxlint-disable-next-line no-use-before-define
    const expression = fromClassSetOperation(node.expression);
    return { type: 'ExpressionCharacterClass', negate: node.negate, expression };
  }
  // oxlint-disable-next-line no-use-before-define
  const elements = (node.elements as AST.CharacterClassElement[]).map((element) => fromClassElement(element));
  return { type: 'CharacterClass', negate: node.negate, unicodeSets: node.unicodeSets, elements };
}

function fromClassSetOperation(
  node: AST.ClassIntersection | AST.ClassSubtraction,
): Extract<RegexToken, { type: 'ClassIntersection' | 'ClassSubtraction' }> {
  // oxlint-disable-next-line no-use-before-define
  return { type: node.type, left: fromClassElement(node.left), right: fromClassElement(node.right) };
}

function fromClassElement(node: AST.CharacterClassElement | AST.ClassIntersection | AST.ClassSubtraction): RegexToken {
  switch (node.type) {
    case 'ClassStringDisjunction': // string literals \q{ab|c|}
      return {
        type: 'ClassStringDisjunction',
        alternatives: node.alternatives.map((string) => ({
          type: 'StringAlternative',
          elements: string.elements.map(fromCharacter),
        })),
      };
    case 'CharacterClassRange':
      return fromClassRange(node);
    case 'ClassIntersection':
    case 'ClassSubtraction':
      return fromClassSetOperation(node);
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
      return fromCharacterClass(node);
    default:
      return fromElement(node);
  }
}
