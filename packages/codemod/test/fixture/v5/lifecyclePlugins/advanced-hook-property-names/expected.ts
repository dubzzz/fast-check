import * as fc from 'fast-check';
fc.assert(fc.property(fc.nat(), Boolean), {
  plugins: [fc.beforeEach(() => {
    log({ previous: 1, arguments: 2 }, object.arguments);
    const nested = (previous) => previous;
    // A nested function has its own receiver and arguments.
    const own = function () {
      use(this, arguments);
    };
  })]
});
