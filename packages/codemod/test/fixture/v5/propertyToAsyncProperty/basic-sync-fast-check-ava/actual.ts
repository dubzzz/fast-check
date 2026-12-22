import test from 'ava';
import { fc } from '@fast-check/ava';

test('the name of the test', (t) => {
  fc.assert(fc.property(fc.nat(), (n) => true));
  t.pass();
});
