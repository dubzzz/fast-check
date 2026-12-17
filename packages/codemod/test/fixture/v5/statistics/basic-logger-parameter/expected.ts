import * as fc from 'fast-check';
async function draw(logger) {
  fc.logStatistics(await fc.statistics(arb, String), logger);
}
