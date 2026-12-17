---
sidebar_position: 4
slug: /reference/configuration/
description: Tune fast-check — seeds, number of runs, entry sizes, timeouts, reports — per assertion or globally, with clear precedence rules.
---

# Configuration

fast-check works out of the box, but everything it does is configurable: the number of runs per property, the seed that makes a failure reproducible, how large generated values can grow, how long a run can take and how results are reported.

There are two levels at which you can set any of these knobs and knowing how they interact is the single most useful thing on this page:

- **Per assertion** — pass a `Parameters` object as the second argument to `fc.assert(property, { ... })`. Its settings win over the global ones and apply only to that one call.
- **Globally** — call [`fc.configureGlobal({ ... })`](/docs/reference/configuration/global-settings/) or [`fc.installGlobalPlugin(...)`](/docs/reference/configuration/plugins/#installing-plugins-globally) once, typically in a test setup file, to apply defaults or plugins to every assertion in the process.

Per-assertion settings override global ones key by key, so a common pattern is to pin conservative defaults globally (e.g. a modest `numRuns`) and widen them locally for the few tests that need more runs, larger input or a specific seed.

Plugins, such as time limits, do not override each other: globally installed plugins run in addition to the ones passed to `fc.assert`. A global time limit cannot be widened by a local one. An assertion has to opt out for all global plugins with `noGlobalPlugins: true` instead.

```mdx-code-block
import DocCardList from '@theme/DocCardList';

<DocCardList />
```
