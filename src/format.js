const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const c = {
  bold: paint("1"),
  dim: paint("2"),
  red: paint("31"),
  green: paint("32"),
  yellow: paint("33"),
  blue: paint("34"),
  magenta: paint("35"),
  cyan: paint("36"),
};

const RISK_COLOR = { HIGH: c.red, MEDIUM: c.yellow, LOW: c.green, NONE: c.dim };

export function formatChain(chain, via) {
  if (!chain?.length) return "";
  let out = chain[0];
  for (let i = 1; i < chain.length; i++) out += ` ${c.dim(`-${via[i - 1]}->`)} ${chain[i]}`;
  return out;
}

export function formatImpact(target, result) {
  const lines = [];
  const risk = RISK_COLOR[result.risk.level] ?? c.dim;
  lines.push(`${c.bold("Blast radius")} of ${c.cyan(target.name)} ${c.dim(`(${target.type})`)}   risk ${risk(c.bold(result.risk.level))}`);
  for (const r of result.risk.reasons) lines.push(`  ${c.dim("•")} ${r}`);

  if (result.seeds.length > 1 || target.type !== "symbol") {
    lines.push("", c.bold(`Changed code (${result.seeds.length})`));
    for (const s of result.seeds) lines.push(`  ${s.name} ${c.dim(`${s.kind}  ${s.file}:${s.line}`)}`);
  }

  lines.push("", c.bold(`Routes users will see change (${result.routes.length})`));
  if (!result.routes.length) lines.push(c.dim("  none"));
  for (const r of result.routes) lines.push(`  ${c.magenta(r.path.padEnd(16))} ${c.dim("via")} ${formatChain(r.chain, r.via)}`);

  lines.push("", c.bold(`Tests to run (${result.tests.length})`));
  if (!result.tests.length) lines.push(c.yellow("  none reach this code"));
  for (const t of result.tests) lines.push(`  ${c.green(t.file)}`);

  lines.push("", c.bold(`Dependent code (${result.symbols.length} symbols in ${result.files.length} files)`));
  const byHop = new Map();
  for (const s of result.symbols) {
    if (!byHop.has(s.hops)) byHop.set(s.hops, []);
    byHop.get(s.hops).push(s);
  }
  for (const [hops, syms] of byHop) {
    lines.push(c.dim(`  ${hops} hop${hops > 1 ? "s" : ""}`));
    for (const s of syms) lines.push(`    ${s.name.padEnd(18)} ${c.dim(`${s.kind.padEnd(9)} ${s.file}:${s.line}`)}`);
  }
  return lines.join("\n");
}

export function formatTable(rows) {
  if (!rows.length) return c.dim("(no rows)");
  const cols = Object.keys(rows[0]);
  const cell = (v) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
  const widths = cols.map((col) => Math.min(60, Math.max(col.length, ...rows.map((r) => cell(r[col]).length))));
  const fmt = (vals) => vals.map((v, i) => v.slice(0, widths[i]).padEnd(widths[i])).join("  ");
  return [c.bold(fmt(cols)), c.dim(fmt(widths.map((w) => "-".repeat(w)))), ...rows.map((r) => fmt(cols.map((col) => cell(r[col]))))].join("\n");
}
