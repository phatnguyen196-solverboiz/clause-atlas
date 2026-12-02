import { cp, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url)),
  out = path.join(root, "dist");
await rm(out, { recursive: true, force: true });
await cp(path.join(root, "site"), out, { recursive: true });
const vendor = path.join(out, "vendor");
await mkdir(vendor, { recursive: true });
async function copy(src, dest) {
  await cp(path.join(root, "node_modules", src), path.join(vendor, dest), {
    recursive: true,
  });
}
for (const f of ["pdf.mjs", "pdf.worker.mjs"])
  await copy("pdfjs-dist/build/" + f, f);
for (const [s, d] of [
  ["cmaps", "cmaps"],
  ["standard_fonts", "fonts"],
  ["wasm", "wasm"],
  ["LICENSE", "pdfjs-LICENSE"],
])
  await copy("pdfjs-dist/" + s, d);
for (const f of [
  "tesseract.min.js",
  "worker.min.js",
  "tesseract.min.js.LICENSE.txt",
  "worker.min.js.LICENSE.txt",
])
  await copy("tesseract.js/dist/" + f, f);
await copy("tesseract.js/LICENSE.md", "tesseract-LICENSE.md");
await copy("tesseract.js-core/LICENSE", "ocr/LICENSE");
for (const core of [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
])
  await copy("tesseract.js-core/" + core, "ocr/" + core);
for (const lang of ["vie", "eng"])
  await copy(
    "@tesseract.js-data/" +
      lang +
      "/4.0.0_best_int/" +
      lang +
      ".traineddata.gz",
    "lang/" + lang + ".traineddata.gz",
  );
console.log("Static app built in dist/");
