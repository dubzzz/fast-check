import { describe, it, expect } from 'vitest';
import { runInNewContext } from 'node:vm';
import { naiveIsEqual } from './StableArbitraryGeneratorCache.js';

describe('naiveIsEqual', () => {
  it.each([
    { v1: /a/, v2: /a/, expected: true },
    { v1: /a/, v2: /b/, expected: false },
    { v1: /a/, v2: /a/m, expected: false },
    { v1: /a/, v2: {}, expected: false },
    { v1: {}, v2: /a/, expected: false },
    { v1: [/a/, { maxLength: 5 }], v2: [/a/, { maxLength: 5 }], expected: true },
    { v1: [/a/, { maxLength: 5 }], v2: [/b/, { maxLength: 5 }], expected: false },
  ])('should compare regexes by source and flags: $v1 and $v2', ({ v1, v2, expected }) => {
    expect(naiveIsEqual(v1, v2)).toBe(expected);
  });

  it('should ignore the lastIndex of regexes', () => {
    const alreadyUsed = /a/g;
    alreadyUsed.test('a'); // lastIndex is now 1
    expect(naiveIsEqual(alreadyUsed, /a/g)).toBe(true);
  });

  it('should compare regexes coming from another realm by source and flags', () => {
    expect(naiveIsEqual(runInNewContext('/a/'), runInNewContext('/a/'))).toBe(true);
    expect(naiveIsEqual(runInNewContext('/a/'), runInNewContext('/b/'))).toBe(false);
    expect(naiveIsEqual(runInNewContext('/a/'), /a/)).toBe(true);
    expect(naiveIsEqual(runInNewContext('/a/'), /b/)).toBe(false);
  });
});
