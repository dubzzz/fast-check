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
//     const hA = hash('-705291755' + stringify(a)) % 854388765;
//     const hB = hash('-705291755' + stringify(b)) % 854388765;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('-24' + stringify(a)) % 2147483647;
//     const hB = hash('-24' + stringify(b)) % 2147483647;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('30' + stringify(a)) % 614;
//     const hB = hash('30' + stringify(b)) % 614;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('-16' + stringify(a)) % 3737752172;
//     const hB = hash('-16' + stringify(b)) % 3737752172;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA < hB;
//     const hA = hash('-480068351' + stringify(a)) % 3671794935;
//     const hB = hash('-480068351' + stringify(b)) % 3671794935;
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
//     const hA = hash('0' + stringify(a)) % 1;
//     const hB = hash('0' + stringify(b)) % 1;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('-2147483648' + stringify(a)) % 4275512455;
//     const hB = hash('-2147483648' + stringify(b)) % 4275512455;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('2004846960' + stringify(a)) % 4;
//     const hB = hash('2004846960' + stringify(b)) % 4;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('1384924905' + stringify(a)) % 450;
//     const hB = hash('1384924905' + stringify(b)) % 450;
//     return cmp(hA, hB);
//   }
// • function(a, b) {
//     // With hash and stringify coming from fast-check
//     const cmp = (hA, hB) => hA - hB;
//     const hA = hash('-741474720' + stringify(a)) % 555135046;
//     const hB = hash('-741474720' + stringify(b)) % 555135046;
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
//     const outs = [29];
//     return outs[hash('-36' + stringify(args)) % outs.length];
//   }
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [1044253015,0,1410895483,731828536,2096814521,210056384,1695255238];
//     return outs[hash('-943699108' + stringify(args)) % outs.length];
//   }
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [25,2147483643];
//     return outs[hash('-4' + stringify(args)) % outs.length];
//   }
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [1192604909,672581076,1502245668,31791972,1761768821,396996837,676877520,1919262427,641285424];
//     return outs[hash('-493007294' + stringify(args)) % outs.length];
//   }
// • function(...args) {
//     // With hash and stringify coming from fast-check
//     const outs = [624842423,32338439,1321248893,980127887,850807339,1583851385,1093421004,1758229721,464930963];
//     return outs[hash('1120720155' + stringify(args)) % outs.length];
//   }
// • …
```

Resources: [API reference](/docs/api/functions/func).  
Available since 1.6.0.
