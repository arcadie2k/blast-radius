import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const SOURCE_RE = /\.(tsx?|jsx?|mjs|cjs)$/;
const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", ".expo", ".next", "coverage", ".blast-radius", "ios", "android"]);
const TEST_RE = /(^|\/)(__tests__|__mocks__)\/|\.(test|spec)\.[jt]sx?$/;

export function extractGraph(rootDir) {
  const root = path.resolve(rootDir);
  const { options, fileNames } = loadProject(root);
  const program = ts.createProgram(fileNames, options);
  const checker = program.getTypeChecker();
  const projectFiles = new Set(fileNames.map((f) => path.resolve(f)));
  const rel = (abs) => toPosix(path.relative(root, abs));
  const pkgJson = readJson(path.join(root, "package.json")) ?? {};
  const declaredPackages = {
    ...Object.fromEntries(Object.entries(pkgJson.devDependencies ?? {}).map(([n, v]) => [n, { version: v, dev: true }])),
    ...Object.fromEntries(Object.entries(pkgJson.dependencies ?? {}).map(([n, v]) => [n, { version: v, dev: false }])),
  };
  const routeOf = "expo-router" in declaredPackages ? expoRoute : "next" in declaredPackages ? nextRoute : () => null;

  const files = [];
  const symbols = new Map();
  const tsSymbolToId = new Map();
  const importBindings = new Map();
  const fileImports = [];
  const fileDeps = new Map();
  const edges = new Map();
  const packageUses = new Map();
  const routes = [];

  const sources = program.getSourceFiles().filter((sf) => projectFiles.has(path.resolve(sf.fileName)));

  for (const sf of sources) {
    const filePath = rel(sf.fileName);
    const isTest = TEST_RE.test(filePath);
    const routeInfo = routeOf(filePath);
    files.push({
      path: filePath,
      loc: sf.getLineAndCharacterOfPosition(sf.end).line + 1,
      isTest,
      layer: filePath.includes("/") ? filePath.split("/")[0] : ".",
      route: routeInfo?.route ?? null,
      isLayout: routeInfo?.layout ?? false,
    });

    for (const stmt of sf.statements) {
      collectImport(sf, stmt, filePath);
      for (const decl of topLevelDeclarations(stmt)) {
        const id = `${filePath}#${decl.name}`;
        if (symbols.has(id)) continue;
        const start = sf.getLineAndCharacterOfPosition(decl.node.getStart(sf)).line + 1;
        const end = sf.getLineAndCharacterOfPosition(decl.node.end).line + 1;
        symbols.set(id, {
          id,
          name: decl.name,
          kind: classify(decl),
          file: filePath,
          line: start,
          endLine: end,
          exported: decl.exported,
          isDefault: decl.isDefault,
          signature: signatureOf(decl.node, sf),
        });
        const tsSym = decl.nameNode ? checker.getSymbolAtLocation(decl.nameNode) : checker.getSymbolAtLocation(decl.node);
        if (tsSym) tsSymbolToId.set(tsSym, id);
        if (decl.isDefault) {
          const fileSym = checker.getSymbolAtLocation(sf);
          const defaultExport = fileSym && checker.getExportsOfModule(fileSym).find((s) => s.escapedName === "default");
          if (defaultExport) tsSymbolToId.set(defaultExport, id);
        }
      }
    }

    if (routeInfo) {
      const own = [...symbols.values()].filter((s) => s.file === filePath);
      if (routeInfo.api) {
        const handlers = own.filter((s) => s.exported && /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(s.name));
        for (const h of handlers) h.kind = "handler";
        if (handlers.length) routes.push({ id: `route:${routeInfo.route}`, path: routeInfo.route, file: filePath, entries: handlers.map((h) => h.id), api: true });
      } else {
        const screen = own.find((s) => s.isDefault);
        if (screen) {
          if (routeInfo.layout) screen.kind = "layout";
          else {
            screen.kind = "screen";
            routes.push({ id: `route:${routeInfo.route}`, path: routeInfo.route, file: filePath, entries: [screen.id] });
          }
        }
      }
    }
  }

  for (const route of routes) {
    for (const entry of route.entries) addEdge(route.id, "Route", route.api ? "CALLS" : "RENDERS", entry, "Symbol");
    if (route.api) continue;
    for (const layout of [...symbols.values()].filter((s) => s.kind === "layout")) {
      const layoutDir = path.posix.dirname(layout.file);
      if (route.file.startsWith(layoutDir + "/")) addEdge(route.id, "Route", "RENDERS", layout.id, "Symbol");
    }
  }

  for (const sf of sources) {
    const filePath = rel(sf.fileName);
    const isTest = TEST_RE.test(filePath);
    const moduleId = `${filePath}#<module>`;
    const visit = (node, owner) => {
      if (owner === null && node.parent === sf) {
        const decls = topLevelDeclarations(node);
        if (decls.length) {
          for (const d of decls) walk(d.node, `${filePath}#${d.name}`, d.nameNode);
          return;
        }
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
      }
      if (ts.isIdentifier(node)) handleIdentifier(node, owner ?? moduleId, filePath, isTest, sf);
      ts.forEachChild(node, (child) => visit(child, owner));
    };
    const walk = (node, owner, skipName) => {
      const inner = (n) => {
        if (n === skipName) return;
        if (ts.isIdentifier(n)) handleIdentifier(n, owner, filePath, isTest, sf);
        ts.forEachChild(n, inner);
      };
      inner(node);
    };
    ts.forEachChild(sf, (n) => visit(n, null));
  }

  return {
    root,
    files,
    symbols: [...symbols.values()],
    routes,
    packages: buildPackages(),
    fileImports,
    fileDeps: [...fileDeps.values()],
    edges: [...edges.values()],
    packageUses: [...packageUses.values()].map((u) => ({ ...u, names: [...u.names].sort() })),
  };

  function collectImport(sf, stmt, filePath) {
    const isImport = ts.isImportDeclaration(stmt);
    const isReexport = ts.isExportDeclaration(stmt) && stmt.moduleSpecifier;
    if (!isImport && !isReexport) return;
    const spec = stmt.moduleSpecifier.text;
    const resolved = ts.resolveModuleName(spec, sf.fileName, options, ts.sys).resolvedModule;
    const target = resolved && projectFiles.has(path.resolve(resolved.resolvedFileName)) ? rel(resolved.resolvedFileName) : null;
    const typeOnly = Boolean(isImport ? stmt.importClause?.isTypeOnly : stmt.isTypeOnly);
    if (target) {
      fileImports.push({ from: filePath, to: target, typeOnly, reexport: Boolean(isReexport) });
      return;
    }
    if (spec.startsWith(".") || spec.startsWith("/")) return;
    const pkg = packageName(spec);
    const key = `${filePath}|${pkg}`;
    if (!fileDeps.has(key)) fileDeps.set(key, { from: filePath, to: pkg, specifiers: new Set() });
    fileDeps.get(key).specifiers.add(spec);
    if (!isImport || !stmt.importClause) return;
    const clause = stmt.importClause;
    const bind = (nameNode, imported) => {
      const s = checker.getSymbolAtLocation(nameNode);
      if (s) importBindings.set(s, { pkg, imported });
    };
    if (clause.name) bind(clause.name, "default");
    const nb = clause.namedBindings;
    if (nb && ts.isNamespaceImport(nb)) bind(nb.name, "*");
    if (nb && ts.isNamedImports(nb)) for (const el of nb.elements) bind(el.name, (el.propertyName ?? el.name).text);
  }

  function handleIdentifier(node, ownerId, filePath, isTest, sf) {
    const raw = checker.getSymbolAtLocation(node);
    if (!raw) return;
    const binding = importBindings.get(raw);
    if (binding) {
      ensureOwner(ownerId, filePath, isTest, sf);
      const key = `${ownerId}|${binding.pkg}`;
      if (!packageUses.has(key)) packageUses.set(key, { from: ownerId, to: binding.pkg, names: new Set() });
      packageUses.get(key).names.add(binding.imported);
      return;
    }
    let target = raw;
    if (target.flags & ts.SymbolFlags.Alias) {
      try {
        target = checker.getAliasedSymbol(target);
      } catch {
        return;
      }
    }
    const targetId = tsSymbolToId.get(target) ?? tsSymbolToId.get(raw);
    if (!targetId || targetId === ownerId) return;
    ensureOwner(ownerId, filePath, isTest, sf);
    addEdge(ownerId, "Symbol", edgeType(node), targetId, "Symbol");
  }

  function ensureOwner(ownerId, filePath, isTest, sf) {
    if (symbols.has(ownerId)) return;
    symbols.set(ownerId, {
      id: ownerId,
      name: isTest ? path.posix.basename(filePath) : `<module ${filePath}>`,
      kind: isTest ? "test" : "module",
      file: filePath,
      line: 1,
      endLine: sf.getLineAndCharacterOfPosition(sf.end).line + 1,
      exported: false,
      isDefault: false,
      signature: isTest ? `test file ${filePath}` : `module-level code in ${filePath}`,
    });
  }

  function addEdge(from, fromLabel, type, to, toLabel) {
    const key = `${from}|${type}|${to}`;
    const hit = edges.get(key);
    if (hit) hit.count += 1;
    else edges.set(key, { from, fromLabel, type, to, toLabel, count: 1 });
  }

  function buildPackages() {
    const names = new Set([...fileDeps.values()].map((d) => d.to));
    for (const n of Object.keys(declaredPackages)) names.add(n);
    return [...names].sort().map((name) => ({
      name,
      version: declaredPackages[name]?.version ?? null,
      dev: declaredPackages[name]?.dev ?? false,
      declared: name in declaredPackages,
    }));
  }
}

