import { parseRegExpLiteral, visitRegExpAST } from '@eslint-community/regexpp';
import type { AST } from '@eslint-community/regexpp';
import type { RegexToken } from '../TokenizeRegex.js';

type Context = { groups: AST.CapturingGroup[] };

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
  return fromAlternatives(pattern.alternatives, { groups });
}

function fromAlternatives(alternatives: AST.Alternative[], context: Context): RegexToken {
  if (alternatives.length === 1) {
    return fromElements(alternatives[0].elements, context) ?? { type: 'Alternative', expressions: [] };
  }
  const tokens = alternatives.map((alternative) => fromElements(alternative.elements, context) ?? null);
  let disjunction: RegexToken = { type: 'Disjunction', left: tokens[0], right: tokens[1] };
  for (const token of tokens.slice(2)) {
    disjunction = { type: 'Disjunction', left: disjunction, right: token };
  }
  return disjunction;
}

function fromElements(elements: AST.Element[], context: Context): RegexToken | undefined {
  const tokens = elements.map((element) => fromElement(element, context));
  if (tokens.length <= 1) {
    return tokens[0];
  }
  return { type: 'Alternative', expressions: tokens };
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
      return { type: 'Group', capturing: false, expression: fromAlternatives(node.alternatives, context) };
    }
    case 'CapturingGroup': {
      const number = context.groups.indexOf(node) + 1;
      const expression = fromAlternatives(node.alternatives, context);
      if (node.name === null) {
        return { type: 'Group', capturing: true, number, expression };
      }
      const nameRaw = node.raw.substring(3, node.raw.indexOf('>'));
      return { type: 'Group', capturing: true, nameRaw, name: node.name, number, expression };
    }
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
    case 'property': {
      const negative = node.negate;
      if (node.raw.includes('=')) {
        // oxlint-disable-next-line typescript/no-non-null-assertion
        return {
          type: 'UnicodeProperty',
          name: node.key,
          value: node.value!,
          negative,
          shorthand: false,
          binary: false,
        };
      }
      if (node.value !== null) {
        const value = node.value;
        return { type: 'UnicodeProperty', name: 'General_Category', value, negative, shorthand: true, binary: false };
      }
      return { type: 'UnicodeProperty', name: node.key, value: node.key, negative, shorthand: false, binary: true };
    }
  }
}

function fromAssertion(node: AST.Assertion, context: Context): RegexToken {
  switch (node.kind) {
    case 'start':
      return { type: 'Assertion', kind: '^' };
    case 'end':
      return { type: 'Assertion', kind: '$' };
    case 'word':
      return { type: 'Assertion', kind: 'word', negate: node.negate };
    case 'lookahead':
    case 'lookbehind':
      return {
        type: 'Assertion',
        kind: node.kind === 'lookahead' ? 'Lookahead' : 'Lookbehind',
        negative: node.negate ? true : undefined,
        assertion: fromAlternatives(node.alternatives, context),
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
