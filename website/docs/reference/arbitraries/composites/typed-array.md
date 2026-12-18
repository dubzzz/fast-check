---
slug: /reference/arbitraries/composites/typed-array/
---

# Typed Array

Generate typed array values.

## int8Array

Generate _Int8Array_

**Signatures:**

- `fc.int8Array()`
- `fc.int8Array({min?, max?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `-128` — _minimal value (included)_
- `max?` — default: `127` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.int8Array();
// Examples of generated values:
// • Int8Array.from([122,3,-124])
// • Int8Array.from([-49,127,-5])
// • Int8Array.from([-125])
// • Int8Array.from([1,-61,-123,30])
// • Int8Array.from([-5,3,-122,-7,-59,-122])
// • …

fc.int8Array({ min: 0, minLength: 1 });
// Examples of generated values:
// • Int8Array.from([123,30,2,1,0,58,121,97])
// • Int8Array.from([1,123,4,3,0,48,125,86,2,91])
// • Int8Array.from([5,58])
// • Int8Array.from([126,5,100,127,123])
// • Int8Array.from([97,6,121])
// • …
```

Resources: [API reference](/docs/api/functions/int8Array).  
Available since 2.9.0.

## uint8Array

Generate _Uint8Array_

**Signatures:**

- `fc.uint8Array()`
- `fc.uint8Array({min?, max?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `0` — _minimal value (included)_
- `max?` — default: `255` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.uint8Array();
// Examples of generated values:
// • Uint8Array.from([1,55,168,7,253,2])
// • Uint8Array.from([])
// • Uint8Array.from([7,203])
// • Uint8Array.from([180,6,6,249,14,5,251,252,5])
// • Uint8Array.from([73,245,1,4,251,45,255,4,249])
// • …

fc.uint8Array({ max: 42, minLength: 1 });
// Examples of generated values:
// • Uint8Array.from([16])
// • Uint8Array.from([38,37,1,19,2,21,1,4,23,27,0])
// • Uint8Array.from([3,12,39,41,2])
// • Uint8Array.from([5,14,37])
// • Uint8Array.from([28,3,6,15,0,4,6,17,38,1,40])
// • …
```

Resources: [API reference](/docs/api/functions/uint8Array).  
Available since 2.9.0.

## uint8ClampedArray

Generate _Uint8ClampedArray_

**Signatures:**

- `fc.uint8ClampedArray()`
- `fc.uint8ClampedArray({min?, max?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `0` — _minimal value (included)_
- `max?` — default: `255` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.uint8ClampedArray();
// Examples of generated values:
// • Uint8ClampedArray.from([195,66,4,248])
// • Uint8ClampedArray.from([2,253,1,188,107])
// • Uint8ClampedArray.from([1,248,4,5,252])
// • Uint8ClampedArray.from([190,66,84])
// • Uint8ClampedArray.from([121])
// • …

fc.uint8ClampedArray({ max: 42, minLength: 1 });
// Examples of generated values:
// • Uint8ClampedArray.from([1,0,26,2])
// • Uint8ClampedArray.from([2,0,18,42,1])
// • Uint8ClampedArray.from([1,5,4,42,0,16,0,16,17,4,22,11])
// • Uint8ClampedArray.from([1,14,26,2])
// • Uint8ClampedArray.from([0,5,4,0])
// • …
```

Resources: [API reference](/docs/api/functions/uint8ClampedArray).  
Available since 2.9.0.

## int16Array

Generate _Int16Array_

**Signatures:**

