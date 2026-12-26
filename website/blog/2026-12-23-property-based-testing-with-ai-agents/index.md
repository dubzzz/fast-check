---
title: Turn AI agents into bug hunters with property-based testing
description: Two prompts to find the bugs your tests missed with property-based testing. We ran them on major open source projects and some of the bugs were serious.
authors: [dubzzz]
tags: [tips, ai, race-conditions]
---

Your tests pass. Maybe nobody has tried the right input yet.

Paste one of these two prompts into your AI agent and let it hunt for you. They are great starters for property-based testing. We ran them on major open source projects that had no property-based tests, and they found real bugs. Some were serious, like data silently lost or canceled uploads sent anyway.

{/* truncate */}

Your tests check the cases you thought about. Property-based testing looks for the others. You describe what must always be true, and fast-check tries many inputs to break it. Writing a first property takes some practice, but your agent can do it for you.

The first prompt looks for edge cases, the second one for race conditions. Start with the first one: it fits almost any project and only takes a few minutes.

Both work on private code too, whether it's a library, an API or a web app. They tell your agent to keep the tests away from real services, and not to commit or publish anything unless you ask.

## Do they really find bugs?

We tried earlier versions of these prompts on the same 12 popular open source projects, none of them using property-based testing, and used what we learned to improve them. They uncovered 69 different bugs, and we reproduced each of them without fast-check. Here are four of them:

- a date library reads 3 PM back as 3 AM when the time is written in Japanese,
- a CSV library moves a character from one cell to the next, without reporting any error,
- an HTTP client sends the whole file to the server even though the upload was canceled,
- a form helper says "admin is taken" while the field already contains "alice".

We also ran them on three open source SaaS products with a React front end, the closest we could get to a private codebase. They fixed 26 bugs there. For instance, a search showed the results of the previous one, and a dashboard ignored a filter without telling anyone.

We are not naming the projects, as these bugs may not be fixed yet.

Both prompts share the same rules. The agent fixes the bugs it finds and adds a unit test for each of them. It never edits your existing tests, and it asks you when the right behavior is not obvious. And something only counts as a bug if it breaks a promise made by your documentation, your types, your existing tests or your interface, in a way your users could notice.

## 1. Find the edge cases your tests missed

**Start with this one.** The agent picks a few functions and writes down what must always be true about them: what you save can be read back, nothing gets lost, a faster version gives the same result as a simple one... Then fast-check looks for an input proving it wrong.

_In our trials: 46 bugs, with at least one in each of the 12 projects._

