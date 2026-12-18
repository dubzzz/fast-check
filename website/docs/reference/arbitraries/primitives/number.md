---
slug: /reference/arbitraries/primitives/number/
---

# Number

Generate numeric values.

## integer

Signed integer values.

Generate any possible integer in the specified range.
Both the lower bound and upper bound of the range are included in the set of possible values.

**Signatures:**

- `fc.integer()`
- `fc.integer({min?, max?})`

**with:**

- `min?` — default: `-2147483648` — _lower bound of the range (included)_
- `max?` — default: `2147483647` — _upper bound of the range (included)_

**Usages:**

```js
fc.integer();
// Note: All possible integers between `-2147483648` (included) and `2147483647` (included)
// Examples of generated values: -1064811759, 2, 2032841726, 930965475, -556539974…

fc.integer({ min: -99, max: 99 });
// Note: All possible integers between `-99` (included) and `99` (included)
// Examples of generated values: 33, 89, 99, 1, 0…

fc.integer({ min: 65536 });
// Note: All possible integers between `65536` (included) and `2147483647` (included)
// Examples of generated values: 65537, 65543, 1623935346, 65536, 65554…
```

Resources: [API reference](/docs/api/functions/integer).  
Available since 0.0.1.

## nat

Positive integer values (including zero).

Generate any possible positive integer between zero and the upper bound.
Both zero and the upper bound are included in the set of possible values.

**Signatures:**

- `fc.nat()`
- `fc.nat({max?})`
- `fc.nat(max)`

**with:**

- `max?` — default: `2147483647` — _upper bound of the range (included)_

**Usages:**

```js
fc.nat();
// Note: All possible integers between `0` (included) and `2147483647` (included)
// Examples of generated values: 2126307217, 979203247, 926785961, 225111650, 1108701149…

fc.nat(1000);
// Note: All possible integers between `0` (included) and `1000` (included)
// Examples of generated values: 726, 0, 479, 1000, 6…

fc.nat({ max: 1000 });
// Note: All possible integers between `0` (included) and `1000` (included)
// Examples of generated values: 0, 129, 5, 9, 999…
```

Resources: [API reference](/docs/api/functions/nat).  
Available since 0.0.1.

## maxSafeInteger

All the range of signed integer values.

Generate any possible integer ie. from `Number.MIN_SAFE_INTEGER` (included) to `Number.MAX_SAFE_INTEGER` (included).

**Signatures:**

- `fc.maxSafeInteger()`

**Usages:**

```js
fc.maxSafeInteger();
// Examples of generated values: 23, -6906426479593829, -4294967297, -9007199254740991, 8366829993774977…
```

Resources: [API reference](/docs/api/functions/maxSafeInteger).  
Available since 1.11.0.

## maxSafeNat

All the range of positive integer values (including zero).

Generate any possible positive integer ie. from `0` (included) to `Number.MAX_SAFE_INTEGER` (included).

**Signatures:**

- `fc.maxSafeNat()`

**Usages:**

```js
fc.maxSafeNat();
// Examples of generated values: 0, 7152466311278303, 20, 5480146126393191, 6062166945524051…
```

Resources: [API reference](/docs/api/functions/maxSafeNat).  
Available since 1.11.0.

## float

Floating point values with 32-bit precision.

Generate any floating point value taken into the specified range.
The lower and upper bounds are included into the range of possible values.

It always generates valid 32-bit floating point values.

**Signatures:**

- `fc.float()`
- `fc.float({min?, max?, minExcluded?, maxExcluded?, noDefaultInfinity?, noNaN?, noInteger?})`

**with:**

- `min?` — default: `-∞` and `-3.4028234663852886e+38` when `noDefaultInfinity:true` — _lower bound for the generated 32-bit floats (included)_
- `max?` — default: `+∞` and `+3.4028234663852886e+38` when `noDefaultInfinity:true` — _upper bound for the generated 32-bit floats (included)_
- `minExcluded?` — default: `false` — _do not include `min` in the set of possible values_
- `maxExcluded?` — default: `false` — _do not include `max` in the set of possible values_
- `noDefaultInfinity?` — default: `false` — _use finite values for `min` and `max` by default_
- `noNaN?` — default: `false` — _do not generate `Number.NaN`_
- `noInteger?` — default: `false` — _do not generate values matching `Number.isInteger`_

**Usages:**

