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
// Examples of generated values: "149.2.84.39", "255.251.100.5", "151.253.2.4", "93.3.251.97", "121.3.113.229"…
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
// Examples of generated values: "0x7.249.0xfe.0x79", "07.0x7b.1.0x6", "0xa5.0265.22.27", "0xd4.0xfd.15664", "0x1ed7207"…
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
// • "::470:6:192b:ffae:17:2:f"
// • "b1:9:16:0d:3:0157:2.0.3.0"
// • "::54.250.196.255"
// • "b12d:062:04:352:3f:2f:e5a6:4"
// • "::1f58:4b90:7.75.163.156"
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
// Examples of generated values: "fvrvi2m32c.co", "4.f8nrr0b.ama", "s9.key", "e.uopze7.wrc", "ewargum4.oe"…

fc.domain({ size: '-1' });
// Note: Generate smaller domain name compared to default. As default size is 'small' (if unchanged), it is equivalent to 'xsmall'
// Examples of generated values: "as.6a.wo", "rdc.kbu", "5f.58w.dv", "ak.hj", "6cl.54.na"…

fc.domain({ size: '+1' });
// Note: Generate larger domain name compared to default. As default size is 'small' (if unchanged), it is equivalent to 'medium'
// Examples of generated values:
// • "aprc.6.adb8.82w-6ucuyt6dpd1xom5qtdqk13i-0v7it7r-im.o.frkrf.xdcztewb"
// • "rdcxe9daaxkrb4a.l2akeycalleramargumentsirefnamedlengthstyd.h.vv5fibddrwvw4.a-mb7ah.zbdmnampr5.ed3cah.aapplys.9emq0vhp6dfo5physuqbb8sqpwhbejwd3q8a4bl5x9t4dzidfhgkys2gvkgpt9r.ylecs"
// • "5mog9vzegsnc0s08c9mw8xhtzvhoxczv51ng-mqrgrbojlaweyi0dssb.24m2rph-zrmmkmexuives2-33kbu8r5flthpuew0xjahvuvunrwxm46ep19qf.olzm0o3bk8khhqdfb32lloluf90ul57f3i6ez24u47taregkn6c95mrcw9.7o.87tmczi135xnmh6qqsdo89sse1-d3o4rpyps5st29yfy909qzb86.a3s.xprototycwbind"
// • "a3avihxjt2f0nz5gyxygckr4zni-1zbj.kn47.n.dxvmpgmb9e2lmo0kzqlr3tcqfntkt9.fz33gqwgsv-6xdg25i715sg7jul6xbwl3pi.fapplyv.u4zf0oltignxjd4y0bqjm-h-ri6dnm514eixt7ja.cv"
// • "6cyt3pynja1mmoeot1l2x7e.ad9.eab58xae2z7rcjei9cjfhf7byla6ard6cb8dcb5cy7796-ewm5g5o6be.5sr0kxoavgpksb79ujsu34fqqlfag4kr24p7nayio5j23.xawema6enba-xcccee8c3dmp9dg--ebkbwx-bdd73ffmcae.e9y0i6dw5-5g-exhjjxe5c5rrde6pxalhvtmmb3v2y0.ov"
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
// Examples of generated values: "ao.nj", "hgi81jv31b.ez", "peybeb.f9ia-gsmr.na", "9a1hmsddb-cm.iit", "xhlstwb.44ctb2efxk.fc"…

fc.webAuthority({
  withIPv4: true,
});
// Examples of generated values: "cv.iz", "237.196.254.199", "7.166.63.117", "4.ge", "252.149.163.184"…

fc.webAuthority({
  withIPv4Extended: true,
});
// Examples of generated values: "109.013506422", "119.0234.250.04", "teqoe.hlr", "s.qk", "64.020"…

