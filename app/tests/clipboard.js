/* Only Chromium lets a test read the clipboard. In the other browsers the page gets a stand-in. */
export async function allowClipboard({ page, context, browserName }, origin) {
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    return;
  }
  await page.addInitScript(() => {
    let held = "";
    const value = { writeText: async (text) => { held = text; }, readText: async () => held };
    Object.defineProperty(navigator, "clipboard", { value });
  });
}
