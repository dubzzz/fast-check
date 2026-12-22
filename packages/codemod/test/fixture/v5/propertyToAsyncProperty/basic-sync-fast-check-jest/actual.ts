import { fc, it } from '@fast-check/jest';

it('the name of the test', () => {
  fc.assert(fc.property(fc.nat(), (n) => true));
});
