import { rm } from "node:fs/promises";
import * as esbuild from "esbuild";

/**
 * PI WEB loads a plugin's browser module as-is, without an import map, so the browser entry is
 * one self-contained file. lit is only a type import: templates come from the host's `html`.
 */
await rm("dist", { recursive: true, force: true });
await esbuild.build({
  entryPoints: ["src/pi-web-plugin.ts"],
  outfile: "dist/browser/pi-web-plugin.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  legalComments: "eof",
  logLevel: "info",
});
