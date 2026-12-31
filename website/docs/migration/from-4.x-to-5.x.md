---
sidebar_position: 1
slug: /migration-guide/from-4.x-to-5.x/
---

# From 4.x to 5.x

Simple migration guide to fast-check v5 starting from fast-check v4

## Minimal requirements

| Name                     | New requirement | Previous requirement |
| ------------------------ | --------------- | -------------------- |
| Node                     | ≥22.12.0        | ≥12.17.0             |
| ECMAScript specification | ES2025          | ES2020               |
| TypeScript _(optional)_  | ≥5.8            | ≥5.0                 |

## Quick migration path

If you are lucky enough, these steps should make the migration just a matter of executing a few commands. At each step of this quick migration path, we highly recommend reviewing, then committing your work and finally confirming that all your CI still passes. This simplified migration path can help you do most of the required changes. But you can still switch to the detailed sections below at any step.

### Step 1. Bump to latest 4.x

```bash npm2yarn
npm install --save-dev fast-check@4
```

Minor releases being backward compatible, this step should not require any change in your code. That said, make sure that your CI still passes.

### Step 2. Prepare for 5.x

```bash npm2yarn
npx @fast-check/codemod@latest v5/preUpgrade <path>
```

While still running on 4.x, this codemod applies all the changes of version 5 that 4.x already supports. Patterns it cannot migrate are left unchanged and reported with their location. For any advanced details on what can be done manually at this stage, see [Update to latest 4.x](#update-to-latest-4x).

### Step 3. Upgrade to 5.x

```bash npm2yarn
npm install --save-dev fast-check@5
```

```bash npm2yarn
npx @fast-check/codemod@latest v5/minimal <path>
```

Run both commands before checking your CI. Upgrading to v5 requires a few last changes on top of the version bump. Our `v5/minimal` codemod applies the changes that are required for 5.x. It also includes the ones already applied by `v5/preUpgrade`. For more details, see [Update to 5.x](#update-to-5x).

### Step 4. Drop deprecated APIs

```bash npm2yarn
npx @fast-check/codemod@latest v5/recommended <path>
```

This step is optional as your code already works with 5.x. This last codemod preset replaces the deprecated `asyncProperty` with `property`, including the calls renamed by step 2. For more details, see [Drop deprecated APIs](#drop-deprecated-apis).

## Update to latest 4.x

Version 5.x of fast-check introduces significant changes, including breaking changes. However, many of these changes can be addressed while still running against version 4.x.

To ensure a smooth migration to 5.x, we highly recommend first upgrading to the latest release of 4.x. Then, review and address the following deprecation notices to align your codebase with supported patterns. And finally, jump to the [next section](#update-to-5x) to deal with the last remaining changes not addressable from 4.x.

So the very first step is to make sure you run against the latest release of 4.x. It can be achieved by running the following command:

```bash npm2yarn
npm install --save-dev fast-check@4
```

Once there, follow the steps below.

### Replace default imports

Default imports are not available anymore in 5.x. Everything has to go through named or namespace imports. As such, you have to rewrite:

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

You can automate the move to `import * as fc` with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/defaultImport <path>
```

### Move to `asyncProperty`

Starting in 5.x, all properties will behave as `asyncProperty` used to in 4.11.x. As such, our recommendation is to migrate all your usages of `property` to `asyncProperty` while still on 4.x. The move implies considering any assertion call on a previously synchronous property as asynchronous.

```diff
-test('my property', () => {
-  fc.assert(fc.property(arb, predicate));
+test('my property', async () => {
+  await fc.assert(fc.asyncProperty(arb, predicate));
 });
```

If not already the case on your project, we highly recommend toggling ON the [`@typescript-eslint/no-floating-promises`](https://typescript-eslint.io/rules/no-floating-promises/) linting rule in your setup of ESLint or Oxlint. It will help you make sure that all assertions have been properly awaited and that none got missed.

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/propertyToAsyncProperty <path>
```

### Replace life-cycle hooks

Properties won't expose `beforeEach` or `afterEach` anymore. Such life-cycle hooks will only be exposed via our newly integrated plugin system.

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

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/lifecyclePlugins <path>
```

### Replace runner parameters

But our plugins are not limited to life-cycle hooks. Many other options have been migrated from bare parameters passed to the `assert` or `configureGlobal` calls to built-in plugins.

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

While doing the move, if you want to be as close as possible to the previous behavior, you should be aware that parameters were previously executed in a precise order that you can now tweak. As such, `plugins: [fc.timeout(1000), fc.skipEqualValues()]` is not the same as `plugins: [fc.skipEqualValues(), fc.timeout(1000)]`, while `timeout: 1000, skipEqualValues: true` and `skipEqualValues: true, timeout: 1000` were exactly the same.

With everything enabled, including life-cycle hooks, the order matching the one of 4.x is:

```ts
await fc.assert(property, {
  plugins: [
    fc.beforeEach(setUp),
    fc.afterEach(tearDown),
    fc.ignoreEqualValues(),
    fc.skipEqualValues(),
    fc.interruptAfterTimeLimit(60_000),
    fc.unbiased(),
    fc.timeout(1000),
  ],
});
```

Each plugin wraps the ones declared after it. In other words, the order above executes life-cycle hooks for every run even the ones skipped by `skipEqualValues`. It does not count the time spent in these life-cycle hooks for `timeout`, exactly as the old syntax did in 4.x.

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/runnerPlugins <path>
```

### Drop `skipAllAfterTimeLimit`

The `skipAllAfterTimeLimit` parameter will be dropped in 5.x without any strict equivalent. The closest alternative is the `interruptAfterTimeLimit` plugin, which stops the execution instead of skipping all the remaining runs:

```diff
 await fc.assert(property, {
-  skipAllAfterTimeLimit: 1000,
+  plugins: [fc.interruptAfterTimeLimit(1000, { failOnInterrupt: true })],
 });
```

Without `failOnInterrupt: true`, reaching the limit is not a failure as long as at least one run succeeded and none failed.

### Move reporters to plugins

The `reporter` and `asyncReporter` parameters are not available anymore in 5.x. As such, you have to move your reporter into a plugin:

```diff
 await fc.assert(property, {
-  asyncReporter: myReporter,
+  noDefaultPlugins: true,
+  plugins: [() => ({ onAllRunsComplete: myReporter })],
 });
```

Please note that without `noDefaultPlugins: true`, the default reporter would still run in addition to yours. That said, it's fine as long as your own reporter throws at least in the same cases as the default one. Errors thrown by your own reporter will be the ones reported.

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/runnerPlugins <path>
```

### Replace `check` with `assert`

The `check` runner was mostly equivalent to `assert` but without any default error handling. To reduce our API surface and simplify the understanding of the library, we dropped the `check` helper in 5.0.0. But you can still have `check` back using this kind of diff:

```diff
-const out = await fc.check(fc.asyncProperty(fc.integer(), predicate));
+let out!: fc.RunDetails<[number]>;
+await fc.assert(fc.asyncProperty(fc.integer(), predicate), {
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

In 4.x, the same diff works with the synchronous `property`, without having to await `assert`. Starting in 5.x, `assert` always has to be awaited, see [Move to `asyncProperty`](#move-to-asyncproperty).

You can automate part of this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/checkToAssert <path>
```

### Move to `stringUnit`

The deprecated `noUnicodeString` and `withUnicodeString` constraints will finally be dropped in 5.x. Replace them with the corresponding value of `stringUnit`:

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

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/stringUnit <path>
```

### Drop `randomType` strings

The `randomType` parameter passed to `assert` and other helpers no longer accepts a string. To select a different generator, pass its factory function instead. Add `pure-rand` as a direct dependency of your project if you import it:

```diff
+import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';

 await fc.assert(property, {
-  randomType: 'xoroshiro128plus',
+  randomType: xoroshiro128plus,
 });
```

Please note that the default `randomType` used by fast-check is `xorshift128plus` from pure-rand.

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/randomTypeFactory <path>
```

### Move to pure-rand v8

This one only affects users passing their own random generators, either to `randomType` or to the constructor of `Random`. In 5.x, they must be jumpable generators following the API of pure-rand v8. If they come from pure-rand, upgrade it to v8:

```bash npm2yarn
npm install --save-dev pure-rand@8
```

Please note that `mersenne` only supports jumps since pure-rand 8.3.0. If you pass it to `randomType`, make sure to use at least this version.

As pure-rand v8 does not expose anything from its root anymore, you also have to adapt your imports:

```diff
-import { xoroshiro128plus } from 'pure-rand';
+import { xoroshiro128plus } from 'pure-rand/generator/xoroshiro128plus';
```

The type `RandomGenerator` will not be exported by fast-check anymore. Use the one of pure-rand instead:

```diff
-import type { RandomGenerator } from 'fast-check';
+import type { JumpableRandomGenerator } from 'pure-rand/types/JumpableRandomGenerator';
```

If you implemented your own generator, `next` and `jump` must now mutate the instance, exactly as `unsafeNext` and `unsafeJump` used to do. Contrary to 4.x, `jump` is not optional anymore:

```diff
-class MyGenerator implements RandomGenerator {
+class MyGenerator implements JumpableRandomGenerator {
   clone(): MyGenerator { /* ... */ }
-  next(): [number, MyGenerator] { /* ... */ }
-  jump(): MyGenerator { /* ... */ }
-  unsafeNext(): number { /* ... */ }
-  unsafeJump(): void { /* ... */ }
+  next(): number { /* former unsafeNext */ }
+  jump(): void { /* former unsafeJump */ }
   getState(): readonly number[] { /* ... */ }
 }
```

### Generics of `dictionary`

If you explicitly pass generics to `dictionary`, 5.x will also require the type of the keys:

```diff
-fc.dictionary<number>(fc.string(), fc.nat());
+fc.dictionary<string, number>(fc.string(), fc.nat());
```

### Fewer methods on `Random`

This one only affects users having implemented their own `Arbitrary`. Several methods will be dropped from the instance of `Random` passed to `generate`. All of them can already be replaced by `nextInt` with explicit bounds:

```diff
-mrng.next(8);
+mrng.nextInt(0, 255);

-mrng.nextBoolean();
+mrng.nextInt(0, 1) === 1;

-mrng.nextInt();
+mrng.nextInt(-2147483648, 2147483647);

-mrng.nextDouble();
+(mrng.nextInt(0, 2 ** 26 - 1) * 2 ** 27 + mrng.nextInt(0, 2 ** 27 - 1)) / 2 ** 53;
```

You can automate part of this change with the following codemod. It only considers variables explicitly typed as `Random`:

```bash npm2yarn
npx @fast-check/codemod@latest v5/randomMethods <path>
```

## Update to 5.x

After applying the recommendations for migrating to the latest 4.x, it's time for 5.x. You can move to it by running the following command:

```bash npm2yarn
npm install --save-dev fast-check@5
```

But you may not be done yet! Some of the breaking changes coming in 5.x cannot be patched from 4.x and require dedicated handling.

### ES Modules only

We dropped the CommonJS build of fast-check. CommonJS projects can still call `require('fast-check')`, as Node supports requiring ES Modules since 22.12.0. But you may have to check that your test runner or bundler is able to load them too.

### TypeScript configuration

With TypeScript 6 and above, the default configuration works with fast-check. You have nothing to do unless you changed how TypeScript resolves modules.

With TypeScript 5.8 and 5.9, set `module` explicitly. When it's missing or set to `commonjs`, TypeScript relies on its legacy `node` mode, which ignores the `exports` field of `package.json`. We recommend one of these configurations:

- `"module": "nodenext"` if Node runs your code directly. If you also set `moduleResolution`, remove it or TypeScript will report `TS5109`.
- `"module": "esnext"` with `"moduleResolution": "bundler"` if your code goes through a bundler or a tool such as Vitest.

If you still get errors on your imports, look for yours:

- **`TS2307: Cannot find module '...' or its corresponding type declarations`**: Your project ignores the `exports` field, either because of the legacy `node` mode or because it sets `resolvePackageJsonExports` to `false`. Move to one of the configurations above and drop `resolvePackageJsonExports`. If you cannot, it depends on the module mentioned in the error:
  - `fast-check`: Upgrade to the latest version of 5.x. Only versions 5.0.0 and 5.0.1 have this problem.
  - `pure-rand/types/JumpableRandomGenerator`: Set `skipLibCheck` to `true`.
  - `@fast-check/vitest` or another of our packages: There is no alternative, you have to change your configuration.
- **`TS1479: The current file is a CommonJS module whose imports will produce 'require' calls`**: With `node16` and `node18`, TypeScript refuses to `require` ES Modules even if Node supports it. Set `module` to `nodenext`, or to `node20` if you have at least TypeScript 5.9.
- **`TS1192: Module '"[...]/fast-check"' has no default export`**: Follow [Replace default imports](#replace-default-imports).

### Always await `assert`

Normally, this one has already been handled if you carefully followed [Move to `asyncProperty`](#move-to-asyncproperty) in the previous section.

The `assert` runner now always returns a `Promise<void>`.

```diff
-test('checks the property', () => {
-  fc.assert(fc.property(fc.integer(), predicate));
+test('checks the property', async () => {
+  await fc.assert(fc.property(fc.integer(), predicate));
 });
```

### Extra predicate argument

Predicates now receive an execution context after the generated values. You only have to care about it if your predicate uses rest parameters, `arguments` or optional parameters:

```diff
-fc.property(fc.string(), isValid); // with isValid: (value: string, options?: Options) => boolean
+fc.property(fc.string(), (value) => isValid(value));
```

### `timeout` on sync predicates

The `timeout` plugin had no effect on synchronous predicates. It now marks them as failed when they exceed the limit. As before, it cannot stop them. It only reports the failure once the predicate returns.

### Changes on `sample`

The `sample` runner is now asynchronous. Its signature is closer to the one of `assert`. As such, you have to await it. When customizing it, you also have to pass its options as an object instead.

```diff
-const values = fc.sample(fc.integer(), 10);
+const values = await fc.sample(fc.integer(), { numRuns: 10 });
```

Its behavior has been re-aligned with `assert`. As such, it also executes plugins. The same as with `assert`, you can opt out of the global ones by passing `noGlobalPlugins: true`.

The sampling behavior of properties has slightly changed, as sampling now runs the predicate. If you want to preserve the past behavior, you have to explicitly ask for it as shown below:

```diff
-const values = fc.sample(property);
+const values = await fc.sample(property, { noPredicateExecution: true });
```

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/sample <path>
```

### Changes on `statistics`

The `statistics` runner received the same changes as [`sample`](#changes-on-sample). On top of that, it does not print anything anymore. It returns the statistics and lets you print them with `logStatistics`:

```diff
-fc.statistics(fc.integer(), classify, { numRuns: 1000, logger: myLogger });
+const stats = await fc.statistics(fc.integer(), classify, { numRuns: 1000 });
+fc.logStatistics(stats, myLogger);
```

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v5/statistics <path>
```

### Default error reporting

The `includeErrorInReport` parameter has been moved from `assert` to the `defaultReporter` plugin:

```diff
 await fc.assert(property, {
-  includeErrorInReport: true,
+  noDefaultPlugins: true,
+  plugins: [fc.defaultReporter({ includeErrorInReport: true })],
 });
```

In case you were setting it using our global settings, a similar change has to be applied:

```diff
-fc.configureGlobal({ includeErrorInReport: true });
+fc.installGlobalPlugin(fc.defaultReporter({ includeErrorInReport: true }));
```

The helpers `defaultReportMessage` and `asyncDefaultReportMessage` have also been dropped. If you were using them to report failures, use `defaultReporter` instead.

### Replace `infiniteStream`

The `infiniteStream` arbitrary is now called `iterator` and may also generate finite iterators, including empty ones. To preserve the previous behavior, you have to ask for infinite ones only:

```diff
-fc.infiniteStream(fc.integer());
+fc.iterator(fc.integer(), { minLength: Number.POSITIVE_INFINITY });
```

Please note that the generated values are now native iterators. Code relying on the methods of our former `Stream` may have to be adapted.

### Bigint values in `falsy`

Bigints are not opt-in anymore for `falsy`. As such, `0n` is now always part of the values it can generate. If having bigints is an issue in your code, you have to switch to an inlined equivalent of the previous `falsy`:

```diff
-fc.falsy();
+fc.constantFrom(false, null, undefined, 0, '', Number.NaN);
```

### Bigint typed arrays

As soon as `withTypedArray` is enabled, `object` and `anything` can now generate `BigInt64Array` and `BigUint64Array`, even without `withBigInt`.

### Altered globals

In the past, fast-check captured the globals and built-in methods it relies on, to resist tests altering them. Most of these captures have been dropped. If your tests may alter globals, we recommend [`@fast-check/poisoning`](https://npmx.dev/package/@fast-check/poisoning) to detect it and restore them.

### Fewer runtime checks

We removed runtime checks already covered by our typings. Make sure your code respects our type definitions, otherwise fast-check may silently run with broken inputs.

### Custom reporters

If you wrote your own reporter, you may have to adapt the way it reads `failed` and `interrupted` from `RunDetails`.

| Outcome of the run                     | `failed` | `interrupted` | In 4.x                                                                         |
| -------------------------------------- | -------- | ------------- | ------------------------------------------------------------------------------ |
| Interrupted without any failure        | `false`  | `true`        | `failed` was `true` if `markInterruptAsFailure` was set or if no run succeeded |
| Too many skipped values                | `true`   | `true`        | `interrupted` was `false`                                                      |
| Failure in the `beforeAll` of a plugin | `true`   | `false`       | `beforeAll` did not exist                                                      |

As such, the type `RunDetailsFailureInterrupted` has been removed. Failures in `beforeAll` come with a new type called `RunDetailsFailurePluginSetup` and do not have any counterexample.

### Replace `Stream`

Our `Stream` class and the `stream` helper have been replaced by native iterators. If you implemented your own `Arbitrary`, its `shrink` method has to return an `IteratorObject`:

```diff
-shrink(value: T, context: unknown): fc.Stream<fc.Value<T>> {
-  return fc.Stream.nil();
+shrink(value: T, context: unknown): IteratorObject<fc.Value<T>> {
+  return Iterator.from<fc.Value<T>>([]);
 }
```

Here is a mapping for the most common usages:

| Previous expression       | Replacement               |
| ------------------------- | ------------------------- |
| `fc.Stream.nil()`         | `Iterator.from([])`       |
| `fc.Stream.of(a, b)`      | `Iterator.from([a, b])`   |
| `fc.stream(iterator)`     | `Iterator.from(iterator)` |
| `new fc.Stream(iterator)` | `Iterator.from(iterator)` |

Methods such as `map`, `filter`, `flatMap`, `take`, `drop` or `every` exist on native iterators. The others, `join`, `takeWhile`, `dropWhile`, `has` and `getNthOrLast`, have to be rewritten on your side, with a generator function for instance.

### Custom properties

The interfaces `IRawProperty`, `IProperty`, `IAsyncProperty` and their `WithHooks` variants have been merged into `Property`. If you have your own implementation of a property or your own runner, you may have to adapt it to the following changes.

| Method                             | In 5.x                                                                                                            |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `isAsync`                          | Removed                                                                                                           |
| `runBeforeEach` and `runAfterEach` | Removed                                                                                                           |
| `run`                              | Receives the execution context as its second argument and returns its result either directly or through a promise |
| `shrink`                           | Returns a native iterator, see [Replace `Stream`](#replace-stream)                                                |

### Custom plugins

Plugins defining `decorateRun` have to forward the execution context, as predicates and other plugins rely on it:

```diff
 const myPlugin: fc.UniversalPlugin = () => ({
-  decorateRun: (nestedRun) => (value) => nestedRun(value),
+  decorateRun: (nestedRun) => (value, executionContext) => nestedRun(value, executionContext),
 });
```

## Drop deprecated APIs

Some APIs are deprecated as soon as you land on 5.x. They will still work for the whole life of 5.x, but they may be removed in a future major version.

### Drop `asyncProperty`

Since 5.x, `asyncProperty` is just an alias of `property`. Both accept synchronous and asynchronous predicates. As such, `asyncProperty` does not make much sense anymore.

```diff
-await fc.assert(fc.asyncProperty(arb, predicate));
+await fc.assert(fc.property(arb, predicate));
```

In a way, the diff shown above reverts the renaming made while on 4.x, see [Move to `asyncProperty`](#move-to-asyncproperty). We decided to go through `asyncProperty` because `assert` does not return any promise for synchronous properties in 4.x. Awaiting it directly would have been reported as an error for users of the [`@typescript-eslint/await-thenable`](https://typescript-eslint.io/rules/await-thenable/) linting rule. Proposing a move to `asyncProperty` was a smoother choice, as it explicitly flags what has been migrated and what has not.

You can automate this change with the following codemod:

```bash npm2yarn
npx @fast-check/codemod@latest v6/asyncPropertyToProperty <path>
```
