"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const lavalinkClusterManager = require("../src/managers/lavalinkClusterManager");
const nodeErrorHandler = require("../src/music/poru_events/nodeError");
const backupManager = require("../src/managers/backupManager");
const { logger } = require("../src/managers/logger");
const env = require("../src/config/env");

describe("Opsi A Operational Cleanup", () => {
  it("plugin/owner/power.js memisahkan backtick dari custom emoji status database", () => {
    const src = fs.readFileSync(
      path.join(__dirname, "../plugin/owner/power.js"),
      "utf8",
    );
    assert.equal(
      src.includes("`\\${pgStatus}`") || src.includes("`${pgStatus}`"),
      false,
      "Tag emoji custom pada pgStatus tidak boleh berada di dalam backtick",
    );
    assert.ok(src.includes('ui.getEmoji("tier_uncommon")} \\`Postgres OK\\`'));
  });

  it("cronManager & backupManager melewati auto backup lokal tanpa logger.error saat BACKUP_PASSPHRASE kosong", async (t) => {
    const cronSrc = fs.readFileSync(
      path.join(__dirname, "../src/managers/cronManager.js"),
      "utf8",
    );
    assert.ok(
      cronSrc.includes('runGuardedCronJob("Auto Backup Database"') &&
        cronSrc.includes("BACKUP_PASSPHRASE"),
      "Cron Auto Backup harus menjaga BACKUP_PASSPHRASE sebelum memanggil runBackup()",
    );

    const prevPass = env.BACKUP_PASSPHRASE;
    const errSpy = t.mock.method(logger, "error", () => {});
    const warnSpy = t.mock.method(logger, "warn", () => {});
    env.BACKUP_PASSPHRASE = "";
    try {
      const res = await backupManager.runBackup();
      assert.equal(res.success, false);
      assert.match(res.error, /BACKUP_PASSPHRASE/);
      assert.equal(errSpy.mock.callCount(), 0);
      assert.ok(warnSpy.mock.callCount() >= 1);
    } finally {
      env.BACKUP_PASSPHRASE = prevPass;
    }
  });

  it("nodeError.execute mencatat ENOTFOUND multi-node sebagai warn ke circuit breaker tanpa logger.error", async (t) => {
    lavalinkClusterManager.circuitBreaker.clearAll();
    const errSpy = t.mock.method(logger, "error", () => {});
    const warnSpy = t.mock.method(logger, "warn", () => {});
    const recordSpy = t.mock.method(lavalinkClusterManager, "recordNodeError");

    const fakeNodes = new Map([
      ["Hyperion", { name: "Hyperion", isConnected: false }],
      ["GlaceYT", { name: "GlaceYT", isConnected: false }],
    ]);
    const manager = { poru: { nodes: fakeNodes } };
    const dnsErr = new Error("getaddrinfo ENOTFOUND hyperion.kythia.xyz");
    dnsErr.code = "ENOTFOUND";

    await nodeErrorHandler.execute(manager, fakeNodes.get("Hyperion"), dnsErr);
    assert.equal(recordSpy.mock.callCount(), 1);
    assert.equal(errSpy.mock.callCount(), 0);
    assert.ok(warnSpy.mock.callCount() >= 1);
    lavalinkClusterManager.circuitBreaker.clearAll();
  });
});
