import { expectTypeOf } from 'vitest';
import { test, fc } from '@fast-check/vitest';

import type { RandomDrawable } from 'vitest';

// Tuple notation
test.prop([fc.string(), fc.string(), fc.string()])('should detect the substring', (a, b, c) => {
  return (a + b + c).includes(b);
});

// Record notation
test.prop({ a: fc.string(), b: fc.string(), c: fc.string() })('should detect the substring', ({ a, b, c }) => {
  return (a + b + c).includes(b);
});

// With advanced options
test.prop([fc.nat(), fc.nat()], { seed: 4242 })('should replay the test for the seed 4242', (a, b) => {
  return a + b === b + a;
});

// Nested test options
test.skip.prop([fc.string()])('should be skipped', (text) => {
  return text.length === text.length;
});

// Drawable with random.draw of Vitest (since vitest@5.2.0)
// We mirror the signature of `random.draw` so that the check also runs against versions of Vitest not offering it
declare function draw<T>(label: string, source: RandomDrawable<T>[keyof RandomDrawable<T>]): T;
expectTypeOf(draw('values', fc.array(fc.nat()))).toEqualTypeOf<number[]>();
expectTypeOf(draw('record', fc.record({ a: fc.string(), b: fc.boolean() }))).toEqualTypeOf<{ a: string; b: boolean }>();
