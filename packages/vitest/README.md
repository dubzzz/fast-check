# `@fast-check/vitest`

![fast-check logo](https://fast-check.dev/assets/images/logo.png)

Bring the power of property based testing framework `fast-check` into Vitest.
`@fast-check/vitest` simplifies the integration of `fast-check` into Vitest.

<a href="https://npmx.dev/package/@fast-check/vitest"><img src="https://badge.fury.io/js/@fast-check%2Fvitest.svg" alt="npm version" /></a>
<a href="https://npmx.dev/package/@fast-check/vitest"><img src="https://img.shields.io/npm/dm/@fast-check%2Fvitest" alt="monthly downloads" /></a>
<a href="https://github.com/dubzzz/fast-check/blob/main/packages/vitest/LICENSE"><img src="https://img.shields.io/npm/l/@fast-check%2Fvitest.svg" alt="License" /></a>

---

## Getting Started

Install `@fast-check/vitest`:

```bash
npm install --save-dev @fast-check/vitest
```

In order to work properly, `@fast-check/vitest` requires `vitest` to be installed.

## Examples

The library comes with two modes, both powered by fast-check:

- One-time random mode – A lightweight approach that introduces controlled randomness into your tests while keeping runs reproducible.
- Property-based testing mode – A full-fledged property-based testing approach leveraging the full capabilities of fast-check.

### One-time random mode

This mode extends Vitest's default `test` and `it` functions, allowing you to introduce controlled randomness into your tests while ensuring failures remain reproducible. This makes it easier to debug flaky tests and avoid irreproducible failures due to randomness.

Unlike property-based testing, this mode does not run tests multiple times or attempt shrinking when failures occur. Instead, it provides a determistic way to introduce randomness when needed.

```javascript
import { test, fc } from '@fast-check/vitest';
import { expect } from 'vitest';

// You can provide a fixed seed to force a replay by adding this line:
// >>  fc.configureGlobal({ seed })
// Eventually you can disable shrinking capabilities with:
// >>  fc.configureGlobal({ endOnFailure: false })
// >>  // or combine it with the one above if you need both

test('test relying on randomness', ({ g }) => {
  // Arrange
  const user = {
    firstName: g(fc.string),
    lastName: g(fc.string),
  };

  // Act
  const displayName = computeDisplayName(user);

  // Assert
  expect(displayName).toContain(user.firstName);
});

test('test not relying on randomness', () => {
  // your test
});
```

### Full property-based mode

For more extensive testing, `@fast-check/vitest` also provides full support for property-based testing. This mode enables exhaustive, randomized testing by generating a variety of inputs and detecting edge cases automatically.

```javascript
import { test, fc } from '@fast-check/vitest';

// for all a, b, c strings
// b is a substring of a + b + c
test.prop([fc.string(), fc.string(), fc.string()])('should detect the substring', (a, b, c) => {
  return (a + b + c).includes(b);
});

// same property but using named values
test.prop({ a: fc.string(), b: fc.string(), c: fc.string() })('should detect the substring', ({ a, b, c }) => {
  return (a + b + c).includes(b);
});
```

Please note that the properties accepted by `@fast-check/vitest` as input can either be synchronous or asynchronous (even just `PromiseLike` instances).

### Seamless integration with Vitest's `beforeEach` / `afterEach`

Vitest's `beforeEach` and `afterEach` hooks are natively integrated into predicates. They are called respectively before and after each execution of the predicate. If a predicate runs _n_ times, `beforeEach` will be called _n_ times before it and `afterEach` _n_ times after it. The only caveat is that cleanup functions returned by `beforeEach` on the first predicate execution are deferred until the end of the test, as they are handled by vitest's own teardown mechanism. All other cleanups run between predicate executions as expected.

### Seeded random values of Vitest (experimental)

Since Vitest 5.2, each test comes with a seeded random source of its own: `context.random` ([more](https://main.vitest.dev/guide/seeded-tests/random-values)). Importing `@fast-check/vitest` registers an adapter, so that arbitraries of fast-check can be passed to `random.draw`:

```javascript
import { test, fc } from '@fast-check/vitest';
import { expect } from 'vitest';

test('every refund is paid', { repeats: 99, shrink: true }, ({ random }) => {
  const amounts = random.draw('amounts', fc.array(fc.integer({ min: -100, max: 100 })));
  expect(refund(amounts)).toEqual(amounts);
});
```

Values drawn this way are seeded by Vitest (`--seed`), failures can be replayed with the command printed by Vitest, and shrinking relies on the shrinkers of fast-check.

The adapter gets registered when `@fast-check/vitest` is imported. If a test file only imports `fast-check`, add `import '@fast-check/vitest'` to one of your `setupFiles`. Random adapters are still experimental on Vitest's side.

### Advanced

If you want to forward custom parameters to fast-check, `test.prop` accepts an optional `fc.Parameters` ([more](https://fast-check.dev/docs/reference/runners/#assert)).

`@fast-check/vitest` also comes with `.only`, `.skip`, `.todo` and `.concurrent` from vitest. It also accepts more complex ones such as `.concurrent.skip`.

```javascript
import { it, test, fc } from '@fast-check/vitest';

test.prop([fc.nat(), fc.nat()], { seed: 4242 })('should replay the test for the seed 4242', (a, b) => {
  return a + b === b + a;
});

test.skip.prop([fc.string()])('should be skipped', (text) => {
  return text.length === [...text].length;
});

describe('with it', () => {
  it.prop([fc.nat(), fc.nat()])('should run too', (a, b) => {
    return a + b === b + a;
  });
});
```

## Minimal requirements

| @fast-check/vitest | vitest                                                              | fast-check                        | Node                                                                                       |
| ------------------ | ------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------ |
| **0.6**            | ^4.1.0 \|\| ^5.0.0                                                  | ^4.10.3 \|\| ^5.0.0<sup>(1)</sup> | ≥20.19.0<sup>(2)</sup> (Vitest 4 with fast-check 4)<br>≥22.12.0 (Vitest 5 or fast-check 5) |
| **0.5**            | ^4.1.0 \|\| ^5.0.0                                                  | ^3.0.0 \|\| ^4.0.0                | ≥20.19.0<sup>(2)</sup> (Vitest 4)<br>≥22.12.0 (Vitest 5)                                   |
| **0.4**            | ^4.1.0                                                              | ^3.0.0 \|\| ^4.0.0                | ≥20.19.0<sup>(2)</sup>                                                                     |
| **0.3**            | ^1 \|\| ^2 \|\| ^3 \|\| ^4                                          | ^3.0.0 \|\| ^4.0.0                | ≥20.19.0<sup>(2)</sup>                                                                     |
| **0.2**            | ^1 \|\| ^2 \|\| ^3 \|\| ^4<sup>(3)</sup>                            | ^3.0.0 \|\| ^4.0.0                | ≥18<sup>(4)</sup>                                                                          |
| **0.1**            | >=0.28.1 <1.0.0 \|\| ^1 \|\| ^2<sup>(5)</sup> \|\| ^3<sup>(6)</sup> | ^3.0.0 \|\| ^4.0.0<sup>(7)</sup>  | ≥14.16.0<sup>(4)</sup>                                                                     |
| **0.0**            | >=0.28.1 <1.0.0 \|\| ^1                                             | ^3.0.0                            | ≥14.16.0<sup>(4)</sup>                                                                     |

<details>
<summary>More details...</summary>

1. Prereleases of fast-check matching `>=5.0.0-alpha <5.0.0` are also supported.
2. Requires support for `require(esm)`.
3. Official support for version 4.x of vitest starts at 0.2.3.
4. Same support as vitest.
5. Official support for version 2.x of vitest starts at 0.1.2.
6. Official support for version 3.x of vitest starts at 0.1.5.
7. Official support for version 4.x of fast-check starts at 0.1.6.

</details>
