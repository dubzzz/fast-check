import * as fc from 'fast-check';

// Whatever its name, an input that fast-check does not build in this file may be a property.
await fc.sample(userArb);

// As this parameter, which receives a property below.
async function sampleValues(arb) {
  return await fc.sample(arb);
}
await sampleValues(fc.property(fc.nat(), () => false));