- `fc.int16Array()`
- `fc.int16Array({min?, max?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `-32768` — _minimal value (included)_
- `max?` — default: `32767` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.int16Array();
// Examples of generated values:
// • Int16Array.from([4,-969,32424,2,-12,-11])
// • Int16Array.from([])
// • Int16Array.from([8,-17461])
// • Int16Array.from([-7244,-5,3,6,22030,6,-32757,-9,-10])
// • Int16Array.from([-14007,18421,14,-5,-8,7213,-32753,9,-32759])
// • …

fc.int16Array({ min: 0, minLength: 1 });
// Examples of generated values:
// • Int16Array.from([21551,2478,13,8,11,31407,14,32760,4,6,3])
// • Int16Array.from([32758,32762,32758,7473])
// • Int16Array.from([32767])
// • Int16Array.from([19919,1,14,19008,25737,3165,3])
// • Int16Array.from([24908,7,7,24039,1])
// • …
```

Resources: [API reference](/docs/api/functions/int16Array).  
Available since 2.9.0.

## uint16Array

Generate _Uint16Array_

**Signatures:**

- `fc.uint16Array()`
- `fc.uint16Array({min?, max?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `0` — _minimal value (included)_
- `max?` — default: `65535` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.uint16Array();
// Examples of generated values:
// • Uint16Array.from([50336,65535,65524])
// • Uint16Array.from([3,56136])
// • Uint16Array.from([5763,10948,23390,8480,3146,0,5,36550])
// • Uint16Array.from([40641,65523,6014])
// • Uint16Array.from([45125,65523,65534,14,65521])
// • …

fc.uint16Array({ max: 42, minLength: 1 });
// Examples of generated values:
// • Uint16Array.from([40,10,16,0,0,41])
// • Uint16Array.from([22,28])
// • Uint16Array.from([18])
// • Uint16Array.from([38])
// • Uint16Array.from([1])
// • …
```

Resources: [API reference](/docs/api/functions/uint16Array).  
Available since 2.9.0.

## int32Array

Generate _Int32Array_

**Signatures:**

- `fc.int32Array()`
- `fc.int32Array({min?, max?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `-0x80000000` — _minimal value (included)_
- `max?` — default: `0x7fffffff` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.int32Array();
// Examples of generated values:
// • Int32Array.from([26,-739607497,-1615659352,-6,24,29])
// • Int32Array.from([])
// • Int32Array.from([14,1912028107])
// • Int32Array.from([-1904516172,19,-19,4,-1393699314,22,-2147483621,11,4])
// • Int32Array.from([-722646711,-1345402891,-6,-11,6,517119021,-2147483633,17,-2147483639])
// • …

fc.int32Array({ min: 0, minLength: 1 });
// Examples of generated values:
// • Int32Array.from([925226031,1586792878,12,7,15,1880095407,19,2147483641,23,20,29])
// • Int32Array.from([2147483636,2147483643,2147483630,1953209649])
// • Int32Array.from([2147483628])
// • Int32Array.from([688082383,20,17,896059968,1869735049,922750045,18])
// • Int32Array.from([1794203980,11,13,1308253671,3])
// • …
```

Resources: [API reference](/docs/api/functions/int32Array).  
Available since 2.9.0.

## uint32Array

Generate _Uint32Array_

**Signatures:**

- `fc.uint32Array()`
- `fc.uint32Array({min?, max?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `0` — _minimal value (included)_
- `max?` — default: `0xffffffff` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.uint32Array();
// Examples of generated values:
// • Uint32Array.from([2425734304,4294967295,4294967284])
// • Uint32Array.from([19,1046862664])
// • Uint32Array.from([2464093827,1057761988,4122041182,882909472,1311968330,16,5,4132933318])
// • Uint32Array.from([2242944705,4294967283,1603475326])
// • Uint32Array.from([555135045,4294967267,4294967294,30,4294967265])
// • …

fc.uint32Array({ max: 42, minLength: 1 });
// Examples of generated values:
// • Uint32Array.from([40,10,16,0,0,41])
// • Uint32Array.from([22,28])
// • Uint32Array.from([18])
// • Uint32Array.from([38])
// • Uint32Array.from([1])
// • …
```

Resources: [API reference](/docs/api/functions/uint32Array).  
Available since 2.9.0.

## float32Array

