---
name: blast-radius
description: Check what a code change will break before and after editing a React or React Native TypeScript repo. Use when about to modify a shared component, hook, function, type or npm dependency, when asked "what uses X" or "what does this affect", and before declaring an edit done, to know which routes to check and which tests to run.
---

# Blast Radius

A Relate graph of the repo (files, symbols, routes, tests, npm packages) answers "what depends on this?" with multi-hop traversals.

## Before editing shared code

Call the `blast_impact` MCP tool (or `node bin/blast.js impact <target> --json`) with the symbol, file, package or route you are about to change.

- `risk.level` HIGH: tell the user which routes are affected before you edit, and keep the public signature stable unless asked.
- `routes[].why` is the dependency chain. Quote it when explaining impact.
- `testsToRun` lists the test files that reach the code. Empty means nothing tests it: say so.

## After editing

Call `blast_diff` (or `node bin/blast.js diff --json`). It re-indexes, maps your git diff to changed symbols and returns the combined radius. Run every file in `testsToRun`.

## Other questions

- "Why does /checkout depend on formatPrice?": `blast_why` with from and to.
- "What does this screen use?": `blast_deps`.
- "What is risky to refactor?": `blast_hotspots`.
- Anything else: `blast_cypher` with read-only Cypher. Schema is in the tool description.

## Keep the graph fresh

After creating, renaming or deleting files, call `blast_reindex`. Indexing a few hundred files takes about a second.
