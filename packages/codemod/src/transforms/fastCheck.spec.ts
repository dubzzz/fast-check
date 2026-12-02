import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import {
  importedName,
  importedNameOrRequire,
  constantInputFactoryName,
  initialInputFactoryName,
  isFastCheckNamespace,
  isFastCheckMember,
} from './fastCheck.js';

describe('importedName', () => {
  it.each([
    ["import fc from 'fast-check'; fc.check();", 'check'],
    ["import * as ns from 'fast-check'; ns.assert();", 'assert'],
    ["import { sample as draw } from 'fast-check'; draw();", 'sample'],
    ["import fc from 'fast-check'; fc['check']();", undefined],
    ["import { type check } from 'fast-check'; check();", undefined],
    ["import type { check } from 'fast-check'; check();", undefined],
    ["import type * as types from 'fast-check'; types.check();", undefined],
    ["import { sample } from 'another-module'; sample();", undefined],
    ["import { sample } from 'fast-check'; { const sample = other; sample(); }", undefined],
    ["import { sample } from 'fast-check'; { const sample = other; } sample();", 'sample'],
    ["import fc from 'fast-check'; function f(fc) { fc.check(); }", undefined],
    ['check();', undefined],
  ] as const)('should resolve the fast-check export in %s', (source, expected) => {
    // Arrange
    const call = findCall(j(source));

    // Act
    const name = importedName(j, call, call.node.callee);

    // Assert
    expect(name).toBe(expected);
  });

  it('should leave CommonJS support to callers that opt in', () => {
    // Arrange
    const call = j("const fc = require('fast-check'); fc.check();")
      .find(j.CallExpression, { callee: { type: 'MemberExpression' } })
      .paths()[0];

    // Act
    const name = importedName(j, call, call.node.callee);

    // Assert
    expect(name).toBeUndefined();
  });
});

describe('importedNameOrRequire', () => {
  it.each([
    ["import fc from 'fast-check'; fc.check();", 'check'],
    ["const fc = require('fast-check'); fc.check();", 'check'],
    ["let fc = require('fast-check'); fc.check();", undefined],
    ["const fc = require('another-module'); fc.check();", undefined],
    ["function f(require) { const fc = require('fast-check'); fc.check(); }", undefined],
    ["const fc = require('fast-check'); function f(fc) { fc.check(); }", undefined],
    ["const fc = require('fast-check', options); fc.check();", undefined],
    ["const fc = require('fast-check'); fc['check']();", undefined],
  ] as const)('should resolve supported imports and requires in %s', (source, expected) => {
    // Arrange
    const call = j(source)
      .find(j.CallExpression, { callee: { type: 'MemberExpression' } })
      .paths()[0];

    // Act
    const name = importedNameOrRequire(j, call, call.node.callee);

    // Assert
    expect(name).toBe(expected);
  });
});

describe.each([
  ['constantInputFactoryName', constantInputFactoryName, undefined],
  ['initialInputFactoryName', initialInputFactoryName, 'property'],
] as const)('%s', (_name, factoryName, mutableExpected) => {
  it.each([
    ['use(fc.property());', 'property'],
    ['const input = fc.property(); use(input);', 'property'],
    ['let input = fc.property(); use(input);', mutableExpected],
    ['var input = fc.property(); use(input);', mutableExpected],
    ['const { input } = fc.property(); use(input);', undefined],
    ['const [input] = fc.sample(arb); use(input);', undefined],
    ['const input = fc.property(); function f(input) { use(input); }', undefined],
    ['use(unknown);', undefined],
  ] as const)('should resolve the input factory in %s', (source, expected) => {
    // Arrange
    const root = j(`import * as fc from 'fast-check'; ${source}`);
    const input = findCall(root, 'use').get('arguments', 0);

    // Act
    const name = factoryName(j, input);

    // Assert
    expect(name).toBe(expected);
  });
});

describe('isFastCheckNamespace', () => {
  it.each([
    ["import fc from 'fast-check';", true],
    ["import * as fc from 'fast-check';", true],
    ["import { property as fc } from 'fast-check';", false],
    ["import type * as fc from 'fast-check';", false],
    ["import fc from 'other';", false],
  ] as const)('should identify namespace imports in %s', (declaration, expected) => {
    // Arrange
    const call = findCall(j(`${declaration} use(fc);`), 'use');

    // Act
    const namespace = isFastCheckNamespace(j, call, call.node.arguments[0]);

    // Assert
    expect(namespace).toBe(expected);
  });
});

describe('isFastCheckMember', () => {
  it.each([
    ['fc.property', 'property', true],
    ['fc.property', 'assert', false],
    ['fc.property', undefined, true],
    ["fc['property']", 'property', false],
    ['other.property', 'property', false],
  ] as const)('should identify %s as member %s', (expression, member, expected) => {
    // Arrange
    const call = findCall(j(`import * as fc from 'fast-check'; use(${expression});`), 'use');

    // Act
    const matched = isFastCheckMember(j, call, call.node.arguments[0], member);

    // Assert
    expect(matched).toBe(expected);
  });
});
