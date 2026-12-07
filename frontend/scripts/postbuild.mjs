import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "..", "out");

if (!fs.existsSync(outDir)) {
  throw new Error(`Static export output directory not found: ${outDir}`);
}

const indexHtml = path.join(outDir, "index.html");
const fallbackHtml = path.join(outDir, "404.html");
if (!fs.existsSync(indexHtml)) {
  throw new Error(`Missing index.html in ${outDir}`);
}

fs.copyFileSync(indexHtml, fallbackHtml);
fs.writeFileSync(path.join(outDir, ".nojekyll"), "", "utf8");
console.log("postbuild: wrote out/404.html and out/.nojekyll");