function edgeType(node) {
  let n = node;
  while (ts.isPropertyAccessExpression(n.parent) && n.parent.expression === n) n = n.parent;
  const p = n.parent;
  if ((ts.isJsxOpeningElement(p) || ts.isJsxSelfClosingElement(p) || ts.isJsxClosingElement(p)) && p.tagName === n) return "RENDERS";
  if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression === n) return "CALLS";
  if (ts.isTaggedTemplateExpression(p) && p.tag === n) return "CALLS";
  if (ts.isPropertyAccessExpression(n) && ts.isCallExpression(p) && p.expression === n) return "CALLS";
  return "REFERENCES";
}

function topLevelDeclarations(stmt) {
  const mods = ts.canHaveModifiers(stmt) ? ts.getModifiers(stmt) ?? [] : [];
  const exported = mods.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  const isDefault = mods.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
  if (ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)) {
    const name = stmt.name?.text ?? "default";
    return [{ name, nameNode: stmt.name, node: stmt, exported, isDefault, declKind: ts.isClassDeclaration(stmt) ? "class" : "function" }];
  }
  if (ts.isInterfaceDeclaration(stmt) || ts.isTypeAliasDeclaration(stmt) || ts.isEnumDeclaration(stmt)) {
    return [{ name: stmt.name.text, nameNode: stmt.name, node: stmt, exported, isDefault, declKind: ts.isEnumDeclaration(stmt) ? "enum" : "type" }];
  }
  if (ts.isVariableStatement(stmt)) {
    return stmt.declarationList.declarations
      .filter((d) => ts.isIdentifier(d.name))
      .map((d) => ({
        name: d.name.text,
        nameNode: d.name,
        node: d,
        exported,
        isDefault: false,
        declKind: d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) ? "function" : "const",
      }));
  }
  if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
    return [{ name: "default", nameNode: null, node: stmt, exported: true, isDefault: true, declKind: "const" }];
  }
  return [];
}

