// Nodes of the AST built by tokenizeRegex.
//
// They follow the structure of the AST built by regexpp (https://github.com/eslint-community/regexpp):
// same node types, same fields, same values. Only the metadata regexpp attaches to its nodes is left out:
// their position in the source (start, end, raw) and the links between them (parent, resolved, references).
// Modifiers, eg.: (?i:...), are not supported: modifiers of groups is always null.

export type Pattern = { type: 'Pattern'; alternatives: Alternative[] };
export type Alternative = { type: 'Alternative'; elements: Element[] };

export type Element = Assertion | QuantifiableElement | Quantifier;
export type QuantifiableElement =
  | Backreference
  | CapturingGroup
  | Character
  | CharacterClass
  | CharacterSet
  | ExpressionCharacterClass
  | Group
  | LookaheadAssertion;

export type Group = { type: 'Group'; modifiers: null; alternatives: Alternative[] };
export type CapturingGroup = { type: 'CapturingGroup'; name: string | null; alternatives: Alternative[] };
export type Quantifier = {
  type: 'Quantifier';
  min: number;
  max: number; // Number.POSITIVE_INFINITY for an unbounded quantifier such as *, + or {n,}
  greedy: boolean;
  element: QuantifiableElement;
};
export type Backreference = { type: 'Backreference'; ref: number | string; ambiguous: boolean };

export type Assertion = EdgeAssertion | WordBoundaryAssertion | LookaheadAssertion | LookbehindAssertion;
export type EdgeAssertion = { type: 'Assertion'; kind: 'start' | 'end' };
export type WordBoundaryAssertion = { type: 'Assertion'; kind: 'word'; negate: boolean };
export type LookaheadAssertion = { type: 'Assertion'; kind: 'lookahead'; negate: boolean; alternatives: Alternative[] };
export type LookbehindAssertion = {
  type: 'Assertion';
  kind: 'lookbehind';
  negate: boolean;
  alternatives: Alternative[];
};

export type Character = { type: 'Character'; value: number }; // value is a code point, or a code unit without u and v flags
export type CharacterSet = AnyCharacterSet | EscapeCharacterSet | UnicodePropertyCharacterSet;
export type AnyCharacterSet = { type: 'CharacterSet'; kind: 'any' };
export type EscapeCharacterSet = { type: 'CharacterSet'; kind: 'digit' | 'space' | 'word'; negate: boolean };
export type UnicodePropertyCharacterSet = {
  type: 'CharacterSet';
  kind: 'property';
  strings: boolean; // property of strings, eg.: \p{RGI_Emoji}
  key: string; // General_Category for \p{Letter}, Script for \p{Script=Latin}, Alphabetic for \p{Alphabetic}
  value: string | null; // Letter for \p{Letter}, Latin for \p{Script=Latin}, null for \p{Alphabetic}
  negate: boolean;
};

export type CharacterClass = {
  type: 'CharacterClass';
  unicodeSets: boolean;
  negate: boolean;
  elements: CharacterClassElement[];
};
export type CharacterClassElement =
  | Character
  | CharacterClassRange
  | EscapeCharacterSet
  | UnicodePropertyCharacterSet
  | ClassStringDisjunction // only with the v flag
  | CharacterClass // only with the v flag
  | ExpressionCharacterClass; // only with the v flag
export type CharacterClassRange = { type: 'CharacterClassRange'; min: Character; max: Character };

// Only with the v flag
export type ExpressionCharacterClass = {
  type: 'ExpressionCharacterClass';
  negate: boolean;
  expression: ClassIntersection | ClassSubtraction;
};
export type ClassIntersection = {
  type: 'ClassIntersection';
  left: ClassIntersection | ClassSetOperand;
  right: ClassSetOperand;
};
export type ClassSubtraction = {
  type: 'ClassSubtraction';
  left: ClassSubtraction | ClassSetOperand;
  right: ClassSetOperand;
};
export type ClassSetOperand =
  | Character
  | ClassStringDisjunction
  | EscapeCharacterSet
  | UnicodePropertyCharacterSet
  | CharacterClass
  | ExpressionCharacterClass;
export type ClassStringDisjunction = { type: 'ClassStringDisjunction'; alternatives: StringAlternative[] };
export type StringAlternative = { type: 'StringAlternative'; elements: Character[] };
