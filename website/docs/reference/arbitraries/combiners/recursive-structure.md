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
// Examples of generated values:
// • 1948660480
// • {"left":2147483625,"right":28}
// • {__proto__:null,"left":{__proto__:null,"left":21,"right":2147483628},"right":2147483619}
// • 423794071
// • 27
// • …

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
// • {__proto__:null,"value":2147483632,"left":{__proto__:null,"value":1485877161,"left":null,"right":null},"right":{__proto__:null,"value":685791529,"left":null,"right":null}}
// • {__proto__:null,"value":1056088736,"left":null,"right":{__proto__:null,"value":2147483623,"left":null,"right":null}}
// • {"value":1227733267,"left":{"value":21,"left":null,"right":null},"right":{"value":2147483644,"left":null,"right":null}}
// • {"value":17,"left":null,"right":{"value":12,"left":null,"right":null}}
// • {"value":17,"left":{__proto__:null,"value":12,"left":null,"right":null},"right":{__proto__:null,"value":591157184,"left":null,"right":null}}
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
// • {__proto__:null,"value":2147483645,"left":{"value":9,"left":null,"right":null},"right":null}
// • {__proto__:null,"value":7,"left":null,"right":{__proto__:null,"value":96999551,"left":null,"right":null}}
// • {"value":3,"left":{__proto__:null,"value":1312350013,"left":null,"right":null},"right":null}
// • {"value":2051975271,"left":{"value":2147483645,"left":null,"right":null},"right":{"value":1305755095,"left":null,"right":null}}
// • {"value":2,"left":{"value":1530374940,"left":null,"right":null},"right":null}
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
// • {__proto__:null,"value":14,"left":{__proto__:null,"value":1703987241,"left":null,"right":{"value":643118365,"left":null,"right":null}},"right":{__proto__:null,"value":1029204262,"left":{__proto__:null,"value":1968117159,"left":null,"right":null},"right":null}}
// • {__proto__:null,"value":26,"left":{__proto__:null,"value":1662273887,"left":null,"right":{__proto__:null,"value":525337883,"left":null,"right":null}},"right":{__proto__:null,"value":797448699,"left":{"value":657617990,"left":null,"right":null},"right":null}}
// • {__proto__:null,"value":2121842454,"left":null,"right":{"value":1835255719,"left":{__proto__:null,"value":1989636808,"left":null,"right":null},"right":null}}
// • {"value":1438784023,"left":{__proto__:null,"value":24,"left":null,"right":{__proto__:null,"value":420442369,"left":null,"right":null}},"right":{"value":9,"left":{__proto__:null,"value":1424795296,"left":null,"right":null},"right":null}}
// • {__proto__:null,"value":1331332801,"left":null,"right":{__proto__:null,"value":1001840875,"left":{__proto__:null,"value":1327656949,"left":null,"right":null},"right":null}}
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
// • {__proto__:null,"left":{"left":1313545969,"right":13},"right":{"left":9,"right":27}}
// • {"left":{__proto__:null,"left":17,"right":5},"right":{__proto__:null,"left":874941432,"right":25}}
// • {"left":{"left":18,"right":1121202},"right":{"left":831642574,"right":1975057275}}
// • {__proto__:null,"left":{__proto__:null,"left":1542103881,"right":9},"right":{__proto__:null,"left":1645153719,"right":21}}
// • {"left":{__proto__:null,"left":749002681,"right":2069272340},"right":{__proto__:null,"left":16,"right":16}}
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
// • 5 to 9 items....45.11%
// • 10 to 49 items..37.59%
// • 1 to 4 items....17.30%
// For size = "small":
// • 10 to 49 items..85.90%
// • 5 to 9 items.....5.30%
// • 50 to 99 items...4.49%
// • 1 to 4 items.....4.31%
// For size = "medium":
// • 100 to 499 items..83.32%
// • 50 to 99 items.....9.94%
// • 1 to 4 items.......3.77%
// • 10 to 49 items.....2.80%
// • 5 to 9 items.......0.14%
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
// • 1 to 4 items....64.79%
// • 5 to 9 items....22.32%
// • 10 to 49 items..12.89%
// For size = "medium":
// • 1 to 4 items......51.98%
// • 50 to 99 items....24.82%
// • 10 to 49 items....19.09%
// • 100 to 499 items...3.97%
// • 5 to 9 items.......0.13%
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
// • {"left":{__proto__:null,"left":1696460155,"right":2147483646},"right":135938859}
// • 9
// • {"left":27,"right":{"left":2147483633,"right":2147483631}}
// • {"left":29,"right":{"left":2,"right":367441398}}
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
// • {"node":[{"id":"Uqiycxy","linkTo":[<node#0>,<node#1>,<node#2>,<node#3>,<node#4>,<node#5>]},{"id":"Vbwsojvt","linkTo":[]},{"id":"Zwig","linkTo":[]},{"id":"Ctccse","linkTo":[]},{"id":"Zyyyyyyyyyy","linkTo":[<node#6>,<node#0>,<node#1>,<node#3>]},{"id":"Hocfiggzk","linkTo":[]},{"id":"O","linkTo":[]}]}
// • {"node":[{"id":"Hstring","linkTo":[]}]}
// • {"node":[{"id":"Cevywnljysq","linkTo":[<node#1>,<node#0>,<node#2>,<node#3>,<node#4>]},{"id":"Onrbrign","linkTo":[<node#2>]},{"id":"Nn","linkTo":[]},{"id":"Acurkp","linkTo":[]},{"id":"Tbkbma","linkTo":[<node#4>,<node#2>,<node#3>,<node#1>,<node#0>,<node#5>,<node#6>]},{"id":"Xarkdrcgk","linkTo":[]},{"id":"Cdozvihm","linkTo":[]}]}
// • {"node":[{"id":"E","linkTo":[<node#0>,<node#1>,<node#2>,<node#3>,<node#4>,<node#5>,<node#6>,<node#7>,<node#8>,<node#9>]},{"id":"Tlgkhkayxdf","linkTo":[<node#1>,<node#0>,<node#8>,<node#10>,<node#3>,<node#6>]},{"id":"Wc","linkTo":[<node#2>,<node#10>]},{"id":"Ygxidkkv","linkTo":[<node#7>]},{"id":"G","linkTo":[]},{"id":"Erhfxqscxin","linkTo":[<node#4>,<node#5>]},{"id":"Dcsjczc","linkTo":[<node#9>,<node#11>,<node#10>,<node#4>]},{"id":"Lppk","linkTo":[<node#4>,<node#3>,<node#11>,<node#2>,<node#0>,<node#12>,<node#9>,<node#10>]},{"id":"Zxsyzboo","linkTo":[<node#0>,<node#1>,<node#11>]},{"id":"Hvuihr","linkTo":[<node#8>,<node#4>]},{"id":"D","linkTo":[]},{"id":"Ybbnz","linkTo":[]},{"id":"Wfca","linkTo":[<node#13>,<node#2>]},{"id":"Vfalse","linkTo":[]}]}
// • {"node":[{"id":"Qckvzy","linkTo":[]}]}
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
// • {"employee":[{"name":"Ciejftqz","team":<team#0>},{"name":"Vwsf","team":<team#1>},{"name":"Dhiiii","team":<team#1>},{"name":"Wbtlak","team":<team#2>}],"team":[{"name":"Ybdwkwby"},{"name":"Wxyy"},{"name":"Rwez"}]}
// • {"employee":[{"name":"Ocjaskrb","team":<team#0>}],"team":[{"name":"Duspjfp"}]}
// • {"employee":[{"name":"Havezy","team":<team#0>},{"name":"Em","team":<team#0>}],"team":[{"name":"Gjmzwdrijk"}]}
// • {"employee":[{"name":"Sydcvzcyez","team":<team#0>}],"team":[{"name":"B"}]}
// • {"employee":[{"name":"Defqghte","team":<team#0>},{"name":"Zqwqa","team":<team#0>},{"name":"Dz","team":<team#1>}],"team":[{"name":"Cx"},{"name":"Vugrkqda"}]}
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
// • {"employee":[{"name":"Crabev","manager":<employee#1>},{"name":"Nqcq","manager":<employee#3>},{"name":"Wrahauo","manager":<employee#7>},{"name":"Bdehzzeaqs","manager":<employee#5>},{"name":"Barivfba","manager":undefined},{"name":"Lmtva","manager":<employee#7>},{"name":"Tturd","manager":<employee#8>},{"name":"Yzdcldx","manager":<employee#9>},{"name":"Chqse","manager":<employee#10>},{"name":"Cqbhx","manager":undefined},{"name":"Aftclrdnym","manager":undefined}]}
// • {"employee":[{"name":"Tjnaa","manager":undefined},{"name":"Ctrue","manager":<employee#2>},{"name":"V","manager":<employee#3>},{"name":"Eweyi","manager":<employee#4>},{"name":"Veyn","manager":<employee#5>},{"name":"Dcqwvktnk","manager":undefined}]}
// • {"employee":[{"name":"Voktctxea","manager":<employee#2>},{"name":"Mxrxwbxn","manager":<employee#2>},{"name":"Wxpwuzib","manager":<employee#3>},{"name":"Dj","manager":<employee#5>},{"name":"Bm","manager":<employee#6>},{"name":"K","manager":<employee#7>},{"name":"Dvl","manager":<employee#7>},{"name":"Wwith","manager":<employee#8>},{"name":"Earv","manager":undefined}]}
// • {"employee":[{"name":"Knqolrwy","manager":<employee#1>},{"name":"Dejroiwki","manager":<employee#2>},{"name":"Ayyx","manager":<employee#3>},{"name":"Wyzszrtvh","manager":<employee#4>},{"name":"Bhyojvzbg","manager":undefined}]}
// • {"employee":[{"name":"Dk","manager":<employee#9>},{"name":"Fwdyhvomdcb","manager":<employee#3>},{"name":"Tqzl","manager":<employee#9>},{"name":"Wyqberzhx","manager":<employee#5>},{"name":"Mbb","manager":<employee#8>},{"name":"Arg","manager":undefined},{"name":"Dilz","manager":undefined},{"name":"Vgzwzw","manager":<employee#9>},{"name":"D","manager":<employee#9>},{"name":"Wobr","manager":<employee#10>},{"name":"Gnkbet","manager":<employee#11>},{"name":"Zabdli","manager":undefined}]}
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
// • {"employee":[{"name":"Vnvbvk","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>]},{"name":"Redyawe","managees":[<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>]},{"name":"Wr","managees":[<employee#12>,<employee#13>,<employee#14>]},{"name":"Scub","managees":[<employee#15>,<employee#16>,<employee#17>]},{"name":"Jpjdlrn","managees":[]},{"name":"Ifalse","managees":[<employee#18>,<employee#19>,<employee#20>]},{"name":"Huutaikg","managees":[<employee#21>,<employee#22>,<employee#23>,<employee#24>]},{"name":"Uu","managees":[]},{"name":"Cvzd","managees":[]},{"name":"Cfqva","managees":[]},{"name":"Xc","managees":[]},{"name":"Aizv","managees":[]},{"name":"Dvjqzyoqfng","managees":[<employee#25>,<employee#26>]},{"name":"Xyluuqmi","managees":[<employee#27>,<employee#28>,<employee#29>,<employee#30>]},{"name":"D","managees":[]},{"name":"Pcwc","managees":[<employee#31>]},{"name":"C","managees":[]},{"name":"Ooq","managees":[]},{"name":"Mpngoovohfn","managees":[<employee#32>,<employee#33>,<employee#34>]},{"name":"Vhlgx","managees":[]},{"name":"Hgmtnqbdcb","managees":[<employee#35>,<employee#36>,<employee#37>,<employee#38>,<employee#39>]},{"name":"Bj","managees":[]},{"name":"Athojr","managees":[<employee#40>]},{"name":"Xuaecbp","managees":[]},{"name":"Dnsgo","managees":[<employee#41>,<employee#42>,<employee#43>,<employee#44>]},{"name":"Yfhhgnesic","managees":[]},{"name":"Kfscxx","managees":[<employee#45>,<employee#46>,<employee#47>]},{"name":"Xdfe","managees":[]},{"name":"A","managees":[<employee#48>,<employee#49>,<employee#50>,<employee#51>,<employee#52>,<employee#53>,<employee#54>,<employee#55>]},{"name":"Xaptilrdku","managees":[]},{"name":"Ghwpnswubr","managees":[]},{"name":"Ic","managees":[]},{"name":"Taxanppca","managees":[]},{"name":"Ydapecezkv","managees":[]},{"name":"Ivywmkja","managees":[]},{"name":"Bbchxsdl","managees":[]},{"name":"Csswwxewvls","managees":[]},{"name":"Mbbmsje","managees":[<employee#56>,<employee#57>,<employee#58>,<employee#59>,<employee#60>,<employee#61>,<employee#62>,<employee#63>]},{"name":"Cgifclkkk","managees":[]},{"name":"Olxdruksfp","managees":[]},{"name":"Traeah","managees":[]},{"name":"Mdqb","managees":[]},{"name":"Elxtvexh","managees":[<employee#64>,<employee#65>]},{"name":"Ergagy","managees":[<employee#66>,<employee#67>]},{"name":"Iwcbcx","managees":[]},{"name":"Byopcc","managees":[<employee#68>,<employee#69>,<employee#70>,<employee#71>,<employee#72>,<employee#73>,<employee#74>,<employee#75>,<employee#76>,<employee#77>]},{"name":"Phik","managees":[]},{"name":"Efjjd","managees":[<employee#78>,<employee#79>,<employee#80>,<employee#81>,<employee#82>]},{"name":"Brjjwazb","managees":[<employee#83>,<employee#84>,<employee#85>,<employee#86>,<employee#87>,<employee#88>,<employee#89>,<employee#90>,<employee#91>,<employee#92>]},{"name":"Sew","managees":[]},{"name":"Huixx","managees":[]},{"name":"Qeaa","managees":[]},{"name":"Xdbwxanbybu","managees":[]},{"name":"Gew","managees":[]},{"name":"Fe","managees":[]},{"name":"Dain","managees":[]},{"name":"Ebind","managees":[]},{"name":"Qfalse","managees":[<employee#93>,<employee#94>,<employee#95>]},{"name":"Yhzlcpqdzk","managees":[]},{"name":"Asize","managees":[]},{"name":"Og","managees":[]},{"name":"Inomfaisi","managees":[]},{"name":"Ewwwwwwwww","managees":[]},{"name":"Xutmh","managees":[]},{"name":"Gbehjqktin","managees":[]},{"name":"Agdznx","managees":[<employee#96>]},{"name":"Da","managees":[]},{"name":"Nbycatpawl","managees":[]},{"name":"Z","managees":[<employee#97>,<employee#98>,<employee#99>,<employee#100>,<employee#101>,<employee#102>,<employee#103>,<employee#104>]},{"name":"Wb","managees":[]},{"name":"Ydadadada","managees":[]},{"name":"Y","managees":[]},{"name":"Iqyy","managees":[]},{"name":"Fzld","managees":[]},{"name":"Dqvtphcncc","managees":[]},{"name":"Aytdfeveez","managees":[]},{"name":"Apeaejdv","managees":[]},{"name":"Wnull","managees":[<employee#105>,<employee#106>,<employee#107>,<employee#108>,<employee#109>,<employee#110>]},{"name":"Dec","managees":[<employee#111>,<employee#112>,<employee#113>,<employee#114>,<employee#115>]},{"name":"Aheerzkr","managees":[]},{"name":"Feee","managees":[]},{"name":"Bbjaxldbb","managees":[]},{"name":"Nrkdkpbcm","managees":[]},{"name":"Uecz","managees":[]},{"name":"Apuilildu","managees":[<employee#116>,<employee#117>,<employee#118>,<employee#119>,<employee#120>]},{"name":"T","managees":[]},{"name":"Ldc","managees":[]},{"name":"Zname","managees":[]},{"name":"Apop","managees":[]},{"name":"Bwabbng","managees":[]},{"name":"L","managees":[]},{"name":"Olength","managees":[]},{"name":"Ydkb","managees":[]},{"name":"U","managees":[]},{"name":"Cavav","managees":[]},{"name":"Hyqsr","managees":[]},{"name":"Ihtaipcc","managees":[<employee#121>,<employee#122>,<employee#123>,<employee#124>,<employee#125>,<employee#126>,<employee#127>]},{"name":"Evjugokwyx","managees":[]},{"name":"Dbqpo","managees":[]},{"name":"Qzmbdaywwe","managees":[]},{"name":"Cxrkkpgwhg","managees":[]},{"name":"Drcicvez","managees":[]},{"name":"Np","managees":[]},{"name":"Nnull","managees":[]},{"name":"Xlizrqhjlo","managees":[]},{"name":"Hr","managees":[]},{"name":"Yczjcjrizxf","managees":[]},{"name":"Yye","managees":[]},{"name":"Woi","managees":[]},{"name":"Enchfeqibx","managees":[]},{"name":"Wmxvigsg","managees":[]},{"name":"Mthen","managees":[]},{"name":"Yfdlodmicvb","managees":[]},{"name":"Kcdlxfdj","managees":[]},{"name":"Ethen","managees":[]},{"name":"Basqoxz","managees":[]},{"name":"Wd","managees":[]},{"name":"Ascw","managees":[]},{"name":"S","managees":[]},{"name":"Tvkcblr","managees":[]},{"name":"Ldtlwcxere","managees":[]},{"name":"Splqplsp","managees":[]},{"name":"Exyvm","managees":[]},{"name":"Qb","managees":[]},{"name":"Vvaad","managees":[]},{"name":"Nundefined","managees":[]},{"name":"Xlength","managees":[]},{"name":"Hzgnedecyhu","managees":[]}]}
// • {"employee":[{"name":"X","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>,<employee#6>,<employee#7>,<employee#8>]},{"name":"Pdvhddq","managees":[<employee#9>,<employee#10>,<employee#11>,<employee#12>,<employee#13>,<employee#14>,<employee#15>]},{"name":"Zh","managees":[<employee#16>,<employee#17>,<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>]},{"name":"Ekaweza","managees":[]},{"name":"Brqhmlprnjz","managees":[<employee#24>,<employee#25>,<employee#26>]},{"name":"Cqz","managees":[<employee#27>,<employee#28>,<employee#29>]},{"name":"Eilfujezbhm","managees":[<employee#30>,<employee#31>,<employee#32>,<employee#33>,<employee#34>]},{"name":"Dy","managees":[<employee#35>,<employee#36>,<employee#37>,<employee#38>]},{"name":"Aj","managees":[<employee#39>,<employee#40>,<employee#41>,<employee#42>,<employee#43>]},{"name":"Zsczvdsnre","managees":[]},{"name":"Ytbfqf","managees":[<employee#44>,<employee#45>,<employee#46>]},{"name":"H","managees":[]},{"name":"Uiuvowdcbca","managees":[<employee#47>,<employee#48>]},{"name":"Ded","managees":[<employee#49>,<employee#50>,<employee#51>,<employee#52>,<employee#53>,<employee#54>]},{"name":"Fwacbjmah","managees":[<employee#55>,<employee#56>]},{"name":"Cqheohyy","managees":[]},{"name":"Dcwctva","managees":[]},{"name":"Uexhbx","managees":[<employee#57>,<employee#58>,<employee#59>,<employee#60>,<employee#61>,<employee#62>,<employee#63>,<employee#64>,<employee#65>]},{"name":"Ehgecuehk","managees":[]},{"name":"Eweanacdain","managees":[]},{"name":"Iikmzmy","managees":[<employee#66>,<employee#67>,<employee#68>]},{"name":"Iiozayl","managees":[]},{"name":"Dvuxxvheml","managees":[<employee#69>,<employee#70>,<employee#71>]},{"name":"Cpkdonas","managees":[]},{"name":"Vhqwgrhkzlz","managees":[]},{"name":"V","managees":[<employee#72>,<employee#73>]},{"name":"Iwhh","managees":[]},{"name":"Adbv","managees":[]},{"name":"Awtp","managees":[]},{"name":"Vtrue","managees":[]},{"name":"Sqcda","managees":[]},{"name":"Utqzmhbiej","managees":[<employee#74>,<employee#75>,<employee#76>,<employee#77>]},{"name":"Gcueaw","managees":[]},{"name":"N","managees":[]},{"name":"Derqh","managees":[]},{"name":"Qw","managees":[]},{"name":"Wrsocjz","managees":[<employee#78>,<employee#79>,<employee#80>,<employee#81>,<employee#82>,<employee#83>,<employee#84>,<employee#85>,<employee#86>]},{"name":"Qyjuftpvy","managees":[]},{"name":"Dvj","managees":[]},{"name":"Edqu","managees":[]},{"name":"P","managees":[<employee#87>,<employee#88>,<employee#89>,<employee#90>,<employee#91>,<employee#92>,<employee#93>]},{"name":"Q","managees":[<employee#94>,<employee#95>]},{"name":"Evy","managees":[<employee#96>,<employee#97>,<employee#98>]},{"name":"Ibeiatnalr","managees":[]},{"name":"Ydocqrzq","managees":[]},{"name":"Blutezax","managees":[]},{"name":"R","managees":[]},{"name":"E","managees":[]},{"name":"Stdu","managees":[<employee#99>]},{"name":"Cb","managees":[]},{"name":"Cx","managees":[]},{"name":"Bsdr","managees":[<employee#100>,<employee#101>,<employee#102>,<employee#103>,<employee#104>,<employee#105>,<employee#106>,<employee#107>,<employee#108>]},{"name":"Gvefeig","managees":[<employee#109>,<employee#110>,<employee#111>]},{"name":"Z","managees":[]},{"name":"Ezhtgrzk","managees":[]},{"name":"Zaba","managees":[<employee#112>]},{"name":"Kcm","managees":[]},{"name":"Cgtzqzddi","managees":[]},{"name":"Eemnxf","managees":[]},{"name":"Ymlfvos","managees":[<employee#113>,<employee#114>]},{"name":"Sabrce","managees":[]},{"name":"Md","managees":[<employee#115>,<employee#116>,<employee#117>,<employee#118>,<employee#119>,<employee#120>,<employee#121>,<employee#122>,<employee#123>,<employee#124>]},{"name":"Lcaqyunwq","managees":[<employee#125>,<employee#126>,<employee#127>,<employee#128>,<employee#129>,<employee#130>]},{"name":"Vvf","managees":[]},{"name":"Vefsc","managees":[]},{"name":"Cvfga","managees":[<employee#131>,<employee#132>,<employee#133>,<employee#134>]},{"name":"W","managees":[]},{"name":"Cykdemle","managees":[]},{"name":"Fpnmpt","managees":[<employee#135>,<employee#136>,<employee#137>,<employee#138>,<employee#139>,<employee#140>,<employee#141>,<employee#142>,<employee#143>,<employee#144>]},{"name":"Yusf","managees":[]},{"name":"De","managees":[]},{"name":"Ycw","managees":[]},{"name":"Romd","managees":[]},{"name":"Anull","managees":[]},{"name":"Gwdgtzoq","managees":[]},{"name":"Dyhr","managees":[]},{"name":"Bundefined","managees":[]},{"name":"Sydabuya","managees":[]},{"name":"Lvzacdlbmb","managees":[]},{"name":"Pbdgr","managees":[]},{"name":"Clcbeoaakg","managees":[<employee#145>,<employee#146>,<employee#147>,<employee#148>]},{"name":"Azzw","managees":[]},{"name":"Car","managees":[]},{"name":"Ib","managees":[]},{"name":"Yycz","managees":[<employee#149>,<employee#150>,<employee#151>,<employee#152>,<employee#153>,<employee#154>,<employee#155>,<employee#156>,<employee#157>,<employee#158>]},{"name":"Ftcejjtr","managees":[]},{"name":"Acbvvikwz","managees":[]},{"name":"M","managees":[]},{"name":"Uarcxcdegaw","managees":[<employee#159>]},{"name":"Kccfzmmqqu","managees":[<employee#160>,<employee#161>,<employee#162>]},{"name":"Dviwuvnrw","managees":[]},{"name":"Ylvnb","managees":[]},{"name":"Ch","managees":[<employee#163>,<employee#164>]},{"name":"Xs","managees":[<employee#165>]},{"name":"Dlength","managees":[]},{"name":"Pudvbb","managees":[]},{"name":"Ukffrqe","managees":[]},{"name":"Wa","managees":[]},{"name":"Cludmy","managees":[]},{"name":"Dubtkb","managees":[<employee#166>,<employee#167>]},{"name":"Xabjbrqjdra","managees":[]},{"name":"Oxzqrfvjnxv","managees":[]},{"name":"Xthqhiwzpag","managees":[]},{"name":"Nbbeuyym","managees":[]},{"name":"Qtnhr","managees":[]},{"name":"Lvbedh","managees":[]},{"name":"Gegdgo","managees":[]},{"name":"Xvvvvv","managees":[]},{"name":"Y","managees":[]},{"name":"Hqn","managees":[]},{"name":"Bfm","managees":[]},{"name":"Xabwtnabz","managees":[]},{"name":"Byht","managees":[]},{"name":"Hcedhkzb","managees":[<employee#168>,<employee#169>,<employee#170>,<employee#171>,<employee#172>,<employee#173>,<employee#174>]},{"name":"Ebunqsxvngi","managees":[]},{"name":"Znull","managees":[]},{"name":"Wjlrovoi","managees":[]},{"name":"Rapvq","managees":[]},{"name":"Aevlsu","managees":[]},{"name":"Wlr","managees":[]},{"name":"Kxpaoo","managees":[]},{"name":"Yepvhbdcpk","managees":[]},{"name":"Xhwap","managees":[]},{"name":"Eutwnibxfwf","managees":[]},{"name":"Xyo","managees":[<employee#175>,<employee#176>,<employee#177>,<employee#178>,<employee#179>,<employee#180>,<employee#181>]},{"name":"Rgxefxkl","managees":[]},{"name":"Ejxeljbj","managees":[<employee#182>,<employee#183>,<employee#184>,<employee#185>,<employee#186>,<employee#187>]},{"name":"Epodfmxiw","managees":[]},{"name":"Dcfcgh","managees":[]},{"name":"Yqsmniq","managees":[]},{"name":"Amwn","managees":[]},{"name":"Bewv","managees":[]},{"name":"Vpjivwlnyf","managees":[]},{"name":"Cwxadxaa","managees":[]},{"name":"Ajgdqvaax","managees":[]},{"name":"Acislbxomn","managees":[<employee#188>,<employee#189>,<employee#190>,<employee#191>,<employee#192>,<employee#193>,<employee#194>,<employee#195>,<employee#196>]},{"name":"Dpacb","managees":[]},{"name":"Wrudgdcxj","managees":[]},{"name":"O","managees":[]},{"name":"Abageqaa","managees":[]},{"name":"Zyblfprox","managees":[<employee#197>,<employee#198>,<employee#199>,<employee#200>,<employee#201>,<employee#202>]},{"name":"Iundefined","managees":[<employee#203>,<employee#204>,<employee#205>,<employee#206>,<employee#207>,<employee#208>,<employee#209>]},{"name":"Appkyyl","managees":[]},{"name":"Ijb","managees":[]},{"name":"Awacnn","managees":[<employee#210>]},{"name":"Esbkpfyhfg","managees":[]},{"name":"Dqyyaqe","managees":[]},{"name":"Eb","managees":[]},{"name":"Yfpv","managees":[]},{"name":"Aed","managees":[]},{"name":"Avcbcvp","managees":[]},{"name":"Wb","managees":[]},{"name":"Cycnbxyzc","managees":[<employee#211>,<employee#212>,<employee#213>,<employee#214>]},{"name":"Ca","managees":[]},{"name":"Cbes","managees":[]},{"name":"Bbcpplcfzd","managees":[]},{"name":"Eftznfw","managees":[]},{"name":"Gslunhlwdd","managees":[]},{"name":"Zclzilzysga","managees":[]},{"name":"Wfcdvcezq","managees":[<employee#215>,<employee#216>,<employee#217>,<employee#218>]},{"name":"Wbr","managees":[]},{"name":"Vmeggi","managees":[<employee#219>]},{"name":"Rpggpp","managees":[]},{"name":"Alength","managees":[]},{"name":"Wztcb","managees":[]},{"name":"Caagy","managees":[]},{"name":"Dk","managees":[]},{"name":"Fexyjwam","managees":[]},{"name":"Ycxiy","managees":[]},{"name":"Enxokale","managees":[]},{"name":"Enmh","managees":[]},{"name":"Jsedeefdx","managees":[]},{"name":"Bgc","managees":[<employee#220>,<employee#221>,<employee#222>]},{"name":"Vjd","managees":[<employee#223>,<employee#224>]},{"name":"Hucrfgxxx","managees":[<employee#225>,<employee#226>,<employee#227>,<employee#228>,<employee#229>]},{"name":"Hozaknwb","managees":[<employee#230>,<employee#231>,<employee#232>,<employee#233>,<employee#234>]},{"name":"Inull","managees":[]},{"name":"Zyd","managees":[]},{"name":"Rvxyazm","managees":[]},{"name":"Cxuqgmufg","managees":[]},{"name":"Cz","managees":[]},{"name":"Nbcwr","managees":[<employee#235>,<employee#236>,<employee#237>,<employee#238>,<employee#239>,<employee#240>,<employee#241>,<employee#242>]},{"name":"Ckbpbve","managees":[]},{"name":"Zegsby","managees":[]},{"name":"Alsb","managees":[]},{"name":"Zcgedkoa","managees":[]},{"name":"Ydc","managees":[]},{"name":"Jfbagdu","managees":[]},{"name":"Ezzlfld","managees":[]},{"name":"Ecgzdaziacz","managees":[]},{"name":"Dbcwo","managees":[]},{"name":"Xwzj","managees":[<employee#243>,<employee#244>,<employee#245>,<employee#246>,<employee#247>,<employee#248>,<employee#249>,<employee#250>,<employee#251>,<employee#252>]},{"name":"Cfxewtyg","managees":[]},{"name":"Dawjckvad","managees":[]},{"name":"Buwpuqyz","managees":[]},{"name":"Mjacvnibz","managees":[]},{"name":"Dvqcd","managees":[]},{"name":"Csstd","managees":[]},{"name":"Valitvq","managees":[]},{"name":"Xdrqedpwtwa","managees":[]},{"name":"Awgfl","managees":[]},{"name":"Cc","managees":[<employee#253>,<employee#254>]},{"name":"Mwexzxededm","managees":[]},{"name":"Aiiiiiiiii","managees":[]},{"name":"Cedlshcu","managees":[]},{"name":"Ysome","managees":[]},{"name":"Xxi","managees":[]},{"name":"Wwie","managees":[]},{"name":"Takkenulwm","managees":[]},{"name":"Jvqvfjxgbv","managees":[]},{"name":"Rtttiakekt","managees":[]},{"name":"Gxde","managees":[]},{"name":"Hwmcd","managees":[]},{"name":"Zewyyl","managees":[]},{"name":"Feypkcl","managees":[]},{"name":"Ncqa","managees":[<employee#255>,<employee#256>,<employee#257>,<employee#258>,<employee#259>,<employee#260>]},{"name":"B","managees":[]},{"name":"Eacejgybeah","managees":[]},{"name":"Enull","managees":[]},{"name":"Asize","managees":[]},{"name":"Hot","managees":[<employee#261>,<employee#262>]},{"name":"Vgsdnlcnk","managees":[]},{"name":"Thfoiaikqzk","managees":[]},{"name":"Dyryvmiswzn","managees":[]},{"name":"Imx","managees":[]},{"name":"Ayeu","managees":[]},{"name":"Tebaadbru","managees":[]},{"name":"Be","managees":[]},{"name":"Bqzhoqh","managees":[]},{"name":"Dbaerycvrbe","managees":[]},{"name":"Zvcvbamz","managees":[]},{"name":"Duplfygzqh","managees":[]},{"name":"Hazawbxccn","managees":[]},{"name":"Bwcy","managees":[]},{"name":"Brrfgq","managees":[]},{"name":"Hbath","managees":[]},{"name":"Bjpzrv","managees":[]},{"name":"Wzgxrpmvz","managees":[<employee#263>,<employee#264>,<employee#265>,<employee#266>,<employee#267>,<employee#268>,<employee#269>,<employee#270>,<employee#271>]},{"name":"Rbyvgc","managees":[]},{"name":"Xav","managees":[]},{"name":"Ehuzfbme","managees":[]},{"name":"Wtkdlmiemjw","managees":[]},{"name":"Bec","managees":[]},{"name":"Cbrwb","managees":[]},{"name":"Jpmdokha","managees":[]},{"name":"Dz","managees":[]},{"name":"Yr","managees":[]},{"name":"Bwewouhy","managees":[]},{"name":"D","managees":[]},{"name":"Zaskhpk","managees":[]},{"name":"Dwfxiamp","managees":[]},{"name":"Luads","managees":[]},{"name":"Cfwfti","managees":[]},{"name":"Wnull","managees":[]},{"name":"Looooooo","managees":[]},{"name":"Jcae","managees":[]},{"name":"Qddd","managees":[]},{"name":"Xyedk","managees":[]},{"name":"Xdc","managees":[]},{"name":"Cg","managees":[]},{"name":"Kwszd","managees":[]},{"name":"Ujjjjjjj","managees":[]},{"name":"Xkw","managees":[]},{"name":"Vvsb","managees":[]},{"name":"Vid","managees":[]},{"name":"Pzgke","managees":[<employee#272>]},{"name":"Db","managees":[]},{"name":"Casxacwa","managees":[]},{"name":"Lytk","managees":[]},{"name":"Zeeai","managees":[]},{"name":"Edejjiud","managees":[]},{"name":"Vubdr","managees":[]},{"name":"Efc","managees":[]}]}
// • {"employee":[{"name":"Ykzszbkbdr","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>,<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>]},{"name":"Inmcr","managees":[<employee#11>,<employee#12>,<employee#13>]},{"name":"Qs","managees":[]},{"name":"Gyekiwvmaz","managees":[<employee#14>,<employee#15>,<employee#16>,<employee#17>,<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>]},{"name":"Mundefined","managees":[<employee#24>,<employee#25>,<employee#26>,<employee#27>,<employee#28>,<employee#29>]},{"name":"Pxyrfc","managees":[<employee#30>]},{"name":"Vlltwvj","managees":[<employee#31>,<employee#32>,<employee#33>]},{"name":"Dnfzeczvvx","managees":[<employee#34>]},{"name":"Uha","managees":[<employee#35>,<employee#36>]},{"name":"Emfi","managees":[<employee#37>]},{"name":"Ddaawozxvqi","managees":[]},{"name":"Jvjhzsfex","managees":[]},{"name":"Vlfimwdcxx","managees":[]},{"name":"Wbcfveec","managees":[<employee#38>,<employee#39>,<employee#40>,<employee#41>]},{"name":"Mxgxjpy","managees":[]},{"name":"Boqdaffi","managees":[]},{"name":"Idbo","managees":[]},{"name":"Tiarjsikk","managees":[]},{"name":"Eid","managees":[]},{"name":"Ydbkwjkbj","managees":[<employee#42>]},{"name":"Ak","managees":[<employee#43>,<employee#44>,<employee#45>,<employee#46>]},{"name":"Cjmbkpb","managees":[<employee#47>,<employee#48>,<employee#49>,<employee#50>]},{"name":"Vzeydt","managees":[]},{"name":"Vayxzfl","managees":[]},{"name":"Bvonea","managees":[]},{"name":"L","managees":[]},{"name":"Odkddcazl","managees":[]},{"name":"D","managees":[<employee#51>,<employee#52>]},{"name":"Tqa","managees":[<employee#53>,<employee#54>,<employee#55>,<employee#56>,<employee#57>]},{"name":"Qdbqrcnhdjl","managees":[]},{"name":"Xundefined","managees":[]},{"name":"Rlength","managees":[]},{"name":"Epppp","managees":[]},{"name":"Ign","managees":[<employee#58>,<employee#59>,<employee#60>,<employee#61>,<employee#62>,<employee#63>]},{"name":"Lpwytqe","managees":[]},{"name":"Esutzhwm","managees":[<employee#64>]},{"name":"Eraqleqeilr","managees":[]},{"name":"Varwyhnsk","managees":[]},{"name":"Afalse","managees":[]},{"name":"Demkvxzsuq","managees":[]},{"name":"Bxnqt","managees":[<employee#65>]},{"name":"Erzjrzjrzj","managees":[]},{"name":"Tey","managees":[]},{"name":"Exa","managees":[<employee#66>,<employee#67>]},{"name":"Xiouygwwb","managees":[]},{"name":"Dewwic","managees":[<employee#68>,<employee#69>]},{"name":"Dx","managees":[]},{"name":"Vrqrgngnet","managees":[<employee#70>,<employee#71>,<employee#72>,<employee#73>,<employee#74>,<employee#75>]},{"name":"Crgqpyz","managees":[<employee#76>,<employee#77>]},{"name":"U","managees":[]},{"name":"Ajgignxvovx","managees":[<employee#78>,<employee#79>,<employee#80>,<employee#81>,<employee#82>,<employee#83>]},{"name":"Cbjucvbovzk","managees":[]},{"name":"Askjy","managees":[]},{"name":"C","managees":[]},{"name":"Hrijiya","managees":[]},{"name":"Dyryrdky","managees":[]},{"name":"Dveawrdxmby","managees":[]},{"name":"Txawqiauno","managees":[<employee#84>,<employee#85>,<employee#86>,<employee#87>,<employee#88>,<employee#89>,<employee#90>,<employee#91>,<employee#92>,<employee#93>]},{"name":"X","managees":[]},{"name":"S","managees":[]},{"name":"Wnu","managees":[]},{"name":"Zevgvb","managees":[]},{"name":"Nsdayuj","managees":[]},{"name":"Ojtt","managees":[]},{"name":"Cxebpvw","managees":[<employee#94>,<employee#95>,<employee#96>,<employee#97>,<employee#98>]},{"name":"Xlec","managees":[]},{"name":"Bvijm","managees":[]},{"name":"Fabudnslpuk","managees":[<employee#99>,<employee#100>,<employee#101>,<employee#102>,<employee#103>,<employee#104>,<employee#105>]},{"name":"Ehdku","managees":[]},{"name":"Eem","managees":[<employee#106>,<employee#107>,<employee#108>,<employee#109>,<employee#110>,<employee#111>,<employee#112>,<employee#113>]},{"name":"Dpftoijzo","managees":[]},{"name":"Cwb","managees":[]},{"name":"Dupib","managees":[<employee#114>,<employee#115>,<employee#116>]},{"name":"Aeibcy","managees":[]},{"name":"Jfhlgj","managees":[]},{"name":"Zmpm","managees":[]},{"name":"Mkdgdt","managees":[]},{"name":"Xzwuo","managees":[]},{"name":"Dwf","managees":[]},{"name":"Qmoa","managees":[<employee#117>,<employee#118>,<employee#119>,<employee#120>,<employee#121>,<employee#122>,<employee#123>,<employee#124>,<employee#125>]},{"name":"Aalxwaeael","managees":[<employee#126>,<employee#127>,<employee#128>,<employee#129>,<employee#130>]},{"name":"Xqmgtsmc","managees":[<employee#131>,<employee#132>,<employee#133>,<employee#134>,<employee#135>,<employee#136>]},{"name":"Epoo","managees":[]},{"name":"Exfwtkjyf","managees":[]},{"name":"Eb","managees":[]},{"name":"Y","managees":[]},{"name":"Edowjr","managees":[]},{"name":"Zpcczbeala","managees":[]},{"name":"W","managees":[]},{"name":"Muisnrsbqsl","managees":[]},{"name":"Scvev","managees":[]},{"name":"Yd","managees":[]},{"name":"Zvh","managees":[]},{"name":"A","managees":[]},{"name":"Zoepcmkspwk","managees":[]},{"name":"Avn","managees":[]},{"name":"Esnejwhgsxd","managees":[]},{"name":"Bgyr","managees":[<employee#137>,<employee#138>,<employee#139>]},{"name":"Ynull","managees":[]},{"name":"Yundefined","managees":[]},{"name":"Jlength","managees":[]},{"name":"Yp","managees":[]},{"name":"Xfalse","managees":[]},{"name":"M","managees":[<employee#140>,<employee#141>]},{"name":"Rbsrtpapnj","managees":[]},{"name":"Ajnk","managees":[]},{"name":"Xwkcycbrjua","managees":[]},{"name":"Ymmmmm","managees":[]},{"name":"Xv","managees":[]},{"name":"Venybxjyf","managees":[<employee#142>,<employee#143>,<employee#144>]},{"name":"Etnddeeqkrb","managees":[<employee#145>,<employee#146>,<employee#147>]},{"name":"Qejeb","managees":[]},{"name":"Zfffffff","managees":[]},{"name":"Laexyolrd","managees":[]},{"name":"Lbc","managees":[]},{"name":"Sc","managees":[]},{"name":"Zcaiadn","managees":[]},{"name":"P","managees":[]},{"name":"Jwww","managees":[]},{"name":"Dwdtpzeclvj","managees":[]},{"name":"E","managees":[]},{"name":"Xiqrvnw","managees":[]},{"name":"Fjzzyeezbat","managees":[<employee#148>,<employee#149>,<employee#150>,<employee#151>,<employee#152>,<employee#153>,<employee#154>]},{"name":"Dxsd","managees":[]},{"name":"Ceuxedbcwv","managees":[<employee#155>]},{"name":"Caxkvbwb","managees":[]},{"name":"Eeby","managees":[]},{"name":"Zm","managees":[]},{"name":"Ahclhikumci","managees":[<employee#156>,<employee#157>,<employee#158>,<employee#159>,<employee#160>]},{"name":"Dyyyyyyyy","managees":[]},{"name":"Gzxmqtqfa","managees":[]},{"name":"Ppsi","managees":[]},{"name":"Xmvrzfz","managees":[]},{"name":"Vsom","managees":[]},{"name":"Zauxktsa","managees":[]},{"name":"Ejsfphw","managees":[]},{"name":"Abmewc","managees":[]},{"name":"Hvueoqmd","managees":[]},{"name":"Aqqjo","managees":[]},{"name":"Wbxlc","managees":[]},{"name":"Cdavhev","managees":[]},{"name":"Xyjzjuceson","managees":[<employee#161>]},{"name":"Brbvqyzsofw","managees":[<employee#162>,<employee#163>,<employee#164>,<employee#165>,<employee#166>,<employee#167>,<employee#168>,<employee#169>,<employee#170>,<employee#171>]},{"name":"Ylength","managees":[]},{"name":"Yfuhrqyteo","managees":[]},{"name":"Exgdcvl","managees":[]},{"name":"Znff","managees":[]},{"name":"Wwazudxzdb","managees":[]},{"name":"Rv","managees":[]},{"name":"Kui","managees":[<employee#172>]},{"name":"Cp","managees":[]},{"name":"Zrlwqtrszq","managees":[]},{"name":"Idqoaswikax","managees":[]},{"name":"Bjtsqzrl","managees":[]},{"name":"Yjqntul","managees":[]},{"name":"Mujnwp","managees":[]},{"name":"Bz","managees":[]},{"name":"Cquimjrojv","managees":[]},{"name":"Af","managees":[]},{"name":"B","managees":[<employee#173>,<employee#174>,<employee#175>,<employee#176>,<employee#177>,<employee#178>,<employee#179>,<employee#180>,<employee#181>]},{"name":"Ycxy","managees":[<employee#182>,<employee#183>,<employee#184>,<employee#185>,<employee#186>]},{"name":"Elxim","managees":[]},{"name":"Fkekekekeke","managees":[]},{"name":"Emdvab","managees":[]},{"name":"Wvxuqveawxc","managees":[]},{"name":"Yuo","managees":[<employee#187>,<employee#188>,<employee#189>]},{"name":"Bgutqrnc","managees":[]},{"name":"Nxe","managees":[]},{"name":"Ecuslyodfg","managees":[]},{"name":"Bvckeb","managees":[]},{"name":"Vyr","managees":[]},{"name":"Axpgmcrcike","managees":[]},{"name":"Znull","managees":[]},{"name":"Kaaaaaaaaa","managees":[]},{"name":"Ywrhza","managees":[]},{"name":"Xrhrnpq","managees":[]},{"name":"Bqysmr","managees":[]},{"name":"Xwnhkqtgolm","managees":[]},{"name":"Nobob","managees":[]},{"name":"Vi","managees":[]},{"name":"Cyybyacyj","managees":[]},{"name":"Xvavmpih","managees":[]},{"name":"Otpqnvdnd","managees":[]},{"name":"De","managees":[]},{"name":"V","managees":[]},{"name":"Gwsx","managees":[]},{"name":"Xdc","managees":[]},{"name":"Valmwmrjhmo","managees":[]},{"name":"Bdxteyaayr","managees":[]},{"name":"Dawbdc","managees":[]}]}
// • {"employee":[{"name":"Wundefined","managees":[<employee#1>]},{"name":"Ywax","managees":[<employee#2>,<employee#3>,<employee#4>]},{"name":"Yvaibxx","managees":[]},{"name":"Efxsyvy","managees":[<employee#5>,<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>,<employee#12>,<employee#13>]},{"name":"Yvyzspzxqgh","managees":[<employee#14>,<employee#15>,<employee#16>]},{"name":"A","managees":[]},{"name":"Y","managees":[]},{"name":"Uuqcwieel","managees":[]},{"name":"Wklooytxl","managees":[]},{"name":"Bfxspneh","managees":[<employee#17>]},{"name":"Emhnm","managees":[]},{"name":"Xbnyuzi","managees":[]},{"name":"Cref","managees":[]},{"name":"Dcmnchmgp","managees":[<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>,<employee#24>,<employee#25>,<employee#26>]},{"name":"Lu","managees":[]},{"name":"Cxlwoec","managees":[]},{"name":"Btrue","managees":[<employee#27>,<employee#28>,<employee#29>,<employee#30>,<employee#31>,<employee#32>]},{"name":"Viat","managees":[]},{"name":"C","managees":[]},{"name":"R","managees":[<employee#33>]},{"name":"M","managees":[]},{"name":"Vqpmdrhxf","managees":[<employee#34>,<employee#35>,<employee#36>,<employee#37>,<employee#38>,<employee#39>]},{"name":"Mfcmtbmbh","managees":[]},{"name":"Cxadn","managees":[]},{"name":"Jbipqebt","managees":[]},{"name":"Weewdbpabw","managees":[]},{"name":"Cansrlg","managees":[]},{"name":"Ykatcncrz","managees":[]},{"name":"Nnrvbr","managees":[<employee#40>,<employee#41>]},{"name":"Ebyd","managees":[]},{"name":"Otqkaoozqj","managees":[]},{"name":"Xfind","managees":[<employee#42>,<employee#43>,<employee#44>,<employee#45>,<employee#46>,<employee#47>,<employee#48>,<employee#49>,<employee#50>]},{"name":"Uq","managees":[]},{"name":"Bq","managees":[]},{"name":"Cewt","managees":[]},{"name":"Dzb","managees":[]},{"name":"Ymgbw","managees":[]},{"name":"Ko","managees":[]},{"name":"Nfalse","managees":[]},{"name":"Creduce","managees":[]},{"name":"Worzs","managees":[]},{"name":"Mvjd","managees":[]},{"name":"Expoyrjbeb","managees":[]},{"name":"Zdnrxabley","managees":[]},{"name":"Aprototype","managees":[]},{"name":"Gcwyx","managees":[]},{"name":"Ewye","managees":[]},{"name":"Ayqr","managees":[]},{"name":"Wrmctwc","managees":[]},{"name":"E","managees":[]},{"name":"Jwkbiam","managees":[]}]}
// • {"employee":[{"name":"V","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>]},{"name":"Y","managees":[<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>]},{"name":"Abeqbdbcc","managees":[<employee#12>,<employee#13>,<employee#14>,<employee#15>,<employee#16>]},{"name":"Xdsdiahap","managees":[]},{"name":"Ecdvb","managees":[]},{"name":"Fmfljlu","managees":[<employee#17>,<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>,<employee#24>]},{"name":"Vcyxd","managees":[]},{"name":"Ezab","managees":[<employee#25>,<employee#26>,<employee#27>,<employee#28>,<employee#29>,<employee#30>,<employee#31>]},{"name":"Zyayayaya","managees":[<employee#32>,<employee#33>,<employee#34>,<employee#35>,<employee#36>]},{"name":"Ztrue","managees":[<employee#37>,<employee#38>,<employee#39>,<employee#40>,<employee#41>]},{"name":"E","managees":[<employee#42>,<employee#43>,<employee#44>]},{"name":"Dprototype","managees":[]},{"name":"Fvyacwnk","managees":[<employee#45>,<employee#46>]},{"name":"Dqrc","managees":[]},{"name":"D","managees":[<employee#47>,<employee#48>,<employee#49>]},{"name":"Earots","managees":[<employee#50>,<employee#51>,<employee#52>,<employee#53>,<employee#54>]},{"name":"Wnxn","managees":[<employee#55>,<employee#56>,<employee#57>]},{"name":"Kn","managees":[<employee#58>]},{"name":"Zsfsbzhgvu","managees":[<employee#59>,<employee#60>]},{"name":"Pnac","managees":[]},{"name":"Ceem","managees":[]},{"name":"Zzzneddr","managees":[]},{"name":"Wjkssh","managees":[]},{"name":"Kstukd","managees":[]},{"name":"Hdb","managees":[]},{"name":"Qyrrigcqe","managees":[]},{"name":"Ekixqbsjvlp","managees":[]},{"name":"Edwecfdwp","managees":[]},{"name":"Gvy","managees":[]},{"name":"Cejxyzkyi","managees":[]},{"name":"Cp","managees":[]},{"name":"Ekwrdf","managees":[]},{"name":"Vmcuvkpg","managees":[<employee#61>,<employee#62>,<employee#63>]},{"name":"Wfalse","managees":[]},{"name":"Lgk","managees":[]},{"name":"Mvtwayejp","managees":[]},{"name":"Ansdeqvj","managees":[]},{"name":"Zxurmpc","managees":[]},{"name":"Agi","managees":[]},{"name":"Vrgqyaoek","managees":[]},{"name":"Zjnxcjb","managees":[<employee#64>,<employee#65>]},{"name":"Xviiixxvh","managees":[]},{"name":"Decbc","managees":[]},{"name":"Qbdab","managees":[]},{"name":"Ccq","managees":[]},{"name":"Vlvqphmydh","managees":[]},{"name":"Xheu","managees":[]},{"name":"F","managees":[]},{"name":"Zxbcahyaec","managees":[<employee#66>,<employee#67>,<employee#68>,<employee#69>,<employee#70>,<employee#71>,<employee#72>,<employee#73>,<employee#74>]},{"name":"Ce","managees":[]},{"name":"Calqmtwgz","managees":[]},{"name":"Acmw","managees":[]},{"name":"Xpa","managees":[]},{"name":"J","managees":[]},{"name":"Wij","managees":[]},{"name":"Awe","managees":[]},{"name":"Mlzvarwk","managees":[]},{"name":"Tr","managees":[<employee#75>]},{"name":"Sad","managees":[]},{"name":"Acjyd","managees":[]},{"name":"Dpx","managees":[]},{"name":"Whjdsutzq","managees":[]},{"name":"Duhi","managees":[]},{"name":"Byunr","managees":[]},{"name":"Dahiwhshrpi","managees":[<employee#76>,<employee#77>,<employee#78>,<employee#79>,<employee#80>,<employee#81>,<employee#82>,<employee#83>]},{"name":"Iu","managees":[]},{"name":"Gnjxnrdy","managees":[]},{"name":"Ovoid","managees":[]},{"name":"Wex","managees":[]},{"name":"Gxflnbye","managees":[<employee#84>,<employee#85>,<employee#86>,<employee#87>,<employee#88>,<employee#89>,<employee#90>]},{"name":"Bivbkbppze","managees":[]},{"name":"Tmtrbh","managees":[]},{"name":"H","managees":[]},{"name":"Exwatfe","managees":[]},{"name":"Yywqtdg","managees":[]},{"name":"Dljhfdvklc","managees":[]},{"name":"Vwarecmek","managees":[]},{"name":"Fbycceedx","managees":[]},{"name":"Xle","managees":[]},{"name":"Bpngt","managees":[]},{"name":"Zsvoavzgevx","managees":[]},{"name":"Tdjzcvg","managees":[]},{"name":"Dwyecbctac","managees":[]},{"name":"Ajvmrcyxcxh","managees":[]},{"name":"Deexvmczfxv","managees":[]},{"name":"Qc","managees":[]},{"name":"Ipjtl","managees":[]},{"name":"Aprototype","managees":[]},{"name":"Fush","managees":[]},{"name":"Amzw","managees":[]},{"name":"Bzdeeda","managees":[]}]}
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
// • {"node":[{"left":<node#1>,"right":<node#2>},{"left":<node#3>,"right":undefined},{"left":undefined,"right":undefined},{"left":<node#4>,"right":undefined},{"left":undefined,"right":undefined}]}
// • {"node":[{"left":<node#1>,"right":undefined},{"left":<node#2>,"right":undefined},{"left":undefined,"right":undefined}]}
// • {"node":[{"left":<node#1>,"right":<node#2>},{"left":<node#3>,"right":<node#4>},{"left":<node#5>,"right":undefined},{"left":<node#6>,"right":<node#7>},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined}]}
// • {"node":[{"left":<node#1>,"right":<node#2>},{"left":undefined,"right":<node#3>},{"left":<node#4>,"right":<node#5>},{"left":undefined,"right":<node#6>},{"left":<node#7>,"right":<node#8>},{"left":undefined,"right":<node#9>},{"left":undefined,"right":<node#10>},{"left":undefined,"right":<node#11>},{"left":undefined,"right":undefined},{"left":<node#12>,"right":<node#13>},{"left":undefined,"right":<node#14>},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined}]}
// • {"node":[{"left":<node#1>,"right":undefined},{"left":<node#2>,"right":<node#3>},{"left":<node#4>,"right":<node#5>},{"left":<node#6>,"right":undefined},{"left":undefined,"right":<node#7>},{"left":<node#8>,"right":undefined},{"left":undefined,"right":undefined},{"left":undefined,"right":undefined},{"left":<node#9>,"right":undefined},{"left":undefined,"right":undefined}]}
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
// • {"user":[{"name":"Ds","profile":<profile#0>}],"profile":[{"id":"00000010-8be4-3075-bfff-fffdffffffe7","pictureUrl":"http://o5.nkr/"}]}
// • {"user":[{"name":"B","profile":<profile#0>}],"profile":[{"id":"ffffffe4-0017-1000-9179-6dbf0000000f","pictureUrl":"https://di.qlf.la/"}]}
// • {"user":[{"name":"Y","profile":<profile#0>}],"profile":[{"id":"fffffffa-8263-1a2e-8d94-3b2139c88b72","pictureUrl":"http://px.hmd.yl/"}]}
// • {"user":[{"name":"D","profile":<profile#0>}],"profile":[{"id":"00000004-000b-1000-bfff-fff6fffffff7","pictureUrl":"https://6p.vz"}]}
// • {"user":[{"name":"Ax","profile":<profile#0>}],"profile":[{"id":"ffffffef-fffc-8fff-8000-001400000003","pictureUrl":"http://fd.sgd"}]}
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
// • {"employee":[{"name":"Atssipmorso","team":<team#0>},{"name":"Xped","team":<team#0>},{"name":"Vx","team":<team#1>},{"name":"Xao","team":<team#1>}],"team":[{"name":"B","members":[<employee#0>,<employee#1>]},{"name":"Ych","members":[<employee#2>,<employee#3>]}]}
// • {"employee":[{"name":"Zv","team":<team#0>},{"name":"Wrdx","team":<team#0>},{"name":"Jegad","team":<team#0>},{"name":"Cvbowl","team":<team#1>},{"name":"Cvcbkqz","team":<team#1>},{"name":"Xaqabccki","team":<team#0>},{"name":"Cbvl","team":<team#2>}],"team":[{"name":"Wxeyokwtmqy","members":[<employee#0>,<employee#1>,<employee#2>,<employee#5>]},{"name":"Xzyyjvhfoy","members":[<employee#3>,<employee#4>]},{"name":"Dbind","members":[<employee#6>]}]}
// • {"employee":[{"name":"Jlnulz","team":<team#0>}],"team":[{"name":"Ybexnvcbpbf","members":[<employee#0>]}]}
// • {"employee":[{"name":"Ryibtm","team":<team#0>},{"name":"Murory","team":<team#0>},{"name":"Rcgxlt","team":<team#0>},{"name":"Tpa","team":<team#0>},{"name":"Bpreruew","team":<team#1>},{"name":"Xou","team":<team#1>},{"name":"Ycbcxbn","team":<team#1>}],"team":[{"name":"Gnull","members":[<employee#0>,<employee#1>,<employee#2>,<employee#3>]},{"name":"Dnygefcrziv","members":[<employee#4>,<employee#5>,<employee#6>]}]}
// • {"employee":[{"name":"Zef","team":<team#0>},{"name":"Vcdqvcvwd","team":<team#1>},{"name":"Yxw","team":<team#0>},{"name":"Zibv","team":<team#1>},{"name":"Xycdcy","team":<team#0>},{"name":"Zaagh","team":<team#1>},{"name":"Xe","team":<team#1>},{"name":"Kse","team":<team#2>}],"team":[{"name":"Sqabeuz","members":[<employee#0>,<employee#2>,<employee#4>]},{"name":"Dsb","members":[<employee#1>,<employee#3>,<employee#5>,<employee#6>]},{"name":"Zfqda","members":[<employee#7>]}]}
// • …
```

Resources: [API reference](/docs/api/functions/entityGraph).  
Available since 4.5.0.
