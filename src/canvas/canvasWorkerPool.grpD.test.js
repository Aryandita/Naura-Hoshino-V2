"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const { Worker } = require("node:worker_threads");

const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), "canvas-grpd-"));
const echoWorkerPath = path.join(stubDir, "echoWorker.js");
const neverWorkerPath = path.join(stubDir, "neverWorker.js");
const exitWorkerPath = path.join(stubDir, "exitWorker.js");
const throwWorkerPath = path.join(stubDir, "throwWorker.js");

fs.writeFileSync(
  echoWorkerPath,
  [
    '"use strict";',
    'const { parentPort } = require("node:worker_threads");',
    'parentPort.on("message", ({ id, payload }) => {',
    '  if (payload && payload.mode === "hang") return;',
    "  parentPort.postMessage({ id, success: true, result: payload });",
    "});",
    "",
  ].join("\n"),
  "utf8",
);
fs.writeFileSync(
  neverWorkerPath,
  [
    '"use strict";',
    'const { parentPort } = require("node:worker_threads");',
    'parentPort.on("message", () => {});',
    "",
  ].join("\n"),
  "utf8",
);
fs.writeFileSync(
  exitWorkerPath,
  [
    '"use strict";',
    'const { parentPort } = require("node:worker_threads");',
    'parentPort.on("message", ({ payload }) => {',
    '  if (payload && payload.mode === "code3") return process.exit(3);',
    '  if (payload && payload.mode === "code0") process.exit(0);',
    "});",
    "",
  ].join("\n"),
  "utf8",
);
fs.writeFileSync(
  throwWorkerPath,
  [
    '"use strict";',
    'const { parentPort } = require("node:worker_threads");',
    'parentPort.on("message", () => { throw new Error("stub boom"); });',
    "",
  ].join("\n"),
  "utf8",
);

// Capture real Worker construction so _createWorker can be redirected to stubs.
const realWorkerCtor = Worker;
class StubWorker extends realWorkerCtor {
  constructor(scriptPath) {
    const base = path.basename(String(scriptPath));
    const replacement =
      globalThis.__GRPD_STUBS__ && globalThis.__GRPD_STUBS__[base]
        ? globalThis.__GRPD_STUBS__[base]
        : scriptPath;
    super(replacement);
  }
}
require.cache[require.resolve("node:worker_threads")] = {
  exports: { Worker: StubWorker, parentPort: null },
};
// Plain exports-object swap as well for resolvers that read properties lazily.
const wt = require("node:worker_threads");
Object.defineProperty(wt, "Worker", { value: StubWorker, configurable: true });

globalThis.__GRPD_STUBS__ = {
  "canvasWorker.js": echoWorkerPath,
};

const poolModulePath = require.resolve("./canvasWorkerPool");
delete require.cache[poolModulePath];
const { CanvasWorkerPool } = (() => {
  const src = fs.readFileSync(poolModulePath, "utf8");
  const patched = src.replace(
    "module.exports = canvasWorkerPool;",
    "module.exports = canvasWorkerPool;\nmodule.exports.CanvasWorkerPool = (require(" +
      JSON.stringify(poolModulePath) +
      ") && null) || CanvasWorkerPool;",
  );
  const mod = { exports: {} };
  const factory = new Function(
    "module",
    "exports",
    "require",
    "__filename",
    "__dirname",
    patched,
  );
  factory(
    mod,
    mod.exports,
    require,
    poolModulePath,
    path.dirname(poolModulePath),
  );
  return mod.exports;
})();

const pools = [];
function makePool(size) {
  const pool = new CanvasWorkerPool(size);
  pools.push(pool);
  return pool;
}

function waitFor(predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      let value = false;
      try {
        value = predicate();
      } catch (_) {
        value = false;
      }
      if (value) {
        clearInterval(timer);
        resolve(true);
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error("waitFor timed out"));
      }
    }, 20);
  });
}

after(async () => {
  for (const pool of pools) {
    try {
      await pool.shutdown();
    } catch (_) {
      // already shut down
    }
  }
  try {
    fs.rmSync(stubDir, { recursive: true, force: true });
  } catch (_) {
    // temp cleanup best effort
  }
});

