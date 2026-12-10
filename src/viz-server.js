import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openStore } from "./store.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");
const modules = path.join(projectRoot, "node_modules");

const STATIC = {
  "/": path.join(projectRoot, "viz/index.html"),
  "/app.js": path.join(projectRoot, "viz/app.js"),
  "/load-graph.js": path.join(projectRoot, "viz/load-graph.js"),
  "/cypher.js": path.join(here, "cypher.js"),
  "/vendor/cytoscape.min.js": path.join(modules, "cytoscape/dist/cytoscape.min.js"),
};
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".wasm": "application/wasm", ".json": "application/json" };

export function exportGraph(dbPath) {
  const store = openStore(dbPath);
  try {
    const nodes = store
      .query("MATCH (n) RETURN elementId(n) AS id, labels(n) AS labels, properties(n) AS props")
      .map((n) => ({ ...n, labels: [...n.labels].sort((a, b) => (a === "Test" ? 1 : b === "Test" ? -1 : 0)) }));
    const rels = store.query("MATCH (a)-[r]->(b) RETURN elementId(a) AS from, elementId(b) AS to, type(r) AS type, properties(r) AS props");
    return { nodes, rels };
  } finally {
    store.close();
  }
}

export function startViz({ dbPath, port }) {
  const graphJson = JSON.stringify(exportGraph(dbPath), (_, v) => (typeof v === "bigint" ? Number(v) : v));
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/graph.json") return send(res, 200, MIME[".json"], graphJson);
    let file = STATIC[url.pathname];
    if (!file && url.pathname.startsWith("/vendor/relate/")) {
      const base = path.join(modules, "@relate/relate-wasm");
      const candidate = path.resolve(base, "." + decodeURIComponent(url.pathname.slice("/vendor/relate".length)));
      if (candidate.startsWith(base + path.sep)) file = candidate;
    }
    if (!file || !fs.existsSync(file)) return send(res, 404, "text/plain", "not found");
    res.writeHead(200, { "content-type": MIME[path.extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Blast Radius viewer: http://localhost:${port}  (graph: ${path.relative(process.cwd(), dbPath) || dbPath}, Ctrl+C to stop)`);
  });
  return server;
}

function send(res, status, type, body) {
  res.writeHead(status, { "content-type": type });
  res.end(body);
}
