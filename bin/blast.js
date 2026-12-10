#!/usr/bin/env node
import path from "node:path";
import { parseArgs } from "node:util";
import { buildIndex, defaultDbPath, openStore } from "../src/store.js";
import * as q from "../src/queries.js";
import { c, formatChain, formatImpact, formatTable } from "../src/format.js";

const HELP = `${c.bold("blast")}: blast radius of a code change, from a Relate graph of your React / React Native repo

${c.bold("Usage")}
  blast index [repo]                 Build the graph (default store: <repo>/.blast-radius/graph.rl)
  blast impact <target>              What breaks if <target> changes. Target: symbol, file, package or route
  blast diff [git-ref]               Blast radius of your uncommitted changes vs a ref (default HEAD)
  blast why <from> <to>              Shortest dependency chain, e.g. blast why /checkout formatPrice
  blast deps <target>                What <target> depends on (downstream)
  blast hotspots                     Riskiest code to touch: most routes and dependents
  blast find <text>                  Search symbols by name or file
  blast query "<cypher>"             Read-only Cypher against the graph (writes are refused)
  blast stats                        Node and relationship counts
  blast viz                          Interactive graph in the browser (Relate WASM)
  blast mcp                          MCP server (stdio) for coding agents
  blast hook                         Claude Code PostToolUse hook: impact report after each edit

${c.bold("Options")}
  --repo <dir>     Repository root (default: cwd)
  --db <file.rl>   Graph store (default: <repo>/.blast-radius/graph.rl, or $BLAST_DB)
  --depth <n>      Max traversal depth (default 8)
  --json           Machine-readable output
  --no-index       (diff) skip re-indexing before computing the diff
  --port <n>       (viz) port, default 4747
`;

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    repo: { type: "string" },
    db: { type: "string" },
    depth: { type: "string", default: "8" },
    json: { type: "boolean", default: false },
    "no-index": { type: "boolean", default: false },
    port: { type: "string", default: "4747" },
    limit: { type: "string", default: "10" },
    help: { type: "boolean", short: "h", default: false },
  },
});

const [command, ...args] = positionals;
const repo = path.resolve(opts.repo ?? (command === "index" && args[0] ? args[0] : process.cwd()));
const dbPath = path.resolve(opts.db ?? process.env.BLAST_DB ?? defaultDbPath(repo));
const depth = Number(opts.depth);
const out = (value, text) => console.log(opts.json ? JSON.stringify(value, null, 2) : text());

try {
  await main();
} catch (err) {
  console.error(c.red(`error: ${err.message}`));
  process.exitCode = 1;
}

async function main() {
  if (!command || opts.help || command === "help") return console.log(HELP);

  switch (command) {
    case "index": {
      const r = buildIndex(repo, dbPath);
      return out(r, () =>
        `${c.green("✓")} indexed ${c.bold(path.basename(r.root))}: ${r.files} files, ${r.symbols} symbols, ${r.routes} routes, ${r.packages} packages, ${r.edges} relationships in ${r.totalMs} ms\n  store: ${c.cyan(path.relative(process.cwd(), r.dbPath) || r.dbPath)}`,
      );
    }
    case "impact":
      return withStore((s) => {
        const target = needArg(args[0], "impact <target>");
        const resolved = q.resolveTarget(s, target);
        if (!resolved.seeds.length) return reportUnresolved(resolved);
        const result = q.impact(s, resolved.seeds, { depth });
        out({ target: resolved, ...result }, () => formatImpact(resolved, result));
      });
    case "diff": {
      if (!opts["no-index"]) buildIndex(repo, dbPath);
      return withStore((s) => {
        const ref = args[0] ?? "HEAD";
        const ranges = q.changedRanges(repo, ref);
        const seeds = q.symbolsInRanges(s, ranges);
        const target = { type: "diff", name: `working tree vs ${ref}`, seeds };
        if (!seeds.length) return out({ target, ranges }, () => c.dim(`No indexed symbols changed vs ${ref}.`));
        const result = q.impact(s, seeds, { depth });
        out({ target, ranges, ...result }, () => formatImpact(target, result));
      });
    }
    case "why":
      return withStore((s) => {
        const r = q.why(s, needArg(args[0], "why <from> <to>"), needArg(args[1], "why <from> <to>"), { depth });
        out(r, () => (r ? `${formatChain(r.chain, r.via)}  ${c.dim(`(${r.hops} hops)`)}` : c.yellow(`${args[0]} does not depend on ${args[1]}`)));
      });
    case "deps":
      return withStore((s) => {
        const resolved = q.resolveTarget(s, needArg(args[0], "deps <target>"));
        if (resolved.seeds.length !== 1) return reportUnresolved(resolved);
        const rows = q.dependencies(s, resolved.seeds[0], { depth });
        out(rows, () => formatTable(rows));
      });
    case "hotspots":
      return withStore((s) => {
        const rows = q.hotspots(s, { limit: Number(opts.limit), depth });
        out(rows, () => formatTable(rows));
      });
    case "find":
      return withStore((s) => {
        const rows = q.findSymbols(s, needArg(args[0], "find <text>"));
        out(rows, () => formatTable(rows));
      });
    case "query":
      return withStore((s) => {
        const r = q.runReadOnlyCypher(s, needArg(args[0], 'query "<cypher>"'));
        out(r, () => formatTable(r.rows) + (r.truncated ? c.dim(`\n(showing ${r.rows.length} of ${r.total})`) : ""));
      });
    case "stats":
      return withStore((s) => {
        const r = q.stats(s);
        out(r, () => `${c.bold(r.repo?.name ?? "graph")} ${c.dim(`indexed ${r.repo?.indexedAt}`)}\n\n${formatTable(r.labels)}\n\n${formatTable(r.relationships)}`);
      });
    case "viz": {
      const { startViz } = await import("../src/viz-server.js");
      return startViz({ dbPath, port: Number(opts.port) });
    }
    case "mcp": {
      const { startMcp } = await import("../src/mcp.js");
      return startMcp({ dbPath, repo });
    }
    case "hook": {
      const { runHook } = await import("../src/hook.js");
      return runHook({ dbPath: opts.db ?? process.env.BLAST_DB, repo: opts.repo });
    }
    default:
      throw new Error(`unknown command "${command}". Run \`blast help\`.`);
  }
}

function withStore(fn) {
  const store = openStore(dbPath);
  try {
    return fn(store);
  } finally {
    store.close();
  }
}

function needArg(v, usage) {
  if (!v) throw new Error(`missing argument. Usage: blast ${usage}`);
  return v;
}

function reportUnresolved(resolved) {
  const msg =
    resolved.type === "ambiguous"
      ? `"${resolved.name}" matches several symbols, pass a full id:\n${resolved.candidates.map((x) => `  ${x}`).join("\n")}`
      : `nothing in the graph matches "${resolved.name}".${resolved.candidates?.length ? ` Did you mean:\n${resolved.candidates.map((x) => `  ${x}`).join("\n")}` : ""}`;
  if (opts.json) console.log(JSON.stringify({ target: resolved, error: msg }, null, 2));
  else console.error(c.yellow(msg));
  process.exitCode = 2;
}
