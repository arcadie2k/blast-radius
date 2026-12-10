import init, { RelateDb } from "/vendor/relate/relate.js";
import { loadGraphIntoRelate } from "/load-graph.js";
import { impactQuery, riskOf } from "/cypher.js";

const css = getComputedStyle(document.documentElement);
const color = (name) => css.getPropertyValue(`--${name}`).trim();
const C = {
  ink: color("ink"), soft: color("ink-soft"), rule: color("rule"), film: color("film"),
  epicenter: color("epicenter"), hopText: color("hop-text"), accentInk: color("accent-ink"), edge: color("edge"), panel: color("panel"), hop: color("hop"), route: color("route"), test: color("test"), package: color("package"),
};
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const RANK = { route: 0, screen: 1, layout: 1, test: 1, component: 2, hook: 3, function: 4, const: 4, class: 4, module: 4, type: 5, enum: 5, package: 6 };
const RING = 150;
const DEPTH = 8;

const started = performance.now();
const [graph] = await Promise.all([fetch("/graph.json").then((r) => r.json()), init({ module_or_path: "/vendor/relate/relate_bg.wasm" })]);
const db = new RelateDb();
const run = loadGraphIntoRelate(db, graph);
const loadMs = Math.round(performance.now() - started);
const rows = (cypher, params) => run(cypher, params).rows;

const repo = rows("MATCH (r:Repo) RETURN r.name AS name")[0]?.name ?? "repository";
document.getElementById("repo").textContent = repo;
document.getElementById("engine").innerHTML =
  `Relate WebAssembly in this tab: <strong>${graph.nodes.length}</strong> nodes, <strong>${graph.rels.length}</strong> relationships, loaded in <strong>${loadMs} ms</strong>`;

