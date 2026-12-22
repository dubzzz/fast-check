import { fc, it } from '@fast-check/jest';

it('the name of the test', async () => {
  await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
});
