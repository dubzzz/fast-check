import { fc, test } from '@fast-check/vitest';

test('the name of the test', () => {
  fc.assert(fc.property(fc.nat(), (n) => true));
});
