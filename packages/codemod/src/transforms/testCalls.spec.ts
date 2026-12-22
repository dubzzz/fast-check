import { j, findCall } from './__test-helpers__/ast.js';
import type { ASTPath } from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { runnerAwaitsCallback } from './testCalls.js';

// The callback under test is the function that calls run().
function findCallback(source: string): ASTPath {
  let callback: ASTPath = findCall(j(source), 'run');
  while (!j.Function.check(callback.node)) {
    callback = callback.parent;
  }
  return callback;
}

describe('runnerAwaitsCallback', () => {
  it.each([
    // Globals of Jest, Vitest, Mocha, Jasmine and Bun
    "it('case', () => run());",
    "test('case', () => run());",
    "specify('case', () => run());",
    "fit('case', () => run());",
    "xit('case', () => run());",
    "xtest('case', () => run());",
    "xspecify('case', () => run());",
    "it('case', function () { run(); });",
    "it('case', () => run(), 1000);",
    "it('case', function (this: Mocha.Context) { this.timeout(1000); run(); });",
    // Imports
    "import { it as spec } from 'vitest'; spec('case', () => run());",
    "import { test as spec } from '@jest/globals'; spec('case', () => run());",
    "import { xtest } from '@jest/globals'; xtest('case', () => run());",
    "import { it } from 'mocha'; it('case', () => run());",
    "import { specify } from 'mocha'; specify('case', function () { run(); });",
    "import test from 'ava'; test('case', () => run());",
    "import { test as spec } from 'node:test'; spec('case', () => run());",
    "import test from 'node:test'; test('case', () => run());",
    "import { default as spec } from 'node:test'; spec('case', () => run());",
    "import { test } from 'bun:test'; test('case', () => run());",
    "import { xit } from 'bun:test'; xit('case', () => run());",
    "import { it } from '@std/testing/bdd'; it('case', () => run());",
    "import { test } from 'jsr:@std/testing@^1.0.0/bdd'; test('case', () => run());",
    "import { it } from '@fast-check/vitest'; it('case', () => run());",
    "import { it } from '@fast-check/jest'; it('case', () => run());",
    "import { test } from '@fast-check/ava'; test('case', () => run());",
    "Deno.test('case', () => run());",
    // Modifiers
    "test.only('case', () => run());",
    "Deno.test.ignore('case', () => run());",
    "test.skipIf(condition)('case', () => run());",
    "test.runIf(condition).only('case', () => run());",
    "test.if(condition)('case', () => run());",
    "test.todoIf(condition).failingIf(other)('case', () => run());",
  ])('should accept a callback without parameters in %s', (source) => {
    // Arrange
    const callback = findCallback(source);

    // Act
    const result = runnerAwaitsCallback(j, callback);

    // Assert
    expect(result).toBe(true);
  });

  it.each([
    "test.each(cases)('case', (value) => run(value));",
    "test.each`value\n${1}`('case', ({ value }) => run(value));",
    "test.concurrent.only.each(cases)('case', (a, b) => run(a, b));",
    "test.each(cases).skipIf(condition)('case', (value) => run(value));",
    "test.runIf(condition).each(cases).only('case', (value) => run(value));",
    "test.for(cases)('case', (value, context) => run(value, context));",
  ])('should accept the parameters of a parameterized test in %s', (source) => {
    // Arrange
    const callback = findCallback(source);

    // Act
    const result = runnerAwaitsCallback(j, callback);

    // Assert
    expect(result).toBe(true);
  });

  it.each([
    "import { test } from 'vitest'; test('case', (context) => run(context));",
    "import { test } from 'vitest'; test('case', ({ expect }) => run(expect));",
    "import test from 'node:test'; test('case', (t) => run(t));",
    "import test from 'ava'; test('case', (t) => run(t));",
    "import { it } from '@std/testing/bdd'; it('case', function (t) { run(t); });",
    "import { test } from '@fast-check/vitest'; test('case', ({ expect }) => run(expect));",
    "import { test } from '@fast-check/ava'; test('case', (t) => run(t));",
    "Deno.test('case', (t) => run(t));",
  ])('should accept the test context parameter in %s', (source) => {
    // Arrange
    const callback = findCallback(source);

    // Act
    const result = runnerAwaitsCallback(j, callback);

    // Assert
    expect(result).toBe(true);
  });

  it.each([
    "import { test } from 'vitest'; test('case', { timeout: 1000 }, () => run());",
    "import test from 'node:test'; test('case', { skip: false }, (t) => run(t));",
    "import { test } from 'node:test'; test({ skip: false }, () => run());",
    "import { test } from 'bun:test'; test('case', { retry: 3 }, () => run());",
    "import { it } from '@std/testing/bdd'; it('case', { sanitizeOps: false }, () => run());",
    "import { test } from '@fast-check/vitest'; test('case', { timeout: 1000 }, () => run());",
    "Deno.test('case', { permissions: { read: true } }, () => run());",
  ])('should accept a callback after options in %s', (source) => {
    // Arrange
    const callback = findCallback(source);

    // Act
    const result = runnerAwaitsCallback(j, callback);

    // Assert
    expect(result).toBe(true);
  });

  it.each([
    "spec('case', () => run());",
    'use(() => run());',
    "(() => run())('case');",
    "import { describe as test } from 'vitest'; test('case', () => run());",
    "import { test } from 'another-module'; test('case', () => run());",
    "import { it } from '@std/testing/mock'; it('case', () => run());",
    "import { fit } from 'vitest'; fit('case', () => run());",
    "import test from 'vitest'; test('case', () => run());",
    "import * as runner from 'vitest'; runner.test('case', () => run());",
    "import type { test } from 'vitest'; test('case', () => run());",
    "import { type test } from 'vitest'; test('case', () => run());",
    "function f(test) { test('case', () => run()); }",
    "import { test } from 'vitest'; { const test = local; test('case', () => run()); }",
    "function f(Deno) { Deno.test('case', () => run()); }",
    "other.test('case', () => run());",
    "Deno['test']('case', () => run());",
    "test['only']('case', () => run());",
    "test['each'](cases)('case', (value) => run(value));",
    "test.extend(context)('case', () => run());",
    "factory()('case', () => run());",
    "other.each(cases)('case', (value) => run(value));",
  ])('should reject a callback passed to something else than a known test in %s', (source) => {
    // Arrange
    const callback = findCallback(source);

    // Act
    const result = runnerAwaitsCallback(j, callback);

    // Assert
    expect(result).toBe(false);
  });

  it.each([
    "test(() => run(), 'case');",
    'test(() => run());',
    "test('case', { timeout: 1000 }, () => run());",
    "import { test } from '@jest/globals'; test('case', { timeout: 1000 }, () => run());",
    "import { it } from 'mocha'; it('case', { timeout: 1000 }, () => run());",
    "import test from 'ava'; test('case', { timeout: 1000 }, () => run());",
    "import { test } from 'vitest'; test('case', options, () => run(), extra);",
    "function callback() { run(); } test('case', callback);",
    "Deno.test({ name: 'case', fn() { run(); } });",
  ])('should reject a callback the runner does not take there in %s', (source) => {
    // Arrange
    const callback = findCallback(source);

    // Act
    const result = runnerAwaitsCallback(j, callback);

    // Assert
    expect(result).toBe(false);
  });

  it.each([
    "test('case', (done) => run(done));",
    "test.skipIf(condition)('case', (done) => run(done));",
    "import { it } from 'mocha'; it('case', function (done) { run(done); });",
    "import { test } from '@jest/globals'; test('case', (done) => run(done));",
    "import { test } from '@fast-check/jest'; test('case', (done) => run(done));",
    "import { test } from 'bun:test'; test('case', (done) => run(done));",
    "import test from 'node:test'; test('case', (t, done) => run(t, done));",
    "Deno.test('case', (t, extra) => run(t, extra));",
  ])('should reject a callback that declares a done parameter or more in %s', (source) => {
    // Arrange
    const callback = findCallback(source);

    // Act
    const result = runnerAwaitsCallback(j, callback);

    // Assert
    expect(result).toBe(false);
  });
});
