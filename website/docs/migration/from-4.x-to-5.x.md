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
