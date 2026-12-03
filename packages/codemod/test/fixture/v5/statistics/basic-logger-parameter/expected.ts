import * as fc from 'fast-check';
async function draw(logger) {
  fc.logStatistics(await fc.statistics(arb, String), logger);
}
const drawArrow = async (logger) => {
  fc.logStatistics(await fc.statistics(arb, String), logger);
};
const drawExpression = async function (logger) {
  fc.logStatistics(await fc.statistics(arb, String), logger);
};
class Drawer {
  async draw(logger) {
    fc.logStatistics(await fc.statistics(arb, String), logger);
  }
}