function classify(decl) {
  if (decl.declKind === "type" || decl.declKind === "enum" || decl.declKind === "class") return decl.declKind;
  if (/^use[A-Z0-9]/.test(decl.name)) return "hook";
  if (/^[A-Z]/.test(decl.name) && containsJsx(decl.node)) return "component";
  if (decl.declKind === "function") return "function";
  return "const";
}

function containsJsx(node) {
  let found = false;
  const visit = (n) => {
    if (found) return;
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n) || ts.isJsxFragment(n)) found = true;
    else ts.forEachChild(n, visit);
  };
  visit(node);
  return found;
}

function signatureOf(node, sf) {
  const text = node.getText(sf).split("\n")[0].trim();
  return text.length > 140 ? `${text.slice(0, 137)}...` : text;
}

export function expoRoute(filePath) {
  const m = filePath.match(/^(?:src\/)?app\/(.+)\.(tsx?|jsx?)$/);
  if (!m) return null;
  const parts = m[1].split("/");
  const last = parts[parts.length - 1];
  if (last.startsWith("+")) return null;
  const layout = last === "_layout";
  const segments = parts.filter((s) => !/^\(.*\)$/.test(s));
  if (layout || segments[segments.length - 1] === "index") segments.pop();
  return { route: "/" + segments.join("/"), layout };
}

export function nextRoute(filePath) {
  const m = filePath.match(/^(?:src\/)?app\/(?:(.*)\/)?(page|layout|route)\.(tsx?|jsx?)$/);
  if (!m) return null;
  const segments = (m[1] ?? "").split("/").filter((seg) => seg && !/^\(.*\)$/.test(seg) && !seg.startsWith("@"));
  return { route: "/" + segments.join("/"), layout: m[2] === "layout", api: m[2] === "route" };
}

function packageName(spec) {
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function loadProject(root) {
  const configPath = ts.findConfigFile(root, ts.sys.fileExists, "tsconfig.json");
  let options = {};
  let fileNames = [];
  if (configPath && path.dirname(configPath) === root) {
    const cfg = ts.readConfigFile(configPath, ts.sys.readFile);
    const parsed = ts.parseJsonConfigFileContent(cfg.config ?? {}, ts.sys, root);
    options = parsed.options;
    fileNames = parsed.fileNames;
  }
  if (!fileNames.length) fileNames = walkSources(root);
  fileNames = fileNames.filter((f) => !f.endsWith(".d.ts") && !toPosix(path.relative(root, f)).split("/").some((s) => IGNORED_DIRS.has(s)));
  return {
    options: { allowJs: true, jsx: ts.JsxEmit.ReactJSX, ...options, noEmit: true, skipLibCheck: true },
    fileNames,
  };
}

function walkSources(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSources(full, out);
    else if (SOURCE_RE.test(entry.name)) out.push(full);
  }
  return out;
}

function readJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}

function toPosix(p) {
  return p.split(path.sep).join("/");
}
