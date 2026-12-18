---
slug: /reference/arbitraries/primitives/date/
---

# Date

Generate date values.

## date

Date values.

Generate any possible dates in the specified range. Both the lower bound and upper bound of the range are included in the set of possible values.

**Signatures:**

- `fc.date()`
- `fc.date({ min?, max?, noInvalidDate? })`

**with:**

- `min?` — default: `new Date(-8640000000000000)` — _lower bound of the range (included)_
- `max?` — default: `new Date(8640000000000000)` — _upper bound of the range (included)_
- `noInvalidDate?` — default: `false` — _when `true` the Date "Invalid Date" will never be defined_

**Usages:**

```js
fc.date();
// Examples of generated values:
// • new Date("1970-01-01T00:00:00.014Z")
// • new Date("1970-01-25T20:31:23.647Z")
// • new Date("+111995-07-24T19:09:16.732Z")
// • new Date("-058362-10-19T15:40:37.384Z")
// • new Date("+208885-10-19T22:12:53.768Z")
// • …

fc.date({ min: new Date('2000-01-01T00:00:00.000Z') });
// Examples of generated values:
// • new Date("2000-01-01T00:00:00.000Z")
// • new Date("2000-02-15T00:13:27.661Z")
// • new Date("2000-01-01T00:00:00.034Z")
// • new Date("2000-01-01T00:00:00.001Z")
// • new Date("+032156-08-01T12:12:31.771Z")
// • …

fc.date({ max: new Date('2000-01-01T00:00:00.000Z') });
// Examples of generated values:
// • new Date("1969-12-31T23:58:54.463Z")
// • new Date("1970-01-01T00:00:00.001Z")
// • new Date("1970-01-01T00:00:00.048Z")
// • new Date(NaN)
// • new Date("-085485-06-28T16:38:43.099Z")
// • …

fc.date({ min: new Date('2000-01-01T00:00:00.000Z'), max: new Date('2000-12-31T23:59:59.999Z') });
// Examples of generated values:
// • new Date(NaN)
// • new Date("2000-10-22T03:00:45.936Z")
// • new Date("2000-01-01T00:00:00.028Z")
// • new Date("2000-01-01T00:00:00.000Z")
// • new Date("2000-01-04T14:12:03.484Z")
// • …

fc.date({ noInvalidDate: true });
// Examples of generated values:
// • new Date("1970-01-25T20:31:23.648Z")
// • new Date("-169183-12-11T00:28:46.358Z")
// • new Date("1970-01-01T00:00:00.009Z")
// • new Date("1970-01-01T00:00:00.000Z")
// • new Date("-131818-01-01T16:57:02.006Z")
// • …
```

Resources: [API reference](/docs/api/functions/date).  
Available since 1.17.0.
