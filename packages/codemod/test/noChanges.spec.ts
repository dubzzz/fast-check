import { describe, expect, it } from 'vitest';
import jscodeshift from 'jscodeshift';
import randomTypeFactory from '../src/transforms/v5/randomTypeFactory.js';
import statistics from '../src/transforms/v5/statistics.js';
import sample from '../src/transforms/v5/sample.js';

const api = { j: jscodeshift, jscodeshift, report() {}, stats() {} };

describe('transforms with no edits', () => {
  it.each(Object.entries({ randomTypeFactory, sample, statistics }))(
    'preserves unrelated source in %s',
    (_, transform) => {
      const source = ['const f = () =>', '  ({', '    a: 1,', '    b: 2, // keep here', '  }) as const;', ''].join(
        '\n',
      );
      expect(transform({ path: 'example.ts', source }, api)).toBe(source);
    },
  );

  it('keeps an already migrated sample call and unrelated formatting', () => {
    const source = [
      "import * as fc from 'fast-check';",
      'await fc.sample(fc.integer(), { numRuns: 10 });',
      'const f = () => ({ a: 1 }) as const;',
      '',
    ].join('\n');
    expect(sample({ path: 'example.ts', source }, api)).toBe(source);
  });
});
