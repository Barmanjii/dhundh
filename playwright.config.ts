import { defineConfig, devices } from "@playwright/test";

// CI installs Playwright's own browsers. CHROME_PATH points at another Chrome where those can't be downloaded.
const executablePath = process.env.CHROME_PATH;
const args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure" },
  webServer: {
    command: "npm run preview",
    url: "http://localhost:4173",
    reuseExistingServer: true,
  },
  projects: [
    { name: "android", use: { ...devices["Pixel 7"], launchOptions: { executablePath, args } } },
    { name: "iphone", use: { ...devices["iPhone 15"] } },
  ],
});
