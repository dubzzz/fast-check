---
slug: /reference/arbitraries/fake-data/identifier/
---

# Identifier

Generate identifier values.

### ulid

ULID values.

**Signatures:**

- `fc.ulid()`

**Usages:**

```js
fc.ulid();
// Examples of generated values:
// • "6BPHPQZ5A100000004TETDA5DY"
// • "7ZZZZZZZZ3AEN9Y1B40000000N"
// • "1CY7GQ5NJF7KS0Y7Y4ZZZZZZZQ"
// • "62A6EDSKP1JYCD6TQV668R4PVM"
// • "7CADBB44RTZBKB6KBH4YXQRAZR"
// • …
```

Resources: [API reference](/docs/api/functions/ulid).  
Available since 3.11.0.

### uuid

UUID values including versions 1 to 5 and going up to 15 when asked to.

**Signatures:**

- `fc.uuid()`
- `fc.uuid({version?})`

**with:**

- `version` — default: `[1,2,3,4,5,6,7,8]` — _version or versions of the uuid to produce: 1, 2, 3, 4, 5... or 15. By default, we only produce UUIDs with versions being officially assigned, ie. from 1 to 8_

**Usages:**

```js
fc.uuid();
// Examples of generated values:
// • "5ff92bac-e3f2-7afb-8b20-2254b7902e27"
// • "fffffff9-44a1-7a60-bfff-ffe2642ef399"
// • "5d4b8a3c-12cd-7873-8000-001a00000004"
// • "c4388688-2ffb-445a-98d3-6afba08e1e61"
// • "31361d88-fff6-8fff-981a-470fbb7c2bf8"
// • …

fc.uuid({ version: 4 });
// Examples of generated values:
// • "ffffffe7-fae7-4283-8adb-069e91ce1b38"
// • "a2b560ea-ffe7-4fff-a2b5-60eaa2b560ea"
// • "2543c713-6705-4bdd-bfe3-0669d6ee4e9a"
// • "5149d56b-ffed-4fff-8b2b-e3ae5149d56b"
// • "fffffff2-9485-4d89-bfff-ffec00000000"
// • …

fc.uuid({ version: [4, 7] });
// Examples of generated values:
// • "00000005-1e9e-4e6e-bfff-fffbfffffff1"
// • "0000001b-fffa-7fff-8ae9-01535762febb"
// • "00000016-9714-7ca9-9003-de96d8957794"
// • "675d72f1-0003-4000-bfff-ffe60000001b"
// • "73051005-000d-4000-bfff-fff496517cc4"
// • …
```

Resources: [API reference](/docs/api/functions/uuid).  
Available since 1.17.0.
