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
// Examples of generated values: "", "J7B8AB/V89==", "3H9Pr5M=", "bv6z", "V/GSu73r"…

fc.base64String({ maxLength: 8 });
// Note: Any base64 string containing up to 8 (included) characters
// Examples of generated values: "f3A+nr==", "37/7", "", "wC9q", "BLop9YK="…

fc.base64String({ minLength: 8 });
// Note: Any base64 string containing at least 8 (included) characters
// Examples of generated values: "f3A+nrd9UefIFrD27/==", "7/7+S88//DE/6M9QPAFg", "9refalueODsnam==", "toString", "callerkeyC8="…

fc.base64String({ minLength: 4, maxLength: 12 });
// Note: Any base64 string containing between 4 (included) and 12 (included) characters
// Examples of generated values: "YQ7D/IU8fE+2", "tjhMHtq9", "property", "9lm8Vx7bBF==", "roto"…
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
// Examples of generated values:
// • "[\"U6L\",[\"#\",null,true,null,\"\\\"\",-9.921161897668954e+101,null,1.2752607406349334e+162,-8e-323,false],{}]"
// • "\"al[->g\""
// • "null"
// • "-5e-323"
// • "[null,8.584554868139147e+74,{},null,true,null,null,null]"
// • …

fc.json({ stringUnit: 'binary' });
// Examples of generated values:
// • "true"
// • "[{\"𠮠鍛񚮾𥢒􏿭􏿼􏿶􏿳\\u0012\":2.5e-323,\"�󐥓\\u000f\\t\\u000e𝠠􏿵\":2.548246953333635e-39,\"na\":null,\"񤒂\":2.278665344536236e+61,\"󳰜𦜗񙔢𲩐\":\"񏂾򧻚𤪴򒭹򣨜񮷂\",\"񆴶􏿼\\u0005񻄩􏿰\":true,\"__l\":-5.486549288643476e-47,\"key\":\"⿛\",\"񧄤\":\"\\u0012\\u0006򙧟\",\"򂛩􏿹\":null},false,null,\"񀡲\\u0010􏿳\\u0012󰤻\\u0014\"]"
// • "[[],[],true]"
// • "false"
// • "{}"
// • …

fc.json({ maxDepth: 0 });
// Examples of generated values: "null", "\"T\"", "-1.6050118268310372e-215", "true", "\"Ep\""…

fc.json({ maxDepth: 1 });
// Examples of generated values: "{\"V~<\\\"#}\":\"apply\"}", "{\"DZ&2@~yE\":4.016561322014934e-232}", "null", "true", "{}"…

fc.json({ depthSize: 'medium' });
// Examples of generated values:
// • "4.4e-323"
// • "[\"y\\\"\",null,-7.2488213247700825e+146,-6.4e-323,null,\"~\",\"B\"]"
// • "5e-323"
// • "{\"valueOf\":{\"Cu2[ '}\":null,\"u\":null,\" \":-3.513352379596904e-60,\"\":false,\"&* ~o\":[],\"^6Y\":false,\"dc{T\":false,\"{b*Ow\":[]},\"+yN`HsBaY\":[],\".f[*vo\":[[],[],{}]}"
// • "{\"5\":[true,-1.7976931348623147e+308,\"key\",null,null,1.7976931348623137e+308],\"\":{},\"refl \":[],\"U(bvLV5Q<X\":null,\"8-SV3md\":[{},false,\"valueOf\",false,-1.4992080954141423e-34,-1.7976931348623137e+308]}"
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
// • {"a":false,"&{v%":true,"O}u&;O":"ef","^69fY8G[M":false,"^%":null,"iC":-2.11992523062418e-82,"F%]8l0g6|":null}
// • [{},{"length{":false,"zzvjCE\\":5.4e-323,"x":"eqHZM9R","L":false," $||4yw}":"7&\"","":"`Cv","B_":4.4e-323,"N0#GK|":true,"+lT=C_W#B":true}]
// • false
// • [null,true,true,"l+$I-qVkSr",false,null]
// • …

