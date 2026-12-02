import * as fc from 'fast-check';
fc.assert(fc.property(fc.nat(), Boolean), {
  plugins: [fc.beforeEach(() => {
    log({ previous: 1 }, object.arguments);
    const nested = (previous) => previous;
  })]
});
