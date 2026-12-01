import { congruential32 } from 'pure-rand/generator/congruential32';
import * as fc from 'fast-check';

fc.configureGlobal({ randomType: congruential32 });

function draw(rng: fc.Random) {
  return rng.nextInt(0, 1) === 1;
}

const arb = fc.object({ stringUnit: 'binary' });

test('migrates to v5', async () => {
  await fc.assert(
    fc.asyncProperty(arb, () => true),
    {
      plugins: [fc.beforeEach(() => {}), fc.timeout(500)]
    },
  );

  const checked = fc.asyncProperty(fc.integer(), (n) => n === n);
  let details!: fc.RunDetails<ReturnType<typeof checked.generate>['value']>;
  await fc.assert(checked, {
    noDefaultPlugins: true,
    plugins: [() => ({ onAllRunsComplete(result) { details = result; } })],
  });
  if (details.failed) console.log(details.counterexample);

  await fc.sample(
    fc.asyncProperty(fc.integer(), (n) => n === n),
    {
      numRuns: 5,
      noPredicateExecution: true
    },
  );
  fc.logStatistics(
    await fc.statistics(fc.asyncProperty(fc.integer(), (n) => n === n), n => String(n), {
      noPredicateExecution: true
    })
  );
});
