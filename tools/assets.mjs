import { mkdirSync, copyFileSync, readdirSync } from "node:fs";
mkdirSync("public/ocr", { recursive: true });
function install(path, name = path.split("/").pop()) {
  copyFileSync("node_modules/" + path, "public/ocr/" + name);
}
install("tesseract.js/dist/worker.min.js");
install("tesseract.js/dist/worker.min.js.LICENSE.txt");
for (const f of readdirSync("node_modules/tesseract.js-core"))
  if (f.endsWith("lstm.wasm.js")) install("tesseract.js-core/" + f);
for (const l of ["eng", "hin"])
  install(
    "@tesseract.js-data/" + l + "/4.0.0_best_int/" + l + ".traineddata.gz",
  );
