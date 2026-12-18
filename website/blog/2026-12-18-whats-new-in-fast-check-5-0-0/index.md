---
title: What's new in fast-check 5.0.0?
authors: [dubzzz]
tags: [release, major-version, migration, breaking-changes, plugins]
---

The release of fast-check 5.0.0 marks the end of the 4.x series. With this new version, synchronous and asynchronous properties merge into a single `property`, many runner options move to plugins and a lot of code kept for older environments got dropped. The result is a lighter core that is simpler to understand and easier to extend.

Continue reading to explore the detailed updates it brings.

{/* truncate */}

## Migration guide

The migration process to get to v5 has been fully detailed in our [migration guide from 4.x to 5.x](/docs/migration-guide/from-4.x-to-5.x/). That said, in many cases it can be summarized by the following steps:

```bash npm2yarn
# Bump to latest 4.x
npm install --save-dev fast-check@4
```

```bash npm2yarn
# Prepare for 5.x while still on 4.x
npx @fast-check/codemod@latest v5/preUpgrade <path>
```

```bash npm2yarn
# Upgrade to 5.x
npm install --save-dev fast-check@5
```

```bash npm2yarn
# Apply the last required changes
npx @fast-check/codemod@latest v5/minimal <path>
```

```bash npm2yarn
# Drop deprecated APIs (optional)
npx @fast-check/codemod@latest v5/recommended <path>
```

Our recommendation is to review the changes, commit them and make sure that your CI passes after each of the proposed steps. In case of doubt, refer to our migration guide.

## Key takeaways

Heading to v5 has been a long journey. It took literally months and way more time than we expected. But we finally made it and are pretty happy with the proposed version.

### One `property` to rule them all

Since the early days of fast-check, we have had this dilemma of synchronous versus asynchronous workflows. When we started the project back in 2017, asynchronous code was already around but many test runners did not make it the default. It also used to be pretty slow compared to the equivalent synchronous code.

As such, we came up with two primitives: `property` for any synchronous predicate and `asyncProperty` for asynchronous ones.

But it made the API less shiny. Our documentation had to clearly introduce both concepts very early and our end-users had to think about them whenever switching from one to the other.

With 5.0.0, we removed that complexity. Now both synchronous and asynchronous predicates are supported by `property`. All calls to `assert` have to be awaited. There is no more synchronous flow. And all of that while preserving performance. Our new execution flow is supposed to be on par with v4 for synchronous predicates and way faster for asynchronous ones. The performance of properties with asynchronous predicates is now close to that of synchronous ones.

```ts
test('strings survive a JSON round trip', async () => {
  await fc.assert(fc.property(fc.string(), (s) => JSON.parse(JSON.stringify(s)) === s));
});
```

### Extend the framework with plugins

Our second big addition has been our plugin system. First released in 4.10.0 and then extended in 4.11.0, it has been designed to offer our users a higher degree of customization. For quite some time, some issues were hard to solve given they required developments mostly answering one user's specific need. Even for needs spread across users, there was always a balance to find between what should be in the core and what should stay in userland.

As a maintainer, I had been waiting for this plugin system for a long time. I built it in a way that lets you extend the framework and lets me keep focusing on its core.

You can learn more about our plugins in their [documentation](/docs/reference/configuration/plugins/). We also plan to add more material describing them, explaining how to build them and showcasing some of the best ones built by our community.

### A lighter and more modern core

Finally, fast-check 5.0.0 drops CommonJS support. The new version only ships an ESM build. We also relied more on the latest features provided by ECMAScript, notably iterator helpers, to reduce the size of our bundle. This release is 66% lighter than the last 4.x version in install size.

## Changelog since 4.10.1

The version 5.0.0 is based on version 4.10.1.

### Breaking changes

