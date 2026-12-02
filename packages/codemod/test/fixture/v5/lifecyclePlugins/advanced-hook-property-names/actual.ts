import * as fc from 'fast-check';
fc.assert(
  fc.property(fc.nat(), Boolean).beforeEach((previous) => {
    log({ previous: 1 }, object.arguments);
    const nested = (previous) => previous;
    previous();
  }),
);
