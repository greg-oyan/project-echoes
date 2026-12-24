import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test } from "@playwright/test";

const path = "/review_console/";
const sample = JSON.parse(await readFile(new URL("../review_console/data/sample_review_batch.json", import.meta.url)));
const candidateIndex = sample.items.findIndex((item) => item.reveal.type === "tier_a_candidate");
const candidate = sample.items[candidateIndex];

async function openSample(page) {
  await page.goto(path);
  await expect(page.getByText(/^SAMPLE DATA/)).toBeVisible();
  await expect(page.getByRole("heading", { name: sample.items[0].source.reference, exact: true })).toBeVisible();
}

async function readDownload(page, format) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export " + format.toUpperCase() }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("echoes-review-sample." + format);
  return readFile(await download.path(), "utf8");
}

async function judge(page, verdict, confidence, rationale) {
  await page.getByLabel("Verdict").selectOption(verdict);
  await page.getByLabel("Confidence").selectOption(confidence);
  await page.getByLabel("Rationale").fill(rationale);
  await page.getByRole("button", { name: "Save judgment" }).click();
}

test("independent reviewers judge blind, see disagreements and export both formats", async ({ page }) => {
  await openSample(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.getByLabel("Review item").selectOption(String(candidateIndex));
  await expect(page.getByRole("heading", { name: candidate.source.reference, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: candidate.target.reference, exact: true })).toBeVisible();
  await expect(page.getByText("Reference only", { exact: true })).toHaveCount(2);
  await expect(page.locator("#machine-results")).toBeEmpty();
  await expect(page.getByText("Machine results are hidden until you save your judgment.")).toBeVisible();
  await page.getByRole("button", { name: "Disagreements" }).click();
  await expect(page.getByText("No disagreements yet.")).toBeVisible();
  await page.getByRole("button", { name: "Review items" }).click();

  await judge(page, "Clear Echo / Quotation", "High", 'A "quoted" rationale');
  await expect(page.getByText("Machine rank", { exact: true })).toBeVisible();
  await expect(page.locator("#machine-results")).toContainText(String(candidate.reveal.rank));
  await expect(page.locator("#machine-results")).toContainText("Tier A candidate (sample placeholder)");
  await expect(page.locator("#machine-results")).toContainText("Not scored");
  await expect(page.getByRole("button", { name: "Save judgment" })).toBeDisabled();

  await page.getByLabel("Active reviewer").selectOption("B");
  await expect(page.locator("#machine-results")).toBeEmpty();
  await expect(page.getByLabel("Verdict")).toHaveValue("");
  await page.getByRole("button", { name: "Disagreements" }).click();
  await expect(page.getByText("No disagreements yet.")).toBeVisible();
  await page.getByRole("button", { name: "Review items" }).click();
  await judge(page, "Not a Link", "Medium", "=Test of formula escaping");
  await expect(page.getByText("Machine rank", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Disagreements" }).click();
  const panel = page.getByRole("region", { name: "Disagreements" });
  await expect(panel.getByText("Clear Echo / Quotation · High confidence")).toBeVisible();
  await expect(panel.getByText("Not a Link · Medium confidence")).toBeVisible();
  await expect(panel.getByRole("heading", { name: candidate.source.reference + " & " + candidate.target.reference })).toBeVisible();

  const data = JSON.parse(await readDownload(page, "json"));
  expect(data).toMatchObject({
    schema_version: "echoes-review-export-v1",
    batch_id: sample.batch_id,
    is_sample: true,
    judgments: [
      { item_id: candidate.id, reviewer: "Reviewer A", verdict: "Clear Echo / Quotation", rationale: 'A "quoted" rationale' },
      { item_id: candidate.id, reviewer: "Reviewer B", verdict: "Not a Link", rationale: "=Test of formula escaping" },
    ],
    disagreements: [
      { item_id: candidate.id, reviewer_a: { verdict: "Clear Echo / Quotation" }, reviewer_b: { verdict: "Not a Link" } },
    ],
  });
  const rows = (await readDownload(page, "csv")).trimEnd().split("\r\n").map((line) =>
    [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map(([, value]) => value.replaceAll('""', '"'))
  );
  expect(rows.map((row) => row.length)).toEqual([13, 13, 13]);
  expect(rows[0].slice(-4)).toEqual(["rationale", "disagreement", "reviewer_a_verdict", "reviewer_b_verdict"]);
  expect(rows[1].slice(-4)).toEqual(['A "quoted" rationale', "true", "Clear Echo / Quotation", "Not a Link"]);
  expect(rows[2].slice(-4)).toEqual(["'=Test of formula escaping", "true", "Clear Echo / Quotation", "Not a Link"]);

  await page.reload();
  await expect(page.getByLabel("Active reviewer")).toHaveValue("B");
  await page.getByLabel("Review item").selectOption(String(candidateIndex));
  await expect(page.getByLabel("Verdict")).toHaveValue("Not a Link");
  await page.getByLabel("Active reviewer").selectOption("A");
  await expect(page.getByLabel("Verdict")).toHaveValue("Clear Echo / Quotation");
});

test("keeps unsaved drafts separate by reviewer and item until they are saved", async ({ page }) => {
  await openSample(page);
  const verdict = page.getByLabel("Verdict");
  const confidence = page.getByLabel("Confidence");
  const rationale = page.getByLabel("Rationale");
  const reviewer = page.getByLabel("Active reviewer");
  const disagreements = page.getByRole("button", { name: "Disagreements" });
  const review = page.getByRole("button", { name: "Review items" });
  await verdict.selectOption("Plausible Allusion");
  await confidence.selectOption("Medium");
  await rationale.fill("  Draft rationale  ");
  await disagreements.click();
  await review.click();
  await expect(verdict).toHaveValue("Plausible Allusion");
  await expect(confidence).toHaveValue("Medium");
  await expect(rationale).toHaveValue("  Draft rationale  ");

  await reviewer.selectOption("B");
  await expect(verdict).toHaveValue("");
  await expect(confidence).toHaveValue("");
  await expect(rationale).toHaveValue("");
  await rationale.fill("Separate reviewer draft");
  await reviewer.selectOption("A");
  await page.getByRole("button", { name: "Next item" }).click();
  await expect(rationale).toHaveValue("");
  await page.getByRole("button", { name: "Previous item" }).click();
  await expect(rationale).toHaveValue("  Draft rationale  ");

  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...args) {
      Storage.prototype.setItem = original;
      throw new Error("Simulated storage write failure");
    };
  });
  const save = page.getByRole("button", { name: "Save judgment" });
  await save.click();
  await expect(page.getByRole("alert")).toContainText("Judgment could not be saved");
  await disagreements.click();
  await review.click();
  await expect(rationale).toHaveValue("  Draft rationale  ");
  await expect(page.locator("#machine-results")).toBeEmpty();
  await save.click();
  await expect(save).toBeDisabled();
  await expect(rationale).toHaveValue("Draft rationale");
  await reviewer.selectOption("B");
  await expect(rationale).toHaveValue("Separate reviewer draft");
  await page.reload();
  await expect(rationale).toHaveValue("");
});

function importBatch(page, batch) {
  return page.getByLabel("Load local batch (JSON)").setInputFiles({
    name: "local-review.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(batch)),
  });
}

test("handles loading, local offline import, malformed files, and empty batches", async ({ page, context }) => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  await page.route("**/sample_review_batch.json", async (route) => {
    await pending;
    await route.fulfill({ json: sample });
  });
  await page.goto(path);
  await expect(page.getByText("Loading the sample batch…")).toBeVisible();
  release();
  await expect(page.getByText(/^SAMPLE DATA/)).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/^Offline\./)).toBeVisible();
  await importBatch(page, null);
  await expect(page.getByRole("alert")).toContainText("Could not load that batch");
  await expect(page.getByText(/^SAMPLE DATA/)).toBeVisible();

  const item = {
    ...candidate,
    source: { reference: "Local test reference A", text: "Local test content — not a scripture quotation." },
    target: { reference: "Local test reference B", text: "" },
    evidence: { shared_lemmas: ["Test lemma"], features: ["Test feature"], notes: "Local evidence note" },
    reveal: { ...candidate.reveal, rank: 10, score: 0.42, detector_families: ["Test detector family"] },
  };
  const local = { ...sample, batch_id: "local-test", is_sample: false, items: [item] };
  await importBatch(page, local);
  await expect(page.getByText(/^SAMPLE DATA/)).toBeHidden();
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(page.getByText(item.source.text, { exact: true })).toBeVisible();
  await expect(page.getByText("Test lemma", { exact: true })).toBeVisible();
  await expect(page.getByText("Test feature", { exact: true })).toBeVisible();
  await expect(page.getByText("Local evidence note", { exact: true })).toBeVisible();
  await expect(page.getByText("Test detector family", { exact: true })).toHaveCount(0);
  await expect(page.locator("#machine-results")).toBeEmpty();
  await judge(page, "Weak / Uncertain", "Low", "");
  await expect(page.getByText("0.42", { exact: true })).toBeVisible();
  await expect(page.locator("#machine-results")).toContainText("Test detector family");
  await expect(page.locator("#evidence")).not.toContainText("Test detector family");
  await importBatch(page, { ...local, batch_id: "empty-test", items: [] });
  await expect(page.getByText(/^No review items\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Export JSON" })).toBeHidden();
});

