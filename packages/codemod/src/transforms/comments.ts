import type { Node } from 'jscodeshift';

export function withComments<T extends Node>(replacement: T, original: Node): T {
  replacement.comments = original.comments;
  return replacement;
}
