import * as fc from 'fast-check';

Deno.test('the name of the test', async t => {
  await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
});
