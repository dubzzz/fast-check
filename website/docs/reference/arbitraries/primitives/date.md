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
// • new Date("1999-03-28T00:00:00.000Z")
// • new Date("2033-11-27T05:59:02.666Z")
// • new Date("+111995-07-24T19:09:16.732Z")
// • new Date("-058362-10-19T15:40:37.384Z")
// • new Date("+208885-10-19T22:12:53.768Z")
// • …

fc.date({ min: new Date('2000-01-01T00:00:00.000Z') });
// Examples of generated values:
// • new Date("2092-07-28T19:53:48.964Z")
// • new Date("2000-07-12T15:30:43.521Z")
// • new Date("2039-10-10T00:00:00.000Z")
// • new Date("2000-01-01T00:00:00.029Z")
// • new Date("+032156-08-01T12:12:31.771Z")
// • …

fc.date({ max: new Date('2000-01-01T00:00:00.000Z') });
// Examples of generated values:
// • new Date("1997-10-10T12:00:00.000Z")
// • new Date("-271821-10-30T15:30:43.521Z")
// • new Date("1996-02-29T23:59:59.999Z")
// • new Date("1900-01-01T00:00:00.000Z")
// • new Date("-085485-06-28T16:38:43.099Z")
// • …

fc.date({ min: new Date('2000-01-01T00:00:00.000Z'), max: new Date('2000-12-31T23:59:59.999Z') });
// Examples of generated values:
// • new Date("2000-01-01T00:00:00.031Z")
// • new Date("2000-10-22T03:00:45.936Z")
// • new Date("2000-03-21T05:21:15.353Z")
// • new Date(NaN)
// • new Date("2000-01-04T14:12:03.484Z")
// • …

fc.date({ noInvalidDate: true });
// Examples of generated values:
// • new Date("2041-01-03T23:59:59.999Z")
// • new Date("-169183-12-11T00:28:46.358Z")
// • new Date("2092-02-29T23:59:59.999Z")
// • new Date("+275760-09-13T00:00:00.000Z")
// • new Date("-131818-01-01T16:57:02.006Z")
// • …
```

Resources: [API reference](/docs/api/functions/date).  
Available since 1.17.0.
