import { defineConfig } from "@playwright/test";

// The public site is tried in all three browser engines, the older tools in one.
const site = /\/(site|verse|review)\.spec\.js$/;

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173" },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" }, testMatch: site },
    { name: "webkit", use: { browserName: "webkit" }, testMatch: site },
  ],
  webServer: [
    {
      command: "python3 -m http.server 4173 --bind 127.0.0.1",
      url: "http://127.0.0.1:4173/review_console/",
      reuseExistingServer: false,
    },
    {
      command: "python3 -m http.server 4174 --bind 127.0.0.1 --directory ../site",
      url: "http://127.0.0.1:4174/",
      reuseExistingServer: false,
    },
  ],
});