const elements = buildElements();
let Z = 1;
const compact = matchMedia("(max-width: 700px)").matches ? 0.8 : 1;
const px = (v) => () => (v * compact) / Z;
const arrow = (size, lineWidth) => () => {
  const w = (lineWidth * compact) / Z;
  return ((size * compact) / Z) / Math.max(Math.pow(13.37 * w, 0.9), 29);
};
const cy = cytoscape({
  container: document.getElementById("cy"),
  elements,
  minZoom: 0.2,
  maxZoom: 4,
  autounselectify: true,
  boxSelectionEnabled: false,
  style: [
    {
      selector: "node",
      style: {
        width: px(12), height: px(12), "background-color": C.soft, "border-width": 0,
        label: "data(label)", "font-family": "Chivo, sans-serif", "font-size": px(13), color: C.ink,
        "text-valign": "bottom", "text-margin-y": px(5), "text-background-color": C.film, "text-background-opacity": 0.85,
        "text-background-padding": px(2), "text-background-shape": "round-rectangle",
        "overlay-opacity": 0, "underlay-shape": "ellipse", "underlay-opacity": 0, "underlay-padding": px(7), "underlay-color": C.ink,
        "transition-property": "opacity, background-color", "transition-duration": reducedMotion ? 0 : 250,
      },
    },
    { selector: 'node[kind = "route"]', style: { shape: "round-rectangle", width: px(22), height: px(11), "background-color": C.route, color: C.route, "font-weight": 600, "underlay-shape": "round-rectangle" } },
    { selector: 'node[kind = "test"]', style: { shape: "round-triangle", width: px(14), height: px(14), "background-color": C.test, color: C.test } },
    { selector: 'node[kind = "package"]', style: { shape: "diamond", width: px(14), height: px(14), "background-color": C.package, color: C.package, "text-wrap": "ellipsis", "text-max-width": px(96) } },
    { selector: 'node.hit[kind = "package"], node.epicenter[kind = "package"]', style: { "text-wrap": "none" } },
    { selector: 'node[kind = "type"], node[kind = "enum"]', style: { width: px(9), height: px(9), "background-opacity": 0.55 } },
    {
      selector: "edge",
      style: {
        width: px(1), "line-color": C.edge, "curve-style": "bezier", "target-arrow-shape": "triangle", "target-arrow-color": C.edge,
        "arrow-scale": arrow(22, 1), "target-distance-from-node": px(3), opacity: 0.8, "overlay-opacity": 0, "overlay-padding": px(6),
        "font-family": "Chivo, sans-serif", "font-size": px(11), color: C.soft, "text-rotation": "autorotate",
        "text-background-color": C.film, "text-background-opacity": 1, "text-background-padding": px(2), "text-background-shape": "round-rectangle",
      },
    },
    { selector: 'edge[type = "USES_PACKAGE"]', style: { "line-style": "dotted", opacity: 0.5 } },
    { selector: ".dim", style: { opacity: 0.06, "text-opacity": 0, events: "no" } },
    { selector: "node.hit", style: { "background-color": C.hop, width: px(16), height: px(16), "font-size": px(15), "font-weight": 600 } },
    { selector: 'node.hit[kind = "route"]', style: { "background-color": C.route, width: px(28), height: px(14), "font-size": px(16), "font-weight": 700 } },
    { selector: 'node.hit[kind = "test"]', style: { "background-color": C.test } },
    {
      selector: "node.epicenter",
      style: {
        "background-color": C.epicenter, width: px(24), height: px(24), "border-width": px(3), "border-color": C.film,
        "underlay-color": C.epicenter, "underlay-opacity": 0.22, "underlay-padding": px(9),
        color: C.accentInk, "font-weight": 600, "font-size": px(16), "text-margin-y": px(9),
        "text-background-color": C.epicenter, "text-background-opacity": 1, "text-background-padding": px(5),
      },
    },
    { selector: "edge.hit", style: { width: px(2), "line-color": C.hop, "target-arrow-color": C.hop, "arrow-scale": arrow(32, 2), opacity: 1, label: "data(verb)", "text-opacity": () => (Z < 0.55 ? 0 : 1) } },
    { selector: "edge.hit.faded", style: { opacity: 0.25, "text-opacity": 0 } },
    { selector: "node.hit.faded", style: { opacity: 0.35 } },
    { selector: "edge.trace", style: { width: px(3.5), "arrow-scale": arrow(38, 3.5), "line-color": C.ink, "target-arrow-color": C.ink, color: C.ink, "font-weight": 600, "z-index": 10 } },
    { selector: "edge.hover", style: { width: px(3), "line-color": C.ink, "target-arrow-color": C.ink, "arrow-scale": arrow(34, 3), opacity: 1, "z-index": 12 } },
    { selector: "node.hover", style: { "underlay-opacity": 0.14, "z-index": 11 } },
  ],
  layout: { name: "preset", positions: layeredPositions(elements) },
});
let zoomFrame = 0;
cy.on("zoom", () => {
  if (zoomFrame) return;
  zoomFrame = requestAnimationFrame(() => {
    zoomFrame = 0;
    Z = cy.zoom();
    cy.style().update();
  });
});
cy.fit(undefined, 40);

const rings = document.getElementById("rings");
const ringCtx = rings.getContext("2d");
let ringState = null;
cy.on("viewport resize", drawRings);
addEventListener("resize", drawRings);

