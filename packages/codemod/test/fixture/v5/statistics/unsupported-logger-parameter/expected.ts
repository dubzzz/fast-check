import * as fc from 'fast-check';
async function draw(logger) {
  await fc.statistics(arb, String, { logger });
}
