---
'@fast-check/codemod': patch
---

Preserve shorthand object keys and exported names when renaming references. Respect shadowing by named class expressions and block-local enums, and ignore class-field keys and labels when tracking property uses. Leave reporter and logger parameters for manual migration instead of treating them as declared callbacks.

Track lifecycle-hook parameters and function context by scope, so property names and nested functions do not block safe migrations.
