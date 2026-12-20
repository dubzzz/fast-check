import { minLengthOfRegexAst } from './ClampRegexAst.js';
import type { RegexToken } from './TokenizeRegex.js';

type AlternativeRegexToken = Extract<RegexToken, { type: 'Alternative' }>;
type CapturingGroupsState = {
  opened: number; // number of the groups opened so far
  closed: Map<number | string, { index: number; group: RegexToken }[]>; // groups closed so far, by number and by name
  set: Set<number>; // groups set whenever the current position is reached
};

function resolveBackreferencesInAlternative(
  astNode: AlternativeRegexToken,
  groups: CapturingGroupsState,
): AlternativeRegexToken {
  // oxlint-disable-next-line no-use-before-define
  return { ...astNode, elements: astNode.elements.map((n) => resolveBackreferencesInternal(n, groups)) };
}

function resolveBackreferencesInAlternatives(
  alternatives: AlternativeRegexToken[],
  groups: CapturingGroupsState,
): AlternativeRegexToken[] {
  // Only the groups set by all the alternatives are set whatever the alternative taken
  const setBefore = groups.set;
  const setAfter: Set<number>[] = [];
  const resolved = alternatives.map((n) => {
    groups.set = new Set(setBefore);
    const alternative = resolveBackreferencesInAlternative(n, groups);
    setAfter.push(groups.set);
    return alternative;
  });
  groups.set = new Set([...setAfter[0]].filter((index) => setAfter.every((set) => set.has(index))));
  return resolved;
}

function resolveBackreferencesInternal(astNode: RegexToken, groups: CapturingGroupsState): RegexToken {
  switch (astNode.type) {
    case 'Quantifier': {
      const setBefore = new Set(groups.set);
      const element = resolveBackreferencesInternal(astNode.element, groups);
      if (astNode.min === 0) {
        groups.set = setBefore; // the groups of a repetition that may not happen may not be set
      }
      return { ...astNode, element };
    }
    case 'Alternative':
      return resolveBackreferencesInAlternative(astNode, groups);
    case 'Pattern':
    case 'Group':
      return { ...astNode, alternatives: resolveBackreferencesInAlternatives(astNode.alternatives, groups) };
    case 'CapturingGroup': {
      const index = ++groups.opened; // groups are numbered in the order of their opening parenthesis
      const group: RegexToken = {
        ...astNode,
        index,
        alternatives: resolveBackreferencesInAlternatives(astNode.alternatives, groups),
      };
      groups.closed.set(index, [{ index, group }]);
      if (astNode.name !== null) {
        groups.closed.set(astNode.name, [...(groups.closed.get(astNode.name) ?? []), { index, group }]);
      }
      groups.set.add(index);
      return group;
    }
    case 'Assertion':
      if (astNode.kind === 'lookahead' || astNode.kind === 'lookbehind') {
        // Unsupported: only count their groups, their content stays as is as a lookbehind matches from right to left
        const setBefore = groups.set;
        groups.set = new Set(setBefore);
        for (const n of astNode.alternatives) resolveBackreferencesInAlternative(n, groups);
        groups.set = setBefore;
      }
      return astNode;
    case 'Backreference': {
      // Groups sharing a name cannot be set together, and unset ones match '': \k<n> is (?:\1\2) when (?<n>) are 1 and 2
      const elements = (groups.closed.get(astNode.ref) ?? []).map(({ index, group }): RegexToken => ({
        type: 'Backreference',
        ref: index,
        minLength: groups.set.has(index) ? minLengthOfRegexAst(group) : 0,
      }));
      return elements.length === 1 ? elements[0] : { type: 'Group', alternatives: [{ type: 'Alternative', elements }] };
    }
    case 'Character':
    case 'CharacterSet':
    case 'CharacterClass':
    case 'ExpressionCharacterClass':
    case 'ClassSubtraction':
    case 'ClassIntersection':
    case 'CharacterClassRange':
    case 'ClassStringDisjunction':
      return astNode; // no group and no backreference in there
  }
}

/**
 * Number the capturing groups and make the backreferences refer to them by number. It has to run on the tokens of the
 * whole regex: clamping may drop groups, and shift the numbers of the others.
 *
 * The backreferences reached before the end of their group, as in \1(a) or (a\1), are replaced by (?:): they only
 * match ''. An earlier repetition cannot have set the group either, as each repetition starts by unsetting the groups it
 * holds (ECMA-262, RepeatMatcher: https://tc39.es/ecma262/#sec-runtime-semantics-repeatmatcher-abstract-operation).
 *
 * The other backreferences get the minimal length of their group when the group is set whenever they are reached, as in
 * (a+)\1 or (?:(a)\1)*, and 0 otherwise, as in (a)?\1 or (?:(a)|b)\1 where they may match ''.
 *
 * @param astNode - The AST to be adapted, with its string literals \q{...} already expanded
 */
export function resolveBackreferences(astNode: RegexToken): RegexToken {
  return resolveBackreferencesInternal(astNode, { opened: 0, closed: new Map(), set: new Set() });
}
