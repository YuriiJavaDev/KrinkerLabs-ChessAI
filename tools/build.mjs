import { build } from "esbuild";
import { cp, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";

const out = "dist/client";
await mkdir(out, { recursive: true });
await build({ entryPoints: ["src/client/main.ts"], bundle: true, minify: true, format: "esm", outfile: `${out}/app.js` });
// The computer player runs in its own worker script.
await build({ entryPoints: ["src/engine/worker.ts"], bundle: true, minify: true, format: "iife", outfile: `${out}/engine-worker.js` });
await cp("src/client/index.html", `${out}/index.html`);
await cp("src/client/game.css", `${out}/game.css`);
// An optional opening book made from games (see tools/build-book.ts); the engine loads it if it is there.
// The server side for the site: the site's worker imports this one file (no packages to install there).
await build({ entryPoints: ["src/server/site-entry.ts"], bundle: true, format: "esm", platform: "browser", target: "es2022", outfile: "dist/server/chess-room.mjs" });
if (existsSync("data/book.json")) await cp("data/book.json", `${out}/book.json`);
