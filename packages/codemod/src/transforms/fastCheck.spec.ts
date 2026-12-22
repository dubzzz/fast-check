import { j, findCall } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import {
  namedFastCheckExport,
  namedFastCheckExportOrRequire,
  constantInputNamedFactory,
  isFastCheckNamespace,
  isNamedFastCheckMember,
} from './fastCheck.js';

describe('namedFastCheckExport', () => {
  it.each([
    { source: "import fc from 'fast-check'; fc.check();", expected: 'check' },
    { source: "import fc from 'fast-check'; fc['check']();", expected: undefined },
    { source: "import * as ns from 'fast-check'; ns.assert();", expected: 'assert' },
    { source: "import { sample as draw } from 'fast-check'; draw();", expected: 'sample' },
    { source: "import { fc } from '@fast-check/vitest'; fc.check();", expected: 'check' },
    { source: "import { fc as ns } from '@fast-check/jest'; ns.assert();", expected: 'assert' },
    { source: "import { test } from '@fast-check/vitest'; test();", expected: undefined },
    { source: "import { type check } from 'fast-check'; check();", expected: undefined },
    { source: "import type { check } from 'fast-check'; check();", expected: undefined },
    { source: "import type * as types from 'fast-check'; types.check();", expected: undefined },
    { source: "import { sample } from 'another-module'; sample();", expected: undefined },
    { source: "import { sample } from 'fast-check'; { const sample = other; sample(); }", expected: undefined },
    { source: "import { sample } from 'fast-check'; { const sample = other; } sample();", expected: 'sample' },
    { source: "import fc from 'fast-check'; function f(fc) { fc.check(); }", expected: undefined },
    { source: 'check();', expected: undefined },
  ] as const)('should resolve the fast-check export named in $source', ({ source, expected }) => {
    // Arrange
    const call = findCall(j(source));

    // Act
    const name = namedFastCheckExport(j, call, call.node.callee);

    // Assert
    expect(name).toBe(expected);
  });

  it('should leave CommonJS support to callers that opt in', () => {
    // Arrange
    const call = j("const fc = require('fast-check'); fc.check();")
      .find(j.CallExpression, { callee: { type: 'MemberExpression' } })
      .paths()[0];

    // Act
    const name = namedFastCheckExport(j, call, call.node.callee);

    // Assert
    expect(name).toBeUndefined();
  });
});

describe('namedFastCheckExportOrRequire', () => {
  it.each([
    { source: "import fc from 'fast-check'; fc.check();", expected: 'check' },
    { source: "import fc from 'fast-check'; fc['check']();", expected: undefined },
    { source: "const fc = require('fast-check'); fc.check();", expected: 'check' },
    { source: "const fc = require('fast-check'); fc['check']();", expected: undefined },
    { source: "let fc = require('fast-check'); fc.check();", expected: undefined },
    { source: "const fc = require('another-module'); fc.check();", expected: undefined },
    { source: "function f(require) { const fc = require('fast-check'); fc.check(); }", expected: undefined },
    { source: "const fc = require('fast-check'); function f(fc) { fc.check(); }", expected: undefined },
    { source: "const fc = require('fast-check', options); fc.check();", expected: undefined },
  ] as const)('should resolve the fast-check export named in $source, imported or required', ({ source, expected }) => {
    // Arrange
    const call = j(source)
      .find(j.CallExpression, { callee: { type: 'MemberExpression' } })
      .paths()[0];

    // Act
    const name = namedFastCheckExportOrRequire(j, call, call.node.callee);

    // Assert
    expect(name).toBe(expected);
  });
});

describe('constantInputNamedFactory', () => {
  it.each([
    { source: 'use(fc.property());', expected: 'property' },
    { source: "use(fc['property']());", expected: undefined },
    { source: 'const input = fc.property(); use(input);', expected: 'property' },
    { source: 'let input = fc.property(); use(input);', expected: undefined },
    { source: 'var input = fc.property(); use(input);', expected: undefined },
    { source: 'const { input } = fc.property(); use(input);', expected: undefined },
    { source: 'const [input] = fc.property(); use(input);', expected: undefined },
    { source: 'const input = fc.property(); function f(input) { use(input); }', expected: undefined },
    { source: 'use(unknown);', expected: undefined },
  ] as const)('should resolve the fast-check export named as input factory in $source', ({ source, expected }) => {
    // Arrange
    const root = j(`import * as fc from 'fast-check'; ${source}`);
    const input = findCall(root, 'use').get('arguments', 0);

    // Act
    const name = constantInputNamedFactory(j, input);

    // Assert
    expect(name).toBe(expected);
  });
});

describe('isFastCheckNamespace', () => {
  it.each([
    { declaration: "import fc from 'fast-check';", expected: true },
    { declaration: "import * as fc from 'fast-check';", expected: true },
    { declaration: "import { property as fc } from 'fast-check';", expected: false },
    { declaration: "import type * as fc from 'fast-check';", expected: false },
    { declaration: "import fc from 'other';", expected: false },
    { declaration: "import { fc } from '@fast-check/ava';", expected: true },
    { declaration: "import { fc } from '@fast-check/jest';", expected: true },
    { declaration: "import { fc } from '@fast-check/jest/worker';", expected: true },
    { declaration: "import { fc } from '@fast-check/vitest';", expected: true },
    { declaration: "import { type fc } from '@fast-check/vitest';", expected: false },
    { declaration: "import { test as fc } from '@fast-check/vitest';", expected: false },
    { declaration: "import * as fc from '@fast-check/vitest';", expected: false },
    { declaration: "import { fc } from 'other';", expected: false },
  ] as const)('should identify namespace imports in $declaration', ({ declaration, expected }) => {
    // Arrange
    const call = findCall(j(`${declaration} use(fc);`), 'use');

    // Act
    const namespace = isFastCheckNamespace(j, call, call.node.arguments[0]);

    // Assert
    expect(namespace).toBe(expected);
  });
});

describe('isNamedFastCheckMember', () => {
  it.each([
    { expression: 'fc.property', member: 'property', expected: true },
    { expression: "fc['property']", member: 'property', expected: false },
    { expression: 'fc.property', member: 'assert', expected: false },
    { expression: 'fc.property', member: undefined, expected: true },
    { expression: 'other.property', member: 'property', expected: false },
  ] as const)(
    'should tell whether $expression is the fast-check member $member written with a dot',
    ({ expression, member, expected }) => {
      // Arrange
      const call = findCall(j(`import * as fc from 'fast-check'; use(${expression});`), 'use');

      // Act
      const matched = isNamedFastCheckMember(j, call, call.node.arguments[0], member);

      // Assert
      expect(matched).toBe(expected);
    },
  );
});
