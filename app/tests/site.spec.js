import { readFileSync, readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { allowClipboard } from "./clipboard.js";

const site = "http://127.0.0.1:4174/";
const data = (name) => readFileSync(new URL(`../../site/data/${name}`, import.meta.url));
const { categories, pairs, verses } = JSON.parse(data("pairs.json"));
const books = JSON.parse(data("books.json"));
const { leads, best } = JSON.parse(data("between.json"));

async function open(page, hash = "") {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(site + hash);
  await expect(page.locator("html")).toHaveClass(/ready/, { timeout: 20000 });
  return errors;
}

test("publishes every pair, and nothing from the private research files", () => {
  expect(pairs).toHaveLength(2060);
  expect(pairs.filter((pair) => pair[5])).toHaveLength(100);
  const count = books.flatMap(([, , chapters]) => chapters).reduce((n, c) => n + (Array.isArray(c) ? c.length : c), 0);
  expect(count).toBe(31156);
  expect(data("degree.bin")).toHaveLength(count);
  for (const [a, b, score, , category] of pairs) {
    expect(a).toBeLessThan(b);
    expect(verses[a].e && verses[b].e).toBeTruthy();
    expect(score).toBeGreaterThan(0.5);
    expect(categories[category]).toBeTruthy();
  }
  const allowed = new Set(["o", "e", "r", "t"]);
  expect(Object.values(verses).every((verse) => Object.keys(verse).every((key) => allowed.has(key)))).toBe(true);
  expect(data("pairs.json").toString()).not.toMatch(/FDPAIR|FDEVID|_id"|gloss|sha256/i);
  expect(readdirSync(new URL("../../site/data/", import.meta.url)).sort()).toEqual(["between.json", "bible", "books.json", "degree.bin", "known.bin", "pairs.json", "review.json"]);
});

test("keeps the second search apart from the 2,060 pairs", () => {
  const verses = new Set(books.flatMap(([code, , chapters]) => chapters.flatMap((chapter, c) =>
    (Array.isArray(chapter) ? chapter : Array.from({ length: chapter }, (_, k) => k + 1)).map((v) => `${code} ${c + 1}:${v}`))));
  expect(leads).toHaveLength(40);
  expect(best).toHaveLength(100);
  expect(best.filter(([, , listed]) => listed)).toHaveLength(84);
  const count = (kind) => leads.filter((lead) => lead.kind === kind).length;
  expect(["promising", "nearly", "weak", "printed"].map(count)).toEqual([3, 6, 3, 28]);
  expect(leads.filter((lead) => lead.place[1] <= 3)).toHaveLength(35);
  for (const lead of leads) {
    expect(verses.has(lead.a) && verses.has(lead.b)).toBe(true);
    for (const text of [lead.ga, lead.ea, lead.gb, lead.eb]) expect(text.split("*").length % 2 === 1 && text.includes("*")).toBe(true);
    expect(lead.noticed).toBeTruthy();
  }
});

test("a lead between the Testaments can be opened, shared and stepped through", async ({ page }) => {
  const errors = await open(page, "#link=2CO.8.21_PRO.3.4");
  const card = page.locator("#lead");
  await expect(card).toContainText("Proverbs 3:4");
  await expect(card.locator("mark").first()).toBeVisible();
  await card.getByRole("button", { name: "Next" }).press("Enter");
  await expect(card).not.toContainText("Proverbs 3:4");
  await page.getByRole("button", { name: /The dog, the sow and King Ahab/ }).click();
  await expect(card).toContainText("Nobody was found who says 2 Peter has Ahab in mind.");
  await expect(page).toHaveURL(/#link=2PE\.2\.22_1KI\.22\.38$/);
  expect(errors).toEqual([]);
});

test("leads on to each verse's own page, under its English number", async ({ page }) => {
  await open(page, "#link=REV.16.18_PSA.77.19");
  await page.locator("#lead").getByRole("link", { name: "Psalm 77:18" }).click();
  await expect(page).toHaveURL(/verse\/#PSA\.77\.18$/);
  await expect(page.locator("h1")).toHaveText("Psalm 77:18");
  await page.goto(site);
  await expect(page.locator("html")).toHaveClass(/ready/, { timeout: 20000 });
  for (const [name, heading] of [["500 strongest matches", "The 500 strongest matches that were on no list"], ["Judge them yourself", "Do these verses echo each other?"]]) {
    await page.locator("#leads").getByRole("link", { name }).click();
    await expect(page.locator("h1")).toHaveText(heading);
    await page.goBack();
    await expect(page.locator("html")).toHaveClass(/ready/, { timeout: 20000 });
  }
});

test("takes a verse, a bad reference or a word typed on the front page to the lookup", async ({ page }) => {
  for (const [typed, heading, hash] of [["john 3 16", "John 3:16", "#JHN.3.16"], ["John 99", "Luke 1:53", "#LUK.1.53"], ["living water", "“living water”", "#find=living+water"], ["", "Luke 1:53", ""]]) {
    await open(page);
    await page.getByRole("searchbox", { name: "A verse, a chapter or a word" }).fill(typed);
    await page.getByRole("button", { name: "Look it up" }).click();
    await expect(page.locator("#page h1")).toHaveText(heading);
    expect(new URL(page.url()).hash).toBe(hash);
    await expect(page.locator("#oops")).toHaveText(typed === "John 99" ? "John has 21 chapters." : "");
  }
});

test("on a phone, tapping a result brings its verses into view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  for (const [list, card] of [["#results", "#pair"], ["#leadlist", "#lead"]]) {
    await page.locator(`${list} button`).nth(12).click();
    await expect(page.locator(`${card} h3`).first()).toBeInViewport();
  }
});

test("searches by verse, book and word, and filters by refrain", async ({ page }) => {
  const errors = await open(page, "#explore");
  const query = page.getByRole("searchbox", { name: "Search by verse" }), count = page.locator("#count");
  await expect(count).toHaveText("2,060 pairs, strongest first");
  await query.fill("Jonah 1:1");
  await expect(page.locator("#results strong").first()).toContainText("Jonah 1:1");
  await query.fill("milk and honey");
  await expect(page.locator("#results button").first()).toBeVisible();
  await query.fill("zzzz");
  await expect(count).toContainText("No pairs match");
  await query.fill("");
  const letters = categories.findIndex(([id]) => id === "letter");
  await page.getByRole("combobox", { name: "Refrain" }).selectOption(String(letters));
  await expect(count).toContainText(`${pairs.filter((pair) => pair[4] === letters).length} pairs`);
  expect(errors).toEqual([]);
});

test("a pair can be opened by keyboard, shared by link, and stepped through", async ({ page }) => {
  await open(page, "#pair=GEN.29.16_1SA.1.2");
  const pair = page.locator("#pair");
  await expect(pair.getByRole("heading", { name: /Genesis 29:16/ })).toBeVisible();
  await expect(pair).toContainText("Hannah");
  await expect(pair.locator('[lang="he"] mark').first()).toBeVisible();
  await pair.getByRole("button", { name: "Next" }).press("Enter");
  await expect(pair).not.toContainText("Hannah");
  await expect(page).toHaveURL(/#pair=\w+\.\d+\.\d+_\w+\.\d+\.\d+$/);
  const heading = await pair.getByRole("heading").first().textContent();
  await page.reload();
  await expect(pair.getByRole("heading").first()).toHaveText(heading);
});

test("draws every word of a pair in Hebrew", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "#pair=1SA.15.10_ISA.38.4");
  await page.addStyleTag({ content: "#stage, #labels { display: none !important; }" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  // Safari's engine once left words out of the page while laying them out as usual, so look at the picture.
  const shot = (await page.screenshot()).toString("base64");
  const lit = await page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }), pen = canvas.getContext("2d");
    pen.drawImage(image, 0, 0);
    return [...document.querySelectorAll("#pair .original mark")].map((word) => {
      const { x, y, width, height } = word.getBoundingClientRect(), { data } = pen.getImageData(x, y + height * 0.15, width, height * 0.55);
      return data.filter((value, k) => k % 4 === 0 && value > 150).length;
    });
  }, shot);
  expect(lit).toHaveLength(10);
  expect(Math.min(...lit)).toBeGreaterThan(20);
});

