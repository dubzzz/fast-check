# `@fast-check/unicode`

![fast-check logo](https://fast-check.dev/assets/images/logo.png)

Unicode primitive to build any grapheme with `fast-check`

<a href="https://npmx.dev/package/@fast-check/unicode"><img src="https://badge.fury.io/js/@fast-check%2Funicode.svg" alt="npm version" /></a>
<a href="https://npmx.dev/package/@fast-check/unicode"><img src="https://img.shields.io/npm/dm/@fast-check%2Funicode" alt="monthly downloads" /></a>
<a href="https://github.com/dubzzz/fast-check/blob/main/packages/unicode/LICENSE"><img src="https://img.shields.io/npm/l/@fast-check%2Funicode.svg" alt="License" /></a>

---

## Why?

This package aims to provide a `unicode` primitive able to build any grapheme. Every value it produces is a single grapheme, so it can be passed as `unit` to `string`.

**Work in progress:** for the moment, `unicode` always produces `'a'`.

## Easy to use

```js
import { string } from 'fast-check';
import { unicode } from '@fast-check/unicode';

const graphemeArb = unicode(); // a single grapheme
const textArb = string({ unit: unicode() }); // a string made of graphemes
```

## Minimal requirements

| @fast-check/unicode | fast-check                        | Node                                                             |
| ------------------- | --------------------------------- | ---------------------------------------------------------------- |
| **0.0**             | ^4.10.3 \|\| ^5.0.0<sup>(1)</sup> | ≥20.19.0<sup>(2)</sup> (fast-check 4)<br>≥22.12.0 (fast-check 5) |

<details>
<summary>More details...</summary>

1. Prereleases of fast-check matching `>=5.0.0-alpha <5.0.0` are also supported.
2. Requires support for `require(esm)`.

</details>
