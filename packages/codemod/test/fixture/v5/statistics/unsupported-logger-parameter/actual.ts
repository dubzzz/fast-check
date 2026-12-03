import * as fc from 'fast-check';
async function drawWithDefault(logger = print) {
  fc.statistics(arb, String, { logger });
}
async function drawFromOptions({ logger }) {
  fc.statistics(arb, String, { logger });
}
async function drawFromRest(...logger) {
  fc.statistics(arb, String, { logger });
}
