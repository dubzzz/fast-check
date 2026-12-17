import * as fc from 'fast-check';
async function draw(logger) {
  fc.statistics(arb, String, { logger });
}
