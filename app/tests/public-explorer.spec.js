import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, test } from "@playwright/test";

const path = "/public_explorer/";
const knownLabel = "Known Link — UBS Benchmark, CC BY-SA 4.0";
const candidateLabel = "Candidate Link (Proposed — Pending Approval)";
const published = JSON.parse(await readFile(
  new URL("../public_explorer/data/published_links.json", import.meta.url),
));
const preview = JSON.parse(await readFile(
  new URL("../public_explorer/data/public_links.json", import.meta.url),
));
const example = published.known_links[0];
const candidate = preview.proposed_candidates.items[0];

async function openExplorer(page) {
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "Public explorer" })).toBeVisible();
  await expect(page.getByText(knownLabel, { exact: true }).first()).toBeVisible();
}

async function download(page, format, name) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export " + format.toUpperCase() }).click(),
  ]);
  expect(file.suggestedFilename()).toBe(name + "." + format);
  return readFile(await file.path(), "utf8");
}

function readCsv(text) {
  return text.trimEnd().split("\r\n").map((line) =>
    [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map(([, value]) => value.replaceAll('""', '"'))
  );
}

async function tabTo(page, target) {
  for (let i = 0; i < 50; i++) {
    if (await target.evaluate((node) => node === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

test("does not run palette commands while composing with an IME", async ({ page }) => {
  await openExplorer(page);
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Commands" });
  const search = palette.getByRole("searchbox");
  await search.fill("Toggle theme");
  const theme = page.getByRole("button", { name: "Dark theme", includeHidden: true });
  await expect(theme).toHaveAttribute("aria-pressed", "false");
  for (const composition of [{ isComposing: true }, { keyCode: 229 }]) {
    await search.dispatchEvent("keydown", { key: "Enter", ...composition });
    await expect(palette).toBeVisible();
    await expect(theme).toHaveAttribute("aria-pressed", "false");
  }
  await search.press("Enter");
  await expect(palette).toBeHidden();
  await expect(theme).toHaveAttribute("aria-pressed", "true");
});

for (const width of [1440, 390]) {
  test("preserves keyboard-only passage filtering and export at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const previewRequests = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/data/public_links.json")) previewRequests.push(request);
    });
    await openExplorer(page);
    const search = page.getByLabel("Search published passages");
    await tabTo(page, search);
    await page.keyboard.type(example.reference_b.toLowerCase());
    await expect(page.getByLabel("Published passage", { exact: true })).toHaveValue(example.reference_b);
    const links = page.getByRole("region", { name: "Links", exact: true });
    await expect(links.getByText(example.reference_a, { exact: true })).toBeVisible();
    await tabTo(page, page.getByRole("button", { name: "Export CSV" }));
    const [file] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
    expect(file.suggestedFilename()).toBe("echoes-public-links.csv");
    expect(readCsv(await readFile(await file.path(), "utf8"))[1].slice(0, 6)).toEqual([
      example.reference_b, example.reference_a, "known_link", "published", "true", "false",
    ]);
    expect(previewRequests).toHaveLength(0);
  });
}

