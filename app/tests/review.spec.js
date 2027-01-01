import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { allowClipboard } from "./clipboard.js";

const home = "http://127.0.0.1:4174/review/";
const batch = JSON.parse(readFileSync(new URL("../../site/data/review.json", import.meta.url)));
const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), `echoes-review-${batch.batch_id}`);

async function open(page) {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(home);
  await expect(page.locator("html")).toHaveClass(/ready/, { timeout: 20000 });
  return errors;
}

test("hides what the computer made of a pair until it has been judged", async ({ page }) => {
  const errors = await open(page);
  expect(batch.items).toHaveLength(46);
  expect(batch.items.filter((item) => item.reveal.type === "random_pair")).toHaveLength(batch.controls);
  await page.getByLabel(/Your name/).fill("Test Reader");
  await page.getByRole("button", { name: "Start" }).click();
  for (const item of batch.items.slice(0, 5)) {
    const main = page.locator("#main"), save = page.getByRole("button", { name: "Save and see what the computer found" });
    await expect(main).toContainText(item.source.reference);
    await expect(main).toContainText(item.target.reference);
    await expect(main).not.toContainText("What the computer made of it");
    await expect(main).not.toContainText("ranked it");
    await expect(save).toBeDisabled();
    await page.getByRole("radio", { name: /Plausible allusion/ }).check({ force: true });
    await page.getByLabel(/Why/).fill("Because, “quoted”");
    await save.click();
    await expect(page.locator(".told")).toContainText(item.reveal.type === "random_pair" ? "drawn at random" : item.reveal.title);
    await expect(page.getByRole("radio", { name: /Not a link/ })).toBeDisabled();
    await page.getByRole("button", { name: "Next pair" }).click();
  }
  expect(Object.keys((await saved(page)).answers)).toHaveLength(5);
  expect(errors).toEqual([]);
});

test("remembers where a reviewer stopped, and hands over their answers", async ({ page, context, browserName }) => {
  await allowClipboard({ page, context, browserName }, home);
  await open(page);
  await page.getByRole("button", { name: "Start" }).click();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await page.getByRole("radio", { name: /Not a link/ }).check({ force: true });
  await page.getByLabel(/Has it been noted/).fill("Nobody, p. 1");
  await page.getByRole("button", { name: "Save and see what the computer found" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Carry on from pair 2" }).click();
  await expect(page.locator("#main")).toContainText(batch.items[1].source.reference);
  await page.getByRole("button", { name: "My answers" }).click();
  await expect(page.locator("h1")).toHaveText("1 of 46 answered");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download my answers" }).click()]);
  const result = JSON.parse(readFileSync(await file.path(), "utf8"));
  expect(result).toMatchObject({ schema_version: "echoes-review-export-v1", batch_id: batch.batch_id, is_sample: false });
  expect(result.judgments).toEqual([expect.objectContaining({ item_id: batch.items[1].id, verdict: "Not a Link", noted: "Nobody, p. 1" })]);
  await page.getByRole("button", { name: "Copy as text" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`${batch.items[1].source.reference} and ${batch.items[1].target.reference}: Not a link. Noted: Nobody, p. 1`);
});

test("starts clean when what was saved can't be read", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '{"answers":{"pair-01":{"verdict":"<b>"},"x":3},"at":"zz","started":true}'), `echoes-review-${batch.batch_id}`);
  const errors = await open(page);
  await expect(page.getByRole("button", { name: "Start" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("says so when the pairs can't be fetched", async ({ page }) => {
  await page.route("**/review.json", (route) => route.abort());
  await page.goto(home);
  await expect(page.getByRole("alert")).toContainText("The pairs didn’t load.");
});

for (const width of [1440, 390]) {
  test(`has no serious accessibility problems and fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    const check = async (where) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth), where).toBe(width);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter(({ impact }) => ["serious", "critical"].includes(impact)).map(({ id, nodes }) => [where, id, nodes.map((n) => n.target)])).toEqual([]);
    };
    await check("welcome");
    await page.getByRole("button", { name: "Start" }).click();
    await check("pair");
    await page.getByRole("radio", { name: /Weak/ }).check({ force: true });
    await page.getByRole("button", { name: "Save and see what the computer found" }).click();
    await check("told");
    await page.getByRole("button", { name: "My answers" }).click();
    await check("answers");
  });
}
