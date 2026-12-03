import * as fc from 'fast-check';
const result = 1;
fc.check(prop).then((result) => {
  log({ result });
});
