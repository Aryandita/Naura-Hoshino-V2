"use strict";

/**
 * Isolated loopback dashboard preview server for Playwright visual/E2E tests
 * and local Chrome DevTools inspection. Skips .env, ensure-build.js, AUTO_UPDATE,
 * and full Discord bot startup, using in-memory SQLite (:memory:).
 */

const { spawn } = require("node:child_process");
const path = require("node:path");
const { createTestEnvironment } = require("./run-isolated-tests");

if (require.main === module) {
  const previewEnv = {
    ...createTestEnvironment(),
    USE_SQLITE: "true",
    DASHBOARD_HOST: "127.0.0.1",
    DASHBOARD_PORT: "3071",
    WEBHOOK_PORT: "3072",
    SESSION_SECRET: "isolated-playwright-preview-secret",
  };

  const child = spawn(
    process.execPath,
    [path.resolve(__dirname, "start-dashboard.js")],
    {
      cwd: path.resolve(__dirname, ".."),
      env: previewEnv,
      stdio: "inherit",
    },
  );

  const forwardSignal = (signal) => {
    if (!child.killed) child.kill(signal);
  };
  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  child.on("exit", (code) => {
    process.exitCode = code ?? 0;
  });
}
