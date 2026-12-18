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
// • Int8Array.from([75,40,-88,-101,-66,-62,8])
// • Int8Array.from([75,-49,-14])
// • Int8Array.from([])
// • Int8Array.from([1,-61,-123,30])
// • Int8Array.from([-16,82,-101])
// • …

fc.int8Array({ min: 0, minLength: 1 });
// Examples of generated values:
// • Int8Array.from([123,30,2,1])
// • Int8Array.from([61,4,72,109,48,47,124,58,67,80,76,119])
// • Int8Array.from([42,105,58,37,0,4,25,6,6])
// • Int8Array.from([68,124,7,103])
// • Int8Array.from([98,103,97,112,5])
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
// • Uint8Array.from([121,121,121,177])
// • Uint8Array.from([])
// • Uint8Array.from([7,203])
// • Uint8Array.from([103,180,114,14,118,92,72,6,30])
// • Uint8Array.from([83,73,147,245,64,203,161,246,99])
// • …

fc.uint8Array({ max: 42, minLength: 1 });
// Examples of generated values:
// • Uint8Array.from([31,13,16])
// • Uint8Array.from([38,37,1])
// • Uint8Array.from([15,11,30,9,12])
// • Uint8Array.from([24,14,7,20,33,14,26])
// • Uint8Array.from([1,11,28,10,0,39])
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
// • Uint8ClampedArray.from([255,252,252,252,252,252,252])
// • Uint8ClampedArray.from([2,253,1])
// • Uint8ClampedArray.from([1,248,4,5,252])
// • Uint8ClampedArray.from([190,66,84])
// • Uint8ClampedArray.from([185,136])
// • …

fc.uint8ClampedArray({ max: 42, minLength: 1 });
// Examples of generated values:
// • Uint8ClampedArray.from([8])
// • Uint8ClampedArray.from([2,0,18,42,1])
// • Uint8ClampedArray.from([29,1,33,5,40,40,14,10,15,22,39,11])
// • Uint8ClampedArray.from([8,6,40,15,1,14,36,26,14])
// • Uint8ClampedArray.from([10,4,39,4,35])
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
// • Int16Array.from([4473,4473,4473,-5199])
// • Int16Array.from([])
// • Int16Array.from([8,-17461])
// • Int16Array.from([-12441,-7244,32626,1550,-5002,20572,-9656,-29946,-5858])
// • Int16Array.from([-5805,-14007,18067,18421,-10176,-13877,-24415,29686,-26525])
// • …

fc.int16Array({ min: 0, minLength: 1 });
// Examples of generated values:
// • Int16Array.from([4007,21551,9085,2478,16634,3581,7304,29246,12872,23641,22492])
// • Int16Array.from([954,19772,29823,20600])
// • Int16Array.from([5])
// • Int16Array.from([12566,18185,19919,26418,10465,29757])
// • Int16Array.from([10,7])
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
// • Uint16Array.from([])
// • Uint16Array.from([2769,5763,11647,10948,13743,23390,60319,8480])
// • Uint16Array.from([10545,40641,64196])
// • Uint16Array.from([10645,45125,552,37585,55875])
// • …

fc.uint16Array({ max: 42, minLength: 1 });
// Examples of generated values:
// • Uint16Array.from([17,37,10,16,0,0,41,42,21,5,36,41])
// • Uint16Array.from([31])
// • Uint16Array.from([18])
// • Uint16Array.from([40])
// • Uint16Array.from([0])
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
// • Int32Array.from([2086900089,2086900089,2086900089,-1663538255])
// • Int32Array.from([])
// • Int32Array.from([14,1912028107])
// • Int32Array.from([1932414823,-1904516172,-1076953230,327779854,-2127205258,-1298673572,503994952,-1638200570,-1729271522])
// • Int32Array.from([-1151637165,-722646711,-1773418861,-1345402891,161175616,-1982117429,68362401,-1837239306,-204728221])
// • …

fc.int32Array({ min: 0, minLength: 1 });
// Examples of generated values:
// • Int32Array.from([1785106343,925226031,718971773,1586792878,400900346,1689947645,96279688,1693807166,438809160,1047878745,2063128540])
// • Int32Array.from([1155662778,398052668,504460415,572805240])
// • Int32Array.from([13])
// • Int32Array.from([1708994838,953501449,688082383,1324148530,1438001377,1129280573])
// • Int32Array.from([23,11])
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
// • Uint32Array.from([])
// • Uint32Array.from([3669232337,2464093827,3748932991,1057761988,4236064175,4122041182,1618733983,882909472])
// • Uint32Array.from([269035825,2242944705,2375219908])
// • Uint32Array.from([755444117,555135045,2658796072,3505820369,3087063619])
// • …