for (const [width, height] of [[1440, 860], [1024, 768], [844, 390], [667, 375], [390, 860], [320, 568]]) {
  test(`has no serious accessibility problems and fits at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter(({ impact }) => ["serious", "critical"].includes(impact)).map(({ id, nodes }) => [id, nodes.map((n) => n.target)])).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}

test("still shows every pair when the drawing can't run", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === "webgl2" ? null : original.call(this, type, ...rest); };
  });
  const errors = await open(page, "#explore");
  await expect(page.locator("html")).toHaveClass(/flat/);
  await page.locator("#results button").nth(3).click();
  await expect(page.locator("#pair .verse")).toHaveCount(2);
  const picture = page.locator("#still");
  await expect(picture).toHaveAttribute("src", "stills/pairs.webp");
  await page.getByRole("button", { name: "By refrain" }).click();
  await expect(picture).toHaveAttribute("src", "stills/gather.webp");
  for (const scene of ["roll", "strip", "known", "pairs", "between"]) {
    await page.evaluate((name) => document.querySelector(`[data-scene="${name}"]`).scrollIntoView({ behavior: "instant" }), scene);
    await expect(picture).toHaveAttribute("src", `stills/${scene}.webp`);
    await expect.poll(() => picture.evaluate((image) => image.complete && image.naturalWidth)).toBe(1080);
  }
  expect(errors).toEqual([]);
});

test("the listed pairs can be downloaded, and a pair's link copied", async ({ page, context, browserName }) => {
  await allowClipboard({ page, context, browserName }, site);
  await open(page, "#explore");
  await page.getByRole("searchbox", { name: "Search by verse" }).fill("Jonah");
  const [count] = (await page.locator("#count").textContent()).split(" ");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).click()]);
  expect(file.suggestedFilename()).toBe(`project-echoes-${count}-pairs.csv`);
  const lines = readFileSync(await file.path(), "utf8").split("\r\n");
  expect(lines).toHaveLength(Number(count) + 1);
  expect(lines[1]).toContain("Jonah");
  await page.locator("#lead").getByRole("button", { name: "Copy link" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/#link=2PE\.2\.22_1KI\.22\.38$/);
});

test("says so when the verses can't be loaded", async ({ page }) => {
  await page.route("**/data/pairs.json", (route) => route.abort());
  await page.goto(site);
  await expect(page.getByRole("alert")).toContainText("didn’t load");
});

const canDraw = (page) => page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2")));

test("the scroll unrolls as the reader scrolls", async ({ page }) => {
  await open(page);
  test.skip(!await canDraw(page), "This browser has no WebGL here.");
  expect(await page.evaluate(() => window.echoes.scene.state.unroll)).toBe(0);
  await page.evaluate(() => document.querySelector("#unroll").scrollIntoView({ behavior: "instant" }));
  await expect.poll(() => page.evaluate(() => window.echoes.scene.state.unroll), { timeout: 20000 }).toBe(1);
});

test("the drawing comes back after the graphics card drops it", async ({ page }) => {
  const errors = await open(page);
  test.skip(!await canDraw(page), "This browser has no WebGL here.");
  const lit = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => {
    const { scene } = window.echoes, { gl } = scene, { width, height } = scene.canvas, dots = new Uint8Array(width * height * 4);
    scene.draw(0);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, dots);
    done(!gl.isContextLost() && dots.filter((value, k) => k % 4 < 3 && value > 90).length > 1000);
  })));
  await expect.poll(lit).toBe(true);
  await page.evaluate(() => {
    const lose = window.echoes.scene.gl.getExtension("WEBGL_lose_context");
    lose.loseContext();
    setTimeout(() => lose.restoreContext(), 200);
  });
  await expect.poll(() => page.evaluate(() => window.echoes.scene.gl.isContextLost())).toBe(true);
  await expect.poll(lit, { timeout: 20000 }).toBe(true);
  expect(errors).toEqual([]);
});

test("draws fewer pixels on a slow machine, but not where the browser only saves power", async ({ page }) => {
  await open(page);
  test.skip(!await canDraw(page), "This browser has no WebGL here.");
  const after = (paces) => page.evaluate((each) => {
    const { scene } = window.echoes;
    Object.assign(scene, { quality: 1, clock: 0, frames: 0, before: 0, tries: 0, fixed: false });
    return each.map((took) => { for (let k = 0; k < 40; k++) scene.keepUp(took); return Number(scene.quality.toFixed(1)); });
  }, paces);
  expect(await after([0.016, 0.06, 0.042, 0.028, 0.03])).toEqual([1, 0.8, 0.6, 0.6, 0.6]);
  expect(await after([0.067, 0.067, 0.067, 0.067, 0.067])).toEqual([0.8, 1, 0.8, 1, 1]);
});
