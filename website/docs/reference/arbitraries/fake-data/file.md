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
// • "[\"oU6LT>'\",{\"Z#YU\":true,\"Pc#B\":null,\">*49wq&B1\":null,\"n=\":\"CZTPpisxH\",\"u`)})\":\"_a-\",\"\":null,\"dY~Dn>k\":true,\"=nC#&uS5l%\":\"0\\\"j-o,JV\"},[[],\"EfS;\\\"k'\",false]]"
// • "\"al[->g\""
// • "null"
// • "0"
// • "[null,-1.5485504457576672e+192,null,{},-1.417727947024272e-287,null,null,null]"
// • …

fc.json({ stringUnit: 'binary' });
// Examples of generated values:
// • "true"
// • "[{\"􆟂𝵑񜘶󏷿󎌗𠮠󬫁鍛񥚓񚮾\":[],\"񡐻𿝚󀀊񆲽񩾸򡐚񔸵𛖉󆻬񸣸\":{},\"雹򍲒󹖁𺰚󁢷񉽿󯹮𩩿\":1.018007307880622e-58},{\"񏯉󥐏\":false,\"陑񆶹𰰃\":[],\"񽀴򐂿􁭭ꃛ󖽹􇯥􉋾\":\"\",\"󕕞󰒬򌼚񍈀򞑡򈩴\":false,\"𥞮𴗫󭼫\":\"􋔝𣒗󭐿\",\"◁𴤵󳰜𦜗񙔢𲩐􂚵񢯢󉑣𧒂\":\"򒭹򣨜񮷂񨗚򜡳򩎭脟򹰵񆴶\",\"򹱷\":true},-1.416868484023308e-63,null]"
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
// • "1.9779698734987123e-82"
// • "[\"v!56\",true,{},true,1.294267936970972e+59,{},3.120825108816049e-235]"
// • "-2.0946368227800737e+288"
// • "{\"valueOf\":{\"Cu2[ '}\":null,\"u\":null,\" \":1.7976931348623157e+308,\"+@\":null,\"eS\":6.115825532585935e-263,\"\\\"y^6Y\":false,\"dc{T\":false,\"{b*Ow\":[]},\"+yN`HsBaY\":[],\".f[*vo\":[[],[],{}]}"
// • "{\"5\":[null,[],1.6520984130948745e+39,false,3.565749886076134e+238],\"L|hZ\":{},\"~(\":{},\"4jKldvae;X\":\"(bvLV5Q\",\"\":1.267307532296178e-55}"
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
// • [{},{".`1Y":null,"":"c>u(_5","z":"E\\~zB^B","HZM9R<-RA":true,"FI88='":null,"$":"x`","r4":-207.48134248014782,">6)\\<\"ZNM":"92PP;Icocb","`Cv":false}]
// • false
// • [null,true,true,"`l+$I","kSros",null]
// • …

fc.jsonValue({ stringUnit: 'binary' });
// Examples of generated values:
// • {"󐋚򲮃󺮞􍶈󂾓񅙎򼝄󒂁񌸩򌻜":null,"":[]}
// • {"󠣈𲃭":null,"􏼺񢍃󤋐󩝌󛹅򾶤𷢱򖸮𽶑":"󛔃𤻧񞅖󽚪딿񬿎󇃡򸻛򠻔󭟧","񩪙󻇓":-1.7747824624786926e-217,"򽜶󏗶񁎠𞨪":null,"񴂍𑛡􋻧𶸊񗱺󚨝򄓐󠟋󷜬":false}
// • {"򥠷":null,"򄗶򬴜񽪼":[],"򵧆󊶬󱚜񺆞򧄲򝞍󏡥𗊷򄷥":1.8966585788571038e+304,"defi":"\u0005񗷤񪅮򳛟𴷠󉥚\u0001񝚃\r\n","񰥭􌋦򾽡𔯛򒿩󝢡𬥘捯򇽩":false,"":"󖧯󸊞񨛎𞙖󎥘𺁆󧙜񉹊𯾯","\f􏿻":true,"񂏀":[]}
// • {"򱶇򯥧󣆠󀂼򀗀𺃳𱓤󑬂":{}}
// • [true,{"𡺉":-26234181.826592408,"ㅙ󾭽󮩪񟪛󮟁距񅉛􆡈񇈨򿦅":null,"񚜼𫓲璝򗪭򢘡𰋮𖤸":1.48811436300331e-132,"􅥽󴹴񟗧񦚩":"󤏕񧀶","":1.2189214074886491e+290,"󵩒񸾸򞤳򥭨󻻶򱁟󐷂":null,"򟂒":null,"󬧒򹥟󩙏򎎏񟤨󨏟񚢗񌝨񎸦":7.170172673247772e-132},{"򼨈񵄗򇟀𙘗񍆐򶫪򈈉󴙮񍈶":null}]
// • …

fc.jsonValue({ maxDepth: 0 });
// Examples of generated values: true, null, false, "prototype", "L4)5M"…

fc.jsonValue({ maxDepth: 1 });
// Examples of generated values: -73.2, [null,"co",null], [null,null], [null,"_",-4.808983581881553e-305,1.3122779113832298e-87,"<tiQ8",null], true…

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
// • 1 to 4 items....50.22%
// • 5 to 9 items....29.76%
// • 10 to 49 items..20.02%
// For size = "medium":
// • 50 to 99 items....34.37%
// • 1 to 4 items......34.33%
// • 10 to 49 items....24.97%
// • 100 to 499 items...6.18%
// • 500 to 999 items...0.08%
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
// • 1 to 4 items....50.63%
// • 5 to 9 items....32.80%
// • 10 to 49 items..16.57%
// For size = "medium":
// • 1 to 4 items......35.42%
// • 50 to 99 items....33.01%
// • 10 to 49 items....25.34%
// • 100 to 499 items...4.89%
// • 5 to 9 items.......1.34%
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
// • "Nec, dolor congue vitae pellentesque orci amet."
// • "Amet augue metus nibh rhoncus nulla morbi dui sed ac. Aliquam massa, et vestibulum integer suscipit magna pellentesque nonummy. Mi tellus, posuere vestibulum nibh."
// • "Ullamcorper orci ipsum diam ultrices convallis mollis, ullamcorper. Vitae faucibus bibendum ligula."
// • "Elementum semper iaculis ligula mauris ipsum mauris. Cursus massa nulla semper feugiat, sed scelerisque."
// • "Vitae. Dolor primis aenean convallis adipiscing mauris in odio ante. Massa, faucibus."
// • …
```

Resources: [API reference](/docs/api/functions/lorem).  
Available since 0.0.1.
