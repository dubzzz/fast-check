---
"fast-check": patch
---

🐛 Tokenize regexes as regexpp does in `stringMatching`, fixing legacy octal escapes such as `\101` and classes such as `[\w-z]`
