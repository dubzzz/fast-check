---
sidebar_position: 5
slug: /guides/frameworks/zod/
sidebar_label: Zod
description: Test Zod schemas and the code behind them with fast-check, from generated valid data to schemas that throw, reject their own output or fail to round-trip.
---

# Testing with Zod

A Zod schema describes exactly which values your code accepts. fast-check puts that description to work in two directions: it generates values the schema accepts to feed the code behind it, and it checks the schema itself, which is code too.

## Why

Schemas are usually tested with a couple of valid and invalid examples. The bugs hide elsewhere:

- **Code that cannot handle everything the schema accepts** — the schema is a contract: whatever it lets through, any client can send. Huge numbers, empty arrays and blank strings are valid until a constraint says otherwise.
- **Schemas that are too strict** — a name regex rejecting `O'Brien`, a price that cannot be zero. Tests written with typical data never notice.
- **Schemas that throw** — a `transform` or a `refine` that throws makes `safeParse` throw too, turning a validation error into a crash.
- **Schemas inconsistent with themselves** — a check placed before a `trim` outputs values the same schema rejects, a codec decodes something else than what it encoded.

## Setup

```bash npm2yarn
npm install --save-dev fast-check vitest
```

The recipes run with Vitest and a recent version of Zod 4 (codecs landed in 4.1).

