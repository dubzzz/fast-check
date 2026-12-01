---
title: What's new in fast-check 4.11.0?
authors: [dubzzz]
tags: [release, plugins]
---

You can start moving your tests toward v5 while they still run on fast-check 4.11.0. Try the change on one property by hand, or preview it across your suite with the [fast-check codemods](https://github.com/dubzzz/fast-check/tree/main/packages/codemod#migrate-to-v5).

{/* truncate */}

## Start with one property

In 4.11.0, `fc.asyncProperty` accepts a synchronous predicate. To prepare for v5's asynchronous assertions, make the test callback `async` and await `fc.assert`. The predicate itself can stay exactly as you wrote it.

```diff
-test('strings survive a JSON round trip', () => {
-  fc.assert(fc.property(fc.string(), (s) => JSON.parse(JSON.stringify(s)) === s));
+test('strings survive a JSON round trip', async () => {
+  await fc.assert(fc.asyncProperty(fc.string(), (s) => JSON.parse(JSON.stringify(s)) === s));
 });
```

## Run the codemods on v4

With Node.js 22.12.0 or later, preview that same edit across your tests. Replace `./tests` with your test file or directory.

```sh
npx @fast-check/codemod@latest v5/propertyToAsyncProperty ./tests --dry --print
```

To apply the edits, drop `--dry --print`, review the diff and any warnings, then run your tests. Other transforms cover different parts of a suite.

- If you inspect the result of `fc.check`, `v5/checkToAssert` captures the run details in a plugin. It uses the new `noDefaultPlugins` option so `fc.assert` skips its default failure reporting.
- If you configure hooks or timeouts, `v5/lifecyclePlugins` and `v5/runnerPlugins` move them to plugins. In 4.11.0, `noGlobalPlugins` lets one assertion skip shared plugins, and `fc.installGlobalPlugin(plugin, 'post')` places a global plugin after local ones.

Each transform lists its minimum fast-check version. Save `v5/sample` and `v5/statistics` for v5. We're working on a preset that groups the transforms you can already run on 4.11.0. Follow its progress in the [`v5/preUpgrade` pull request](https://github.com/dubzzz/fast-check/pull/7706).

[Full 4.11.0 changelog](https://github.com/dubzzz/fast-check/releases/tag/v4.11.0)
