# Blast Radius

Know what a code change breaks before you make it. Blast Radius turns a React, React Native (Expo Router) or Next.js codebase into a Relate graph, so a coding agent or a developer can ask "if I change this, which screens change and which tests do I run?" and get an answer with the dependency chain behind it.

**Demo video (1:18):** https://youtu.be/i9u6SyHcJrs

![Blast radius of formatPrice: four routes and two tests, each with the chain that connects it](docs/impact.png)

## Use case

Coding agents edit code without a map. They grep for a name, change a shared hook, and only find out what else used it when something breaks in a screen nobody looked at. Code review has the same blind spot: a three-line diff in `lib/money.ts` reads as harmless, but it reaches the cart, the checkout and the product page through two components.

The question "what depends on this?" is a multi-hop graph question, and grep cannot answer it. Blast Radius answers it with the relationships that actually matter in a React codebase:

| Relationship | Meaning |
| --- | --- |
| `(Symbol)-[:RENDERS]->(Symbol)` | `CartScreen` renders `<PriceTag>` |
| `(Symbol)-[:CALLS]->(Symbol)` | `PriceTag` calls `formatPrice()`, a screen calls `useCart()` |
| `(Symbol)-[:REFERENCES]->(Symbol)` | type and value references (`Product` uses the `Money` type) |
| `(Route)-[:RENDERS]->(Symbol)` | `/checkout` renders `CheckoutScreen` and every layout that wraps it |
| `(Symbol)-[:USES_PACKAGE {names}]->(Package)` | `CartBadge` uses `ZoomIn` from `react-native-reanimated` |
| `(File)-[:IMPORTS]->(File)`, `(File)-[:DEFINES]->(Symbol)`, `(File)-[:DEPENDS_ON]->(Package)` | module structure |

Tests are symbols too (`:Symbol:Test`), so the same reverse traversal that finds affected screens also finds the tests that exercise the changed code, even when a test only reaches it through a component two hops away.

Who benefits:

- **Coding agents** (Claude Code, Cursor and any MCP client) get `blast_impact` before an edit and `blast_diff` after it, with the routes to check and the tests to run.
- **Developers and reviewers** run `blast diff` on a branch and see which screens a change touches.
- **Teams planning upgrades** ask "what does bumping `react-native-reanimated` touch?" and get the exact components and routes.

## How it uses Relate

- **Mode:** single file (`store/shop-app.rl`), plus in-memory Relate WebAssembly in the browser viewer.
- **Why this mode:** a code graph is a build artifact. One `.rl` file per repo is easy to commit, ship to judges, cache in CI or hand to an agent, and the indexer rebuilds it atomically (write to a temp `.rl`, then rename) so readers never see a half-written graph. The browser viewer loads the same graph into Relate WASM in memory, so the exact same Cypher runs natively in the CLI and inside the tab with nothing to install.
- **What the graph models:** files, top-level symbols (components, hooks, functions, types, constants), Expo Router and Next.js routes (including layouts that wrap them and API route handlers), test files and npm packages, connected by the relationships in the table above.

Relate features this project depends on:

- **Variable-length `shortestPath` traversals** compute the whole blast radius in one Cypher statement, with the chain that explains every hit ([src/cypher.js](src/cypher.js)). It is shared, unchanged, by the Node CLI and the browser.
- **Transactions and `UNWIND` batches** write the graph in one commit ([src/store.js](src/store.js)).
- **`classify`** plans a statement without running it, so the agent-facing `blast_cypher` tool and `blast query` accept read-only Cypher and refuse writes based on Relate's own classification, not string matching.
- **Read-only opens** let the MCP server read the store while the indexer rebuilds it.
- **`@relate/relate-wasm`** powers the viewer and its live Cypher console.
- **`EXISTS {}` subqueries, list comprehensions, label expressions** in the example queries.

## Setup and run

Prerequisites: Node.js 20 or newer, and git (only for `diff`). Relate ships native builds for macOS, Linux and Windows x64. Developed and tested on macOS arm64.

```bash
git clone https://github.com/arcadie2k/blast-radius.git
cd blast-radius
npm install
```

First result, from the committed graph (no indexing needed):

```bash
npm run demo
```

```
Blast radius of lib/money.ts#formatPrice (symbol)   risk HIGH
  • 4 user-facing route(s) render this code
  • 7 dependent symbol(s) up to 3 hop(s) away

Routes users will see change (4)
  /cart            via /cart -RENDERS-> CartScreen -RENDERS-> PriceTag -CALLS-> formatPrice
  /checkout        via /checkout -RENDERS-> CheckoutScreen -RENDERS-> PriceTag -CALLS-> formatPrice
  /product/[id]    via /product/[id] -RENDERS-> ProductScreen -RENDERS-> PriceTag -CALLS-> formatPrice
  /                via / -RENDERS-> ShopScreen -RENDERS-> ProductCard -RENDERS-> PriceTag -CALLS-> formatPrice

Tests to run (2)
  __tests__/money.test.ts
  __tests__/CartLineRow.test.tsx
```

Open the interactive viewer (Relate WebAssembly runs in the tab):

```bash
npm run viz
```

Then open http://localhost:4747, pick something to change, or deep-link straight to a target: http://localhost:4747/?target=react-native-reanimated

Rebuild the graph from the example app's source, then run the tests:

```bash
npm run index:example
npm test
```

### CLI

Install it globally with `npm link` to get the `blast` command, or run `node bin/blast.js`. Every command takes `--db <file.rl>` (default `<repo>/.blast-radius/graph.rl`), `--repo <dir>` and `--json`.

