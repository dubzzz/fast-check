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
// • {__proto__:null,"left":302050896,"right":758109468}
// • {__proto__:null,"left":{"left":21,"right":65536},"right":0}
// • 4363671
// • 17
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
// • {__proto__:null,"value":1661105133,"left":{__proto__:null,"value":23,"left":null,"right":null},"right":{__proto__:null,"value":2096527253,"left":null,"right":null}}
// • {__proto__:null,"value":32,"left":null,"right":{"value":1,"left":null,"right":null}}
// • {__proto__:null,"value":1227733267,"left":{"value":21,"left":null,"right":null},"right":{__proto__:null,"value":170345462,"left":null,"right":null}}
// • {"value":248505445,"left":{"value":0,"left":null,"right":null},"right":{"value":12,"left":null,"right":null}}
// • {"value":65536,"left":null,"right":{"value":2147483647,"left":null,"right":null}}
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
// • {"value":1146194220,"left":{__proto__:null,"value":1984446806,"left":null,"right":null},"right":null}
// • {__proto__:null,"value":17,"left":{"value":256,"left":null,"right":null},"right":{__proto__:null,"value":2147483647,"left":null,"right":null}}
// • {"value":1578654537,"left":null,"right":{__proto__:null,"value":14,"left":null,"right":null}}
// • {"value":21,"left":{__proto__:null,"value":1081419987,"left":null,"right":null},"right":{__proto__:null,"value":104175133,"left":null,"right":null}}
// • {"value":977307527,"left":{__proto__:null,"value":1,"left":null,"right":null},"right":{"value":1,"left":null,"right":null}}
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
// • {__proto__:null,"value":1605961591,"left":{"value":19,"left":null,"right":{__proto__:null,"value":587999045,"left":null,"right":null}},"right":{__proto__:null,"value":950824189,"left":{__proto__:null,"value":882438427,"left":null,"right":null},"right":null}}
// • {__proto__:null,"value":16,"left":{__proto__:null,"value":11,"left":null,"right":{__proto__:null,"value":1703502197,"left":null,"right":null}},"right":{"value":16,"left":{"value":377,"left":null,"right":null},"right":null}}
// • {__proto__:null,"value":16777217,"left":null,"right":null}
// • {__proto__:null,"value":0,"left":{__proto__:null,"value":1670885520,"left":null,"right":{"value":0,"left":null,"right":null}},"right":{"value":26,"left":{"value":20,"left":null,"right":null},"right":null}}
// • {__proto__:null,"value":14,"left":null,"right":{__proto__:null,"value":1001840875,"left":{__proto__:null,"value":0,"left":null,"right":null},"right":null}}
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
// • {"left":{__proto__:null,"left":1313545969,"right":2147483647},"right":{__proto__:null,"left":15,"right":696909025}}
// • {__proto__:null,"left":{"left":1649354957,"right":1977943396},"right":{"left":6,"right":5}}
// • {"left":{__proto__:null,"left":2147483647,"right":18},"right":{__proto__:null,"left":1,"right":0}}
// • {"left":{__proto__:null,"left":100000,"right":8},"right":{"left":1541969814,"right":1645153719}}
// • {__proto__:null,"left":{__proto__:null,"left":749002681,"right":2069272340},"right":{__proto__:null,"left":1219631934,"right":1584346024}}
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
// • 5 to 9 items....43.83%
// • 10 to 49 items..39.08%
// • 1 to 4 items....17.09%
// For size = "small":
// • 10 to 49 items..86.77%
// • 5 to 9 items.....4.96%
// • 1 to 4 items.....4.34%
// • 50 to 99 items...3.93%
// For size = "medium":
// • 100 to 499 items..83.07%
// • 50 to 99 items....10.33%
// • 1 to 4 items.......3.77%
// • 10 to 49 items.....2.67%
// • 5 to 9 items.......0.12%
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
// • 1 to 4 items....64.05%
// • 5 to 9 items....22.20%
// • 10 to 49 items..13.75%
// For size = "medium":
// • 1 to 4 items......51.50%
// • 50 to 99 items....25.08%
// • 10 to 49 items....19.41%
// • 100 to 499 items...3.87%
// • 5 to 9 items.......0.12%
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
// • 2
// • {"left":{"left":32769,"right":1440057402},"right":{"left":1026287940,"right":135938859}}
// • 1406616964
// • {__proto__:null,"left":12,"right":15}
// • {"left":633508526,"right":{__proto__:null,"left":592461318,"right":2}}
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
// • {"node":[{"id":"V","linkTo":[<node#0>,<node#1>,<node#2>,<node#3>,<node#4>,<node#5>]},{"id":"Yvdeame","linkTo":[]},{"id":"Vzjwi","linkTo":[]},{"id":"A","linkTo":[]},{"id":"Ncgefkfr","linkTo":[<node#6>,<node#0>,<node#1>,<node#3>]},{"id":"Zyxhsoc","linkTo":[]},{"id":"Vnb","linkTo":[]}]}
// • {"node":[{"id":"H","linkTo":[]}]}
// • {"node":[{"id":"W","linkTo":[<node#1>,<node#0>,<node#2>,<node#3>,<node#4>]},{"id":"Ename","linkTo":[<node#2>]},{"id":"Ctqjfo","linkTo":[]},{"id":"Zoxmih","linkTo":[]},{"id":"Dknex","linkTo":[<node#4>,<node#2>,<node#3>,<node#1>,<node#0>,<node#5>,<node#6>]},{"id":"Ckt","linkTo":[]},{"id":"Zwcdr","linkTo":[]}]}
// • {"node":[{"id":"Zztnlgk","linkTo":[<node#0>,<node#1>,<node#2>,<node#3>,<node#4>,<node#5>,<node#6>,<node#7>,<node#8>,<node#9>]},{"id":"Z","linkTo":[<node#1>,<node#0>,<node#8>,<node#10>,<node#3>,<node#6>]},{"id":"E","linkTo":[<node#2>,<node#10>]},{"id":"Arwdlxbowk","linkTo":[<node#7>]},{"id":"Kvxq","linkTo":[]},{"id":"Sapply","linkTo":[<node#4>,<node#5>]},{"id":"Cwsnmyc","linkTo":[<node#9>,<node#11>,<node#10>,<node#4>]},{"id":"Baw","linkTo":[<node#4>,<node#3>,<node#11>,<node#2>,<node#0>,<node#12>,<node#9>,<node#10>]},{"id":"Jaz","linkTo":[<node#0>,<node#1>,<node#11>]},{"id":"Hpptyzpa","linkTo":[<node#8>,<node#4>]},{"id":"Dtdhcis","linkTo":[]},{"id":"Zcho","linkTo":[]},{"id":"Ew","linkTo":[<node#13>,<node#2>]},{"id":"Bfca","linkTo":[]}]}
// • {"node":[{"id":"Qkth","linkTo":[]}]}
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
// • {"employee":[{"name":"Tk","team":<team#0>},{"name":"Vlzmrafde","team":<team#1>},{"name":"Diis","team":<team#1>},{"name":"Nlcidekvz","team":<team#2>}],"team":[{"name":"Ta"},{"name":"Yi"},{"name":"Jqcylsj"}]}
// • {"employee":[{"name":"Vju","team":<team#0>}],"team":[{"name":"Rfkbxapnfb"}]}
// • {"employee":[{"name":"Hcvzvs","team":<team#0>},{"name":"Xy","team":<team#0>}],"team":[{"name":"Em"}]}
// • {"employee":[{"name":"Agtyrmeezy","team":<team#0>}],"team":[{"name":"Eqmwxgmvji"}]}
// • {"employee":[{"name":"Hq","team":<team#0>},{"name":"Buohmjofd","team":<team#0>},{"name":"Bxri","team":<team#1>}],"team":[{"name":"Viztox"},{"name":"D"}]}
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
// • {"employee":[{"name":"Wvnzke","manager":<employee#1>},{"name":"Blqs","manager":<employee#3>},{"name":"Wxflgwjt","manager":<employee#7>},{"name":"Omfde","manager":<employee#5>},{"name":"Jhj","manager":undefined},{"name":"Qokrk","manager":<employee#7>},{"name":"Znupo","manager":<employee#8>},{"name":"Dsl","manager":<employee#9>},{"name":"Urcqysit","manager":<employee#10>},{"name":"Hub","manager":undefined},{"name":"Doa","manager":undefined}]}
// • {"employee":[{"name":"Tba","manager":undefined},{"name":"Cdquvj","manager":<employee#2>},{"name":"X","manager":<employee#3>},{"name":"B","manager":<employee#4>},{"name":"Cuyj","manager":<employee#5>},{"name":"Kcaller","manager":undefined}]}
// • {"employee":[{"name":"Vddu","manager":<employee#2>},{"name":"Ew","manager":<employee#2>},{"name":"Sgyr","manager":<employee#3>},{"name":"Iounp","manager":<employee#5>},{"name":"Zrjaoava","manager":<employee#6>},{"name":"Awhlpliuwxw","manager":<employee#7>},{"name":"Jn","manager":<employee#7>},{"name":"Tqsi","manager":<employee#8>},{"name":"E","manager":undefined}]}
// • {"employee":[{"name":"Za","manager":<employee#1>},{"name":"Eprot","manager":<employee#2>},{"name":"Le","manager":<employee#3>},{"name":"Ikiesjqczlu","manager":<employee#4>},{"name":"Ylengthca","manager":undefined}]}
// • {"employee":[{"name":"I","manager":<employee#9>},{"name":"Y","manager":<employee#3>},{"name":"Lkdzameyek","manager":<employee#9>},{"name":"Wutswbliio","manager":<employee#5>},{"name":"R","manager":<employee#8>},{"name":"Ahbcdt","manager":undefined},{"name":"Capply","manager":undefined},{"name":"Ear","manager":<employee#9>},{"name":"Bcilzvb","manager":<employee#9>},{"name":"Eref","manager":<employee#10>},{"name":"E","manager":<employee#11>},{"name":"Cd","manager":undefined}]}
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
// • {"employee":[{"name":"Vsfrzssrky","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>]},{"name":"J","managees":[<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>]},{"name":"E","managees":[<employee#12>,<employee#13>,<employee#14>]},{"name":"H","managees":[<employee#15>,<employee#16>,<employee#17>]},{"name":"Z","managees":[]},{"name":"D","managees":[<employee#18>,<employee#19>,<employee#20>]},{"name":"Zaalengthyn","managees":[<employee#21>,<employee#22>,<employee#23>,<employee#24>]},{"name":"Neece","managees":[]},{"name":"Uu","managees":[]},{"name":"Aapplyok","managees":[]},{"name":"Capezzcvpea","managees":[]},{"name":"Esuimccmhs","managees":[]},{"name":"A","managees":[<employee#25>,<employee#26>]},{"name":"Ccmdvanauuc","managees":[<employee#27>,<employee#28>,<employee#29>,<employee#30>]},{"name":"Mwwlpxoaocb","managees":[]},{"name":"Vex","managees":[<employee#31>]},{"name":"Hw","managees":[]},{"name":"Hnbobst","managees":[]},{"name":"Ewn","managees":[<employee#32>,<employee#33>,<employee#34>]},{"name":"Zacrvd","managees":[]},{"name":"Zyzomnwoc","managees":[<employee#35>,<employee#36>,<employee#37>,<employee#38>,<employee#39>]},{"name":"Nhh","managees":[]},{"name":"Pnqwnk","managees":[<employee#40>]},{"name":"Xx","managees":[]},{"name":"Xicom","managees":[<employee#41>,<employee#42>,<employee#43>,<employee#44>]},{"name":"Attiylxg","managees":[]},{"name":"Yexo","managees":[<employee#45>,<employee#46>,<employee#47>]},{"name":"Xzw","managees":[]},{"name":"Nmlkpk","managees":[<employee#48>,<employee#49>,<employee#50>,<employee#51>,<employee#52>,<employee#53>,<employee#54>,<employee#55>]},{"name":"Mpwtab","managees":[]},{"name":"Bc","managees":[]},{"name":"Ppeyktg","managees":[]},{"name":"Lxbpip","managees":[]},{"name":"Xm","managees":[]},{"name":"W","managees":[]},{"name":"Zidhgm","managees":[]},{"name":"Ejkkbtjno","managees":[]},{"name":"B","managees":[<employee#56>,<employee#57>,<employee#58>,<employee#59>,<employee#60>,<employee#61>,<employee#62>,<employee#63>]},{"name":"Ecx","managees":[]},{"name":"Jsswwxewvls","managees":[]},{"name":"Wbbmsje","managees":[]},{"name":"Kdj","managees":[]},{"name":"Vkkjvh","managees":[<employee#64>,<employee#65>]},{"name":"Bruksfp","managees":[<employee#66>,<employee#67>]},{"name":"Tfbzub","managees":[]},{"name":"Bd","managees":[<employee#68>,<employee#69>,<employee#70>,<employee#71>,<employee#72>,<employee#73>,<employee#74>,<employee#75>,<employee#76>,<employee#77>]},{"name":"Cbb","managees":[]},{"name":"Dpxt","managees":[<employee#78>,<employee#79>,<employee#80>,<employee#81>,<employee#82>]},{"name":"Apa","managees":[<employee#83>,<employee#84>,<employee#85>,<employee#86>,<employee#87>,<employee#88>,<employee#89>,<employee#90>,<employee#91>,<employee#92>]},{"name":"Fqzdrgagyny","managees":[]},{"name":"Nwn","managees":[]},{"name":"Xn","managees":[]},{"name":"Yvzpqzszfxj","managees":[]},{"name":"Eap","managees":[]},{"name":"P","managees":[]},{"name":"Dvar","managees":[]},{"name":"Ypncj","managees":[]},{"name":"Despjxgio","managees":[<employee#93>,<employee#94>,<employee#95>]},{"name":"Efmcg","managees":[]},{"name":"C","managees":[]},{"name":"Jyetzjdad","managees":[]},{"name":"Nymidhga","managees":[]},{"name":"Acb","managees":[]},{"name":"Cxifqayvn","managees":[]},{"name":"Cbindpargum","managees":[]},{"name":"Dy","managees":[<employee#96>]},{"name":"Wb","managees":[]},{"name":"Gnm","managees":[]},{"name":"Fi","managees":[<employee#97>,<employee#98>,<employee#99>,<employee#100>,<employee#101>,<employee#102>,<employee#103>,<employee#104>]},{"name":"Wapply","managees":[]},{"name":"Wfoutmhtctn","managees":[]},{"name":"Hqktinqvs","managees":[]},{"name":"Ktnfdgf","managees":[]},{"name":"Dw","managees":[]},{"name":"Tref","managees":[]},{"name":"Alepgrs","managees":[]},{"name":"Bqoycpob","managees":[]},{"name":"Xoe","managees":[<employee#105>,<employee#106>,<employee#107>,<employee#108>,<employee#109>,<employee#110>]},{"name":"Xqyy","managees":[<employee#111>,<employee#112>,<employee#113>,<employee#114>,<employee#115>]},{"name":"Foae","managees":[]},{"name":"Bq","managees":[]},{"name":"Aeye","managees":[]},{"name":"Vaaeogpbp","managees":[]},{"name":"Caer","managees":[]},{"name":"Epr","managees":[<employee#116>,<employee#117>,<employee#118>,<employee#119>,<employee#120>]},{"name":"Vcaller","managees":[]},{"name":"Blgr","managees":[]},{"name":"Bdbdlbhfbdx","managees":[]},{"name":"Aeaz","managees":[]},{"name":"Tnsrkd","managees":[]},{"name":"Wa","managees":[]},{"name":"M","managees":[]},{"name":"Gcw","managees":[]},{"name":"Iref","managees":[]},{"name":"Bfxy","managees":[]},{"name":"Dywbx","managees":[]},{"name":"Bpaln","managees":[<employee#121>,<employee#122>,<employee#123>,<employee#124>,<employee#125>,<employee#126>,<employee#127>]},{"name":"Adhle","managees":[]},{"name":"Yz","managees":[]},{"name":"Dxwm","managees":[]},{"name":"Vkhbqxl","managees":[]},{"name":"Awtwlfkpq","managees":[]},{"name":"Vbvzgb","managees":[]},{"name":"Aa","managees":[]},{"name":"Afqkkkb","managees":[]},{"name":"N","managees":[]},{"name":"Imzowujy","managees":[]},{"name":"Ya","managees":[]},{"name":"Okey","managees":[]},{"name":"Ewrkrccv","managees":[]},{"name":"Eia","managees":[]},{"name":"Llcjp","managees":[]},{"name":"Na","managees":[]},{"name":"Yi","managees":[]},{"name":"Rn","managees":[]},{"name":"Jozqweyh","managees":[]},{"name":"Oldyvt","managees":[]},{"name":"Azrcciuj","managees":[]},{"name":"Czvx","managees":[]},{"name":"Xzx","managees":[]},{"name":"Yxdkuyitd","managees":[]},{"name":"Cuchmt","managees":[]},{"name":"Wwhwyl","managees":[]},{"name":"Tccg","managees":[]},{"name":"Bam","managees":[]},{"name":"F","managees":[]},{"name":"Xaxzujmxvn","managees":[]},{"name":"Xyi","managees":[]}]}
// • {"employee":[{"name":"E","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>,<employee#6>,<employee#7>,<employee#8>]},{"name":"Peuymdd","managees":[<employee#9>,<employee#10>,<employee#11>,<employee#12>,<employee#13>,<employee#14>,<employee#15>]},{"name":"Dynpzhvww","managees":[<employee#16>,<employee#17>,<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>]},{"name":"Za","managees":[]},{"name":"S","managees":[<employee#24>,<employee#25>,<employee#26>]},{"name":"Mb","managees":[<employee#27>,<employee#28>,<employee#29>]},{"name":"Cajgxuvwg","managees":[<employee#30>,<employee#31>,<employee#32>,<employee#33>,<employee#34>]},{"name":"Uu","managees":[<employee#35>,<employee#36>,<employee#37>,<employee#38>]},{"name":"Tz","managees":[<employee#39>,<employee#40>,<employee#41>,<employee#42>,<employee#43>]},{"name":"Efzevshne","managees":[]},{"name":"Zygxezd","managees":[<employee#44>,<employee#45>,<employee#46>]},{"name":"Bp","managees":[]},{"name":"Tqbnwbv","managees":[<employee#47>,<employee#48>]},{"name":"Gyqxdx","managees":[<employee#49>,<employee#50>,<employee#51>,<employee#52>,<employee#53>,<employee#54>]},{"name":"Cda","managees":[<employee#55>,<employee#56>]},{"name":"Ohdioyve","managees":[]},{"name":"Dkey","managees":[]},{"name":"Dydcabcwcw","managees":[<employee#57>,<employee#58>,<employee#59>,<employee#60>,<employee#61>,<employee#62>,<employee#63>,<employee#64>,<employee#65>]},{"name":"Zvd","managees":[]},{"name":"Qeohy","managees":[]},{"name":"Wle","managees":[<employee#66>,<employee#67>,<employee#68>]},{"name":"Ot","managees":[]},{"name":"Apau","managees":[<employee#69>,<employee#70>,<employee#71>]},{"name":"Abfb","managees":[]},{"name":"Ateckzwusjb","managees":[]},{"name":"Aax","managees":[<employee#72>,<employee#73>]},{"name":"Tcsnjm","managees":[]},{"name":"Qacxiu","managees":[]},{"name":"Yzmyrrc","managees":[]},{"name":"Oname","managees":[]},{"name":"Onam","managees":[]},{"name":"Ur","managees":[<employee#74>,<employee#75>,<employee#76>,<employee#77>]},{"name":"Rvlkaem","managees":[]},{"name":"Lpeovseaae","managees":[]},{"name":"Ymjfmosekif","managees":[]},{"name":"Jzabucxavk","managees":[]},{"name":"Mpe","managees":[<employee#78>,<employee#79>,<employee#80>,<employee#81>,<employee#82>,<employee#83>,<employee#84>,<employee#85>,<employee#86>]},{"name":"Dzzmg","managees":[]},{"name":"Dciuy","managees":[]},{"name":"Qn","managees":[]},{"name":"Bd","managees":[<employee#87>,<employee#88>,<employee#89>,<employee#90>,<employee#91>,<employee#92>,<employee#93>]},{"name":"Bqupug","managees":[<employee#94>,<employee#95>]},{"name":"Kjjnjolevt","managees":[<employee#96>,<employee#97>,<employee#98>]},{"name":"Abmiwavf","managees":[]},{"name":"Bjq","managees":[]},{"name":"Pfkukc","managees":[]},{"name":"Zoa","managees":[]},{"name":"Jrkdqu","managees":[]},{"name":"Qapply","managees":[<employee#99>]},{"name":"Cyqxvnwhgi","managees":[]},{"name":"Nbd","managees":[]},{"name":"Nanqxohsfc","managees":[<employee#100>,<employee#101>,<employee#102>,<employee#103>,<employee#104>,<employee#105>,<employee#106>,<employee#107>,<employee#108>]},{"name":"Beza","managees":[<employee#109>,<employee#110>,<employee#111>]},{"name":"Pydxhsgt","managees":[]},{"name":"Dbk","managees":[]},{"name":"Whkts","managees":[<employee#112>]},{"name":"Drngrqnlheb","managees":[]},{"name":"Ebqe","managees":[]},{"name":"A","managees":[]},{"name":"Cmdkkahpwu","managees":[<employee#113>,<employee#114>]},{"name":"N","managees":[]},{"name":"Utzqzddiwaf","managees":[<employee#115>,<employee#116>,<employee#117>,<employee#118>,<employee#119>,<employee#120>,<employee#121>,<employee#122>,<employee#123>,<employee#124>]},{"name":"Zfbnvfdzecv","managees":[<employee#125>,<employee#126>,<employee#127>,<employee#128>,<employee#129>,<employee#130>]},{"name":"Erg","managees":[]},{"name":"Ynam","managees":[]},{"name":"U","managees":[<employee#131>,<employee#132>,<employee#133>,<employee#134>]},{"name":"Dsntpa","managees":[]},{"name":"Qajenfgqmnq","managees":[]},{"name":"Bv","managees":[<employee#135>,<employee#136>,<employee#137>,<employee#138>,<employee#139>,<employee#140>,<employee#141>,<employee#142>,<employee#143>,<employee#144>]},{"name":"Bkey","managees":[]},{"name":"Bcgavcky","managees":[]},{"name":"Bf","managees":[]},{"name":"Eatb","managees":[]},{"name":"Bel","managees":[]},{"name":"Wffseduy","managees":[]},{"name":"Eb","managees":[]},{"name":"Eca","managees":[]},{"name":"Bzeyre","managees":[]},{"name":"Dyp","managees":[]},{"name":"En","managees":[]},{"name":"Ewd","managees":[<employee#145>,<employee#146>,<employee#147>,<employee#148>]},{"name":"Kva","managees":[]},{"name":"Bvx","managees":[]},{"name":"V","managees":[]},{"name":"Tbsx","managees":[<employee#149>,<employee#150>,<employee#151>,<employee#152>,<employee#153>,<employee#154>,<employee#155>,<employee#156>,<employee#157>,<employee#158>]},{"name":"Dpfbdgrsq","managees":[]},{"name":"Dapc","managees":[]},{"name":"Jv","managees":[]},{"name":"Qdyb","managees":[<employee#159>]},{"name":"Njwnatgdir","managees":[<employee#160>,<employee#161>,<employee#162>]},{"name":"Pdqswicat","managees":[]},{"name":"Yba","managees":[]},{"name":"Ajtrlwrh","managees":[<employee#163>,<employee#164>]},{"name":"Nypvbike","managees":[<employee#165>]},{"name":"Ynzquhawro","managees":[]},{"name":"Buuxheb","managees":[]},{"name":"Airru","managees":[]},{"name":"Cem","managees":[]},{"name":"Ea","managees":[]},{"name":"Ba","managees":[<employee#166>,<employee#167>]},{"name":"Erxe","managees":[]},{"name":"Lnbua","managees":[]},{"name":"Cxx","managees":[]},{"name":"W","managees":[]},{"name":"Efctghvhk","managees":[]},{"name":"Frqe","managees":[]},{"name":"Pro","managees":[]},{"name":"Au","managees":[]},{"name":"Yawy","managees":[]},{"name":"Dr","managees":[]},{"name":"Kxlygkzpil","managees":[]},{"name":"Eozecal","managees":[]},{"name":"Jxvuodt","managees":[]},{"name":"Wkey","managees":[<employee#168>,<employee#169>,<employee#170>,<employee#171>,<employee#172>,<employee#173>,<employee#174>]},{"name":"Z","managees":[]},{"name":"Yuup","managees":[]},{"name":"Bfvhywmt","managees":[]},{"name":"Dazp","managees":[]},{"name":"Dc","managees":[]},{"name":"Chonstr","managees":[]},{"name":"Tobycby","managees":[]},{"name":"Iref","managees":[]},{"name":"Bjfmgnwex","managees":[]},{"name":"Cintntptgz","managees":[]},{"name":"Nxc","managees":[<employee#175>,<employee#176>,<employee#177>,<employee#178>,<employee#179>,<employee#180>,<employee#181>]},{"name":"Xdcalleha","managees":[]},{"name":"Sxckahylg","managees":[<employee#182>,<employee#183>,<employee#184>,<employee#185>,<employee#186>,<employee#187>]},{"name":"Dpb","managees":[]},{"name":"Vtron","managees":[]},{"name":"Zniinskix","managees":[]},{"name":"Q","managees":[]},{"name":"Io","managees":[]},{"name":"Zphdh","managees":[]},{"name":"Zyfc","managees":[]},{"name":"Ashwap","managees":[]},{"name":"Eutwnibxfwf","managees":[<employee#188>,<employee#189>,<employee#190>,<employee#191>,<employee#192>,<employee#193>,<employee#194>,<employee#195>,<employee#196>]},{"name":"Usrw","managees":[]},{"name":"Idhkc","managees":[]},{"name":"Zjxeljbj","managees":[]},{"name":"Yowmoaymw","managees":[]},{"name":"Xzddhhv","managees":[<employee#197>,<employee#198>,<employee#199>,<employee#200>,<employee#201>,<employee#202>]},{"name":"Cref","managees":[<employee#203>,<employee#204>,<employee#205>,<employee#206>,<employee#207>,<employee#208>,<employee#209>]},{"name":"Yiffpvjm","managees":[]},{"name":"Wdzddqfflm","managees":[]},{"name":"Tgiwfztl","managees":[<employee#210>]},{"name":"Vnlrjodr","managees":[]},{"name":"Kcun","managees":[]},{"name":"Aaxjgdqvaa","managees":[]},{"name":"Aprotpro","managees":[]},{"name":"Yt","managees":[]},{"name":"Ndx","managees":[]},{"name":"Ubsvkkcbwlv","managees":[]},{"name":"Oiklmwm","managees":[<employee#211>,<employee#212>,<employee#213>,<employee#214>]},{"name":"Egqhlnc","managees":[]},{"name":"Bjyblf","managees":[]},{"name":"Iwcinn","managees":[]},{"name":"Esjslsweo","managees":[]},{"name":"Ybbq","managees":[]},{"name":"X","managees":[]},{"name":"Ual","managees":[<employee#215>,<employee#216>,<employee#217>,<employee#218>]},{"name":"P","managees":[]},{"name":"Aoshzgkkdou","managees":[<employee#219>]},{"name":"Xapy","managees":[]},{"name":"Vy","managees":[]},{"name":"Xwjivjywhg","managees":[]},{"name":"Yccda","managees":[]},{"name":"Bcaller","managees":[]},{"name":"Ynjcvcnaxby","managees":[]},{"name":"Pc","managees":[]},{"name":"Eqqirj","managees":[]},{"name":"Zdcdvyxyvdw","managees":[]},{"name":"Aref","managees":[]},{"name":"Hlzil","managees":[<employee#220>,<employee#221>,<employee#222>]},{"name":"Daqcdyabfn","managees":[<employee#223>,<employee#224>]},{"name":"Pzzuw","managees":[<employee#225>,<employee#226>,<employee#227>,<employee#228>,<employee#229>]},{"name":"Dur","managees":[<employee#230>,<employee#231>,<employee#232>,<employee#233>,<employee#234>]},{"name":"Skey","managees":[]},{"name":"Dbgbyxcczzb","managees":[]},{"name":"Evz","managees":[]},{"name":"C","managees":[]},{"name":"Xmp","managees":[]},{"name":"Rl","managees":[<employee#235>,<employee#236>,<employee#237>,<employee#238>,<employee#239>,<employee#240>,<employee#241>,<employee#242>]},{"name":"Drnznwv","managees":[]},{"name":"Cfnxokalep","managees":[]},{"name":"Ajamn","managees":[]},{"name":"R","managees":[]},{"name":"Ename","managees":[]},{"name":"Gzo","managees":[]},{"name":"Cjzheucrf","managees":[]},{"name":"Pkuhyo","managees":[]},{"name":"H","managees":[]},{"name":"Waedyv","managees":[<employee#243>,<employee#244>,<employee#245>,<employee#246>,<employee#247>,<employee#248>,<employee#249>,<employee#250>,<employee#251>,<employee#252>]},{"name":"Byjwzp","managees":[]},{"name":"Mref","managees":[]},{"name":"Oag","managees":[]},{"name":"Zx","managees":[]},{"name":"Ebk","managees":[]},{"name":"Hwdqce","managees":[]},{"name":"Gv","managees":[]},{"name":"Mii","managees":[]},{"name":"Ccc","managees":[]},{"name":"Zdyes","managees":[<employee#253>,<employee#254>]},{"name":"Eddklxhd","managees":[]},{"name":"Zrexu","managees":[]},{"name":"Vnd","managees":[]},{"name":"Dakd","managees":[]},{"name":"Bg","managees":[]},{"name":"Zow","managees":[]},{"name":"Ihwmpcumft","managees":[]},{"name":"Bwosqj","managees":[]},{"name":"Oxijgdbfx","managees":[]},{"name":"Xy","managees":[]},{"name":"Daqvmjyvh","managees":[]},{"name":"Yk","managees":[]},{"name":"Urototwcons","managees":[]},{"name":"Ebrefyconst","managees":[<employee#255>,<employee#256>,<employee#257>,<employee#258>,<employee#259>,<employee#260>]},{"name":"Ayevqava","managees":[]},{"name":"Ks","managees":[]},{"name":"Mvzwohqije","managees":[]},{"name":"Tovly","managees":[]},{"name":"Apzspsmpk","managees":[<employee#261>,<employee#262>]},{"name":"Pkuguii","managees":[]},{"name":"Lreflengthp","managees":[]},{"name":"Mwol","managees":[]},{"name":"Cwicvo","managees":[]},{"name":"Ao","managees":[]},{"name":"O","managees":[]},{"name":"T","managees":[]},{"name":"Igww","managees":[]},{"name":"Xualaxw","managees":[]},{"name":"Ainxjwxshst","managees":[]},{"name":"Telzxdae","managees":[]},{"name":"Akbxzt","managees":[]},{"name":"Drdksbjg","managees":[]},{"name":"Ygpg","managees":[]},{"name":"Awbtmqvgkf","managees":[]},{"name":"Db","managees":[]},{"name":"Fafslsrgneg","managees":[<employee#263>,<employee#264>,<employee#265>,<employee#266>,<employee#267>,<employee#268>,<employee#269>,<employee#270>,<employee#271>]},{"name":"Rhcddv","managees":[]},{"name":"Ecumentvc","managees":[]},{"name":"Didadjd","managees":[]},{"name":"Cdyaab","managees":[]},{"name":"Caiqsgsdnl","managees":[]},{"name":"Beh","managees":[]},{"name":"Bzhf","managees":[]},{"name":"Bdp","managees":[]},{"name":"Ka","managees":[]},{"name":"Avmi","managees":[]},{"name":"Gea","managees":[]},{"name":"Fc","managees":[]},{"name":"Y","managees":[]},{"name":"Vdj","managees":[]},{"name":"Eedfluuos","managees":[]},{"name":"Vcwoaitj","managees":[]},{"name":"Hyd","managees":[]},{"name":"Kgirux","managees":[]},{"name":"Pokr","managees":[]},{"name":"Bbtpopucg","managees":[]},{"name":"Et","managees":[]},{"name":"B","managees":[]},{"name":"Bc","managees":[]},{"name":"Lzz","managees":[]},{"name":"Gqhg","managees":[]},{"name":"Yua","managees":[]},{"name":"Ziwh","managees":[]},{"name":"Gzecy","managees":[<employee#272>]},{"name":"Dref","managees":[]},{"name":"Yyvkkerrfgq","managees":[]},{"name":"Carguments","managees":[]},{"name":"Ztpnccs","managees":[]},{"name":"Prvctpz","managees":[]},{"name":"Wqjouqr","managees":[]},{"name":"Evvb","managees":[]}]}
// • {"employee":[{"name":"V","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>,<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>]},{"name":"Dcq","managees":[<employee#11>,<employee#12>,<employee#13>]},{"name":"Axmyngyrvgc","managees":[]},{"name":"Mqoh","managees":[<employee#14>,<employee#15>,<employee#16>,<employee#17>,<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>]},{"name":"Zo","managees":[<employee#24>,<employee#25>,<employee#26>,<employee#27>,<employee#28>,<employee#29>]},{"name":"D","managees":[<employee#30>]},{"name":"Xyad","managees":[<employee#31>,<employee#32>,<employee#33>]},{"name":"Ecly","managees":[<employee#34>]},{"name":"Ai","managees":[<employee#35>,<employee#36>]},{"name":"U","managees":[<employee#37>]},{"name":"Uzxiiuenm","managees":[]},{"name":"Ahgxu","managees":[]},{"name":"Akchxppf","managees":[]},{"name":"Dngfipiwjzs","managees":[<employee#38>,<employee#39>,<employee#40>,<employee#41>]},{"name":"Ustbiifljet","managees":[]},{"name":"Vfe","managees":[]},{"name":"P","managees":[]},{"name":"Bfhomgjhsp","managees":[]},{"name":"Dxnqbzgy","managees":[]},{"name":"Vvaz","managees":[<employee#42>]},{"name":"Drvuxxcc","managees":[<employee#43>,<employee#44>,<employee#45>,<employee#46>]},{"name":"Mqdaffiteml","managees":[<employee#47>,<employee#48>,<employee#49>,<employee#50>]},{"name":"Not","managees":[]},{"name":"Aar","managees":[]},{"name":"Zkey","managees":[]},{"name":"Lyaseywdejv","managees":[]},{"name":"Enlackjm","managees":[]},{"name":"Lwee","managees":[<employee#51>,<employee#52>]},{"name":"Z","managees":[<employee#53>,<employee#54>,<employee#55>,<employee#56>,<employee#57>]},{"name":"Ysjohmpxklk","managees":[]},{"name":"Bvf","managees":[]},{"name":"Zvrh","managees":[]},{"name":"Xwokkhfxetq","managees":[]},{"name":"Wkku","managees":[<employee#58>,<employee#59>,<employee#60>,<employee#61>,<employee#62>,<employee#63>]},{"name":"Whwetg","managees":[]},{"name":"Zzca","managees":[<employee#64>]},{"name":"Xcnh","managees":[]},{"name":"Xl","managees":[]},{"name":"Bde","managees":[]},{"name":"Bi","managees":[]},{"name":"Bmen","managees":[<employee#65>]},{"name":"Ccaller","managees":[]},{"name":"Hmttjqbkdx","managees":[]},{"name":"Zeilrm","managees":[<employee#66>,<employee#67>]},{"name":"Ytsa","managees":[]},{"name":"Nr","managees":[<employee#68>,<employee#69>]},{"name":"Lemkvxzsuq","managees":[]},{"name":"Andb","managees":[<employee#70>,<employee#71>,<employee#72>,<employee#73>,<employee#74>,<employee#75>]},{"name":"Wqm","managees":[<employee#76>,<employee#77>]},{"name":"Znettdq","managees":[]},{"name":"N","managees":[<employee#78>,<employee#79>,<employee#80>,<employee#81>,<employee#82>,<employee#83>]},{"name":"Ehsayxvio","managees":[]},{"name":"A","managees":[]},{"name":"Aapply","managees":[]},{"name":"B","managees":[]},{"name":"Bref","managees":[]},{"name":"Kpaxt","managees":[]},{"name":"Ayror","managees":[<employee#84>,<employee#85>,<employee#86>,<employee#87>,<employee#88>,<employee#89>,<employee#90>,<employee#91>,<employee#92>,<employee#93>]},{"name":"Eyu","managees":[]},{"name":"Mgna","managees":[]},{"name":"Xovxwfi","managees":[]},{"name":"Euca","managees":[]},{"name":"Mcal","managees":[]},{"name":"Ekqftsk","managees":[]},{"name":"Wstr","managees":[<employee#94>,<employee#95>,<employee#96>,<employee#97>,<employee#98>]},{"name":"Wjr","managees":[]},{"name":"Vyfl","managees":[]},{"name":"Ddlbincke","managees":[<employee#99>,<employee#100>,<employee#101>,<employee#102>,<employee#103>,<employee#104>,<employee#105>]},{"name":"Aowgc","managees":[]},{"name":"Rwlg","managees":[<employee#106>,<employee#107>,<employee#108>,<employee#109>,<employee#110>,<employee#111>,<employee#112>,<employee#113>]},{"name":"Ltjycarot","managees":[]},{"name":"O","managees":[]},{"name":"Duvs","managees":[<employee#114>,<employee#115>,<employee#116>]},{"name":"E","managees":[]},{"name":"W","managees":[]},{"name":"Acallertlen","managees":[]},{"name":"Qusdayujv","managees":[]},{"name":"Axxrbyspyxs","managees":[]},{"name":"Llyee","managees":[]},{"name":"Pvamdbbz","managees":[<employee#117>,<employee#118>,<employee#119>,<employee#120>,<employee#121>,<employee#122>,<employee#123>,<employee#124>,<employee#125>]},{"name":"Nlpukawih","managees":[<employee#126>,<employee#127>,<employee#128>,<employee#129>,<employee#130>]},{"name":"Gzj","managees":[<employee#131>,<employee#132>,<employee#133>,<employee#134>,<employee#135>,<employee#136>]},{"name":"Yjmpfto","managees":[]},{"name":"Wxzppjqg","managees":[]},{"name":"Bcjnzrxps","managees":[]},{"name":"Ccy","managees":[]},{"name":"Vizbgxezz","managees":[]},{"name":"Ulkxzrt","managees":[]},{"name":"T","managees":[]},{"name":"Dqhxg","managees":[]},{"name":"Kq","managees":[]},{"name":"Btonxarmavt","managees":[]},{"name":"Zucog","managees":[]},{"name":"Bqp","managees":[]},{"name":"Et","managees":[]},{"name":"Evr","managees":[]},{"name":"Eczl","managees":[]},{"name":"Zfldaobhrvo","managees":[<employee#137>,<employee#138>,<employee#139>]},{"name":"Xa","managees":[]},{"name":"Jvmyeba","managees":[]},{"name":"Csah","managees":[]},{"name":"Eib","managees":[]},{"name":"Bclv","managees":[]},{"name":"C","managees":[<employee#140>,<employee#141>]},{"name":"Ef","managees":[]},{"name":"Avu","managees":[]},{"name":"Avbihvmm","managees":[]},{"name":"Xcall","managees":[]},{"name":"Ofaerefw","managees":[]},{"name":"Varguments","managees":[<employee#142>,<employee#143>,<employee#144>]},{"name":"Orplscbyf","managees":[<employee#145>,<employee#146>,<employee#147>]},{"name":"Oxbp","managees":[]},{"name":"Pzepro","managees":[]},{"name":"It","managees":[]},{"name":"Xrdujjak","managees":[]},{"name":"El","managees":[]},{"name":"Etcyjyim","managees":[]},{"name":"Xsdkma","managees":[]},{"name":"Tkvhcj","managees":[]},{"name":"Axonxtja","managees":[]},{"name":"Dascqh","managees":[]},{"name":"Qolq","managees":[]},{"name":"Sxxwegfy","managees":[<employee#148>,<employee#149>,<employee#150>,<employee#151>,<employee#152>,<employee#153>,<employee#154>]},{"name":"Aec","managees":[]},{"name":"Ezxlhzynl","managees":[<employee#155>]},{"name":"Xnam","managees":[]},{"name":"Alzgitqnnn","managees":[]},{"name":"No","managees":[]},{"name":"Eomsac","managees":[<employee#156>,<employee#157>,<employee#158>,<employee#159>,<employee#160>]},{"name":"Bcal","managees":[]},{"name":"Yqtjmkkwnlv","managees":[]},{"name":"Excgzye","managees":[]},{"name":"L","managees":[]},{"name":"Aqxhfdx","managees":[]},{"name":"Xdeecrmqmbb","managees":[]},{"name":"Bd","managees":[]},{"name":"Jme","managees":[]},{"name":"Zkpgqsaz","managees":[]},{"name":"Xam","managees":[]},{"name":"Jcm","managees":[]},{"name":"Bh","managees":[]},{"name":"Y","managees":[<employee#161>]},{"name":"Aro","managees":[<employee#162>,<employee#163>,<employee#164>,<employee#165>,<employee#166>,<employee#167>,<employee#168>,<employee#169>,<employee#170>,<employee#171>]},{"name":"Xprototype","managees":[]},{"name":"Ct","managees":[]},{"name":"Tfa","managees":[]},{"name":"Xpsi","managees":[]},{"name":"Amvrzfz","managees":[]},{"name":"Aap","managees":[]},{"name":"Bznut","managees":[<employee#172>]},{"name":"Uwjyt","managees":[]},{"name":"Ddo","managees":[]},{"name":"Vhlwxbdxwar","managees":[]},{"name":"Dtdho","managees":[]},{"name":"Eyfzqqjoexa","managees":[]},{"name":"Kielwrbcd","managees":[]},{"name":"Dfvwhsbyii","managees":[]},{"name":"Wywxwozwvb","managees":[]},{"name":"Yseedgcfvr","managees":[]},{"name":"Lv","managees":[<employee#173>,<employee#174>,<employee#175>,<employee#176>,<employee#177>,<employee#178>,<employee#179>,<employee#180>,<employee#181>]},{"name":"Exgdcvl","managees":[<employee#182>,<employee#183>,<employee#184>,<employee#185>,<employee#186>]},{"name":"Znff","managees":[]},{"name":"Pswwz","managees":[]},{"name":"Ygxzx","managees":[]},{"name":"Dr","managees":[]},{"name":"Pppl","managees":[<employee#187>,<employee#188>,<employee#189>]},{"name":"Bab","managees":[]},{"name":"Gpdxjyjrlij","managees":[]},{"name":"Eekbxmsivxl","managees":[]},{"name":"Zs","managees":[]},{"name":"Fv","managees":[]},{"name":"Ydjqn","managees":[]},{"name":"Xapp","managees":[]},{"name":"Typqbvol","managees":[]},{"name":"Dejw","managees":[]},{"name":"Mrojvwm","managees":[]},{"name":"Dcarqwk","managees":[]},{"name":"Bvopacaq","managees":[]},{"name":"Wckccethmd","managees":[]},{"name":"Yd","managees":[]},{"name":"Dojuxwvwii","managees":[]},{"name":"Uzupwpk","managees":[]},{"name":"Wmeulenxlen","managees":[]},{"name":"Ynskeytotyp","managees":[]},{"name":"Xfywzakvwpm","managees":[]},{"name":"Dys","managees":[]},{"name":"Xzpw","managees":[]},{"name":"Ccikegtzkr","managees":[]},{"name":"S","managees":[]},{"name":"Whzaesrr","managees":[]}]}
// • {"employee":[{"name":"Cxd","managees":[<employee#1>]},{"name":"Bkwjq","managees":[<employee#2>,<employee#3>,<employee#4>]},{"name":"Xg","managees":[]},{"name":"Ch","managees":[<employee#5>,<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>,<employee#12>,<employee#13>]},{"name":"Bfuj","managees":[<employee#14>,<employee#15>,<employee#16>]},{"name":"Mfay","managees":[]},{"name":"Bzs","managees":[]},{"name":"X","managees":[]},{"name":"Qhz","managees":[]},{"name":"W","managees":[<employee#17>]},{"name":"Hlengthca","managees":[]},{"name":"Jref","managees":[]},{"name":"Qhlzl","managees":[]},{"name":"Ccanam","managees":[<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>,<employee#24>,<employee#25>,<employee#26>]},{"name":"Smfxs","managees":[]},{"name":"Bqg","managees":[]},{"name":"Zmhnm","managees":[<employee#27>,<employee#28>,<employee#29>,<employee#30>,<employee#31>,<employee#32>]},{"name":"Xflbuzi","managees":[]},{"name":"Ybh","managees":[]},{"name":"Na","managees":[<employee#33>]},{"name":"Pkpdnrtehlo","managees":[]},{"name":"Eayaeohbv","managees":[<employee#34>,<employee#35>,<employee#36>,<employee#37>,<employee#38>,<employee#39>]},{"name":"Iwzzbq","managees":[]},{"name":"Mlyzwcavd","managees":[]},{"name":"Cmshztqcb","managees":[]},{"name":"Grichxadnji","managees":[]},{"name":"Bh","managees":[]},{"name":"Bavs","managees":[]},{"name":"Cqgaxtp","managees":[<employee#40>,<employee#41>]},{"name":"V","managees":[]},{"name":"Bsr","managees":[]},{"name":"Gro","managees":[<employee#42>,<employee#43>,<employee#44>,<employee#45>,<employee#46>,<employee#47>,<employee#48>,<employee#49>,<employee#50>]},{"name":"Ehba","managees":[]},{"name":"Z","managees":[]},{"name":"Dnonrvbr","managees":[]},{"name":"Wref","managees":[]},{"name":"Vhhoptqka","managees":[]},{"name":"Oj","managees":[]},{"name":"Sj","managees":[]},{"name":"Vbi","managees":[]},{"name":"Varguments","managees":[]},{"name":"Ky","managees":[]},{"name":"Ccx","managees":[]},{"name":"Yref","managees":[]},{"name":"Hoz","managees":[]},{"name":"Emfkzxeb","managees":[]},{"name":"Hkybfqp","managees":[]},{"name":"Oih","managees":[]},{"name":"Bmcahuwqf","managees":[]},{"name":"Whad","managees":[]},{"name":"Yqnxetnat","managees":[]}]}
// • {"employee":[{"name":"Enu","managees":[<employee#1>,<employee#2>,<employee#3>,<employee#4>,<employee#5>]},{"name":"Xdd","managees":[<employee#6>,<employee#7>,<employee#8>,<employee#9>,<employee#10>,<employee#11>]},{"name":"Vcall","managees":[<employee#12>,<employee#13>,<employee#14>,<employee#15>,<employee#16>]},{"name":"Dcy","managees":[]},{"name":"Cbpsebphs","managees":[]},{"name":"Nxa","managees":[<employee#17>,<employee#18>,<employee#19>,<employee#20>,<employee#21>,<employee#22>,<employee#23>,<employee#24>]},{"name":"F","managees":[]},{"name":"Yfpvaln","managees":[<employee#25>,<employee#26>,<employee#27>,<employee#28>,<employee#29>,<employee#30>,<employee#31>]},{"name":"Ufljlul","managees":[<employee#32>,<employee#33>,<employee#34>,<employee#35>,<employee#36>]},{"name":"Nyxdgss","managees":[<employee#37>,<employee#38>,<employee#39>,<employee#40>,<employee#41>]},{"name":"Eprototype","managees":[<employee#42>,<employee#43>,<employee#44>]},{"name":"Zqaw","managees":[]},{"name":"Dns","managees":[<employee#45>,<employee#46>]},{"name":"Cbqeajkqogj","managees":[]},{"name":"Ckjbjqxhb","managees":[<employee#47>,<employee#48>,<employee#49>]},{"name":"Bzcrmzj","managees":[<employee#50>,<employee#51>,<employee#52>,<employee#53>,<employee#54>]},{"name":"D","managees":[<employee#55>,<employee#56>,<employee#57>]},{"name":"Q","managees":[<employee#58>]},{"name":"Atnsqtsfs","managees":[<employee#59>,<employee#60>]},{"name":"Y","managees":[]},{"name":"Euxl","managees":[]},{"name":"Wvtwfc","managees":[]},{"name":"O","managees":[]},{"name":"Yapply","managees":[]},{"name":"Cz","managees":[]},{"name":"Nmuyiz","managees":[]},{"name":"Ra","managees":[]},{"name":"Bdca","managees":[]},{"name":"Tkdpjou","managees":[]},{"name":"Encaeildf","managees":[]},{"name":"Xalekix","managees":[]},{"name":"Dmbrv","managees":[]},{"name":"Yrefqloj","managees":[<employee#61>,<employee#62>,<employee#63>]},{"name":"Cyfdnyyeix","managees":[]},{"name":"Dxiiawyiwv","managees":[]},{"name":"Aargumen","managees":[]},{"name":"Xxecbk","managees":[]},{"name":"E","managees":[]},{"name":"Efnngfv","managees":[]},{"name":"Aisopzelv","managees":[]},{"name":"Vbdkd","managees":[<employee#64>,<employee#65>]},{"name":"Psgzsjzz","managees":[]},{"name":"Ple","managees":[]},{"name":"Oprototypey","managees":[]},{"name":"Ayi","managees":[]},{"name":"Jyufnxlp","managees":[]},{"name":"Aewc","managees":[]},{"name":"Ldleucn","managees":[]},{"name":"Xgbdu","managees":[<employee#66>,<employee#67>,<employee#68>,<employee#69>,<employee#70>,<employee#71>,<employee#72>,<employee#73>,<employee#74>]},{"name":"W","managees":[]},{"name":"Capply","managees":[]},{"name":"Bew","managees":[]},{"name":"Aygzgvrvq","managees":[]},{"name":"Whv","managees":[]},{"name":"Vv","managees":[]},{"name":"Onkihcxzh","managees":[]},{"name":"Dapply","managees":[]},{"name":"Zwwamegfca","managees":[<employee#75>]},{"name":"Zca","managees":[]},{"name":"Cu","managees":[]},{"name":"Cgwkrtvl","managees":[]},{"name":"Aysaeke","managees":[]},{"name":"Fcaller","managees":[]},{"name":"Carwkfp","managees":[]},{"name":"Rbw","managees":[<employee#76>,<employee#77>,<employee#78>,<employee#79>,<employee#80>,<employee#81>,<employee#82>,<employee#83>]},{"name":"Dmacjydwm","managees":[]},{"name":"Efnlclsezai","managees":[]},{"name":"Wbotpqeanb","managees":[]},{"name":"A","managees":[]},{"name":"Hwhshrpihgk","managees":[<employee#84>,<employee#85>,<employee#86>,<employee#87>,<employee#88>,<employee#89>,<employee#90>]},{"name":"Jcry","managees":[]},{"name":"Ooirnhxdtyh","managees":[]},{"name":"Lbye","managees":[]},{"name":"Dnvp","managees":[]},{"name":"B","managees":[]},{"name":"Abvbbcyr","managees":[]},{"name":"X","managees":[]},{"name":"Easewwnaege","managees":[]},{"name":"Yljhfdvklc","managees":[]},{"name":"Ejcku","managees":[]},{"name":"Ck","managees":[]},{"name":"Dre","managees":[]},{"name":"Bcons","managees":[]},{"name":"Bxya","managees":[]},{"name":"Bpngt","managees":[]},{"name":"Rbsajh","managees":[]},{"name":"Jgexwr","managees":[]},{"name":"Ytsttjoawkc","managees":[]},{"name":"Ikldikxdeg","managees":[]},{"name":"Ccdc","managees":[]},{"name":"Cfcxyynarg","managees":[]}]}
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
// • {"user":[{"name":"Qs","profile":<profile#0>}],"profile":[{"id":"00000013-eb5c-48da-8000-01df0000001c","pictureUrl":"https://jb.key"}]}
// • {"user":[{"name":"Dg","profile":<profile#0>}],"profile":[{"id":"f0090ae4-8126-72c6-bfff-ffff0000001f","pictureUrl":"http://6.t5.cqd"}]}
// • {"user":[{"name":"S","profile":<profile#0>}],"profile":[{"id":"0000001a-8263-1a2e-8d94-3b2100000012","pictureUrl":"http://px.hmd.fy/%F1%96%86%89"}]}
// • {"user":[{"name":"Bj","profile":<profile#0>}],"profile":[{"id":"afadc064-35a9-6008-9404-2c32d60c29da","pictureUrl":"http://jti.ru.vhe"}]}
// • {"user":[{"name":"De","profile":<profile#0>}],"profile":[{"id":"ede27755-45a6-5006-8000-001bd649230d","pictureUrl":"https://p6.xqe"}]}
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
// • {"employee":[{"name":"Ysupuboamxe","team":<team#0>},{"name":"Zrrkgk","team":<team#0>},{"name":"O","team":<team#1>},{"name":"Xzwpnhr","team":<team#1>}],"team":[{"name":"Apevbdlmg","members":[<employee#0>,<employee#1>]},{"name":"Asqakonx","members":[<employee#2>,<employee#3>]}]}
// • {"employee":[{"name":"Vb","team":<team#0>},{"name":"R","team":<team#0>},{"name":"Ddsave","team":<team#0>},{"name":"Alrg","team":<team#1>},{"name":"Bpgocgh","team":<team#1>},{"name":"Cicbolrbc","team":<team#0>},{"name":"Xnxi","team":<team#2>}],"team":[{"name":"Yedxbb","members":[<employee#0>,<employee#1>,<employee#2>,<employee#5>]},{"name":"Oref","members":[<employee#3>,<employee#4>]},{"name":"A","members":[<employee#6>]}]}
// • {"employee":[{"name":"Jmb","team":<team#0>}],"team":[{"name":"Qxncoblbkec","members":[<employee#0>]}]}
// • {"employee":[{"name":"Cin","team":<team#0>},{"name":"Am","team":<team#0>},{"name":"M","team":<team#0>},{"name":"Eco","team":<team#0>},{"name":"Vwdic","team":<team#1>},{"name":"Fxcob","team":<team#1>},{"name":"Emusf","team":<team#1>}],"team":[{"name":"Cou","members":[<employee#0>,<employee#1>,<employee#2>,<employee#3>]},{"name":"Acdq","members":[<employee#4>,<employee#5>,<employee#6>]}]}
// • {"employee":[{"name":"Zap","team":<team#0>},{"name":"Fa","team":<team#1>},{"name":"Wwejvai","team":<team#0>},{"name":"Ahjnejlxx","team":<team#1>},{"name":"Gl","team":<team#0>},{"name":"Agaeyfin","team":<team#1>},{"name":"Eplwyyckw","team":<team#1>},{"name":"Z","team":<team#2>}],"team":[{"name":"Zsmwsfeuu","members":[<employee#0>,<employee#2>,<employee#4>]},{"name":"Cblg","members":[<employee#1>,<employee#3>,<employee#5>,<employee#6>]},{"name":"Msqf","members":[<employee#7>]}]}
// • …
```

Resources: [API reference](/docs/api/functions/entityGraph).  
Available since 4.5.0.
