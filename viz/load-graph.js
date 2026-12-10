export function loadGraphIntoRelate(db, graph) {
  const run = (cypher, params) => {
    const res = JSON.parse(db.execute(cypher, params ? JSON.stringify(params) : null));
    if (res.error) throw new Error(`${res.error}\n${cypher}`);
    return res;
  };
  const byLabels = new Map();
  for (const n of graph.nodes) {
    const key = n.labels.join(":");
    if (!byLabels.has(key)) byLabels.set(key, []);
    byLabels.get(key).push({ eid: n.id, props: n.props });
  }
  const primary = new Set(graph.nodes.map((n) => n.labels[0]));
  for (const label of primary) run(`CREATE INDEX ${label.toLowerCase()}_eid IF NOT EXISTS FOR (n:${label}) ON (n._eid)`);
  for (const [labels, rows] of byLabels) {
    run(`UNWIND $rows AS r CREATE (n:${labels}) SET n = r.props, n._eid = r.eid`, { rows });
  }
  const labelOf = new Map(graph.nodes.map((n) => [n.id, n.labels[0]]));
  const groups = new Map();
  for (const r of graph.rels) {
    const key = `${labelOf.get(r.from)}|${r.type}|${labelOf.get(r.to)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ a: r.from, b: r.to, props: r.props });
  }
  for (const [key, rows] of groups) {
    const [fromLabel, type, toLabel] = key.split("|");
    run(`UNWIND $rows AS r MATCH (a:${fromLabel} {_eid: r.a}), (b:${toLabel} {_eid: r.b}) CREATE (a)-[x:${type}]->(b) SET x = r.props`, { rows });
  }
  return run;
}
