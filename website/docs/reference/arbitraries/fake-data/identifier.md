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
// • "000000000NZZZZZZZHRT5J08JM"
// • "000000000610RBAM7VAH96KFAJ"
// • "2VXXEMQ2HWRSNWMP9P6ZBN4RVT"
// • "15RQ23H1M800000013000002QV"
// • "6QV4RKC7C80000001300000000"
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
// • "00000015-ffe1-8fff-9e22-b87980000001"
// • "00000002-9cb9-50ab-aa60-44a15269bd52"
// • "87a8e397-0008-1000-abca-59366308e172"
// • "17983d5d-ffff-8fff-8000-0005000001fb"
// • "7da15579-131a-66b2-8238-1457181a470f"
// • …

fc.uuid({ version: 4 });
// Examples of generated values:
// • "bf056174-0000-4000-8000-00197d6cb851"
// • "00000000-0016-4000-8e6f-811a0463421b"
// • "00000019-1aef-4c3c-800e-2041dbc225db"
// • "ffffffff-d56b-4149-bb92-61f5849f0917"
// • "0000001a-7152-4770-8d89-948500000015"
// • …

fc.uuid({ version: [4, 7] });
// Examples of generated values:
// • "efc199b0-0008-4000-ae6e-1e9e9890648f"
// • "d98ed75c-0015-4000-8000-001dadb9cb99"
// • "0000007f-dccb-4007-8000-000700000003"
// • "8b8e8b89-251e-78e7-97b4-6a610000001e"
// • "89ab8b41-5804-701b-88c4-bdf0f67a6ccf"
// • …
```

Resources: [API reference](/docs/api/functions/uuid).  
Available since 1.17.0.
