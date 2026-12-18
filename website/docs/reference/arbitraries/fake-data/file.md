---
slug: /reference/arbitraries/fake-data/file/
---

# File

Generate file content values.

## base64String

Base64 string containing characters produced by `fc.base64()`.

Provide valid base64 strings: length always multiple of 4 padded with '=' characters.

**Signatures:**

- `fc.base64String()`
- `fc.base64String({minLength?, maxLength?, size?})`

**with:**

- `minLength?` — default: `0` — _minimal number of characters (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal number of characters (included if multiple of 4)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

_When using `minLength` and `maxLength` make sure that they are compatible together. For instance: asking for `minLength=2` and `maxLength=3` is impossible for base64 strings as produced by the framework_

**Usages:**

```js
fc.base64String();
// Examples of generated values: "call", "RXJX7I4x", "", "3H9Pr5M=", "bv6z"…

fc.base64String({ maxLength: 8 });
// Note: Any base64 string containing up to 8 (included) characters
// Examples of generated values: "f3A+nr==", "n73I", "", "08Vi6nIg", "bind"…

fc.base64String({ minLength: 8 });
// Note: Any base64 string containing at least 8 (included) characters
// Examples of generated values: "f3A+nrd9UefIFrD27/==", "hn73ICR2/X==", "lengthck9Ds=", "toString", "08Vi6nIgoC8jKdkJelo6ShwLub=="…

fc.base64String({ minLength: 4, maxLength: 12 });
// Note: Any base64 string containing between 4 (included) and 12 (included) characters
// Examples of generated values: "name", "tjhMHtq9", "eEEAolAwCFEC", "9lm8", "oper"…
```

Resources: [API reference](/docs/api/functions/base64String).  
Available since 0.0.1.

## json

JSON compatible string representations of instances. Can produce string representations of basic primitives but also of deep objects.

The generated values can be parsed by `JSON.parse`.
All the string values (from keys to values) are generated using `fc.string()`.

**Signatures:**

- `fc.json()`
- `fc.json({depthSize?, maxDepth?, stringUnit?})`

**with:**

- `depthSize?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#depth-size-explained) — _how much we allow our recursive structures to be deep?_
- `maxDepth?` — default: `Number.POSITIVE_INFINITY` — _maximal depth of generated objects_
- `stringUnit?` — default: `undefined` — _customize the set of characters being used by the `string` arbitrary_

**Usages:**

```js
fc.json();
// Examples of generated values: "[]", "\"al[->g\"", "null", "-5e-323", "[null,-1.5485504457576672e+192,null,{},-1.417727947024272e-287,null,null,null]"…

fc.json({ stringUnit: 'binary' });
// Examples of generated values:
// • "true"
// • "[false,[],[],-2.1194879552046495e+77,[]]"
// • "[[],[],true]"
// • "false"
// • "{\"\":{\"󰠈󝥠\":\"\"},\"񢼊𶄝񐅤󎠉𩎞􂹥󦄨𢳺𝖒񋾡\":[],\"󽊽󁪬򢼕𯿥\":\"򕬺񋶻󮇮򵖊񵴨\"}"
// • …

fc.json({ maxDepth: 0 });
// Examples of generated values: "null", "\"zJbeX\"", "-1.6050118268310372e-215", "true", "\"z&&\""…

fc.json({ maxDepth: 1 });
// Examples of generated values:
// • "{\"F 4#$#`Z\":true,\"\":true}"
// • "{\"Jbe\":null,\"\":-3.9360858452375275e+28,\"&y2\":null,\"0D>b,d<E\":2.618093570723016e+243,\"h^U\":1.387769890159114e+275}"
// • "null"
// • "true"
// • "{\"\":true,\"\\\")/\":0.0000025295257744490395,\"iw7)}(\":null,\"#0Sw3TLm2\":3.820331255116488e+190,\"6mQC\":\"^}+S$kM&|\",\"[\":\"\",\"3%AS\":3.505714858890143e+197,\"7!(\\\\msQ?*D\":true}"
// • …

fc.json({ depthSize: 'medium' });
// Examples of generated values:
// • "4.4e-323"
// • "[{\"\\\"e%bind\":{},\"#z~xB|!\\\".B\":[],\"j6>\":{},\"2h\":[[]]},\"6#b0D^\"]"
// • "5e-323"
// • "{\"\\\\/wnP-!\":\"NphCu2\",\"\":null,\"W}t~u\":{},\",RKP\":\"|sD.+@+\",\"T$\":true,\"tLzuM\":6.115825532585935e-263,\"}=c8x 3\":{}}"
// • "{\"\":{},\"(&\":{}}"
// • …
```

Resources: [API reference](/docs/api/functions/json).  
Available since 0.0.7.

## jsonValue

Generate any value eligible to be stringified in JSON and parsed back to itself - _in other words, JSON compatible instances_.

As `JSON.parse` preserves `-0`, `jsonValue` can also have `-0` as a value.
`jsonValue` must be seen as: any value that could have been built by doing a `JSON.parse` on a given string.

:::info[Note]
`JSON.parse(JSON.stringify(value))` is not the identity as `-0` is changed into `0` by `JSON.stringify`.
:::

**Signatures:**

- `fc.jsonValue()`
- `fc.jsonValue({depthSize?, maxDepth?, stringUnit?})`

**with:**

- `depthSize?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#depth-size-explained) — _how much we allow our recursive structures to be deep?_
- `maxDepth?` — default: `Number.POSITIVE_INFINITY` — _maximal depth for generated objects (Map and Set included into objects)_
- `stringUnit?` — default: `undefined` — _customize the set of characters being used by the `string` arbitrary_

**Usages:**

```js
fc.jsonValue();
// Examples of generated values:
// • true
// • {"^z8-b;+":false,"]j":-3.1403628101932246e-127,"|b.":null,"lc~z":0.13572705036575206,"}u&;O:n":"~X!_^,c0*"}
// • [null,false,null,null,true,null,-5.117109475756065e-41,false,null]
// • false
// • [null,true,true,"`l+$I","kSros",null]
// • …

fc.jsonValue({ stringUnit: 'binary' });
// Examples of generated values:
// • {"󐋚򲮃󺮞􍶈󂾓񅙎򼝄󒂁񌸩򌻜":null,"":[]}
// • {"rot__loo":true}
// • {"􏿱":"","񗆙":false,"򝞍󏡥𗊷":true,"򯟭񐼨񅠻񳺑":-6e-323,"򡯩񛨾":-2.876225581758874e-202,"򫋉":null}
// • {"򱶇򯥧󣆠󀂼򀗀𺃳𱓤󑬂":{}}
// • [null,null,null,null,null,null,true]
// • …

fc.jsonValue({ maxDepth: 0 });
// Examples of generated values: true, null, false, "Y3ho76G", "4!"…

fc.jsonValue({ maxDepth: 1 });
// Examples of generated values:
// • 1.1084525170506737e-156
// • [null,null,"Q;P?",true,null]
// • ["UKwDn/AX*",7.367087696747611e-90,"pv';4*_BU","U@7=7~:v",-5.1320442429180716e-297,null,null]
// • [null,"_",-4.808983581881553e-305,1.3122779113832298e-87,"<tiQ8",null]
// • true
// • …

fc.logStatistics(
  await fc.statistics(fc.jsonValue(), (v) => {
    function size(n) {
      if (Array.isArray(n)) return 1 + n.reduce((acc, child) => acc + size(child), 0);
      if (typeof n === 'object' && n) return 1 + Object.values(n).reduce((acc, child) => acc + size(child), 0);
      return 1;
    }
    const s = size(v);
    let lower = 1;
    const next = (n) => (String(n)[0] === '1' ? n * 5 : n * 2);
    while (next(lower) <= s) {
      lower = next(lower);
    }
    return `${lower} to ${next(lower) - 1} items`;
  }),
);
// Computed statistics for 10k generated values:
// For size = "xsmall":
// • 1 to 4 items..100.00%
// For size = "small":
// • 1 to 4 items....50.03%
// • 5 to 9 items....29.58%
// • 10 to 49 items..20.39%
// For size = "medium":
// • 50 to 99 items....34.41%
// • 1 to 4 items......34.18%
// • 10 to 49 items....25.17%
// • 100 to 499 items...6.07%
// • 5 to 9 items.......0.09%
// • …

fc.logStatistics(
  await fc.statistics(fc.jsonValue({ maxDepth: 2 }), (v) => {
    function size(n) {
      if (Array.isArray(n)) return 1 + n.reduce((acc, child) => acc + size(child), 0);
      if (typeof n === 'object' && n) return 1 + Object.values(n).reduce((acc, child) => acc + size(child), 0);
      return 1;
    }
    const s = size(v);
    let lower = 1;
    const next = (n) => (String(n)[0] === '1' ? n * 5 : n * 2);
    while (next(lower) <= s) {
      lower = next(lower);
    }
    return `${lower} to ${next(lower) - 1} items`;
  }),
);
// Computed statistics for 10k generated values:
// For size = "xsmall":
// • 1 to 4 items..100.00%
// For size = "small":
// • 1 to 4 items....50.29%
// • 5 to 9 items....33.06%
// • 10 to 49 items..16.65%
// For size = "medium":
// • 1 to 4 items......35.21%
// • 50 to 99 items....33.22%
// • 10 to 49 items....25.21%
// • 100 to 499 items...5.00%
// • 5 to 9 items.......1.36%
```

Resources: [API reference](/docs/api/functions/jsonValue).  
Available since 2.20.0.

## lorem

Lorem ipsum values.

**Signatures:**

- `fc.lorem()`
- `fc.lorem({maxCount?, mode?, size?})`

**with:**

- `maxCount?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — if `mode` is `"words"`: lorem ipsum sentence containing at most `maxCount` sentences, otherwise: containing at most `maxCount` words\_
- `mode?` — default: `"words"` — _enable sentence mode by setting its value to `"sentences"`_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.lorem();
// Examples of generated values:
// • "magna ullamcorper iaculis purus nec"
// • "lorem"
// • "eu semper lectus mauris sed in nulla non scelerisque massa enim cras"
// • "mauris arcu cras molestie"
// • "euismod"
// • …

fc.lorem({ maxCount: 3 });
// Examples of generated values: "duis enim nonummy", "consequat pharetra iaculis", "sollicitudin mi curabitur", "faucibus", "cursus sit"…

fc.lorem({ maxCount: 3, mode: 'sentences' });
// Examples of generated values:
// • "Nec, dolor congue vitae pellentesque orci amet."
// • "Amet augue metus nibh rhoncus nulla morbi dui sed ac. Aliquam massa, et vestibulum integer suscipit magna pellentesque nonummy. Mi tellus, posuere vestibulum nibh."
// • "Suscipit ullamcorper orci ipsum."
// • "Nulla elementum semper iaculis ligula mauris ipsum mauris, leo tincidunt. Nulla."
// • "Vitae. Dolor primis aenean convallis adipiscing mauris in odio ante. Massa, faucibus."
// • …
```

Resources: [API reference](/docs/api/functions/lorem).  
Available since 0.0.1.
