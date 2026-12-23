---
sidebar_position: 6
slug: /guides/frameworks/effect/
sidebar_label: Effect
description: Test Effect schemas, services and time-based programs with fast-check, from codec round-trips to business invariants checked in virtual time.
---

# Testing Effect

Effect code is well suited to property-based testing. A program is a value: build one per generated input, provide test layers for its services, run it in virtual time with `TestClock` and assert on the outcome. Each run is isolated and deterministic, so fast-check can replay a failure and shrink it to a minimal counterexample. And because a `Schema` describes both your data and its encoding, it comes with properties of its own: whatever you encode decodes back, and whatever arrives is either accepted or rejected with a `SchemaError`.

:::info[Effect 4 and fast-check]
This page targets Effect 4 (`effect@4.2`) and fast-check 5. Since 4.0, Effect no longer depends on fast-check: `Schema`-derived generators and `@effect/vitest`'s `it.prop` run on its own, still unstable, `effect/Arbitrary` engine, whose arbitraries cannot be passed to fast-check. As [Effect's migration guide](https://github.com/Effect-TS/effect/blob/main/migration/schema.md#migrating-from-the-fast-check-bridge-to-native-arbitrary) recommends, install fast-check and import it directly; the recipes build their inputs with fast-check arbitraries. On Effect 3, see [Effect 3: arbitraries from schemas](#effect-3-arbitraries-from-schemas).
:::

## Why

Property-based testing pays off on Effect code bases because of bugs like these:

- **Lossy codecs** — a `Schema` transformation that does not give back what it encoded, for a few values only.
- **Exceptions escaping as defects** — a transformation that throws produces a defect instead of a `SchemaError`, and slips through your typed error handling.
- **Invariants broken by unusual sequences** — business rules that hold for the calls you thought of, but not for some combination of them.
- **Time-based logic** — retries, timeouts and schedules, too slow to test against many inputs unless time is virtual.

If all you need is values shaped by your schemas, Effect's own engine provides them in `@effect/vitest`. fast-check is the better fit when your test suite already relies on it, or when you need what only it offers, such as [model-based testing](/docs/guides/model-based-testing/) with `fc.commands` or [race condition detection](/docs/guides/race-conditions/) with `fc.scheduler`.

## Setup

```bash npm2yarn
npm install --save-dev fast-check vitest
```

## Recipes

### Encoding then decoding gives the value back

Lists often travel in query strings as comma-separated values. This codec decodes `'news,sport'` into `['news', 'sport']` and encodes it back:

```ts title="tags.ts"
import { Schema, SchemaGetter } from 'effect';

const Tag = Schema.String.check(Schema.isPattern(/^[^,]+$/));

export const TagsFromString = Schema.String.pipe(
  Schema.decodeTo(Schema.Array(Tag), {
    decode: SchemaGetter.transform((raw) => raw.split(',')),
    encode: SchemaGetter.transform((tags) => tags.join(',')),
  }),
);
```

The property generates the decoded side, any list of tags, and checks it survives the trip. Starting from the encoded side would not work in general: codecs are allowed to normalize their input.

```ts title="tags.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Schema } from 'effect';
import { TagsFromString } from './tags';

describe('TagsFromString', () => {
  it('should decode back any encoded list of tags', async () => {
    await fc.assert(
      fc.property(fc.array(fc.stringMatching(/^[^,]+$/)), (tags) => {
        // Arrange
        const encoded = Schema.encodeSync(TagsFromString)(tags);

        // Act
        const decoded = Schema.decodeSync(TagsFromString)(encoded);

        // Assert
        expect(decoded).toEqual(tags);
      }),
    );
  });
});
```

```txt
Error: Property failed after 4 tests
{ seed: 350169442, path: "3", endOnFailure: true }
Counterexample: [[]]
Shrunk 0 time(s)

Caused by: SchemaError: Expected a string matching the RegExp ^[^,]+$
  at [0]
```

An empty list encodes to `''`, which splits into `['']`: a single empty tag, rejected by `Tag`. Every request without tags fails validation. Effect's built-in `SchemaGetter.split` takes care of this very case; a hand-written split has to as well:

```diff
-    decode: SchemaGetter.transform((raw) => raw.split(',')),
+    decode: SchemaGetter.transform((raw) => (raw === '' ? [] : raw.split(','))),
```

### Decoding never crashes, whatever the input

Decoding is where untrusted data comes in, so feed it any string and only ask for a clean outcome: a value or a `SchemaError`. `Schema.decodeUnknownResult` returns one of them, and throws on anything else. This codec decodes the raw value of a `?q=` parameter:

```ts title="searchQuery.ts"
import { Schema, SchemaGetter } from 'effect';

export const SearchQuery = Schema.String.pipe(
  Schema.decodeTo(Schema.String, {
    decode: SchemaGetter.transform((raw) => decodeURIComponent(raw)),
    encode: SchemaGetter.transform((query) => encodeURIComponent(query)),
  }),
);
```

The property hands it any string:

```ts title="searchQuery.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Schema } from 'effect';
import { SearchQuery } from './searchQuery';

describe('SearchQuery', () => {
  it('should never crash, whatever the input', async () => {
    await fc.assert(
      fc.property(fc.string(), (raw) => {
        // Arrange
        const decode = Schema.decodeUnknownResult(SearchQuery);

        // Act / Assert
        expect(() => decode(raw)).not.toThrow();
      }),
    );
  });
});
```

fast-check reports `Counterexample: ["%"]`, on which `decode` throws `Result adapter can only return schema issues`. Indeed, `decodeURIComponent('%')` throws a `URIError`, and an exception thrown from a transformation becomes a defect rather than a `SchemaError`: it goes straight through `Effect.catchTag('SchemaError', ...)`, so someone searching for `100%` gets an internal error instead of a validation message. Decode with `SchemaGetter.transformEffect` instead, and turn the exception into a `SchemaIssue.InvalidValue` with `Effect.try`:

```ts title="searchQuery.ts"
import { Effect, Schema, SchemaGetter, SchemaIssue } from 'effect';

export const SearchQuery = Schema.String.pipe(
  Schema.decodeTo(Schema.String, {
    decode: SchemaGetter.transformEffect((raw) =>
      Effect.try({
        try: () => decodeURIComponent(raw),
        catch: () => new SchemaIssue.InvalidValue({ message: 'Malformed URI sequence' }),
      }),
    ),
    encode: SchemaGetter.transform((query) => encodeURIComponent(query)),
  }),
);
```

The encoder has the same weakness: `encodeURIComponent` throws on lone surrogates such as `'\ud800'`, which `fc.string()` does not generate. Give it the same treatment if the values you encode do not come from a decode.

### Money is never created nor destroyed

A transfer between two accounts, written against an `Accounts` service:

```ts title="transfer.ts"
import { Context, Data, Effect } from 'effect';

export class InsufficientFunds extends Data.TaggedError('InsufficientFunds') {}

export class Accounts extends Context.Service<
  Accounts,
  {
    readonly balance: (id: string) => Effect.Effect<number>;
    readonly setBalance: (id: string, amount: number) => Effect.Effect<void>;
  }
>()('app/Accounts') {}

export const transfer = Effect.fn('transfer')(function* (from: string, to: string, amount: number) {
  const accounts = yield* Accounts;
  const fromBalance = yield* accounts.balance(from);
  const toBalance = yield* accounts.balance(to);
  if (fromBalance < amount) {
    return yield* new InsufficientFunds();
  }
  yield* accounts.setBalance(from, fromBalance - amount);
  yield* accounts.setBalance(to, toBalance + amount);
});
```

The property generates initial balances and any sequence of transfers between three accounts, runs them against an in-memory layer created for each run, and checks the total amount of money. Rejected transfers are part of the scenario, so `InsufficientFunds` is caught.

```ts title="transfer.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Effect, Layer } from 'effect';
import { Accounts, transfer } from './transfer';

describe('transfer', () => {
  it('should never create nor destroy money', async () => {
    const accountId = fc.constantFrom('alice', 'bob', 'carol');
    const balancesArb = fc.record({ alice: fc.nat(), bob: fc.nat(), carol: fc.nat() });
    const transfersArb = fc.array(fc.record({ from: accountId, to: accountId, amount: fc.nat() }));
    await fc.assert(
      fc.property(balancesArb, transfersArb, async (balances, transfers) => {
        // Arrange
        const program = Effect.gen(function* () {
          for (const { from, to, amount } of transfers) {
            yield* transfer(from, to, amount).pipe(Effect.catchTag('InsufficientFunds', () => Effect.void));
          }
          const accounts = yield* Accounts;
          return yield* Effect.forEach(Object.keys(balances), accounts.balance);
        });

        // Act
        const finalBalances = await Effect.runPromise(program.pipe(Effect.provide(inMemoryAccounts(balances))));

        // Assert
        expect(sum(finalBalances)).toBe(sum(Object.values(balances)));
      }),
    );
  });
});

// Helpers

function inMemoryAccounts(initial: Record<string, number>) {
  const balances = new Map(Object.entries(initial));
  return Layer.succeed(Accounts, {
    balance: (id) => Effect.sync(() => balances.get(id) ?? 0),
    setBalance: (id, amount) => Effect.sync(() => void balances.set(id, amount)),
  });
}

function sum(values: ReadonlyArray<number>): number {
  return values.reduce((total, value) => total + value, 0);
}
```

```txt
Error: Property failed after 3 tests
{ seed: -1642172226, path: "2:3:0:0:4:0:0:0:1:1:0:0:…", endOnFailure: true }
Counterexample: [{"alice":1,"bob":0,"carol":0},[{"from":"alice","to":"alice","amount":1}]]
Shrunk 110 time(s)

Caused by: AssertionError: expected 2 to be 1 // Object.is equality
```

Alice sends 1 to herself and ends up with 2. Both balances are read upfront, so the credit overwrites the debit with a stale value. Read the destination once the source has been debited, or reject transfers to the same account:

```diff
   const fromBalance = yield* accounts.balance(from);
-  const toBalance = yield* accounts.balance(to);
   if (fromBalance < amount) {
     return yield* new InsufficientFunds();
   }
   yield* accounts.setBalance(from, fromBalance - amount);
+  const toBalance = yield* accounts.balance(to);
   yield* accounts.setBalance(to, toBalance + amount);
```

### Retries succeed whenever the API recovers in time

Calls to a flaky API are retried four times with an exponential backoff:

```ts title="latestRate.ts"
import { Context, Data, Effect, Schedule } from 'effect';

export class RatesUnavailable extends Data.TaggedError('RatesUnavailable') {}

export class RatesApi extends Context.Service<RatesApi, { readonly latest: Effect.Effect<number, RatesUnavailable> }>()(
  'app/RatesApi',
) {}

export const latestRate = Effect.gen(function* () {
  const api = yield* RatesApi;
  return yield* api.latest.pipe(Effect.retry({ schedule: Schedule.exponential('100 millis'), times: 4 }));
});
```

The property stubs the API so that it fails a generated number of times before answering. Each run forks the program, moves the `TestClock` an hour ahead and joins: the backoff delays elapse instantly, so the hundred runs take milliseconds instead of minutes.

```ts title="latestRate.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Effect, Exit, Fiber, Layer } from 'effect';
import { TestClock } from 'effect/testing';
import { RatesApi, RatesUnavailable, latestRate } from './latestRate';

describe('latestRate', () => {
  it('should succeed whenever the API recovers within 4 retries', async () => {
    await fc.assert(
      fc.property(fc.nat({ max: 10 }), async (failures) => {
        // Arrange
        const program = Effect.gen(function* () {
          const fiber = yield* Effect.forkChild(Effect.exit(latestRate));
          yield* TestClock.adjust('1 hour');
          return yield* Fiber.join(fiber);
        });

        // Act
        const exit = await Effect.runPromise(
          program.pipe(Effect.provide([ratesApiFailing(failures), TestClock.layer()])),
        );

        // Assert
        expect(Exit.isSuccess(exit)).toBe(failures <= 4);
      }),
    );
  });
});

// Helpers

function ratesApiFailing(failures: number) {
  let calls = 0;
  return Layer.succeed(RatesApi, {
    latest: Effect.suspend(() => {
      calls += 1;
      return calls <= failures ? Effect.fail(new RatesUnavailable()) : Effect.succeed(1.08);
    }),
  });
}
```

Only the first few failures make a difference, hence `max: 10`. The property passes and guards the policy: turn `times: 4` into `times: 3` and it fails with `Counterexample: [4]`, the exact boundary.

## Effect 3: arbitraries from schemas

Effect 3 still ships a fast-check bridge. `Arbitrary.make(schema)` derives an arbitrary that respects the schema's refinements, and the `arbitrary` annotation replaces generation where the default is not good enough, such as email addresses here:

```ts title="user.spec.ts"
import { describe, it, expect } from 'vitest';
import { Arbitrary, FastCheck as fc, Schema } from 'effect';

const Email = Schema.String.pipe(
  Schema.pattern(/^[^@\s]+@[^@\s]+$/),
  Schema.annotations({ arbitrary: () => (fc) => fc.emailAddress() }),
);

const User = Schema.Struct({ name: Schema.NonEmptyTrimmedString, email: Email, signedUpAt: Schema.Date });

describe('User', () => {
  it('should decode back any encoded user', async () => {
    await fc.assert(
      fc.property(Arbitrary.make(User), (user) => {
        // Arrange
        const encoded = Schema.encodeSync(User)(user);

        // Act
        const decoded = Schema.decodeUnknownSync(User)(encoded);

        // Assert
        expect(decoded).toEqual(user);
      }),
    );
  });
});
```

:::warning[Stick to the fast-check bundled with Effect 3]
`effect@3` depends on fast-check 3 and re-exports it as `FastCheck`: `Arbitrary.make`, as well as `it.prop` from `@effect/vitest` 0.x, build on it. Run their arbitraries with that same instance, so asynchronous predicates need `fc.asyncProperty`. Mixing them with fast-check 5 is not supported: simple schemas happen to work, but a fast-check 3 `fc.double()` run by fast-check 5 throws `mrng.nextArrayInt is not a function`.
:::

## Playground

This playground runs the recipe [Encoding then decoding gives the value back](#encoding-then-decoding-gives-the-value-back) in your browser. Click "Run project": the test passes as is. Then follow the `Bug:` comment in `tags.ts` to bring back the plain `raw.split(',')` and watch fast-check report `Counterexample: [[]]`. The test checks the `Result` of `Schema.decodeResult` rather than calling `decodeSync`, so the rejected decoding shows up in the diff.

import Playground from './_playgrounds/Playground';
import { effectPlayground } from './_playgrounds/effect.mjs';

<Playground {...effectPlayground} />

## In the wild

Most of these projects use fast-check 3 or 4, where asynchronous predicates go through `fc.asyncProperty`.

- [Effect](https://github.com/Effect-TS/effect/blob/main/packages/effect/test/BigDecimal.test.ts) — Effect 4's own test suite imports fast-check directly, for instance to check that formatting then parsing a `BigDecimal` gives it back; [its stream tests](https://github.com/Effect-TS/effect/blob/main/packages/effect/test/Stream.test.ts) run every generated stream with `Effect.runPromise` inside the property.
- [Effect 3 schema test kit](https://github.com/Effect-TS/effect/blob/v3/packages/effect/test/Schema/SchemaTest.ts) — the `decode(encode(a))` round-trip law applied to Effect's built-in schemas, with values from `Arbitrary.make`.
- [Golem](https://github.com/golemcloud/golem/blob/main/sdks/effect/test/wit-codec-property.test.ts) — the Effect 4 SDK round-trips values through its WIT codecs with hand-written arbitraries, using a [small `effectProp` helper](https://github.com/golemcloud/golem/blob/main/sdks/effect/test/property.ts) that runs an Effect program inside a fast-check property.
- [Union](https://github.com/unionlabs/union/blob/main/ts-sdk/test/schema/uint64.test.ts) — checks with `Arbitrary.make` that every value of its `Uint64` schema stays within the unsigned 64-bit range, on Effect 3.
- [XState](https://github.com/statelyai/xstate/blob/next/packages/xstate-test/src/effect-schema.ts) — `@xstate/test`, in beta, converts Effect 4 schemas into fast-check arbitraries to generate event payloads for model-based tests of state machines.

## Going further

- [Ecosystem](/docs/ecosystem/) — other connectors deriving arbitraries from schemas.
- [Model-based testing](/docs/guides/model-based-testing/) — check a service against a simplified model over generated sequences of commands.
- [Race conditions](/docs/guides/race-conditions/) — control the resolution order of promises with `fc.scheduler`.
- [Properties](/docs/reference/properties/) — how `fc.property` handles synchronous and asynchronous predicates.
- Effect's documentation on [Schema transformations](https://effect.website/docs/v4/schema/transformations), [`TestClock`](https://effect.website/docs/v4/testing/testclock) and its native [Schema to Arbitrary](https://effect.website/docs/v4/schema/arbitrary) engine.
