import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:4173", browserName: "chromium" },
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