let trail = [];
let chains = new Map();
cy.on("tap", "node", (e) => select(e.target.data("target")));
cy.on("mouseover", "node", (e) => {
  const node = e.target;
  node.addClass("hover");
  cy.container().style.cursor = "pointer";
  const chain = chains.get(node.id());
  if (!chain) return;
  cy.batch(() => {
    cy.elements(".hit").addClass("faded");
    for (let i = 0; i < chain.length; i++) {
      cy.getElementById(chain[i]).removeClass("faded");
      if (i < chain.length - 1) {
        cy.edges(`[source = "${cssEsc(chain[i])}"][target = "${cssEsc(chain[i + 1])}"]`).filter(".hit").removeClass("faded").addClass("trace");
      }
    }
  });
});
const tip = document.getElementById("tip");
const nameOf = (n) => n.data("label");
cy.on("mouseover", "edge", (e) => {
  const edge = e.target;
  edge.addClass("hover");
  cy.container().style.cursor = "pointer";
  tip.innerHTML = `<b>${esc(nameOf(edge.source()))}</b> ${esc(edge.data("verb"))} <b>${esc(nameOf(edge.target()))}</b><small>Click to open ${esc(nameOf(edge.target()))}</small>`;
  tip.hidden = false;
});
cy.on("mousemove", "edge", (e) => {
  const { x, y } = e.renderedPosition;
  const map = document.getElementById("map");
  const left = Math.min(x + 14, map.clientWidth - tip.offsetWidth - 8);
  tip.style.transform = `translate(${left}px, ${y + 16}px)`;
});
cy.on("mouseout", "edge", (e) => {
  e.target.removeClass("hover");
  cy.container().style.cursor = "";
  tip.hidden = true;
});
cy.on("tap", "edge", (e) => {
  tip.hidden = true;
  e.target.removeClass("hover");
  select(e.target.target().data("target"));
});
cy.on("mouseout", "node", (e) => {
  e.target.removeClass("hover");
  cy.container().style.cursor = "";
  cy.elements().removeClass("faded trace");
});
const searchInput = document.getElementById("q");
const submitSearch = () => {
  const value = searchInput.value.trim();
  if (value) select(value);
};
document.getElementById("search").addEventListener("submit", (e) => {
  e.preventDefault();
  submitSearch();
});
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    submitSearch();
  }
});
searchInput.addEventListener("input", (e) => {
  if (e.inputType === "insertReplacementText" || e.inputType === undefined) submitSearch();
});
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.activeElement?.tagName !== "TEXTAREA") back();
});
fillDatalist();
setupConsole();
const initial = new URLSearchParams(location.search).get("target");
if (initial) select(initial, { instant: true });
else reset();
document.getElementById("boot").remove();
const sharedQuery = new URLSearchParams(location.search).get("cypher");
if (sharedQuery) {
  document.getElementById("console").open = true;
  document.getElementById("cypher").value = sharedQuery;
  execute();
}

function buildElements() {
  const byEid = new Map();
  const out = [];
  const usedPackages = new Set(graph.rels.filter((r) => r.type === "USES_PACKAGE").map((r) => r.to));
  for (const n of graph.nodes) {
    const [label] = n.labels;
    let el = null;
    if (label === "Symbol") {
      const kind = n.props.kind;
      el = { id: n.props.id, label: kind === "test" ? n.props.name.replace(/\.test\.[jt]sx?$/, " test") : n.props.name, kind, file: n.props.file, target: n.props.id };
    } else if (label === "Route") {
      el = { id: n.props.id, label: n.props.path, kind: "route", target: n.props.path };
    } else if (label === "Package" && usedPackages.has(n.id)) {
      el = { id: `pkg:${n.props.name}`, label: n.props.name, kind: "package", target: n.props.name };
    }
    if (el) {
      byEid.set(n.id, el.id);
      out.push({ group: "nodes", data: el });
    }
  }
  for (const r of graph.rels) {
    if (!["RENDERS", "CALLS", "REFERENCES", "USES_PACKAGE"].includes(r.type)) continue;
    const source = byEid.get(r.from);
    const target = byEid.get(r.to);
    if (source && target) out.push({ group: "edges", data: { id: `${source}>${target}>${r.type}`, source, target, type: r.type, verb: r.type === "USES_PACKAGE" ? "imports" : r.type.toLowerCase() } });
  }
  return out;
}

function layeredPositions(els) {
  const ranks = new Map();
  for (const el of els.filter((e) => e.group === "nodes")) {
    const rank = RANK[el.data.kind] ?? 4;
    if (!ranks.has(rank)) ranks.set(rank, []);
    ranks.get(rank).push(el.data);
  }
  const positions = {};
  for (const [rank, nodes] of ranks) {
    nodes.sort((a, b) => (a.file ?? a.label).localeCompare(b.file ?? b.label) || a.label.localeCompare(b.label));
    const gap = 96;
    nodes.forEach((n, i) => {
      positions[n.id] = { x: (i - (nodes.length - 1) / 2) * gap, y: rank * 110 + (i % 2) * 18 };
    });
  }
  return positions;
}