test("filters known links by passage, previews proposals explicitly, and exports only visible links", async ({ page }) => {
  const previewRequests = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.endsWith("/data/public_links.json")) previewRequests.push(req);
  });
  await openExplorer(page);
  expect(published.known_links).toHaveLength(24);
  expect(published).not.toHaveProperty("proposed_candidates");
  expect(preview.proposed_candidates).toMatchObject({
    status: "proposed / pending Greg's approval", published: false, is_sample: true,
  });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const attribution = page.getByRole("region", { name: "Attribution" });
  await expect(attribution.getByText(/copyright 2023 United Bible Societies/)).toBeVisible();
  await expect(attribution.getByText(/Modified by Project Echoes/)).toBeVisible();
  await expect(attribution.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute(
    "href", "https://creativecommons.org/licenses/by-sa/4.0/",
  );
  await expect(attribution.getByRole("link", { name: "Pinned UBS source" })).toHaveAttribute(
    "href", published.attribution.source_url,
  );
  await expect(page.getByText("Candidate links are held as proposed / pending Greg's approval and are not published by default.")).toBeVisible();
  const toggle = page.getByRole("checkbox", { name: "Preview proposed candidates locally" });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText(candidateLabel)).toHaveCount(0);
  expect(previewRequests).toHaveLength(0);

  const select = page.getByLabel("Published passage", { exact: true });
  const search = page.getByLabel("Search published passages");
  const results = page.getByRole("region", { name: "Links", exact: true });
  await select.selectOption(example.reference_b);
  await expect(results.getByText(example.reference_a, { exact: true })).toBeVisible();
  await search.fill("  " + candidate.reference_a.toLowerCase().replace(" ", "  ") + " ");
  await expect(select).toHaveValue(candidate.reference_a);
  await expect(select.getByRole("option")).toHaveCount(1);
  await expect(results.getByText(example.reference_b, { exact: true })).toBeVisible();

  const publicJSON = JSON.parse(await download(page, "json", "echoes-public-links"));
  expect(publicJSON).toEqual({
    schema_version: "echoes-explorer-export-v1",
    includes_local_preview: false,
    attribution: published.attribution,
    links: [{
      passage: example.reference_a, linked_passage: example.reference_b,
      link_type: "known_link", status: "published", published: true, is_sample: false,
    }],
  });
  const publicCSV = readCsv(await download(page, "csv", "echoes-public-links"));
  expect(publicCSV).toHaveLength(2);
  expect(publicCSV[1]).toEqual([
    example.reference_a, example.reference_b, "known_link", "published", "true", "false",
    published.attribution.credit, published.attribution.source_url, "CC BY-SA 4.0",
    published.attribution.license_url, published.attribution.modification_notice,
  ]);
  expect(previewRequests).toHaveLength(0);

  await toggle.check();
  await expect(page.getByText(candidateLabel, { exact: true })).toHaveCount(3);
  await expect(page.getByText("SAMPLE PLACEHOLDER — not a research result.")).toHaveCount(3);
  expect(previewRequests).toHaveLength(1);
  const localJSON = JSON.parse(await download(page, "json", "echoes-local-preview"));
  expect(localJSON.includes_local_preview).toBe(true);
  expect(localJSON.links).toHaveLength(4);
  expect(localJSON.links).toContainEqual({
    passage: candidate.reference_a, linked_passage: candidate.reference_b,
    link_type: "proposed_candidate", status: "proposed / pending Greg's approval",
    published: false, is_sample: true,
  });
  const localCSV = readCsv(await download(page, "csv", "echoes-local-preview"));
  expect(localCSV).toHaveLength(5);
  expect(localCSV[2].slice(0, 6)).toEqual([
    candidate.reference_a, candidate.reference_b, "proposed_candidate",
    "proposed / pending Greg's approval", "false", "true",
  ]);

  await search.fill("no matching passage");
  await expect(results.getByText("No published passages match your search.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Export JSON" })).toBeDisabled();
  await search.clear();
  await toggle.uncheck();
  await expect(page.getByText(candidateLabel)).toHaveCount(0);
  await toggle.check();
  await expect(page.getByText(candidateLabel)).toHaveCount(3);
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText(knownLabel, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(candidateLabel)).toHaveCount(0);
  expect(previewRequests).toHaveLength(1);
});

