import { defineConfig } from "@playwright/test";

// The browser tests: the main flows, clicked through in a real browser against the whole running product.
//
//   npx playwright install --only-shell chromium     once: the browser they drive
//   docker compose up -d --build --wait              one folder up: the product, on http://localhost:8080
//   npm run test:e2e                                 every flow
//   npm run test:e2e -- zoom                         only the files with "zoom" in their name
//
// E2E_BASE_URL points them at another address, for example the development server.
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:8080";

// They add deals to the benchmark and take them out again, so they never run against a site other people use.
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname)) {
  throw new Error(`E2E_BASE_URL is ${baseURL}. It must be on this machine, such as http://localhost:5173, because the tests add to the benchmark.`);
}

const inCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "e2e",
  // One test at a time: a deal that one test adds changes the figures every other deal test reads.
  workers: 1,
  // A test.only left in by mistake would skip every other test and still pass.
  forbidOnly: inCI,
  reporter: inCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    browserName: "chromium",
    baseURL,
    // A button that is not there fails its test in 5 seconds, like a text that is not there, and not after the 30 a test may take.
    actionTimeout: 5000,
    // Every step of a failed test with the page as it was: npx playwright show-trace <the file named in the output>
    trace: "retain-on-failure",
  },
});