function resolve(text) {
  const pkg = rows("MATCH (p:Package {name: $t}) RETURN p.name AS name", { t: text });
  if (pkg.length) {
    const seeds = rows("MATCH (s:Symbol)-[:USES_PACKAGE]->(:Package {name: $n}) RETURN s.id AS id ORDER BY id", { n: text }).map((r) => r.id);
    return { type: "npm package", name: text, nodeId: `pkg:${text}`, seeds };
  }
  const route = rows("MATCH (r:Route) WHERE r.path = $t OR r.id = $t RETURN r.id AS id, r.path AS path", { t: text });
  if (route.length) return { type: "route", name: route[0].path, nodeId: route[0].id, seeds: [route[0].id] };
  const file = rows("MATCH (f:File) WHERE f.path = $t OR f.path ENDS WITH $s RETURN f.path AS path ORDER BY size(f.path) LIMIT 1", { t: text, s: `/${text}` });
  if (file.length) {
    const seeds = rows("MATCH (:File {path: $p})-[:DEFINES]->(s:Symbol) WHERE NOT s:Test RETURN s.id AS id", { p: file[0].path }).map((r) => r.id);
    return { type: "file", name: file[0].path, nodeId: null, seeds };
  }
  const sym = rows("MATCH (s:Symbol) WHERE s.id = $t OR s.name = $t RETURN s.id AS id, s.kind AS kind ORDER BY s.exported DESC, id", { t: text });
  if (sym.length) return { type: sym[0].kind, name: sym[0].id, nodeId: sym[0].id, seeds: [sym[0].id], others: sym.slice(1).map((s) => s.id) };
  return null;
}

function impact(seeds) {
  const seedRows = rows(
    "MATCH (s) WHERE (s:Symbol OR s:Route) AND s.id IN $ids RETURN s.id AS id, coalesce(s.name, s.path) AS name, s.kind AS kind, s.file AS file, s.line AS line, labels(s) AS labels",
    { ids: seeds },
  );
  const hits = seeds.length ? rows(impactQuery(DEPTH), { ids: seeds }) : [];
  const routes = hits.filter((h) => h.labels.includes("Route"));
  const tests = hits.filter((h) => h.labels.includes("Test"));
  const symbols = hits.filter((h) => !h.labels.includes("Route") && !h.labels.includes("Test"));
  const seedsOut = seedRows.filter((s) => !s.labels.includes("Route"));
  return { seeds: seedRows, hits, routes, tests, symbols, risk: riskOf({ routes, tests, symbols, seeds: seedsOut }) };
}

function back() {
  if (trail.length > 1) {
    trail.pop();
    select(trail.at(-1).text, { record: false });
  } else reset();
}

function renderTrail() {
  const nav = document.getElementById("crumbs");
  const items = [`<li><button type="button" data-i="-1">Overview</button></li>`]
    .concat(trail.map((c, i) => i === trail.length - 1
      ? `<li><span aria-current="page" class="${c.kind}">${esc(c.label)}</span></li>`
      : `<li><button type="button" data-i="${i}" class="${c.kind}">${esc(c.label)}</button></li>`));
  nav.innerHTML = `<ol>${items.join("")}</ol>${trail.length ? `<button type="button" class="back" title="Back (Esc)">Back</button>` : ""}`;
  nav.hidden = trail.length === 0;
  nav.querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => {
    const i = Number(b.dataset.i);
    if (i < 0) return reset();
    trail = trail.slice(0, i + 1);
    select(trail[i].text, { record: false });
  }));
  nav.querySelector(".back")?.addEventListener("click", back);
}

