import * as fc from 'fast-check';

function run(property) {
  return fc.check(property);
}
