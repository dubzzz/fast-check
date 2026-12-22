---
slug: /reference/arbitraries/combiners/string/
---

# String

Combine and enhance existing string arbitraries.

## stringMatching

String matching the passed regex.

**Signatures:**

- `fc.stringMatching(regex)`
- `fc.stringMatching(regex, {maxLength?, size?})`

**with:**

- `regex` — _the regex to be matched by produced strings_
- `maxLength?` — default: `0x7fffffff` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _maximal number of characters (included): code-points with the `u` or `v` flag, UTF-16 code units otherwise_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.stringMatching(/\s(html|php|css|java(script)?)\s/);
// Note: The regex does not contain ^ or $ assertions, so extra text could be added before and after the match
// Examples of generated values: "ca php\f", "鐖屑戋ㄎ鐓絏Ꮕ php \b欳\u0003\u0001", "꓁햍뵵เ html __", "\u0003 php ", "壙 css �೼ኦ"…

fc.stringMatching(/\bcat\b/);
// Note: Regex matching "cat" as a whole word, the characters right before and after it are never word characters
// Examples of generated values: "cat￱￱\u0000", "cat⎛ᖫ憛�ࣦ坾", "cat㣃Ꚗ⧅", "촞ᇔ⩡傒胀녠鯑ݻ歇\bcat\u0004⍻", "cat"…

fc.stringMatching(/^rgb\((?:\d|[1-9]\d|1\d\d|2[0-5]\d),(?:\d|[1-9]\d|1\d\d|2[0-5]\d),(?:\d|[1-9]\d|1\d\d|2[0-5]\d)\)$/);
// Note: Regex matching RGB colors
// Examples of generated values: "rgb(237,2,6)", "rgb(7,3,9)", "rgb(257,23,251)", "rgb(168,0,46)", "rgb(253,230,41)"…

