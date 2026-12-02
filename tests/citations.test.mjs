import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { accepted, buildIndex, retrieve, verifyQuote } from "../site/search.mjs";

const fixture = (path) => new URL("../site/" + path, import.meta.url);
const rows = JSON.parse(await readFile(fixture("data/handbook.json"), "utf8"));
const index = buildIndex(rows);
let pdf;
const pages = [];

before(async () => {
  pdf = await getDocument({
    data: new Uint8Array(await readFile(fixture("samples/workshop-handbook.pdf"))),
    useSystemFonts: true,
    isEvalSupported: false,
  }).promise;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => item.str?.trim()).filter(Boolean));
  }
});
after(async () => { await pdf?.destroy(); });

test("a search crossing the revision boundary cites the correct physical PDF page and amount", () => {
  for (const [date, revision, page, days] of [
    ["2024-12-31", "2024.1", 5, "20 ngày"],
    ["2025-01-01", "2025.1", 1, "30 ngày"],
  ]) {
    for (const mode of ["bm25", "hybrid", "reranked"]) {
      const hits = retrieve(index, "probation period", date, mode);
      const cited = hits.find((hit) => accepted(hit) && verifyQuote(hit.r, pages));
      assert.ok(cited, mode + " " + date);
      assert.deepEqual([cited.r.id, cited.r.revision, cited.r.page], ["H01", revision, page]);
      assert.ok(cited.r.quote.includes(days));
      assert.equal(verifyQuote({ ...cited.r, page: page === 5 ? 1 : 5 }, pages), false);
    }
  }
});

test("a wrapped passage survives Unicode decomposition and PDF whitespace", () => {
  const [row] = rows;
  const words = row.quote.normalize("NFD").split(" ");
  const lines = [row.id + " " + row.heading, words.slice(0, 8).join("\u00a0"), words.slice(8).join("   ")];
  assert.equal(verifyQuote(row, [lines]), true);
  assert.equal(verifyQuote({ ...row, quote: row.quote.replace("30", "20") }, [lines]), false);
});

test("a quote assembled across two neighboring headings is rejected", () => {
  const lines = ["H01 Thử việc", "First part.", "H02 Lương", "Second part."];
  assert.equal(verifyQuote({id: "H01", page: 1, quote: "First part. H02 Lương Second part."}, [lines]), false);
  assert.equal(verifyQuote({id: "H02", page: 1, quote: "First part."}, [lines]), false);
});

test("all published citations resolve only within their declared handbook section", () => {
  for (const row of rows) {
    assert.ok(verifyQuote(row, pages), row.id + " " + row.revision);
    const neighbor = rows.find((r) => r.id !== row.id && r.page === row.page);
    if (neighbor) assert.equal(verifyQuote({ ...row, quote: neighbor.quote }, pages), false);
  }
});
