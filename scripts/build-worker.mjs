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

await build({
  entryPoints: ["api/_handler.ts"],
  outfile: "api/_bundle.mjs",
  bundle: true,
  format: "esm",
  target: "node22",
  platform: "node",
  external: ["node:*"],
  minify: false,
  sourcemap: false,
});

console.log("Worker bundled to .deploy/worker.js and Vercel API bundled to api/_bundle.mjs");
