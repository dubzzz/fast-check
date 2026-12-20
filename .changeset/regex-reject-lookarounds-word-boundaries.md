---
"fast-check": patch
---

🔥 Reject lookaheads, lookbehinds and word boundaries as soon as `stringMatching` reads the regex, even when `maxLength` or a `{0}` quantifier would have dropped them