```js
fc.float();
// Note: All possible 32-bit floating point values (including -∞, +∞ and NaN but also -0)
// Examples of generated values: -3.4028175844865035e+38, -2.802596928649634e-44, 7.923675937604457e-9, -2.382207389352189e-44, -2.2420775429197073e-44…

fc.float({ min: 0 });
// Note: All possible positive 32-bit floating point values (including +∞ and NaN)
// Examples of generated values: 1.6815581571897805e-44, 3.6433760072445244e-44, Number.POSITIVE_INFINITY, 2.382207389352189e-44, 0…

fc.float({ noDefaultInfinity: true, noNaN: true });
// Note: All possible finite 32-bit floating point values
// Examples of generated values: 0.0030062051955610514, 33602011647705090, -3.402820018375656e+38, 3.402821032496136e+38, -160112.453125…

fc.float({ noDefaultInfinity: true, min: Number.NEGATIVE_INTEGER, max: Number.POSITIVE_INTEGER });
// Note: Same as fc.float(), noDefaultInfinity just tells that defaults for min and max
// should not be set to -∞ and +∞. It does not forbid the user to explicitely set them to -∞ and +∞.
// Examples of generated values: 2.6624670822171524e-44, 1981086548623360, -3.783505853677006e-44, 1.6815581571897805e-44, 5.606418179297701e-30…

fc.float({ min: 0, max: 1, maxExcluded: true });
// Note: All possible 32-bit floating point values between 0 (included) and 1 (excluded)
// Examples of generated values: 1.401298464324817e-44, 0.9999985098838806, 1.1826533935374394e-27, 1.435639848070458e-16, 0.9999999403953552…

fc.float({ noInteger: true });
// Note: All possible 32-bit floating point values but no integer
// Examples of generated values: 2.1019476964872256e-44, 1.4734616113175924e-21, 2.0935051115206356e-20, 1.5815058151957828e-9, -4.635006198738622e-30…

fc.noBias(fc.integer({ min: 0, max: (1 << 24) - 1 }).map((v) => v / (1 << 24)));
// Note: `fc.float` does not uniformly distribute the generated values in the requested range.
// If you really want a uniform distribution of 32-bit floating point numbers in range 0 (included)
// and 1 (excluded), you may want to use the arbitrary defined right above.
// Examples of generated values: 0.06896239519119263, 0.5898661017417908, 0.7715556621551514, 0.4010099768638611, 0.8638045787811279…
```

Resources: [API reference](/docs/api/functions/float).  
Available since 0.0.6.

## double

Floating point values.

Generate any floating point value taken into the specified range.
The lower and upper bounds are included into the range of possible values.

**Signatures:**

- `fc.double()`
- `fc.double({min?, max?, minExcluded?, maxExcluded?, noDefaultInfinity?, noNaN?, noInteger?})`

**with:**

- `min?` — default: `-∞` and `-Number.MAX_VALUE` when `noDefaultInfinity:true` — _lower bound for the generated 32-bit floats (included)_
- `max?` — default: `+∞` and `Number.MAX_VALUE` when `noDefaultInfinity:true` — _upper bound for the generated 32-bit floats (included)_
- `minExcluded?` — default: `false` — _do not include `min` in the set of possible values_
- `maxExcluded?` — default: `false` — _do not include `max` in the set of possible values_
- `noDefaultInfinity?` — default: `false` — _use finite values for `min` and `max` by default_
- `noNaN?` — default: `false` — _do not generate `Number.NaN`_
- `noInteger?` — default: `false` — _do not generate values matching `Number.isInteger`_

**Usages:**

```js
fc.double();
// Note: All possible floating point values (including -∞, +∞ and NaN but also -0)
// Examples of generated values: -1.7976931348623127e+308, 2.6272140589206812e-53, 947075901019127, 1.797693134862315e+308, -1e-323…

fc.double({ min: 0 });
// Note: All possible positive floating point values (including +∞ and NaN)
// Examples of generated values: 1e-323, 7.4e-323, 1.7976931348623153e+308, 1.7976931348623141e+308, 7e-323…

fc.double({ noDefaultInfinity: true, noNaN: true });
// Note: All possible finite floating point values
// Examples of generated values: 1.5e-323, -1.7384136409372626e-212, 3.1885423305076692e+81, 1.7976931348623133e+308, -1.1800479468035008e+224…

fc.double({ noDefaultInfinity: true, min: Number.NEGATIVE_INTEGER, max: Number.POSITIVE_INTEGER });
// Note: Same as fc.double(), noDefaultInfinity just tells that defaults for min and max
// should not be set to -∞ and +∞. It does not forbid the user to explicitely set them to -∞ and +∞.
// Examples of generated values: 7.4e-323, 0, 1.7976931348623145e+308, -4.631510263347531e-54, 1.3233353887906476e-50…

fc.double({ min: 0, max: 1, maxExcluded: true });
// Note: All possible floating point values between 0 (included) and 1 (excluded)
// Examples of generated values: 6e-323, 4.882602580683884e-55, 2.5e-323, 5e-324, 8e-323…

fc.double({ noInteger: true });
// Note: All possible floating point values but no integer
// Examples of generated values: -3.7206147864909897e-258, -4e-323, -1.8524776326185756e-119, 1e-323, -1.6628098011913574e-11…

fc.noBias(
  fc
    .tuple(fc.integer({ min: 0, max: (1 << 26) - 1 }), fc.integer({ min: 0, max: (1 << 27) - 1 }))
    .map((v) => (v[0] * Math.pow(2, 27) + v[1]) * Math.pow(2, -53)),
);
// Note: `fc.double` does not uniformly distribute the generated values in the requested range.
// If you really want a uniform distribution of 64-bit floating point numbers in range 0 (included)
// and 1 (excluded), you may want to use the arbitrary defined right above.
// Examples of generated values: 0.5424979085274226, 0.8984809917404123, 0.577376440989232, 0.8433714130130558, 0.48219857913738606…
```

Resources: [API reference](/docs/api/functions/double).  
Available since 0.0.6.
