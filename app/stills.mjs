// Takes the still pictures that the front page shows where WebGL isn't available.
// node stills.mjs, with the site served on port 4174. Needs Pillow for the WebP files.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { chromium } from "@playwright/test";

const out = new URL("../site/stills/", import.meta.url).pathname;
const clip = { x: 500, y: 50, width: 1080, height: 820 };
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: "reduce" });
await page.goto("http://127.0.0.1:4174/?quality=full");
await page.waitForFunction(() => document.documentElement.classList.contains("ready"));
await page.addStyleTag({ content: "main, .bar { visibility: hidden }" });
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const name of ["roll", "strip", "known", "pairs", "gather", "between"]) {
  await page.evaluate((scene) => {
    const steps = [...document.querySelectorAll(`[data-scene="${scene}"]:not([data-focus], [data-lead])`)];
    const step = steps.at(-1).getBoundingClientRect();
    scrollTo({ top: scene === "roll" ? 0 : step.top + scrollY + innerHeight * 0.1, behavior: "instant" });
  }, name);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}${name}.png`, clip });
  execFileSync("python3", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], quality=62, method=6)", `${out}${name}.png`, `${out}${name}.webp`]);
  rmSync(`${out}${name}.png`);
}
await browser.close();
