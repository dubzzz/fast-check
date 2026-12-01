# 0.0.2

_More reliable migrations to fast-check v5_
[[Code](https://github.com/dubzzz/fast-check/tree/codemod%2Fv0.0.2)][[Diff](https://github.com/dubzzz/fast-check/compare/codemod%2Fv0.0.1...codemod%2Fv0.0.2)]

## Fixes

- ([PR#7670](https://github.com/dubzzz/fast-check/pull/7670)) Bug: Inline assertions when migrating check results
- ([PR#7703](https://github.com/dubzzz/fast-check/pull/7703)) Bug: Preserve files with no migration
- ([PR#7699](https://github.com/dubzzz/fast-check/pull/7699)) Bug: Fix scope lookup in optional catch clauses
- ([PR#7702](https://github.com/dubzzz/fast-check/pull/7702)) Bug: Preserve input line endings
- ([PR#7677](https://github.com/dubzzz/fast-check/pull/7677)) Clean: Remove stale changesets

# 0.0.1

_First (real) release of `@fast-check/codemod`_
[[Code](https://github.com/dubzzz/fast-check/tree/codemod%2Fv0.0.1)]

## Features

- ([PR#7556](https://github.com/dubzzz/fast-check/pull/7556)) Setup and first transform
- ([PR#7623](https://github.com/dubzzz/fast-check/pull/7623)) Migrate Random methods with v5/randomMethods
- ([PR#7622](https://github.com/dubzzz/fast-check/pull/7622)) Migrate Unicode flags with v5/stringUnit
- ([PR#7632](https://github.com/dubzzz/fast-check/pull/7632)) Rename asyncProperty to property
- ([PR#7625](https://github.com/dubzzz/fast-check/pull/7625)) Migrate random generator names to factories
- ([PR#7626](https://github.com/dubzzz/fast-check/pull/7626)) Migrate check calls to assert
- ([PR#7648](https://github.com/dubzzz/fast-check/pull/7648)) Move from `property` to `asyncProperty`
- ([PR#7627](https://github.com/dubzzz/fast-check/pull/7627)) Migrate sample calls
- ([PR#7638](https://github.com/dubzzz/fast-check/pull/7638)) Migrate statistics calls
- ([PR#7617](https://github.com/dubzzz/fast-check/pull/7617)) Migrate v4 runner settings and reporters to plugins
- ([PR#7620](https://github.com/dubzzz/fast-check/pull/7620)) Migrate lifecycle hooks to plugins

## Fixes

- ([PR#7642](https://github.com/dubzzz/fast-check/pull/7642)) Bug: Report unsupported migration patterns
- ([PR#7631](https://github.com/dubzzz/fast-check/pull/7631)) Doc: Order transforms and classify fixtures
- ([PR#7651](https://github.com/dubzzz/fast-check/pull/7651)) Refactor: Rework existing codemods
