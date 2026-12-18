---
slug: /reference/arbitraries/fake-data/internet/
---

# Internet

Generate internet related values.

### ipV4

IP v4 addresses.

**Signatures:**

- `fc.ipV4()`

**Usages:**

```js
fc.ipV4();
// Examples of generated values: "172.242.84.39", "249.161.254.153", "60.205.2.4", "136.251.251.97", "136.255.15.248"…
```

Resources: [API reference](/docs/api/functions/ipV4).  
Available since 1.14.0.

### ipV4Extended

IP v4 addresses including all the formats supported by WhatWG standard (for instance: 0x6f.9).

**Signatures:**

- `fc.ipV4Extended()`

**Usages:**

```js
fc.ipV4Extended();
// Examples of generated values: "4.0xa1.0xfe.0x79", "87.0x7b.1.0x6", "0227.150.3.0x6", "0374.0xd0.2", "0x1ed7207"…
```

Resources: [API reference](/docs/api/functions/ipV4Extended).  
Available since 1.17.0.

### ipV6

IP v6 addresses.

**Signatures:**

- `fc.ipV6()`

**Usages:**

```js
fc.ipV6();
// Examples of generated values:
// • "::94d:7c7:23b:92:a37f:141.3.5.55"
// • "161:1650:3:0157:2:0:0:81"
// • "::2.4.255.248"
// • "2d:2d:ae80:ae80:ae80:230:6.7.165.6"
// • "71f5:b::03:ffb7:251.1.2.4"
// • …
```

Resources: [API reference](/docs/api/functions/ipV6).  
Available since 1.14.0.

### domain

Domain name values with extension.

Following RFC 1034, RFC 1123 and WHATWG URL Standard.

**Signatures:**

- `fc.domain()`
- `fc.domain({size?})`

**with:**

- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.domain();
// Examples of generated values: "fae.wo", "p.s.snp", "r.sc", "e.uf9ze8vcq.ph", "48ia.ng"…

fc.domain({ size: '-1' });
// Note: Generate smaller domain name compared to default. As default size is 'small' (if unchanged), it is equivalent to 'xsmall'
// Examples of generated values: "af.67.cx", "hs3.ud", "wa5.6.xam", "ak.hj", "6f.ca"…

