import test from 'ava';
import { fc } from '@fast-check/ava';

test('the name of the test', async t => {
  await fc.assert(fc.asyncProperty(fc.nat(), (n) => true));
  t.pass();
});
