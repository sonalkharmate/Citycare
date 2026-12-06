import { build } from "esbuild";
import { mkdirSync } from "node:fs";

mkdirSync(".deploy", { recursive: true });

await build({
  entryPoints: ["worker/index.ts"],
  outfile: ".deploy/worker.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "neutral",
  minify: true,
  sourcemap: false,
});

console.log("Worker bundled to .deploy/worker.js");
