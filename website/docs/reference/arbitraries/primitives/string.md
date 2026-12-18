---
slug: /reference/arbitraries/primitives/string/
---

# String

Generate string values.

:::tip
If you want to join several strings together: refer to our [combiners section](/docs/reference/arbitraries/combiners/any/). We have some [built-in combiners working exclusively on string values](/docs/reference/arbitraries/combiners/string/).
:::

## string

String containing characters produced by the character generator defined for `unit`. By default, `unit` defaults to `'grapheme-ascii'`. Our `unit`s have been built from documents linked to the specifications of Unicode 15.

**Signatures:**

- `fc.string()`
- `fc.string({minLength?, maxLength?, size?, unit?})`

**with:**

- `unit?` — default: `'grapheme-ascii'` — _how to generate the characters that will be joined together to create the resulting string_
- `minLength?` — default: `0` — _minimal number of units (included)_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal number of units (included)_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.string();
// Examples of generated values: "y\"9#yB&$y~", "h]iD\"27;", "S", " ", "0"…

fc.string({ maxLength: 3 });
// Note: Any string containing up to 3 (included) characters
// Examples of generated values: "   ", "../", "D}", " ", "*"…

fc.string({ minLength: 3 });
// Note: Any string containing at least 3 (included) characters
// Examples of generated values: "   ", "~{$../../", "D}x", "*ufS7FkiH0r ~?", "y!\\\\"…

fc.string({ minLength: 4, maxLength: 6 });
// Note: Any string containing between 4 (included) and 6 (included) characters
// Examples of generated values: "zT~/~/", "?&&@", "length", "%o%o", " %|5"…

fc.string({ unit: 'grapheme' });
// Note: Any string made only of printable graphemes possibly made of multiple code points.
// With 'grapheme', minLength (resp. maxLength) refers to length in terms of graphemes (visual entities).
// As an example, "\u{0061}\u{0300}" has a length of 1 in this context, as it corresponds to the visual entity: "à".
// Examples of generated values: "0", "undefined", "length", ".*\"%* ", "𖮇⠢ੜ𛱨ʻⰴ𓋯𑴏ஈ𖧛"…

fc.string({ unit: 'grapheme-composite' });
// Note: Any string made only of printable graphemes.
// With 'grapheme-composite', minLength (resp. maxLength) refers to length in terms of code points (equivalent to visual entities for this type).
// Examples of generated values: "𱍊~/~/🭃𝙆", "__proto__", "length", "%o%o", " ,𪘀"…

fc.string({ unit: 'grapheme-ascii' });
// Note: Any string made only of printable ascii characters.
// With 'grapheme-composite', minLength (resp. maxLength) refers to length in terms of code units aka chars (equivalent to code points and visual entities for this type).
// Examples of generated values: "\\", "*8K", "=.${${", "l}5}9qex", " \"9!"…

fc.string({ unit: 'binary' });
// Note: Results in strings made of any possible combinations of code points no matter how they join between each others (except half surrogate pairs).
// With 'binary', minLength (resp. maxLength) refers to length in terms of code points (not in terms of visual entities).
// As an example, "\u{0061}\u{0300}" has a length of 2 in this context, even if it corresponds to a single visual entity: "à".
// Examples of generated values: "__proto__", "𒇖ᴣ󠓋򹕎󥰆󕃝󗅛񞙢򂓥񋂐", "𩚤񠉲", "󹶇񺓯𢊊񦺖", "񛜏񸚨󣀊󏋶裥󆗆"…

fc.string({ unit: 'binary-ascii' });
// Note: Results in strings made of any possible combinations of ascii characters (in 0000-007F range).
// With 'binary-ascii', minLength (resp. maxLength) refers to length in terms of code units aka chars (equivalent to code points for this type).
// Examples of generated values: "z%d\u0003gf", "M\u0006\fD!U\u000fXss", "length", "2G'szZ\u0016\"q", "\u00028$1\u0006"…

fc.string({ unit: fc.constantFrom('Hello', 'World') });
// Note: With a custom arbitrary passed as unit, minLength (resp. maxLength) refers to length in terms of unit values.
// As an example, "HelloWorldHello" has a length of 3 in this context.
// Examples of generated values:
// • ""
// • "HelloHello"
// • "HelloHelloWorldWorldHelloWorldWorldHelloHello"
// • "WorldHelloWorldHelloHelloWorldWorldHelloHelloHello"
// • "WorldWorldHelloHelloHelloHelloHelloHelloWorld"
// • …
```

Resources: [API reference](/docs/api/functions/string).  
Available since 0.0.1.
