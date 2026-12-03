import * as fc from 'fast-check';
async function drawWithDefault(logger = print) {
  await fc.statistics(arb, String, { logger });
}
async function drawFromOptions({ logger }) {
  await fc.statistics(arb, String, { logger });
}
async function drawFromRest(...logger) {
  await fc.statistics(arb, String, { logger });
}
