import fs from "fs";
import path from "path";
import { defineConfig, devices } from "@playwright/test";

const winVenvPython = path.resolve(__dirname, "../backend/.venv/Scripts/python.exe");
const unixVenvPython = path.resolve(__dirname, "../backend/.venv/bin/python");
const backendPython = fs.existsSync(winVenvPython)
  ? winVenvPython
  : fs.existsSync(unixVenvPython)
    ? unixVenvPython
    : process.platform === "win32"
      ? "python"
      : "python3";

export default defineConfig({
  testDir: "./tests",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chrome",
      use: {
        ...devices["Desktop Chrome"],
        ...(process.env.CI ? {} : { channel: "chrome" }),
      },
    },
  ],
  webServer: [
    {
      command: `"${backendPython}" -m uvicorn app.main:app --host 127.0.0.1 --port 8000`,
      cwd: "../backend",
      url: "http://127.0.0.1:8000/health",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: "npm run start -- -p 3000",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
});
