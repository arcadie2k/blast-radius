export const DEP_TYPES = "RENDERS|CALLS|REFERENCES";

export function impactQuery(depth) {
  return `MATCH (t) WHERE (t:Symbol OR t:Route) AND t.id IN $ids
MATCH p = shortestPath((n)-[:${DEP_TYPES}*1..${depth}]->(t))
WHERE NOT n.id IN $ids
WITH n, p ORDER BY length(p)
WITH n, collect(p)[0] AS p
RETURN n.id AS id, labels(n) AS labels, coalesce(n.name, n.path) AS name, n.kind AS kind, n.file AS file, n.line AS line,
       length(p) AS hops, [x IN nodes(p) | coalesce(x.name, x.path)] AS chain, [x IN nodes(p) | x.id] AS idChain,
       [r IN relationships(p) | type(r)] AS via
ORDER BY hops, id`;
}

export function riskOf({ routes, tests, symbols, seeds }) {
  const score = routes.length * 3 + symbols.length;
  const level = score >= 18 ? "HIGH" : score >= 6 ? "MEDIUM" : "LOW";
  const reasons = [];
  if (routes.length) reasons.push(`${routes.length} user-facing route(s) render this code`);
  if (symbols.length) reasons.push(`${symbols.length} dependent symbol(s) up to ${Math.max(...symbols.map((s) => s.hops))} hop(s) away`);
  if (!tests.length && seeds.some((s) => s.kind !== "type")) reasons.push("no test reaches this code: verify by hand");
  return { level, score, reasons };
}
