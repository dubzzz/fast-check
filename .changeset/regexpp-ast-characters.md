---
"fast-check": patch
---

🐛 Read classes such as `[a-\d]` or `[\w-z]` as the regex engine does in `stringMatching`: without the `u` and `v` flags, a dash next to a class escape is a dash, not a range
