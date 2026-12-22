import { parseRegExpLiteral } from '@eslint-community/regexpp';

// Parts of the AST of regexpp that tokenizeRegex does not build: positions, links to parents or to the groups
// referenced by backreferences, raw texts, modifiers of groups, not supported, and the laziness of quantifiers and
// the unicodeSets flag of classes, never read by stringMatching
const skippedKeys = new Set([
  'parent',
  'start',
  'end',
  'raw',
  'references',
  'resolved',
  'ambiguous',
  'modifiers',
  'greedy',
  'unicodeSets',
]);

function project(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(project);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !skippedKeys.has(key))
      .map(([key, item]) => [key, project(item)]),
  );
}

/**
 * Reference implementation of tokenizeRegex for its tests: the AST built by regexpp,
 * without the parts tokenizeRegex does not build
 */
export function tokenizeRegexWithRegexpp(regex: RegExp): unknown {
  return project(parseRegExpLiteral(regex).pattern);
}
