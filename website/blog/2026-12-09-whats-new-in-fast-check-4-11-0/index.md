---
title: What's new in fast-check 4.11.0?
authors: [dubzzz]
tags: [release, plugins, migration, codemods]
---

The 4.11.x series comes with everything needed to ease the migration path towards v5. Several v5 features have been backported to 4.11.x in order to make the bump to v5 simpler. It is accompanied by several codemods that can be used to automate most of the breaking changes and get your code ready for v5.

Continue reading to explore the detailed updates it brings.

{/* truncate */}

## Preparing the migration from v4 to v5

We came up with a set of codemods that handle most of the bump for you.

Our recommendation is to first move to 4.11.x, then to run the `v5/preUpgrade` codemod by doing:

```bash npm2yarn
npx @fast-check/codemod@latest v5/preUpgrade <path>
```

## Backports

### Opt out of default plugins

The `assert` function provided with fast-check comes with a default behavior that throws an `Error` whenever a run is marked as failed.

Starting with 4.11.0, users can mute this default handling via the new `noDefaultPlugins` option. Our goal is to let users move away from `check`, as it will be dropped in v5.

Combined with other plugin capabilities already added in 4.10.0, `assert` can now replace `check`:

```diff
 const property = fc.property(fc.string(), (s) => JSON.parse(JSON.stringify(s)) === s);
-const details = fc.check(property);
+let details!: fc.RunDetails<[string]>;
+fc.assert(property, {
+  noDefaultPlugins: true,
+  plugins: [() => ({ onAllRunsComplete(result) { details = result; } })],
+});
 if (details.failed) console.log(details.counterexample);
```

In addition to unlocking the move away from `check`, it unlocks the migration away from `reporter` and `asyncReporter`. These custom reporters used to replace the default behavior and as such moving away from them may require dropping the default handling.

Codemods dedicated to that change and already included in `v5/preUpgrade`:

```bash npm2yarn
npx @fast-check/codemod@latest v5/checkToAssert <path>
```

```bash npm2yarn
npx @fast-check/codemod@latest v5/runnerPlugins <path>
```

### Opt out of global plugins

Until now, plugins installed via `installGlobalPlugin` applied to every assertion, with no way to opt out. Starting with 4.11.0, an assertion can skip them via the `noGlobalPlugins` option.

This matters when you want to silence all the globally specified plugins as shown below:

```js
// In the setup file
fc.installGlobalPlugin(fc.timeout(50));

// In the test file
await fc.assert(property, { noGlobalPlugins: true, plugins: [fc.timeout(200)] });
```

That said, we discourage such a pattern given it totally ruins the notion of globally installed plugins.

### Post-install global plugins

Plugins can now be post-installed globally. `installGlobalPlugin` now accepts a second argument that can either be `'pre'` (the default if unset) or `'post'`. Post-installed plugins come after the ones passed to `assert` but before the default ones.

For instance, a global `timeout` installed as `'post'` does not count the time spent in the `beforeEach` plugins passed to `assert`:

```js
// In the setup file
fc.installGlobalPlugin(fc.timeout(100), 'post');

// In the test file
await fc.assert(property, { plugins: [fc.beforeEach(resetDatabase)] });
```

### Synchronous predicates on `asyncProperty`

We extended the signature of `asyncProperty` to accept synchronous predicates. This eases the migration path to v5 by allowing users to temporarily switch all their properties to `asyncProperty` during the bump.

For quite a long time, we considered recommending that users stick with `property` and await its assertions, even though they are typed as synchronous in v4. However, this would have been a hard migration path for some users, depending on the linting rules they rely on.

As such, our recommended migration path is to move all properties to `asyncProperty` in 4.11.x, then move to 5.x, and finally move back to `property`. All these moves are already covered by dedicated codemods and should thus be seamless for most usages.

```diff
-test('strings survive a JSON round trip', () => {
-  fc.assert(fc.property(fc.string(), (s) => JSON.parse(JSON.stringify(s)) === s));
+test('strings survive a JSON round trip', async () => {
+  await fc.assert(fc.asyncProperty(fc.string(), (s) => JSON.parse(JSON.stringify(s)) === s));
 });
```

Codemod dedicated to that change and already included in `v5/preUpgrade`:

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
- ([PR#7514](https://github.com/dubzzz/fast-check/pull/7514)) CI: Preserve the setup-node runtime in tests and benchmarks
- ([PR#7279](https://github.com/dubzzz/fast-check/pull/7279)) Doc: Release note for 4.10.0
- ([PR#7400](https://github.com/dubzzz/fast-check/pull/7400)) Performance: Avoid repeated string tokenization states
- ([PR#7566](https://github.com/dubzzz/fast-check/pull/7566)) Performance: Improve initialization/memory performance of binary string
