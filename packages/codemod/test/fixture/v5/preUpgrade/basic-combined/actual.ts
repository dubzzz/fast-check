import fc from 'fast-check';

fc.configureGlobal({ randomType: 'congruential' });

function draw(rng: fc.Random) {
  return rng.nextBoolean();
}

const arb = fc.object({ withUnicodeString: true });

test('migrates to v5', () => {
  fc.assert(
    fc.property(arb, () => true).beforeEach(() => {}),
    { timeout: 500 },
  );

  const checked = fc.property(fc.integer(), (n) => n === n);
  const details = fc.check(checked);
  if (details.failed) console.log(details.counterexample);

  fc.sample(
    fc.property(fc.integer(), (n) => n === n),
    5,
  );
  fc.statistics(
    fc.property(fc.integer(), (n) => n === n),
    ([n]) => String(n),
  );
});
