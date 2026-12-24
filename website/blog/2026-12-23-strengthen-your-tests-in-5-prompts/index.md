---
title: Strengthen your tests in 5 prompts
authors: [dubzzz]
tags: [tips, ai, race-conditions]
---

Your tests check the cases you thought about. Bugs hide in the ones you didn't. fast-check is good at finding them, but writing a first property-based test takes some practice. Your coding agent can write it for you.

Here are 5 prompts to copy into the agent of your choice. Start with the first one: it fits almost any project and only takes a few minutes.

{/* truncate */}

## Do they really find bugs?

We tried each of these prompts on the same 12 popular open source projects, none of them using fast-check, and refined the wording along the way. They uncovered 77 different bugs, and we reproduced each of them without fast-check. Here is one per prompt:

- a date library reads 3 PM back as 3 AM when the time is written in Japanese,
- a CSV library moves a character from one cell to the next, without reporting any error,
- an HTTP client sends the whole file to the server even though the upload was canceled,
- a form helper says "admin is taken" while the field already contains "alice",
- a time zone helper misses some clock changes in New York since it was made faster.

We are not naming the projects, as these bugs may not be fixed yet.

All the prompts share the same rules. The agent fixes the bugs it finds and adds a unit test for each of them. It never edits your existing tests, and it asks you when the right behavior is not obvious. And something only counts as a bug if it breaks a promise made by your documentation, your types or your existing tests, in a way your users could notice.

## 1. Find the edge cases your tests missed

**Start with this one.** The agent picks a few functions and writes down what must always be true about them. Then fast-check looks for an input proving it wrong.

_In our trials: 36 bugs in 10 of the 12 projects._

```txt
You're a coding agent working in the user's repository. If this prompt
doesn't apply, say why in one line and stop.
Start with the core features, where a bug would hurt users most. A bug in a
deep helper only counts if the public API or a real caller can trigger it,
and if users would notice.
Fix the bugs you find with the smallest possible change. Never edit existing
tests. If a fix breaks one, or if the expected behavior is debatable, undo
it, leave no failing test behind and ask the user. Don't commit, push or
open issues and pull requests unless the user explicitly asks.
Write all tests the way this project does: same runner, files, naming and
shape. The project's usual test command must run them.
When a property finds a bug, add a unit test for the minimal case reported
by fast-check, with more realistic values if it still fails for the same
reason. Check that it fails before the fix. Add no other unit test: if you
spot a bug yourself, widen the property until fast-check finds it.
If fast-check is already installed, keep that version. Otherwise add the
latest as a dev dependency and, before anything else, check that
`await fc.assert(fc.property(fc.nat(), (n) => n >= 0))` passes in a
throwaway test. If it doesn't run or type-check, go back one major version
at a time until it does, instead of changing the project's configuration.
Always `await fc.assert(...)`, or failures can go unnoticed.
Run tests with time and memory limits, as code broken on purpose can loop
forever. At the end, leave no process running, and remove fast-check if you
added it and no test uses it.

Add a few property-based tests that find real bugs and read like
documentation, using fast-check
(https://fast-check.dev/docs/introduction/what-is-property-based-testing/index.md).

1. Shortlist functions with real logic on strings, numbers, dates or
   collections, starting with the ones behind the core features. Read their
   docs, types, callers and existing tests. Skip thin wrappers.
2. For each, write one sentence that must hold for every valid input. Good
   ones: nothing gets lost, the result stays within bounds, applying it
   twice changes nothing, two functions agree with each other. Don't
   recompute the expected value the way the source does.
3. Turn each sentence into a property. Generate everything the contract
   accepts: add `min`, `max`, `maxLength` or `filter` only when the docs or
   types exclude a value.
4. When a property fails, it's a bug only if it breaks something the docs,
   types or existing tests promise. Otherwise correct the sentence, not the
   generator.
5. When a property passes, break the source on purpose in a disposable copy.
   Delete the property if it stays green, or if the existing tests already
   catch that break.
6. Keep five properties at most. Each one must fit in 40 lines, helpers
   included, check one idea and be clear to someone who has never used
   fast-check.

Report each bug with the exact call, the results before and after the fix,
the promise it broke and who is affected. List your questions, and what you
dropped and why. Finding no bug is a valid result: say so instead of
stretching one.
```

For each bug, you get a fix, a unit test with the case found by fast-check, and the property that found it. Here is a simplified version of what we got for the date library:

```ts
it('should parse 3 PM written in Japanese', () => {
  expect(parseTime('3:00 午後', 'ja')).toEqual({ hours: 15, minutes: 0 });
});

it('should parse back any time it wrote, in every locale', async () => {
  await fc.assert(
    fc.property(fc.constantFrom(...locales), fc.nat(23), fc.nat(59), (locale, hours, minutes) => {
      const text = formatTime({ hours, minutes }, locale);
      expect(parseTime(text, locale)).toEqual({ hours, minutes });
    }),
  );
});
```

