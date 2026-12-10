import { execFileSync } from "node:child_process";
import { DEP_TYPES, impactQuery, riskOf } from "./cypher.js";

export { DEP_TYPES };
const MAX_DEPTH = 12;

export function resolveTarget(store, target) {
  const pkg = store.query("MATCH (p:Package {name: $t}) RETURN p.name AS name", { t: target });
  if (pkg.length) return { type: "package", name: pkg[0].name, seeds: packageSeeds(store, pkg[0].name) };

  const route = store.query("MATCH (r:Route) WHERE r.path = $t OR r.id = $t RETURN r.id AS id, r.path AS path", { t: target });
  if (route.length) return { type: "route", name: route[0].path, seeds: [route[0].id] };

  const file = store.query(
    "MATCH (f:File) WHERE f.path = $t OR f.path ENDS WITH $suffix RETURN f.path AS path ORDER BY size(f.path) LIMIT 2",
    { t: target, suffix: `/${target}` },
  );
  if (file.length === 1 || (file.length && file[0].path === target)) {
    const seeds = store
      .query("MATCH (:File {path: $p})-[:DEFINES]->(s:Symbol) WHERE s.kind <> 'test' RETURN s.id AS id", { p: file[0].path })
      .map((r) => r.id);
    return { type: "file", name: file[0].path, seeds };
  }

  const sym = store.query(
    "MATCH (s:Symbol) WHERE s.id = $t OR s.name = $t RETURN s.id AS id, s.kind AS kind, s.file AS file ORDER BY s.exported DESC, s.id",
    { t: target },
  );
  if (sym.length === 1) return { type: "symbol", name: sym[0].id, seeds: [sym[0].id] };
  if (sym.length > 1) return { type: "ambiguous", name: target, seeds: [], candidates: sym.map((s) => s.id) };

  const fuzzy = store.query(
    "MATCH (s:Symbol) WHERE toLower(s.name) CONTAINS toLower($t) AND s.kind <> 'test' RETURN s.id AS id ORDER BY size(s.name) LIMIT 8",
    { t: target },
  );
  return { type: "unknown", name: target, seeds: [], candidates: fuzzy.map((s) => s.id) };
}

function packageSeeds(store, name) {
  return store
    .query("MATCH (s:Symbol)-[:USES_PACKAGE]->(:Package {name: $n}) RETURN s.id AS id ORDER BY s.id", { n: name })
    .map((r) => r.id);
}

export function impact(store, seeds, { depth = 8 } = {}) {
  const d = clampDepth(depth);
  if (!seeds.length) return emptyImpact();
  const seedRows = store.query(
    `MATCH (s) WHERE (s:Symbol OR s:Route) AND s.id IN $ids
     RETURN s.id AS id, coalesce(s.name, s.path) AS name, s.kind AS kind, s.file AS file, s.line AS line, labels(s) AS labels`,
    { ids: seeds },
  );
  const rows = store.query(impactQuery(d), { ids: seeds });

  const isTest = (r) => r.labels.includes("Test");
  const isRoute = (r) => r.labels.includes("Route");
  const routes = rows.filter(isRoute).map(({ name, hops, chain, via }) => ({ path: name, hops, chain, via }));
  for (const s of seedRows.filter(isRoute)) routes.unshift({ path: s.name, hops: 0, chain: [s.name], via: [] });
  const tests = [...seedRows.filter(isTest), ...rows.filter(isTest)].map(({ file, hops = 0, chain = [], via = [] }) => ({ file, hops, chain, via }));
  const symbols = rows.filter((r) => !isTest(r) && !isRoute(r)).map(({ id, name, kind, file, line, hops, chain, via }) => ({ id, name, kind, file, line, hops, chain, via }));
  const files = [...new Set([...seedRows, ...symbols].map((s) => s.file).filter(Boolean))].sort();
  const seedsOut = seedRows.filter((s) => !isRoute(s)).map(({ id, name, kind, file, line }) => ({ id, name, kind, file, line }));

  return {
    seeds: seedsOut,
    routes,
    tests,
    symbols,
    files,
    risk: riskOf({ routes, tests, symbols, seeds: seedsOut }),
  };
}

function emptyImpact() {
  return { seeds: [], routes: [], tests: [], symbols: [], files: [], risk: { level: "NONE", score: 0, reasons: [] } };
}