describe("Grup D canvasWorkerPool E1-E5", () => {
  it("E1 timeout running task replaces its worker and next task runs", async () => {
    globalThis.__GRPD_STUBS__["canvasWorker.js"] = echoWorkerPath;
    const pool = makePool(1);
    pool.init();
    await waitFor(() => pool.freeWorkers.length === 1);
    const firstWorker = pool.freeWorkers[0];

    await assert.rejects(
      pool.runTask("hangTask", { mode: "hang" }, 120),
      /timed out after 120ms/,
    );
    await waitFor(
      () => pool.workers.length === 1 && pool.freeWorkers.length === 1,
    );
    const secondWorker = pool.freeWorkers[0];
    assert.notEqual(
      secondWorker,
      firstWorker,
      "timed out worker must be replaced",
    );

    const result = await pool.runTask("echoTask", { value: "ok-e1" }, 3000);
    assert.equal(result.value, "ok-e1");
    await pool.shutdown();
  });

  it("E2 queued task timeout is never dispatched", async () => {
    globalThis.__GRPD_STUBS__["canvasWorker.js"] = neverWorkerPath;
    const pool = makePool(1);
    pool.init();
    await waitFor(() => pool.freeWorkers.length === 1);

    const running = pool.runTask("blocker", {}, 5000);
    const runningAssertion = assert.rejects(
      running,
      /timed out|shutting down|exited/,
    );
    const queued = pool.runTask("queuedTask", { mode: "queued" }, 100);
    await assert.rejects(queued, /timed out after 100ms/);
    assert.equal(
      pool.taskQueue.some((entry) => entry.task === "queuedTask"),
      false,
      "timed-out queued entry must be removed",
    );

    const onlyWorker = pool.workers[0];
    let dispatched = false;
    const originalPost = onlyWorker.postMessage.bind(onlyWorker);
    onlyWorker.postMessage = (message) => {
      if (message && message.task === "queuedTask") dispatched = true;
      return originalPost(message);
    };
    await pool.shutdown();
    await runningAssertion;
    assert.equal(dispatched, false, "stale queued task must never postMessage");
  });

  it("E3 shutdown rejects pending immediately and execute after shutdown rejects fast", async () => {
    globalThis.__GRPD_STUBS__["canvasWorker.js"] = neverWorkerPath;
    const pool = makePool(1);
    pool.init();
    await waitFor(() => pool.freeWorkers.length === 1);

    const task = pool.runTask("never", {}, 60000);
    const assertion = assert.rejects(task, /shutting down/);
    const started = Date.now();
    const shutdownPromise = pool.shutdown();
    await assertion;
    assert.ok(Date.now() - started < 2000, "pending must reject immediately");
    await shutdownPromise;
    assert.equal(pool.isInitialized, false);
    assert.equal(pool.pendingTasks.size, 0);
    assert.equal(pool.taskQueue.length, 0);
    assert.equal(pool.userTaskCounts.size, 0);

    await assert.rejects(pool.runTask("after", {}, 1000), /shutting down/);
    await assert.rejects(
      pool.execute({ task: "after", payload: {}, timeoutMs: 1000 }),
      /shutting down/,
    );
  });

  it("E4 worker exit(3) rejects its pending task quickly", async () => {
    globalThis.__GRPD_STUBS__["canvasWorker.js"] = exitWorkerPath;
    const pool = makePool(1);
    pool.init();
    await waitFor(() => pool.freeWorkers.length === 1);

    const started = Date.now();
    await assert.rejects(
      pool.runTask("exitTask", { mode: "code3" }, 60000),
      /exited with code 3/,
    );
    assert.ok(
      Date.now() - started < 3000,
      "exit rejection must be fast, not timeout-bound",
    );
    await waitFor(
      () => pool.workers.length === 1 && pool.freeWorkers.length === 1,
    );
    await pool.shutdown();
  });

  it("E4 worker throw error+exit rejects pending once without double replace", async () => {
    globalThis.__GRPD_STUBS__["canvasWorker.js"] = throwWorkerPath;
    const pool = makePool(1);
    pool.init();
    await waitFor(() => pool.freeWorkers.length === 1);

    await assert.rejects(
      pool.runTask("throwTask", {}, 60000),
      /Worker #0 error: stub boom/,
    );
    await waitFor(
      () => pool.workers.length === 1 && pool.freeWorkers.length === 1,
    );
    await new Promise((resolve) => setTimeout(resolve, 350));
    assert.equal(pool.workers.length, 1, "error+exit must not double-replace");
    assert.equal(pool.freeWorkers.length, 1);
    await pool.shutdown();
  });

  it("E4 worker clean exit(0) with pending rejects and replaces once", async () => {
    globalThis.__GRPD_STUBS__["canvasWorker.js"] = exitWorkerPath;
    const pool = makePool(1);
    pool.init();
    await waitFor(() => pool.freeWorkers.length === 1);

    await assert.rejects(
      pool.runTask("cleanExitTask", { mode: "code0" }, 60000),
      /exited with code 0/,
    );
    await waitFor(
      () => pool.workers.length === 1 && pool.freeWorkers.length === 1,
    );
    await new Promise((resolve) => setTimeout(resolve, 250));
    assert.equal(pool.workers.length, 1);
    await pool.shutdown();
  });

  it("E5 object timeoutMs=0 uses ?? (times out immediately, not 30s fallback)", async () => {
    globalThis.__GRPD_STUBS__["canvasWorker.js"] = neverWorkerPath;
    const pool = makePool(1);
    pool.init();
    await waitFor(() => pool.freeWorkers.length === 1);

    const started = Date.now();
    await assert.rejects(
      pool.execute({ task: "never", payload: {}, timeoutMs: 0 }),
      /timed out after 0ms/,
    );
    assert.ok(
      Date.now() - started < 2000,
      "timeoutMs 0 must not fall back to 30000",
    );
    await pool.shutdown();
  });

  it("E6 initial/respawn worker dispatches queued tasks via _returnWorker and clears crash timers on shutdown", async () => {
    globalThis.__GRPD_STUBS__["canvasWorker.js"] = exitWorkerPath;
    const pool = makePool(1);
    pool._replaceWorker({ terminate: async () => {} }, echoWorkerPath, 0, true);
    assert.equal(
      pool._respawnTimers.size,
      0,
      "untracked worker should not schedule respawn",
    );

    pool.init();
    await waitFor(() => pool.freeWorkers.length === 1);
    await assert.rejects(
      pool.runTask("exitTask", { mode: "code3" }, 60000),
      /exited with code 3/,
    );
    // Segera shutdown saat crash timer/respawn berjalan tidak boleh meninggalkan timer gantung
    await pool.shutdown();
    assert.equal(pool._respawnTimers.size, 0);
  });
});
