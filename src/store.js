import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { extractGraph } from "./extract.js";

const require = createRequire(import.meta.url);
const { Database } = require("@relate/relate");

export const DEFAULT_DB_DIR = ".blast-radius";
export const DEFAULT_DB_FILE = "graph.rl";
const BATCH = 500;

export function defaultDbPath(root) {
  return path.join(path.resolve(root), DEFAULT_DB_DIR, DEFAULT_DB_FILE);
}

export function openStore(dbPath, { readOnly = true } = {}) {
  if (!fs.existsSync(dbPath)) {
    throw new Error(`No graph at ${dbPath}. Run \`blast index <repo>\` first.`);
  }
  const db = Database.open(dbPath, { readOnly });
  const conn = db.connect();
  return {
    conn,
    query: (cypher, params) => conn.query(cypher, params ?? {}).rows,
    close: () => {
      conn.close();
      db.close();
    },
  };
}

export function buildIndex(root, dbPath = defaultDbPath(root)) {
  const started = Date.now();
  const graph = extractGraph(root);
  const extractedMs = Date.now() - started;

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const tmp = dbPath.endsWith(".rl") ? `${dbPath.slice(0, -3)}.tmp-${process.pid}.rl` : `${dbPath}.tmp-${process.pid}`;
  fs.rmSync(tmp, { force: true, recursive: true });
  const db = Database.open(tmp);
  const conn = db.connect();
  try {
    writeGraph(conn, graph);
    db.checkpoint();
  } finally {
    conn.close();
    db.close();
  }
  fs.rmSync(dbPath, { force: true, recursive: true });
  fs.renameSync(tmp, dbPath);

  return {
    dbPath,
    root: graph.root,
    files: graph.files.length,
    symbols: graph.symbols.length,
    routes: graph.routes.length,
    packages: graph.packages.length,
    edges: graph.edges.length + graph.fileImports.length + graph.fileDeps.length + graph.packageUses.length + graph.symbols.length,
    extractedMs,
    totalMs: Date.now() - started,
  };
}

function writeGraph(conn, g) {
  for (const stmt of [
    "CREATE INDEX symbol_id IF NOT EXISTS FOR (s:Symbol) ON (s.id)",
    "CREATE INDEX symbol_name IF NOT EXISTS FOR (s:Symbol) ON (s.name)",
    "CREATE INDEX file_path IF NOT EXISTS FOR (f:File) ON (f.path)",
    "CREATE INDEX package_name IF NOT EXISTS FOR (p:Package) ON (p.name)",
    "CREATE INDEX route_id IF NOT EXISTS FOR (r:Route) ON (r.id)",
  ]) conn.query(stmt);

  conn.begin();
  try {
    conn.query(
      "CREATE (:Repo {name: $name, indexedAt: $at, tool: 'blast-radius'})",
      { name: path.basename(g.root), at: new Date().toISOString() },
    );
    batch(conn, g.files, "UNWIND $rows AS r CREATE (:File {path: r.path, loc: r.loc, isTest: r.isTest, layer: r.layer, route: r.route, isLayout: r.isLayout})");
    const tests = g.symbols.filter((s) => s.kind === "test");
    const others = g.symbols.filter((s) => s.kind !== "test");
    const symbolProps = "{id: r.id, name: r.name, kind: r.kind, file: r.file, line: r.line, endLine: r.endLine, exported: r.exported, isDefault: r.isDefault, signature: r.signature}";
    batch(conn, others, `UNWIND $rows AS r CREATE (:Symbol ${symbolProps})`);
    batch(conn, tests, `UNWIND $rows AS r CREATE (:Symbol:Test ${symbolProps})`);
    batch(conn, g.routes, "UNWIND $rows AS r CREATE (:Route {id: r.id, path: r.path, file: r.file})");
    batch(conn, g.packages, "UNWIND $rows AS r CREATE (:Package {name: r.name, version: r.version, dev: r.dev, declared: r.declared})");

    batch(conn, g.symbols, "UNWIND $rows AS r MATCH (f:File {path: r.file}), (s:Symbol {id: r.id}) CREATE (f)-[:DEFINES]->(s)");
    batch(conn, g.fileImports, "UNWIND $rows AS r MATCH (a:File {path: r.from}), (b:File {path: r.to}) CREATE (a)-[:IMPORTS {typeOnly: r.typeOnly, reexport: r.reexport}]->(b)");
    batch(
      conn,
      g.fileDeps.map((d) => ({ ...d, specifiers: [...d.specifiers].sort() })),
      "UNWIND $rows AS r MATCH (a:File {path: r.from}), (p:Package {name: r.to}) CREATE (a)-[:DEPENDS_ON {specifiers: r.specifiers}]->(p)",
    );
    batch(conn, g.packageUses, "UNWIND $rows AS r MATCH (s:Symbol {id: r.from}), (p:Package {name: r.to}) CREATE (s)-[:USES_PACKAGE {names: r.names}]->(p)");

    const groups = new Map();
    for (const e of g.edges) {
      const key = `${e.fromLabel}|${e.type}|${e.toLabel}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }
    for (const [key, rows] of groups) {
      const [fromLabel, type, toLabel] = key.split("|");
      batch(conn, rows, `UNWIND $rows AS r MATCH (a:${fromLabel} {id: r.from}), (b:${toLabel} {id: r.to}) CREATE (a)-[:${type} {count: r.count}]->(b)`);
    }
    conn.commit();
  } catch (err) {
    conn.rollback();
    throw err;
  }
}

function batch(conn, rows, cypher) {
  for (let i = 0; i < rows.length; i += BATCH) conn.query(cypher, { rows: rows.slice(i, i + BATCH) });
}
