import * as fc from 'fast-check';

Deno.test('the name of the test', (t) => {
  fc.assert(fc.property(fc.nat(), (n) => true));
});
