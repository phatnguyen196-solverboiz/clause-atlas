import { openPdf, pdfLines, drawPage, analyzeFile } from "./document.mjs";
import { buildIndex, retrieve, verifyQuote, accepted } from "./search.mjs";
const $ = (id) => document.getElementById(id);
const node = (tag, cls, text) =>
  Object.assign(document.createElement(tag), {
    className: cls,
    textContent: text,
  });
let state,
  selected = 0,
  question = "",
  index,
  handbook,
  referencePages,
  loading = false;
const status = (m) => {
  $("status").textContent = m;
};
function drawHighlight(box, rect) {
  box.hidden = !rect;
  if (!rect) return;
  const left = Math.max(0, rect.x - 0.008);
  const top = Math.max(0, rect.y - 0.006);
  Object.assign(box.style, {
    left: 100 * left + "%",
    top: 100 * top + "%",
    width: 100 * (Math.min(1, rect.right + 0.008) - left) + "%",
    height: 100 * (Math.min(1, rect.bottom + 0.006) - top) + "%",
  });
}
function showPage(title, url, rect) {
  const viewer = $("viewer");
  const image = $("pageImg");
  $("viewerTitle").textContent = title;
  image.alt = title;
  drawHighlight($("box"), rect);
  image.onload = () => {
    if (viewer.open && rect) {
      const y = $("frame").offsetTop + rect.y * image.clientHeight;
      viewer.scrollTop = Math.max(0, y - viewer.clientHeight / 3);
    }
  };
  image.src = url;
  viewer.showModal();
  viewer.scrollTop = 0;
}
async function showReference(row) {
  try {
    const page = await handbook.getPage(row.page);
    const lines = await pdfLines(page);
    const start = lines.findIndex((l) => l.text.startsWith(row.id + " "));
    const group = [];
    for (const l of lines.slice(start)) {
      if (group.length && /^H\d{2}\s/.test(l.text)) break;
      if (l.y > 0.9) break;
      group.push(l);
    }
    const rect = group.length
      ? {
          x: Math.min(...group.map((l) => l.x)),
          y: group[0].y,
          right: Math.max(...group.map((l) => l.right)),
          bottom: group.at(-1).bottom,
        }
      : null;
    const c = await drawPage(page, 1.55);
    showPage(
      "Workshop handbook · " + row.id + " · page " + row.page,
      c.toDataURL(),
      rect,
    );
  } catch (e) {
    status("Page preview unavailable: " + e.message);
  }
}
function renderResults() {
  const out = $("results");
  out.replaceChildren();
  $("reset").hidden = !question;
  if (!state) return;
  const date = $("date").value;
  const input = question || state.clauses[selected].text;
  const hits = date
    ? retrieve(index, input, date)
        .filter((h) => accepted(h) && verifyQuote(h.r, referencePages))
        .slice(0, 5)
    : [];
  $("matchCount").textContent = hits.length;
  $("matchCount").hidden = false;
  if (!hits.length) {
    out.append(
      node(
        "p",
        "empty",
        date
          ? "No page-verified reference matched for this date. Try a topic such as overtime or payday."
          : "Choose a reference date.",
      ),
    );
    return;
  }
  const additional = document.createElement("details");
  additional.className = "more-results";
  if (hits.length > 1) {
    additional.append(
      node(
        "summary",
        "",
        hits.length - 1 + (hits.length === 2 ? " more match" : " more matches"),
      ),
    );
  }
  for (const [i, { r }] of hits.entries()) {
    const card = node("article", "result", "");
    const heading = node("div", "result-head", "");
    heading.append(
      node(
        "span",
        "meta",
        r.id + " · Page " + r.page + " · Rev. " + r.revision,
      ),
      node("span", "verified", "Quote verified"),
    );
    card.append(heading, node("h3", "", r.title));
    const quote = node("blockquote", "", r.quote);
    quote.lang = "vi";
    card.append(quote, node("p", "gloss", r.gloss));
    const b = node("button", "link", "View reference page");
    const arrow = node("span", "", "↗");
    arrow.setAttribute("aria-hidden", "true");
    b.append(arrow);
    b.onclick = () => showReference(r);
    card.append(b);
    (i === 0 ? out : additional).append(card);
  }
  if (hits.length > 1) out.append(additional);
}
function selectClause(i) {
  selected = i;
  question = "";
  $("query").value = "";
  const c = state.clauses[i];
  $("clauseTitle").textContent = c.title;
  $("excerpt").textContent = c.text.startsWith(c.title)
    ? c.text.slice(c.title.length).trim()
    : c.text;
  $("pageLabel").textContent = "Page " + c.page + " · " + c.method;
  $("sourceThumb").src = state.pages[c.page - 1].preview;
  $("previewSheet").style.setProperty(
    "--lift",
    -100 * Math.max(0, c.y - 0.055) + "%",
  );
  drawHighlight($("thumbBox"), c);
  [...$("clauses").children].forEach((b, j) =>
    b.setAttribute("aria-current", String(i === j)),
  );
  renderResults();
}
function renderDocument() {
  $("sourceName").textContent = state.name;
  $("count").textContent = state.clauses.length;
  $("count").hidden = false;
  $("clauses").replaceChildren();
  state.clauses.forEach((c, i) => {
    const b = node("button", "", "");
    b.append(
      node("span", "indexmeta", "Page " + c.page + " · " + c.method),
      node("span", "", c.title),
    );
    b.onclick = () => selectClause(i);
    $("clauses").append(b);
  });
  $("viewSource").disabled = false;
  $("viewSource").hidden = false;
  selectClause(0);
}
async function loadDocument(getFile) {
  if (loading) return;
  loading = true;
  $("upload").disabled = true;
  $("sample").disabled = true;
  try {
    status("Opening document…");
    const next = await analyzeFile(await getFile(), status);
    state = next;
    renderDocument();
    status(
      state.pages.length +
        " page" +
        (state.pages.length === 1 ? "" : "s") +
        " · " +
        state.clauses.length +
        " passages ready",
    );
  } catch (e) {
    status("Could not open document: " + e.message);
    if (state) {
      $("sample").value = Array.from($("sample").options).some(
        (option) => option.value === state.name,
      )
        ? state.name
        : "";
    } else {
      $("clauseTitle").textContent = "Choose another document";
    }
  } finally {
    loading = false;
    $("upload").disabled = false;
    $("sample").disabled = false;
  }
}
async function sample() {
  const name = $("sample").value;
  const response = await fetch("samples/" + name);
  if (!response.ok) throw Error("Sample download failed");
  return new File([await response.blob()], name, {
    type: name.endsWith("jpg") ? "image/jpeg" : "application/pdf",
  });
}
$("viewSource").onclick = () => {
  const c = state.clauses[selected];
  showPage(
    state.name + " · page " + c.page,
    state.pages[c.page - 1].preview,
    c,
  );
};
$("close").onclick = () => $("viewer").close();
$("viewer").onclick = (e) => {
  if (e.target === $("viewer")) $("viewer").close();
};
$("search").onsubmit = (e) => {
  e.preventDefault();
  question = $("query").value.trim();
  renderResults();
};
$("reset").onclick = () => {
  selectClause(selected);
  $("query").focus();
};
$("date").onchange = renderResults;
$("sample").onchange = () => loadDocument(sample);
$("upload").onclick = () => $("file").click();
$("file").onchange = (e) => {
  const file = e.target.files[0];
  if (file) {
    $("sample").value = "";
    loadDocument(() => file);
  }
  e.target.value = "";
};
try {
  $("upload").disabled = $("sample").disabled = true;
  const [rows, pdf] = await Promise.all([
    fetch("data/handbook.json").then((r) => r.json()),
    fetch("samples/workshop-handbook.pdf")
      .then((r) => r.arrayBuffer())
      .then((b) => openPdf(new Uint8Array(b))),
  ]);
  index = buildIndex(rows);
  handbook = pdf;
  referencePages = [];
  for (let i = 1; i <= pdf.numPages; i++)
    referencePages.push(
      (await pdfLines(await pdf.getPage(i))).map((l) => l.text),
    );
  await loadDocument(sample);
} catch (e) {
  status("Reference collection unavailable: " + e.message);
}