Generate _Float32Array_

**Signatures:**

- `fc.float32Array()`
- `fc.float32Array({min?, max?, noDefaultInfinity?, noNaN?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `-∞` and `-3.4028234663852886e+38` when `noDefaultInfinity:true` — _lower bound for the generated 32-bit floats (included)_
- `max?` — default: `+∞` and `+3.4028234663852886e+38` when `noDefaultInfinity:true` — _upper bound for the generated 32-bit floats (included)_
- `noDefaultInfinity?` — default: `false` — _use finite values for `min` and `max` by default_
- `noNaN?` — default: `false` — _do not generate `Number.NaN`_
- `noInteger?` — default: `false` — _do not generate values matching `Number.isInteger`_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.float32Array();
// Examples of generated values:
// • Float32Array.from([])
// • Float32Array.from([-12.122719764709473,-8057332.5,-8.5333065779299e-31,4.203895392974451e-45,-1.401298464324817e-45,2.5223372357846707e-44,-0.15196290612220764,-3.4028190042551758e+38,3.741597751304629e-28,1.401298464324817e-44])
// • Float32Array.from([-3.24799757855888e-21])
// • Float32Array.from([-2.4350556445205305e+37,-2374.965087890625,-5.161676815695077e-19,-3.4028232635611926e+38,-3.402819612727464e+38,3.402819409903368e+38,-3.402820424023848e+38])
// • Float32Array.from([2.382207389352189e-44,1.2611686178923354e-44,1.6815581571897805e-44,3.783505853677006e-44,0.0009323276462964714])
// • …

fc.float32Array({ minLength: 1 });
// Examples of generated values:
// • Float32Array.from([2.4338548015080203e-24])
// • Float32Array.from([30.016468048095703,2.1674793240938824e+30])
// • Float32Array.from([-2.6624670822171524e-44,-8.629187158980245e+32,-3.4028226550889045e+38,-3.0828566215145976e-44,-170087472,90606641152,2.449428132964808e-27,6.091665951650796e-23])
// • Float32Array.from([3.4028190042551758e+38])
// • Float32Array.from([-3.4028190042551758e+38])
// • …
```

Resources: [API reference](/docs/api/functions/float32Array).  
Available since 2.9.0.

## float64Array

Generate _Float64Array_

**Signatures:**

- `fc.float64Array()`
- `fc.float64Array({min?, max?, noDefaultInfinity?, noNaN?, minLength?, maxLength?, size?})`

**with:**

- `min?` — default: `-∞` and `-Number.MAX_VALUE` when `noDefaultInfinity:true` — _lower bound for the generated 32-bit floats (included)_
- `max?` — default: `+∞` and `Number.MAX_VALUE` when `noDefaultInfinity:true` — _upper bound for the generated 32-bit floats (included)_
- `noDefaultInfinity?` — default: `false` — _use finite values for `min` and `max` by default_
- `noNaN?` — default: `false` — _do not generate `Number.NaN`_
- `noInteger?` — default: `false` — _do not generate values matching `Number.isInteger`_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.float64Array();
// Examples of generated values:
// • Float64Array.from([])
// • Float64Array.from([-301377788.37725013,-1.7149147913092319e-97,8e-323,1e-323,-4e-323,-2.057106358614005e-7,3.7791002743330725e-63,5e-323,7e-323,-2.7469348785639148e+224])
// • Float64Array.from([-1.1619421936685911e-164])
// • Float64Array.from([-9.707708926148905e+298,4.233071733934197e-64,-1.7976931348623137e+308,-1.7976931348623131e+308,1.797693134862315e+308,-1.7976931348623147e+308,-9.297534867025993e+247])
// • Float64Array.from([3.5e-323,3e-323,8.4e-323,-9e-323,3.219202152022572e-29])
// • …

