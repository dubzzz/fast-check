---
title: What's new in fast-check 4.11.0?
authors: [dubzzz]
tags: [release, plugins]
---

The 4.11.x serie is coming wth everything needed to ease the migration path towards v5. As many features as possible have been backported to 4.11.x in order to make bumping simpler. With it, are coming several codemods that can be used to automate most of the breaking changes and get prepared for v5.

You can start moving your tests toward v5 while they still run on fast-check 4.11.0. Try the change on one property by hand, or preview it across your suite with the [fast-check codemods](https://github.com/dubzzz/fast-check/tree/main/packages/codemod#migrate-to-v5).

Continue reading to explore the detailed updates it brings.

{/* truncate */}

## Prepare migration from v4 to v5

This version has been specifically crafted to ease the migration path towards v5. To make it even easier we came up with a set of codemods to handle most of the bump for you.

Our recommendation is to first move to 4.11.x, then to run the `v5/preUpgrade` codemod by doing:

```bash npm2yarn
npx @fast-check/codemod@latest v5/preUpgrade <path>
# eg.: npx @fast-check/codemod@latest v5/preUpgrade src/
```

## Backports

### Drop default plugins

The `assert` function provided with fast-check is backed by a default behavior consisting into throwing an `Error` whenever a run is marked as failed. Starting on 4.11.x, we relaxed that behavior and make users capable of muting this default handling. This change has been issued to make users capable of moving away from `check` given it will be dropped on v5.

//--- same list codemods that cover it

### Drop global plugins

//--- same document plus list codemods

### Post-install global plugins

//--- same document plus list codemods

### Synchronous predicates on `asyncProperty`

We extended the signature of `asyncProperty` to accept synchronous predicates. It will ease the migration path to v5 by allowing users to switch all their properties to `asyncProperty` for the time of the bump. For quite a long time we were thinking pushing to `property` with awaited assertions even if marked synchronous, but it would have been an hard migration path for some users depending on the linting rules they were relying on. As such our recommended migration is to move to all properties to `asyncProperty` in 4.11.x, the move to 5.x, then move back to `property`. All these moves are already covered by dedicated codemods and thus should be seemless for most of the usages.

```diff
-test('strings survive a JSON round trip', () => {
-  fc.assert(fc.property(fc.string(), (s) => JSON.parse(JSON.stringify(s)) === s));
+test('strings survive a JSON round trip', async () => {
+  await fc.assert(fc.asyncProperty(fc.string(), (s) => JSON.parse(JSON.stringify(s)) === s));
 });
```

This move is covered by a dedicated codemod, but we rather recommend to launch the aggregatated codemod that already covers that one plus all others:

```bash npm2yarn
npx @fast-check/codemod@latest v5/propertyToAsyncProperty <path>
```

## Changelog since 4.10.0

The version 4.11.0 is based on version 4.10.3.

### Features

- ([PR#7523](https://github.com/dubzzz/fast-check/pull/7523)) Add `noDefaultPlugins` to `assert`
- ([PR#7533](https://github.com/dubzzz/fast-check/pull/7533)) Add `noGlobalPlugins` to opt out of globally installed plugins
- ([PR#7538](https://github.com/dubzzz/fast-check/pull/7538)) Support post installation of global plugins
- ([PR#7288](https://github.com/dubzzz/fast-check/pull/7288)) Allow sync predicate on `asyncProperty`

### Fixes

- ([PR#7514](https://github.com/dubzzz/fast-check/pull/7514)) CI: Preserve the setup-node runtime in tests and benchmarks
- ([PR#7292](https://github.com/dubzzz/fast-check/pull/7292)) Bug: Capture timer globals for `timeout` plugin
- ([PR#7293](https://github.com/dubzzz/fast-check/pull/7293)) Bug: Capture timers for `interruptAfterTimeLimit` plugin
- ([PR#7333](https://github.com/dubzzz/fast-check/pull/7333)) Bug: Plugin `interruptAfterTimeLimit` crashes
- ([PR#7431](https://github.com/dubzzz/fast-check/pull/7431)) Bug: Make clones of a scheduler run tasks in the same order
- ([PR#7397](https://github.com/dubzzz/fast-check/pull/7397)) Bug: Preserve NUL code points in regex character ranges
- ([PR#7399](https://github.com/dubzzz/fast-check/pull/7399)) Bug: Parse NUL escapes as characters instead of backreferences
- ([PR#7404](https://github.com/dubzzz/fast-check/pull/7404)) Bug: Support full Unicode code-point escapes in regexes
- ([PR#7405](https://github.com/dubzzz/fast-check/pull/7405)) Bug: Handle escaped surrogate pairs in Unicode regexes
- ([PR#7406](https://github.com/dubzzz/fast-check/pull/7406)) Bug: Support non-Unicode x and u identity escapes
- ([PR#7398](https://github.com/dubzzz/fast-check/pull/7398)) Bug: Shrink Unicode regex ranges using full code points
- ([PR#7376](https://github.com/dubzzz/fast-check/pull/7376)) Bug: Better type definition on built-in plugins
- ([PR#7282](https://github.com/dubzzz/fast-check/pull/7282)) CI: Temporarily disable documentation updates until v5
- ([PR#7279](https://github.com/dubzzz/fast-check/pull/7279)) Doc: Release note for 4.10.0
- ([PR#7400](https://github.com/dubzzz/fast-check/pull/7400)) Performance: Avoid repeated string tokenization states
- ([PR#7566](https://github.com/dubzzz/fast-check/pull/7566)) Performance: Improve initialization/memory performance of binary string
