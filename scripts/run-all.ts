#!/usr/bin/env tsx
/**
 * Type-check and syntax-check chapters without executing model or tool calls.
 * Use --live for real-provider smoke tests with configured credentials.
 *
 *   npm test
 *   npm test -- s05 s12
 *   npm test -- --live s01
 */
import { spawn, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const TIMEOUT_MS = 180_000;

function chapterDirs(): { id: string; dir: string }[] {
  const all = fs
    .readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^s\d{2}_/.test(e.name))
    .map((e) => ({ id: e.name.slice(0, 3), dir: e.name }))
    .sort((a, b) => a.id.localeCompare(b.id));

  const wanted = process.argv.slice(2).filter((arg) => arg !== "--live");
  if (wanted.length === 0) return all;
  return all.filter((c) => wanted.includes(c.id));
}

function runChapter(dir: string): Promise<{ code: number | null; tail: string }> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--import", "tsx", path.join(dir, "code.ts")], {
      cwd: ROOT,
      env: process.env,
    });
    let out = "";
    child.stdout.on("data", (d) => (out += String(d)));
    child.stderr.on("data", (d) => (out += String(d)));
    // Feed a generic task then quit, in case the chapter runs a REPL.
    child.stdin.on("error", () => {}); // The model client may fail before it reads stdin.
    child.stdin.write("summarize the current directory\nq\n");
    child.stdin.end();

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve({ code: null, tail: out.slice(-400) });
    }, TIMEOUT_MS);

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, tail: out.slice(-400) });
    });
  });
}

function checkSyntax(file: string): { code: number | null; tail: string } {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  const result = spawnSync(process.execPath, ["--input-type=module", "--check"], {
    cwd: ROOT, encoding: "utf8", input: outputText,
  });
  return { code: result.status, tail: result.stderr || result.error?.message || "" };
}

async function main(): Promise<void> {
  const chapters = chapterDirs();
  if (chapters.length === 0) throw new Error("No matching chapters.");
  const typecheck = spawnSync(process.execPath, [path.join(ROOT, "node_modules/typescript/bin/tsc"), "--noEmit"], { cwd: ROOT, stdio: "inherit" });
  if (typecheck.status !== 0) process.exit(1);
  console.log(`Checking ${chapters.length} chapter(s) (${LIVE ? "real providers" : "syntax only; no model requests"})...\n`);
  let failed = 0;
  for (const c of chapters) {
    const file = path.join(ROOT, c.dir, "code.ts");
    if (!fs.existsSync(file)) {
      console.log(`  ✗ ${c.id} (${c.dir}) — missing code.ts`);
      failed++;
      continue;
    }
    const result = LIVE ? await runChapter(c.dir) : checkSyntax(file);
    const { code, tail } = result;
    if (code === 0) {
      console.log(`  ✓ ${c.id} (${c.dir})`);
    } else {
      failed++;
      console.log(`  ✗ ${c.id} (${c.dir}) — exit ${code === null ? "TIMEOUT" : code}`);
      if (tail.trim()) console.log(`      tail: ${tail.trim().split("\n").slice(-3).join(" | ")}`);
    }
  }
  console.log(`\n${chapters.length - failed}/${chapters.length} chapters passed.`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
