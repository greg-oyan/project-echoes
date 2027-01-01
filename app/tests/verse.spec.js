import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { allowClipboard } from "./clipboard.js";

const home = "http://127.0.0.1:4174/verse/";
const data = (name) => JSON.parse(readFileSync(new URL(`../../site/data/bible/${name}`, import.meta.url)));
const finds = data("finds.json");

async function open(page, hash = "") {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(home + hash);
  await expect(page.locator("html")).toHaveClass(/ready/, { timeout: 20000 });
  return errors;
}
const title = (page) => page.locator("#page h1");
async function ask(page, text) {
  await page.getByRole("searchbox").fill(text);
  await page.getByRole("searchbox").press("Enter");
}

test("shows a verse, its ten closest and what is known about each", async ({ page }) => {
  const errors = await open(page, "#ROM.9.33");
  await expect(title(page)).toHaveText("Romans 9:33");
  const rows = page.locator(".match");
  await expect(rows).toHaveCount(10);
  await expect(rows.first()).toContainText("Isaiah 28:16");
  await expect(rows.first()).toContainText("Known quotation");
  await expect(rows.first()).toContainText(/Shares .*λίθος \(stone/);
  await expect(rows.first().locator(".english mark").first()).toBeVisible();
  await rows.first().getByRole("button", { name: /others/ }).click();
  await expect(rows.first()).toContainText("the Tyndale study notes");
  await expect(page.locator(".strip .arc")).toHaveCount(10);
  await expect(page.getByRole("link", { name: "Read commentaries on the verse" })).toHaveAttribute("href", "https://biblehub.com/commentaries/romans/9-33.htm");
  await expect(page).toHaveTitle("Romans 9:33: Project Echoes");
  expect(errors).toEqual([]);
});

test("understands the ways people write a reference, and says what's wrong with a bad one", async ({ page }) => {
  await open(page);
  for (const [typed, found] of [["rom 9:33", "Romans 9:33"], ["1 cor 13 4", "1 Corinthians 13:4"], ["Ps 22.1", "Psalm 22:1"], ["jude 5", "Jude 5"], ["II Peter 2:22", "2 Peter 2:22"], ["song of songs 2:1", "Song of Solomon 2:1"], ["Isaiah 53", "Isaiah 53"]]) {
    await ask(page, typed);
    await expect(title(page)).toHaveText(found);
    await expect(page.locator("#oops")).toBeEmpty();
  }
  for (const [typed, reason] of [["John 99:1", "John has 21 chapters."], ["John 3:99", "John 3 has 36 verses."], ["Psalm 151", "There are 150 psalms."]]) {
    await ask(page, typed);
    await expect(page.locator("#oops")).toHaveText(reason);
    await expect(title(page)).toHaveText("Isaiah 53");
  }
});

test("finds verses by a word or a phrase", async ({ page }) => {
  const errors = await open(page, "#find=lamb+of+god");
  await expect(title(page)).toHaveText("“lamb of god”");
  await expect(page.locator("#page")).toContainText("John 1:29");
  await ask(page, "“valley of the shadow”");
  await expect(page.locator(".plainrows h3")).toHaveText(["Psalm 23:4"]);
  await ask(page, "zzzz");
  await expect(page.locator("#page")).toContainText("No verse in the World English Bible has that");
  await ask(page, "<img src=x onerror=alert(1)>");
  await expect(page.locator("#page img")).toHaveCount(0);
  await ask(page, "(");
  await expect(page.locator("#page")).toContainText("No verse");
  expect(errors).toEqual([]);
});

test("goes from verse to verse by link, button, key and the browser's own back", async ({ page }) => {
  await open(page, "#MAT.27.66");
  await page.getByRole("button", { name: "Next", exact: true }).press("Enter");
  await expect(title(page)).toHaveText("Matthew 28:1");
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(title(page)).toHaveText("Matthew 27:66");
  await page.locator(".match h3 a").first().click();
  await expect(title(page)).not.toHaveText("Matthew 27:66");
  await page.goBack();
  await expect(title(page)).toHaveText("Matthew 27:66");
  await page.locator("#lines button").nth(33).click();
  await expect(title(page)).toHaveText("Matthew 27:34");
  await expect(page).toHaveURL(/#MAT\.27\.34$/);
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.locator("#book").selectOption("GEN");
  await expect(title(page)).toHaveText("Genesis 1");
  await expect(page.getByRole("button", { name: "Previous", exact: true })).toBeDisabled();
  await open(page, "#REV.22.21");
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
});

test("shows an Old Testament verse from both sides, in the original too", async ({ page }) => {
  const errors = await open(page, "#PSA.51.4");
  await expect(page.locator(".said")).toContainText("From the Hebrew");
  await expect(page.locator(".said")).toContainText("From the Greek: Brenton, 1851, numbered 50:6");
  await expect(page.locator("#page")).toContainText("Romans 3:4");
  await page.getByRole("button", { name: "Show Hebrew and Greek" }).click();
  await expect(page.locator('.said [lang="he"]')).toBeVisible();
  await expect(page.locator('.said [lang="grc"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Hide the originals" })).toBeFocused();
  await page.reload();
  await expect(page.locator('.said [lang="he"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test("marks the shared Greek words, and switches to the wording from the Hebrew", async ({ page }) => {
  await open(page, "#2PE.2.22");
  const first = page.locator(".match").first();
  await expect(page.locator(".said .english mark")).toHaveText(["dog", "sow", "washed"]);
  await expect(first.locator(".english mark")).toHaveText(["swine", "dogs", "washed"]);
  const second = page.locator(".match").nth(1);
  await expect(second).toContainText("Proverbs 26:11");
  await second.click();
  await expect(page.locator(".said .english mark")).toHaveText(["dog"]);
  await first.click();
  await page.getByRole("button", { name: "Show Greek" }).click();
  await expect(first.locator(".original mark")).toHaveText([/ὗες/, /κύνες/, /ἐλούσαντο/]);
  await expect(page.locator(".said .original mark")).toHaveCount(3);
  await expect(first).toContainText("swine");
  await page.getByRole("button", { name: "From the Hebrew" }).click();
  await expect(first).not.toContainText("swine");
  await expect(first).toContainText("the dogs licked up his blood");
  await expect(first.locator(".english mark")).toHaveText(["dogs", "washed"]);
  await expect(first).toContainText("Nobody was found who says 2 Peter has Ahab in mind.");
  await expect(first.locator(".kind")).toHaveText("Partly noticed");
  await expect(first.getByRole("link", { name: /James’s note/ })).toHaveAttribute("href", /wikisource/);
  await expect(first.getByRole("link", { name: "Callan’s article" })).toHaveAttribute("href", /bsw\.org/);
  await expect(first.getByRole("link", { name: "See the two side by side" })).toHaveAttribute("href", "../#link=2PE.2.22_1KI.22.38");
});

test("keeps the verse in view in its chapter, even when the typeface comes late", async ({ page }) => {
  await page.route("**/literata-latin.woff2", async (route) => { await new Promise((done) => setTimeout(done, 1200)); await route.continue(); });
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page, "#2PE.2.22");
  const inside = () => page.evaluate(() => {
    const list = document.querySelector("#lines").getBoundingClientRect(), line = document.querySelector("#lines [aria-current]").getBoundingClientRect();
    return document.fonts.check("1rem Literata") && line.top >= list.top && line.bottom <= list.bottom + 1;
  });
  await expect.poll(inside).toBe(true);
});

test("explains the verses that are missing from one edition or numbered another way", async ({ page }) => {
  await open(page, "#ACT.8.37");
  await expect(page.locator("#page")).toContainText("Older manuscripts leave it out.");
  await expect(page.locator("#page")).toContainText("has no matches");
  await expect(page.getByRole("button", { name: /Show/ })).toHaveCount(0);
  await open(page, "#ROM.14.24");
  await expect(title(page)).toHaveText("Romans 16:25");
  await open(page, "#NEH.7.68");
  await expect(title(page)).toHaveText("Nehemiah 7:68");
  for (const hash of ["#NOPE.1.1", "#GEN.999", "#%E0%A4%A", "#find=%E0%A4%A"]) {
    await open(page, hash);
    await expect(title(page)).toHaveText("Luke 1:53");
  }
});

test("puts forward the quotations its own search missed", async ({ page }) => {
  await open(page, "#MAT.27.46");
  const missed = page.locator("details.more");
  await expect(missed).toHaveAttribute("open", "");
  await expect(missed.locator("li").first()).toContainText("Psalm 22:1");
  await expect(missed.locator("li").first()).toContainText("why hast thou forsaken me?");
  await open(page, "#REV.4.8");
  await expect(missed.locator("li").first()).toContainText("Isaiah 6:3");
  await expect(missed.locator("li").first()).toContainText("Holy, holy, holy");
  const quiet = data("ROM/1.json").v.findIndex((verse) => verse.k && !verse.k.some(([, , , works, quoted]) => quoted || works.length >= 5)) + 1;
  await open(page, `#ROM.1.${quiet}`);
  await expect(missed).not.toHaveAttribute("open", "");
  await missed.locator("summary").click();
  await expect(missed.locator(".english").first()).not.toHaveText("…");
  await open(page, "#PSA.22.1");
  await expect(page.locator("#page")).toContainText("No verse in the New Testament has this one among its ten closest.");
  await expect(missed.locator("li").first()).toContainText("My God, my God, why have you forsaken me?");
});

test("lists the 500 that were read, by what explains them and by book", async ({ page }) => {
  const errors = await open(page, "#finds");
  expect(finds).toHaveLength(500);
  await expect(title(page)).toHaveText("The 500 strongest matches that were on no list");
  await expect(page.locator(".finds .match")).toHaveCount(20);
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(page.locator(".finds .match")).toHaveCount(40);
  const phrases = finds.filter((row) => row[2] === "phrase");
  await page.getByRole("button", { name: /Set phrase/ }).click();
  await expect(page.locator("#page .why[role=status]")).toHaveText(`${phrases.length} matches. Both use an expression the Bible repeats.`);
  await page.locator(".sieve select").selectOption("GEN");
  const both = phrases.filter(([a, b]) => a.startsWith("GEN") || b.startsWith("GEN"));
  await expect(page.locator("#page .why[role=status]")).toContainText(`${both.length} match`);
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download as a spreadsheet" }).click()]);
  const lines = readFileSync(await file.path(), "utf8").trim().split("\r\n");
  expect(lines).toHaveLength(both.length + 1);
  expect(lines.slice(1).every((line) => line.includes("Genesis"))).toBe(true);
  await page.locator(".finds h3 a").first().click();
  await expect(page.locator("#reader")).toBeVisible();
  await expect(page.locator(".sieve")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("copies a link and the matches as text, and lands somewhere new on request", async ({ page, context, browserName }) => {
  await allowClipboard({ page, context, browserName }, home);
  await open(page, "#MAT.12.5");
  await page.getByRole("button", { name: "Copy link" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${home}#MAT.12.5`);
  await page.getByRole("button", { name: "Copy as text" }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("ranked by computer and not checked");
  expect(text).toContain("Ezekiel 22:26. Not found elsewhere. Strong.");
  await page.getByRole("button", { name: "Surprise me" }).click();
  await expect(title(page)).not.toHaveText("Matthew 12:5");
  await expect(page.locator(".match").first()).toBeVisible();
});

test("says so when a chapter can't be fetched, and recovers", async ({ page }) => {
  await open(page);
  await page.route("**/ROM/8.json", (route) => route.abort());
  await ask(page, "Romans 8:28");
  await expect(page.getByRole("alert").filter({ hasText: "didn’t load" })).toBeVisible();
  await page.unroute("**/ROM/8.json");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(title(page)).toHaveText("Romans 8:28");
  await page.route("**/books.json", (route) => route.abort());
  await page.goto(`${home}?again`);
  await expect(page.locator("#page")).toContainText("The verses didn’t load.");
});

test("keeps up when verses are asked for faster than they arrive", async ({ page }) => {
  await open(page);
  await page.route("**/HEB/1.json", async (route) => { await new Promise((done) => setTimeout(done, 600)); await route.continue(); });
  await ask(page, "Hebrews 1:5");
  await ask(page, "James 2:23");
  await expect(title(page)).toHaveText("James 2:23");
  await page.waitForTimeout(800);
  await expect(title(page)).toHaveText("James 2:23");
});

for (const width of [1440, 820, 390, 320]) {
  test(`has no serious accessibility problems and fits at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const hash of ["", "#1CO.10.4", "#ISA.28.16", "#PSA.119", "#finds", "#find=shepherd"]) {
      await open(page, hash);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), hash).toBe(width);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.filter(({ impact }) => ["serious", "critical"].includes(impact)).map(({ id, nodes }) => [hash, id, nodes.map((n) => n.target)])).toEqual([]);
    }
  });
}
