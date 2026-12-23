---
sidebar_position: 6
slug: /guides/frameworks/
description: Short, runnable recipes for using fast-check with React, MSW, Express, supertest, Zod and Effect, and the bugs it finds there.
---

# Frameworks and libraries

Property-based testing is not limited to pure functions. The pages in this section show how fast-check plugs into the frameworks and libraries you already use, and what kind of bugs it catches that example-based tests usually miss.

Each page follows the same layout:

- **Why** — the classes of bugs that property-based testing is good at catching in that context.
- **Recipes** — a handful of short, self-contained tests you can copy and adapt.
- **Playground** — one of the recipes running in your browser on StackBlitz: the test passes as shipped, and a `Bug:` comment tells which lines to swap to watch fast-check find the bug.
- **In the wild** — open source projects already doing it, to see how it looks at scale.

:::info[Prerequisites]
These pages assume you already know how to write a property and run it with `fc.assert`. If not, start with [our first property-based test](/docs/get-started/quick-start/our-first-property-based-test/).
:::

```mdx-code-block
import DocCardList from '@theme/DocCardList';

<DocCardList />
```
