import * as fc from 'fast-check';

const property = fc.asyncProperty(fc.integer(), async (value) => Number.isInteger(value));
// The time limit is computed when the options are built. The reporter stays as written until it is reviewed.
await fc.assert(property, {
  interruptAfterTimeLimit: limits.interrupt(),
  markInterruptAsFailure: true,
  reporter: (details) => console.log(details.failed),
});
await fc.assert(property, { plugins: [fc.timeout(100)] });