function select(text, { instant = false, record = true } = {}) {
  const still = reducedMotion || instant;
  cy.stop(true, false);
  cy.nodes().stop(true, false);
  const target = resolve(text);
  if (!target) return renderMissing(text);
  if (record && trail.at(-1)?.text !== text) {
    const kind = target.type === "route" ? "route" : target.type === "npm package" ? "package" : "symbol";
    trail.push({ text, label: target.name.split("#").pop(), kind });
  }
  renderTrail();
  document.getElementById("q").value = text;
  const params = new URLSearchParams(location.search);
  params.set("target", text);
  history.replaceState(null, "", `?${params}`);
  const result = impact(target.seeds);
  const offset = target.type === "npm package" ? 1 : 0;

  const center = target.nodeId && cy.getElementById(target.nodeId).nonempty() ? [target.nodeId] : target.seeds;
  const hopOf = new Map(center.map((id) => [id, 0]));
  if (offset) for (const s of target.seeds) hopOf.set(s, 1);
  for (const h of result.hits) if (!hopOf.has(h.id)) hopOf.set(h.id, h.hops + offset);

  chains = new Map(result.hits.map((h) => [h.id, h.idChain]));
  const hitEdges = new Set();
  for (const h of result.hits) {
    for (let i = 0; i < h.idChain.length - 1; i++) {
      hitEdges.add(`${h.idChain[i]}>${h.idChain[i + 1]}>${h.via[i]}`);
    }
  }
  if (offset) for (const s of target.seeds) hitEdges.add(`${s}>pkg:${target.name}>USES_PACKAGE`);

  cy.batch(() => {
    cy.elements().removeClass("hit epicenter dim");
    cy.nodes().forEach((n) => {
      const hop = hopOf.get(n.id());
      if (hop === undefined) n.addClass("dim");
      else if (hop === 0) n.addClass("epicenter");
      else n.addClass("hit");
    });
    cy.edges().forEach((e) => (hitEdges.has(e.id()) ? e.addClass("hit") : e.addClass("dim")));
  });

  const positions = radialPositions(hopOf, result.hits, center);
  const maxHop = Math.max(0, ...hopOf.values());
  ringState = { maxHop };
  const layout = cy.layout({
    name: "preset",
    positions: (n) => positions[n.id()],
    animate: !still,
    animationDuration: 550,
    animationEasing: "ease-in-out-cubic",
    fit: false,
  });
  layout.run();
  const view = viewportFor([...hopOf.keys()].map((id) => positions[id]).filter(Boolean), compact < 1 ? 16 : 70);
  if (still) {
    cy.viewport(view);
    drawRings();
  } else {
    cy.animate(view, { duration: 550, easing: "ease-in-out-cubic", complete: drawRings });
  }
  renderPanel(target, result);
}

function viewportFor(points, padding) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x1, x2, y1, y2] = [Math.min(...xs) - 40, Math.max(...xs) + 40, Math.min(...ys) - 30, Math.max(...ys) + 30];
  const w = cy.width();
  const h = cy.height();
  const zoom = Math.max(0.25, Math.min(1.15, (w - padding * 2) / (x2 - x1), (h - padding * 2) / (y2 - y1)));
  return { zoom, pan: { x: w / 2 - zoom * (x1 + x2) / 2, y: h / 2 - zoom * (y1 + y2) / 2 } };
}

