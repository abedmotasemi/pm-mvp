import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
  },
  // Runs the real app in a throwaway container. The database lives inside the
  // container, so every run starts from the default board. No API key is passed.
  webServer: {
    command:
      "docker build -t pm-mvp-e2e .. && (docker rm -f pm-mvp-e2e || true) && " +
      "exec docker run --rm --name pm-mvp-e2e -p 127.0.0.1:3100:8000 pm-mvp-e2e",
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: false,
    timeout: 300_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  },
  fullyParallel: true,
  workers: 4,
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