export function why(store, from, to, { depth = 8 } = {}) {
  const d = clampDepth(depth);
  const rows = store.query(
    `MATCH (a) WHERE (a:Symbol OR a:Route) AND (a.id = $from OR a.name = $from OR a.path = $from)
     MATCH (b:Symbol) WHERE b.id = $to OR b.name = $to
     MATCH p = shortestPath((a)-[:${DEP_TYPES}*1..${d}]->(b))
     RETURN [x IN nodes(p) | coalesce(x.id, x.path)] AS chain, [r IN relationships(p) | type(r)] AS via, length(p) AS hops
     ORDER BY hops LIMIT 1`,
    { from, to },
  );
  return rows[0] ?? null;
}

export function dependencies(store, seed, { depth = 3 } = {}) {
  const d = clampDepth(depth);
  return store.query(
    `MATCH (s) WHERE (s:Symbol OR s:Route) AND s.id = $id
     MATCH p = shortestPath((s)-[:${DEP_TYPES}*1..${d}]->(n:Symbol))
     WITH n, min(length(p)) AS hops
     OPTIONAL MATCH (n)-[u:USES_PACKAGE]->(pkg:Package)
     RETURN n.id AS id, n.kind AS kind, hops, collect(DISTINCT pkg.name) AS packages
     ORDER BY hops, id`,
    { id: seed },
  );
}

export function hotspots(store, { limit = 10, depth = 8, includeTypes = false } = {}) {
  const skip = ['test', 'module', 'screen', 'layout', ...(includeTypes ? [] : ['type'])];
  const d = clampDepth(depth);
  return store.query(
    `MATCH (t:Symbol) WHERE NOT t.kind IN $skip
     OPTIONAL MATCH (n)-[:${DEP_TYPES}*1..${d}]->(t)
     WITH t, collect(DISTINCT n) AS deps
     WITH t, size([x IN deps WHERE x:Route]) AS routes, size([x IN deps WHERE x:Test]) AS tests,
          size([x IN deps WHERE x:Symbol AND NOT x:Test]) AS symbols
     WHERE routes + symbols > 0
     RETURN t.id AS id, t.kind AS kind, routes, symbols, tests
     ORDER BY routes DESC, symbols DESC, id LIMIT $limit`,
    { limit, skip },
  );
}

export function stats(store) {
  const labels = store.query(
    "MATCH (n) UNWIND labels(n) AS label RETURN label, count(*) AS count ORDER BY label",
  );
  const rels = store.query("MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS count ORDER BY type");
  const repo = store.query("MATCH (r:Repo) RETURN r.name AS name, r.indexedAt AS indexedAt")[0] ?? null;
  return { repo, labels, relationships: rels };
}

export function findSymbols(store, text, { limit = 20 } = {}) {
  return store.query(
    `MATCH (s:Symbol) WHERE toLower(s.name) CONTAINS toLower($t) OR toLower(s.file) CONTAINS toLower($t)
     RETURN s.id AS id, s.kind AS kind, s.exported AS exported, s.signature AS signature
     ORDER BY size(s.name), s.id LIMIT $limit`,
    { t: text, limit },
  );
}

export function runReadOnlyCypher(store, cypher, params = {}, { limit = 200 } = {}) {
  const plan = store.conn.classify(cypher, params);
  if (plan.queryType !== "r") {
    throw new Error(`Refused: only read queries are allowed (statement classified as "${plan.queryType}").`);
  }
  const rows = store.conn.query(cypher, params).rows;
  return { rows: rows.slice(0, limit), truncated: rows.length > limit, total: rows.length };
}

export function changedRanges(root, ref = "HEAD") {
  let out;
  try {
    out = execFileSync("git", ["-C", root, "diff", "--unified=0", "--relative", "--no-color", ref, "--", "."], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (err) {
    throw new Error(`git diff failed in ${root}: ${err.stderr?.toString().trim() || err.message}`);
  }
  const ranges = [];
  let file = null;
  for (const line of out.split("\n")) {
    if (line.startsWith("+++ ")) {
      const p = line.slice(4).trim();
      file = p === "/dev/null" ? null : p.replace(/^b\//, "");
    } else if (line.startsWith("@@") && file) {
      const m = line.match(/\+(\d+)(?:,(\d+))?/);
      if (!m) continue;
      const start = Number(m[1]);
      const count = m[2] === undefined ? 1 : Number(m[2]);
      ranges.push({ file, start, end: start + Math.max(count, 1) - 1 });
    }
  }
  return ranges;
}

export function symbolsInRanges(store, ranges) {
  if (!ranges.length) return [];
  return store.query(
    `UNWIND $ranges AS r
     MATCH (s:Symbol) WHERE s.file = r.file AND s.line <= r.end AND s.endLine >= r.start AND NOT s:Test
     RETURN DISTINCT s.id AS id ORDER BY id`,
    { ranges },
  ).map((r) => r.id);
}

function clampDepth(depth) {
  const n = Math.trunc(Number(depth));
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, MAX_DEPTH);
}