fc.float64Array({ minLength: 1 });
// Examples of generated values:
// • Float64Array.from([4.8477361524725095e-194])
// • Float64Array.from([33830772.59796326,4.4e-323])
// • Float64Array.from([4.4e-323,-2.0609982364042263e+263,8.629895099097848e+77,1.4155962948371038e-248,-1.9599359241539372e+245,5.117175856556106e-218,3.0325723805645807e-84,-1.7976931348623147e+308])
// • Float64Array.from([1.7976931348623147e+308])
// • Float64Array.from([-1.7976931348623147e+308])
// • …
```

Resources: [API reference](/docs/api/functions/float64Array).  
Available since 2.9.0.

## bigInt64Array

Generate _BigInt64Array_

**Signatures:**

- `fc.bigInt64Array()`
- `fc.bigInt64Array({min?, max?, minLength?, maxLength?})`

**with:**

- `min?` — default: `-18446744073709551616n` — _minimal value (included)_
- `max?` — default: `18446744073709551615n` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_

**Usages:**

```js
fc.bigInt64Array();
// Examples of generated values:
// • BigInt64Array.from([7780786618611046569n])
// • BigInt64Array.from([8983720067788055520n,13n,-5n])
// • BigInt64Array.from([])
// • BigInt64Array.from([3866303607377512330n,-3377172262367663000n,-10n,9223372036854775807n,6002740558070906172n,8833709136381090456n])
// • BigInt64Array.from([-1405728485580930894n,-7877987368304813406n,-14n,-7977810195168624590n,-1n,16n,7n,-6103897971782023914n])
// • …
fc.bigInt64Array({ min: 0n, minLength: 1 });
// Examples of generated values:
// • BigInt64Array.from([5794385668286753317n,9223372036854775800n])
// • BigInt64Array.from([2938841810062204849n,9n,7n,9223372036854775800n,4041716552178532990n,7946781874214666176n,9223372036854775798n,9n,12n,773519114972321514n,4459600509910800629n,8889016858077718075n])
// • BigInt64Array.from([11n,9223372036854775792n,18n,842396779505087393n,4n,8471604102740905558n,4464647987510979446n,0n,5n,13n,4252071416963732853n,5n])
// • BigInt64Array.from([1n,6n,10n])
// • BigInt64Array.from([5n,7841528177112379523n,8770746389329551197n])
// • …
```

Resources: [API reference](/docs/api/functions/bigInt64Array).  
Available since 3.0.0.

## bigUint64Array

Generate _BigUint64Array_

**Signatures:**

- `fc.bigUint64Array()`
- `fc.bigUint64Array({min?, max?, minLength?, maxLength?})`

**with:**

- `min?` — default: `0n` — _minimal value (included)_
- `max?` — default: `36893488147419103231n` — _maximal value (included)_
- `minLength?` — default: `0` — _minimal length (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal length (included)_

**Usages:**

```js
fc.bigUint64Array();
// Examples of generated values:
// • BigUint64Array.from([])
// • BigUint64Array.from([4n,19n,4n,15072217045501931685n,13345240546221695033n,15n,18446744073709551611n,12n])
// • BigUint64Array.from([16145501221301805689n])
// • BigUint64Array.from([3878267431246446816n,18446744073709551614n,17n])
// • BigUint64Array.from([18446744073709551606n,7n,11n,14792271127527525943n,17496620028939466016n,14087698165858284533n,1059307009916302871n])
// • …
fc.bigUint64Array({ max: 42n, minLength: 1 });
// Examples of generated values:
// • BigUint64Array.from([38n,1n,31n,0n,6n,2n,31n,1n])
// • BigUint64Array.from([4n,1n,0n])
// • BigUint64Array.from([13n,1n,41n,1n,15n,0n])
// • BigUint64Array.from([1n])
// • BigUint64Array.from([2n,10n,24n,41n,1n,35n,41n,40n,24n,25n])
// • …
```

Resources: [API reference](/docs/api/functions/bigUint64Array).  
Available since 3.0.0.
