# Clause Atlas

Clause Atlas lets a reviewer open a Vietnamese employment contract, select a clause, and trace a matching passage back to a page in a reference handbook. For example, the sample contract gives a new hire **45 days** of probation. The fictional workshop handbook specifies **30 days**. Open both source pages to inspect the wording yourself.

[Open the live workbench](https://phatnguyen196-solverboiz.github.io/clause-atlas/) · [Explore the evaluation](https://phatnguyen196-solverboiz.github.io/clause-atlas/evaluation.html)

![Clause Atlas showing the probation clause beside its verified handbook passage](docs/workbench.png)

## Try the demo

1. Open the workbench and select **Điều 1. Thử việc** in the clause index. **View source page** highlights the clause on the original contract page.
2. Open **View reference page** below *Probation period*. The result includes the Vietnamese source quotation and an English gloss. Change the reference date to June 2024 to retrieve the archived 20-day example.
3. Select **Workshop agreement · Scanned PDF** to run Vietnamese and English OCR on two slightly tilted, image-only pages. Open the working-hours clause to inspect the shift table.
4. Search in either language, for example `Who approves overtime?` or `Ai xác nhận tăng ca?`. Alternatively, upload a PDF or image to inspect its clauses against the same fictional handbook.

The interface and documentation are in English. The Vietnamese passages are the material being analyzed. All contracts, parties, policies, and policy dates in the collection are fictional. The application retrieves evidence and makes no legal determinations.

## How it works

| Stage | Implementation |
| --- | --- |
| Read a document | PDF.js extracts positioned text. On pages with fewer than 36 extracted characters, Tesseract.js runs Vietnamese and English OCR with automatic rotation. Raster images enter the same OCR pipeline. |
| Find a clause | Heading and paragraph boundaries group lines into page-local passages. Text-layer rows use coordinates to retain column gaps. Each passage keeps a bounding box for its source preview. |
| Retrieve | A date filter selects eligible handbook revisions. BM25 ranks bilingual text. A small, manually defined bilingual concept space maps terms such as “overtime” and “tăng ca” to a shared dimension. Cosine similarity supplies the second retrieval channel. |
| Rerank | A deterministic scorer reranks up to ten hybrid candidates using query-to-topic similarity and heading matches. The comparison with plain hybrid retrieval is published below. |
| Verify and display | Before displaying a result, the app locates its section on the declared page of the actual handbook PDF and verifies the Vietnamese quote after whitespace normalization. Each displayed result opens the source page. A relevance threshold allows the app to abstain. |

The demo runs entirely in the browser after its static assets load. OCR workers, language packs, and WebAssembly are served from the same site. Uploaded files are processed in memory. No model API key, model training, hosted vector database, or document-upload backend is required.

## Measured results

The benchmark contains 80 authored questions, five per handbook topic, in Vietnamese and English. Each question has one expected reference section. All methods use the same date and corpus.

| Method | Correct first result | Recall@5 | MRR@5 |
| --- | ---: | ---: | ---: |
| BM25 | 75/80 | 79/80 | 0.959 |
| BM25 + bilingual vectors | **78/80** | 79/80 | **0.981** |
| Hybrid + topic reranker | 77/80 | 79/80 | 0.975 |

Plain hybrid retrieval ranked the expected section first most often. Reranking did not improve Recall@5. After the relevance and citation checks, the workbench returned a first result for 78 questions. One of those 78 results pointed to the wrong topic even though its quotation was genuine. Two questions received no result.

The source verifier located all 17 reference passages, including one archived revision, and rejected **51/51** deliberately altered quote, page, or section records. The workbench abstained on **5/6** unrelated questions. Exact quotation, topic relevance, and legal correctness are different questions. This benchmark measures the first two on authored fixtures.

[Per-question rankings and raw metrics](site/data/evaluation.json) · [Labeled scenarios](evaluation/scenarios.json) · [Evaluation runner](tools/evaluate.mjs)

## Run locally

Use Node.js 24 and npm from the repository root.

```sh
npm ci
npm test
npm run evaluate
npm run build
npm start
```

Open [localhost:4173](http://127.0.0.1:4173). The build copies all runtime assets into `dist/`, which can be served by a static HTTP server. GitHub Actions rebuilds, checks the tracked evaluation, and publishes this directory to GitHub Pages.

For the end-to-end check, keep the server running. In another terminal:

```sh
npx playwright-core install chromium
node tests/browser.mjs
```

The browser check exercises the text PDF, the real OCR path on a skewed scan, a table time value, image upload, both source viewers, date filtering, abstention, an invalid file, and the mobile layout. The checked-in PDFs and JPEG are ready to use. To regenerate them, see [the fixture generator](tools/make_samples.py). It needs Python, ReportLab, Pillow, pypdfium2, and two Unicode TrueType fonts selected via `DEMO_FONT` and `DEMO_BOLD_FONT`.

## Scope and limitations

- The corpus has 16 current topics and one archived probation section. The bilingual vocabulary and relevance thresholds are specific to this collection. There is no general-purpose embedding model or generative answer model.
- The 80 questions were authored for this corpus. They are not an independent test set, and search metrics do not measure OCR accuracy. The scan fixture tests a typeset, mildly tilted two-page agreement with a simple table. Handwriting, deep skew, multi-column reading order, and complex merged cells need separate evaluation.
- The uploader accepts PDFs up to 12 pages and files up to 18 MB, plus JPEG, PNG, or WebP images. Large pages are downscaled. Passages that cross a page boundary appear separately. On a mixed page with a substantial text layer, an image-only region can be missed.
- Reference dates select fictional document revisions. This project contains no official statutes and does not evaluate whether a contract complies with the law.

## Project layout

| Location | Contents |
| --- | --- |
| [site/document.mjs](site/document.mjs) | PDF ingestion, OCR, clause segmentation, and page geometry |
| [site/search.mjs](site/search.mjs) | BM25, bilingual vectors, reranking, and source verification |
| [site/data/handbook.json](site/data/handbook.json) | Reference passages, English glosses, bilingual terms, and revision dates |
| [site/samples](site/samples) | Text PDF, image-only PDF, photo, and reference handbook |
| [tests](tests) | Retrieval regression tests and browser checks |
