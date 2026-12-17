import { makeApi } from './__test-helpers__/ast.js';
import { describe, expect, it } from 'vitest';
import { parseFile } from './transformFile.js';

describe('parseFile', () => {
  it.each([
    { path: 'example.ts', source: 'const n = <number>value;', typescript: true },
    { path: 'example.cts', source: 'const n = <number>value;', typescript: true },
    { path: 'example.mts', source: 'const n = <number>value;', typescript: true },
    { path: 'example.tsx', source: 'const el: Element = <div />;', typescript: true },
    { path: 'example.jsx', source: 'const el = <div />;', typescript: false },
    { path: 'example.mjs', source: 'export const el = <div />;', typescript: false },
  ] as const)('should use the correct parser and output language for $path', ({ path, source, typescript }) => {
    // Arrange
    const api = makeApi();

    // Act
    const file = parseFile({ path, source }, api);

    // Assert
    expect(file.typescript).toBe(typescript);
    expect(file.print(true)).toBe(source);
  });

  it('should report original coordinates', () => {
    // Arrange
    const source = 'const first = 1;\r\n  run(first);\r\n';
    const api = makeApi();
    const { j, root, report } = parseFile({ path: 'test.js', source }, api);
    const call = root.find(j.CallExpression).nodes()[0];

    // Act
    report(call, 'Review this call.');

    // Assert
    expect(api.report).toHaveBeenCalledWith('warning (2:3): Review this call.'); // Reported for line: 2, column: 3
  });

  it('should preserve the original bytes when an edit is skipped', () => {
    // Arrange
    const source = 'first();\nsecond();\n';
    const api = makeApi();
    const { j, root, print } = parseFile({ path: 'test.js', source }, api);
    root.find(j.Identifier, { name: 'first' }).get().replace(j.identifier('renamed'));

    // Act
    const printed = print(false);

    // Assert
    expect(printed).toBe(source);
  });
});
