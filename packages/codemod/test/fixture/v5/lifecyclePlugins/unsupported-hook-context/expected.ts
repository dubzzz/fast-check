import * as fc from 'fast-check';

// The plugin hook is called with another receiver.
fc.assert(
  fc.property(fc.integer(), Number.isInteger).beforeEach(function () {
    this.reset();
  }),
);
// The plugin hook is called without the arguments of the v4 hook.
fc.assert(
  fc.property(fc.integer(), Number.isInteger).afterEach(function () {
    console.log(arguments.length);
  }),
);
