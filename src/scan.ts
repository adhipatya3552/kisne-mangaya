import { extract } from "./extract.ts";
import type { Reading } from "./domain.ts";
import type { Worker as OCR } from "tesseract.js";

async function code128(ctx: CanvasRenderingContext2D) {
  const { width: w, height: h } = ctx.canvas;
  const [{ default: Code128 }, { default: Bits }] = await Promise.all([
    import("@zxing/library/esm/core/oned/Code128Reader.js"),
    import("@zxing/library/esm/core/common/BitArray.js"),
  ]);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const found = new Set<string>();
  const reader = new Code128();
  for (let y = 4; y < h; y += Math.max(2, Math.floor(h / 90))) {
    const row = new Bits(w);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 380) row.set(x);
    }
    try {
      found.add(reader.decodeRow(y, row).getText().trim().toUpperCase());
    } catch {
      /* Most rows contain no barcode. */
    }
  }
  return [...found];
}
let worker: OCR | undefined,
  lang = "",
  idle = 0;
export function terminate() {
  window.clearTimeout(idle);
  if (worker) void worker.terminate();
  worker = undefined;
}
let queue = Promise.resolve();
export function scan(
  file: File,
  hi = false,
  source: "order" | "label" = "label",
): Promise<Reading> {
  const job = queue.then(() => recognize(file, hi, source));
  queue = job.then(
    () => {},
    () => {},
  );
  return job;
}
async function photo(file: File) {
  if (
    file.size > 10 * 1024 * 1024 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error("file");
  const head = Array.from(
    new Uint8Array(await file.slice(0, 12).arrayBuffer()),
  );
  if (!(
    (head[0] === 255 && head[1] === 216 && head[2] === 255) ||
    head.slice(0, 8).join() === "137,80,78,71,13,10,26,10" ||
    (String.fromCharCode(...head.slice(8)) === "WEBP" &&
      String.fromCharCode(...head.slice(0, 4)) === "RIFF")
  ))
    throw Error("file");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("file");
  });
  try {
    const { width: w, height: h } = bitmap;
    if (w * h > 40000000 || Math.min(w, h) < 48) throw Error("file");
    const scale = Math.min(2, 1900 / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return ctx;
  } finally {
    bitmap.close();
  }
}
async function recognize(file: File, hi: boolean, source: "order" | "label") {
  window.clearTimeout(idle);
  const ctx = await photo(file);
  const codes = await code128(ctx);
  const { createWorker, PSM } = await import("tesseract.js");
  const prefix = location.origin + "/ocr";
  const nextLang = hi ? "eng+hin" : "eng";
  if (lang !== nextLang) terminate();
  let timer = 0;
  const work = async () => {
    if (!worker) {
      const candidate = await createWorker(nextLang, 1, {
        workerPath: prefix + "/worker.min.js",
        workerBlobURL: false,
        corePath: prefix,
        langPath: prefix,
        cacheMethod: "none",
        errorHandler: () => {},
      });
      if (expired) {
        await candidate.terminate();
        throw Error("timeout");
      }
      worker = candidate;
      lang = nextLang;
    }
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      user_defined_dpi: "220",
    });
    const { data } = await worker.recognize(
      ctx.canvas,
      {},
      { text: true, blocks: true },
    );
    const lines = (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) => p.lines),
    );
    const result = extract(
      lines.map((l) => l.text.trim()).join("\n") || data.text,
      codes,
      lines.map((l) => l.confidence),
      source,
    );
    for (const index of result.evidence) {
      const line = lines[index];
      if (!line) continue;
      const { x0, y0, x1, y1 } = line.bbox;
      ctx.fillStyle = "rgba(246,190,0,.25)";
      ctx.fillRect(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12);
      ctx.strokeStyle = "#cc8d05";
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 - 6, y0 - 6, x1 - x0 + 12, y1 - y0 + 12);
    }
    return {
      ...result,
      photo: ctx.canvas.toDataURL("image/jpeg", 0.88),
      name: file.name,
      original: file,
      bilingual: hi,
    };
  };
  let expired = false;
  try {
    return await Promise.race([
      work(),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => {
          expired = true;
          terminate();
          reject(Error("timeout"));
        }, 45000);
      }),
    ]);
  } catch (err) {
    terminate();
    throw err;
  } finally {
    window.clearTimeout(timer);
    idle = window.setTimeout(terminate, 45000);
  }
}
