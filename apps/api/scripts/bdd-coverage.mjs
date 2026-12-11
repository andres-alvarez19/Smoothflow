// Ejecuta los escenarios BDD (Cucumber) midiendo cobertura de apps/api/src y deja
// el reporte en apps/api/coverage-bdd/lcov.info, listo para importarlo en SonarQube.
//
// Requiere la base de datos de pruebas levantada: pnpm bdd:db:up
//
// c8 mide con V8 y reporta como ejecutable cada línea del archivo (también
// comentarios y líneas en blanco), lo que distorsiona los porcentajes en SonarQube.
// Por eso, después de medir, se conservan solo las líneas donde empieza una
// sentencia ejecutable (según el AST de TypeScript), que es lo que cuenta Vitest.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const apiDir = fileURLToPath(new URL("../", import.meta.url));
const repoRoot = path.resolve(apiDir, "../..");
const reportsDir = path.join(apiDir, "coverage-bdd");
const lcovFile = path.join(reportsDir, "lcov.info");

fs.rmSync(reportsDir, { recursive: true, force: true });

const run = spawnSync(
  process.execPath,
  [
    require.resolve("c8/bin/c8.js"),
    "--reporter=lcovonly",
    `--reports-dir=${reportsDir}`,
    "--include=apps/api/src/**",
    "--exclude=apps/api/src/**/*.test.ts",
    "--exclude=apps/api/src/test-support/**",
    "--all",
    "--src=apps/api/src",
    process.execPath,
    path.join(apiDir, "scripts/run-bdd.mjs"),
  ],
  { cwd: repoRoot, stdio: "inherit" },
);
if (run.status !== 0) process.exit(run.status ?? 1);

const NON_EXECUTABLE = new Set([
  ts.SyntaxKind.Block,
  ts.SyntaxKind.EmptyStatement,
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.ClassDeclaration,
  ts.SyntaxKind.InterfaceDeclaration,
  ts.SyntaxKind.TypeAliasDeclaration,
  ts.SyntaxKind.EnumDeclaration,
  ts.SyntaxKind.ModuleDeclaration,
  ts.SyntaxKind.ImportDeclaration,
  ts.SyntaxKind.ExportDeclaration,
  ts.SyntaxKind.ImportEqualsDeclaration,
  ts.SyntaxKind.ExportAssignment,
]);

function executableLines(file) {
  const source = ts.createSourceFile(
    file,
    fs.readFileSync(file, "utf8"),
    ts.ScriptTarget.ES2022,
    true,
  );
  const lines = new Set();
  const visit = (node) => {
    const isStatement =
      node.kind >= ts.SyntaxKind.FirstStatement &&
      node.kind <= ts.SyntaxKind.LastStatement &&
      !NON_EXECUTABLE.has(node.kind);
    const isExpressionArrow = ts.isArrowFunction(node) && !ts.isBlock(node.body);
    if (isStatement || isExpressionArrow) {
      const target = isExpressionArrow ? node.body : node;
      lines.add(source.getLineAndCharacterOfPosition(target.getStart(source)).line + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

const output = [];
let current = null;
let allowed = new Set();
let hits = [];
for (const raw of fs.readFileSync(lcovFile, "utf8").split("\n")) {
  const line = raw.trim();
  if (line.startsWith("SF:")) {
    current = line.slice(3);
    const absolute = path.join(repoRoot, current);
    allowed = fs.existsSync(absolute) ? executableLines(absolute) : new Set();
    hits = [];
  } else if (current && line.startsWith("DA:")) {
    const [lineNumber, count] = line.slice(3).split(",");
    if (allowed.has(Number(lineNumber))) hits.push([lineNumber, Number(count)]);
  } else if (current && line === "end_of_record") {
    output.push("TN:", `SF:${current}`);
    for (const [lineNumber, count] of hits) output.push(`DA:${lineNumber},${count}`);
    output.push(
      `LF:${hits.length}`,
      `LH:${hits.filter(([, count]) => count > 0).length}`,
      "end_of_record",
    );
    current = null;
  }
}
fs.writeFileSync(lcovFile, output.join("\n") + "\n");

const found = output.filter((l) => l.startsWith("LF:")).reduce((s, l) => s + Number(l.slice(3)), 0);
const hit = output.filter((l) => l.startsWith("LH:")).reduce((s, l) => s + Number(l.slice(3)), 0);
console.log(`[bdd-coverage] ${hit}/${found} líneas ejecutables cubiertas -> ${path.relative(repoRoot, lcovFile)}`);
