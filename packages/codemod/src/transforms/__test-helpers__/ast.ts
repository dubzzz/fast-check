import jscodeshift from 'jscodeshift';
import type { API, ASTPath, CallExpression, Collection } from 'jscodeshift';
import { vi } from 'vitest';
import type { Mock } from 'vitest';

export const j: jscodeshift.JSCodeshift = jscodeshift.withParser('ts');

export function findCall(root: Collection, name?: string): ASTPath<CallExpression> {
  const calls = name ? root.find(j.CallExpression, { callee: { name } }) : root.find(j.CallExpression);
  const call = calls.paths()[0];
  if (!call) throw new Error(`Missing call${name ? ` to ${name}` : ''} in test source`);
  return call;
}

export function makeApi(): API & { report: Mock; stats: Mock } {
  return { j: jscodeshift, jscodeshift, report: vi.fn(), stats: vi.fn() };
}
