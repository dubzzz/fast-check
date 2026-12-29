---
sidebar_position: 3
slug: /guides/
description: Techniques that go beyond a single property — fake data libraries, model-based testing, race conditions, fuzzing loops and recipes for popular frameworks.
---

# Guides

The pages in this section assume you are already comfortable writing a property and running it with `fc.assert`. They show what happens when you want fast-check to do more than check a single invariant on a single call.

Each page solves a different class of problem that cannot be expressed cleanly as a one-shot property:

- **Fake data** — when your tests already rely on fake data libraries such as Faker. Backing them with fast-check makes their values reproducible.
- **Model-based testing** — when the system under test has state and a bug only shows up after a specific sequence of operations. You describe the legal operations as commands and let fast-check search the space of sequences.
- **Race conditions** — when the bug is not in what your async code does but in which order its callbacks resolve. fast-check's scheduler lets you deterministically explore those interleavings.
- **Detect race conditions** — a step-by-step tutorial on race conditions, writing a failing test and refining it iteration after iteration.
- **Fuzzing** — when you want to keep hunting for counterexamples across runs or beyond the default budget, turning fast-check into a continuous fuzz loop rather than a CI gate.
- **Frameworks and libraries** — short recipes showing how fast-check fits alongside React, MSW, Express, supertest, Zod and Effect, with pointers to open source projects already doing it.

:::tip[Want a hands-on walkthrough on race conditions?]
[Race conditions](/docs/guides/race-conditions/) is the reference. If you would rather learn by writing a failing test step by step, the [Detect race conditions tutorial](/docs/guides/detect-race-conditions/), right after it in this section, covers the same ground interactively.
:::

```mdx-code-block
import DocCardList from '@theme/DocCardList';

<DocCardList />
```
