import { build } from "esbuild";
import { cp, mkdir } from "node:fs/promises";

const out = "dist/client";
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
