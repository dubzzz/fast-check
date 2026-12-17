import * as fc from 'fast-check';

// A decorator of a parameter names previous only as a property, not as the previous hook.
fc.assert(
  fc.property(fc.integer(), Number.isInteger).beforeEach((previous) => {
    class Setup {
      run(@register(options.previous) value: unknown) {}
    }
    use(Setup);
    previous();
  }),
);
