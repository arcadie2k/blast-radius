# Submission kit

## Demo video script (about 90 seconds)

Have two windows ready: a terminal in this repo, and a browser at http://localhost:4747 (`npm run viz`).

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | Terminal, `examples/shop-app/lib/money.ts` open | "Coding agents edit code without a map. This three-line function looks harmless. Blast Radius asks Relate what actually depends on it." |
| 0:12 | `npm run demo` | "Four routes and two tests reach it, and each line shows the chain: checkout renders CheckoutScreen, which renders PriceTag, which calls formatPrice. That's a multi-hop shortest-path query in Relate." |
| 0:30 | Browser, click **formatPrice** | "Same graph, same Cypher, running in Relate WebAssembly inside the tab. The function is the epicenter, and each ring is one more hop away." |
| 0:45 | Click **react-native-reanimated** | "It works for npm upgrades too: two components and two routes would change." |
| 0:55 | Open the Cypher console, click **Code no test reaches** | "And it's a real graph database, so you can ask anything. Here's every hook and component no test reaches." |
| 1:05 | Terminal: edit `formatPrice`, run `node bin/blast.js diff --repo examples/shop-app --db store/shop-app.rl` | "For agents: after an edit, the diff maps to changed symbols and returns the routes to check and tests to run. It ships as an MCP server, a skill and a Claude Code hook." |
| 1:20 | `ls -la store/` | "The whole graph is one Relate file, committed to the repo. Clone, npm install, npm run demo." |

Reset the edit afterwards with `git checkout examples/shop-app/lib/money.ts store/shop-app.rl`.

## Devpost description

### Elevator pitch

Know what a code change breaks before you make it: a Relate graph of your React / React Native / Next.js repo that tells coding agents which screens change and which tests to run.

### About the project

**The problem.** Coding agents and reviewers judge a change by the lines they can see. A three-line edit to a price formatter looks safe, but it reaches the cart, the checkout and the product page through two layers of components. Grep finds direct callers. It cannot follow the chain.

**What it does.** Blast Radius parses a TypeScript codebase with the TypeScript compiler, resolving path aliases and barrel re-exports, and stores it as a Relate graph: symbols that RENDERS, CALLS and REFERENCES each other, routes (Expo Router and Next.js App Router, including the layouts that wrap them), tests and npm packages. One reverse shortestPath traversal then answers "what depends on this?" with every affected route, every test that reaches the code and the dependency chain that explains each hit.

**How it uses Relate.** The graph is a single `.rl` file, committed to the repo and rebuilt atomically in one transaction. The CLI and the MCP server query it in-process. The viewer loads the same graph into Relate WebAssembly and runs the identical Cypher in the browser, with a live Cypher console. Relate's `classify` gates the agent-facing Cypher tool to read-only statements.

**Surfaces.**
- CLI: `impact`, `diff`, `why`, `deps`, `hotspots`, `find`, `query`
- MCP server with 8 tools for Claude Code, Cursor and any MCP client, plus a Claude Code skill
- A Claude Code PostToolUse hook that tells the agent which routes and tests its last edit affected
- A browser viewer where the change is the epicenter and dependents sit on hop rings

**Tested on.** The bundled 23-file Expo app (14 automated tests), and a real 138-file Next.js app: 730 symbols, 21 routes, 3,094 relationships indexed in about 3 seconds, impact queries in about 20 ms.

**What's next.** Incremental re-indexing on file change, a GitHub Action that comments the blast radius on pull requests, and Python support.

### Demo video

https://youtu.be/i9u6SyHcJrs

### Built with

relate, cypher, typescript, node.js, webassembly, model-context-protocol, cytoscape.js

### Relate capabilities, tools and AI use

**Relate capabilities.** Embedded Relate through the Node binding (`@relate/relate`) for indexing and every CLI, MCP and hook query; a single-file `.rl` store committed to the repo; Relate WebAssembly (`@relate/relate-wasm`) running the same Cypher in the browser viewer; Cypher 25 features such as unbounded `shortestPath`, `EXISTS {}` subqueries, multi-label nodes and `classify` for read-only enforcement.

**Third-party tools.** TypeScript compiler API (parsing and symbol resolution), Model Context Protocol SDK, zod, Cytoscape.js (graph rendering), Chivo fonts from Google Fonts.

**AI use.** I built this project with Claude Code (Anthropic) as an AI pair programmer: it wrote most of the code, tests and documentation from my direction, and I reviewed, tested and steered the design. The project does not call any LLM or paid API at runtime, so judges need no API keys.
