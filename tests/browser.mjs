// Run against the built app: npm start, then node tests/browser.mjs.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1040 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const status = () => page.locator("#status").innerText();
const ready = () =>
  page.waitForFunction(
    () =>
      document.querySelector("#status")?.textContent.includes("passages ready"),
    null,
    { timeout: 180000 },
  );
try {
  await page.goto(process.env.DEMO_URL || "http://127.0.0.1:4173/");
  await ready();
  assert.equal(await page.locator("#clauses button").count(), 6);
  assert.match(await page.locator(".result").first().innerText(), /H01/);
  assert.ok(
    await page
      .locator("#sourceThumb")
      .evaluate((image) => image.complete && image.naturalWidth > 0),
  );
  const source = await page.locator(".source-panel").boundingBox();
  const reference = await page.locator(".reference-panel").boundingBox();
  assert.equal(reference.y, source.y);
  assert.ok(reference.x >= source.x + source.width);
  await page.getByRole("button", { name: "View source page" }).press("Enter");
  await page.locator("dialog[open] #box:not([hidden])").waitFor();
  await page.getByRole("button", { name: "Close page viewer" }).click();
  await page
    .getByRole("button", { name: "View reference page" })
    .first()
    .click();
  await page.locator("dialog[open] #box:not([hidden])").waitFor();
  await page.getByRole("button", { name: "Close page viewer" }).click();
  await page.locator(".more-results summary").press("Enter");
  assert.equal(await page.locator(".more-results").getAttribute("open"), "");
  await page.locator("#date").fill("2024-04-01");
  await page.locator("#date").dispatchEvent("change");
  assert.match(await page.locator(".result").first().innerText(), /20 ngày/);
  await page.locator("#date").fill("2025-06-01");
  await page.locator("#date").dispatchEvent("change");
  await page.locator("#query").fill("who approves overtime?");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  assert.match(await page.locator(".result").first().innerText(), /H06/);
  for (const [date, message] of [
    ["", "Choose a reference date."],
    ["2023-12-31", "No page-verified reference matched"],
  ]) {
    await page.locator("#date").fill(date);
    await page.locator("#date").dispatchEvent("change");
    assert.equal(await page.locator(".result").count(), 0);
    assert.equal(await page.locator("#matchCount").innerText(), "0");
    assert.ok((await page.locator("#results").innerText()).includes(message));
  }
  await page.locator("#date").fill("2025-06-01");
  await page.locator("#date").dispatchEvent("change");
  assert.match(await page.locator(".result").first().innerText(), /H06/);
  await page.locator("#query").fill("telescope rocket galaxy");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  assert.equal(await page.locator(".result").count(), 0);
  await page.locator("#reset").click();
  if (process.env.SCREENSHOT) {
    await fs.mkdir("docs", { recursive: true });
    await page.locator("body").evaluate(async () => {
      await document.fonts.ready;
      document.activeElement.blur();
    });
    await page.screenshot({ path: "docs/workbench.png" });
  }
  await page.locator("#sample").selectOption("workshop-scan.pdf");
  await ready();
  console.log(
    "Scanned PDF:",
    await status(),
    await page.locator("#clauses").innerText(),
  );
  assert.equal(await page.locator("#clauses button").count(), 6);
  assert.match(await page.locator("#pageLabel").innerText(), /OCR/);
  assert.match(await page.locator(".result").first().innerText(), /H01/);
  await page.locator("#clauses button").nth(2).click();
  assert.match(await page.locator("#excerpt").innerText(), /08[:.]00/);
  await page.locator("#file").setInputFiles("site/samples/workshop-photo.jpg");
  await ready();
  assert.match(await page.locator("#sourceName").innerText(), /photo/);
  assert.equal(await page.locator("#clauses button").count(), 3);
  await page.locator("#clauses button").nth(1).click();
  const selectedTitle = await page.locator("#clauseTitle").innerText();
  const selectedExcerpt = await page.locator("#excerpt").innerText();
  await page.locator("#file").setInputFiles({
    name: "broken.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("invalid"),
  });
  await page.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("Could not open"),
  );
  assert.match(await page.locator("#sourceName").innerText(), /photo/);
  assert.equal(await page.locator("#clauseTitle").innerText(), selectedTitle);
  assert.equal(await page.locator("#excerpt").innerText(), selectedExcerpt);
  assert.equal(await page.locator("#clauses button").nth(1).getAttribute("aria-current"), "true");
  await page.getByRole("button", { name: "View source page" }).click();
  await page.locator("dialog[open] #box:not([hidden])").waitFor();
  await page.getByRole("button", { name: "Close page viewer" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const mobileSource = await page.locator(".source-panel").boundingBox();
  const mobileReference = await page.locator(".reference-panel").boundingBox();
  assert.ok(mobileReference.y >= mobileSource.y + mobileSource.height);
  await page.getByRole("link", { name: /Evaluation/ }).click();
  await page.waitForFunction(
    () => document.querySelectorAll("tbody tr").length === 3,
  );
  assert.deepEqual(errors, []);
  console.log("Browser checks passed.");
} catch (e) {
  console.error("Status:", await status().catch(() => ""), errors);
  throw e;
} finally {
  await browser.close();
}
