import * as fc from 'fast-check';

describe('the name of the suite', () => {
  fit('the name of the test', async () => {
    await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
  }, 10_000);
});
