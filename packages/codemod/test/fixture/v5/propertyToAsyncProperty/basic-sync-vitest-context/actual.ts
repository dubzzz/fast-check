import * as fc from 'fast-check';
import { test } from 'vitest';

test('the name of the test', ({ expect }) => {
  fc.assert(fc.property(fc.nat(), (n) => expect(n).toBeGreaterThanOrEqual(0)));
});
