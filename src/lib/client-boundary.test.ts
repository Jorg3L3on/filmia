import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import ts from "typescript";

/**
 * FIL-54 · no secret can reach the browser. Next.js inlines only `NEXT_PUBLIC_*` into client
 * bundles, so today a secret read in shared code comes out empty; this test keeps it from being
 * there at all. It follows every value import (type-only imports are erased and skipped; server
 * actions become RPC stubs and stop the walk) from each "use client" file, and fails when that
 * graph reaches the database client or any module that reads a non-public env var.
 *
 * `server-only` would do this at build time, but it is not installed (Next resolves it) and the
 * tests and scripts run under tsx, which would throw on it; this check runs with `npm test`.
 */

const SRC = path.resolve(import.meta.dirname, "..");

/** Env vars that are fine in a client bundle: Next inlines or defines them. */
const PUBLIC_ENV = /^(NODE_ENV|NEXT_RUNTIME|NEXT_PUBLIC_[A-Z0-9_]+)$/;

/** Modules that must never enter a client bundle, whatever they read. */
const SERVER_MODULES = [
  "db/index.ts",
  "db/schema.ts",
  "lib/database-url.ts",
  "lib/tmdb.ts",
  "lib/omdb.ts",
  "lib/ai/store.ts",
  "lib/adn/store.ts",
  "lib/adn/reader.ts",
  "lib/lectura/store.ts",
  "lib/sesion/candidates.ts",
  "lib/lab/run.ts",
  "lib/lists.ts",
].map((file) => path.join(SRC, file));

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)],
  );

const sourceFiles = walk(SRC).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));

const resolveSpecifier = (from: string, specifier: string): string | null => {
  let base: string;
  if (specifier.startsWith("@/")) base = path.join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier);
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
};

type Parsed = { directive: string | null; imports: string[]; envReads: string[] };
const parsedCache = new Map<string, Parsed>();

const parse = (file: string): Parsed => {
  const cached = parsedCache.get(file);
  if (cached) return cached;
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const first = source.statements[0];
  const directive =
    first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression) ? first.expression.text : null;
  const imports: string[] = [];
  const envReads: string[] = [];
  const add = (specifier: string) => {
    const resolved = resolveSpecifier(file, specifier);
    if (resolved) imports.push(resolved);
  };
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const typeOnly =
        clause?.isTypeOnly ||
        (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((element) => element.isTypeOnly));
      if (!typeOnly) add(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!node.isTypeOnly) add(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      add(node.arguments[0].text);
    } else if (ts.isPropertyAccessExpression(node) && node.expression.getText(source) === "process.env") {
      envReads.push(node.name.text);
    } else if (ts.isElementAccessExpression(node) && node.expression.getText(source) === "process.env") {
      envReads.push("<dynamic>");
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const parsed = { directive, imports, envReads };
  parsedCache.set(file, parsed);
  return parsed;
};

const rel = (file: string) => path.relative(SRC, file);

/** Every module a client bundle pulls in, with the chain that brought it. */
const clientGraph = () => {
  const reached = new Map<string, string[]>();
  const queue: string[] = [];
  for (const file of sourceFiles) {
    if (parse(file).directive === "use client") {
      reached.set(file, [file]);
      queue.push(file);
    }
  }
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const dependency of parse(file).imports) {
      if (reached.has(dependency) || parse(dependency).directive === "use server") continue;
      reached.set(dependency, [...reached.get(file)!, dependency]);
      queue.push(dependency);
    }
  }
  return reached;
};

describe("client bundle boundary (FIL-54)", () => {
  const graph = clientGraph();
  const chain = (file: string) => graph.get(file)!.map(rel).join(" → ");

  it("finds the client components (the walk is not vacuous)", () => {
    assert.ok([...graph.keys()].filter((file) => parse(file).directive === "use client").length > 100);
  });

  it("no client component reaches the database client, TMDB/OMDb fetchers or the AI reader", () => {
    const leaks = SERVER_MODULES.filter((file) => graph.has(file)).map(chain);
    assert.deepEqual(leaks, [], `server modules in a client bundle:\n${leaks.join("\n")}`);
  });

  it("no module in a client bundle reads a non-public env var", () => {
    const leaks = [...graph.keys()].flatMap((file) =>
      parse(file)
        .envReads.filter((name) => !PUBLIC_ENV.test(name))
        .map((name) => `process.env.${name} via ${chain(file)}`),
    );
    assert.deepEqual(leaks, [], `secrets readable from a client bundle:\n${leaks.join("\n")}`);
  });

  it("the walk catches a leak when there is one", () => {
    const tmdb = path.join(SRC, "lib/tmdb.ts");
    assert.ok(parse(tmdb).envReads.includes("TMDB_API_KEY"));
    assert.ok(parse(path.join(SRC, "lib/streaming-platforms.ts")).imports.every((file) => file !== tmdb));
  });
});
