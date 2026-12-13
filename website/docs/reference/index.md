---
sidebar_position: 4
slug: /reference/
description: The reference for the building blocks of fast-check — arbitraries, properties, runners and their configuration — and how they fit together into a single test.
---

# Reference

Every fast-check test is built from the same four pieces:

1. **Arbitraries** describe what values to generate. They pair a random generator with a shrinker so that failing inputs collapse back to readable counterexamples.
2. **Properties** describe what must hold for those values. A property takes one or more arbitraries and a predicate. It asserts that for any input the predicate stays valid.
3. **Runners** describe how to execute the property: how many runs, with what seed, how to report failures, whether to throw or return details.
4. **Plugins** describe how to extend runners to make them even more tailored to your needs.

The children below are the reference pages for each block: start with [Properties](/docs/reference/properties/) if you have never written one, jump to [Arbitraries](/docs/reference/arbitraries/) when you need the right generator and come back to [Runners](/docs/reference/runners/) and [Configuration](/docs/reference/configuration/), including [Plugins](/docs/reference/configuration/plugins/), when you need to tune execution.

:::tip[Reference, not tutorial]
The Reference pages are exhaustive. If you are looking for a guided, hands-on walkthrough instead, start with the [Quick Start tutorial](/docs/get-started/quick-start/basic-setup/).
:::

```mdx-code-block
import DocCardList from '@theme/DocCardList';

<DocCardList />
```