| Command | What it answers |
| --- | --- |
| `blast index [repo]` | Build the graph for a repo |
| `blast impact <target>` | What depends on a symbol, file, npm package or route |
| `blast diff [ref]` | Blast radius of your uncommitted changes vs a git ref |
| `blast why <from> <to>` | The shortest dependency chain, e.g. `blast why /checkout formatPrice` |
| `blast deps <target>` | What a symbol or route depends on, with the npm packages each uses |
| `blast hotspots` | Code with the most routes and dependents: the riskiest to touch |
| `blast find <text>` | Search symbols |
| `blast query "<cypher>"` | Read-only Cypher (writes are refused) |
| `blast viz` | The browser viewer |
| `blast mcp` | MCP server for agents |
| `blast hook` | Claude Code hook that reports impact after each edit |

Try it on your own project:

```bash
node bin/blast.js index ~/code/my-expo-app
node bin/blast.js hotspots --repo ~/code/my-expo-app
node bin/blast.js impact useAuth --repo ~/code/my-expo-app
```

### Use it from a coding agent

**MCP.** This repo ships [.mcp.json](.mcp.json): open the folder in Claude Code (or any MCP client) and the `blast-radius` server starts against the example graph. Tools: `blast_impact`, `blast_diff`, `blast_why`, `blast_deps`, `blast_hotspots`, `blast_find`, `blast_cypher` (read-only, schema in its description) and `blast_reindex`. For your own repo, use [integrations/claude-code/mcp.example.json](integrations/claude-code/mcp.example.json).

**Skill.** [.claude/skills/blast-radius/SKILL.md](.claude/skills/blast-radius/SKILL.md) tells the agent when to call the tools: before editing shared code, and before calling an edit done.

**Hook.** Add [integrations/claude-code/settings.example.json](integrations/claude-code/settings.example.json) to your Claude Code settings. After every `Edit` or `Write`, the hook re-indexes, maps the git diff to the symbols you touched and feeds the agent a short report:

```
[blast-radius] Your edit to lib/money.ts touched formatPrice. Risk HIGH.
Routes affected: /cart (/cart -> CartScreen -> PriceTag -> formatPrice); ...
Run these tests: __tests__/money.test.ts, __tests__/CartLineRow.test.tsx
```

### Example Cypher

```cypher
// Which routes pull in zustand, through any chain of components and hooks?
MATCH (r:Route)-[:RENDERS|CALLS*1..8]->(:Symbol)-[:USES_PACKAGE]->(:Package {name: 'zustand'})
RETURN DISTINCT r.path AS route

// Components, hooks and functions that no test reaches
MATCH (s:Symbol)
WHERE s.kind IN ['component', 'hook', 'function']
  AND NOT EXISTS { MATCH (:Test)-[:RENDERS|CALLS|REFERENCES*1..8]->(s) }
RETURN s.kind AS kind, s.name AS name, s.file AS file
```

```bash
node bin/blast.js query "MATCH (r:Route)-[:RENDERS|CALLS*1..8]->(:Symbol)-[:USES_PACKAGE]->(:Package {name: 'zustand'}) RETURN DISTINCT r.path AS route" --db store/shop-app.rl
```

Optional: with the [Relate CLI](https://relatedb.ai/docs/get-started/install/) installed, you can query the store directly: `relate -d store/shop-app.rl "MATCH (n) RETURN labels(n) AS l, count(*) AS c"`.

## Where the data lives

- **`store/shop-app.rl`**: the persistent Relate store (single file) for the example app. Regenerate it with `npm run index:example`.
- **`examples/shop-app/`**: the source it was built from, a 23-file Expo Router shop app with a barrel export, nested layouts, two test files and seven npm dependencies.
- Indexing your own repo writes `<repo>/.blast-radius/graph.rl` by default (git-ignored here).

## How it works

1. **Extract** ([src/extract.js](src/extract.js)). The TypeScript compiler API parses the project with its own `tsconfig.json`, so path aliases (`@/hooks/useCart`) and barrel re-exports (`components/ui/index.ts`) resolve to the real declaration. Every identifier inside a top-level declaration becomes a `RENDERS`, `CALLS` or `REFERENCES` edge to the symbol it resolves to. Imports from npm become `USES_PACKAGE` edges carrying the imported names. Expo Router and Next.js App Router files become `Route` nodes linked to their screen and every enclosing layout.
2. **Store** ([src/store.js](src/store.js)). One transaction writes the graph into a fresh `.rl` file, which then atomically replaces the old one.
3. **Query** ([src/queries.js](src/queries.js), [src/cypher.js](src/cypher.js)). Impact is one reverse `shortestPath` traversal from the changed symbols; results split into routes, tests and dependents, with a risk level from route count and dependent count.
4. **Surfaces.** CLI ([bin/blast.js](bin/blast.js)), MCP server ([src/mcp.js](src/mcp.js)), Claude Code hook ([src/hook.js](src/hook.js)) and the browser viewer ([viz/](viz/)) with Relate WASM.

Performance on a real 138-file Next.js app: 730 symbols, 21 routes and 3,094 relationships indexed in about 3 seconds, and impact queries in 15 to 25 ms (2 to 6 ms on the example app).

## Limitations

- Top-level declarations are the unit of analysis. A change inside a component is attributed to that component, not to a nested callback.
- Dynamic usage (string-based navigation, `require()` with computed paths, dependency injection) is not traced.
- Indexing rebuilds the whole graph. That is fine up to a few thousand files. Incremental updates are the next step.

## License

MIT
