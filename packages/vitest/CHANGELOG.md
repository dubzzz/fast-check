# 0.6.2

_Fix the order of `afterEach` hooks in `test.prop`_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.6.2)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.6.1...vitest%2Fv0.6.2)]

## Features



## Fixes

- ([PR#7762](https://github.com/dubzzz/fast-check/pull/7762)) Bug: The afterEach hook now fires in the correct order.
- ([PR#7742](https://github.com/dubzzz/fast-check/pull/7742)) CI: Strip JSDoc from emitted JavaScript files

# 0.6.1

_Simplify internal calls to `asyncProperty` and clarify compatibility requirements_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.6.1)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.6.0...vitest%2Fv0.6.1)]

## Fixes

- ([PR#7671](https://github.com/dubzzz/fast-check/pull/7671)) Doc: Update compatibility requirements and README links
- ([PR#7674](https://github.com/dubzzz/fast-check/pull/7674)) Refactor: Use `fc.asyncProperty` directly

# 0.6.0

_Get ready for fast-check@5_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.6.0)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.5.0...vitest%2Fv0.5.0)]

## Breaking changes

- ([PR#7359](https://github.com/dubzzz/fast-check/pull/7359)) Move to plugins for time-limits
- ([PR#7364](https://github.com/dubzzz/fast-check/pull/7364)) Switch to life-cycle plugins over methods

## Fixes

- ([PR#7618](https://github.com/dubzzz/fast-check/pull/7618)) Bug: Ensure compatibility with v4/5

---

# 0.5.0

_Support for plugins and for Vitest v5_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.5.0)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.4.1...vitest%2Fv0.5.0)]

## Features

- ([PR#7219](https://github.com/dubzzz/fast-check/pull/7219)) Support plugin API of fast-check
- ([PR#7244](https://github.com/dubzzz/fast-check/pull/7244)) Support Vitest 5

---

# 0.4.1

_Support `test.each`_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.4.1)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.4.0...vitest%2Fv0.4.1)]

## Fixes

- ([PR#6804](https://github.com/dubzzz/fast-check/pull/6804)) Bug: Fix runtime exception with `test.each`
- ([PR#6865](https://github.com/dubzzz/fast-check/pull/6865)) Test: Strip AI env vars in child processes

# 0.4.0

_Move to modern APIs introduced by vitest 4.1_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.4.0)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.3.0...vitest%2Fv0.4.0)]

## Features

- ([PR#6766](https://github.com/dubzzz/fast-check/pull/6766)) Get rid of deprecated vitest/suite imports

## Fixes

- ([PR#6812](https://github.com/dubzzz/fast-check/pull/6812)) Doc: Document requirements for 0.4.0

---

# 0.3.0

_Support `beforeEach`/`afterEach` hooks and ESM-only bundle_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.3.0)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.2.4...vitest%2Fv0.3.0)]

## Breaking changes

- ([PR#6499](https://github.com/dubzzz/fast-check/pull/6499)) Drop CommonJS support
- ([PR#6504](https://github.com/dubzzz/fast-check/pull/6504)) Drop useless "typesVersions"
- ([PR#6695](https://github.com/dubzzz/fast-check/pull/6695)) Support for `beforeEach`/`afterEach` in `@fast-check/vitest`

## Fixes

- ([PR#6508](https://github.com/dubzzz/fast-check/pull/6508)) CI: Speed-up build with rolldown
- ([PR#6657](https://github.com/dubzzz/fast-check/pull/6657)) Doc: Update Readme to point to npmx
- ([PR#6697](https://github.com/dubzzz/fast-check/pull/6697)) Doc: Document beforeEach/afterEach hook support and limitations
- ([PR#6382](https://github.com/dubzzz/fast-check/pull/6382)) Test: Reactivate skipped .only.prop tests

---

# 0.2.4

_Fix support for global configurations of numRuns and others_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.2.4)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.2.3...vitest%2Fv0.2.4)]

## Fixes

- ([PR#6317](https://github.com/dubzzz/fast-check/pull/6317)) Bug: Don't nest executions of properties

# 0.2.3

_Support Vitest v4_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.2.3)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.2.2...vitest%2Fv0.2.3)]

## Fixes

- ([PR#6217](https://github.com/dubzzz/fast-check/pull/6217)) Dependencies: Extend peer dependency range to support Vitest v4

# 0.2.2

_Better integration with Vitest when using fast-check v3_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.2.2)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.2.1...vitest%2Fv0.2.2)]

## Fixes

- ([PR#6048](https://github.com/dubzzz/fast-check/pull/6048)) Bug: No shallow diff in Vitest, full diff by default

# 0.2.1

_Forward errors properly when using fast-check v3_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.2.1)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.2.0...vitest%2Fv0.2.1)]

## Fixes

- ([PR#5913](https://github.com/dubzzz/fast-check/pull/5913)) Bug: Forward errors with fast-check@3

# 0.2.0

_Extend property based capabilities to basic tests_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.2.0)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.1.6...vitest%2Fv0.2.0)]

## Features

- ([PR#5846](https://github.com/dubzzz/fast-check/pull/5846)) Access random from any test

---

# 0.1.6

_Support fast-check v4_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.1.6)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.1.5...vitest%2Fv0.1.6)]

## Fixes

- ([PR#5811](https://github.com/dubzzz/fast-check/pull/5811)) CI: Update tsconfig to common config
- ([PR#5792](https://github.com/dubzzz/fast-check/pull/5792)) Dependencies: Add support for fast-check v4
- ([PR#5764](https://github.com/dubzzz/fast-check/pull/5764)) Lint: Abide by lint rule `no-duplicate-type-constituents`
- ([PR#5766](https://github.com/dubzzz/fast-check/pull/5766)) Typings: No intermediate var to declare our types

# 0.1.5

_Extend support to vitest v3_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.1.5)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.1.4...vitest%2Fv0.1.5)]

## Fixes

- ([PR#5637](https://github.com/dubzzz/fast-check/pull/5637)) CI: Flag vitest v3 as supported

# 0.1.4

_Rework our testing stack_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.1.4)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.1.3...vitest%2Fv0.1.4)]

## Fixes

- ([PR#5350](https://github.com/dubzzz/fast-check/pull/5350)) CI: Move to Vitest
- ([PR#5352](https://github.com/dubzzz/fast-check/pull/5352)) CI: Drop unneeded configuration files
- ([PR#5380](https://github.com/dubzzz/fast-check/pull/5380)) Test: Make tests run concurrently
- ([PR#5379](https://github.com/dubzzz/fast-check/pull/5379)) Test: Better scoping of tests execution
- ([PR#5384](https://github.com/dubzzz/fast-check/pull/5384)) Test: Add retry for Node 23

# 0.1.3

_Export missing types_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.1.3)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.1.2...vitest%2Fv0.1.3)]

## Fixes

- ([PR#5200](https://github.com/dubzzz/fast-check/pull/5200)) Refactor: Add missing types on exported

# 0.1.2

_Allow vitest v2 as a peer dependency_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.1.2)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.1.1...vitest%2Fv0.1.2)]

## Fixes

- ([PR#5108](https://github.com/dubzzz/fast-check/pull/5108)) Bump: Update vitest monorepo to v2 (major)

# 0.1.1

_Adapt code to new lint rules_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.1.1)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.1.0...vitest%2Fv0.1.1)]

## Fixes

- ([PR#4933](https://github.com/dubzzz/fast-check/pull/4933)) Script: Switch on more eslint rules

# 0.1.0

_Declare root of the package as ESM_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.1.0)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.9...vitest%2Fv0.1.0)]

## Breaking changes

- ([PR#4586](https://github.com/dubzzz/fast-check/pull/4586)) CI: Move build chain to ESM

## Fixes

- ([PR#4603](https://github.com/dubzzz/fast-check/pull/4603)) CI: Migrate jest to esm

# 0.0.9

_Stricter declaration of peers and better imports_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.9)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.8...vitest%2Fv0.0.9)]

## Features

- ([PR#4423](https://github.com/dubzzz/fast-check/pull/4423)) Prefer "import type" over raw "import"

## Fixes

- ([PR#4544](https://github.com/dubzzz/fast-check/pull/4544)) Bug: Stricter (peer) range definition for vitest
- ([PR#4289](https://github.com/dubzzz/fast-check/pull/4289)) CI: Fix broken typing checks in CI
- ([PR#4282](https://github.com/dubzzz/fast-check/pull/4282)) Test: Confirm typings work well

# 0.0.8

_Fix typings for node native esm_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.8)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.7...vitest%2Fv0.0.8)]

## Fixes

- ([PR#4262](https://github.com/dubzzz/fast-check/pull/4262)) Bug: Fix typings for node native esm

# 0.0.7

_Better support for types on ESM targets_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.7)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.6...vitest%2Fv0.0.7)]

## Fixes

- ([PR#4178](https://github.com/dubzzz/fast-check/pull/4178)) Bug: Better declare ESM's types
- ([PR#4033](https://github.com/dubzzz/fast-check/pull/4033)) Tooling: Update formatting

# 0.0.6

_Update URL of the logo_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.6)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.5...vitest%2Fv0.0.6)]

## Fixes

- ([PR#3869](https://github.com/dubzzz/fast-check/pull/3869)) Doc: Update logo url

# 0.0.5

_Attach provenance to the packages_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.5)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.4...vitest%2Fv0.0.5)]

## Fixes

- ([PR#3774](https://github.com/dubzzz/fast-check/pull/3774)) Security: Attach provenance to the packages

# 0.0.4

_Proper type declaration in package.json_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.4)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.3...vitest%2Fv0.0.4)]

## Fixes

- ([PR#3721](https://github.com/dubzzz/fast-check/pull/3721)) Bug: Proper type declaration

# 0.0.3

_Fix vitest import failing due to TestBuilder_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.3)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.2...vitest%2Fv0.0.3)]

## Fixes

- ([PR#3660](https://github.com/dubzzz/fast-check/pull/3660)) Bug: Fix vitest import failing due to TestBuilder

# 0.0.2

_Support `it.skip`, `it.fails` and others_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.2)][[Diff](https://github.com/dubzzz/fast-check/compare/vitest%2Fv0.0.1...vitest%2Fv0.0.2)]

## Fixes

- ([PR#3591](https://github.com/dubzzz/fast-check/pull/3591)) Bug: Add support for deeper runners
- ([PR#3590](https://github.com/dubzzz/fast-check/pull/3590)) Test: Add basic units on vitest

# 0.0.1

_First stable release of `@fast-check/vitest`_
[[Code](https://github.com/dubzzz/fast-check/tree/vitest%2Fv0.0.1)]

Making integration of fast-check with `vitest` even simpler.