function radialPositions(hopOf, hits, center) {
  const parentOf = new Map(hits.map((h) => [h.id, h.idChain[1]]));
  const byHop = new Map();
  for (const [id, hop] of hopOf) {
    if (!byHop.has(hop)) byHop.set(hop, []);
    byHop.get(hop).push(id);
  }
  const angle = new Map();
  const positions = {};
  const maxHop = Math.max(0, ...byHop.keys());
  for (let hop = 0; hop <= maxHop; hop++) {
    const ids = byHop.get(hop) ?? [];
    if (hop === 0) {
      ids.forEach((id, i) => {
        const a = (i / Math.max(ids.length, 1)) * Math.PI * 2;
        const r = ids.length > 1 ? 40 : 0;
        angle.set(id, a);
        positions[id] = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      });
      continue;
    }
    ids.sort((a, b) => (angle.get(parentOf.get(a)) ?? 0) - (angle.get(parentOf.get(b)) ?? 0) || a.localeCompare(b));
    ids.forEach((id, i) => {
      const a = (i / ids.length) * Math.PI * 2 - Math.PI / 2 + hop * 0.35;
      angle.set(id, a);
      positions[id] = { x: Math.cos(a) * hop * RING, y: Math.sin(a) * hop * RING };
    });
  }
  const rest = cy.nodes().filter((n) => !hopOf.has(n.id()));
  const outer = (maxHop + 1.7) * RING;
  rest.forEach((n, i) => {
    const a = (i / rest.length) * Math.PI * 2;
    positions[n.id()] = { x: Math.cos(a) * outer, y: Math.sin(a) * outer };
  });
  return positions;
}

function drawRings() {
  const map = document.getElementById("map");
  const dpr = devicePixelRatio || 1;
  rings.width = map.clientWidth * dpr;
  rings.height = map.clientHeight * dpr;
  rings.style.width = `${map.clientWidth}px`;
  rings.style.height = `${map.clientHeight}px`;
  ringCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ringCtx.clearRect(0, 0, map.clientWidth, map.clientHeight);
  if (!ringState) return;
  const zoom = cy.zoom();
  const pan = cy.pan();
  ringCtx.font = "500 13px Chivo, sans-serif";
  ringCtx.textAlign = "left";
  ringCtx.textBaseline = "middle";
  for (let hop = ringState.maxHop; hop >= 1; hop--) {
    const r = hop * RING * zoom;
    ringCtx.beginPath();
    ringCtx.arc(pan.x, pan.y, r, 0, Math.PI * 2);
    ringCtx.fillStyle = hexAlpha(C.hop, 0.03 + (ringState.maxHop - hop) * 0.025);
    ringCtx.fill();
    ringCtx.strokeStyle = hexAlpha(C.hop, hop === 1 ? 0.8 : 0.5);
    ringCtx.lineWidth = hop === 1 ? 1.5 : 1;
    ringCtx.setLineDash(hop === 1 ? [] : [6, 6]);
    ringCtx.stroke();
  }
  const core = RING * zoom * 0.55;
  const glow = ringCtx.createRadialGradient(pan.x, pan.y, 0, pan.x, pan.y, core);
  glow.addColorStop(0, hexAlpha(C.epicenter, 0.28));
  glow.addColorStop(1, hexAlpha(C.epicenter, 0));
  ringCtx.fillStyle = glow;
  ringCtx.beginPath();
  ringCtx.arc(pan.x, pan.y, core, 0, Math.PI * 2);
  ringCtx.fill();
  for (let hop = 1; hop <= ringState.maxHop; hop++) {
    const r = hop * RING * zoom;
    const label = hop === 1 ? "1 hop" : `${hop} hops`;
    const x = pan.x - r * Math.cos(Math.PI / 4) + 6;
    const y = pan.y + r * Math.sin(Math.PI / 4) + 2;
    const w = ringCtx.measureText(label).width + 10;
    ringCtx.fillStyle = C.film;
    ringCtx.fillRect(x - 5, y - 10, w, 20);
    ringCtx.fillStyle = C.hopText;
    ringCtx.fillText(label, x, y);
  }
}

