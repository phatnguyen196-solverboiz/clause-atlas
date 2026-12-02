import * as pdfjs from "./vendor/pdf.mjs";
import { fold } from "./search.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "./vendor/pdf.worker.mjs",
  import.meta.url,
).href;
const absolute = (part) => new URL(part, import.meta.url).href;
export function openPdf(data) {
  return pdfjs.getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: true,
    cMapUrl: absolute("./vendor/cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: absolute("./vendor/fonts/"),
    wasmUrl: absolute("./vendor/wasm/"),
  }).promise;
}
export async function pdfLines(page) {
  const view = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const rows = [];
  const items = content.items
    .filter((i) => i.str?.trim())
    .map((i) => {
      const m = pdfjs.Util.transform(view.transform, i.transform);
      return {
        text: i.str.trim(),
        x: m[4] / view.width,
        y: (m[5] - Math.hypot(m[2], m[3])) / view.height,
        h: Math.hypot(m[2], m[3]) / view.height,
        w: i.width / view.width,
      };
    })
    .sort((a, b) => a.y - b.y || a.x - b.x);
  for (const item of items) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - item.y) < Math.min(row[0].h, item.h) * 0.55)
      row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let text = "";
    for (const [i, v] of row.entries()) {
      const last = row[i - 1];
      text += (i ? (v.x - last.x - last.w > 0.05 ? " | " : " ") : "") + v.text;
    }
    return {
      text,
      x: Math.min(...row.map((v) => v.x)),
      y: row[0].y,
      bottom: Math.max(...row.map((v) => v.y + v.h)),
      right: Math.max(...row.map((v) => v.x + v.w)),
    };
  });
}
export async function drawPage(page, scale) {
  const natural = page.getViewport({ scale: 1 });
  const limited = Math.min(
    scale,
    2200 / Math.max(natural.width, natural.height),
  );
  const view = page.getViewport({ scale: limited }),
    canvas = document.createElement("canvas");
  canvas.width = Math.ceil(view.width);
  canvas.height = Math.ceil(view.height);
  await page.render({ canvasContext: canvas.getContext("2d"), viewport: view })
    .promise;
  return canvas;
}
export function splitClauses(lines, page, method) {
  const groups = [];
  let current = null;
  const hasHeading = (s) =>
    /^(?:dieu|article|clause|section)\s*[0-9ivx]+\b|^\d+(?:\.\d+)*[.)]\s/.test(
      fold(s),
    ) || /^\d+(?:\.\d+)*[.)]\s/.test(s);
  const anchored = lines.some((l) => hasHeading(l.text));
  for (const line of lines) {
    const t = line.text.trim();
    if (
      !t ||
      /^\d+$/.test(t) ||
      fold(t).includes("synthetic portfolio fixture")
    )
      continue;
    const head = hasHeading(t);
    if (
      head ||
      (!anchored &&
        (!current ||
          line.y - current.bottom > 0.035 ||
          current.text.length > 850))
    ) {
      current = {
        title: head ? t : "Passage " + (groups.length + 1),
        text: "",
        page,
        method,
        x: line.x,
        y: line.y,
        right: line.right,
        bottom: line.bottom,
      };
      groups.push(current);
    }
    if (!current) continue;
    current.text += (current.text ? "\n" : "") + t;
    current.bottom = Math.max(current.bottom, line.bottom);
    current.right = Math.max(current.right, line.right);
    current.x = Math.min(current.x, line.x);
  }
  return groups.filter((g) => g.text.length > 8);
}
async function imageCanvas(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas;
}
async function recognize(worker, canvas) {
  const { data } = await worker.recognize(
    canvas,
    { rotateAuto: true },
    { blocks: true, imageColor: true },
  );
  // Tesseract reports boxes in the deskewed frame; display that same frame for OCR highlights.
  const lines = [];
  for (const b of data.blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        const { x0, x1, y0, y1 } = l.bbox;
        lines.push({
          text: l.text.trim(),
          x: x0 / canvas.width,
          right: x1 / canvas.width,
          y: y0 / canvas.height,
          bottom: y1 / canvas.height,
        });
      }
  return {
    lines,
    preview: data.imageColor ?? canvas.toDataURL("image/jpeg", 0.85),
  };
}
export async function analyzeFile(file, notify) {
  if (file.size > 18 * 1024 * 1024)
    throw Error("Choose a file smaller than 18 MB.");
  const isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
  if (!isPdf && !["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("Use a PDF, PNG, JPEG, or WebP file.");
  let pdf, worker;
  const pages = [],
    clauses = [];
  try {
    if (isPdf) pdf = await openPdf(new Uint8Array(await file.arrayBuffer()));
    const total = pdf?.numPages ?? 1;
    if (total > 12)
      throw Error("This portfolio demo supports up to 12 pages per document.");
    for (let n = 1; n <= total; n++) {
      notify("Reading page " + n + " of " + total);
      const page = pdf ? await pdf.getPage(n) : null;
      let lines = page ? await pdfLines(page) : [];
      const ocr = lines.map((l) => l.text).join("").length < 36;
      const canvas = page
        ? await drawPage(page, ocr ? 2.5 : 1.45)
        : await imageCanvas(file);
      let preview = canvas.toDataURL("image/jpeg", 0.85);
      if (ocr) {
        if (!worker)
          worker = await window.Tesseract.createWorker("vie+eng", 1, {
            workerPath: absolute("./vendor/worker.min.js"),
            corePath: absolute("./vendor/ocr/"),
            langPath: absolute("./vendor/lang/"),
            logger: (m) =>
              notify(
                "OCR · page " +
                  n +
                  " of " +
                  total +
                  " · " +
                  m.status +
                  (m.progress ? " " + Math.round(m.progress * 100) + "%" : ""),
              ),
          });
        ({ lines, preview } = await recognize(worker, canvas));
      }
      pages.push({ preview, method: ocr ? "OCR" : "Text layer", lines });
      clauses.push(...splitClauses(lines, n, ocr ? "OCR" : "Text layer"));
      canvas.width = canvas.height = 0;
      page?.cleanup();
    }
    if (!clauses.length)
      throw Error(
        "No readable clauses were found. Try a sharper, upright image.",
      );
    return { pages, clauses, name: file.name };
  } finally {
    try {
      await worker?.terminate();
    } finally {
      await pdf?.destroy();
    }
  }
}
