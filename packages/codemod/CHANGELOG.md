# 0.0.3

_Presets for v5 migration and support for more test runners_
[[Code](https://github.com/dubzzz/fast-check/tree/codemod%2Fv0.0.3)][[Diff](https://github.com/dubzzz/fast-check/compare/codemod%2Fv0.0.2...codemod%2Fv0.0.3)]

## Features

- ([PR#7706](https://github.com/dubzzz/fast-check/pull/7706)) Add v5 migration presets
- ([PR#7740](https://github.com/dubzzz/fast-check/pull/7740)) Make test callbacks async for Mocha, Jasmine, Bun, node:test and Deno

## Fixes

- ([PR#7722](https://github.com/dubzzz/fast-check/pull/7722)) Bug: Ignore class-field keys and labels when tracking references
- ([PR#7723](https://github.com/dubzzz/fast-check/pull/7723)) Bug: Keep shorthand keys when renaming check results
- ([PR#7724](https://github.com/dubzzz/fast-check/pull/7724)) Bug: Leave reporter and logger parameters for manual migration
- ([PR#7725](https://github.com/dubzzz/fast-check/pull/7725)) Bug: Respect class-expression and enum shadowing in binding lookups
- ([PR#7738](https://github.com/dubzzz/fast-check/pull/7738)) Bug: Migrate statistics loggers that come from a parameter
- ([PR#7730](https://github.com/dubzzz/fast-check/pull/7730)) Bug: Track hook parameters and function context by scope
- ([PR#7751](https://github.com/dubzzz/fast-check/pull/7751)) Bug: Report hooks read from parameter defaults or decorators
- ([PR#7717](https://github.com/dubzzz/fast-check/pull/7717)) Refactor: Use braces for conditional branches
- ([PR#7718](https://github.com/dubzzz/fast-check/pull/7718)) Refactor: Share file parsing, reporting and printing across transforms
- ([PR#7719](https://github.com/dubzzz/fast-check/pull/7719)) Refactor: Share AST node predicates and comment preservation
- ([PR#7720](https://github.com/dubzzz/fast-check/pull/7720)) Refactor: Share fresh-name reservation across transforms
- ([PR#7721](https://github.com/dubzzz/fast-check/pull/7721)) Refactor: Share scope-aware binding lookups across transforms
- ([PR#7726](https://github.com/dubzzz/fast-check/pull/7726)) Refactor: Share import resolution and fast-check name checks
- ([PR#7727](https://github.com/dubzzz/fast-check/pull/7727)) Refactor: Share call traversal and await planning
- ([PR#7728](https://github.com/dubzzz/fast-check/pull/7728)) Refactor: Share options inspection and sampling call handling
- ([PR#7741](https://github.com/dubzzz/fast-check/pull/7741)) Refactor: Keep the let/var input lookup inside propertyToAsyncProperty
- ([PR#7729](https://github.com/dubzzz/fast-check/pull/7729)) Refactor: Share callback analysis between reporter and hook migrations
- ([PR#7731](https://github.com/dubzzz/fast-check/pull/7731)) Refactor: Share the runner plugin order between plugin migrations
- ([PR#7750](https://github.com/dubzzz/fast-check/pull/7750)) Refactor: Keep the reporter migration inside runnerPlugins
- ([PR#7772](https://github.com/dubzzz/fast-check/pull/7772)) Refactor: Simplify the planning of awaits
- ([PR#7771](https://github.com/dubzzz/fast-check/pull/7771)) Refactor: Simplify the detection of variables
- ([PR#7770](https://github.com/dubzzz/fast-check/pull/7770)) Refactor: Simplify the detection of test callbacks
- ([PR#7769](https://github.com/dubzzz/fast-check/pull/7769)) Refactor: Simplify the reading of import bindings
- ([PR#7767](https://github.com/dubzzz/fast-check/pull/7767)) Refactor: Simplify scope-aware binding lookups
- ([PR#7766](https://github.com/dubzzz/fast-check/pull/7766)) Refactor: Simplify the require lookup of fast-check
- ([PR#7765](https://github.com/dubzzz/fast-check/pull/7765)) Refactor: Simplify the value lookup of readOptions
- ([PR#7764](https://github.com/dubzzz/fast-check/pull/7764)) Refactor: Simplify the reading of sampling options
- ([PR#7763](https://github.com/dubzzz/fast-check/pull/7763)) Refactor: Simplify literal protection in printSource
- ([PR#7768](https://github.com/dubzzz/fast-check/pull/7768)) Refactor: Simplify the migration of plugin calls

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
