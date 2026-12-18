---
slug: /reference/arbitraries/combiners/recursive-structure/
---

# Recursive Structure

Define arbitraries able to generate recursive structures.

## letrec

Generate recursive structures.

Prefer `fc.letrec` over `fc.memo`. Most of the features offered by `fc.memo` can now be implemented with `fc.letrec`.

**Signatures:**

- `fc.letrec(builder)`

**with:**

- `builder` — _builder function defining how to build the recursive structure, it answers to the signature `(tie) => `object with key corresponding to the name of the arbitrary and with vaue the arbitrary itself. The `tie` function given to builder should be used as a placeholder to handle the recursion. It takes as input the name of the arbitrary to use in the recursion._

**Usages:**

```js
// Setup the tree structure:
const { tree } = fc.letrec((tie) => ({
  // Warning: In version 2.x and before, there is no automatic control over the depth of the generated data-structures.
  // As a consequence to avoid your data-structures to be too deep, it is highly recommended to add the constraint `depthFactor`
  // onto your usages of `option` and `oneof` and to put the arbitrary without recursion first.
  // In version 3.x, `depthSize` (previously `depthFactor`) and `withCrossShrink` will be enabled by default.
  tree: fc.oneof({ depthSize: 'small', withCrossShrink: true }, tie('leaf'), tie('node')),
  node: fc.record({
    left: tie('tree'),
    right: tie('tree'),
  }),
  leaf: fc.nat(),
}));
// Use the arbitrary:
tree;
// Examples of generated values: 1948660480, {"left":2147483618,"right":1405909703}, {__proto__:null,"left":21,"right":2147483628}, 423794071, 27…

fc.letrec((tie) => ({
  node: fc.record({
    value: fc.nat(),
    left: fc.option(tie('node'), { maxDepth: 1, depthIdentifier: 'tree' }),
    right: fc.option(tie('node'), { maxDepth: 1, depthIdentifier: 'tree' }),
  }),
})).node;
// Note: You can limit the depth of the generated structrures by using the constraint `maxDepth` (see `option` and `oneof`).
//   On the example above we need to specify `depthIdentifier` to share the depth between left and right branches...
// Examples of generated values:
// • {__proto__:null,"value":1948660480,"left":{__proto__:null,"value":1992569519,"left":null,"right":null},"right":{__proto__:null,"value":1627335925,"left":null,"right":null}}
// • {__proto__:null,"value":11,"left":{"value":28,"left":null,"right":null},"right":{"value":949136523,"left":null,"right":null}}
// • {__proto__:null,"value":1785578834,"left":{"value":11,"left":null,"right":null},"right":{__proto__:null,"value":2147483637,"left":null,"right":null}}
// • {"value":423794071,"left":null,"right":{"value":2136515021,"left":null,"right":null}}
// • {"value":27,"left":{__proto__:null,"value":2067541677,"left":null,"right":null},"right":{__proto__:null,"value":2118647926,"left":null,"right":null}}
// • …

// Setup the depth identifier shared across all nodes:
const depthIdentifier = fc.createDepthIdentifier();
// Use the arbitrary:
fc.letrec((tie) => ({
  node: fc.record({
    value: fc.nat(),
    left: fc.option(tie('node'), { maxDepth: 1, depthIdentifier }),
    right: fc.option(tie('node'), { maxDepth: 1, depthIdentifier }),
  }),
})).node;
// Note: Calling `createDepthIdentifier` is another way to pass a value for `depthIdentifier`. Compared to the string-based
// version, demo-ed in the snippet above, it has the benefit to never collide with other identifiers manually specified.
// Examples of generated values:
// • {__proto__:null,"value":2147483631,"left":{__proto__:null,"value":2147483620,"left":null,"right":null},"right":{"value":2147483620,"left":null,"right":null}}
// • {__proto__:null,"value":2147483628,"left":{__proto__:null,"value":1186053361,"left":null,"right":null},"right":{__proto__:null,"value":13,"left":null,"right":null}}
// • {"value":1282177146,"left":{"value":1176999305,"left":null,"right":null},"right":{"value":2147483635,"left":null,"right":null}}
// • {"value":128398519,"left":null,"right":{__proto__:null,"value":7,"left":null,"right":null}}
// • {"value":1024479849,"left":{"value":2147483624,"left":null,"right":null},"right":{"value":27,"left":null,"right":null}}
// • …

fc.letrec((tie) => ({
  node: fc.record({
    value: fc.nat(),
    left: fc.option(tie('node'), { maxDepth: 1 }),
    right: fc.option(tie('node'), { maxDepth: 1 }),
  }),
})).node;
// ...If we don't specify it, the maximal number of right in a given path will be limited to 1, but may include intermediate left.
//    Thus the resulting trees might be deeper than 1.
// Examples of generated values:
// • {"value":1696760832,"left":{"value":656683955,"left":null,"right":{__proto__:null,"value":2147483646,"left":null,"right":null}},"right":{"value":1623034603,"left":{"value":1612098039,"left":null,"right":null},"right":null}}
// • {"value":2147483636,"left":{__proto__:null,"value":1703502197,"left":null,"right":{__proto__:null,"value":387211283,"left":null,"right":null}},"right":{__proto__:null,"value":1,"left":{"value":414136088,"left":null,"right":null},"right":null}}
// • {"value":22,"left":{__proto__:null,"value":18,"left":null,"right":{"value":561352159,"left":null,"right":null}},"right":{"value":25,"left":{"value":2147483634,"left":null,"right":null},"right":null}}
// • {"value":639005411,"left":{"value":2147483647,"left":null,"right":{"value":2062024199,"left":null,"right":null}},"right":{"value":2147483647,"left":{"value":2062024199,"left":null,"right":null},"right":null}}
// • {"value":1304578588,"left":{"value":901896340,"left":null,"right":{__proto__:null,"value":82844857,"left":null,"right":null}},"right":{__proto__:null,"value":27,"left":{"value":3,"left":null,"right":null},"right":null}}
// • …

fc.letrec((tie) => ({
  tree: fc.oneof({ maxDepth: 2 }, { arbitrary: tie('leaf'), weight: 0 }, { arbitrary: tie('node'), weight: 1 }),
  node: fc.record({ left: tie('tree'), right: tie('tree') }),
  leaf: fc.nat(),
})).tree;
// Note: Exact depth of 2: not more not less.
// Note: If you use multiple `option` or `oneof` to define such recursive structure
//   you may want to specify a `depthIdentifier` so that they share the exact same depth.
//   See examples above for more details.
// Examples of generated values:
// • {__proto__:null,"left":{__proto__:null,"left":13,"right":11},"right":{"left":330808930,"right":330808930}}
// • {"left":{__proto__:null,"left":13,"right":6},"right":{"left":559385258,"right":2089585774}}
// • {"left":{__proto__:null,"left":987144163,"right":20},"right":{__proto__:null,"left":1036430984,"right":12}}
// • {__proto__:null,"left":{__proto__:null,"left":9,"right":1541969814},"right":{__proto__:null,"left":8,"right":755987071}}
// • {"left":{"left":2069272340,"right":1288454358},"right":{"left":16,"right":525249292}}
// • …

fc.logStatistics(
  await fc.statistics(
    fc.letrec((tie) => ({
      node: fc.record({
        value: fc.nat(),
        left: fc.option(tie('node')),
        right: fc.option(tie('node')),
      }),
    })).node,
    (v) => {
      function size(n) {
        if (n === null) return 0;
        else return 1 + size(n.left) + size(n.right);
      }
      const s = size(v);
      let lower = 1;
      const next = (n) => (String(n)[0] === '1' ? n * 5 : n * 2);
      while (next(lower) <= s) {
        lower = next(lower);
      }
      return `${lower} to ${next(lower) - 1} items`;
    },
  ),
);
// Computed statistics for 10k generated values:
// For size = "xsmall":
// • 5 to 9 items....43.01%
// • 10 to 49 items..39.43%
// • 1 to 4 items....17.56%
// For size = "small":
// • 10 to 49 items..85.37%
// • 1 to 4 items.....5.23%
// • 5 to 9 items.....5.12%
// • 50 to 99 items...4.28%
// For size = "medium":
// • 100 to 499 items..81.69%
// • 50 to 99 items....10.48%
// • 1 to 4 items.......4.66%
// • 10 to 49 items.....2.93%
// • 5 to 9 items.......0.20%
// • …

fc.logStatistics(
  await fc.statistics(
    fc.letrec((tie) => ({
      node: fc.record({
        value: fc.nat(),
        children: fc.oneof(
          { depthIdentifier: 'node' },
          fc.constant([]),
          fc.array(tie('node'), { depthIdentifier: 'node' }),
        ),
      }),
    })).node,
    (v) => {
      function size(n) {
        if (n === null) return 0;
        else return 1 + n.children.reduce((acc, child) => acc + size(child), 0);
      }
      const s = size(v);
      let lower = 1;
      const next = (n) => (String(n)[0] === '1' ? n * 5 : n * 2);
      while (next(lower) <= s) {
        lower = next(lower);
      }
      return `${lower} to ${next(lower) - 1} items`;
    },
  ),
);
// Computed statistics for 10k generated values:
// For size = "xsmall":
// • 1 to 4 items..100.00%
// For size = "small":
// • 1 to 4 items....64.48%
// • 5 to 9 items....22.41%
// • 10 to 49 items..13.11%
// For size = "medium":
// • 1 to 4 items......51.95%
// • 50 to 99 items....25.00%
// • 10 to 49 items....18.81%
// • 100 to 499 items...4.01%
// • 5 to 9 items.......0.18%
// • …
```