The first test explains the bug. The second one keeps trying other times and locales.

## 2. Check that your data survives a round trip

Use it if your project saves, exports or sends data: files, URLs, forms, local storage... What you read back should be what you wrote.

_In our trials: 17 bugs in 9 of the 12 projects._

```txt
You're a coding agent working in the user's repository. If this prompt
doesn't apply, say why in one line and stop.
Start with the core features, where a bug would hurt users most. A bug in a
deep helper only counts if the public API or a real caller can trigger it,
and if users would notice.
Fix the bugs you find with the smallest possible change. Never edit existing
tests. If a fix breaks one, or if the expected behavior is debatable, undo
it, leave no failing test behind and ask the user. Don't commit, push or
open issues and pull requests unless the user explicitly asks.
Write all tests the way this project does: same runner, files, naming and
shape. The project's usual test command must run them.
When a property finds a bug, add a unit test for the minimal case reported
by fast-check, with more realistic values if it still fails for the same
reason. Check that it fails before the fix. Add no other unit test: if you
spot a bug yourself, widen the property until fast-check finds it.
If fast-check is already installed, keep that version. Otherwise add the
latest as a dev dependency and, before anything else, check that
`await fc.assert(fc.property(fc.nat(), (n) => n >= 0))` passes in a
throwaway test. If it doesn't run or type-check, go back one major version
at a time until it does, instead of changing the project's configuration.
Always `await fc.assert(...)`, or failures can go unnoticed.
Run tests with time and memory limits, as code broken on purpose can loop
forever. At the end, leave no process running, and remove fast-check if you
added it and no test uses it.

Check that data survives a round trip through this repository's code, using
fast-check
(https://fast-check.dev/docs/introduction/what-is-property-based-testing/index.md).

1. Find pairs that should undo each other: parse and stringify, encode and
   decode, serialize and deserialize, format and parse, save and load, URL
   or form state. Read what the docs promise to preserve and what they
   openly drop.
2. Write one property per pair with default options: decoding an encoded
   value gives back the same value. Generate values, not encoded text, in
   the simplest shape that holds real data.
3. `fc.string()` only produces printable ASCII. When the format accepts any
   text, use `fc.string({ unit: 'binary' })`. Add a second generator made of
   the characters the format treats as special, for example
   `fc.string({ unit: fc.constantFrom(',', '"', '\n', ' ', 'a') })` for CSV.
4. Then try the documented options that change the encoding, one option per
   property. Never mix several options in one property.
5. When a property fails, it's a bug only if the docs, types or existing
   tests promise to preserve that value. Otherwise exclude it from the
   generator with a one-line comment quoting the documented limit.
6. When a property passes, break the source on purpose in a disposable copy.
   Delete the property if it stays green, or if the existing tests already
   catch that break.
7. Keep three properties at most, and favor the ones that found a bug. Each
   one must fit in 40 lines, helpers included, and be clear to someone who
   has never used fast-check. If a generator needs more than two exclusions,
   test a simpler shape of data instead.

Report each bug with the value, its encoded form, what came back before and
after the fix, and the promise it broke. List your questions, and what you
excluded and why. Finding no bug is a valid result: say so instead of
stretching one.
```

## 3. Shake out race conditions

Use it if your project has caches, queues, locks, retries, or anything that loads and saves in the background. When two operations overlap and one answers later than expected, updates get lost. You will rarely notice it on your machine, but fast-check can try the answers in any order.

_In our trials: 16 bugs in 8 projects, out of the 9 with something to check._

