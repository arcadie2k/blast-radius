import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { buildIndex, openStore } from "./store.js";
import * as q from "./queries.js";

export function compactImpact(target, result) {
  return {
    target: { type: target.type, name: target.name },
    risk: result.risk,
    changed: result.seeds.map((s) => `${s.id} (${s.kind}, line ${s.line})`),
    routes: result.routes.map((r) => ({ route: r.path, why: r.chain.join(" -> ") })),
    testsToRun: result.tests.map((t) => t.file),
    dependents: result.symbols.map((s) => ({ id: s.id, kind: s.kind, line: s.line, hops: s.hops })),
    files: result.files,
  };
}

export async function startMcp({ dbPath, repo }) {
  const server = new McpServer({ name: "blast-radius", version: "1.0.0" });
  const withStore = (fn) => {
    const store = openStore(dbPath);
    try {
      return fn(store);
    } finally {
      store.close();
    }
  };
  const reply = (value) => ({ content: [{ type: "text", text: JSON.stringify(value, null, 1) }] });
  const fail = (message) => ({ isError: true, content: [{ type: "text", text: message }] });
  const guard = (fn) => async (args) => {
    try {
      return await fn(args);
    } catch (err) {
      return fail(err.message);
    }
  };
  const depth = z.number().int().min(1).max(12).optional().describe("Max dependency hops to follow (default 8)");

  server.registerTool(
    "blast_impact",
    {
      title: "Blast radius of a change",
      description:
        "Call BEFORE editing shared code. Given a symbol name (e.g. useCart), a file path, an npm package or a route, returns every route, test and symbol that depends on it, with the dependency chain explaining why, plus a risk level. Use the testsToRun list to verify your change.",
      inputSchema: { target: z.string().describe("Symbol name or id (file#name), file path, npm package name, or route like /checkout"), depth },
    },
    guard(({ target, depth: d }) =>
      withStore((s) => {
        const resolved = q.resolveTarget(s, target);
        if (!resolved.seeds.length) {
          return fail(
            resolved.type === "ambiguous"
              ? `Ambiguous target "${target}". Use one of these ids: ${resolved.candidates.join(", ")}`
              : `No match for "${target}". ${resolved.candidates?.length ? `Closest: ${resolved.candidates.join(", ")}` : "Try blast_find."}`,
          );
        }
        return reply(compactImpact(resolved, q.impact(s, resolved.seeds, { depth: d })));
      }),
    ),
  );

  server.registerTool(
    "blast_diff",
    {
      title: "Blast radius of uncommitted changes",
      description:
        "Re-indexes the repo, maps the git diff (working tree vs ref) to changed symbols, and returns the combined blast radius. Call after editing and before declaring a task done: it tells you which routes to check and which tests to run.",
      inputSchema: { ref: z.string().optional().describe("Git ref to diff against (default HEAD)"), depth },
    },
    guard(({ ref = "HEAD", depth: d }) => {
      buildIndex(repo, dbPath);
      return withStore((s) => {
        const ranges = q.changedRanges(repo, ref);
        const seeds = q.symbolsInRanges(s, ranges);
        if (!seeds.length) return reply({ message: `No indexed symbols changed vs ${ref}.`, changedRanges: ranges });
        return reply(compactImpact({ type: "diff", name: `working tree vs ${ref}` }, q.impact(s, seeds, { depth: d })));
      });
    }),
  );

  server.registerTool(
    "blast_why",
    {
      title: "Explain a dependency",
      description: "Shortest dependency chain from one symbol or route to another, e.g. from /checkout to formatPrice. Returns null when there is no dependency.",
      inputSchema: { from: z.string(), to: z.string(), depth },
    },
    guard(({ from, to, depth: d }) => withStore((s) => reply(q.why(s, from, to, { depth: d })))),
  );

  server.registerTool(
    "blast_deps",
    {
      title: "Downstream dependencies",
      description: "Everything a symbol or route depends on (the opposite direction of blast_impact), with the npm packages each one uses.",
      inputSchema: { target: z.string(), depth },
    },
    guard(({ target, depth: d }) =>
      withStore((s) => {
        const resolved = q.resolveTarget(s, target);
        if (resolved.seeds.length !== 1) return fail(`Need exactly one symbol or route, got ${resolved.type} with ${resolved.seeds.length} matches.`);
        return reply(q.dependencies(s, resolved.seeds[0], { depth: d ?? 3 }));
      }),
    ),
  );

  server.registerTool(
    "blast_hotspots",
    {
      title: "Riskiest code to touch",
      description: "Symbols ranked by how many routes and symbols depend on them. Use to plan refactors or to know which edits need extra care.",
      inputSchema: { limit: z.number().int().min(1).max(50).optional(), includeTypes: z.boolean().optional() },
    },
    guard(({ limit = 10, includeTypes = false }) => withStore((s) => reply(q.hotspots(s, { limit, includeTypes })))),
  );

  server.registerTool(
    "blast_find",
    {
      title: "Find symbols",
      description: "Case-insensitive search over symbol names and file paths. Returns ids usable by the other tools.",
      inputSchema: { text: z.string() },
    },
    guard(({ text }) => withStore((s) => reply(q.findSymbols(s, text)))),
  );

  server.registerTool(
    "blast_cypher",
    {
      title: "Read-only Cypher",
      description:
        "Run a read-only Cypher query against the code graph. Labels: Repo, File, Symbol (kind: component|hook|function|type|const|screen|layout|test|module), Test, Route, Package. Relationships: (File)-[:DEFINES]->(Symbol), (File)-[:IMPORTS]->(File), (File)-[:DEPENDS_ON]->(Package), (Symbol)-[:RENDERS|CALLS|REFERENCES]->(Symbol), (Route)-[:RENDERS]->(Symbol), (Symbol)-[:USES_PACKAGE {names}]->(Package). Writes are refused.",
      inputSchema: { query: z.string(), params: z.record(z.string(), z.any()).optional() },
    },
    guard(({ query, params }) => withStore((s) => reply(q.runReadOnlyCypher(s, query, params ?? {}, { limit: 100 })))),
  );

  server.registerTool(
    "blast_reindex",
    {
      title: "Rebuild the graph",
      description: "Re-parse the repository and rebuild the Relate graph. Call after large edits, renames or new files.",
      inputSchema: {},
    },
    guard(() => reply(buildIndex(repo, dbPath))),
  );

  await server.connect(new StdioServerTransport());
}