test("has zero serious or critical axe violations in review and disagreement views", async ({ page }) => {
  await openSample(page);
  for (const view of ["Review items", "Disagreements"]) {
    await page.getByRole("button", { name: view }).click();
    const { violations } = await new AxeBuilder({ page }).analyze();
    const severe = violations.filter((rule) => ["serious", "critical"].includes(rule.impact));
    console.log("axe " + view + ": " + severe.length + " serious/critical violations");
    expect(severe, JSON.stringify(severe, null, 2)).toEqual([]);
  }
});

test("renders readable review content in under 2500 ms on a throttled phone", async ({ browser }) => {
  const context = await browser.newContext(devices["iPhone 13"]);
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 150,
      downloadThroughput: 1_600_000 / 8,
      uploadThroughput: 750_000 / 8,
      connectionType: "cellular4g",
    });
    await page.goto(path, { waitUntil: "commit" });
    await page.locator("#review-panel").waitFor({ state: "attached" });
    const ms = await page.evaluate(() => new Promise((resolve) => {
      const panel = document.getElementById("review-panel");
      const ready = () => !panel.hidden && ["source-reference", "target-reference"].every((id) => {
        const node = document.getElementById(id);
        return node.textContent.trim() && node.getBoundingClientRect().height > 0;
      });
      const measure = () => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())));
      if (ready()) {
        measure();
      } else {
        const observer = new MutationObserver(() => {
          if (ready()) {
            observer.disconnect();
            measure();
          }
        });
        observer.observe(panel, { attributes: true, childList: true, subtree: true });
      }
    }));
    console.log("Mobile readable review content: " + ms.toFixed(1) + " ms (4x CPU / Slow 4G)");
    expect(ms).toBeLessThan(2500);
  } finally {
    await context.close();
  }
});

for (const [width, height] of [[1440, 1050], [390, 844]]) {
  test("captures the reference-only sample at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openSample(page);
    await expect(page.getByRole("heading", { name: "Review console" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: join(tmpdir(), "review-console-" + width + ".png"), fullPage: true });
  });
}