function reset() {
  ringState = null;
  trail = [];
  chains = new Map();
  renderTrail();
  cy.elements().removeClass("hit epicenter dim");
  cy.layout({ name: "preset", positions: layeredPositions(elements), animate: !reducedMotion, animationDuration: 450, fit: true, padding: 40 }).run();
  drawRings();
  document.getElementById("q").value = "";
  history.replaceState(null, "", location.pathname);
  const picks = [
    ["formatPrice", "A price formatter used deep in the UI"],
    ["useCart", "The hook behind the cart badge and checkout"],
    ["react-native-reanimated", "What an npm upgrade would touch"],
    ["lib/storage.ts", "A whole file"],
  ];
  panel().innerHTML = `
    <div class="empty">
      <h2>What are you about to change?</h2>
      <p>Pick a symbol, file, npm package or route. Relate walks the dependency graph in this tab and shows every screen and test it reaches.</p>
      <div class="picks">${picks.map(([t, d]) => `<button class="pick" data-t="${esc(t)}">${esc(t)}<small>${esc(d)}</small></button>`).join("")}</div>
    </div>`;
  panel().querySelectorAll(".pick").forEach((b) => b.addEventListener("click", () => select(b.dataset.t)));
}

function renderMissing(text) {
  const close = rows("MATCH (s:Symbol) WHERE toLower(s.name) CONTAINS toLower($t) RETURN s.name AS name LIMIT 6", { t: text });
  panel().innerHTML = `<p class="none warn">Nothing in the graph is called "${esc(text)}".</p>
    ${close.length ? `<p class="none">Close matches:</p><ul class="items">${close.map((c) => `<li><button class="item" data-t="${esc(c.name)}">${esc(c.name)}</button></li>`).join("")}</ul>` : ""}`;
  bindItems();
}

function renderPanel(target, result) {
  const chain = (h) =>
    h.chain
      .map((name, i) => (i === 0 ? "" : `<b>${esc(name)}</b>`))
      .filter(Boolean)
      .join(" → ");
  const byHop = new Map();
  for (const s of result.symbols) {
    if (!byHop.has(s.hops)) byHop.set(s.hops, []);
    byHop.get(s.hops).push(s);
  }
  const risk = result.risk;
  panel().scrollTop = 0;
  panel().innerHTML = `
    <p class="target">Changing ${esc(target.type)}</p>
    <p class="target-name">${esc(target.name)}</p>
    <div class="verdict ${risk.level}">
      <span class="level">${risk.level === "HIGH" ? "High" : risk.level === "MEDIUM" ? "Medium" : "Low"} risk</span>
      <span class="says">${esc(verdict(result))}</span>
    </div>
    <ul class="reasons">${risk.reasons.map((r) => `<li>${esc(r)}</li>`).join("") || "<li>Nothing depends on this.</li>"}</ul>
    ${target.type === "npm package" || target.type === "file" ? `
      <section><h3>Code that uses it <span>${result.seeds.length}</span></h3>
      <ul class="items">${result.seeds.map((s) => `<li><button class="item" data-t="${esc(s.id)}">${esc(s.name)}</button> <span class="meta">${esc(s.kind)}, ${esc(s.file)}:${s.line}</span></li>`).join("")}</ul></section>` : ""}
    <section><h3>Routes that change <span>${result.routes.length}</span></h3>
      ${result.routes.length ? `<ul class="items">${result.routes.map((r) => `<li><button class="item route-name" data-t="${esc(r.name)}">${esc(r.name)}</button><span class="chain">${chain(r)}</span></li>`).join("")}</ul>` : `<p class="none">No screen reaches this code.</p>`}
    </section>
    <section><h3>Tests to run <span>${result.tests.length}</span></h3>
      ${result.tests.length ? `<ul class="items">${result.tests.map((t) => `<li><span class="test-name">${esc(t.file)}</span><span class="chain">${chain(t)}</span></li>`).join("")}</ul>` : `<p class="none warn">No test reaches this code.</p>`}
    </section>
    <section><h3>Dependent code <span>${result.symbols.length}</span></h3>
      ${result.symbols.length ? [...byHop].map(([hop, syms]) => `<p class="hop-label">${hop === 1 ? "1 hop" : `${hop} hops`}</p><ul class="items">${syms.map((s) => `<li><button class="item" data-t="${esc(s.id)}">${esc(s.name)}</button> <span class="meta">${esc(s.kind)}, ${esc(s.file)}:${s.line}</span></li>`).join("")}</ul>`).join("") : `<p class="none">Nothing else depends on it.</p>`}
    </section>
    ${target.others?.length ? `<p class="none" style="margin-top:16px">Also named this: ${target.others.map((o) => `<button class="item" data-t="${esc(o)}">${esc(o)}</button>`).join(", ")}</p>` : ""}`;
  bindItems();
}