Resources: [API reference](/docs/api/functions/letrec).  
Available since 1.16.0.

## memo

Generate recursive structures.

:::tip[Prefer `fc.letrec` when feasible]
Initially `fc.memo` has been designed to offer a higher control over the generated depth. Unfortunately it came with a cost: the arbitrary itself is costly to build.
Most of the features offered by `fc.memo` can now be done using `fc.letrec` coupled with `fc.option` or `fc.oneof`.
Whenever possible, we recommend using `fc.letrec` instead of `fc.memo`.
:::

**Signatures:**

- `fc.memo(builder)`

**with:**

- `builder` — _builder function defining how to build the recursive structure. It receives as input the remaining depth and has to return an arbitrary (potentially another `memo` or itself)_

**Usages:**

```js
// Setup the tree structure:
const tree = fc.memo((n) => fc.oneof(leaf(), node(n)));
const node = fc.memo((n) => {
  if (n <= 1) return fc.record({ left: leaf(), right: leaf() });
  return fc.record({ left: tree(), right: tree() }); // tree() is equivalent to tree(n-1)
});
const leaf = fc.nat;
// Use the arbitrary:
tree(2);
// Note: Only produce trees having a maximal depth of 2
// Examples of generated values:
// • 24
// • {"left":{__proto__:null,"left":2147483646,"right":1026287940},"right":{__proto__:null,"left":11,"right":2147483627}}
// • 9
// • {"left":1179853732,"right":{"left":1891353540,"right":2147483631}}
// • {"left":10,"right":9}
// • …
```

Resources: [API reference](/docs/api/functions/memo).  
Available since 1.16.0.

## entityGraph

Generate interconnected entities with relationships based on a schema definition.

This arbitrary creates structured data where entities can reference each other through defined relationships. The generated values automatically include links between entities, making it ideal for testing graph structures, relational data, or interconnected object models. Unlike `fc.letrec`, this helper supports cycles and shared references between instances by default, though these can be controlled through strategy options.

The output is an object where each key corresponds to an entity type and the value is an array of entities of that type. Entities contain both their data fields and relationship links.

**Signatures:**

- `fc.entityGraph(arbitraries, relations)`
- `fc.entityGraph(arbitraries, relations, {initialPoolConstraints?,unicityConstraints?,noNullPrototype?})`

**with:**

- `arbitraries` — _defines the data fields for each entity type (non-relational properties). This is a record where each key is an entity type name and the value defines the arbitraries for that entity's fields, similar to `fc.record`_
- `relations` — _defines how entities reference each other (relational properties). This is a record where each key is an entity type name and the value defines the relationships from that entity to others_
  - _each relationship has the structure: `{arity, type, strategy?}` or `{arity: 'inverse', type, forwardRelationship}`_
    - `arity` — _cardinality of the relationship. `"0-1"` for an optional reference (produces undefined or a single instance), `"1"` for a required reference (always produces a single instance), `"many"` for a multi-valued reference (produces an array, possibly empty, with no duplicate references based on object identity), `"inverse"` for an inverse relationship (automatically computed array of entities that reference this entity through a specified forward relationship)_
    - `type` — _the name of the target entity type (must be one of the keys in `arbitraries`)_
    - `strategy?` — default: `'any'` — _constrains which target entities are eligible (not applicable for inverse relationships). `'any'` means no restrictions, `'exclusive'` means each target can only be referenced once (prevents sharing), `'successor'` means target must appear after the source in the entity array (prevents cycles and self-references)_
    - `forwardRelationship` — _for inverse relationships only: the name of the forward relationship property in the target type that references this entity type. The inverse relationship will automatically contain all entities that reference this entity through that forward relationship_
- `initialPoolConstraints?` — _controls the number of entities generated for each entity type in the initial pool (baseline set created before relationships are established). Provide an object mapping entity type names to constraints objects with `minLength?` and `maxLength?` properties (same as used by `fc.array`). Other entities may be created later to satisfy relationship requirements_
- `unicityConstraints?` — _defines uniqueness criteria for entities of each type to prevent duplicates. Provide a selector function that extracts a key from each entity. Entities with identical keys (compared using `Object.is`) are considered duplicates and only one instance will be kept_
- `noNullPrototype?` — default: `false` — _do not generate values with null prototype, only generate objects based on the Object-prototype_

**Usages:**

