---
'@fast-check/codemod': patch
---

Make `v5/checkToAssert` work independently on fast-check 4.11.0 and v5 by inlining assertions and selecting synchronous or asynchronous execution from result usage. Synchronous field access remains supported when the result is also awaited; conflicting or uncertain usages are reported. Aliases and computed promise access are not treated as synchronous consumption.