function verdict(result) {
  const n = result.routes.length;
  const t = result.tests.length;
  const screens = n === 0 ? "No screen changes." : n === 1 ? "1 screen changes." : `${n} screens change.`;
  const tests = t === 0 ? "No test covers it." : t === 1 ? "1 test covers it." : `${t} tests cover it.`;
  return `${screens} ${tests}`;
}

function bindItems() {
  panel().querySelectorAll("[data-t]").forEach((b) => b.addEventListener("click", () => select(b.dataset.t)));
}

function fillDatalist() {
  const names = new Set();
  for (const r of rows("MATCH (s:Symbol) WHERE NOT s:Test RETURN s.name AS v")) names.add(r.v);
  for (const r of rows("MATCH (r:Route) RETURN r.path AS v")) names.add(r.v);
  for (const r of rows("MATCH (p:Package)<-[:USES_PACKAGE]-() RETURN DISTINCT p.name AS v")) names.add(r.v);
  for (const r of rows("MATCH (f:File) WHERE NOT f.isTest RETURN f.path AS v")) names.add(r.v);
  document.getElementById("targets").innerHTML = [...names].sort().map((v) => `<option value="${esc(v)}">`).join("");
}

function setupConsole() {
  const examples = [
    ["Routes that pull in zustand", "MATCH (r:Route)-[:RENDERS|CALLS*1..8]->(:Symbol)-[:USES_PACKAGE]->(:Package {name: 'zustand'})\nRETURN DISTINCT r.path AS route"],
    ["Code no test reaches", "MATCH (s:Symbol)\nWHERE s.kind IN ['component', 'hook', 'function']\n  AND NOT EXISTS { MATCH (:Test)-[:RENDERS|CALLS|REFERENCES*1..8]->(s) }\nRETURN s.kind AS kind, s.name AS name, s.file AS file\nORDER BY kind, name"],
    ["npm packages per route", "MATCH (r:Route)-[:RENDERS|CALLS*1..8]->(:Symbol)-[:USES_PACKAGE]->(p:Package)\nRETURN r.path AS route, collect(DISTINCT p.name) AS packages\nORDER BY route"],
    ["Most rendered components", "MATCH (c:Symbol {kind: 'component'})<-[r:RENDERS]-()\nRETURN c.name AS component, count(r) AS renderedBy\nORDER BY renderedBy DESC"],
  ];
  const area = document.getElementById("cypher");
  area.value = examples[0][1];
  const box = document.getElementById("examples");
  for (const [label, q] of examples) {
    const b = document.createElement("button");
    b.className = "example";
    b.type = "button";
    b.textContent = label;
    b.addEventListener("click", () => {
      area.value = q;
      execute();
    });
    box.append(b);
  }
  document.getElementById("run").addEventListener("click", execute);
  area.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) execute();
  });
}

function execute() {
  const out = document.getElementById("result");
  const t = performance.now();
  const res = JSON.parse(db.execute(document.getElementById("cypher").value, null));
  if (res.error) {
    out.innerHTML = `<p class="err">${esc(res.error)}</p>`;
    return;
  }
  const ms = (performance.now() - t).toFixed(1);
  const cell = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
  out.innerHTML = `<p class="meta">${res.rows.length} row${res.rows.length === 1 ? "" : "s"} in ${ms} ms</p>
    <table><thead><tr>${res.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
    <tbody>${res.rows.map((r) => `<tr>${res.columns.map((c) => `<td>${esc(cell(r[c]))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function panel() {
  return document.getElementById("panel");
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

function cssEsc(s) {
  return String(s).replace(/["\\]/g, "\\$&");
}

function hexAlpha(hex, a) {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
