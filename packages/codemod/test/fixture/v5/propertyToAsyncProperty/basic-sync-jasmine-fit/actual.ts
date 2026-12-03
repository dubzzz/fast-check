import * as fc from 'fast-check';

describe('the name of the suite', () => {
  fit('the name of the test', () => {
    fc.assert(fc.property(fc.nat(), (n) => true));
  }, 10_000);
});
