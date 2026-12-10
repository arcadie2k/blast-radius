## 💥 Inspiration

I build React Native apps for a living. The scariest diffs are never the big ones. They're the three-line edit to a shared helper that looks harmless in review and quietly changes the checkout screen two layers up.

Coding agents have the same blind spot, only worse: they judge a change by the lines in front of them. **Grep finds direct callers. It cannot follow the chain.** A graph can.

> If I change `formatPrice`, which screens change and which tests do I run?

Blast Radius answers that question in about 20 ms, with the dependency chain that proves each answer.

![Blast radius of formatPrice: four screens and two tests, each with the chain behind it](https://raw.githubusercontent.com/arcadie2k/blast-radius/main/docs/impact.png)

## 🎯 What it does

Blast Radius turns a **React, React Native (Expo Router) or Next.js** codebase into a Relate graph, then answers impact questions for developers and coding agents:

- **Before an edit:** "What depends on this?" Every affected route, every test that reaches the code, and the shortest chain that explains each hit.
- **After an edit:** `blast diff` maps your git diff to the exact symbols you changed and gives you their combined blast radius.
- **Before an upgrade:** point it at an npm package and see which components import it, which screens they reach, and which of them no test covers.
- **Inside your agent:** an MCP server and a Claude Code hook hand the same answers to the agent, so it knows what it's about to break *before* it calls the job done.

Here is what the agent sees after it edits `lib/money.ts`:

```text
[blast-radius] Your edit to lib/money.ts touched formatPrice. Risk HIGH.
Routes affected: /cart (/cart -> CartScreen -> PriceTag -> formatPrice); /checkout (...); /product/[id] (...); / (...)
Run these tests: __tests__/money.test.ts, __tests__/CartLineRow.test.tsx
Dependents to re-check: components/PriceTag.tsx#PriceTag (1 hop), app/cart.tsx#CartScreen (2 hops), ...
```

## 🕸️ How it uses Relate

Relate is not a cache here. **It is the engine.** Every answer is a Cypher traversal over a real graph.

**The graph model**

- **Nodes:** `Symbol` (component, hook, function, screen, layout...), `Route`, `File`, `Package`, plus a `:Test` label on test symbols
- **Relationships:** `RENDERS`, `CALLS`, `REFERENCES`, `IMPORTS`, `DEPENDS_ON`, `USES_PACKAGE`
- Routes render their screen **and every layout that wraps it**, so changing a layout correctly lights up all its routes.

**The core query** is one reverse `shortestPath` traversal:

```cypher
MATCH (t) WHERE (t:Symbol OR t:Route) AND t.id IN $ids
MATCH p = shortestPath((n)-[:RENDERS|CALLS|REFERENCES*1..8]->(t))
WHERE NOT n.id IN $ids
WITH n, p ORDER BY length(p)
WITH n, collect(p)[0] AS p
RETURN n.id AS id, length(p) AS hops, [x IN nodes(p) | x.name] AS chain
ORDER BY hops
```

**Three ways Relate runs, one graph:**

1. **Embedded in Node** (`@relate/relate`): the CLI, the MCP server and the hook query the store in-process. No server to start.
2. **A single `.rl` file** committed to the repo, rebuilt atomically in one transaction and swapped in with a rename. Judges can clone it and query it straight away.
3. **Relate WebAssembly in the browser** (`@relate/relate-wasm`): the viewer loads the same graph into a tab and runs **the identical Cypher**, plus a live Cypher console.

**Safety for agents:** the `blast_cypher` MCP tool asks Relate's own `classify` whether a statement writes, and refuses anything that isn't read-only.

## 🛠️ How I built it

- **Indexer:** the TypeScript compiler API (program + type checker) resolves path aliases (`@/components/...`) and barrel re-exports back to the real declaration, so edges point at the true source, not at `index.ts`.
- **Route detection** for Expo Router and Next.js App Router, including groups like `(tabs)`, dynamic segments and API route handlers.
- **Surfaces:** a CLI (`impact`, `diff`, `why`, `deps`, `hotspots`, `find`, `query`), an MCP server with 8 tools, a Claude Code skill, a PostToolUse hook and a browser viewer.
- **The viewer:** the change sits at the center and dependents sit on hop rings. Hover a screen to trace its path back to the change, hover an arrow to read the relationship, and follow a breadcrumb trail back out.

![The whole shop app as a graph: routes, screens, components, hooks, functions, types and npm packages](https://raw.githubusercontent.com/arcadie2k/blast-radius/main/docs/overview.png)

## 🧗 Challenges I ran into

- **Barrels and aliases.** A naive import graph points everything at `components/ui/index.ts`. Following the checker's aliased symbols to the real declaration was the difference between a useful graph and a misleading one.
- **Layouts.** In file-based routers a layout wraps every route under it. Modeling that explicitly was needed to get the right answer when someone edits `_layout.tsx`.
- **Two runtimes, one query.** The same Cypher had to run unchanged in Node and in WebAssembly, so the query builder is shared by both.

## 🏆 Accomplishments I'm proud of

- Tested on a **real 138-file Next.js app**: 730 symbols, 21 routes and 3,094 relationships, indexed in about 3 seconds, with impact queries in about 20 ms.
- The Cypher console's **"Code no test reaches"** query surfaces every component, hook and function no test covers, in one click.
- **14 automated tests** pass on a fresh clone, and the committed store means `npm run demo` works with zero setup.

## 📚 What I learned

Dependency questions are path questions, and path questions belong in a graph. Once the code was a graph, features I expected to be hard (untested-code reports, upgrade impact, "why does this screen depend on that?") became a few lines of Cypher.

## 🚀 What's next

- Incremental re-indexing on file save
- A GitHub Action that comments the blast radius on every pull request
- Python and plain React web support

## 🧰 Relate capabilities, tools and AI use

**Relate capabilities:** embedded Relate through the Node binding for indexing and every CLI, MCP and hook query; a single-file `.rl` store committed to the repo; Relate WebAssembly running the same Cypher in the browser; Cypher 25 features including unbounded `shortestPath`, `EXISTS {}` subqueries, multi-label nodes and `classify` for read-only enforcement.

**Third-party tools:** TypeScript compiler API, Model Context Protocol SDK, zod, Cytoscape.js, Chivo fonts.

**AI use:** I built this project with Claude Code (Anthropic) as an AI pair programmer. It wrote most of the code, tests and documentation from my direction, and I reviewed, tested and steered the design. The project calls no LLM or paid API at runtime, so judges need no API keys.

**Try it:** [github.com/arcadie2k/blast-radius](https://github.com/arcadie2k/blast-radius) · [Demo video](https://youtu.be/i9u6SyHcJrs)
