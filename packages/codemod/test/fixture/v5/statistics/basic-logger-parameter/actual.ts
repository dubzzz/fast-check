import * as fc from 'fast-check';
async function draw(logger) {
  fc.statistics(arb, String, { logger });
}
const drawArrow = async (logger) => {
  fc.statistics(arb, String, { logger });
};
const drawExpression = async function (logger) {
  fc.statistics(arb, String, { logger });
};
class Drawer {
  async draw(logger) {
    fc.statistics(arb, String, { logger });
  }
}
