import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildIndex,
  retrieve,
  verifyQuote,
  visibleOn,
  accepted,
} from "../site/search.mjs";
const rows = JSON.parse(
  readFileSync(new URL("../site/data/handbook.json", import.meta.url)),
);
const idx = buildIndex(rows),
  date = "2025-02-01";
test("revision boundary is exclusive on the old record", () => {
  const old = rows.at(-1);
  assert.equal(visibleOn(old, "2024-12-31"), true);
  assert.equal(visibleOn(old, "2025-01-01"), false);
  assert.deepEqual(
    retrieve(idx, "probation period", "2024-03-01").map((h) => h.r.revision),
    ["2024.1"],
  );
  assert.ok(
    retrieve(idx, "probation period", date).every(
      (h) => h.r.revision === "2025.1",
    ),
  );
  assert.deepEqual(retrieve(idx, "probation period", "2023-01-01"), []);
});
test("unaccented Vietnamese and English lead to the overtime section", () => {
  for (const q of ["tang ca", "overtime approval"])
    assert.equal(retrieve(idx, q, date)[0].r.id, "H06");
});
test("empty and unsupported queries yield no accepted passage", () => {
  for (const q of ["", "🚀", "telescope supernova galaxy"])
    assert.equal(accepted(retrieve(idx, q, date)[0]), false);
});
test("verifier rejects a real quote assigned to another section on the same page", () => {
  const page = [
    ["H01 Thử việc", rows[0].quote, "H02 Lương thử việc", rows[1].quote],
  ];
  assert.ok(verifyQuote(rows[0], page));
  assert.ok(!verifyQuote({ ...rows[1], quote: rows[0].quote }, page));
  assert.ok(!verifyQuote({ ...rows[0], page: 2 }, page));
  assert.ok(
    !verifyQuote(
      { ...rows[0], quote: rows[0].quote.replace("30", "35") },
      page,
    ),
  );
  assert.ok(!verifyQuote({ ...rows[0], quote: "" }, page));
});
test("evaluation fixture has 80 distinct questions covering all sixteen topics", () => {
  const q = JSON.parse(
    readFileSync(new URL("../evaluation/scenarios.json", import.meta.url)),
  );
  assert.equal(new Set(q.map((c) => c.query)).size, 80);
  assert.equal(new Set(q.map((c) => c.expected)).size, 16);
});
