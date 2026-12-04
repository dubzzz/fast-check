import * as fc from 'fast-check';

// A conditional call can skip the earlier hook at runtime.
fc.assert(
  fc.property(fc.integer(), Number.isInteger).beforeEach((previous) => {
    if (enabled) previous();
  }),
);

// The body declares previous again, so its uses cannot be told apart from the previous hook.
fc.assert(
  fc.property(fc.integer(), Number.isInteger).beforeEach(function (previous) {
    var previous;
    previous();
  }),
);
