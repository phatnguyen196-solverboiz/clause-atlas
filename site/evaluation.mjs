const r = await fetch("data/evaluation.json").then((res) => res.json());
for (const [key, name] of [
  ["bm25", "BM25"],
  ["hybrid", "BM25 + bilingual vectors"],
  ["reranked", "Hybrid + topic reranker"],
]) {
  const tr = document.createElement("tr"),
    m = r.metrics[key];
  const label = document.createElement("th");
  label.scope = "row";
  label.textContent = name;
  tr.append(label);
  for (const v of [
    m.top1 + "/" + r.scenarioCount,
    m.top5 + "/" + r.scenarioCount,
    m.mrr5.toFixed(3),
  ]) {
    const td = document.createElement("td");
    td.textContent = v;
    tr.append(td);
  }
  document.querySelector("#metrics").append(tr);
}
const v = r.validation,
  c = r.topCitation;
document.querySelector("#validation").textContent =
  v.verified +
  " source passages matched the declared section and PDF page. The verifier rejected " +
  v.rejected +
  " of " +
  v.tampered +
  " deliberately altered quotes, page numbers, or section IDs. Of " +
  c.emitted +
  " accepted first results, " +
  c.wrong +
  " pointed to a different topic from the expected one. The system abstained on " +
  r.outOfScope.abstained +
  " of " +
  r.outOfScope.queries.length +
  " unrelated queries.";
const errors = r.predictions.filter(
  (c) => c.rankings.reranked[0] !== c.expected,
);
const misses = document.querySelector("#misses");
if (errors.length) {
  const list = document.createElement("ul");
  for (const c of errors) {
    const item = document.createElement("li");
    item.textContent =
      c.case +
      " · “" +
      c.query +
      "” (expected " +
      c.expected +
      ", returned " +
      (c.rankings.reranked[0] ?? "none") +
      ")";
    list.append(item);
  }
  misses.append(list);
} else {
  misses.textContent = "All expected sections ranked first on this fixture.";
}
