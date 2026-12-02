import { build } from "esbuild";
import { cp, mkdir, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const out = "dist/client";
const engineRoot = "node_modules/stockfish";

async function listFiles(dir) {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(path)));
    else files.push(path);
  }
  return files;
}

/** Picks the single-thread build (it needs no special server headers), preferring the lite one. */
function pickScript(files) {
  const scripts = files.filter((f) => f.endsWith(".js") && /single/i.test(f) && !/no-?worker/i.test(f));
  return scripts.find((f) => /lite/i.test(f)) ?? scripts[0];
}

/** A missing engine must not break the build: the computer mode is simply switched off. */
async function copyEngine() {
  if (!existsSync(engineRoot)) return console.warn("Stockfish package not installed, the computer mode is off.");
  const files = await listFiles(engineRoot);
  const script = pickScript(files);
  if (!script) return console.warn("No single-thread Stockfish build found; files seen:", files.join(", "));
  const dir = dirname(script);
  const stem = basename(script, ".js");
  const target = join(out, "stockfish");
  await mkdir(target, { recursive: true });
  const parts = files.filter((f) => dirname(f) === dir && (basename(f).startsWith(stem) || f.endsWith(".nnue")));
  const licenses = files.filter((f) => dirname(f) === engineRoot && /^(copying|license)/i.test(basename(f)));
  for (const file of [...parts, ...licenses]) await cp(file, join(target, basename(file)));
  await writeFile(join(target, "engine.json"), JSON.stringify({ script: basename(script) }));
  console.log("Stockfish copied:", parts.map((f) => basename(f)).join(", "));
}

await mkdir(out, { recursive: true });
await build({
  entryPoints: ["src/client/main.ts"],
  bundle: true,
  minify: true,
  format: "esm",
  outfile: `${out}/app.js`,
});
await cp("src/client/index.html", `${out}/index.html`);
await cp("src/client/game.css", `${out}/game.css`);
await copyEngine().catch((error) => console.warn("Stockfish copy failed:", error.message));