```txt
You're a coding agent working in the user's repository. If this prompt
doesn't apply, say why in one line and stop.
Start with the core features, where a bug would hurt users most. A bug in a
deep helper only counts if a user, the public API or a real caller can
trigger it, and if users would notice.
Something is a bug only if it breaks a promise made by the docs, specs,
types or existing tests, or by what the interface tells its users. If
nothing settles it, ask the user.
Fix the bugs you find with the smallest possible change. Never edit existing
tests. If a fix breaks one, or if the expected behavior is debatable, undo
it, leave no failing test behind and ask the user. Don't commit, push or
open issues and pull requests unless the user explicitly asks.
Write all tests the way this project does: same runner, files, naming and
shape. The project's usual test command must run them. They must never reach
a real service, such as a backend, a database or a payment provider: use
fakes, the project's own if it has some, and made-up data.
When a property finds a bug, add a unit test for the minimal case reported
by fast-check, with more realistic values if it still fails for the same
reason. Check that it fails before the fix. Add no other unit test: if you
spot a bug yourself, widen the property until fast-check finds it.
If fast-check is already installed, keep that version. Otherwise add the
latest as a dev dependency and, before anything else, check that
`import * as fc from 'fast-check'` and
`await fc.assert(fc.property(fc.nat(), (n) => n >= 0))` pass in a throwaway
test. If it doesn't run or type-check, or doesn't support the Node version
used by the project's CI, go back one major version at a time until it does,
instead of changing the project's configuration. Always
`await fc.assert(...)`, or failures can go unnoticed.
Run tests with time and memory limits, as code broken on purpose can loop
forever. At the end, leave no process running, and remove fast-check if you
added it and no test uses it.

Add a few property-based tests that find real bugs and read like
documentation, using fast-check
(https://fast-check.dev/docs/introduction/what-is-property-based-testing/index.md).

1. Shortlist functions with real logic, starting with the ones behind the
   core features. In a library, look at the public API. In an app, look at
   prices, quotas, permissions, dates and time zones, filters and sorting,
   form validation, state updates, imports and exports. Read their docs,
   types, callers and existing tests. Skip thin wrappers and components that
   only display data. If the logic isn't exported, export it as is: never
   copy it into a test.
2. For each, write one sentence that must hold for every valid input. Never
   recompute the result the way the source does. Try these ideas, strongest
   first:
   - Functions that work together: decoding an encoded value gives it back
     (stringify and parse, save and load, filters and their URL), or two
     functions agree with each other.
   - What the result owes to its input: nothing gets lost, a total matches
     its lines, it stays within bounds, applying the function twice changes
     nothing.
   - Inputs with an obvious answer: removing duplicates from a list without
     any returns the same list.
   - A simpler way to get the same result: a slow but obvious version, or
     what the platform already offers.
   - What is true whatever the input: a price is never negative. Use it only
     if nothing stronger fits.
3. Turn each sentence into a property. Generate everything the contract
   accepts: add `min`, `max`, `maxLength` or `filter` only when the docs or
   types exclude a value. `fc.string()` only produces printable ASCII: use
   `fc.string({ unit: 'binary' })` when any text is accepted, and also try
   strings made of the characters the code treats as special, such as
   `fc.string({ unit: fc.constantFrom(',', '"', '\n', 'a') })` for CSV.
4. Start with the default options, then try the documented ones, one at a
   time.
5. When a property fails without breaking a promise, correct the sentence,
   or exclude the value with a one-line comment quoting the documented
   limit.
6. When a property passes, break the source on purpose in a disposable copy.
   Delete the property if it stays green, or if the existing tests already
   catch that break.
7. Keep five properties at most, and favor the ones that found a bug. Each
   one must fit in 40 lines, helpers included, check one idea and be clear
   to someone who has never used fast-check.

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

## 2. Shake out race conditions

Use it if your UI loads data while users type or navigate, or if your code has caches, queues, retries or anything saving in the background. When answers come back in an unexpected order, users see the wrong result or lose an update. You will rarely notice it on a fast connection, but fast-check can try the answers in any order.

_In our trials: 23 bugs in 8 projects, out of the 9 with something to check._

```txt
You're a coding agent working in the user's repository. If this prompt
doesn't apply, say why in one line and stop.
Start with the core features, where a bug would hurt users most. A bug in a
deep helper only counts if a user, the public API or a real caller can
trigger it, and if users would notice.
Something is a bug only if it breaks a promise made by the docs, specs,
types or existing tests, or by what the interface tells its users. If
nothing settles it, ask the user.
Fix the bugs you find with the smallest possible change. Never edit existing
tests. If a fix breaks one, or if the expected behavior is debatable, undo
it, leave no failing test behind and ask the user. Don't commit, push or
open issues and pull requests unless the user explicitly asks.
Write all tests the way this project does: same runner, files, naming and
shape. The project's usual test command must run them. They must never reach
a real service, such as a backend, a database or a payment provider: use
fakes, the project's own if it has some, and made-up data.
When a property finds a bug, add a unit test for the minimal case reported
by fast-check, with more realistic values if it still fails for the same
reason. Check that it fails before the fix. Add no other unit test: if you
spot a bug yourself, widen the property until fast-check finds it.
If fast-check is already installed, keep that version. Otherwise add the
latest as a dev dependency and, before anything else, check that
`import * as fc from 'fast-check'` and
`await fc.assert(fc.property(fc.nat(), (n) => n >= 0))` pass in a throwaway
test. If it doesn't run or type-check, or doesn't support the Node version
used by the project's CI, go back one major version at a time until it does,
instead of changing the project's configuration. Always
`await fc.assert(...)`, or failures can go unnoticed.
Run tests with time and memory limits, as code broken on purpose can loop
forever. At the end, leave no process running, and remove fast-check if you
added it and no test uses it.

