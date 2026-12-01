import { property as asyncProp, assert, integer } from 'fast-check';

test('sync property', async () => {
  await assert(asyncProp(integer(), () => true));
});

test('async property', async () => {
  await assert(asyncProp(integer(), async () => true));
});