fc.domain({ size: '+1' });
// Note: Generate larger domain name compared to default. As default size is 'small' (if unchanged), it is equivalent to 'medium'
// Examples of generated values:
// • "aaa97ee77f-dc9iii0bf-ccbb9d999mddi1icc99rrcc---eeeer9ic6v998m7g.womc3bfd66larcbs0i9hxfb.e7.4keb9-ccccc1ccpq33c3c8ccce7ddc55vcfafppbd99eseee4.b58lh3r1bjg53tmm2pkclefslq5yo4ac4id-b9kh1zq8rsvbz.bxmdv"
// • "hsqw8csm6fqkxx-m8bfki5x9ha3b1xwkcrb8434om2a6k.iggl02udkofh9ejc82r0n9d1j3iiebb03htjchbcm4.vrpz5ykhbgw9w70ngv5fibddr0.h4z59i4jgozqyweaiqmsnb1g-xyukd1p56b9rube6bygqql-bix8c1hhe9zl.jzh73innxd9by63zqpgapervfj2tfay9a1yzo1.lxwdcovzuwq"
// • "wa1rmog9vzegsnc0s08c9mw8xhtzi.lczv51ng2.qgrbojlaweyi0dssmu5ynrdo4m2rph-zrmmkmexuives2-33kbu8r5flthpuew1.0hvuvunrwxm46ep19q0g.91z9lzm0o3bk8khhqdfb32lloo.l0ul57f3i6ez24u47taregkn6c95mrx.drgcjivmedhkk"
// • "ak.ot2f0nz5gyxygckr4zni-1zb9xxpnd6n7.fcnamemlengthmth35krefnamekey3end27i7call-bindalargr.refcalla"
// • "63b.ecallenamelydeconstructorcacallerefxestructrprota.ref"
// • …
```

Resources: [API reference](/docs/api/functions/domain).  
Available since 1.14.0.

### webAuthority

Web authority values.

Following RFC 3986.

**Signatures:**

- `fc.webAuthority()`
- `fc.webAuthority({withIPv4?, withIPv4Extended?, withIPv6?, withPort?, withUserInfo?, size?})`

**with:**

- `withIPv4?` — default: `false` — \_enable ip v4
- `withIPv4Extended?` — default: `false` — _enable ip v4 extended_
- `withIPv6?` — default: `false` — _enable ip v6_
- `withPort?` — default: `false` — _enable port_
- `withUserInfo?` — default: `false` — _enable user info_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.webAuthority();
// Examples of generated values: "h.pv", "3f8e.8g59kqb.ccc", "tpzzy.9cfnzyslkda8.key", "9sqfobh1f.bz", "fhbhlstwod38.9.xr"…

fc.webAuthority({
  withIPv4: true,
});
// Examples of generated values: "4.86.5.93", "196.254.199.121", "g244rr1edd.ifj", "250.252.9.66", "rzm8ygs.ede"…

fc.webAuthority({
  withIPv4Extended: true,
});
// Examples of generated values: "ne.btz5wag0u3oa.ez", "wnamec.pr", "0215.7.86.86", "7.03427633", "65v-qzqab.nl28y.bdd"…

fc.webAuthority({
  withIPv4: true,
  withIPv4Extended: true,
  withIPv6: true,
  withPort: true,
});
// Examples of generated values: "tcbg.ccc:35001", "0x3.0xb:38136", "0x7f.7.0372.65:65525", "2498828715:50719", "108.91.232.223"…
```

Resources: [API reference](/docs/api/functions/webAuthority).  
Available since 1.14.0.

### webFragments

Fragments to build an URI.

Fragment is the optional part right after the # in an URI.

**Signatures:**

- `fc.webFragments()`
- `fc.webFragments({size?})`

**with:**

- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.webFragments();
// Examples of generated values: "call", "%E6%85%97kE=%F3%B1%B3%80%F0%9D%A2%B8huu", "", "?x%F1%80%9F%8Cti.k", "%F0%A1%85%AFR%F1%8F%B1%86rQ"…
```

Resources: [API reference](/docs/api/functions/webFragments).  
Available since 1.14.0.

### webPath

Web path.

Following the specs specified by RFC 3986 and WHATWG URL Standard.

**Signatures:**

- `fc.webPath()`
- `fc.webPath({size?})`

**with:**

- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.webPath();
// Examples of generated values: "/", "", "//7/m////M/v//y", "/'//%F4%87%81%B9/B/~/e//P//", "/!///=//%F0%A3%AE%AF/5/y/E/"…

fc.webPath({ size: '+1' });
// Examples of generated values:
// • "/Emly,:rO%13n//key/y//590S2JqQt/lengthn"
// • "/f/b"
// • "/+S%D6%93%F2%97%A8%93~///w4Rw/0&nSQq7Yt/rc*fd"
// • "/@H%F4%8A%91%BFZR:%F2%BA%A7%96O4/%F3%98%90%B8y%F1%B6%96%83+uv%F2%9F%B0%BFf/+/.F%F0%B1%89%88aE%F1%88%A7%BA/~/"
// • ""
// • …
```

Resources: [API reference](/docs/api/functions/webPath).  
Available since 3.3.0.

### webQueryParameters

Query parameters to build an URI.

Query parameters part is the optional part right after the ? in an URI.

**Signatures:**

- `fc.webQueryParameters()`
- `fc.webQueryParameters({size?})`

**with:**

- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.webQueryParameters();
// Examples of generated values: "%F0%BC%9A%AELjnQGl,NK", "ototypeC%F0%BD%82%A7", "q", "ta@J:QS%E2%82%BEa", "1=eJ@5ic1"…
```

Resources: [API reference](/docs/api/functions/webQueryParameters).  
Available since 1.14.0.

### webSegment

Web URL path segment.

**Signatures:**

- `fc.webSegment()`
- `fc.webSegment({size?})`

**with:**

- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.webSegment();
// Examples of generated values: "iiia", "", "N)", "1FBtTF1GX", "V:%F2%96%A2%A1$PV4Yq"…
```

Resources: [API reference](/docs/api/functions/webSegment).  
Available since 1.14.0.

### webUrl

Web URL values.

Following the specs specified by RFC 3986 and WHATWG URL Standard.

**Signatures:**

- `fc.webUrl()`
- `fc.webUrl({authoritySettings?, validSchemes?, withFragments?, withQueryParameters?, size?})`

**with:**

- `authoritySettings?` — default: `{}` — _[constraints](/docs/api/interfaces/WebAuthorityConstraints) on the web authority_
- `validSchemes?` — default: `['http', 'https']` — _list all the valid schemes_
- `withFragments?` — default: `false` — _enable fragments_
- `withQueryParameters?` — default: `false` — _enable query parameters_
- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.webUrl();
// Examples of generated values: "http://a54.a54.gu/Z//b", "https://l8nrr0b.hjj", "http://s.ote//6/%F0%90%88%8A", "https://uf9ze8vcq.ph", "https://finconstrc.be"…

fc.webUrl({
  validSchemes: ['ftp', 'ftps'],
});
// Examples of generated values:
// • "ftps://5rvu2mi423aq.xyw"
// • "ftp://7l7.b-9zpces6s.ar//3/4/U/////"
// • "ftps://zt8.yp///!/-/g///B//6"
// • "ftps://ib59e.la"
// • "ftps://rjnhvb1ph.jjj/+/"
// • …

fc.webUrl({
  withFragments: true,
  withQueryParameters: true,
});
// Examples of generated values:
// • "https://d2vbhilhe3kl.put3lxu1.un?c@fggf#"
// • "http://9pzv.624tmjeqzgw.crc/y/a?~v6+#alueOf"
// • "http://6y.vlb/_//U?%F0%A2%B5%8CF*:&&pcv#5"
// • "http://szfp604.c5yd0abqc.bcg?#pIm'R"
// • "http://apr9.ja/?bD?-L#bD?-L"
// • …

fc.webUrl({ size: '-1' });
// Note: Generate smaller urls compared to default. As default size is 'small' (if unchanged), it is equivalent to 'xsmall'
// Examples of generated values: "https://47.mb", "http://3ch.hy/%F2%BC%98%8B", "https://6.8f.dv/", "http://8xa.9.dw", "https://tb.eca.db"…
```

Resources: [API reference](/docs/api/functions/webUrl).  
Available since 1.14.0.

### emailAddress

Email adresses.

Following RFC 1123 and RFC 5322.

**Signatures:**

- `fc.emailAddress()`
- `fc.emailAddress({size?})`

**with:**

- `size?` — default: `undefined` [more](/docs/reference/configuration/larger-entries-by-default/#size-explained) — _how large should the generated values be?_

**Usages:**

```js
fc.emailAddress();
// Examples of generated values:
// • "8_p`7@f.xf"
// • "#!iy8*vt.bind.~1@67fe-u8pw97c.tqc"
// • "efo/2p.z@5zy.dd"
// • "fvra&~to=.d^=f@8pe9v6lhgb.nam"
// • "0yyyyy.}r~b3{0t/7?.51.ref@emmmmmmmmmf.xb"
// • …

fc.emailAddress({ size: '-1' });
// Note: Generate smaller email addresses compared to default. As default size is 'small' (if unchanged), it is equivalent to 'xsmall'
// Examples of generated values: "x.|g@dc.rss", "6@ab.xw", "ag@jd9.lhu", "8@drj.el.tl", "%#@7.is8.na"…
```

Resources: [API reference](/docs/api/functions/emailAddress).  
Available since 1.14.0.
