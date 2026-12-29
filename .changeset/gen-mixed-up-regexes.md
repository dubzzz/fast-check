---
"fast-check": patch
---

🐛 Do not mix up the regexes passed to `gen`: calling `g(fc.stringMatching, /b/)` after `g(fc.stringMatching, /a/)` produced values matching `/a/`
