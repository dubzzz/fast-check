import * as fc from 'fast-check';

const property = fc.property(fc.integer(), Number.isInteger);
// v5 calls the completion hook with another receiver.
await fc.assert(property, {
  reporter: function (details) {
    this.log(details.failed);
  },
});