```txt
You're a coding agent working in the user's repository. If this prompt
doesn't apply, say why in one line and stop.
Start with the core features, where a bug would hurt users most. A bug in a
deep helper only counts if the public API or a real caller can trigger it,
and if users would notice.
Fix the bugs you find with the smallest possible change. Never edit existing
tests. If a fix breaks one, or if the expected behavior is debatable, undo
it, leave no failing test behind and ask the user. Don't commit, push or
open issues and pull requests unless the user explicitly asks.
Write all tests the way this project does: same runner, files, naming and
shape. The project's usual test command must run them.
When a property finds a bug, add a unit test for the minimal case reported
by fast-check, with more realistic values if it still fails for the same
reason. Check that it fails before the fix. Add no other unit test: if you
spot a bug yourself, widen the property until fast-check finds it.
If fast-check is already installed, keep that version. Otherwise add the
latest as a dev dependency and, before anything else, check that
`await fc.assert(fc.property(fc.nat(), (n) => n >= 0))` passes in a
throwaway test. If it doesn't run or type-check, go back one major version
at a time until it does, instead of changing the project's configuration.
Always `await fc.assert(...)`, or failures can go unnoticed.
Run tests with time and memory limits, as code broken on purpose can loop
forever. At the end, leave no process running, and remove fast-check if you
added it and no test uses it.

Find race conditions in this repository by letting fast-check choose the
order in which promises resolve. Read
https://fast-check.dev/docs/guides/race-conditions/index.md first.

1. Look for async code where two operations can overlap: caches, queues,
   locks, retries, load then save, initialization, refresh, cancellation.
   Prefer code that receives its async dependency, such as a callback, a
   storage or a client.
2. For each, write one sentence that must hold in any order. Good ones: the
   latest call wins, nothing runs twice, the limit is never exceeded, no
   update is lost, every caller gets an answer.
3. Turn each sentence into a property. Take `fc.scheduler()` as `s` and
   create the code under test and its fakes inside the predicate, since it
   runs 100 times. Wrap the fake dependency with `s.scheduleFunction(fake)`,
   start the overlapping calls without awaiting them, run
   `await s.waitIdle()`, then check the outcome.
4. `s.scheduleFunction` shuffles when answers come back. To also shuffle
   when calls start, use
   `s.schedule(Promise.resolve('save')).then(() => save())`.
5. No sleeps and no real timers. If the code relies on timers, drive fake
   ones from the scheduler as shown in the guide.
6. When a property fails, it's a bug only if documented usage of the public
   API can reach the order printed by fast-check. In the unit test, replay
   that order with promises you resolve by hand.
7. When a property passes, remove the guard that protects the code (version
   check, lock, abort) in a disposable copy. Delete the property if it stays
   green, or if the existing tests already catch that break.
8. Keep three properties at most. Each one must fit in 40 lines, fakes and
   helpers included, and be clear to someone who has never used fast-check.

Report each bug as a short timeline (who starts, who answers first, what
ended up wrong), with the promise it broke and the fix. List your questions,
and what you dropped and why. Finding no bug is a valid result: say so
instead of stretching one.
```

## 4. Stop slow answers from replacing newer ones

The same idea for your UI. Use it if you load data while users type, filter or navigate: when an old answer comes back last, they see the wrong result.

_In our trials: 10 bugs in 4 projects, out of the 6 with something to check._

```txt
You're a coding agent working in the user's repository. If this prompt
doesn't apply, say why in one line and stop.
Start with the core features, where a bug would hurt users most. A bug in a
deep helper only counts if the public API or a real caller can trigger it,
and if users would notice.
Fix the bugs you find with the smallest possible change. Never edit existing
tests. If a fix breaks one, or if the expected behavior is debatable, undo
it, leave no failing test behind and ask the user. Don't commit, push or
open issues and pull requests unless the user explicitly asks.
Write all tests the way this project does: same runner, files, naming and
shape. The project's usual test command must run them.
When a property finds a bug, add a unit test for the minimal case reported
by fast-check, with more realistic values if it still fails for the same
reason. Check that it fails before the fix. Add no other unit test: if you
spot a bug yourself, widen the property until fast-check finds it.
If fast-check is already installed, keep that version. Otherwise add the
latest as a dev dependency and, before anything else, check that
`await fc.assert(fc.property(fc.nat(), (n) => n >= 0))` passes in a
throwaway test. If it doesn't run or type-check, go back one major version
at a time until it does, instead of changing the project's configuration.
Always `await fc.assert(...)`, or failures can go unnoticed.
Run tests with time and memory limits, as code broken on purpose can loop
forever. At the end, leave no process running, and remove fast-check if you
added it and no test uses it.

Find the places in this UI where a slow, outdated answer replaces a newer
one. Use the scheduler of fast-check to choose the order in which answers
come back. Read https://fast-check.dev/docs/guides/race-conditions/index.md
first.

1. List components, hooks or composables that load data when a prop, an
   input or a route changes: search boxes, detail pages, filters,
   pagination, async form validation, hand-written `useAsync` helpers. Skip
   the ones already handing that work to a data-fetching library.
2. For each, write one property: whatever the order of the answers, the
   screen ends up showing the answer to the latest request.
3. Take `fc.scheduler()` as `s` and a generated list of successive inputs.
   Fake the loader with `s.scheduleFunction(async (input) => ...)` so that
   each answer identifies its request. Mount inside the predicate and
   unmount before it ends, since it runs 100 times.
4. Change the input once per generated value without waiting for answers,
   run `await s.waitIdle()`, let the UI flush, then check that the screen
   matches the last input and that nothing is still loading.
5. With React, pass `act` to `fc.scheduler({ act })`. With fake timers or
   debounce, drive the timers from the scheduler as shown in the guide.
6. Once that works, let some requests fail: an old error must not replace a
   newer answer.
7. When a property fails, it's a bug only if normal usage can reach the
   order printed by fast-check. In the unit test, replay that order with
   promises you resolve by hand and two realistic inputs.
8. When a property passes, remove the guard (request id, abort, cleanup) in
   a disposable copy. Delete the property if it stays green, or if the
   existing tests already catch that break.
9. Keep three properties at most. Each one must fit in 40 lines, components
   and helpers included, and be clear to someone who has never used
   fast-check.

Report each bug as what the user did, what they saw and what they see now.
List your questions, and what you dropped and why. Finding no bug is a valid
result: say so instead of stretching one.
```

