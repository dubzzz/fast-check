import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { testCallee } from './testCalls.js';

const j = jscodeshift.withParser('ts');

describe('testCallee', () => {
  it.each([
    ["it('case', () => {});", false],
    ["test('case', () => {});", false],
    ["import { it as spec } from 'vitest'; spec('case', () => {});", false],
    ["import { test as spec } from '@jest/globals'; spec('case', () => {});", false],
    ["import { test as spec } from 'node:test'; spec('case', () => {});", false],
    ["test.only('case', () => {});", false],
    ["test.skipIf(condition)('case', () => {});", false],
    ["test.runIf(condition).only('case', () => {});", false],
    ["test.each(cases)('case', (value) => {});", true],
    ["test.each`value\n${1}`('case', (value) => {});", true],
    ["test.concurrent.only.each(cases)('case', (value) => {});", true],
    ["test.each(cases).skipIf(condition)('case', (value) => {});", true],
    ["test.runIf(condition).each(cases).only('case', (value) => {});", true],
  ] as const)('should recognize the test and its parameters in %s', (source, parameterized) => {
    // Arrange
    const root = j(source);
    const call = root
      .find(j.CallExpression)
      .paths()
      .find(({ node }) => j.StringLiteral.check(node.arguments[0]) && node.arguments[0].value === 'case')!;

    // Act
    const result = testCallee(j, call, call.node.callee);

    // Assert
    expect(result).toEqual({ parameterized });
  });

  it.each([
    "spec('case', () => {});",
    "import { describe as test } from 'vitest'; test('case', () => {});",
    "import { test } from 'another-module'; test('case', () => {});",
    "import test from 'vitest'; test('case', () => {});",
    "import * as runner from 'vitest'; runner.test('case', () => {});",
    "import type { test } from 'vitest'; test('case', () => {});",
    "import { type test } from 'vitest'; test('case', () => {});",
    "function f(test) { test('case', () => {}); }",
    "import { test } from 'vitest'; { const test = local; test('case', () => {}); }",
    "test['only']('case', () => {});",
    "test['each'](cases)('case', () => {});",
    "test.extend(context)('case', () => {});",
    "factory()('case', () => {});",
    "(() => {})('case', () => {});",
    "other.each(cases)('case', () => {});",
  ])('should reject an unsupported test callee in %s', (source) => {
    // Arrange
    const root = j(source);
    const call = root
      .find(j.CallExpression)
      .paths()
      .find(({ node }) => j.StringLiteral.check(node.arguments[0]) && node.arguments[0].value === 'case')!;

    // Act
    const result = testCallee(j, call, call.node.callee);

    // Assert
    expect(result).toBeUndefined();
  });
});
