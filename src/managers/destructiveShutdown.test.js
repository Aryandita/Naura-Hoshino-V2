"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const lifecycleManager = require("./lifecycleManager");

test("isSensitiveWorkspaceEntry classifies secrets and local stores first", () => {
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry(".env"), true);
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry(".env.local"), true);
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry(".env ALPHA"), true);
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry("cookies.txt"), true);
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry("data.db"), true);
  assert.equal(
    lifecycleManager.isSensitiveWorkspaceEntry("naura_fallback.sqlite.synced"),
    true,
  );
  assert.equal(
    lifecycleManager.isSensitiveWorkspaceEntry("prod-ca-2021.crt"),
    true,
  );
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry(".cache"), true);
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry("logs"), true);
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry("index.js"), false);
  assert.equal(lifecycleManager.isSensitiveWorkspaceEntry("src"), false);
});

test("wipeWorkspaceBestEffort deletes sensitive entries before other entries", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-wipe-test-"));
  try {
    fs.writeFileSync(path.join(tempDir, ".env"), "TOKEN=secret");
    fs.writeFileSync(path.join(tempDir, ".env.local"), "A=1");
    fs.writeFileSync(path.join(tempDir, "cookies.txt"), "cookie");
    fs.writeFileSync(path.join(tempDir, "data.db"), "db");
    fs.writeFileSync(path.join(tempDir, "prod.crt"), "cert");
    fs.mkdirSync(path.join(tempDir, ".cache"));
    fs.writeFileSync(path.join(tempDir, ".cache", "a.json"), "{}");
    fs.mkdirSync(path.join(tempDir, "logs"));
    fs.writeFileSync(path.join(tempDir, "logs", "x.log"), "log");
    fs.writeFileSync(path.join(tempDir, "index.js"), "console.log(1);");
    fs.mkdirSync(path.join(tempDir, "src"));
    fs.writeFileSync(path.join(tempDir, "src", "a.js"), "");

    const summary = lifecycleManager.wipeWorkspaceBestEffort(tempDir);

    assert.equal(summary.sensitiveFailed.length, 0);
    assert.equal(summary.failed.length, 0);
    assert.ok(summary.sensitiveRemoved.includes(".env"));
    assert.ok(summary.sensitiveRemoved.includes(".env.local"));
    assert.ok(summary.sensitiveRemoved.includes("cookies.txt"));
    assert.ok(summary.sensitiveRemoved.includes("data.db"));
    assert.ok(summary.sensitiveRemoved.includes("prod.crt"));
    assert.ok(summary.sensitiveRemoved.includes(".cache"));
    assert.ok(summary.sensitiveRemoved.includes("logs"));
    assert.ok(summary.removed.includes("index.js"));
    assert.ok(summary.removed.includes("src"));
    assert.deepEqual(fs.readdirSync(tempDir), []);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("wipeWorkspaceBestEffort refuses filesystem root and home directory", () => {
  const rootDir = path.parse(process.cwd()).root;
  assert.throws(
    () => lifecycleManager.wipeWorkspaceBestEffort(rootDir),
    /root/i,
  );
  assert.throws(
    () => lifecycleManager.wipeWorkspaceBestEffort(os.homedir()),
    /home/i,
  );
});

test("wipeWorkspaceBestEffort continues past locked entries and records failures", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-wipe-busy-"));
  const deleteOrder = [];
  const stubFs = {
    existsSync: () => true,
    readdirSync: () => ["index.js", ".env", "locked.bin", "cookies.txt"],
    rmSync: (fullPath) => {
      const base = path.basename(fullPath);
      deleteOrder.push(base);
      if (base === "locked.bin") {
        const err = new Error("EBUSY: resource busy");
        err.code = "EBUSY";
        throw err;
      }
    },
  };

  try {
    const summary = lifecycleManager.wipeWorkspaceBestEffort(tempDir, {
      fsModule: stubFs,
    });
    assert.deepEqual(deleteOrder, [
      ".env",
      "cookies.txt",
      "index.js",
      "locked.bin",
    ]);
    assert.deepEqual(summary.sensitiveRemoved, [".env", "cookies.txt"]);
    assert.deepEqual(summary.removed, ["index.js"]);
    assert.equal(summary.failed.length, 1);
    assert.equal(summary.failed[0].entry, "locked.bin");
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("executeDestructiveShutdown performs teardown and wipes temp directory when skipExit is true", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-destruct-"));
  try {
    fs.writeFileSync(path.join(tempDir, ".env"), "SECRET=1");
    fs.writeFileSync(path.join(tempDir, "app.js"), "module.exports = {};");

    const mockClient = {
      destroy() {},
      musicManager: { poru: { players: new Map(), nodes: new Map() } },
    };

    const result = await lifecycleManager.executeDestructiveShutdown(
      mockClient,
      {
        user: "Tester",
        reason: "Unit test destructive mode",
        targetDir: tempDir,
        skipExit: true,
      },
    );

    assert.ok(result.wipeSummary);
    assert.ok(result.wipeSummary.sensitiveRemoved.includes(".env"));
    assert.ok(result.wipeSummary.removed.includes("app.js"));
    assert.deepEqual(fs.readdirSync(tempDir), []);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