```js
fc.entityGraph(
  { node: { id: fc.stringMatching(/^[A-Z][a-z]*$/) } },
  { node: { linkTo: { arity: 'many', type: 'node' } } },
  {
    initialPoolConstraints: { node: { maxLength: 1 } },
    unicityConstraints: { node: (value) => value.id },
    noNullPrototype: true,
  },
);
// Note: Generate a directed graph where nodes can link to multiple other nodes
// - Entity type: node with an id field (string matching pattern)
// - Relationship: linkTo with arity 'many' allows each node to reference zero or more other nodes
// - Produces: { node: [{ id: "Abc", linkTo: [<node#1>, <node#0>] }, ...] }
// Characteristics of this configuration:
// - Enforces unique ids (unicityConstraints)
// - Allows cycles between nodes (e.g., A → B → C → A) — use strategy: 'successor' to prevent
// - Allows self-references (e.g., A → A) — use strategy: 'successor' to prevent
// - Creates a single connected graph (maxLength: 1 in initialPoolConstraints) — remove this constraint to allow multiple disconnected graphs
// Examples of generated values:
// • {"node":[{"id":"Sres","linkTo":[<node#1>,<node#2>,<node#0>,<node#3>,<node#4>,<node#5>,<node#6>,<node#7>,<node#8>,<node#9>]},{"id":"Zuq","linkTo":[<node#10>]},{"id":"Vwevck","linkTo":[<node#7>,<node#5>,<node#10>]},{"id":"Bfhpuhoayy","linkTo":[<node#3>]},{"id":"Aeapargu","linkTo":[<node#2>,<node#1>,<node#6>]},{"id":"Umbusfutkh","linkTo":[<node#4>,<node#0>]},{"id":"Zd","linkTo":[<node#0>,<node#2>,<node#7>,<node#8>,<node#5>,<node#3>,<node#10>,<node#4>,<node#1>]},{"id":"Uuy","linkTo":[<node#7>,<node#3>,<node#11>,<node#5>,<node#9>,<node#10>,<node#12>,<node#0>,<node#8>]},{"id":"Bofe","linkTo":[<node#2>,<node#11>,<node#4>,<node#1>,<node#9>,<node#10>,<node#3>]},{"id":"Y","linkTo":[]},{"id":"Yd","linkTo":[<node#12>,<node#6>,<node#7>]},{"id":"N","linkTo":[]},{"id":"Aovcecjgil","linkTo":[]}]}
// • {"node":[{"id":"C","linkTo":[<node#1>,<node#0>,<node#2>,<node#3>]},{"id":"Wov","linkTo":[]},{"id":"Ompcn","linkTo":[<node#1>,<node#2>,<node#0>,<node#3>]},{"id":"Yxilsf","linkTo":[]}]}
// • {"node":[{"id":"Cbmamphark","linkTo":[<node#1>,<node#0>,<node#2>,<node#3>,<node#4>]},{"id":"Ce","linkTo":[<node#1>,<node#2>,<node#4>,<node#0>,<node#3>,<node#5>,<node#6>,<node#7>]},{"id":"Ar","linkTo":[<node#4>,<node#1>,<node#7>,<node#2>,<node#8>,<node#6>,<node#0>]},{"id":"K","linkTo":[<node#2>,<node#3>,<node#9>,<node#10>]},{"id":"Mz","linkTo":[<node#10>,<node#9>,<node#4>,<node#5>,<node#7>,<node#6>,<node#3>,<node#2>]},{"id":"Pnilt","linkTo":[]},{"id":"Jd","linkTo":[]},{"id":"Bcall","linkTo":[]},{"id":"V","linkTo":[<node#5>,<node#2>,<node#11>]},{"id":"Vprototype","linkTo":[]},{"id":"Xhfjxhodt","linkTo":[<node#11>,<node#7>,<node#10>,<node#0>,<node#6>,<node#4>,<node#9>,<node#8>,<node#5>]},{"id":"Zhtqolbjhf","linkTo":[<node#7>,<node#12>,<node#4>,<node#2>,<node#10>,<node#5>,<node#6>]},{"id":"Ubec","linkTo":[]}]}
// • {"node":[{"id":"D","linkTo":[<node#0>,<node#1>,<node#2>,<node#3>,<node#4>,<node#5>,<node#6>,<node#7>,<node#8>,<node#9>]},{"id":"Ykey","linkTo":[<node#1>,<node#0>,<node#8>,<node#10>,<node#3>,<node#6>]},{"id":"Dymghszkrh","linkTo":[<node#2>,<node#10>]},{"id":"Q","linkTo":[<node#1>,<node#7>]},{"id":"Bc","linkTo":[<node#8>,<node#4>,<node#9>,<node#1>,<node#5>,<node#11>,<node#12>,<node#10>,<node#6>]},{"id":"Ztyconst","linkTo":[<node#2>,<node#3>,<node#8>,<node#7>,<node#5>,<node#9>,<node#10>,<node#6>]},{"id":"Akp","linkTo":[<node#0>,<node#1>,<node#11>,<node#8>,<node#4>,<node#7>,<node#12>,<node#6>,<node#10>]},{"id":"I","linkTo":[<node#3>,<node#11>,<node#0>,<node#12>,<node#10>,<node#13>,<node#2>,<node#7>,<node#1>,<node#5>]},{"id":"Ayzboovyz","linkTo":[]},{"id":"Uhrzmchov","linkTo":[<node#10>,<node#5>,<node#11>]},{"id":"Bgbxmr","linkTo":[]},{"id":"Al","linkTo":[<node#14>]},{"id":"L","linkTo":[<node#4>,<node#8>,<node#11>,<node#5>,<node#2>,<node#13>,<node#14>,<node#0>]},{"id":"Eeifvltfefl","linkTo":[]},{"id":"Dxdmnjo","linkTo":[]}]}
// • {"node":[{"id":"Cmw","linkTo":[<node#0>,<node#1>,<node#2>,<node#3>,<node#4>,<node#5>,<node#6>]},{"id":"B","linkTo":[<node#2>,<node#4>]},{"id":"Al","linkTo":[<node#3>]},{"id":"Bsrgcmfwc","linkTo":[<node#6>,<node#0>,<node#2>,<node#5>,<node#3>,<node#1>]},{"id":"Nconstru","linkTo":[<node#4>,<node#3>,<node#5>,<node#7>,<node#6>,<node#8>,<node#1>]},{"id":"Vcallbapro","linkTo":[<node#3>,<node#2>,<node#1>,<node#6>,<node#0>,<node#7>]},{"id":"Qd","linkTo":[<node#2>,<node#3>,<node#8>,<node#4>,<node#1>,<node#7>,<node#0>]},{"id":"Ypjuusfaxz","linkTo":[<node#5>,<node#8>,<node#3>,<node#4>,<node#9>,<node#7>,<node#10>,<node#11>,<node#2>,<node#1>]},{"id":"Lgyvirny","linkTo":[]},{"id":"Jabyijuy","linkTo":[]},{"id":"Xhf","linkTo":[]},{"id":"Uuueuetzqu","linkTo":[]}]}
// • …

fc.entityGraph(
  {
    employee: { name: fc.stringMatching(/^[A-Z][a-z]*$/) },
    team: { name: fc.stringMatching(/^[A-Z][a-z]*$/) },
  },
  {
    employee: { team: { arity: '1', type: 'team' } },
    team: {},
  },
  {
    initialPoolConstraints: { team: { maxLength: 0 } },
    unicityConstraints: { employee: (value) => value.name, team: (value) => value.name },
    noNullPrototype: true,
  },
);
// Note: Generate employees and teams where each employee belongs to exactly one team
// - Entity types: employee and team, both with name fields
// - Relationship: each employee has a required reference to one team (arity: '1')
// - Produces: { employee: [{ name: "Alice", team: <team#0> }, ...], team: [{ name: "Engineering" }, ...] }
// Characteristics of this configuration:
// - Enforces unique names for both employees and teams (unicityConstraints)
// - Every team has at least one employee (maxLength: 0 for team in initialPoolConstraints) — remove this to allow teams without employees
// Examples of generated values:
// • {"employee":[{"name":"Riejftqz","team":<team#0>},{"name":"Vwsf","team":<team#1>},{"name":"Dhiiii","team":<team#1>},{"name":"Wbtlak","team":<team#2>}],"team":[{"name":"Yllnamek"},{"name":"Etvpwfjxq"},{"name":"Da"}]}
// • {"employee":[{"name":"B","team":<team#0>},{"name":"Jislkrhz","team":<team#1>},{"name":"Duspjfp","team":<team#2>},{"name":"Cru","team":<team#1>}],"team":[{"name":"B"},{"name":"Jislkrhz"},{"name":"Duspjfp"}]}
// • {"employee":[{"name":"Jvzv","team":<team#0>},{"name":"Ajfcfgeb","team":<team#0>},{"name":"B","team":<team#1>}],"team":[{"name":"Zin"},{"name":"K"}]}
// • {"employee":[{"name":"Nsss","team":<team#0>},{"name":"Ria","team":<team#1>}],"team":[{"name":"C"},{"name":"Azcxodcdhc"}]}
// • {"employee":[{"name":"Eqzucbbadzb","team":<team#0>},{"name":"Yvli","team":<team#0>},{"name":"Gkqd","team":<team#1>},{"name":"Cfznfngu","team":<team#0>},{"name":"Xtk","team":<team#2>},{"name":"Zspfk","team":<team#0>}],"team":[{"name":"Pb"},{"name":"Pbwhwio"},{"name":"D"}]}
// • …

fc.entityGraph(
  { employee: { name: fc.stringMatching(/^[A-Z][a-z]*$/) } },
  { employee: { manager: { arity: '0-1', type: 'employee', strategy: 'successor' } } },
  { unicityConstraints: { employee: (value) => value.name }, noNullPrototype: true },
);
// Note: Generate employees with optional manager relationships, preventing cycles
// - Entity type: employee with name field
// - Relationship: manager with arity '0-1' (optional) and strategy 'successor' (prevents cycles)
// - Produces: { employee: [{ name: "Alice", manager: <employee#1> }, { name: "Bob", manager: undefined }, ...] }
// Characteristics of this configuration:
// - Enforces unique names (unicityConstraints)
// - Prevents cycles (e.g., A manages B who manages A) due to strategy: 'successor' — use 'any' to allow cycles
// - Prevents self-management (e.g., A manages A) due to strategy: 'successor' — use 'any' to allow
// - Allows multiple disconnected hierarchies (e.g., A manages B, C manages D, with no links between groups) — add initialPoolConstraints: { employee: { maxLength: 1 } } to create a single connected hierarchy
// Examples of generated values:
// • {"employee":[{"name":"Cr","manager":<employee#1>},{"name":"Auwzoxp","manager":<employee#3>},{"name":"Zsblt","manager":<employee#7>},{"name":"Eahauoi","manager":<employee#5>},{"name":"Akey","manager":undefined},{"name":"Jhj","manager":<employee#7>},{"name":"Q","manager":<employee#8>},{"name":"Bbindfab","manager":<employee#9>},{"name":"Cssl","manager":<employee#10>},{"name":"Utvathub","manager":undefined},{"name":"Astaqvzgls","manager":undefined}]}
// • {"employee":[{"name":"Bjw","manager":undefined},{"name":"Ajmjpq","manager":<employee#2>},{"name":"Jl","manager":<employee#3>},{"name":"Yod","manager":<employee#4>},{"name":"Eyjwil","manager":undefined}]}
// • {"employee":[{"name":"Vok","manager":<employee#2>},{"name":"T","manager":<employee#2>},{"name":"Ebsqd","manager":<employee#3>},{"name":"Xnamerrg","manager":<employee#5>},{"name":"Borjaoavanp","manager":<employee#6>},{"name":"Wule","manager":<employee#7>},{"name":"Cjb","manager":<employee#7>},{"name":"Xkfywfvlo","manager":<employee#8>},{"name":"Nqyd","manager":undefined}]}
// • {"employee":[{"name":"Knqolrwy","manager":<employee#1>},{"name":"Dejroiwki","manager":<employee#2>},{"name":"Ayyx","manager":<employee#3>},{"name":"Wyzszrtvh","manager":<employee#4>},{"name":"Bhyojvzbg","manager":undefined}]}
// • {"employee":[{"name":"Dk","manager":<employee#9>},{"name":"Fryrllomdcb","manager":<employee#3>},{"name":"Tqzl","manager":<employee#9>},{"name":"W","manager":<employee#5>},{"name":"Y","manager":<employee#8>},{"name":"Bdari","manager":undefined},{"name":"Ptzmwkoku","manager":undefined},{"name":"Arg","manager":<employee#9>},{"name":"Diii","manager":<employee#9>},{"name":"Lebeympz","manager":<employee#10>},{"name":"Wjmlpg","manager":<employee#11>},{"name":"Yn","manager":undefined}]}
// • …

fc.entityGraph(
  { employee: { name: fc.stringMatching(/^[A-Z][a-z]*$/) } },
  { employee: { managees: { arity: 'many', type: 'employee', strategy: 'exclusive' } } },
  {
    initialPoolConstraints: { employee: { maxLength: 1 } },
    unicityConstraints: { employee: (value) => value.name },
    noNullPrototype: true,
  },
);
// Note: Generate employees with managees relationships, preventing shared references
// - Entity type: employee with name field
// - Relationship: managees with arity 'many' (array) and strategy 'exclusive' (each employee can only be a managee of one manager)
// - Produces: { employee: [{ name: "Alice", managees: [<employee#1>, <employee#2>] }, { name: "Bob", managees: [] }, ...] }
// Characteristics of this configuration:
// - Enforces unique names (unicityConstraints)
// - Prevents shared managees (each employee can only be managed by one person) due to strategy: 'exclusive'
// - Creates a single hierarchy rooted at the first employee (maxLength: 1 in initialPoolConstraints) — remove this to allow multiple disconnected hierarchies
// Examples of generated values:
// • {"employee":[{"name":"Ccvgzuy","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>]},{"name":"X","managees":[<employee#6>]},{"name":"Xd","managees":[<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>,<employee#12>,<employee#13>,<employee#14>]},{"name":"Cf","managees":[<employee#15>,<employee#16>,<employee#17>,<employee#18>,<employee#19>,<employee#20>,<employee#21>]},{"name":"Qpcuw","managees":[<employee#22>]},{"name":"V","managees":[<employee#23>,<employee#24>,<employee#25>,<employee#26>,<employee#27>,<employee#28>,<employee#29>,<employee#30>]},{"name":"Wbqcud","managees":[<employee#31>,<employee#32>]},{"name":"Xr","managees":[]},{"name":"Bfngyhoyluu","managees":[<employee#33>,<employee#34>]},{"name":"Edsgcwccc","managees":[<employee#35>]},{"name":"L","managees":[]},{"name":"Ce","managees":[]},{"name":"Do","managees":[]},{"name":"Pavuca","managees":[<employee#36>]},{"name":"Hfkeynzeca","managees":[<employee#37>]},{"name":"Ai","managees":[<employee#38>,<employee#39>,<employee#40>,<employee#41>,<employee#42>,<employee#43>,<employee#44>,<employee#45>,<employee#46>]},{"name":"Lcapt","managees":[<employee#47>]},{"name":"Yd","managees":[]},{"name":"Kuaecbp","managees":[]},{"name":"Dnsgo","managees":[<employee#48>,<employee#49>,<employee#50>]},{"name":"Yfhhgnesic","managees":[]},{"name":"Kfscxx","managees":[<employee#51>,<employee#52>,<employee#53>,<employee#54>,<employee#55>]},{"name":"Xdf","managees":[<employee#56>,<employee#57>]},{"name":"Eax","managees":[]},{"name":"Dtilrdku","managees":[]},{"name":"Ghwpnswubr","managees":[<employee#58>,<employee#59>,<employee#60>,<employee#61>]},{"name":"I","managees":[]},{"name":"C","managees":[]},{"name":"Zg","managees":[]},{"name":"D","managees":[]},{"name":"Nqpey","managees":[<employee#62>,<employee#63>,<employee#64>,<employee#65>,<employee#66>,<employee#67>,<employee#68>,<employee#69>,<employee#70>,<employee#71>]},{"name":"Awd","managees":[]},{"name":"Aaaa","managees":[]},{"name":"F","managees":[]},{"name":"Dkic","managees":[]},{"name":"Vlesj","managees":[]},{"name":"Atjnoope","managees":[]},{"name":"Rsdl","managees":[<employee#72>,<employee#73>,<employee#74>,<employee#75>,<employee#76>,<employee#77>,<employee#78>,<employee#79>]},{"name":"Csswwxewvls","managees":[]},{"name":"Mbbmsje","managees":[]},{"name":"Cgifclkkk","managees":[]},{"name":"Olxdruksfp","managees":[]},{"name":"Teeeeahmmm","managees":[]},{"name":"Zcx","managees":[]},{"name":"Ple","managees":[<employee#80>,<employee#81>,<employee#82>,<employee#83>,<employee#84>,<employee#85>]},{"name":"Vupfh","managees":[]},{"name":"Ergagy","managees":[]},{"name":"Iref","managees":[]},{"name":"Dafckecn","managees":[]},{"name":"Aopjezbvpf","managees":[]},{"name":"Wke","managees":[]},{"name":"Fref","managees":[]},{"name":"Lzmoyapnc","managees":[<employee#86>,<employee#87>,<employee#88>,<employee#89>,<employee#90>,<employee#91>,<employee#92>]},{"name":"Non","managees":[<employee#93>]},{"name":"Ibbi","managees":[<employee#94>,<employee#95>,<employee#96>]},{"name":"Zl","managees":[]},{"name":"T","managees":[]},{"name":"Jcallerey","managees":[]},{"name":"Ap","managees":[]},{"name":"Vdhga","managees":[]},{"name":"Ejvagnmxifq","managees":[<employee#97>,<employee#98>,<employee#99>]},{"name":"Vnfurlxea","managees":[]},{"name":"Wk","managees":[<employee#100>,<employee#101>]},{"name":"A","managees":[<employee#102>,<employee#103>,<employee#104>,<employee#105>,<employee#106>,<employee#107>]},{"name":"Ekikn","managees":[]},{"name":"Waisi","managees":[]},{"name":"Ewecallhtoe","managees":[]},{"name":"Xmmde","managees":[<employee#108>,<employee#109>,<employee#110>,<employee#111>,<employee#112>,<employee#113>]},{"name":"Q","managees":[<employee#114>]},{"name":"Bn","managees":[]},{"name":"N","managees":[<employee#115>,<employee#116>,<employee#117>,<employee#118>]},{"name":"Fnaf","managees":[<employee#119>,<employee#120>,<employee#121>,<employee#122>,<employee#123>,<employee#124>,<employee#125>,<employee#126>,<employee#127>]},{"name":"Cb","managees":[<employee#128>]},{"name":"Crsctemcxku","managees":[]},{"name":"Bkygocxe","managees":[]},{"name":"Abind","managees":[]},{"name":"Bjfozld","managees":[]},{"name":"Dqvtphcncc","managees":[]},{"name":"Ay","managees":[]},{"name":"Avovepow","managees":[]},{"name":"Zddccccee","managees":[<employee#129>,<employee#130>,<employee#131>,<employee#132>,<employee#133>]},{"name":"Yqaeqx","managees":[]},{"name":"Aheerzkr","managees":[]},{"name":"Fngvjknamei","managees":[]},{"name":"Intln","managees":[]},{"name":"Cwwamwmmm","managees":[]},{"name":"Vnd","managees":[]},{"name":"Abvftyd","managees":[]},{"name":"Y","managees":[]},{"name":"Wpaln","managees":[]},{"name":"Udhle","managees":[]},{"name":"Oxdk","managees":[]},{"name":"Bdwqqu","managees":[]},{"name":"Ysrl","managees":[]},{"name":"Twtwlfkpq","managees":[]},{"name":"Cbjevb","managees":[]},{"name":"Dbqpo","managees":[]},{"name":"Qpr","managees":[]},{"name":"Ced","managees":[]},{"name":"Zeghyxvw","managees":[]},{"name":"Bin","managees":[]},{"name":"Ddrnyieiuty","managees":[]},{"name":"Dlydxx","managees":[]},{"name":"Xlizrqhjlo","managees":[]},{"name":"Hr","managees":[]},{"name":"Yczjcjrizxf","managees":[]},{"name":"Yye","managees":[<employee#134>,<employee#135>,<employee#136>,<employee#137>,<employee#138>,<employee#139>]},{"name":"Woi","managees":[<employee#140>,<employee#141>]},{"name":"Enchfeqibx","managees":[]},{"name":"Wmxvigsg","managees":[<employee#142>,<employee#143>]},{"name":"M","managees":[]},{"name":"Efdlodmicvb","managees":[]},{"name":"Kcdlxfdj","managees":[<employee#144>,<employee#145>,<employee#146>]},{"name":"Edaa","managees":[]},{"name":"Xaxzujmxvn","managees":[]},{"name":"Wdtfv","managees":[]},{"name":"Es","managees":[<employee#147>,<employee#148>,<employee#149>,<employee#150>,<employee#151>]},{"name":"Zdtlwcxere","managees":[]},{"name":"Splqplsp","managees":[]},{"name":"Ekey","managees":[]},{"name":"Jhlqmf","managees":[]},{"name":"Cvvcwciv","managees":[]},{"name":"Qsgjfznxxch","managees":[]},{"name":"Lkaehxfht","managees":[]},{"name":"Eccdyzyycbt","managees":[]},{"name":"Vg","managees":[]},{"name":"Barguments","managees":[<employee#152>,<employee#153>,<employee#154>,<employee#155>,<employee#156>,<employee#157>,<employee#158>,<employee#159>,<employee#160>]},{"name":"Byfjx","managees":[]},{"name":"Iaweecmaaug","managees":[]},{"name":"J","managees":[]},{"name":"Mzzezxxjcae","managees":[]},{"name":"Cofb","managees":[<employee#161>,<employee#162>,<employee#163>]},{"name":"Ab","managees":[]},{"name":"Eoe","managees":[<employee#164>,<employee#165>,<employee#166>,<employee#167>,<employee#168>]},{"name":"Stycdx","managees":[]},{"name":"Nykvewtbb","managees":[]},{"name":"Vapsttmkq","managees":[]},{"name":"Eddddwwkkd","managees":[]},{"name":"Qmlru","managees":[]},{"name":"Va","managees":[]},{"name":"Xl","managees":[]},{"name":"Dref","managees":[]},{"name":"Znu","managees":[]},{"name":"Rsuatxwkdyq","managees":[]},{"name":"Cfwdgpeq","managees":[]},{"name":"Targ","managees":[<employee#169>,<employee#170>,<employee#171>,<employee#172>,<employee#173>,<employee#174>,<employee#175>,<employee#176>,<employee#177>]},{"name":"Nfbnifs","managees":[<employee#178>,<employee#179>,<employee#180>,<employee#181>,<employee#182>,<employee#183>,<employee#184>,<employee#185>]},{"name":"Xgkbun","managees":[]},{"name":"Ebdipdl","managees":[]},{"name":"Vveebbvevdb","managees":[]},{"name":"Omqgpcr","managees":[]},{"name":"Aqxdpxzexbi","managees":[]},{"name":"Ducgmkp","managees":[]},{"name":"Er","managees":[]},{"name":"Dpgnpmqzlnq","managees":[]},{"name":"Ezzzzzzyyyy","managees":[]},{"name":"Ey","managees":[]},{"name":"Epxdjf","managees":[]},{"name":"Caaa","managees":[]},{"name":"Kbn","managees":[]},{"name":"Rwqudij","managees":[]},{"name":"Ek","managees":[]},{"name":"Occcvccc","managees":[<employee#186>,<employee#187>,<employee#188>]},{"name":"G","managees":[<employee#189>,<employee#190>]},{"name":"Ameylzdfih","managees":[]},{"name":"Usaiqcg","managees":[]},{"name":"Dncl","managees":[]},{"name":"Ytvbkrwztw","managees":[]},{"name":"Uabargu","managees":[]},{"name":"Egpuwieyql","managees":[]},{"name":"Nqrbbrggrsw","managees":[<employee#191>,<employee#192>,<employee#193>,<employee#194>,<employee#195>,<employee#196>,<employee#197>,<employee#198>,<employee#199>]},{"name":"Wojyxiufpa","managees":[]},{"name":"Xyvxefyb","managees":[]},{"name":"Cdyavxxbpze","managees":[]},{"name":"Scwawepebzc","managees":[]},{"name":"Esg","managees":[]},{"name":"Dskejdeeksp","managees":[]},{"name":"Wxily","managees":[]},{"name":"Yab","managees":[]},{"name":"Slzlgkwy","managees":[]},{"name":"Am","managees":[]},{"name":"Eeexeee","managees":[]},{"name":"Vvtubkttcj","managees":[]},{"name":"Ekt","managees":[]},{"name":"Ixkbud","managees":[]},{"name":"Jvee","managees":[]},{"name":"Xukclbras","managees":[]},{"name":"Yfffffff","managees":[]},{"name":"Akla","managees":[]},{"name":"Cqr","managees":[]},{"name":"Dwnwsyfeaa","managees":[]},{"name":"Ieybgxdtuc","managees":[]},{"name":"Rthdakzccaa","managees":[]},{"name":"Jlbe","managees":[]},{"name":"Iflgogovw","managees":[]},{"name":"Fqoj","managees":[]},{"name":"Mogororegtz","managees":[]},{"name":"Zohzus","managees":[]},{"name":"Sadg","managees":[]},{"name":"Ilgb","managees":[]}]}
// • {"employee":[{"name":"Drvbad","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>]},{"name":"Firigcmxczd","managees":[<employee#5>,<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>,<employee#12>,<employee#13>]},{"name":"Civzjvjzsd","managees":[<employee#14>,<employee#15>,<employee#16>,<employee#17>,<employee#18>,<employee#19>,<employee#20>]},{"name":"Oa","managees":[<employee#21>]},{"name":"Pref","managees":[<employee#22>,<employee#23>,<employee#24>,<employee#25>,<employee#26>,<employee#27>,<employee#28>,<employee#29>,<employee#30>]},{"name":"Qbrrtfu","managees":[]},{"name":"Jb","managees":[]},{"name":"Q","managees":[<employee#31>,<employee#32>,<employee#33>]},{"name":"Ve","managees":[]},{"name":"Eh","managees":[<employee#34>,<employee#35>,<employee#36>,<employee#37>,<employee#38>]},{"name":"Ziypoiavogr","managees":[<employee#39>,<employee#40>,<employee#41>,<employee#42>]},{"name":"Xrfpxpueuym","managees":[]},{"name":"Hoeynp","managees":[]},{"name":"Peckeywnam","managees":[<employee#43>,<employee#44>,<employee#45>]},{"name":"Sgxfldmajg","managees":[<employee#46>,<employee#47>,<employee#48>]},{"name":"Pnjzuv","managees":[]},{"name":"Ditezilf","managees":[<employee#49>,<employee#50>]},{"name":"Dzbhmb","managees":[<employee#51>,<employee#52>]},{"name":"Edzudh","managees":[]},{"name":"Pargumentsd","managees":[]},{"name":"S","managees":[<employee#53>,<employee#54>,<employee#55>,<employee#56>,<employee#57>,<employee#58>,<employee#59>,<employee#60>,<employee#61>]},{"name":"B","managees":[<employee#62>,<employee#63>,<employee#64>,<employee#65>,<employee#66>,<employee#67>,<employee#68>,<employee#69>,<employee#70>]},{"name":"Jgv","managees":[]},{"name":"Qcs","managees":[]},{"name":"Z","managees":[<employee#71>,<employee#72>,<employee#73>]},{"name":"R","managees":[<employee#74>,<employee#75>,<employee#76>,<employee#77>,<employee#78>,<employee#79>]},{"name":"Du","managees":[<employee#80>,<employee#81>]},{"name":"Zr","managees":[]},{"name":"W","managees":[<employee#82>]},{"name":"Vgad","managees":[<employee#83>,<employee#84>]},{"name":"Ddf","managees":[]},{"name":"Baavs","managees":[]},{"name":"Vref","managees":[]},{"name":"Xvjb","managees":[]},{"name":"Vlap","managees":[<employee#85>,<employee#86>,<employee#87>,<employee#88>]},{"name":"Wmm","managees":[]},{"name":"Dreb","managees":[]},{"name":"Blengthhgr","managees":[<employee#89>,<employee#90>]},{"name":"Hb","managees":[]},{"name":"Cqpyt","managees":[<employee#91>,<employee#92>,<employee#93>,<employee#94>]},{"name":"En","managees":[]},{"name":"A","managees":[]},{"name":"Encivni","managees":[]},{"name":"Carg","managees":[]},{"name":"Yrcaqk","managees":[<employee#95>,<employee#96>,<employee#97>,<employee#98>,<employee#99>,<employee#100>]},{"name":"Xwgyvlzc","managees":[]},{"name":"Clemecpl","managees":[]},{"name":"Nscya","managees":[<employee#101>,<employee#102>]},{"name":"Wblo","managees":[]},{"name":"Bifwhhddivz","managees":[]},{"name":"Awtp","managees":[]},{"name":"V","managees":[]},{"name":"Amgjd","managees":[]},{"name":"Ac","managees":[]},{"name":"Zhbiej","managees":[]},{"name":"Gcue","managees":[<employee#103>,<employee#104>,<employee#105>]},{"name":"Arjjnjol","managees":[]},{"name":"Zqbdqhtylq","managees":[]},{"name":"Bnflqqdyjuf","managees":[]},{"name":"Capplo","managees":[]},{"name":"Pfohkm","managees":[<employee#106>,<employee#107>,<employee#108>]},{"name":"Ufsqnmybxdr","managees":[]},{"name":"Ybeiatnalr","managees":[]},{"name":"Ydocqrzq","managees":[<employee#109>,<employee#110>]},{"name":"Blutezax","managees":[]},{"name":"E","managees":[]},{"name":"Stdu","managees":[]},{"name":"Casstcctqts","managees":[]},{"name":"Yco","managees":[<employee#111>,<employee#112>]},{"name":"Vigincq","managees":[]},{"name":"Mxgm","managees":[<employee#113>,<employee#114>,<employee#115>,<employee#116>,<employee#117>,<employee#118>,<employee#119>]},{"name":"Czimdk","managees":[]},{"name":"Ap","managees":[<employee#120>,<employee#121>,<employee#122>]},{"name":"Xmolugt","managees":[]},{"name":"Expqka","managees":[]},{"name":"Fkeyfclen","managees":[]},{"name":"Lvosbp","managees":[<employee#123>,<employee#124>,<employee#125>,<employee#126>]},{"name":"Qapplynlyar","managees":[]},{"name":"Kunjl","managees":[<employee#127>,<employee#128>,<employee#129>]},{"name":"C","managees":[]},{"name":"Aajenfgqmnq","managees":[]},{"name":"Bv","managees":[]},{"name":"Wscwvfv","managees":[]},{"name":"Sfwmggoykde","managees":[]},{"name":"Fpnmpt","managees":[]},{"name":"Yusf","managees":[]},{"name":"Dccccwcrkkk","managees":[]},{"name":"Ydksn","managees":[]},{"name":"Cctsqdscm","managees":[]},{"name":"Ybzyda","managees":[]},{"name":"Bc","managees":[]},{"name":"Angp","managees":[]},{"name":"L","managees":[]},{"name":"Ecddmjdr","managees":[]},{"name":"Awdla","managees":[]},{"name":"Ao","managees":[]},{"name":"Ar","managees":[<employee#130>,<employee#131>,<employee#132>,<employee#133>,<employee#134>,<employee#135>,<employee#136>,<employee#137>]},{"name":"Kb","managees":[]},{"name":"Nyzcbysyebj","managees":[]},{"name":"Ftcejjtr","managees":[]},{"name":"Avvvvvviv","managees":[]},{"name":"K","managees":[]},{"name":"X","managees":[]},{"name":"Ccatby","managees":[]},{"name":"Tuap","managees":[]},{"name":"Egbrb","managees":[<employee#138>,<employee#139>]},{"name":"Cccfzmmqqu","managees":[<employee#140>,<employee#141>,<employee#142>,<employee#143>,<employee#144>,<employee#145>,<employee#146>,<employee#147>]},{"name":"Dviwuvnrw","managees":[]},{"name":"Ylvnb","managees":[]},{"name":"Ch","managees":[]},{"name":"Xsss","managees":[]},{"name":"Dub","managees":[]},{"name":"D","managees":[<employee#148>,<employee#149>,<employee#150>,<employee#151>,<employee#152>,<employee#153>,<employee#154>]},{"name":"Heakfda","managees":[]},{"name":"Qe","managees":[]},{"name":"Ebind","managees":[<employee#155>,<employee#156>,<employee#157>,<employee#158>]},{"name":"Sykeybng","managees":[]},{"name":"Cxy","managees":[]},{"name":"Rza","managees":[]},{"name":"Rxpr","managees":[]},{"name":"Xxoqdkjczq","managees":[]},{"name":"Avodty","managees":[]},{"name":"Jf","managees":[]},{"name":"Napply","managees":[]},{"name":"Vacl","managees":[]},{"name":"Aarguments","managees":[]},{"name":"Pgnlpn","managees":[]},{"name":"Capp","managees":[]},{"name":"Gegdgo","managees":[]},{"name":"Xyc","managees":[]},{"name":"Cbf","managees":[]},{"name":"Wbbwtnaa","managees":[]},{"name":"Bcv","managees":[]},{"name":"Eprototy","managees":[]},{"name":"Edd","managees":[]},{"name":"Bbeb","managees":[]},{"name":"Lbind","managees":[]},{"name":"Qxvn","managees":[]},{"name":"Xgdk","managees":[]},{"name":"Tlrovoiv","managees":[]},{"name":"Ppvq","managees":[]},{"name":"M","managees":[]},{"name":"Aevlsu","managees":[]},{"name":"Wvvvvav","managees":[]},{"name":"Kxpaoo","managees":[]},{"name":"Yepvhbdcpk","managees":[]},{"name":"Xhwap","managees":[]},{"name":"Eutwnibxfwf","managees":[]},{"name":"Xyo","managees":[<employee#159>,<employee#160>,<employee#161>,<employee#162>,<employee#163>,<employee#164>]},{"name":"Rgxefxkl","managees":[]},{"name":"Ejxeljbj","managees":[]},{"name":"Epodfmxiw","managees":[]},{"name":"Dgt","managees":[]},{"name":"Cddhhva","managees":[]},{"name":"Cmhbif","managees":[]},{"name":"Ijzvudcfc","managees":[]},{"name":"Vnupj","managees":[]},{"name":"Alnyf","managees":[]},{"name":"Dv","managees":[]},{"name":"Orwxadxa","managees":[<employee#165>,<employee#166>,<employee#167>,<employee#168>,<employee#169>]},{"name":"Bie","managees":[]},{"name":"Dr","managees":[]},{"name":"Ncislbxomn","managees":[]},{"name":"Ddcal","managees":[]},{"name":"Oiofrud","managees":[]},{"name":"Ed","managees":[]},{"name":"Abageqaa","managees":[]},{"name":"Zyblfprox","managees":[]},{"name":"Iref","managees":[]},{"name":"Esjslsweo","managees":[]}]}
// • {"employee":[{"name":"Lugjxjs","managees":[]}]}
// • {"employee":[{"name":"Irtzpkcwvwj","managees":[<employee#1>,<employee#2>,<employee#3>]},{"name":"Mchmgp","managees":[<employee#4>,<employee#5>,<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>,<employee#12>]},{"name":"Lu","managees":[<employee#13>,<employee#14>]},{"name":"Cdwnamc","managees":[<employee#15>,<employee#16>,<employee#17>,<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>]},{"name":"Evatbargum","managees":[<employee#24>,<employee#25>,<employee#26>]},{"name":"Zonyxqac","managees":[<employee#27>,<employee#28>]},{"name":"Rgdy","managees":[]},{"name":"Amtdigmgf","managees":[]},{"name":"Hdxfkrn","managees":[<employee#29>]},{"name":"Ipbbs","managees":[<employee#30>,<employee#31>,<employee#32>,<employee#33>,<employee#34>,<employee#35>,<employee#36>]},{"name":"Vdv","managees":[]},{"name":"Szoacm","managees":[<employee#37>,<employee#38>,<employee#39>,<employee#40>,<employee#41>,<employee#42>,<employee#43>,<employee#44>,<employee#45>]},{"name":"Tczlengt","managees":[<employee#46>]},{"name":"Be","managees":[<employee#47>]},{"name":"Gee","managees":[]},{"name":"Adzc","managees":[]},{"name":"Rvn","managees":[]},{"name":"Bbbr","managees":[<employee#48>,<employee#49>,<employee#50>,<employee#51>,<employee#52>]},{"name":"E","managees":[<employee#53>,<employee#54>]},{"name":"Bvhxekex","managees":[<employee#55>,<employee#56>,<employee#57>,<employee#58>]},{"name":"Wdfudvyqdg","managees":[]},{"name":"Cgkb","managees":[]},{"name":"Em","managees":[<employee#59>,<employee#60>,<employee#61>,<employee#62>]},{"name":"Bzx","managees":[<employee#63>,<employee#64>,<employee#65>,<employee#66>,<employee#67>,<employee#68>]},{"name":"Ckey","managees":[<employee#69>]},{"name":"Kz","managees":[]},{"name":"Krw","managees":[<employee#70>,<employee#71>,<employee#72>,<employee#73>]},{"name":"C","managees":[]},{"name":"Dref","managees":[]},{"name":"Ekybfqp","managees":[<employee#74>,<employee#75>,<employee#76>,<employee#77>,<employee#78>,<employee#79>,<employee#80>,<employee#81>]},{"name":"Oih","managees":[]},{"name":"Tmcahuwqf","managees":[]},{"name":"Cryngth","managees":[]},{"name":"Yetnatgg","managees":[]},{"name":"Cxei","managees":[<employee#82>]},{"name":"Ybqeedau","managees":[]},{"name":"Cbbbwwbybb","managees":[]},{"name":"Pjnuybdtwi","managees":[<employee#83>,<employee#84>,<employee#85>]},{"name":"Aavb","managees":[]},{"name":"Cx","managees":[<employee#86>,<employee#87>,<employee#88>,<employee#89>,<employee#90>,<employee#91>]},{"name":"Dgjag","managees":[]},{"name":"Lrcmwiwyvn","managees":[]},{"name":"Xbindconstr","managees":[<employee#92>,<employee#93>,<employee#94>,<employee#95>,<employee#96>,<employee#97>,<employee#98>,<employee#99>,<employee#100>,<employee#101>]},{"name":"Cy","managees":[]},{"name":"Bqmxziu","managees":[]},{"name":"Pppwhhowvf","managees":[]},{"name":"Eim","managees":[<employee#102>,<employee#103>,<employee#104>]},{"name":"Luhvxmxzi","managees":[]},{"name":"Clerdconstr","managees":[]},{"name":"P","managees":[]},{"name":"Mfmdgjl","managees":[]},{"name":"L","managees":[]},{"name":"Ftkuyhg","managees":[<employee#105>]},{"name":"Bkc","managees":[<employee#106>,<employee#107>]},{"name":"Ieaxiyhjid","managees":[]},{"name":"Gmsdgivnab","managees":[]},{"name":"Vzkaida","managees":[<employee#108>,<employee#109>,<employee#110>]},{"name":"Wdzs","managees":[]},{"name":"Amhdgh","managees":[]},{"name":"Nle","managees":[]},{"name":"Cd","managees":[<employee#111>,<employee#112>,<employee#113>,<employee#114>,<employee#115>,<employee#116>]},{"name":"Qxggdaax","managees":[]},{"name":"Vble","managees":[<employee#117>,<employee#118>,<employee#119>,<employee#120>,<employee#121>,<employee#122>,<employee#123>]},{"name":"Pvua","managees":[]},{"name":"Cb","managees":[<employee#124>,<employee#125>,<employee#126>,<employee#127>,<employee#128>]},{"name":"Cfomhntjmhl","managees":[<employee#129>,<employee#130>,<employee#131>,<employee#132>,<employee#133>,<employee#134>,<employee#135>,<employee#136>]},{"name":"Vvlk","managees":[]},{"name":"Jwkkeh","managees":[]},{"name":"Ambtxfgyhzr","managees":[<employee#137>,<employee#138>,<employee#139>]},{"name":"Fbcallar","managees":[]},{"name":"Ppx","managees":[]},{"name":"Qrad","managees":[]},{"name":"Cp","managees":[]},{"name":"Dwvtqtloukx","managees":[]},{"name":"Lsl","managees":[]},{"name":"Vape","managees":[]},{"name":"La","managees":[]},{"name":"Capply","managees":[]},{"name":"Aqvxmu","managees":[]},{"name":"Fud","managees":[<employee#140>,<employee#141>,<employee#142>,<employee#143>,<employee#144>,<employee#145>,<employee#146>]},{"name":"Bee","managees":[]},{"name":"Isclfot","managees":[]},{"name":"Vkweqxrhho","managees":[]},{"name":"Eeyrzcou","managees":[]},{"name":"Bmybljs","managees":[]},{"name":"Wbdw","managees":[]},{"name":"Eh","managees":[]},{"name":"Hxhvrk","managees":[]},{"name":"Lrwciul","managees":[]},{"name":"Uprototype","managees":[]},{"name":"Fzsfwyisdn","managees":[]},{"name":"Xyvcj","managees":[<employee#147>,<employee#148>]},{"name":"Hohxkbfpb","managees":[]},{"name":"Wr","managees":[<employee#149>]},{"name":"Kcaller","managees":[]},{"name":"Thnsuhta","managees":[<employee#150>,<employee#151>,<employee#152>,<employee#153>,<employee#154>]},{"name":"Aallnstruct","managees":[]},{"name":"Btdsfnrzm","managees":[]},{"name":"Bref","managees":[<employee#155>,<employee#156>,<employee#157>]},{"name":"Aexonst","managees":[]},{"name":"V","managees":[]},{"name":"Mvb","managees":[<employee#158>,<employee#159>]},{"name":"Dcmticndcx","managees":[]},{"name":"Vzhlakuqrn","managees":[]},{"name":"Dqazydfhby","managees":[]},{"name":"Bdqwrfd","managees":[]},{"name":"Gbhh","managees":[<employee#160>,<employee#161>,<employee#162>,<employee#163>,<employee#164>,<employee#165>]},{"name":"Divepbkwqz","managees":[]},{"name":"Habwvp","managees":[]},{"name":"Xwkpenn","managees":[]},{"name":"Fiqhwir","managees":[]},{"name":"Guqag","managees":[<employee#166>,<employee#167>,<employee#168>,<employee#169>,<employee#170>,<employee#171>]},{"name":"Uf","managees":[]},{"name":"Wbca","managees":[]},{"name":"Vkkc","managees":[<employee#172>]},{"name":"M","managees":[]},{"name":"Dhgg","managees":[]},{"name":"Ztv","managees":[]},{"name":"Bcallerile","managees":[]},{"name":"Addr","managees":[]},{"name":"Mtrghvva","managees":[]},{"name":"Wiii","managees":[]},{"name":"Byhlxepop","managees":[]},{"name":"Ydhnjtd","managees":[]},{"name":"A","managees":[<employee#173>,<employee#174>,<employee#175>,<employee#176>]},{"name":"Wcr","managees":[]},{"name":"Xkey","managees":[<employee#177>]},{"name":"Xer","managees":[]},{"name":"Pyuheyvh","managees":[]},{"name":"Ebin","managees":[]},{"name":"Wbvghetuk","managees":[]},{"name":"Dx","managees":[]},{"name":"D","managees":[<employee#178>,<employee#179>,<employee#180>,<employee#181>,<employee#182>,<employee#183>,<employee#184>,<employee#185>,<employee#186>,<employee#187>]},{"name":"Zlength","managees":[]},{"name":"Eref","managees":[]},{"name":"Ztebmindna","managees":[]},{"name":"Vuljc","managees":[]},{"name":"Eoyogvbd","managees":[]},{"name":"Ce","managees":[]},{"name":"Ijkk","managees":[]},{"name":"W","managees":[]},{"name":"Cm","managees":[]},{"name":"Earguments","managees":[]},{"name":"Ckttnn","managees":[]},{"name":"Ybap","managees":[]},{"name":"Mzirmh","managees":[]},{"name":"Izdbxns","managees":[]},{"name":"Csyv","managees":[]},{"name":"Vctoed","managees":[]},{"name":"Ekd","managees":[]},{"name":"Jca","managees":[<employee#188>,<employee#189>,<employee#190>,<employee#191>,<employee#192>,<employee#193>,<employee#194>,<employee#195>,<employee#196>,<employee#197>]},{"name":"Txm","managees":[]},{"name":"Zauxkyscnb","managees":[]},{"name":"Yxcuyg","managees":[]},{"name":"Tqrwmvww","managees":[]},{"name":"Uihrxtflnle","managees":[]},{"name":"Fgggjx","managees":[]},{"name":"Aia","managees":[]},{"name":"Vsae","managees":[]},{"name":"Uydoqtcaxp","managees":[]},{"name":"Xrbmrfcb","managees":[]},{"name":"Plcvnx","managees":[]},{"name":"Bac","managees":[]},{"name":"Eprototype","managees":[]},{"name":"Wsvzseff","managees":[]},{"name":"Luetcgvjl","managees":[]},{"name":"Enoameaymkz","managees":[]},{"name":"Dbc","managees":[]},{"name":"Kftcsig","managees":[]},{"name":"Qdgx","managees":[]},{"name":"Co","managees":[]},{"name":"Gvwxxihja","managees":[]},{"name":"Wk","managees":[]},{"name":"Aazv","managees":[]},{"name":"Oou","managees":[<employee#198>,<employee#199>,<employee#200>]},{"name":"Hbind","managees":[<employee#201>,<employee#202>]},{"name":"Agjhjifet","managees":[]},{"name":"Y","managees":[]},{"name":"Qtoo","managees":[]},{"name":"I","managees":[]},{"name":"Tlp","managees":[]},{"name":"Ablvadr","managees":[]},{"name":"Dknpqyakb","managees":[]},{"name":"Mkeycallnam","managees":[]},{"name":"Ev","managees":[]},{"name":"Daxxvc","managees":[]},{"name":"Ana","managees":[]},{"name":"Jbbbb","managees":[]},{"name":"Eajguy","managees":[]},{"name":"Srdr","managees":[]},{"name":"Vkea","managees":[]},{"name":"Nkey","managees":[]},{"name":"Zmou","managees":[]},{"name":"Gei","managees":[]},{"name":"Qettppmmxve","managees":[]},{"name":"Yveixdl","managees":[]},{"name":"Evv","managees":[]},{"name":"Rooooooo","managees":[]},{"name":"Ek","managees":[]},{"name":"Btzz","managees":[]},{"name":"Hggo","managees":[]},{"name":"B","managees":[]},{"name":"Hqlrrhz","managees":[]}]}
// • {"employee":[{"name":"Aljywba","managees":[<employee#1>]},{"name":"Wbcviu","managees":[<employee#2>,<employee#3>,<employee#4>,<employee#5>,<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>]},{"name":"Upv","managees":[<employee#11>]},{"name":"Vnv","managees":[]},{"name":"Au","managees":[<employee#12>,<employee#13>,<employee#14>,<employee#15>,<employee#16>,<employee#17>,<employee#18>]},{"name":"Ea","managees":[]},{"name":"Yiyrynyvaqm","managees":[]},{"name":"Mkpic","managees":[]},{"name":"Cacbpseb","managees":[]},{"name":"Ico","managees":[]},{"name":"Gzfyrevqdxc","managees":[<employee#19>,<employee#20>]},{"name":"Ldcadocvjsd","managees":[]},{"name":"Aptprtlujw","managees":[<employee#21>,<employee#22>,<employee#23>,<employee#24>,<employee#25>,<employee#26>,<employee#27>,<employee#28>]},{"name":"Egkamc","managees":[]},{"name":"R","managees":[]},{"name":"E","managees":[<employee#29>,<employee#30>,<employee#31>]},{"name":"Rvsy","managees":[]},{"name":"Xlengthjx","managees":[<employee#32>,<employee#33>,<employee#34>]},{"name":"C","managees":[]},{"name":"D","managees":[<employee#35>,<employee#36>,<employee#37>,<employee#38>,<employee#39>]},{"name":"Earots","managees":[<employee#40>]},{"name":"Wnxn","managees":[<employee#41>,<employee#42>]},{"name":"Kn","managees":[]},{"name":"Zsfsbzhgvu","managees":[]},{"name":"Pyeryply","managees":[]},{"name":"Ybind","managees":[]},{"name":"Ylyzrni","managees":[<employee#43>,<employee#44>,<employee#45>,<employee#46>]},{"name":"U","managees":[<employee#47>,<employee#48>]},{"name":"Dgtvvp","managees":[]},{"name":"Bd","managees":[]},{"name":"Ekc","managees":[]},{"name":"Ccfnc","managees":[]},{"name":"Zgy","managees":[]},{"name":"Eyougkh","managees":[<employee#49>,<employee#50>,<employee#51>]},{"name":"Vdca","managees":[]},{"name":"De","managees":[]},{"name":"Ckbu","managees":[<employee#52>]},{"name":"Lsexegbxfe","managees":[]},{"name":"J","managees":[]},{"name":"I","managees":[]},{"name":"Zkey","managees":[]},{"name":"Mu","managees":[<employee#53>,<employee#54>,<employee#55>]},{"name":"Wuneqz","managees":[]},{"name":"Rfzsekutovd","managees":[]},{"name":"Epynlogkhkf","managees":[]},{"name":"Epzelvjoa","managees":[]},{"name":"Bek","managees":[]},{"name":"Dgzsjzzcy","managees":[]},{"name":"Wwmgcre","managees":[]},{"name":"Eaaaaaaavll","managees":[<employee#56>,<employee#57>,<employee#58>]},{"name":"Ve","managees":[]},{"name":"Aproto","managees":[]},{"name":"Htdixe","managees":[]},{"name":"Ccqvawab","managees":[]},{"name":"Cjajxgvhbvx","managees":[]},{"name":"Dvn","managees":[]},{"name":"Avz","managees":[]},{"name":"Ikihcxzhio","managees":[]},{"name":"Acabvjwqd","managees":[]}]}
// • …

fc.entityGraph(
  { node: {} },
  {
    node: {
      left: { arity: '0-1', type: 'node', strategy: 'exclusive' },
      right: { arity: '0-1', type: 'node', strategy: 'exclusive' },
    },
  },
  { initialPoolConstraints: { node: { maxLength: 1 } }, noNullPrototype: true },
);
// Note: Generate a binary tree where each node can have left and right children
// - Entity type: node with no data fields (empty object)
// - Relationships: left and right, both with arity '0-1' (optional) and strategy 'exclusive' (prevents shared nodes)
// - Produces: { node: [{ left: <node#1>, right: <node#2> }, { left: undefined, right: undefined }, ...] }
// Characteristics of this configuration:
// - Prevents cycles and creates proper trees (strategy: 'exclusive' ensures each node is referenced at most once) — use 'any' to allow shared nodes and cycles
// - Creates a single tree rooted at the first node (maxLength: 1 in initialPoolConstraints) — remove this to allow multiple disconnected trees
// Examples of generated values:
// • {"node":[{"left":<node#1>,"right":<node#2>},{"left":<node#3>,"right":undefined},{"left":undefined,"right":<node#4>},{"left":undefined,"right":undefined},{"left":<node#5>,"right":undefined},{"left":undefined,"right":undefined}]}
// • {"node":[{"left":<node#1>,"right":<node#2>},{"left":<node#3>,"right":undefined},{"left":<node#4>,"right":undefined},{"left":<node#5>,"right":<node#6>},{"left":undefined,"right":<node#7>},{"left":undefined,"right":undefined},{"left":undefined,"right":<node#8>},{"left":undefined,"right":<node#9>},{"left":undefined,"right":undefined},{"left":<node#10>,"right":undefined},{"left":undefined,"right":undefined}]}
// • {"node":[{"left":<node#1>,"right":<node#2>},{"left":<node#3>,"right":<node#4>},{"left":<node#5>,"right":<node#6>},{"left":undefined,"right":undefined},{"left":<node#7>,"right":undefined},{"left":undefined,"right":undefined},{"left":<node#8>,"right":<node#9>},{"left":<node#10>,"right":<node#11>},{"left":<node#12>,"right":undefined},{"left":undefined,"right":undefined},{"left":<node#13>,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined}]}
// • {"node":[{"left":<node#1>,"right":<node#2>},{"left":<node#3>,"right":<node#4>},{"left":<node#5>,"right":<node#6>},{"left":<node#7>,"right":undefined},{"left":<node#8>,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":<node#9>},{"left":undefined,"right":<node#10>},{"left":undefined,"right":undefined},{"left":<node#11>,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined}]}
// • {"node":[{"left":<node#1>,"right":<node#2>},{"left":<node#3>,"right":<node#4>},{"left":<node#5>,"right":<node#6>},{"left":undefined,"right":undefined},{"left":<node#7>,"right":undefined},{"left":<node#8>,"right":undefined},{"left":undefined,"right":<node#9>},{"left":undefined,"right":<node#10>},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined}]}
// • …

fc.entityGraph(
  {
    user: { name: fc.stringMatching(/^[A-Z][a-z]*$/) },
    profile: { id: fc.uuid(), pictureUrl: fc.webUrl() },
  },
  {
    user: { profile: { arity: '1', type: 'profile', strategy: 'exclusive' } },
    profile: {},
  },
  {
    initialPoolConstraints: { profile: { maxLength: 0 } },
    unicityConstraints: { user: (value) => value.name, profile: (value) => value.id },
    noNullPrototype: true,
  },
);
// Note: Generate users and profiles where each user has their own unique profile
// - Entity types: user with name field, profile with id and pictureUrl fields
// - Relationship: each user has a required reference to one profile (arity: '1') with strategy 'exclusive' (prevents profile sharing)
// - Produces: { user: [{ name: "Alice", profile: <profile#0> }, ...], profile: [{ id: "...", pictureUrl: "..." }, ...] }
// Characteristics of this configuration:
// - Enforces unique names for users and unique ids for profiles (unicityConstraints)
// - Each user has their own profile (strategy: 'exclusive' prevents sharing)
// - Every profile is linked to exactly one user (maxLength: 0 for profile in initialPoolConstraints) — remove this to allow orphaned profiles
// Examples of generated values:
// • {"user":[{"name":"S","profile":<profile#0>}],"profile":[{"id":"ffffffff-fff3-8fff-8000-001000000011","pictureUrl":"http://h.hr.co"}]}
// • {"user":[{"name":"U","profile":<profile#0>}],"profile":[{"id":"faf9be97-7492-86b4-8000-0008c99be150","pictureUrl":"http://sg.n7.jkd/7"}]}
// • {"user":[{"name":"Y","profile":<profile#0>}],"profile":[{"id":"ffffffef-54d9-46ee-9d75-4815ffffffe5","pictureUrl":"https://hmd.jot.aa"}]}
// • {"user":[{"name":"Y","profile":<profile#0>}],"profile":[{"id":"00000009-0003-1000-bfff-ffed79387a97","pictureUrl":"http://6be.aa/"}]}
// • {"user":[{"name":"Ax","profile":<profile#0>}],"profile":[{"id":"00000002-9cfd-2250-8000-000000000002","pictureUrl":"http://6m.imd.key"}]}
// • …

fc.entityGraph(
  {
    employee: { name: fc.stringMatching(/^[A-Z][a-z]*$/) },
    team: { name: fc.stringMatching(/^[A-Z][a-z]*$/) },
  },
  {
    employee: { team: { arity: '1', type: 'team' } },
    team: { members: { arity: 'inverse', type: 'employee', forwardRelationship: 'team' } },
  },
  {
    initialPoolConstraints: { team: { maxLength: 0 } },
    unicityConstraints: { employee: (value) => value.name, team: (value) => value.name },
    noNullPrototype: true,
  },
);
// Note: Generate employees and teams with inverse relationships
// - Entity types: employee with name field, team with name field
// - Forward relationship: each employee has a required reference to one team (arity: '1')
// - Inverse relationship: each team automatically gets a 'members' array containing all employees that reference it
// - Produces: { employee: [{ name: "Alice", team: <team#0> }, ...], team: [{ name: "Engineering", members: [<employee#0>, <employee#2>] }, ...] }
// Characteristics of this configuration:
// - Enforces unique names for both employees and teams (unicityConstraints)
// - The 'members' field is automatically populated based on the 'team' forward relationship - no manual linking required
// - Teams are created on-demand for employees (maxLength: 0 for team in initialPoolConstraints); because employees require a team (arity: '1'), any created team will have at least one employee — remove this to allow teams without employees
// - Inverse relationships are read-only and always contain an array (even if empty)
// Examples of generated values:
// • {"employee":[{"name":"Atssipmorso","team":<team#0>},{"name":"Xped","team":<team#1>}],"team":[{"name":"Asa","members":[<employee#0>]},{"name":"Zxz","members":[<employee#1>]}]}
// • {"employee":[{"name":"Zeve","team":<team#0>},{"name":"Gebave","team":<team#0>},{"name":"Crgu","team":<team#1>}],"team":[{"name":"Me","members":[<employee#0>,<employee#1>]},{"name":"Xv","members":[<employee#2>]}]}
// • {"employee":[{"name":"Ax","team":<team#0>},{"name":"Zfsnwjxwqd","team":<team#1>},{"name":"Bbkedbindk","team":<team#2>},{"name":"O","team":<team#1>}],"team":[{"name":"Kwlefo","members":[<employee#0>]},{"name":"Vvojlde","members":[<employee#1>,<employee#3>]},{"name":"Zonl","members":[<employee#2>]}]}
// • {"employee":[{"name":"Qle","team":<team#0>},{"name":"Ezfmjqeoa","team":<team#0>},{"name":"Rvhuhzrj","team":<team#0>},{"name":"Ptqfn","team":<team#1>},{"name":"Dnamevoeen","team":<team#1>},{"name":"Xou","team":<team#1>}],"team":[{"name":"Srep","members":[<employee#0>,<employee#1>,<employee#2>]},{"name":"Aejbnfvc","members":[<employee#3>,<employee#4>,<employee#5>]}]}
// • {"employee":[{"name":"Xpxk","team":<team#0>},{"name":"Cef","team":<team#1>},{"name":"Vapply","team":<team#1>},{"name":"Efnyyxwunxd","team":<team#0>}],"team":[{"name":"Bebadr","members":[<employee#0>,<employee#3>]},{"name":"Evreruref","members":[<employee#1>,<employee#2>]}]}
// • …
```

Resources: [API reference](/docs/api/functions/entityGraph).  
Available since 4.5.0.