fc.jsonValue({ stringUnit: 'binary' });
// Examples of generated values:
// • {"ref":[null,null,[]],"󯆇񡑡󞁒򱏿󈌰򻄅":"􍛤𤀬񧠰󴐔򀮃𜂱򴅺񰁂"}
// • {"_":[],"򾶤𷢱򖸮𽶑󹬰󟀞𗓺":null,"􏿫􃓌\b":{"񴂍𑛡􋻧𶸊񗱺󚨝򄓐󠟋󷜬":false,"𚔴򛼲󁝥󦁕捽򍼄":false},"key":null,"":false}
// • {"򥠷":null,"򄗶򬴜񽪼":[],"򵧆󊶬󱚜񺆞򧄲򝞍󏡥𗊷򄷥":1.8966585788571038e+304,"defi":"\u0005񗷤񪅮򳛟𴷠󉥚\u0001񝚃\r\n","񰥭􌋦򾽡𔯛򒿩󝢡𬥘捯򇽩":false,"":"󖧯󸊞񨛎𞙖󎥘𺁆󧙜񉹊𯾯","\f􏿻":true,"񂏀":[]}
// • {"l􏿻property":[null,-5e-324,"򸒃󣩵񬨓𧮕򆿪񧖬􆀙",true,"𮗘򎊖􇟐󆏡炠򟅘𬨟𨷄𕗣",[]]}
// • [true,{"":-5.4e-323,"􆡈\u0006򑗚􏿷򢘡\u0011󗙺񜓽󴹴񦚩":"񧀶𘕺󲶉񝃵񎏺󅋥𽠩","ref":null,"򟂒":null,"񟤨񚢗�":null,"򸷂񲼋򂩳󐂩򼨈񵄗򇟀𙘗񍆐":[],"𸢻":null,"caller":"na"},[]]
// • …

fc.jsonValue({ maxDepth: 0 });
// Examples of generated values: true, null, false, "prototype", "L4)5M"…

fc.jsonValue({ maxDepth: 1 });
// Examples of generated values: 1.1084525170506737e-156, [null,"co",null], [null,null], [null,"!",null,true,"tc~X0Y",1.797693134862313e+308], true…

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
// • 1 to 4 items....50.36%
// • 5 to 9 items....29.88%
// • 10 to 49 items..19.76%
// For size = "medium":
// • 1 to 4 items......34.32%
// • 50 to 99 items....34.24%
// • 10 to 49 items....25.16%
// • 100 to 499 items...6.15%
// • 5 to 9 items.......0.10%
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
// • 1 to 4 items....50.64%
// • 5 to 9 items....32.91%
// • 10 to 49 items..16.45%
// For size = "medium":
// • 1 to 4 items......35.46%
// • 50 to 99 items....32.92%
// • 10 to 49 items....25.36%
// • 100 to 499 items...4.93%
// • 5 to 9 items.......1.33%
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
// Examples of generated values: "duis enim nonummy", "consequat pharetra iaculis", "sollicitudin mi curabitur", "faucibus", "cursus sit ac"…

fc.lorem({ maxCount: 3, mode: 'sentences' });
// Examples of generated values:
// • "Congue vitae pellentesque orci amet aliquam eleifend ultricies felis dolor."
// • "Augue metus nibh rhoncus nulla morbi dui sed ac nec. Et. Magna pellentesque nonummy id."
// • "Ullamcorper orci ipsum diam ultrices convallis mollis, ullamcorper. Vitae faucibus bibendum ligula."
// • "Elementum semper iaculis ligula mauris ipsum mauris. Cursus massa nulla semper feugiat, sed scelerisque."
// • "Dolor primis aenean convallis adipiscing mauris in odio ante. Faucibus, amet. Curabitur primis pharetra purus."
// • …
```

Resources: [API reference](/docs/api/functions/lorem).  
Available since 0.0.1.
