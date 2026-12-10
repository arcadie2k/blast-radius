import path from "node:path";
import { buildIndex, defaultDbPath, openStore } from "./store.js";
import * as q from "./queries.js";

const SOURCE_RE = /\.(tsx?|jsx?|mjs|cjs)$/;

export async function runHook({ dbPath, repo }) {
  const input = JSON.parse((await readStdin()) || "{}");
  const filePath = input.tool_input?.file_path;
  if (!filePath || !SOURCE_RE.test(filePath)) return;

  const root = path.resolve(repo ?? process.env.BLAST_REPO ?? input.cwd ?? process.cwd());
  const rel = path.relative(root, path.resolve(input.cwd ?? root, filePath)).split(path.sep).join("/");
  if (rel.startsWith("..")) return;
  const db = dbPath ? path.resolve(dbPath) : defaultDbPath(root);

  buildIndex(root, db);
  const store = openStore(db);
  try {
    let seeds = [];
    try {
      seeds = q.symbolsInRanges(store, q.changedRanges(root, "HEAD").filter((r) => r.file === rel));
    } catch {
      seeds = [];
    }
    if (!seeds.length) {
      seeds = store.query("MATCH (:File {path: $p})-[:DEFINES]->(s:Symbol) WHERE NOT s:Test RETURN s.id AS id", { p: rel }).map((r) => r.id);
    }
    if (!seeds.length) return;
    const result = q.impact(store, seeds);
    if (!result.routes.length && !result.symbols.length && !result.tests.length) return;

    const lines = [
      `[blast-radius] Your edit to ${rel} touched ${seeds.map((s) => s.split("#")[1]).join(", ")}. Risk ${result.risk.level}.`,
      result.routes.length ? `Routes affected: ${result.routes.map((r) => `${r.path} (${r.chain.join(" -> ")})`).join("; ")}` : null,
      result.tests.length ? `Run these tests: ${result.tests.map((t) => t.file).join(", ")}` : "No test covers this code: verify by hand.",
      result.symbols.length ? `Dependents to re-check: ${result.symbols.slice(0, 15).map((s) => `${s.id} (${s.hops} hop${s.hops > 1 ? "s" : ""})`).join(", ")}${result.symbols.length > 15 ? ` and ${result.symbols.length - 15} more` : ""}` : null,
    ].filter(Boolean);

    process.stdout.write(
      JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: lines.join("\n") } }),
    );
  } finally {
    store.close();
  }
}

function readStdin() {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve("");
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (d) => (data += d));
    process.stdin.on("end", () => resolve(data));
  });
}
