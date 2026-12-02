import { j } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import { testCallee } from './testCalls.js';

describe('testCallee', () => {
  it.each([
    { source: "it('case', () => {});", parameterized: false },
    { source: "test('case', () => {});", parameterized: false },
    { source: "import { it as spec } from 'vitest'; spec('case', () => {});", parameterized: false },
    { source: "import { test as spec } from '@jest/globals'; spec('case', () => {});", parameterized: false },
    { source: "import { test as spec } from 'node:test'; spec('case', () => {});", parameterized: false },
    { source: "test.only('case', () => {});", parameterized: false },
    { source: "test.skipIf(condition)('case', () => {});", parameterized: false },
    { source: "test.runIf(condition).only('case', () => {});", parameterized: false },
    { source: "test.each(cases)('case', () => {});", parameterized: true },
    { source: "test.each`value\n${1}`('case', () => {});", parameterized: true },
    { source: "test.concurrent.only.each(cases)('case', () => {});", parameterized: true },
    { source: "test.each(cases).skipIf(condition)('case', () => {});", parameterized: true },
    { source: "test.runIf(condition).each(cases).only('case', () => {});", parameterized: true },
  ] as const)('should recognize the test and its parameters in $source', ({ source, parameterized }) => {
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