## 5. Prove your rewrite changed nothing

Use it after a refactoring or a performance change, whether it comes from you or from an agent. The old code is the best specification you can get: fast-check sends the same inputs to both versions and compares the results.

_In our trials, on changes these projects had already merged: 8 regressions still there today in 6 of the 12 projects. The prompt also found 5 regressions that had been fixed since, one of them after 23 months._

```txt
You're a coding agent working in the user's repository. If this prompt
doesn't apply, say why in one line and stop.
Start with the core features, where a bug would hurt users most. A bug in a
deep helper only counts if the public API or a real caller can trigger it,
and if users would notice.
Fix the bugs you find with the smallest possible change. Never edit existing
tests. If a fix breaks one, or if the expected behavior is debatable, undo
it, leave no failing test behind and ask the user. Don't commit, push or
open issues and pull requests unless the user explicitly asks.
Write all tests the way this project does: same runner, files, naming and
shape. The project's usual test command must run them.
When a property finds a bug, add a unit test for the minimal case reported
by fast-check, with more realistic values if it still fails for the same
reason. Check that it fails before the fix. Add no other unit test: if you
spot a bug yourself, widen the property until fast-check finds it.
If fast-check is already installed, keep that version. Otherwise add the
latest as a dev dependency and, before anything else, check that
`await fc.assert(fc.property(fc.nat(), (n) => n >= 0))` passes in a
throwaway test. If it doesn't run or type-check, go back one major version
at a time until it does, instead of changing the project's configuration.
Always `await fc.assert(...)`, or failures can go unnoticed.
Run tests with time and memory limits, as code broken on purpose can loop
forever. At the end, leave no process running, and remove fast-check if you
added it and no test uses it.

Check that rewritten code still behaves like the code it replaced, by
sending both the same inputs generated with fast-check
(https://fast-check.dev/docs/introduction/what-is-property-based-testing/index.md).
Change to check: the one named by the user, otherwise the current branch
compared to its merge base.

1. List the functions whose body changed while their behavior was supposed
   to stay the same. Skip intended behavior changes.
2. Extract each original with `git show <base>:<path>` into a temporary file
   next to the current one, so that its imports still work. Do the same for
   the helpers it uses if they changed too.
3. Write one comparison per function: for any input, the old and the new
   version return the same result or both throw. If they modify their
   arguments or some state, compare that too. Generate everything the types
   accept, plus inputs built from the characters, sizes or shapes the
   changed lines look for.
4. Run it once with `numRuns: 100_000`. Then break the new version on
   purpose in a disposable copy and check that the comparison notices.
5. For each difference, say which side matches the docs, types and existing
   tests: the old one (a regression, to fix in the new code), the new one
   (an accidental fix, to keep) or neither (ask the user). Then exclude only
   that case and run the comparison again.
6. For each regression, keep the unit test, plus one property on the new
   code alone if a simple sentence would have caught it. Delete the
   comparisons and the temporary files.

Report each difference with the call, the old and new results, your verdict
and the fix. If there's none, report how many inputs were compared and the
break you used to check the comparison. Finding no difference is a valid
result: say so instead of stretching one.
```

## What to do with the results?

- **Start with the unit tests.** They show each bug without any knowledge of fast-check. If you disagree with one, ask your agent to drop it along with its fix.
- **Keep both tests.** The unit test documents the bug, the property looks for similar ones.
- **Keep the seed if a property fails later.** fast-check tries new inputs on each run, so it may find something new in your CI. The [test report](/docs/get-started/quick-start/read-test-reports/) contains everything needed to replay the failure.

## Going further

Prompts are great for a first try. If you want your agent to keep these habits every time it writes a test, install our skill:

```bash
npx skills add dubzzz/fast-check --skill javascript-testing-expert
```

And if you want to understand what the agent wrote, have a look at [what property-based testing is](/docs/introduction/what-is-property-based-testing/) and at our guide on [race conditions](/docs/guides/race-conditions/).

Did one of these prompts find a bug in your project? [Tell us about it](https://github.com/dubzzz/fast-check/discussions)!
