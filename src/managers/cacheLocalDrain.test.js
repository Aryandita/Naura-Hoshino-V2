"use strict";
const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  Module = require("node:module");
const original = Module._load;
let updates = [],
  onUpdate = null;
const profile = {
  rawAttributes: { name: {} },
  update: async (values, options) => {
    updates.push({ values, options });
    if (onUpdate) await onUpdate();
    return [1];
  },
};
const survival = { rawAttributes: {}, update: async () => [1] };
const db = { sequelize: { models: { BusinessOperation: {} } } };
const log = { logger: { error() {}, warn() {}, info() {} } };
let Manager;
try {
  Module._load = function (request, parent, isMain) {
    if (parent && parent.filename.endsWith("cacheManager.js")) {
      if (request === "./dbManager") return db;
      if (request === "./redisManager") return {};
      if (request === "./idempotentBusinessTransaction") return {};
      if (request === "../managers/logger") return log;
      if (request === "../models/UserProfile") return profile;
      if (request === "../models/UserSurvival") return survival;
      if (request.startsWith("../models/")) return {};
    }
    return original.call(this, request, parent, isMain);
  };
  Manager = require("./cacheManager").constructor;
} finally {
  Module._load = original;
}

test("drain lokal mengulang ketika penulisan baru muncul selama flush", async (t) => {
  const manager = new Manager();
  updates = [];
  t.after(() => {
    onUpdate = null;
    if (manager.flushTimer) clearTimeout(manager.flushTimer);
  });
  manager._enqueue(manager.writeQueue, "u", { set: { name: "first" } });
  onUpdate = async () => {
    onUpdate = null;
    manager._enqueue(manager.writeQueue, "u", { set: { name: "second" } });
  };
  const result = await manager.drainLocalLegacyQueues();
  assert.deepEqual(result, {
    ok: true,
    scope: "current_instance_snapshot",
    rounds: 2,
    requiresQuiescence: true,
    persistenceVerified: false,
  });
  assert.deepEqual(
    updates.map((item) => item.values.name),
    ["first", "second"],
  );
  assert.equal(manager.pendingWrites, 0);
});

test("antrean dengan hasil tidak pasti tidak dinyatakan bersih", async (t) => {
  const manager = new Manager();
  t.after(() => {
    if (manager.flushTimer) clearTimeout(manager.flushTimer);
  });
  manager._uncertainWrites
    .get(manager.writeQueue)
    .set("u", { entry: { set: {}, inc: { balance: 1 } }, phase: "increment" });
  await assert.rejects(
    manager.drainLocalLegacyQueues(),
    /Flush cache belum selesai/,
  );
  assert.equal(manager.pendingWrites, 1);
});

test("drain satu proses tidak menguras antrean proses lain", async (t) => {
  const first = new Manager(),
    second = new Manager();
  updates = [];
  t.after(() => {
    for (const manager of [first, second])
      if (manager.flushTimer) clearTimeout(manager.flushTimer);
  });
  second._enqueue(second.writeQueue, "u", { set: { name: "legacy" } });
  const snapshot = await first.drainLocalLegacyQueues();
  assert.equal(snapshot.scope, "current_instance_snapshot");
  assert.equal(snapshot.requiresQuiescence, true);
  assert.equal(snapshot.persistenceVerified, false);
  assert.equal(second.pendingWrites, 1);
  assert.equal(updates.length, 0);
  await second.drainLocalLegacyQueues();
  assert.equal(second.pendingWrites, 0);
});

test("batas putaran tidak valid ditolak", async () => {
  const manager = new Manager();
  await assert.rejects(
    manager.drainLocalLegacyQueues({ maxRounds: 0 }),
    /tidak valid/,
  );
});

test("penulis yang tetap aktif menyebabkan drain berhenti tanpa menyatakan bersih", async (t) => {
  const manager = new Manager();
  updates = [];
  t.after(() => {
    onUpdate = null;
    if (manager.flushTimer) clearTimeout(manager.flushTimer);
  });
  let sequence = 0;
  onUpdate = async () =>
    manager._enqueue(manager.writeQueue, "u", {
      set: { name: "again-" + ++sequence },
    });
  manager._enqueue(manager.writeQueue, "u", { set: { name: "initial" } });
  await assert.rejects(
    manager.drainLocalLegacyQueues({ maxRounds: 2 }),
    /masih berubah/,
  );
  assert.equal(manager.pendingWrites, 1);
});

test("drain menunggu flushUser yang sedang berjalan", async (t) => {
  const manager = new Manager();
  let release, entered;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  t.after(() => {
    onUpdate = null;
    if (manager.flushTimer) clearTimeout(manager.flushTimer);
  });
  onUpdate = async () => {
    entered();
    await gate;
  };
  manager._enqueue(manager.writeQueue, "u", { set: { name: "first" } });
  const flushing = manager.flushUser("u");
  await started;
  let settled = false;
  const draining = manager.drainLocalLegacyQueues().then((value) => {
    settled = true;
    return value;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(settled, false);
  release();
  await flushing;
  assert.equal((await draining).scope, "current_instance_snapshot");
});