fc.webAuthority({
  withIPv4: true,
  withIPv4Extended: true,
  withIPv6: true,
  withPort: true,
});
// Examples of generated values: "0rog.cod:63367", "02.0x57fdd:45172", "0247.0332.0315.0x7a", "2498828715:50719", "169.3.232.223"…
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
// Examples of generated values: "", "kg%00au@b%08cg", "a", "?x%F1%80%9F%8Cti.k", "%F0%A1%85%AFR%F1%8F%B1%86rQ"…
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
// Examples of generated values: "//////////", "", "/B/~", "///w/!/%F0%99%A3%A3/////p", "/HzDG-&&)E"…

fc.webPath({ size: '+1' });
// Examples of generated values:
// • "/Ekd/LeLb6ofA-n/aZk%F1%96%B5%83UiA'V/942/qQtW0bR/*A:/9"
// • "/l/(%F3%B3%95%A8%F1%84%A7%9Ex8L79R"
// • "/%F2%B8%BE%A0ot/call/b//ETDLW/key"
// • "/e%F1%B2%B8%A8F+5uA/dbi//%F2%9F%B0%BFfoC.F%F0%B1%89%88aE/efineGettf/gkupT"
// • "/Bubfb"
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
// Examples of generated values: "argumentsp", "zB)MCS9r*", "=gcJbW:1", "RmE9%F1%A6%BE%968y:2", "1=eJ@5ic1"…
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
// Examples of generated values: "*lej@(", "", "+Y", "1FBtTF1GX", "V:%F2%96%A2%A1$PV4Yq"…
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
// Examples of generated values: "https://1e.pl/", "https://btotyp8.jja/&", "https://m.aeq///i/f/@///k/t", "https://copze7.wrc/N/", "http://ay84wia.bi/%05/_"…

fc.webUrl({
  validSchemes: ['ftp', 'ftps'],
});
// Examples of generated values: "ftps://bvu2b.xd", "ftp://7eee69dc78fg.nec", "ftp://qt4.bt.co", "ftp://hmakevcba.uis/~%F3%BC%B3%B2", "ftps://xb1.5787e.cew/"…

fc.webUrl({
  withFragments: true,
  withQueryParameters: true,
});
// Examples of generated values:
// • "https://db.oaurut3lxuey.yc#%F4%84%8D%9Ep%F3%87%81%B8.$/3n7%F3%A7%8F%BB"
// • "http://lpz6.5ef.pzc///z//k/m?H#va"
// • "http://u3.lkj/DmU)M?"
// • "https://3f6fb.a5prod.hg?#"
// • "http://7.qxq?;Y:f@HiK#ref"
// • …

fc.webUrl({ size: '-1' });
// Note: Generate smaller urls compared to default. As default size is 'small' (if unchanged), it is equivalent to 'xsmall'
// Examples of generated values: "https://q6.km", "https://ycv.c2.ar/H", "https://5c.f.lbi/", "https://x.pi/", "https://ht5.fy"…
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
// • "4@lcrfc12hzn3.yg"
// • "#!iy8*vt.~#p{nam.y|na.f.afac|.t%^$v*+2di1e.43g@jcc.hl"
// • "fo/2p~zq.kn'e&bfa|1`@9fqau6rah8.8i81fxjk.ox"
// • "=.nsdxfdcall.name.w.&az'$#$}mba.a.c.pr.a$!#@5f-6a0f6dclf.yc"
// • "ic6`_g00syk&.~b3{0t/7?-!.xcofcallerca.6%.{lconstrna.#}8wptkrkzi@7-pt7q8.bo"
// • …

fc.emailAddress({ size: '-1' });
// Note: Generate smaller email addresses compared to default. As default size is 'small' (if unchanged), it is equivalent to 'xsmall'
// Examples of generated values: "k.wh@l7.pc", "l@ea.dba", "!.nf@nv.dc", "d@4.yd", "!@db.of"…
```

Resources: [API reference](/docs/api/functions/emailAddress).  
Available since 1.14.0.
