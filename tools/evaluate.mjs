import fs from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import {
  buildIndex,
  retrieve,
  verifyQuote,
  accepted,
} from "../site/search.mjs";
const read = async (p) => JSON.parse(await fs.readFile(p, "utf8"));
const rows = await read("site/data/handbook.json"),
  cases = await read("evaluation/scenarios.json"),
  index = buildIndex(rows);
const pdf = await getDocument({
  data: new Uint8Array(await fs.readFile("site/samples/workshop-handbook.pdf")),
  useSystemFonts: true,
  isEvalSupported: false,
}).promise;
const pages = [];
for (let i = 1; i <= pdf.numPages; i++) {
  const content = await (await pdf.getPage(i)).getTextContent();
  pages.push(content.items.map((x) => x.str?.trim()).filter(Boolean));
}
await pdf.destroy();
if (!rows.every((r) => verifyQuote(r, pages)))
  throw Error("A handbook quote is missing from its declared section");
const modes = ["bm25", "hybrid", "reranked"],
  metrics = {};
const predictions = cases.map((c) => ({ ...c, rankings: {} }));
for (const mode of modes) {
  let top1 = 0,
    top5 = 0,
    rr = 0;
  for (const entry of predictions) {
    const hits = retrieve(index, entry.query, entry.date, mode);
    const rank = hits.findIndex((h) => h.r.id === entry.expected) + 1;
    entry.rankings[mode] = hits.slice(0, 5).map((h) => h.r.id);
    if (rank === 1) top1++;
    if (rank && rank <= 5) {
      top5++;
      rr += 1 / rank;
    }
  }
  metrics[mode] = { top1, top5, mrr5: Number((rr / cases.length).toFixed(3)) };
}
let correct = 0,
  emitted = 0,
  wrong = 0;
for (const c of cases) {
  const hit = retrieve(index, c.query, c.date).find(
    (h) => accepted(h) && verifyQuote(h.r, pages),
  );
  if (hit) {
    emitted++;
    if (hit.r.id === c.expected) correct++;
    else wrong++;
  }
}
const tampered = rows.flatMap((r) => [
  { ...r, quote: r.quote + " Invented sentence." },
  { ...r, page: r.page === 5 ? 1 : r.page + 1 },
  { ...r, id: "H99" },
]);
const rejected = tampered.filter((r) => !verifyQuote(r, pages)).length;
const negativeQueries = [
  "How do I fix a broken rocket engine?",
  "Which recipes use saffron?",
  "Tôi muốn mua vé xem phim.",
  "What is the capital of Iceland?",
  "Mực nước sông hôm nay cao không?",
  "Which type of telescope tracks planets?",
];
const abstained = negativeQueries.filter(
  (q) =>
    !retrieve(index, q, "2025-06-01").some(
      (h) => accepted(h) && verifyQuote(h.r, pages),
    ),
).length;
const report = {
  scenarioCount: cases.length,
  metrics,
  topCitation: { emitted, correct, wrong, abstained: cases.length - emitted },
  validation: { verified: rows.length, tampered: tampered.length, rejected },
  outOfScope: { queries: negativeQueries, abstained },
  predictions,
};
await fs.writeFile(
  "site/data/evaluation.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify({ ...report, predictions: undefined }, null, 2));