Connectors such as `zod-fast-check` and `@traversable/zod-test` derive arbitraries from schemas. They are listed in the [ecosystem](/docs/ecosystem/#connectors), next to connectors for Effect Schema and io-ts: the properties below carry over to these libraries, and to Valibot.

:::warning[Connectors and versions]
At the time of writing, `zod-fast-check` only supports Zod 3 and fast-check versions older than 4. `@traversable/zod-test` supports Zod 4 but declares fast-check 3 or 4 as a peer dependency. Forced next to fast-check 5 and Zod 4.6, its version 0.0.28 ignored numeric constraints such as `.positive()`.
:::

The recipes below write arbitraries by hand, next to the schema. It takes a few lines with [`fc.record`](/docs/reference/arbitraries/composites/object/#record), and the first recipe shows the property keeping both in sync. Keep that property whichever way you build your arbitraries.

## Recipes

### Valid data never breaks the code behind the schema

`totalInCents` only receives carts that went through the `Cart` schema:

```ts title="cart.ts"
import * as z from 'zod';

const CartLine = z.object({
  sku: z.string().min(1),
  quantity: z.int().min(1),
  unitPriceInCents: z.int().nonnegative(),
});

export const Cart = z.object({
  lines: z.array(CartLine),
  coupon: z.object({ percentOff: z.int().min(1).max(100) }).optional(),
});
export type Cart = z.infer<typeof Cart>;

export function totalInCents(cart: Cart): number {
  const subtotal = cart.lines.reduce((sum, line) => sum + line.quantity * line.unitPriceInCents, 0);
  const discount = cart.coupon === undefined ? 0 : Math.round((subtotal * cart.coupon.percentOff) / 100);
  return subtotal - discount;
}
```

The arbitrary mirrors the schema. `z.int()` accepts any safe integer, so it relies on [`fc.maxSafeNat()`](/docs/reference/arbitraries/primitives/number/#maxsafenat) rather than `fc.nat()`, which stops at 2,147,483,647:

```ts title="cart.arbitraries.ts"
import * as fc from 'fast-check';
import type { Cart } from './cart';

export const cartArbitrary: fc.Arbitrary<Cart> = fc.record(
  {
    lines: fc.array(
      fc.record({
        sku: fc.string({ minLength: 1 }),
        quantity: fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }),
        unitPriceInCents: fc.maxSafeNat(),
      }),
    ),
    coupon: fc.record({ percentOff: fc.integer({ min: 1, max: 100 }) }),
  },
  { requiredKeys: ['lines'] },
);
```

```ts title="cart.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Cart, totalInCents } from './cart';
import { cartArbitrary } from './cart.arbitraries';

describe('cartArbitrary', () => {
  it('should only generate carts accepted by the schema', async () => {
    await fc.assert(
      fc.property(cartArbitrary, (cart) => {
        // Act
        const result = Cart.safeParse(cart);

        // Assert
        expect(result.success).toBe(true);
      }),
    );
  });
});

describe('totalInCents', () => {
  it('should always return a safe integer number of cents', async () => {
    await fc.assert(
      fc.property(cartArbitrary, (cart) => {
        // Act
        const total = totalInCents(cart);

        // Assert
        expect(Number.isSafeInteger(total)).toBe(true);
      }),
    );
  });
});
```

The first property guards the arbitrary: it fails as soon as the arbitrary produces a value the schema rejects. When it does, check the schema before fixing the arbitrary: this is how over-restrictive schemas show up.

The second property fails:

```txt
Error: Property failed after 2 tests
{ seed: 944846931, path: "1:1:0:0:1:1:2:1:1:1:1:1:6:4:2:2:4:3:5:5:3:6:3:5:…", endOnFailure: true }
Counterexample: [{"lines":[{"sku":" ","quantity":2,"unitPriceInCents":4503599627370496}]}]
Shrunk 60 time(s)

Caused by: AssertionError: expected false to be true // Object.is equality
```

Whether anyone buys two items at 45 trillion dollars is beside the point: the schema accepts them, so any client can send them, and their total lies beyond `Number.MAX_SAFE_INTEGER`, where additions silently drop cents. Bound the schema to what the business really handles:

```diff title="cart.ts"
 const CartLine = z.object({
   sku: z.string().min(1),
-  quantity: z.int().min(1),
-  unitPriceInCents: z.int().nonnegative(),
+  quantity: z.int().min(1).max(1_000),
+  unitPriceInCents: z.int().nonnegative().max(10_000_000),
 });

 export const Cart = z.object({
-  lines: z.array(CartLine),
+  lines: z.array(CartLine).max(100),
```

The guard now fails on lines the schema rejects, such as `{"sku":" ","quantity":1,"unitPriceInCents":10000001}`, until the arbitrary follows:

```diff title="cart.arbitraries.ts"
-        quantity: fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }),
-        unitPriceInCents: fc.maxSafeNat(),
+        quantity: fc.integer({ min: 1, max: 1_000 }),
+        unitPriceInCents: fc.integer({ min: 0, max: 10_000_000 }),
       }),
+      { maxLength: 100 },
     ),
```

### Parsing untrusted input never throws

A cookie holding the user's preferences as JSON:

```ts title="preferences.ts"
import * as z from 'zod';

// Content of the `preferences` cookie, stored as JSON
export const PreferencesCookie = z
  .string()
  .transform((raw) => JSON.parse(raw))
  .pipe(z.object({ theme: z.enum(['light', 'dark']), language: z.string() }));
```

`safeParse` is supposed to report problems, not throw them. The property hands it [anything](/docs/reference/arbitraries/composites/object/#anything):

```ts title="preferences.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { PreferencesCookie } from './preferences';

describe('PreferencesCookie', () => {
  it('should never throw on untrusted input', async () => {
    await fc.assert(
      fc.property(fc.anything(), (input) => {
        // Act
        const parse = () => PreferencesCookie.safeParse(input);

        // Assert
        expect(parse).not.toThrow();
      }),
    );
  });
});
```

```txt
Error: Property failed after 6 tests
{ seed: -1826844539, path: "5:0", endOnFailure: true }
Counterexample: [""]
Shrunk 1 time(s)

Caused by: AssertionError: expected [Function parse] to not throw an error but 'SyntaxError: Unexpected end of JSON i…' was thrown
```

Zod only collects its own issues: an exception thrown by a `transform` or a `refine` escapes `safeParse`, and a request handler relying on `success: false` answers with a 500 instead of a 400. Report the problem as an issue instead:

```diff title="preferences.ts"
 export const PreferencesCookie = z
   .string()
-  .transform((raw) => JSON.parse(raw))
+  .transform((raw, ctx) => {
+    try {
+      return JSON.parse(raw);
+    } catch {
+      ctx.issues.push({ code: 'custom', message: 'Invalid JSON', input: raw });
+      return z.NEVER;
+    }
+  })
   .pipe(z.object({ theme: z.enum(['light', 'dark']), language: z.string() }));
```

### Parsing accepts its own output

A required field of a form:

```ts title="display-name.ts"
import * as z from 'zod';

export const DisplayName = z.string().min(1, 'Required').trim();
```

A schema made of checks and normalizations such as `trim` or `toLowerCase` should give back its own output unchanged: normalizing twice is the same as normalizing once. This property knows nothing about the rules of the schema, so it fits any such idempotent schema, but not one whose transforms keep changing the value, such as appending a suffix:

```ts title="display-name.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { DisplayName } from './display-name';

describe('DisplayName', () => {
  it('should accept its own output', async () => {
    await fc.assert(
      fc.property(typedTextArbitrary, (input) => {
        // Arrange
        const first = DisplayName.safeParse(input);
        fc.pre(first.success);

        // Act
        const second = DisplayName.safeParse(first.data);

        // Assert
        expect(second).toEqual({ success: true, data: first.data });
      }),
    );
  });
});

// Helpers

// Text as typed in a form field: anything, possibly surrounded by whitespace
const typedTextArbitrary = fc
  .tuple(fc.stringMatching(/^\s*$/), fc.string(), fc.stringMatching(/^\s*$/))
  .map(([before, text, after]) => before + text + after);
```

`fc.string()` alone rarely produces blank strings and only catches the bug in about one run out of four. Describing what users type finds it every time:

```txt
Error: Property failed after 3 tests
{ seed: 413349647, path: "2:1:0:1", endOnFailure: true }
Counterexample: [" "]
Shrunk 3 time(s)

Caused by: AssertionError: expected { success: false, …(1) } to deeply equal { success: true, data: '' }
```

Checks run in the order they are declared: `" "` passes `.min(1)`, then gets trimmed into `""`. The required field accepts a blank value. Trim first:

```diff title="display-name.ts"
-export const DisplayName = z.string().min(1, 'Required').trim();
+export const DisplayName = z.string().trim().min(1, 'Required');
```

### Codecs round-trip

Zod 4 codecs convert between a wire format and the representation used by the app, in both directions:

```ts title="price.ts"
import * as z from 'zod';

// '12.34' on the wire, 1234 cents in the app
export const Price = z.codec(z.string().regex(/^\d+\.\d{2}$/), z.int().nonnegative(), {
  decode: (price) => Number(price) * 100,
  encode: (cents) => (cents / 100).toFixed(2),
});
```

Decoding what was encoded must give back the original value:

```ts title="price.spec.ts"
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { Price } from './price';

describe('Price', () => {
  it('should decode what it encodes', async () => {
    await fc.assert(
      fc.property(fc.maxSafeNat(), (cents) => {
        // Arrange
        const price = Price.encode(cents);

        // Act
        const decoded = Price.decode(price);

        // Assert
        expect(decoded).toBe(cents);
      }),
    );
  });
});
```

```txt
Error: Property failed after 2 tests
{ seed: -833814691, path: "1:1", endOnFailure: true }
Counterexample: [7]
Shrunk 1 time(s)

Caused by: ZodError: [
  {
    "expected": "int",
    …
    "message": "Invalid input: expected int, received number"
  }
]
```

7 cents are encoded as `'0.07'`, and `0.07 * 100` is `7.000000000000001`. Depending on the seed, fast-check may report a large amount instead, such as `7369189189236654` decoded as `7369189189236655`: wrapping the multiplication in `Math.round` only fixes small amounts. Stay away from floating point arithmetic:

```diff title="price.ts"
-  decode: (price) => Number(price) * 100,
-  encode: (cents) => (cents / 100).toFixed(2),
+  decode: (price) => Number(price.replace('.', '')),
+  encode: (cents) => String(cents).padStart(3, '0').replace(/(\d{2})$/, '.$1'),
```

## Playground

This playground runs the recipe [Parsing accepts its own output](#parsing-accepts-its-own-output) in your browser. Click "Run project": the schema ships with the fix, so the test passes. Then follow the `Bug:` comment in `display-name.ts` to put `.min(1)` back before `.trim()` and watch fast-check report the blank name.

import Playground from './_playgrounds/Playground';
import { zodPlayground } from './_playgrounds/zod.mjs';

<Playground {...zodPlayground} />

## In the wild

These projects run fast-check v3 or v4: expect `fc.asyncProperty`, a default import of fast-check or a synchronous `fc.sample` in their code.

- [SnapOtter](https://github.com/snapotter-hq/SnapOtter/blob/main/tests/integration/generated/fuzz-settings.test.ts) — derives settings from the Zod schema of each tool with `zod-fast-check`, and checks running the tool never crashes on them.
- [emdash](https://github.com/generalaction/emdash/blob/main/packages/wire/src/api/fallible-json.property.test.ts) — generates nested Zod schemas with values they accept, and checks the results still pass validation after a JSON round trip.
- [LayerZero devtools](https://github.com/LayerZero-Labs/devtools/blob/main/packages/devtools/test/omnigraph/schema.test.ts) — pairs schemas with arbitraries of values to accept and reject, and checks invalid input fails with a `ZodError` rather than the `SyntaxError` of the `BigInt` call inside the schema.
- [Sanity](https://github.com/sanity-io/sanity/blob/main/packages/@sanity/vision/src/redesign/util/paramInference.fuzz.test.ts) — generates GROQ queries and datasets, and checks the Zod schema printed for the query parameters accepts every value the query compares them with.
- [XState](https://github.com/statelyai/xstate/blob/next/packages/xstate-test/test/schema.test.ts) — derives event generators from the Zod schemas of a state machine to drive model-based tests, on the `next` branch.
- [traversable/schema](https://github.com/traversable/schema/blob/main/packages/zod-test/test/fuzz.fuzz.test.ts) — generates random Zod schemas and checks the data derived from each one parses, testing the connector itself.

## Going further

- [Connectors](/docs/ecosystem/#connectors) — packages deriving arbitraries from Zod, Effect Schema, io-ts and other libraries.
- [Fake data](/docs/guides/fake-data/) — realistic arbitraries for the names, emails and other values your schemas validate.
- [`fc.stringMatching`](/docs/reference/arbitraries/combiners/string/#stringmatching) — strings matching the same regex as a `z.string().regex(...)`.
- [Finding back a ReDoS vulnerability in Zod](/blog/2023/10/05/finding-back-a-redos-vulnerability-in-zod/) — fast-check uncovering a catastrophic regex in the email validator of Zod.