test("non-loopback pages cannot preview and both local apps link to each other", async ({ page, request }) => {
  const origin = "http://explorer.example.test";
  const requested = [];
  await page.route(origin + "/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    requested.push(pathname);
    await route.fulfill({ response: await request.get(pathname) });
  });
  await page.goto(origin + path);
  await expect(page.getByText(knownLabel, { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Preview proposed candidates locally" })).toBeHidden();
  await expect(page.getByText(candidateLabel)).toHaveCount(0);
  expect(requested).not.toContain(path + "data/public_links.json");

  await openExplorer(page);
  await page.getByRole("link", { name: "Review console" }).click();
  await expect(page).toHaveURL(/\/review_console\/index\.html$/);
  await expect(page.getByRole("heading", { name: "Review console" })).toBeVisible();
  await page.getByRole("link", { name: "Public explorer" }).click();
  await expect(page).toHaveURL(/\/public_explorer\/index\.html$/);
  await expect(page.getByText(knownLabel, { exact: true }).first()).toBeVisible();
});

test("shows loading, recoverable data errors, and an empty published dataset", async ({ page }) => {
  let release;
  let requests = 0;
  const pending = new Promise((resolve) => { release = resolve; });
  await page.route("**/published_links.json", async (route) => {
    if (requests++ === 0) {
      await pending;
      await route.fulfill({ status: 503 });
    } else {
      await route.fulfill({ json: { ...published, known_links: [] } });
    }
  });
  await page.goto(path);
  await expect(page.getByText("Loading published links…")).toBeVisible();
  release();
  await expect(page.getByRole("alert")).toContainText("Could not load published links.");
  await page.getByRole("button", { name: "Retry loading links" }).click();
  await expect(page.getByText("No published links are available.")).toBeVisible();
  await expect(page.getByRole("alert")).toBeHidden();
  await expect(page.getByLabel("Published passage", { exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Export CSV" })).toBeDisabled();
});

test("loaded links remain usable offline and preview failure does not hide them", async ({ page, context }) => {
  await openExplorer(page);
  await page.route("**/data/public_links.json", (route) => route.abort());
  await context.setOffline(true);
  await expect(page.getByText(/^Offline\./)).toBeVisible();
  await page.getByRole("checkbox", { name: "Preview proposed candidates locally" }).check();
  await expect(page.getByRole("alert")).toContainText("Could not load the local preview.");
  await page.getByLabel("Search published passages").fill(example.reference_b);
  await expect(page.getByText(knownLabel, { exact: true }).first()).toBeVisible();
  const links = JSON.parse(await download(page, "json", "echoes-public-links")).links;
  expect(links.every(({ published }) => published)).toBe(true);
});

test("has zero serious or critical axe violations with preview off and on", async ({ page }) => {
  await openExplorer(page);
  for (const mode of ["published", "local preview"]) {
    if (mode === "local preview") {
      await page.getByRole("checkbox", { name: "Preview proposed candidates locally" }).check();
      await expect(page.getByText(candidateLabel, { exact: true }).first()).toBeVisible();
    }
    const { violations } = await new AxeBuilder({ page }).analyze();
    const severe = violations.filter((rule) => ["serious", "critical"].includes(rule.impact));
    console.log("axe Public explorer (" + mode + "): " + severe.length + " serious/critical violations");
    expect(severe, JSON.stringify(severe, null, 2)).toEqual([]);
  }
});

const ranked = Object.entries(published.known_links.reduce((counts, { reference_a, reference_b }) => {
  for (const ref of [reference_a, reference_b]) counts[ref] = (counts[ref] ?? 0) + 1;
  return counts;
}, {})).sort(([a, aCount], [b, bCount]) => bCount - aCount || (a < b ? -1 : 1));

test("only allows exports from the visible Table links", async ({ page }) => {
  await openExplorer(page);
  await page.getByRole("checkbox", { name: "Preview proposed candidates locally" }).check();
  await expect(page.getByText(candidateLabel, { exact: true }).first()).toBeVisible();
  for (const view of ["Chart", "Sources", "Table"]) {
    await page.getByRole("button", { name: view, exact: true }).click();
    for (const format of ["csv", "json"]) {
      const button = expect(page.locator("#export-" + format));
      if (view === "Table") await button.toBeEnabled();
      else await button.toBeDisabled();
    }
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "Commands" });
    for (const format of ["CSV", "JSON"]) {
      const action = expect(palette.getByRole("button", { name: "Export " + format + " Enter", exact: true }));
      if (view === "Table") await action.toBeEnabled();
      else await action.toBeDisabled();
    }
    await page.keyboard.press("Escape");
  }
});

test("ranks an exact published passage above fuzzy matches", async ({ page }) => {
  await openExplorer(page);
  await page.keyboard.press("Control+k");
  const commands = page.getByRole("dialog", { name: "Commands" });
  await commands.getByRole("searchbox").fill("mrk  1:4");
  const results = commands.getByRole("list").getByRole("button");
  await expect(results.first()).toHaveAccessibleName("MRK 1:4 Enter");
  await expect(results.getByText("MRK 14:23-24", { exact: false })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Published passage", { exact: true })).toHaveValue("MRK 1:4");
});

for (const width of [1440, 390]) {
  test("explores published examples, chart counts, and licensing at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await openExplorer(page);
    const tabs = page.getByRole("group", { name: "View switch" });
    const table = tabs.getByRole("button", { name: "Table" });
    const chart = tabs.getByRole("button", { name: "Chart" });
    const sources = tabs.getByRole("button", { name: "Sources" });
    const passage = page.getByLabel("Published passage", { exact: true });
    const examples = page.getByRole("group", { name: "Example passages" });
    await expect(table).toHaveAttribute("aria-pressed", "true");
    await expect(examples.getByRole("button")).toHaveText(ranked.slice(0, 3).map(([ref]) => ref));
    await examples.getByRole("button", { name: ranked[1][0], exact: true }).click();
    await expect(passage).toHaveValue(ranked[1][0]);
    await expect(page.getByText(knownLabel, { exact: true })).toHaveCount(ranked[1][1]);

    await chart.click();
    const chartPanel = page.getByRole("region", { name: "Published reference link counts (UBS benchmark)" });
    await expect(chartPanel).toBeVisible();
    const bars = chartPanel.getByRole("button");
    await expect(bars).toHaveCount(ranked.length);
    for (const [i, [ref, count]] of ranked.entries()) {
      await expect(bars.nth(i)).toHaveText(ref + count + (count === 1 ? " link" : " links"));
    }
    const index = ranked.findIndex(([ref]) => ref === example.reference_b);
    await bars.nth(index).click();
    await expect(table).toHaveAttribute("aria-pressed", "true");
    await expect(passage).toBeFocused();
    await expect(passage).toHaveValue(example.reference_b);
    await expect(page.getByRole("region", { name: "Links", exact: true }).getByText(example.reference_a, { exact: true })).toBeVisible();

    await tabTo(page, chart);
    await page.keyboard.press("2");
    await expect(chart).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("3");
    await expect(sources).toHaveAttribute("aria-pressed", "true");
    const sourcesPanel = page.getByRole("region", { name: "Sources & Licensing" });
    await expect(sourcesPanel.getByRole("region", { name: "Attribution" })).toBeVisible();
    await expect(sourcesPanel.getByRole("link", { name: "Pinned UBS source" })).toHaveAttribute("href", published.attribution.source_url);
    await expect(sourcesPanel.getByText(/pending Greg's approval/)).toBeVisible();
    await page.keyboard.press("1");
    await expect(table).toHaveAttribute("aria-pressed", "true");
    await expect(passage).toHaveValue(example.reference_b);
    const search = page.getByLabel("Search published passages");
    await tabTo(page, search);
    await page.keyboard.type("no match 23");
    await expect(table).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(search).toHaveValue("");
    for (const format of ["json", "csv"]) {
      await download(page, format, "echoes-public-links");
      await expect(page.getByText("Exported " + format.toUpperCase(), { exact: true })).toBeVisible();
    }
  });

  test("copies and restores published permalinks without preview at " + width + "px", async ({ page, context }) => {
    await page.setViewportSize({ width, height: 844 });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    const previewRequests = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/data/public_links.json")) previewRequests.push(request);
    });
    await page.goto(path + "?" + new URLSearchParams({ passage: candidate.reference_a, view: "chart", preview: "true" }));
    const chart = page.getByRole("region", { name: "Published reference link counts (UBS benchmark)" });
    const toggle = page.getByRole("checkbox", { name: "Preview proposed candidates locally" });
    await expect(chart).toBeVisible();
    await expect(page.getByLabel("Published passage", { exact: true })).toHaveValue(candidate.reference_a);
    await expect(toggle).not.toBeChecked();
    expect(previewRequests).toHaveLength(0);
    await toggle.check();
    await expect(page.getByText("Local preview is on. Proposed placeholders are not published.")).toBeVisible();
    expect(previewRequests).toHaveLength(1);
    await expect(chart.getByRole("button")).toHaveCount(ranked.length);
    await page.getByRole("button", { name: "Copy permalink" }).click();
    await expect(page.getByText("Permalink copied", { exact: true })).toBeVisible();
    expect([...new URL(page.url()).searchParams]).toEqual([["passage", candidate.reference_a], ["view", "chart"]]);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    await page.reload();
    await expect(chart).toBeVisible();
    await expect(toggle).not.toBeChecked();
    expect(previewRequests).toHaveLength(1);
    await page.getByRole("button", { name: "Table" }).click();
    await expect(page.getByText(candidateLabel, { exact: true })).toHaveCount(0);
    await expect(page.getByText(knownLabel, { exact: true }).first()).toBeVisible();
  });

  test("uses keyboard commands and keeps theme preference at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ colorScheme: "dark" });
    await openExplorer(page);
    const theme = page.getByRole("button", { name: "Dark theme" });
    const trigger = page.getByRole("button", { name: "Shortcuts (?)" });
    await expect(theme).toHaveAttribute("aria-pressed", "true");
    await tabTo(page, trigger);
    await page.keyboard.press("?");
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(sheet.getByText("Chart view", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await sheet.getByRole("button", { name: "Close shortcuts" }).click();
    await expect(trigger).toBeFocused();

    const commandKey = width === 390 ? "Meta+k" : "Control+k";
    await page.keyboard.press(commandKey);
    const palette = page.getByRole("dialog", { name: "Commands" });
    await expect(palette.getByRole("searchbox")).toBeFocused();
    await page.keyboard.type("no matching command");
    await expect(palette.getByText("No matching commands")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(palette).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press(commandKey);
    await page.keyboard.type("chrt vw");
    await page.keyboard.press("ArrowDown");
    await expect(palette.getByRole("button", { name: /Chart view/ })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Chart" })).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press(commandKey);
    await page.keyboard.type(example.reference_b);
    const referenceCommand = palette.getByRole("button", { name: example.reference_b + " Enter", exact: true });
    await expect(referenceCommand).toBeVisible();
    await tabTo(page, referenceCommand);
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Published passage", { exact: true })).toHaveValue(example.reference_b);
    await page.keyboard.press(commandKey);
    await page.keyboard.type("tgl thm");
    await page.keyboard.press("Enter");
    await expect(theme).toHaveAttribute("aria-pressed", "false");
    await page.reload();
    await expect(theme).toHaveAttribute("aria-pressed", "false");
    await theme.click();
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await expect(theme).toHaveAttribute("aria-pressed", "true");
  });

  for (const mode of ["light", "dark"]) {
    test("has zero serious or critical explorer axe violations at " + width + "px in " + mode + " mode", async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: mode });
      await openExplorer(page);
      await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
      for (const [view, button] of [
        ["table", null], ["chart", "Chart"], ["sources", "Sources"],
        ["shortcuts", "Shortcuts (?)"], ["commands", "Commands"],
      ]) {
        if (button) await page.getByRole("button", { name: button, exact: true }).click();
        const { violations } = await new AxeBuilder({ page }).analyze();
        const severe = violations.filter(({ impact }) => ["serious", "critical"].includes(impact));
        console.log("axe explorer " + width + "px " + mode + " " + view + ": " + severe.length + " serious/critical violations");
        expect(severe, JSON.stringify(severe, null, 2)).toEqual([]);
        if (["shortcuts", "commands"].includes(view)) await page.keyboard.press("Escape");
      }
    });
  }
}

test("offers a manual permalink when clipboard access fails and ignores unknown URL state", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async () => { throw new Error("Clipboard unavailable"); } },
    });
  });
  await page.goto(path + "?passage=unknown&view=unknown");
  await expect(page.getByRole("button", { name: "Table" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(knownLabel, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Copy permalink" }).click();
  await expect(page.getByText("Could not copy automatically.", { exact: false })).toBeVisible();
  const fallback = page.getByRole("textbox", { name: "Permalink", exact: true });
  await expect(fallback).toBeFocused();
  await expect(fallback).toHaveValue(page.url());
  await expect(page.getByText("Permalink copied", { exact: true })).toHaveCount(0);
});

test("makes the first known link readable in under 2500 ms on a throttled phone", async ({ browser }) => {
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
    const known = page.getByText(knownLabel, { exact: true }).first();
    await known.waitFor({ state: "visible" });
    const ms = await known.evaluate(() => new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now())))
    ));
    console.log("Mobile readable public links: " + ms.toFixed(1) + " ms (4x CPU / Slow 4G)");
    expect(ms).toBeLessThan(2500);
  } finally {
    await context.close();
  }
});

for (const [width, height] of [[1440, 1050], [390, 844]]) {
  test("captures the published explorer at " + width + "px", async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openExplorer(page);
    await expect(page.getByText(candidateLabel)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: join(tmpdir(), "public-explorer-" + width + ".png"), fullPage: true });
  });
}