fc.uint32Array({ max: 42, minLength: 1 });
// Examples of generated values:
// • Uint32Array.from([17,37,10,16,0,0,41,42,21,5,36,41])
// • Uint32Array.from([31])
// • Uint32Array.from([18])
// • Uint32Array.from([40])
// • Uint32Array.from([0])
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
// • Float32Array.from([Number.POSITIVE_INFINITY,2.802596928649634e-44,3.505132249724217e+27,-3.4028234663852886e+38])
// • Float32Array.from([1876030574821376,3.7519430406973697e-7,-12.122719764709473,-2.3321308773497548e+36,-8057332.5,-8.222522597696458e-13,-8.5333065779299e-31,2.256928801833147e-12,6.124549247837611e+26])
// • Float32Array.from([])
// • Float32Array.from([-13627700375715840,-2.4350556445205305e+37,-1.392195136951102e-9,-2374.965087890625,4.244262896690998e-8,-5.161676815695077e-19,-0.20675736665725708])
// • Float32Array.from([1.7366975231216193e-20,-2977645988174364700,2.589363879539297e+31,1.8031471498217155e-12,4.5007039497195254e+25])
// • …

fc.float32Array({ minLength: 1 });
// Examples of generated values:
// • Float32Array.from([2.0374531922717765e-11])
// • Float32Array.from([4.05530897751305e-9,9.914504436583092e-25,30.016468048095703,1.7401770446681447e-16,2.1674793240938824e+30,-3.437184403765059e-8])
// • Float32Array.from([-32558914415362050,-1.269840819898833e-27])
// • Float32Array.from([1.8216880036222622e-44])
// • Float32Array.from([1.0713919043347822e+36,9.06859755303447e-31,-797175273354166300])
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
// • Float64Array.from([Number.NaN,-5e-323,9.14008734970466e+215,-5.306274257347784e-254])
// • Float64Array.from([6.707800537379537e+117,-301377788.37725013,-1.677336984250957e+55,-2.4801990782516516e-241,1.2043016475708556e+210,2.1408856854261102e+182,3.523776632469006e-103,1.9703623711928717e-140,-3.547974358463912e-238])
// • Float64Array.from([])
// • Float64Array.from([-7.651385650429631e+128,-8.869426164279998e-72,4.233071733934197e-64,-0.000002350752021139201,7.038756466481596e-175,126806475960244.08,1.1085581712589228e+178])
// • Float64Array.from([3.477655531645621e-163,8.482885727970808e+246,8.005016653709244e+200,-1.6308036504155555e+224,-1.8149570511597214e-122])
// • …

fc.float64Array({ minLength: 1 });
// Examples of generated values:
// • Float64Array.from([1.179182805455725e-90])
// • Float64Array.from([3.868385141923425e-72,33830772.59796326,2.1862737365574044e+238,2.796632600490525e+212,-3.5105221616904096e-241,-1.2325567454876295e-142])
// • Float64Array.from([-1.0356474691575513e+132,-1.413165391272962e+138])
// • Float64Array.from([4.4e-323])
// • Float64Array.from([7.049993339787979e+283,-1.037034037796886e+143,2.7492965700830993e+243])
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
// • BigInt64Array.from([-1841893357971118028n,3121187214896899496n,-17n])
// • BigInt64Array.from([3321688158611740109n,5336242056478727470n,-620335768501958405n])
// • BigInt64Array.from([13n])
// • BigInt64Array.from([7655040194619891365n,-609033188233272247n,-3377172262367663000n,-6575651731349736555n,-194007844161260784n,2956209257781779103n])
// • BigInt64Array.from([-463701052756207261n,7371548932979131799n,-7877987368304813406n,8509643815846265359n,-6285842279948105755n,-7977810195168624590n,-8632461560578801824n,-764227837462381748n])
// • …
fc.bigInt64Array({ min: 0n, minLength: 1 });
// Examples of generated values:
// • BigInt64Array.from([1401722438526928691n,5794385668286753317n,6256715979183714585n])
// • BigInt64Array.from([7250361649856044302n,4310753745190106570n,5393690158673113485n,6842387272625948355n,4514914117086513826n,4933290198875114684n,4355527851938090954n,5722670493121068189n,7946781874214666176n,5681273141705345352n,3400318954538433694n,9140895324085985125n])
// • BigInt64Array.from([11n,9223372036854775792n,18n,842396779505087393n])
// • BigInt64Array.from([6623152238943974518n,5670324770446415177n,4008859630618459467n])
// • BigInt64Array.from([2317294315139044277n,2480040720574581119n,7841528177112379523n])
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
// • BigUint64Array.from([18446744073709551607n,15n])
// • BigUint64Array.from([5117275114603473262n,4394569470798804304n,6920020017401806060n,5258603306780069742n,15799194364432350385n,15072217045501931685n,9890565973553172882n,1706618215611458822n])
// • BigUint64Array.from([18446744073709551597n])
// • BigUint64Array.from([16145501221301805689n,9390594266215181640n])
// • BigUint64Array.from([7614689217601920755n,3878267431246446816n,3005704823251014248n,15234538883858790006n,15638378693534488278n,7421408152578051250n,75664894266598172n,9965657250527319188n])
// • …
fc.bigUint64Array({ max: 42n, minLength: 1 });
// Examples of generated values:
// • BigUint64Array.from([38n,1n,31n,0n])
// • BigUint64Array.from([0n,1n,0n])
// • BigUint64Array.from([8n,20n])
// • BigUint64Array.from([31n,24n,20n,18n,35n,10n,7n,38n,2n,17n])
// • BigUint64Array.from([7n,32n,23n,23n,10n,9n,24n,29n,11n,21n])
// • …
```

Resources: [API reference](/docs/api/functions/bigUint64Array).  
Available since 3.0.0.
