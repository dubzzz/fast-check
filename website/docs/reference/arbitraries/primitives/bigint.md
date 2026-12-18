---
slug: /reference/arbitraries/primitives/bigint/
---

# BigInt

Generate bigint values.

:::info
If supported by your JavaScript interpreter.
:::

## bigInt

Signed `bigint` values.

Generate any bigint value taken into the specified range.
Both lower bound and upper bound are included into the range of possible values.

**Signatures:**

- `fc.bigInt()`
- `fc.bigInt({min?, max?})`
- `fc.bigInt(min, max)`

**with:**

- `min?` — _lower bound of the range (included)_
- `max?` — _upper bound of the range (included)_

**Usages:**

```js
fc.bigInt();
// Examples of generated values:
// • -76n
// • 23951610212595764539175455250207245555782767082407094676187361741043426472154n
// • 30295980883260580261886608760731577493472838495202972700546280276253358609031n
// • 36n
// • -18446744073709551617n
// • …

fc.bigInt({ min: 0n, max: 12345678901234567890n });
// Note: All possible bigint values between `0n` (included) and `12345678901234567890n` (included)
// Examples of generated values: 10743587536809719502n, 6685630629833897110n, 19n, 16n, 3991213889543870829n…

fc.bigInt({ min: -3000n, max: 100n });
// Note: All possible bigint values between `-3000n` (included) and `100n` (included)
// Examples of generated values: -1757n, -2031n, -2999n, -481n, -3n…

fc.bigInt({ min: 1n << 64n });
// Note: Any possible bigint value greater or equal to `1n << 64n`
// Examples of generated values:
// • 18446744073709551616n
// • 46981635298839638819090544091451527470150794541406966757340574520618867005787n
// • 47842200676845144125479737151488462091334455441989555604557669105611144379237n
// • 56018523185942628466562775307785743268387645013311767424219309719910490250614n
// • 27258884397435836209523585667243253172900909753901174958151334507373677406964n
// • …
```

Resources: [API reference](/docs/api/functions/bigInt).  
Available since 1.9.0.
