import { fc } from '@fast-check/vitest';

function draw(rng: fc.Random) {
  return rng.nextBoolean();
}