- ([PR#7296](https://github.com/dubzzz/fast-check/pull/7296)) Allow async properties to behave sync
- ([PR#7303](https://github.com/dubzzz/fast-check/pull/7303)) Drop `property`, replace it by `asyncProperty`
- ([PR#7305](https://github.com/dubzzz/fast-check/pull/7305)) Drop methods from `Random`
- ([PR#7308](https://github.com/dubzzz/fast-check/pull/7308)) Drop global capture of functions
- ([PR#7307](https://github.com/dubzzz/fast-check/pull/7307)) Drop ability to default import from fast-check
- ([PR#7309](https://github.com/dubzzz/fast-check/pull/7309)) Drop string-based PRNG in runner parameters
- ([PR#7310](https://github.com/dubzzz/fast-check/pull/7310)) Drop `Random#nextDouble()`
- ([PR#7312](https://github.com/dubzzz/fast-check/pull/7312)) Rename interfaces for properties
- ([PR#7315](https://github.com/dubzzz/fast-check/pull/7315)) Make `async{Before,After}Each` the defaults
- ([PR#7316](https://github.com/dubzzz/fast-check/pull/7316)) Drop global capture of methods [Batch 2]
- ([PR#7319](https://github.com/dubzzz/fast-check/pull/7319)) Drop global capture of methods [Batch 1]
- ([PR#7320](https://github.com/dubzzz/fast-check/pull/7320)) Return instances of `Iterator` from `shrink`
- ([PR#7321](https://github.com/dubzzz/fast-check/pull/7321)) Drop support for TypeScript <5.7
- ([PR#7318](https://github.com/dubzzz/fast-check/pull/7318)) Drop global capture of methods [Batch 3]
- ([PR#7323](https://github.com/dubzzz/fast-check/pull/7323)) Rename `infiniteStream` into `iterator`
- ([PR#7324](https://github.com/dubzzz/fast-check/pull/7324)) Drop support for `asyncReporter`
- ([PR#7325](https://github.com/dubzzz/fast-check/pull/7325)) Drop CommonJS bundle
- ([PR#7326](https://github.com/dubzzz/fast-check/pull/7326)) Support finite iterators on `iterator`
- ([PR#7328](https://github.com/dubzzz/fast-check/pull/7328)) Merge `defaultReportMessage` and its async version
- ([PR#7332](https://github.com/dubzzz/fast-check/pull/7332)) Drop `xxxEqualValues` parameters
- ([PR#7340](https://github.com/dubzzz/fast-check/pull/7340)) Drop `unbiased` from `Parameters`
- ([PR#7358](https://github.com/dubzzz/fast-check/pull/7358)) Drop `xxxAfterTimeLimit` from `Parameters`
- ([PR#7377](https://github.com/dubzzz/fast-check/pull/7377)) Drop `timeout` from `Parameters`
- ([PR#7386](https://github.com/dubzzz/fast-check/pull/7386)) Drop `beforeEach`/`afterEach` methods
- ([PR#7412](https://github.com/dubzzz/fast-check/pull/7412)) Rename `asyncProperty` into `property`
- ([PR#7430](https://github.com/dubzzz/fast-check/pull/7430)) Drop `reporter` from Parameters
- ([PR#7519](https://github.com/dubzzz/fast-check/pull/7519)) Stop reporting interrupted as failed
- ([PR#7524](https://github.com/dubzzz/fast-check/pull/7524)) Stop exposing the default error report
- ([PR#7526](https://github.com/dubzzz/fast-check/pull/7526)) Remove the check runner
- ([PR#7540](https://github.com/dubzzz/fast-check/pull/7540)) Keep includeErrorInReport only on defaultReporter
- ([PR#7501](https://github.com/dubzzz/fast-check/pull/7501)) Remove deprecated Unicode string options
- ([PR#7580](https://github.com/dubzzz/fast-check/pull/7580)) Make `sample` closer to `assert` and asynchronous
- ([PR#7588](https://github.com/dubzzz/fast-check/pull/7588)) Run predicates when sampling properties
- ([PR#7587](https://github.com/dubzzz/fast-check/pull/7587)) Make statistics asynchronous and return category counts
- ([PR#7592](https://github.com/dubzzz/fast-check/pull/7592)) Spread property values in `statistics`
- ([PR#7811](https://github.com/dubzzz/fast-check/pull/7811)) Generate bigint typed arrays when `withTypedArray` is enabled
- ([PR#7818](https://github.com/dubzzz/fast-check/pull/7818)) Drop `withBigInt` from `falsy`
- ([PR#7836](https://github.com/dubzzz/fast-check/pull/7836)) Merge the overloads of `dictionary`
- ([PR#7837](https://github.com/dubzzz/fast-check/pull/7837)) Require Node.js 22.12.0 or later

### Features

- ([PR#7288](https://github.com/dubzzz/fast-check/pull/7288)) Allow sync predicate on `asyncProperty`
- ([PR#7422](https://github.com/dubzzz/fast-check/pull/7422)) Pass contextualized details to predicates
- ([PR#7426](https://github.com/dubzzz/fast-check/pull/7426)) Support signal in `timeout`
- ([PR#7427](https://github.com/dubzzz/fast-check/pull/7427)) Support signal in `interruptAfterTimeLimit`
- ([PR#7184](https://github.com/dubzzz/fast-check/pull/7184)) Support depth on `array` and derived arbitraries
- ([PR#7523](https://github.com/dubzzz/fast-check/pull/7523)) Add `noDefaultPlugins` to `assert`
- ([PR#7532](https://github.com/dubzzz/fast-check/pull/7532)) Expose defaultReporter as a public plugin
- ([PR#7533](https://github.com/dubzzz/fast-check/pull/7533)) Add `noGlobalPlugins` to opt out of globally installed plugins
- ([PR#7539](https://github.com/dubzzz/fast-check/pull/7539)) Add includeErrorInReport option to defaultReporter
- ([PR#7538](https://github.com/dubzzz/fast-check/pull/7538)) Support post installation of global plugins
- ([PR#7544](https://github.com/dubzzz/fast-check/pull/7544)) Add `beforeAll` hook on our plugin system
- ([PR#7573](https://github.com/dubzzz/fast-check/pull/7573)) Mark long sync runs failed with `timeout`
- ([PR#7594](https://github.com/dubzzz/fast-check/pull/7594)) Support multiple arbitraries in `statistics`
- ([PR#7604](https://github.com/dubzzz/fast-check/pull/7604)) Accept readonly arrays in public inputs and constraints
- ([PR#7606](https://github.com/dubzzz/fast-check/pull/7606)) Make built-in arbitrary constraint inputs readonly
- ([PR#7643](https://github.com/dubzzz/fast-check/pull/7643)) Add back `asyncProperty`, but deprecated

### Fixes

- ([PR#7333](https://github.com/dubzzz/fast-check/pull/7333)) Bug: Plugin `interruptAfterTimeLimit` crashes
- ([PR#7376](https://github.com/dubzzz/fast-check/pull/7376)) Bug: Better type definition on built-in plugins
- ([PR#7421](https://github.com/dubzzz/fast-check/pull/7421)) Bug: Fix swallowed errors at plugin completion
- ([PR#7397](https://github.com/dubzzz/fast-check/pull/7397)) Bug: Preserve NUL code points in regex character ranges
- ([PR#7399](https://github.com/dubzzz/fast-check/pull/7399)) Bug: Parse NUL escapes as characters instead of backreferences
- ([PR#7404](https://github.com/dubzzz/fast-check/pull/7404)) Bug: Support full Unicode code-point escapes in regexes
- ([PR#7405](https://github.com/dubzzz/fast-check/pull/7405)) Bug: Handle escaped surrogate pairs in Unicode regexes
- ([PR#7406](https://github.com/dubzzz/fast-check/pull/7406)) Bug: Support non-Unicode x and u identity escapes
- ([PR#7398](https://github.com/dubzzz/fast-check/pull/7398)) Bug: Shrink Unicode regex ranges using full code points
- ([PR#7431](https://github.com/dubzzz/fast-check/pull/7431)) Bug: Make clones of a scheduler run tasks in the same order
- ([PR#7477](https://github.com/dubzzz/fast-check/pull/7477)) Bug: Fix equal-values caching for lazy and asynchronous values
- ([PR#7653](https://github.com/dubzzz/fast-check/pull/7653)) Bug: Honor long delays in `fc.timeout`
- ([PR#7283](https://github.com/dubzzz/fast-check/pull/7283)) CI: Run independent CI steps concurrently
- ([PR#7295](https://github.com/dubzzz/fast-check/pull/7295)) CI: Run cache restores in the background too
- ([PR#7337](https://github.com/dubzzz/fast-check/pull/7337)) CI: Increase #shards for Linux
- ([PR#7347](https://github.com/dubzzz/fast-check/pull/7347)) CI: Group sanity checks in one job
- ([PR#7348](https://github.com/dubzzz/fast-check/pull/7348)) CI: Separate windows/macos flows
- ([PR#7349](https://github.com/dubzzz/fast-check/pull/7349)) CI: Run type checks cross-tsc within one job
- ([PR#7354](https://github.com/dubzzz/fast-check/pull/7354)) CI: Typecheck against sources
- ([PR#7366](https://github.com/dubzzz/fast-check/pull/7366)) CI: Stricter Renovate config for the 24H rule
- ([PR#7365](https://github.com/dubzzz/fast-check/pull/7365)) CI: Make `changeset` ignore private packages
- ([PR#7371](https://github.com/dubzzz/fast-check/pull/7371)) CI: Faster CI installs with `--trust-lockfile`
- ([PR#7378](https://github.com/dubzzz/fast-check/pull/7378)) CI: Change default VSCode plugins (oxc)
- ([PR#7379](https://github.com/dubzzz/fast-check/pull/7379)) CI: Setup default formatter in VSCode
- ([PR#7384](https://github.com/dubzzz/fast-check/pull/7384)) CI: Drop intermediary check job
- ([PR#7387](https://github.com/dubzzz/fast-check/pull/7387)) CI: Drop unneeded pnpm overrides
- ([PR#7455](https://github.com/dubzzz/fast-check/pull/7455)) CI: Stop labels from triggering CI
- ([PR#7496](https://github.com/dubzzz/fast-check/pull/7496)) CI: Lock GitHub Actions dependencies
- ([PR#7500](https://github.com/dubzzz/fast-check/pull/7500)) CI: Repair stale Node type peers breaking main
- ([PR#7503](https://github.com/dubzzz/fast-check/pull/7503)) CI: Drop useless workspace locations from `package.json`
- ([PR#7504](https://github.com/dubzzz/fast-check/pull/7504)) CI: Explicit node version for dev in `package.json`
- ([PR#7507](https://github.com/dubzzz/fast-check/pull/7507)) CI: Disable Renovate bumps for Node devEngines
- ([PR#7509](https://github.com/dubzzz/fast-check/pull/7509)) CI: Typecheck the Bluesky release script in CI
- ([PR#7510](https://github.com/dubzzz/fast-check/pull/7510)) CI: Automerge routine development dependency and lockfile updates
- ([PR#7514](https://github.com/dubzzz/fast-check/pull/7514)) CI: Preserve setup-node runtime in tests and benchmarks
- ([PR#7515](https://github.com/dubzzz/fast-check/pull/7515)) CI: Refresh Codespaces setup and VS Code presets
- ([PR#7652](https://github.com/dubzzz/fast-check/pull/7652)) CI: Drop MacOS and Windows from the required CI jobs
- ([PR#7712](https://github.com/dubzzz/fast-check/pull/7712)) CI: Run macOS tests and pnpm cache warmup in one job
- ([PR#7713](https://github.com/dubzzz/fast-check/pull/7713)) CI: Share npm publishing steps across packages
- ([PR#7742](https://github.com/dubzzz/fast-check/pull/7742)) CI: Strip JSDoc from emitted JavaScript files
- ([PR#7760](https://github.com/dubzzz/fast-check/pull/7760)) CI: Lint against importing `fast-check` from within itself
- ([PR#7802](https://github.com/dubzzz/fast-check/pull/7802)) CI: Fix broken pnpm lockfile
- ([PR#7343](https://github.com/dubzzz/fast-check/pull/7343)) Clean: Drop useless fallback to `Date` in interrupt plugin
- ([PR#7351](https://github.com/dubzzz/fast-check/pull/7351)) Clean: Drop useless `@internal` comments
- ([PR#7391](https://github.com/dubzzz/fast-check/pull/7391)) Clean: Remove legacy symbol description fallback
- ([PR#7402](https://github.com/dubzzz/fast-check/pull/7402)) Clean: Remove the legacy Error.cause fallback
- ([PR#7499](https://github.com/dubzzz/fast-check/pull/7499)) Clean: Remove legacy TSLint suppression comments
- ([PR#7338](https://github.com/dubzzz/fast-check/pull/7338)) Doc: Updade and fix changelog
- ([PR#7362](https://github.com/dubzzz/fast-check/pull/7362)) Doc: Create `AI_POLICY.md`
- ([PR#7394](https://github.com/dubzzz/fast-check/pull/7394)) Doc: Explain the detached buffer casts for shared buffers
- ([PR#7393](https://github.com/dubzzz/fast-check/pull/7393)) Doc: Correct the supported regex flags in stringMatching
- ([PR#7396](https://github.com/dubzzz/fast-check/pull/7396)) Doc: Explain undefined upper bounds in regex quantifiers
- ([PR#7411](https://github.com/dubzzz/fast-check/pull/7411)) Doc: Correct API versions
- ([PR#7395](https://github.com/dubzzz/fast-check/pull/7395)) Doc: Complete the RFC reference for digit-leading hostnames
- ([PR#7413](https://github.com/dubzzz/fast-check/pull/7413)) Doc: Document property setup and teardown with plugins
- ([PR#7418](https://github.com/dubzzz/fast-check/pull/7418)) Doc: Fix jsdoc of plugins
- ([PR#7465](https://github.com/dubzzz/fast-check/pull/7465)) Doc: Add zek as code contributor
- ([PR#7469](https://github.com/dubzzz/fast-check/pull/7469)) Doc: Add zek as test contributor
- ([PR#7534](https://github.com/dubzzz/fast-check/pull/7534)) Doc: Add a StackBlitz playground at fast-check.dev/new
- ([PR#7598](https://github.com/dubzzz/fast-check/pull/7598)) Doc: Add JacobLey as code,test contributor
- ([PR#7615](https://github.com/dubzzz/fast-check/pull/7615)) Doc: Add changelog for 4.10.3
- ([PR#7635](https://github.com/dubzzz/fast-check/pull/7635)) Doc: Changelog for 4.11.0
- ([PR#7636](https://github.com/dubzzz/fast-check/pull/7636)) Doc: Mark backported options as available since 4.11.0
- ([PR#7647](https://github.com/dubzzz/fast-check/pull/7647)) Doc: Add a v5 preview banner and resume docs publishing
- ([PR#7714](https://github.com/dubzzz/fast-check/pull/7714)) Doc: Release note for 4.11.0
- ([PR#7785](https://github.com/dubzzz/fast-check/pull/7785)) Doc: Enable `npm2yarn` on blog posts
- ([PR#7793](https://github.com/dubzzz/fast-check/pull/7793)) Doc: Add Content-Signal to robots.txt
- ([PR#7795](https://github.com/dubzzz/fast-check/pull/7795)) Doc: Serve pages as Markdown
- ([PR#7799](https://github.com/dubzzz/fast-check/pull/7799)) Doc: Send Markdown as text/markdown
- ([PR#7797](https://github.com/dubzzz/fast-check/pull/7797)) Doc: Link Markdown pages from <head>
- ([PR#7796](https://github.com/dubzzz/fast-check/pull/7796)) Doc: Add Link headers to Markdown pages
- ([PR#7803](https://github.com/dubzzz/fast-check/pull/7803)) Doc: Convert the homepage to Markdown
- ([PR#7806](https://github.com/dubzzz/fast-check/pull/7806)) Doc: Link npm packages to npmx.dev
- ([PR#7805](https://github.com/dubzzz/fast-check/pull/7805)) Doc: Fix broken external links on fast-check.dev
- ([PR#7807](https://github.com/dubzzz/fast-check/pull/7807)) Doc: Nicknames for contributors and sponsors in index.md
- ([PR#7822](https://github.com/dubzzz/fast-check/pull/7822)) Doc: Reorganize documentation and align its URLs
- ([PR#7832](https://github.com/dubzzz/fast-check/pull/7832)) Doc: Add migration guide from v4 to v5
- ([PR#7329](https://github.com/dubzzz/fast-check/pull/7329)) Move: Restructure tests
- ([PR#7284](https://github.com/dubzzz/fast-check/pull/7284)) Performance: Drop defensive checks from `tuple`
- ([PR#7285](https://github.com/dubzzz/fast-check/pull/7285)) Performance: Drop defensive checks from `oneof`
- ([PR#7287](https://github.com/dubzzz/fast-check/pull/7287)) Performance: Drop legacy `num_runs` fallback from parameters
- ([PR#7290](https://github.com/dubzzz/fast-check/pull/7290)) Performance: Drop defensive clamping of `verbose`
- ([PR#7291](https://github.com/dubzzz/fast-check/pull/7291)) Performance: Drop defensive checks from `uuid`
- ([PR#7299](https://github.com/dubzzz/fast-check/pull/7299)) Performance: Avoid async when doable in `asyncProperty`
- ([PR#7300](https://github.com/dubzzz/fast-check/pull/7300)) Performance: Avoid async code path when doable in runner
- ([PR#7306](https://github.com/dubzzz/fast-check/pull/7306)) Performance: Drop defensive checks from `FrequencyArbitrary`
- ([PR#7313](https://github.com/dubzzz/fast-check/pull/7313)) Performance: Drop defensive checks from `check`
- ([PR#7317](https://github.com/dubzzz/fast-check/pull/7317)) Performance: Drop defensive checks from `asyncProperty`
- ([PR#7322](https://github.com/dubzzz/fast-check/pull/7322)) Performance: Faster `stringify` on deep instances
- ([PR#7327](https://github.com/dubzzz/fast-check/pull/7327)) Performance: Faster `stringify` when async toString is provided
- ([PR#7330](https://github.com/dubzzz/fast-check/pull/7330)) Performance: Faster and memory-optim of `asyncStringify`
- ([PR#7388](https://github.com/dubzzz/fast-check/pull/7388)) Performance: Faster execution of synchronous predicates without intermediary `await`s
- ([PR#7400](https://github.com/dubzzz/fast-check/pull/7400)) Performance: Avoid repeated string tokenization states
- ([PR#7389](https://github.com/dubzzz/fast-check/pull/7389)) Performance: Drop unwanted micro-tasks linked to clean-up plugins' hooks
- ([PR#7417](https://github.com/dubzzz/fast-check/pull/7417)) Performance: Reduce allocations in plugin integration
- ([PR#7489](https://github.com/dubzzz/fast-check/pull/7489)) Performance: Reduce microtask overhead in the property runner
- ([PR#7528](https://github.com/dubzzz/fast-check/pull/7528)) Performance: Reduce ticks when running asynchronous completion callbacks
- ([PR#7566](https://github.com/dubzzz/fast-check/pull/7566)) Performance: Improve initialization/memory performance of binary string
- ([PR#7744](https://github.com/dubzzz/fast-check/pull/7744)) Performance: Stop bundling the extra features of `anything` into `json` and `jsonValue`
- ([PR#7748](https://github.com/dubzzz/fast-check/pull/7748)) Performance: Compute CRC32 table of `hash` at runtime
- ([PR#7746](https://github.com/dubzzz/fast-check/pull/7746)) Performance: Resolve Unicode property aliases via JS engine
- ([PR#7756](https://github.com/dubzzz/fast-check/pull/7756)) Performance: Stop importing `fast-check` from within itself
- ([PR#7761](https://github.com/dubzzz/fast-check/pull/7761)) Performance: Share a single error across unmappers
- ([PR#7745](https://github.com/dubzzz/fast-check/pull/7745)) Performance: Store Unicode grapheme ranges in a compact form
- ([PR#7794](https://github.com/dubzzz/fast-check/pull/7794)) Performance: Store Unicode ranges in an even compacter form
- ([PR#7758](https://github.com/dubzzz/fast-check/pull/7758)) Performance: Faster `stringMatching` on regexes with Unicode properties
- ([PR#7286](https://github.com/dubzzz/fast-check/pull/7286)) Refactor: Simplify `requiredKeys` handling in `record`
- ([PR#7314](https://github.com/dubzzz/fast-check/pull/7314)) Refactor: Prefer `0n` notation over `BigInt(0)`
- ([PR#7392](https://github.com/dubzzz/fast-check/pull/7392)) Refactor: Remove the Node 10 negative-zero workaround
- ([PR#7390](https://github.com/dubzzz/fast-check/pull/7390)) Refactor: Use nullish coalescing in lifecycle failure fallbacks
- ([PR#7401](https://github.com/dubzzz/fast-check/pull/7401)) Refactor: Make scheduler sequence status read-only
- ([PR#7416](https://github.com/dubzzz/fast-check/pull/7416)) Refactor: Extracting code outside of `Runner.ts`
- ([PR#7428](https://github.com/dubzzz/fast-check/pull/7428)) Refactor: Refactor worker lifecycle management
- ([PR#7498](https://github.com/dubzzz/fast-check/pull/7498)) Refactor: Refactor error message formatting
- ([PR#7521](https://github.com/dubzzz/fast-check/pull/7521)) Refactor: Rework skipped runs handling
- ([PR#7525](https://github.com/dubzzz/fast-check/pull/7525)) Refactor: Convert default error reporting into a plugin
- ([PR#7571](https://github.com/dubzzz/fast-check/pull/7571)) Refactor: Rely on modern plugins' APIs for `interruptAfterTimeLimit`
- ([PR#7834](https://github.com/dubzzz/fast-check/pull/7834)) Refactor: Represent grapheme ranges as `[start, end]`
- ([PR#7835](https://github.com/dubzzz/fast-check/pull/7835)) Refactor: Simplify the signatures of arbitraries
- ([PR#7331](https://github.com/dubzzz/fast-check/pull/7331)) Script: Drop `:all` suffix from scripts
- ([PR#7339](https://github.com/dubzzz/fast-check/pull/7339)) Script: Switch to `oxfmt`
- ([PR#7352](https://github.com/dubzzz/fast-check/pull/7352)) Script: Bundle comparison script
- ([PR#7353](https://github.com/dubzzz/fast-check/pull/7353)) Script: One `tsconfig.json` for all
- ([PR#7304](https://github.com/dubzzz/fast-check/pull/7304)) Test: Fix mock blowup in FrequencyArbitrary specs
- ([PR#7311](https://github.com/dubzzz/fast-check/pull/7311)) Test: Merge back `frequency` specs in one file
- ([PR#7461](https://github.com/dubzzz/fast-check/pull/7461)) Test: Categorize regexes for tests of `stringMatching`
- ([PR#7462](https://github.com/dubzzz/fast-check/pull/7462)) Test: Add a few extra regex test-cases
- ([PR#7474](https://github.com/dubzzz/fast-check/pull/7474)) Test: Refine scheduler cloning and replay regression tests
- ([PR#7488](https://github.com/dubzzz/fast-check/pull/7488)) Test: Assess microtask overhead of usual flows
- ([PR#7537](https://github.com/dubzzz/fast-check/pull/7537)) Test: Use noGlobalPlugins in tick-count tests
- ([PR#7787](https://github.com/dubzzz/fast-check/pull/7787)) Test: Wait with `setImmediate` instead of `setTimeout(0)` in async tests
- ([PR#7788](https://github.com/dubzzz/fast-check/pull/7788)) Test: Disable user-event delays in the todolist race example
- ([PR#7791](https://github.com/dubzzz/fast-check/pull/7791)) Test: Faster website snippet tests: no Vite transform of fast-check, shared Node compile cache
