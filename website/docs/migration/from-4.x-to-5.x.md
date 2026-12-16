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

If you are lucky enough these steps should make the migration just a matter of executing a few commands. At each step of this quick migration path we highly recommend commiting your work and confirming that all your CI still passes. This simplified migration path can help you into doing most of the required changes and you can still go back to the detailed version at any step.

### Step 1. Update to latest v4.x - bump only

```bash npm2yarn
npm install --save-dev fast-check@4
```

### Step 2. Update to latest v4.x - codemod

```bash npm2yarn
npx @fast-check/codemod@latest v5/preUpgrade <path>
```

For advanced details on what can be done manually at this stage, see [Update to latest v4.x](#update-to-latest-v4x).

## Update to latest v4.x

Version 5 of fast-check introduces significant changes as part of its major release, including breaking changes. However, many of these changes can be addressed while still using the latest minor release of version 4.

To ensure a smoother migration to version 5, we recommend first upgrading to the latest minor release of version 4. Then, review and address the following deprecation notices to align your codebase with supported patterns.

Bumping to the latest minor of version 4 can be achieved by running the following command:

```bash npm2yarn
npm install --save-dev fast-check@4
```

Once there follow the steps below.