fc.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-[12345][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
// Note: Regex matching UUID
// Examples of generated values:
// • "fd606aa1-b53b-1c7b-9e2f-1e2c1ff1b8e9"
// • "e74cec0b-bd5a-4dba-96a9-edbfa9c1a198"
// • "fcccdcf3-908e-5179-adce-7ebae72c12dc"
// • "0eab1fab-5bc2-336c-9ccb-a3fecbe72ee2"
// • "bb3073ee-2283-2538-ba0c-1b976ebb9610"
// • …

fc.stringMatching(
  /^(?:\d|[1-9]\d|1\d\d|2[0-5]\d)\.(?:\d|[1-9]\d|1\d\d|2[0-5]\d)\.(?:\d|[1-9]\d|1\d\d|2[0-5]\d)\.(?:\d|[1-9]\d|1\d\d|2[0-5]\d)$/,
);
// Note: Regex matching IP v4, we rather recommend you to rely on `fc.ipV4()`
// Examples of generated values: "226.0.4.60", "206.0.2.114", "57.189.32.85", "136.58.16.112", "0.18.225.147"…

fc.stringMatching(/^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/, { maxLength: 10 });
// Note: Regex matching very simple email addresses, but we ask for no more than 10 characters for generated email addresses
// Examples of generated values: "G9-_+@-1..", "U05@--1.yK", "+@tW.dfw", "_@u..t", "dal@2-Z..8"…

fc.stringMatching(/^\p{Emoji}$/u);
// Note: Regex matching a single Emoji character via a Unicode property escape
// Warning: Generated values depend on the Unicode version of your runtime; replaying a seed across different runtimes may produce different results when relying on \p{...}
// Examples of generated values: "😹", "🫲", "1", "2", "🫱"…

fc.stringMatching(/^\p{Uppercase_Letter}\p{Lowercase_Letter}+$/u);
// Note: Regex matching a capitalized word
// Warning: Generated values depend on the Unicode version of your runtime; replaying a seed across different runtimes may produce different results when relying on \p{...}
// Examples of generated values: "Cẜѥթℏ𝑗ᾤỡꚉứꮚȭ", "Hcųᶏϊ𞤿h", "Ҁ𝘪ừ𐐬", "Ꙍḛứꬻx𞤰", "I𝕦ҩꝅﬄ"…

fc.stringMatching(/^[\p{Script_Extensions=Greek}&&\p{Letter}]+$/v);
// Note: Regex matching a Greek word, via a set intersection only available with the v flag
// Warning: Generated values depend on the Unicode version of your runtime; replaying a seed across different runtimes may produce different results when relying on \p{...}
// Examples of generated values: "ᵠΏͶΌψῶΌ", "ᾖ", "ξΨ", "Ρό", "ᾳῊἲᾇ"…

fc.stringMatching(/^\p{RGI_Emoji_Flag_Sequence}$/v);
// Note: Regex matching a flag emoji, via a property of strings only available with the v flag
// Warning: Generated values depend on the Unicode version of your runtime; replaying a seed across different runtimes may produce different results when relying on \p{...}
// Examples of generated values: "🇲🇾", "🇲🇲", "🇲🇶", "🇲🇿", "🇻🇳"…
```

Some constraints are hard to express with a single regex.
For example, valid email addresses that also have a certain length (see [#5562](https://github.com/dubzzz/fast-check/issues/5562)).
One option is to add a `filter`:

```js
// generates email addresses with 10-20 characters:
fc.stringMatching(emailRegex).filter((email) => 10 <= email.length && email.length <= 20);
```

This always works but can become slow if `filter` has to reject many generated string.
Another option is to use a library like [regex-utils](https://github.com/gruhn/regex-utils)
that can combine multiple regex into one:

```js
import { intersection } from '@gruhn/regex-utils';

// specify the length constraint as a dedicated regex:
const lengthRegex = /^.{10,20}$/;

fc.stringMatching(
  // combine both regex into a single one:
  intersection(emailRegex, lengthRegex),
);
```

Resources: [API reference](/docs/api/functions/stringMatching).  
Available since 3.10.0.

## mixedCase

Switch the case of characters generated by an underlying arbitrary.

**Signatures:**

- `fc.mixedCase(stringArb)`
- `fc.mixedCase(stringArb, {toggleCase?, untoggleAll?})`

**with:**

- `stringArb` — _arbitrary producing random strings_
- `toggleCase?` — default: _try `toUpperCase` on the received code-point, if no effect try `toLowerCase`_ — _custom toggle case function that will be called on some of the code-points to toggle the character_
- `untoggleAll?` — default: `undefined` — _transform a string containing possibly toggled items to its untoggled version, when provided it makes it possible to shrink user-definable values, otherwise user-definable values will not be shrinkable BUT values generated by the framework will be shrinkable_

**Usages:**

```js
fc.mixedCase(fc.array(fc.constantFrom('a', 'b', 'c')).map((cs) => cs.join('')));
// Examples of generated values: "cAcCcCCC", "", "CBCbCAbA", "AAcaABab", "Cc"…

fc.mixedCase(fc.constant('hello world'));
// Examples of generated values: "HEllO wOrLd", "hElLo WoRLD", "hELlo woRlD", "helLO WOrLd", "HEllo wOrld"…

fc.mixedCase(fc.constant('hello world'), {
  toggleCase: (rawChar) => `UP(${rawChar})`,
  // untoggleAll is optional, we use it in this example to show how to use all the options together
  untoggleAll: (toggledString) => toggleString.replace(/UP\((.)\)/g, '$1'),
});
// Examples of generated values:
// • "UP(h)elUP(l)o UP(w)UP(o)rUP(l)UP(d)"
// • "UP(h)eUP(l)UP(l)UP(o) UP(w)oUP(r)UP(l)UP(d)"
// • "UP(h)UP(e)lUP(l)UP(o)UP( )UP(w)UP(o)UP(r)ld"
// • "UP(h)elUP(l)oUP( )UP(w)orUP(l)UP(d)"
// • "helUP(l)o UP(w)orlUP(d)"
// • …

fc.mixedCase(fc.constant('🐱🐢🐱🐢🐱🐢'), {
  toggleCase: (rawChar) => (rawChar === '🐱' ? '🐯' : '🐇'),
});
// Examples of generated values: "🐯🐇🐱🐢🐯🐢", "🐱🐇🐱🐇🐯🐇", "🐱🐢🐯🐢🐱🐢", "🐱🐢🐱🐇🐯🐢", "🐱🐢🐯🐢🐱🐇"…
```

Resources: [API reference](/docs/api/functions/mixedCase).  
Available since 1.17.0.
