import { describe, expect, it } from 'vitest';
import jscodeshift from 'jscodeshift';
import defaultImport from '../src/transforms/v5/defaultImport.js';

const api = { j: jscodeshift, jscodeshift, report() {}, stats() {} };

describe('line endings', () => {
  it.each(['\n', '\r\n'])('keeps the input line ending %j when writing an edit', (eol) => {
    const source = ["import fc from 'fast-check';", '', 'fc.integer();', ''].join(eol);
    expect(defaultImport({ path: 'example.ts', source }, api)).toBe(source.replace('import fc', 'import * as fc'));
  });
});
