---
sidebar_position: 1
slug: /migration-guide/from-4.x-to-5.x/
---

# From 4.x to 5.x

Simple migration guide to fast-check v5 starting from fast-check v4

## Changes in minimal requirements

| Name                     | New requirement | Previous requirement |
| ------------------------ | --------------- | -------------------- |
| Node                     | ≥22.12.0        | ≥12.17.0             |
| ECMAScript specification | ES2025          | ES2020               |
| TypeScript _(optional)_  | ≥5.8            | ≥5.0                 |

Related pull requests: TODO

## Quick migration path

If you are lucky enough, these steps should make the migration just a matter of executing a few commands. At each step of this quick migration path, we highly recommend reviewing, then committing your work and finally confirming that all your CI still passes. This simplified migration path can help you do most of the required changes. But you can still switch to the detailed sections below at any step.

### Step 1. Bump to the latest 4.x

```bash npm2yarn
npm install --save-dev fast-check@4
```

Minor releases being backward compatible, this step should not require any change in your code. That said, make sure that your CI still passes.

### Step 2. Run the pre-upgrade codemod

```bash npm2yarn
npx @fast-check/codemod@latest v5/preUpgrade <path>
```

While still running on 4.x, this codemod applies all the changes of version 5 that 4.x already supports. Patterns it cannot migrate are left unchanged and reported with their location. For any advanced details on what can be done manually at this stage, see [Update to latest v4.x](#update-to-latest-4x).

### Step 3. Upgrade to 5.x

```bash npm2yarn
npm install --save-dev fast-check@5
```

```bash npm2yarn
npx @fast-check/codemod@latest v5/minimal <path>
```

Run both commands before checking your CI. Upgrading to v5 requires a few last changes on top of the version bump. Our `v5/minimal` codemod applies the changes that are required for 5.x. It also includes the ones already applied by `v5/preUpgrade`. For more details, see [Update to v5.x](#update-to-5x).

### Step 4. Drop deprecated APIs

```bash npm2yarn
npx @fast-check/codemod@latest v5/recommended <path>
```

This step is optional as your code already works with 5.x. This last codemod preset replaces the deprecated `asyncProperty` with `property`, including the calls renamed by step 2. For more details, see [Drop deprecated APIs](#drop-deprecated-apis).

## Update to latest 4.x

Version 5.x of fast-check introduces significant changes including breaking changes. However, many of these changes can be addressed while still running against version 4.x.

To ensure a smooth migration to 5.x, we highly recommend you to first upgrading to the latest release of 4.x. Then, review and address the following deprecation notices to align your codebase with supported patterns. And finally jump to [next section](#update-to-v5x) to deal with the last remaining changes not addressable from 4.x.

So the very first part is to make sure you run against the last release of 4.x, it can be achieved by running the following command:

```bash npm2yarn
npm install --save-dev fast-check@4
```

Once there follow the steps below.

### Replace default imports

Default imports are not available anymore. Everything has to go through named imports. As such one have to rewrite:

```ts
import fc from 'fast-check';
```

Either as:

```ts
import { assert, property /* others... */ } from 'fast-check';
```

Or as:

```ts
import * as fc from 'fast-check';
```

### Move to `asyncProperty`

Starting in 5.x, all properties will behave as `asyncProperty` used to be in 4.11.x. As such, our recommendation is to migrate all your usages of `property` to `asyncProperty` from 4.x. The move implies considering any assertion call on a previously synchronous property to be asynchronous.

```diff
-test('my property', () => {
-  fc.assert(fc.property(arb, predicate));
+test('my property', async () => {
+  await fc.assert(fc.asyncProperty(arb, predicate));
 });
```

If not already the case on your project, we highly recommend you to toggle ON the [`@typescript-eslint/no-floating-promises`](https://typescript-eslint.io/rules/no-floating-promises/) linting rule on your setup of ESLint or Oxlint. It would help you into making sure that all assertions have been properly awaited and that none got missed.

### From `check` to `assert`

The `check` runner was mostly an equivalent of `assert` but without any default error handling. To reduce our API surface and simplify the understanding of the library, we dropped `check` helper in 5.0.0. But you can still have `check` back using this kind of diff:

```diff
-const out = fc.check(property);
+let out!: fc.RunDetails<ReturnType<typeof property.generate>['value']>;
+fc.assert(property, {
+  noDefaultPlugins: true,
+  plugins: [
+    () => ({
+      onAllRunsComplete(result) {
+        out = result;
+      },
+    }),
+  ],
+});
```

### Replace life-cycle hooks with plugins

Properties won't expose anymore any `beforeEach` or `afterEach`. Such life-cycle hooks will only be exposed via our newly integrated plugins system.

```diff
 await fc.assert(
-  fc.asyncProperty(fc.integer(), predicate).beforeEach(setUp).afterEach(tearDown),
+  fc.asyncProperty(fc.integer(), predicate),
+  { plugins: [fc.beforeEach(setUp), fc.afterEach(tearDown)] },
 );
```

In case you were setting them using our global settings, a similar change has to be applied:

```diff
-fc.configureGlobal({ beforeEach: setUp, afterEach: tearDown });
+fc.installGlobalPlugin(fc.beforeEach(setUp));
+fc.installGlobalPlugin(fc.afterEach(tearDown));
```

### Move to plugins

But our plugins are not limited to life-cycle hooks. Many other parameters have been exposed and migrated from bare parameters passed to the `assert` or `configureGlobal` calls to built-in plugins.

Here is a mapping from parameter name to plugin equivalent:

| Previous parameter                                              | Replacement plugin                                              |
| --------------------------------------------------------------- | --------------------------------------------------------------- |
| `timeout: timeMs`                                               | `fc.timeout(timeMs)`                                            |
| `interruptAfterTimeLimit: timeMs`                               | `fc.interruptAfterTimeLimit(timeMs)`                            |
| `interruptAfterTimeLimit: timeMs, markInterruptAsFailure: true` | `fc.interruptAfterTimeLimit(timeMs, { failOnInterrupt: true })` |
| `skipEqualValues: true`                                         | `fc.skipEqualValues()`                                          |
| `ignoreEqualValues: true`                                       | `fc.ignoreEqualValues()`                                        |
| `unbiased: true`                                                | `fc.unbiased()`                                                 |

Here is the diff that you'd have to apply for an inline defined `timeout`:

```diff
 await fc.assert(property, {
-  timeout: 1000,
+  plugins: [fc.timeout(1000)],
 });
```

While doing the move, if you want to be as close as possible to the previous behavior we highly recommend you to be aware that previously parameters were executed in a precise order that you can tweak today. As such `plugins: [fc.timeout(1000), fc.skipEqualValues()]` is not the same as `plugins: [fc.skipEqualValues(), fc.timeout(1000)]` but `timeout: 1000, skipEqualValues: true` and `skipEqualValues: true, timeout: 1000` were fully the same.

(tell more about relative ordering with everything enabled including life-cycle hooks)

### Changes on Unicode string constraints

The deprecated `noUnicodeString` and `withUnicodeString` constraints will finally be dropped from 5.x. Replace them with their corresponding value of `stringUnit`:

```diff
-fc.json({ noUnicodeString: false });
+fc.json({ stringUnit: 'binary' });

-fc.jsonValue({ noUnicodeString: false });
+fc.jsonValue({ stringUnit: 'binary' });

-fc.anything({ withUnicodeString: true });
+fc.anything({ stringUnit: 'binary' });

-fc.object({ withUnicodeString: true });
+fc.object({ stringUnit: 'binary' });
```

### Changes on `randomType`

The `randomType` parameter passed to `assert` and other helpers no longer accepts a string. To select a different generator, pass its factory function instead. Add `pure-rand` as a direct dependency of your project if you import it:

```diff
+import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';

 await fc.assert(property, {
-  randomType: 'xoroshiro128plus',
+  randomType: xoroshiro128plus,
 });
```

Please note that the default `randomType` used by fast-check is `xorshift128plus` from pure-rand.
