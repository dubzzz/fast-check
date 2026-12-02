import jscodeshift from 'jscodeshift';
import { describe, expect, it } from 'vitest';
import { importedName, importedNameOrRequire } from './fastCheck.js';

const j = jscodeshift.withParser('ts');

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
    const call = j(source).find(j.CallExpression).paths()[0];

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
