// The semantic channel is a small, explicit bilingual concept space for this fixture.
export const fold = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const stop = new Set(
  "a an the and for on in to of at as is are be how can which what does my i do by with this that or who when where would should it have if from worker employee contract agreement handbook section question nhan vien va cua la voi ve co duoc cho de trong toi nhu the nao gi khi mot cac hai theo nguoi can phai bao nhieu".split(
    " ",
  ),
);
const tokens = (s) =>
  fold(s)
    .split(" ")
    .filter((t) => t && !stop.has(t));
const phrases = (s, phrase) => (" " + s + " ").includes(" " + phrase + " ");
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const norm = (a) => Math.sqrt(dot(a, a));
export const visibleOn = (r, date) =>
  r.from <= date && (!r.until || date < r.until);

export function buildIndex(rows) {
  const concepts = new Map();
  for (const row of rows) {
    const aliases = [row.title, row.heading, ...row.aliases].map(fold);
    concepts.set(row.id, [...new Set(aliases)]);
  }
  const encode = (s) => {
    const text = fold(s);
    return [...concepts.values()].map((aliases) =>
      Math.max(
        0,
        ...aliases.map((a) =>
          phrases(text, a) ? Math.min(3, a.split(" ").length) : 0,
        ),
      ),
    );
  };
  return {
    encode,
    docs: rows.map((r) => {
      const words = tokens([r.title, r.heading, r.quote, r.gloss].join(" "));
      const tf = new Map();
      for (const t of words) tf.set(t, (tf.get(t) ?? 0) + 1);
      return {
        r,
        tf,
        size: words.length,
        vec: encode(r.title + " " + r.heading + " " + r.quote + " " + r.gloss),
      };
    }),
  };
}

export function retrieve(index, query, date, mode = "reranked") {
  const docs = index.docs.filter((d) => visibleOn(d.r, date));
  if (!docs.length || !fold(query)) return [];
  const words = [...new Set(tokens(query))];
  const average = docs.reduce((s, d) => s + d.size, 0) / docs.length;
  const idf = new Map(
    words.map((t) => [
      t,
      Math.log(
        1 +
          (docs.length - docs.filter((d) => d.tf.has(t)).length + 0.5) /
            (docs.filter((d) => d.tf.has(t)).length + 0.5),
      ),
    ]),
  );
  const vec = index.encode(query),
    qnorm = norm(vec);
  const ranked = docs.map((d) => {
    let bm = 0;
    for (const t of words) {
      const n = d.tf.get(t) ?? 0;
      bm +=
        (idf.get(t) * n * 2.2) / (n + 1.2 * (0.25 + (0.75 * d.size) / average));
    }
    const semantic = qnorm ? dot(vec, d.vec) / (qnorm * (norm(d.vec) || 1)) : 0;
    return { r: d.r, bm, semantic };
  });
  const max = Math.max(1, ...ranked.map((x) => x.bm));
  for (const x of ranked) {
    x.hybrid = (0.54 * x.bm) / max + 0.46 * x.semantic;
    x.score = mode === "bm25" ? x.bm : x.hybrid;
  }
  const order = (a, b) => b.score - a.score || a.r.id.localeCompare(b.r.id);
  const candidates = ranked
    .filter((x) => x.bm > 0 || (mode !== "bm25" && x.semantic > 0))
    .sort(order);
  if (mode !== "reranked") return candidates;
  // Rerank a bounded shortlist using topic affinity, independently of quote wording.
  return candidates
    .slice(0, 10)
    .map((x) => {
      const topic = index.encode(x.r.title + " " + x.r.heading);
      const affinity = qnorm
        ? dot(vec, topic) / (qnorm * (norm(topic) || 1))
        : 0;
      const titleMatch = [x.r.title, x.r.heading].some((t) =>
        phrases(fold(query), fold(t)),
      );
      return {
        ...x,
        score: 0.55 * x.hybrid + 0.35 * affinity + 0.1 * Number(titleMatch),
      };
    })
    .sort(order);
}

export function accepted(hit) {
  return !!hit && (hit.semantic >= 0.19 || hit.bm >= 3.2);
}

const literal = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim();
export function verifyQuote(row, pages) {
  const lines = pages[row.page - 1];
  if (!lines || !literal(row.quote)) return false;
  const start = lines.findIndex((s) =>
    new RegExp("^" + row.id + "(?:\\s|$)").test(s),
  );
  if (start === -1) return false;
  let end = start + 1;
  while (end < lines.length && !/^H\d{2}(?:\s|$)/.test(lines[end])) end++;
  return literal(lines.slice(start + 1, end).join(" ")).includes(
    literal(row.quote),
  );
}
