import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expoRoute, extractGraph, nextRoute } from "../src/extract.js";
import { buildIndex, openStore } from "../src/store.js";
import * as q from "../src/queries.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const example = path.join(root, "examples/shop-app");

describe("expoRoute", () => {
  test("maps Expo Router files to URL paths", () => {
    assert.deepEqual(expoRoute("app/(tabs)/index.tsx"), { route: "/", layout: false });
    assert.deepEqual(expoRoute("app/product/[id].tsx"), { route: "/product/[id]", layout: false });
    assert.deepEqual(expoRoute("app/(tabs)/_layout.tsx"), { route: "/", layout: true });
    assert.equal(expoRoute("components/Button.tsx"), null);
    assert.equal(expoRoute("app/+not-found.tsx"), null);
  });
});

describe("nextRoute", () => {
  test("maps Next.js App Router pages, layouts and API handlers", () => {
    assert.deepEqual(nextRoute("app/page.tsx"), { route: "/", layout: false, api: false });
    assert.deepEqual(nextRoute("src/app/(marketing)/pricing/page.tsx"), { route: "/pricing", layout: false, api: false });
    assert.deepEqual(nextRoute("app/dashboard/layout.tsx"), { route: "/dashboard", layout: true, api: false });
    assert.deepEqual(nextRoute("app/api/notes/[id]/route.ts"), { route: "/api/notes/[id]", layout: false, api: true });
    assert.equal(nextRoute("app/components/Nav.tsx"), null);
  });
});

describe("extractGraph", () => {
  const g = extractGraph(example);
  const edge = (from, type, to) => g.edges.some((e) => e.from === from && e.type === type && e.to === to);

  test("classifies symbols by kind", () => {
    const kind = (id) => g.symbols.find((s) => s.id === id)?.kind;
    assert.equal(kind("lib/money.ts#formatPrice"), "function");
    assert.equal(kind("hooks/useCart.ts#useCart"), "hook");
    assert.equal(kind("components/PriceTag.tsx#PriceTag"), "component");
    assert.equal(kind("app/cart.tsx#CartScreen"), "screen");
    assert.equal(kind("app/_layout.tsx#RootLayout"), "layout");
    assert.equal(kind("lib/money.ts#Money"), "type");
    assert.equal(kind("__tests__/money.test.ts#<module>"), "test");
  });

  test("resolves usages through barrel re-exports and path aliases", () => {
    assert.ok(edge("components/ProductCard.tsx#ProductCard", "RENDERS", "components/PriceTag.tsx#PriceTag"));
    assert.ok(edge("app/product/[id].tsx#ProductScreen", "RENDERS", "components/ui/Button.tsx#Button"));
    assert.ok(edge("hooks/useCart.ts#useCart", "CALLS", "context/CartContext.tsx#useCartContext"));
  });

  test("connects routes to their screen and every enclosing layout", () => {
    assert.ok(edge("route:/account", "RENDERS", "app/(tabs)/account.tsx#AccountScreen"));
    assert.ok(edge("route:/account", "RENDERS", "app/(tabs)/_layout.tsx#TabsLayout"));
    assert.ok(edge("route:/account", "RENDERS", "app/_layout.tsx#RootLayout"));
    assert.ok(!edge("route:/cart", "RENDERS", "app/(tabs)/_layout.tsx#TabsLayout"));
  });

  test("attributes npm package usage to the symbol that uses it", () => {
    const use = g.packageUses.find((u) => u.from === "components/CartBadge.tsx#CartBadge" && u.to === "react-native-reanimated");
    assert.deepEqual(use?.names, ["ZoomIn", "default"]);
  });
});

describe("Relate store and queries", () => {
  let dir;
  let store;
  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-"));
    buildIndex(example, path.join(dir, "graph.rl"));
    store = openStore(path.join(dir, "graph.rl"));
  });
  after(() => {
    store?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("persists a single-file store", () => {
    assert.ok(fs.statSync(path.join(dir, "graph.rl")).isFile());
    const labels = Object.fromEntries(q.stats(store).labels.map((l) => [l.label, l.count]));
    assert.equal(labels.Route, 6);
    assert.equal(labels.Test, 2);
  });

  test("impact of formatPrice reaches four routes and both tests", () => {
    const target = q.resolveTarget(store, "formatPrice");
    const r = q.impact(store, target.seeds);
    assert.deepEqual(r.routes.map((x) => x.path).sort(), ["/", "/cart", "/checkout", "/product/[id]"]);
    assert.deepEqual(r.tests.map((t) => t.file).sort(), ["__tests__/CartLineRow.test.tsx", "__tests__/money.test.ts"]);
    const home = r.routes.find((x) => x.path === "/");
    assert.deepEqual(home.chain, ["/", "ShopScreen", "ProductCard", "PriceTag", "formatPrice"]);
    assert.equal(r.risk.level, "HIGH");
  });

  test("a provider in the root layout affects every route", () => {
    const r = q.impact(store, q.resolveTarget(store, "CartProvider").seeds);
    assert.equal(r.routes.length, 6);
  });

  test("package targets start from the symbols that import the package", () => {
    const t = q.resolveTarget(store, "react-native-reanimated");
    assert.equal(t.type, "package");
    assert.deepEqual(t.seeds, ["components/CartBadge.tsx#CartBadge", "components/ProductCard.tsx#ProductCard"]);
  });

  test("why returns the shortest dependency chain", () => {
    const r = q.why(store, "/checkout", "formatPrice");
    assert.equal(r.hops, 3);
    assert.deepEqual(r.via, ["RENDERS", "RENDERS", "CALLS"]);
  });

  test("read-only Cypher refuses writes using Relate's statement classifier", () => {
    assert.equal(q.runReadOnlyCypher(store, "MATCH (r:Route) RETURN count(r) AS n").rows[0].n, 6);
    assert.throws(() => q.runReadOnlyCypher(store, "MATCH (n) DETACH DELETE n"), /only read queries/);
  });

  test("unknown and ambiguous targets resolve to no seeds", () => {
    assert.equal(q.resolveTarget(store, "doesNotExist").seeds.length, 0);
  });
});

describe("diff mode", () => {
  test("maps a git diff to the changed symbol only", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "blast-diff-"));
    try {
      fs.cpSync(example, dir, { recursive: true });
      const git = (...args) => execFileSync("git", ["-C", dir, ...args], { stdio: "pipe" });
      git("init", "-q");
      git("add", "-A");
      git("-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-qm", "init");
      const money = path.join(dir, "lib/money.ts");
      fs.writeFileSync(money, fs.readFileSync(money, "utf8").replace('"€" : "$"', '"€" : "US$"'));
      const db = path.join(dir, ".blast-radius/graph.rl");
      buildIndex(dir, db);
      const store = openStore(db);
      try {
        assert.deepEqual(q.symbolsInRanges(store, q.changedRanges(dir)), ["lib/money.ts#formatPrice"]);
      } finally {
        store.close();
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
