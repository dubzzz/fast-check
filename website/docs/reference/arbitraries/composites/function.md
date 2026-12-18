---
slug: /reference/arbitraries/composites/function/
---

# Function

Generate functions.

## compareBooleanFunc

Generate a comparison function taking two parameters `a` and `b` and producing a boolean value.

`true` means that `a < b`, `false` that `a = b` or `a > b`

**Signatures:**

- `fc.compareBooleanFunc()`

**Usages:**

```js
fc.compareBooleanFunc();
// Examples of generated values:
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('1615405536' + stringify(a)) % 17;
//     const hB = hash('1615405536' + stringify(b)) % 17;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('1236048523' + stringify(a)) % 13;
//     const hB = hash('1236048523' + stringify(b)) % 13;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('-802826964' + stringify(a)) % 2516443298;
//     const hB = hash('-802826964' + stringify(b)) % 2516443298;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('-177346539' + stringify(a)) % 2504808866;
//     const hB = hash('-177346539' + stringify(b)) % 2504808866;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('-305280723' + stringify(a)) % 2;
//     const hB = hash('-305280723' + stringify(b)) % 2;
//     return cmp(hA, hB);
//   }
// • …
```

Resources: [API reference](/docs/api/functions/compareBooleanFunc).  
Available since 1.6.0.

## compareFunc

Generate a comparison function taking two parameters `a` and `b` and producing an integer value.

Output is zero when `a` and `b` are considered to be equivalent. Output is strictly inferior to zero means that `a` should be considered strictly inferior to `b` (similar for strictly superior to zero)

**Signatures:**

- `fc.compareFunc()`

**Usages:**

```js
fc.compareFunc();
// Examples of generated values:
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('1681938411' + stringify(a)) % 3829422060;
//     const hB = hash('1681938411' + stringify(b)) % 3829422060;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('27' + stringify(a)) % 1356990836;
//     const hB = hash('27' + stringify(b)) % 1356990836;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('-2147483645' + stringify(a)) % 1057761989;
//     const hB = hash('-2147483645' + stringify(b)) % 1057761989;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('-1878447823' + stringify(a)) % 2375219909;
//     const hB = hash('-1878447823' + stringify(b)) % 2375219909;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('-2147483643' + stringify(a)) % 4294967267;
//     const hB = hash('-2147483643' + stringify(b)) % 4294967267;
//     return cmp(hA, hB);
//   }
// • …
```

Resources: [API reference](/docs/api/functions/compareFunc).  
Available since 1.6.0.

## func

Generate a function producing values using an underlying arbitrary.

**Signatures:**

- `fc.func(arb)`

**with:**

- `arb` — _arbitrary responsible to produce the values_

**Usages:**

```js
fc.func(fc.nat());
// Examples of generated values:
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [29,2147483634,1823815179,2147483618,1128376143,1320431231,2147483632,2147483630,2147483619,20,17,603462979];
//     return outs[hash('-2147483642' + stringify(args)) % outs.length];
//   }
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [1481983918,877227601,1044253015,60779657,881466391,1410895483,1911917064,731828536];
//     return outs[hash('-50669127' + stringify(args)) % outs.length];
//   }
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [522402725,527463247,1507393942,1465960982,2147483632,20,997414257,2147483628,381170873];
//     return outs[hash('2147483644' + stringify(args)) % outs.length];
//   }
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [672581076,2147483626,676877520,641285424,1654476354,1413990832,267373941,729292577,99907523];
//     return outs[hash('-845766243' + stringify(args)) % outs.length];
//   }
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [624842423,32338439,1321248893,980127887,850807339,1583851385,1093421004,1758229721,464930963];
//     return outs[hash('-2147483642' + stringify(args)) % outs.length];
//   }
// • …
```

Resources: [API reference](/docs/api/functions/func).  
Available since 1.6.0.
