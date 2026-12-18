import { parseRegExpLiteral, visitRegExpAST } from '@eslint-community/regexpp';
import type { AST } from '@eslint-community/regexpp';
import type { RegexToken } from '../TokenizeRegex.js';

type Context = { groups: AST.CapturingGroup[] };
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
  const groups: AST.CapturingGroup[] = []; // in the order of their opening parenthesis
  visitRegExpAST(pattern, { onCapturingGroupEnter: (group) => groups.push(group) });
  return { type: 'Pattern', alternatives: fromAlternatives(pattern.alternatives, { groups }) };
}

function fromAlternatives(alternatives: AST.Alternative[], context: Context): AlternativeRegexToken[] {
  return alternatives.map((alternative) => ({
    type: 'Alternative',
    elements: alternative.elements.map((element) => fromElement(element, context)),
  }));
}

function fromElement(node: AST.Element, context: Context): RegexToken {
  switch (node.type) {
    case 'Character':
      return fromCharacter(node);
    case 'CharacterSet':
      return fromCharacterSet(node);
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
      return fromCharacterClass(node, context);
    case 'Assertion':
      return fromAssertion(node, context);
    case 'Group': {
      if (node.modifiers !== null) {
        throw new Error(`Unsupported modifiers in ${node.raw}`);
      }
      return { type: 'Group', alternatives: fromAlternatives(node.alternatives, context) };
    }
    case 'CapturingGroup':
      return { type: 'CapturingGroup', name: node.name, alternatives: fromAlternatives(node.alternatives, context) };
    case 'Quantifier':
      return {
        type: 'Quantifier',
        min: node.min,
        max: node.max,
        greedy: node.greedy,
        element: fromElement(node.element, context),
      };
    case 'Backreference': {
      if (Array.isArray(node.resolved)) {
        throw new Error(`Unsupported ambiguous backreference ${node.raw}`);
      }
      if (typeof node.ref === 'number') {
        return { type: 'Backreference', kind: 'number', number: node.ref, reference: node.ref };
      }
      return {
        type: 'Backreference',
        kind: 'name',
        number: context.groups.indexOf(node.resolved) + 1,
        referenceRaw: node.raw.substring(3, node.raw.length - 1),
        reference: node.ref,
      };
    }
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

function fromAssertion(node: AST.Assertion, context: Context): RegexToken {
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
        alternatives: fromAlternatives(node.alternatives, context),
      };
  }
}

function fromClassRange(node: AST.CharacterClassRange): RegexToken {
  return { type: 'CharacterClassRange', min: fromCharacter(node.min), max: fromCharacter(node.max) };
}

function fromCharacterClass(node: AST.CharacterClass | AST.ExpressionCharacterClass, context: Context): RegexToken {
  if (
    node.type === 'ExpressionCharacterClass' ||
    node.elements.some((element) => element.type === 'CharacterClass' || element.type === 'ExpressionCharacterClass')
  ) {
    // Nested classes, differences and intersections: the class is kept as a whole
    return {
      type: 'CharacterClass',
      negate: node.negate,
      unicodeSets: true,
      elements: [],
      unicodeSetsSource: node.raw,
    };
  }
  const elements = (node.elements as AST.CharacterClassElement[]).map((element): RegexToken => {
    switch (element.type) {
      case 'ClassStringDisjunction': // string literals \q{ab|c|}
        return {
          type: 'ClassStringDisjunction',
          alternatives: element.alternatives.map((string) => ({
            type: 'StringAlternative',
            elements: string.elements.map(fromCharacter),
          })),
        };
      case 'CharacterClassRange':
        return fromClassRange(element);
      default:
        return fromElement(element, context);
    }
  });
  return { type: 'CharacterClass', negate: node.negate, unicodeSets: node.unicodeSets, elements };
}