Find race conditions in this repository by letting fast-check choose the
order in which promises resolve. Read
https://fast-check.dev/docs/guides/race-conditions/index.md first.

1. Look for async code where two operations can overlap. In a UI: search
   boxes, filters, pagination, detail pages, async form validation,
   autosave, double clicks, optimistic updates, switching account.
   Elsewhere: caches, queues, locks, retries, load then save, token refresh,
   cancellation. Prefer code that receives its async dependency, such as a
   loader, a callback, a storage or a client. If it imports its API client
   instead, mock that client the way the project does.
2. For each, write one sentence that must hold in any order. Good ones: the
   screen ends up showing the answer to the latest request, an old error
   never replaces a newer answer, nothing runs twice, no update is lost,
   nothing happens after a cancellation.
3. Turn each sentence into a property. Take `fc.scheduler()` as `s`, the
   last argument of the property, and create the code under test and its
   fakes inside the predicate, since it runs 100 times. Wrap the fake
   dependency with `s.scheduleFunction(fake)`, start the overlapping calls
   without awaiting them, run `await s.waitIdle()`, then check the outcome.
4. `s.scheduleFunction` shuffles when answers come back. To also shuffle
   when calls start, use
   `s.schedule(Promise.resolve('save')).then(() => save())`.
5. In a UI, test the hook or function that holds the logic rather than a
   whole component when you can. Mount and unmount inside the predicate, let
   the UI flush before checking it, and check that nothing is still loading.
   With React, pass `act` to `fc.scheduler({ act })`.
6. No sleeps and no real timers. If the code relies on timers or debounce,
   drive fake ones from the scheduler as shown in the guide.
7. When a property fails, it's a bug only if normal usage can reach the
   order printed by fast-check. In the unit test, replay that order with
   promises you resolve by hand.
8. When a property passes, remove the guard that protects the code (request
   id, version check, lock, abort) in a disposable copy. Delete the property
   if it stays green, or if the existing tests already catch that break.
9. Keep five properties at most. Each one must fit in 40 lines, fakes,
   components and helpers included, check one idea and be clear to someone
   who has never used fast-check.

Report each bug as a short timeline (what the user or caller did, which
answer came first, what ended up wrong), with the promise it broke and the
fix. List your questions, and what you dropped and why. Finding no bug is a
valid result: say so instead of stretching one.
```

## What to do with the results?

- **Start with the unit tests.** They show each bug without any knowledge of fast-check. If you disagree with one, ask your agent to drop it along with its fix.
- **Keep both tests.** The unit test documents the bug, the property looks for similar ones.
- **Run the same prompt again.** The agent doesn't look at the same places each time. On one project, two runs of the first prompt fixed 2 and 6 bugs, with only one in common.
- **Keep the seed if a property fails later.** fast-check tries new inputs on each run, so it may find something new in your CI. The [test report](/docs/get-started/quick-start/read-test-reports/) contains everything needed to replay the failure.

## Going further

Prompts are great for a first try. If you want your agent to keep these habits every time it writes a test, install our skill:

```bash
npx skills add dubzzz/fast-check --skill javascript-testing-expert
```

And if you want to understand what the agent wrote, have a look at [what property-based testing is](/docs/introduction/what-is-property-based-testing/) and at our guide on [race conditions](/docs/guides/race-conditions/). The ideas listed in the first prompt come from [Find the best properties for Property Based Testing](https://medium.com/@nicolasdubien/find-the-best-properties-for-property-based-testing-ee2ed9d442e1).

Did one of these prompts find a bug in your project? [Tell us about it](https://github.com/dubzzz/fast-check/discussions)!
