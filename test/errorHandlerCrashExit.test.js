"use strict";

const {
  describe,
  it,
  before,
  after,
  beforeEach,
  afterEach,
} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const errorHandler = require("../src/managers/errorHandler");
const {
  setupErrorHandlers,
  resetCrashExitForTest,
  isCrashExitPending,
  CRASH_EXIT_DELAY_MS,
  clearIncidents,
} = errorHandler;
const env = require("../src/config/env");
const { logger } = require("../src/managers/logger");

function createMockClient() {
  const handlers = {};
  return {
    handlers,
    on: (event, handler) => {
      handlers[event] = handler;
    },
  };
}

function lastHandler(event) {
  const listeners = process.listeners(event);
  const ours = listeners.filter((fn) => fn.__wave4c1 === true);
  return ours.length > 0
    ? ours[ours.length - 1]
    : listeners[listeners.length - 1];
}

function markOurs() {
  for (const ev of ["unhandledRejection", "uncaughtException"]) {
    for (const fn of process.listeners(ev)) {
      if (
        fn.toString().includes("Unhandled Rejection") ||
        fn.toString().includes("Uncaught Exception")
      ) {
        fn.__wave4c1 = true;
      }
    }
  }
}

describe("Wave 4C-1 process crash handlers", () => {
  let originalExit;
  let originalExitCode;
  let originalOwnerIds;
  let originalWebhookUrl;
  let exitCalls;
  let capturedLoggerErrors;
  let originalLoggerError;
  let downstreamRejections;
  let defaultClient;

  const onDownstreamRejection = (reason) => {
    downstreamRejections.push(reason);
  };

  before(() => {
    setupErrorHandlers(createMockClient());
    markOurs();
    process.on("unhandledRejection", onDownstreamRejection);
  });

  after(() => {
    process.removeListener("unhandledRejection", onDownstreamRejection);
    if (originalExit) process.exit = originalExit;
    resetCrashExitForTest();
  });

  beforeEach(() => {
    originalOwnerIds = env.OWNER_IDS;
    originalWebhookUrl = env.ERROR_WEBHOOK_URL;
    env.OWNER_IDS = [];
    env.ERROR_WEBHOOK_URL = null;
    clearIncidents();
    exitCalls = [];
    capturedLoggerErrors = [];
    downstreamRejections = [];
    originalExit = process.exit;
    originalExitCode = process.exitCode;
    originalLoggerError = logger.error;
    process.exit = (code) => {
      exitCalls.push(code);
    };
    logger.error = (...args) => {
      capturedLoggerErrors.push(args);
    };
    resetCrashExitForTest();
    defaultClient = createMockClient();
    setupErrorHandlers(defaultClient);
    markOurs();
  });

  afterEach(() => {
    resetCrashExitForTest();
    process.exit = originalExit;
    process.exitCode = originalExitCode;
    logger.error = originalLoggerError;
    env.OWNER_IDS = originalOwnerIds;
    env.ERROR_WEBHOOK_URL = originalWebhookUrl;
    clearIncidents();
  });

  it("setupErrorHandlers twice does not add process listeners", () => {
    const rejBefore = process.listenerCount("unhandledRejection");
    const uncBefore = process.listenerCount("uncaughtException");
    setupErrorHandlers(createMockClient());
    setupErrorHandlers(createMockClient());
    assert.equal(process.listenerCount("unhandledRejection"), rejBefore);
    assert.equal(process.listenerCount("uncaughtException"), uncBefore);
  });

  it("FATAL_CRASH rejection schedules bounded exit once after delay", async () => {
    assert.equal(CRASH_EXIT_DELAY_MS, 500);
    lastHandler("unhandledRejection")(
      new TypeError("boom fatal rejection 4c1"),
      Promise.resolve(),
    );
    assert.equal(isCrashExitPending(), true);
    assert.equal(exitCalls.length, 0);
    await new Promise((resolve) =>
      setTimeout(resolve, CRASH_EXIT_DELAY_MS + 50),
    );
    assert.deepEqual(exitCalls, [1]);
    lastHandler("unhandledRejection")(
      new TypeError("boom fatal rejection second 4c1"),
      Promise.resolve(),
    );
    await new Promise((resolve) =>
      setTimeout(resolve, CRASH_EXIT_DELAY_MS + 50),
    );
    assert.deepEqual(exitCalls, [1, 1]);
    assert.equal(downstreamRejections.length, 0);
  });

  it("DATABASE rejection stays log-only without exit", async () => {
    const dbErr = new Error("Sequelize connection refused 4c1");
    dbErr.name = "SequelizeConnectionError";
    lastHandler("unhandledRejection")(dbErr);
    assert.equal(isCrashExitPending(), false);
    await new Promise((resolve) =>
      setTimeout(resolve, CRASH_EXIT_DELAY_MS + 50),
    );
    assert.equal(exitCalls.length, 0);
    assert.equal(process.exitCode, originalExitCode);
  });

  it("TypeError fetch failed dengan atau tanpa cause.code tetap log-only (NETWORK_WS) tanpa exit", async () => {
    const fetchErr = new TypeError("fetch failed");
    fetchErr.cause = { code: "UND_ERR_CONNECT_TIMEOUT" };
    assert.equal(errorHandler.classifyError(fetchErr).category, "NETWORK_WS");
    assert.equal(
      errorHandler.classifyError(new TypeError("fetch failed")).category,
      "NETWORK_WS",
    );
    lastHandler("unhandledRejection")(fetchErr, Promise.resolve());
    assert.equal(isCrashExitPending(), false);
    await new Promise((resolve) =>
      setTimeout(resolve, CRASH_EXIT_DELAY_MS + 50),
    );
    assert.equal(exitCalls.length, 0);
  });

  it("GENERIC rejection stays log-only without exit", async () => {
    lastHandler("unhandledRejection")(new Error("plain generic rejection 4c1"));
    assert.equal(isCrashExitPending(), false);
    await new Promise((resolve) =>
      setTimeout(resolve, CRASH_EXIT_DELAY_MS + 50),
    );
    assert.equal(exitCalls.length, 0);
  });

  it("10062 rejection is ignored without exit", async () => {
    const err = new Error("Unknown interaction");
    err.code = 10062;
    lastHandler("unhandledRejection")(err);
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(isCrashExitPending(), false);
    assert.equal(exitCalls.length, 0);
  });

  it("sendErrorLog reject is caught to logger without second unhandled rejection", async () => {
    const badClient = {
      user: { tag: "Bad#0000" },
      shard: { ids: [0] },
      users: {
        fetch: async () => {
          throw new Error("send boom 4c1");
        },
      },
    };
    env.OWNER_IDS = ["123456789012345678"];
    const rejBefore = process.listenerCount("unhandledRejection");
    lastHandler("unhandledRejection")(
      new Error("generic send failure 4c1"),
      badClient,
    );
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(downstreamRejections.length, 0);
    assert.equal(process.listenerCount("unhandledRejection"), rejBefore);
    assert.equal(exitCalls.length, 0);
  });

  it("uncaught exception exits once and repeat while pending does not schedule again", async () => {
    const handler = lastHandler("uncaughtException");
    handler(new Error("uncaught boom 4c1 first"));
    assert.equal(isCrashExitPending(), true);
    assert.equal(process.exitCode, 1);
    handler(new Error("uncaught boom 4c1 second"));
    await new Promise((resolve) =>
      setTimeout(resolve, CRASH_EXIT_DELAY_MS + 50),
    );
    assert.deepEqual(exitCalls, [1]);
  });

  it("SIGHUP handlers are registered in index.js and shard.js without sending a real signal", () => {
    const repoRoot = path.join(__dirname, "..");
    const indexSrc = fs.readFileSync(path.join(repoRoot, "index.js"), "utf8");
    const shardSrc = fs.readFileSync(path.join(repoRoot, "shard.js"), "utf8");
    assert.ok(indexSrc.includes('process.on("SIGHUP", shutdown)'));
    assert.ok(shardSrc.includes('process.on("SIGHUP", shutdownManager)'));
    assert.equal(typeof process.listenerCount("SIGHUP"), "number");
  });

  it("shard.js exit 78 is gated after token branch and uses validateEnv result", () => {
    const repoRoot = path.join(__dirname, "..");
    const shardSrc = fs.readFileSync(path.join(repoRoot, "shard.js"), "utf8");
    const tokenBranch = shardSrc.indexOf("if (!env.TOKEN)");
    const gate = shardSrc.indexOf("if (!envConfigValid)");
    const exit78 = shardSrc.indexOf("process.exit(EXIT_CODE_BAD_CONFIG)");
    assert.ok(tokenBranch > -1);
    assert.ok(gate > tokenBranch);
    assert.ok(exit78 > gate);
    assert.ok(
      shardSrc.includes(
        "const envConfigValid = env.validateEnv({ fatal: false })",
      ),
    );
  });
});
