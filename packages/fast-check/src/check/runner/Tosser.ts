import { Random } from '../../random/generator/Random.js';
import type { Property } from '../property/types/Property.js';
import { Value } from '../arbitrary/definition/Value.js';
import type { JumpableRandomGenerator } from 'pure-rand/types/JumpableRandomGenerator';

/**
 * Extracting tossNext out of toss was dropping some bailout reasons on v8 side
 */
function tossNext<Ts>(
  generator: Pick<Property<Ts>, 'generate'>,
  rng: JumpableRandomGenerator,
  index: number,
): Value<Ts> {
  rng.jump();
  return generator.generate(new Random(rng), index);
}

export function* toss<Ts>(
  generator: Pick<Property<Ts>, 'generate'>,
  seed: number,
  random: (seed: number) => JumpableRandomGenerator,
  examples: readonly Ts[],
): IteratorObject<Value<Ts>> {
  for (let idx = 0; idx !== examples.length; ++idx) {
    yield new Value(examples[idx], undefined);
  }
  for (let idx = 0, rng = random(seed); ; ++idx) {
    yield tossNext(generator, rng, idx);
  }
}

function lazyGenerate<Ts>(
  generator: Pick<Property<Ts>, 'generate'>,
  rng: JumpableRandomGenerator,
  idx: number,
): () => Value<Ts> {
  return () => generator.generate(new Random(rng), idx);
}

export function* lazyToss<Ts>(
  generator: Pick<Property<Ts>, 'generate'>,
  seed: number,
  random: (seed: number) => JumpableRandomGenerator,
  examples: readonly Ts[],
): IteratorObject<() => Value<Ts>> {
  yield* examples.map((e) => () => new Value(e, undefined));
  let idx = 0;
  const rng = random(seed);
  for (;;) {
    rng.jump();
    yield lazyGenerate(generator, rng, idx++);
  }
}
