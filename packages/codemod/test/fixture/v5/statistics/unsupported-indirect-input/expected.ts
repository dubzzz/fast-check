import * as fc from 'fast-check';

// Whatever its name, an input that fast-check does not build in this file may be a property, so its classifier and
// predicate need review.
fc.logStatistics(await fc.statistics(userArb, classify));

// As this parameter, which receives a property below.
async function printStatistics(arb) {
  fc.logStatistics(await fc.statistics(arb, String));
}
await printStatistics(fc.property(fc.nat(), () => false));
