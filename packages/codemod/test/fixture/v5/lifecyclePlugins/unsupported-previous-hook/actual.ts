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

// A decorator of a parameter reads previous, where its uses cannot be followed.
fc.assert(
  fc.property(fc.integer(), Number.isInteger).beforeEach((previous) => {
    class Setup {
      run(@register(previous) value: unknown) {}
    }
    use(Setup);
    previous();
  }),
);

// A computed member of a decorator of a parameter reads previous too.
fc.assert(
  fc.property(fc.integer(), Number.isInteger).beforeEach((previous) => {
    class Setup {
      run(@register(options[previous]) value: unknown) {}
    }
    use(Setup);
    previous();
  }),
);
