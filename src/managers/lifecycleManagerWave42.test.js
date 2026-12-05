"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const lifecycleManager = require("./lifecycleManager");
const cacheManager = require("./cacheManager");
const xpBuffer = require("../leveling/xpBuffer");
const redisManager = require("./redisManager");
const UserLeveling = require("../models/UserLeveling");
const { redactSecrets, writeToCentralLog } = require("./logWriter");

const REPO_ROOT = path.resolve(__dirname, "../..");

test("4C-2 F6 flushAllData gagal XP -> success false, flushedWrites dari cache sukses", async (t) => {
  const origXpFlush = xpBuffer.flush;
  const origCacheFlush = cacheManager.flushAll;
  t.after(() => {
    xpBuffer.flush = origXpFlush;
    cacheManager.flushAll = origCacheFlush;
  });
  xpBuffer.flush = async () => {
    throw new Error("xp boom");
  };
  cacheManager.flushAll = async () => {};
  const result = await lifecycleManager.flushAllData();
  assert.equal(result.success, false);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].target, "xpBuffer");
  assert.match(result.errors[0].message, /xp boom/);
  assert.equal(typeof result.flushedWrites, "number");
});

test("4C-2 F6 flushAllData gagal cache -> success false dan flushedWrites 0", async (t) => {
  const origXpFlush = xpBuffer.flush;
  const origCacheFlush = cacheManager.flushAll;
  t.after(() => {
    xpBuffer.flush = origXpFlush;
    cacheManager.flushAll = origCacheFlush;
  });
  xpBuffer.flush = async () => 0;
  cacheManager.flushAll = async () => {
    throw new Error("cache boom");
  };
  const result = await lifecycleManager.flushAllData();
  assert.equal(result.success, false);
  assert.equal(result.flushedWrites, 0);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].target, "cacheManager");
  assert.match(result.errors[0].message, /cache boom/);
});

test("4C-2 F6 flushAllData dua target gagal -> success false, dua errors", async (t) => {
  const origXpFlush = xpBuffer.flush;
  const origCacheFlush = cacheManager.flushAll;
  t.after(() => {
    xpBuffer.flush = origXpFlush;
    cacheManager.flushAll = origCacheFlush;
  });
  xpBuffer.flush = async () => {
    throw new AggregateError([new Error("xp inner")], "Flush XP belum selesai");
  };
  cacheManager.flushAll = async () => {
    throw new Error("cache boom");
  };
  const result = await lifecycleManager.flushAllData();
  assert.equal(result.success, false);
  assert.equal(result.flushedWrites, 0);
  assert.deepEqual(result.errors.map((entry) => entry.target).sort(), [
    "cacheManager",
    "xpBuffer",
  ]);
  assert.match(
    result.errors.find((e) => e.target === "xpBuffer").message,
    /xp inner/,
  );
});

test("4C-2 F6 flushAllData sukses -> success true, errors kosong", async (t) => {
  const origXpFlush = xpBuffer.flush;
  const origCacheFlush = cacheManager.flushAll;
  t.after(() => {
    xpBuffer.flush = origXpFlush;
    cacheManager.flushAll = origCacheFlush;
  });
  xpBuffer.flush = async () => 3;
  cacheManager.flushAll = async () => {};
  const result = await lifecycleManager.flushAllData();
  assert.equal(result.success, true);
  assert.deepEqual(result.errors, []);
});

function makeFakeRedisClient(overrides) {
  const calls = { del: [], multiExec: [] };
  const client = {
    isReady: true,
    rename: async () => "OK",
    hGetAll: async () => ({}),
    del: async (keys) => {
      calls.del.push(keys);
      return 1;
    },
    multi: () => {
      const ops = [];
      return {
        hIncrBy(key, field, value) {
          ops.push([key, field, value]);
          return this;
        },
        exec: async () => {
          calls.multiExec.push(ops.slice());
          return [10, 2];
        },
      };
    },
  };
  Object.assign(client, overrides);
  return { client, calls };
}

test("4C-2 F9 xpBuffer.flush hGetAll gagal -> reject AggregateError bukan 0, cleanup del jalan", async (t) => {
  const origClient = redisManager.client;
  const { client, calls } = makeFakeRedisClient({
    hGetAll: async () => {
      throw new Error("hgetall boom");
    },
  });
  redisManager.client = client;
  t.after(() => {
    redisManager.client = origClient;
  });
  await assert.rejects(xpBuffer.flush(), (err) => {
    assert.ok(err instanceof AggregateError);
    assert.match(err.message, /Flush XP belum selesai/);
    assert.equal(err.errors.length, 1);
    assert.match(err.errors[0].message, /hgetall boom/);
    return true;
  });
  assert.equal(calls.del.length, 1);
});

test("4C-2 F9 xpBuffer.flush user gagal -> requeue dipertahankan lalu reject AggregateError", async (t) => {
  const origClient = redisManager.client;
  const origFindOrCreate = UserLeveling.findOrCreate;
  const { client, calls } = makeFakeRedisClient({
    hGetAll: async (key) => {
      if (key.includes(xpBuffer.PENDING_XP_KEY)) return { "g1:u1": "10" };
      return { "g1:u1": "2" };
    },
  });
  redisManager.client = client;
  UserLeveling.findOrCreate = async () => {
    throw new Error("db boom");
  };
  t.after(() => {
    redisManager.client = origClient;
    UserLeveling.findOrCreate = origFindOrCreate;
  });
  await assert.rejects(xpBuffer.flush(), (err) => {
    assert.ok(err instanceof AggregateError);
    assert.equal(err.errors.length, 1);
    assert.match(err.errors[0].message, /db boom/);
    return true;
  });
  assert.equal(calls.multiExec.length, 1);
  const flat = calls.multiExec[0].flatMap((op) => op);
  assert.ok(flat.includes(10));
  assert.ok(flat.includes(2));
  assert.equal(calls.del.length, 1);
});

test("4C-2 F15 redactSecrets menyamarkan assignment secret umum", () => {
  assert.equal(redactSecrets("token=abc123"), "token=[REDACTED]");
  assert.equal(redactSecrets('api_key: "xyz-789"'), 'api_key: "[REDACTED]"');
  const json = redactSecrets('{"password":"hunter2"}');
  assert.ok(!json.includes("hunter2"));
  assert.ok(json.includes("[REDACTED]"));
  assert.equal(redactSecrets("halo naura apa kabar"), "halo naura apa kabar");
});

test("4C-2 F15 writeToCentralLog menulis entry teredaksi ke file", (t) => {
  const captured = [];
  t.mock.method(fs, "existsSync", () => false);
  t.mock.method(fs, "appendFileSync", (_file, data) => {
    captured.push(String(data));
  });
  writeToCentralLog({ level: "INFO", message: "token=supersecret masuk" });
  const joined = captured.join("\n");
  assert.ok(joined.includes("[REDACTED]"));
  assert.ok(!joined.includes("supersecret"));
});

test("4C-2 F15 writeToCentralLog gagal tulis -> console.error pola existing :184", (t) => {
  const errors = [];
  t.mock.method(fs, "existsSync", () => true);
  t.mock.method(fs, "statSync", () => ({ size: 100 }));
  t.mock.method(fs, "appendFileSync", () => {
    throw new Error("disk full");
  });
  t.mock.method(console, "error", (...args) => {
    errors.push(args.join(" "));
  });
  writeToCentralLog({ level: "INFO", message: "halo" });
  assert.ok(
    errors.some((line) =>
      line.includes("[Logger] Gagal menulis ke file log: disk full"),
    ),
  );
});

function runTeardownChild(lines) {
  const script = lines.join("\n");
  const result = spawnSync(process.execPath, ["-e", script], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    timeout: 30000,
    env: { ...process.env, NAURA_42_ROOT: REPO_ROOT, NODE_ENV: "test" },
  });
  const orderLine = (result.stdout || "")
    .split(/\r?\n/)
    .find((line) => line.startsWith("ORDER:"));
  assert.ok(
    orderLine,
    "child tidak mencetak ORDER: " +
      String(result.stdout) +
      String(result.stderr),
  );
  return { status: result.status, order: JSON.parse(orderLine.slice(6)) };
}

const CHILD_PRELUDE = [
  "const root = process.env.NAURA_42_ROOT;",
  "const path = require('path');",
  "const J = (...p) => path.join(root, ...p);",
  "const order = [];",
  "const dbm = require(J('src/managers/dbManager.js'));",
  "dbm.sequelize.close = async () => { order.push('sequelize.close'); };",
  "dbm.stopDatabaseHealthCheck = () => { order.push('stopHealth'); };",
  "const redis = require(J('src/managers/redisManager.js'));",
  "redis.client = { quit: async () => { order.push('redis.quit'); } };",
  "try { const pool = require(J('src/canvas/canvasWorkerPool.js')); pool.shutdown = async () => { order.push('canvas.shutdown'); }; } catch (_) {}",
  "const container = require(J('src/core/container.js'));",
  "const cache = require(J('src/managers/cacheManager.js'));",
  "let cacheCalls = 0;",
  "cache.flushAll = async () => { cacheCalls++; order.push('cache.flushAll.' + cacheCalls); };",
  "const xp = require(J('src/leveling/xpBuffer.js'));",
  "xp.stop = () => {};",
];

test("4C-2 F6/F7/F8/F10/F12 teardown gagal flush: dashboard.close await, flush kedua sebelum sequelize.close, stopHealth, exit 1", () => {
  const lines = [
    ...CHILD_PRELUDE,
    "xp.flush = async () => { order.push('xp.flush'); throw new Error('xp boom'); };",
    "container.value('dashboardServer', { close: async () => { await new Promise((r) => setTimeout(r, 10)); order.push('dashboard.close'); }, io: { close: () => order.push('dashboard.io.close') }, webServer: { close: () => order.push('dashboard.webServer.close') } });",
    "const lm = require(J('src/managers/lifecycleManager.js'));",
    "const client = { destroy: () => order.push('client.destroy'), shard: { send: (m) => { order.push('shard.send.' + m.type); return true; } } };",
    "(async () => { await lm.executeShutdown(client, { user: 'test', reason: 'wave42' }); console.log('ORDER:' + JSON.stringify(order)); })().catch((e) => { console.log('ORDER:' + JSON.stringify(order)); console.log('ERR:' + e.message); });",
  ];
  const { status, order } = runTeardownChild(lines);
  assert.equal(status, 1);
  assert.ok(order.includes("dashboard.close"));
  assert.ok(!order.includes("dashboard.io.close"));
  assert.ok(!order.includes("dashboard.webServer.close"));
  assert.ok(order.includes("cache.flushAll.1"));
  assert.ok(order.includes("cache.flushAll.2"));
  assert.ok(order.includes("shard.send.MANAGER_SHUTDOWN"));
  const destroyIdx = order.indexOf("client.destroy");
  const secondFlushIdx = order.indexOf("cache.flushAll.2");
  const stopHealthIdx = order.indexOf("stopHealth");
  const sequelizeCloseIdx = order.indexOf("sequelize.close");
  assert.ok(destroyIdx !== -1 && destroyIdx < secondFlushIdx);
  assert.ok(secondFlushIdx < stopHealthIdx);
  assert.ok(stopHealthIdx < sequelizeCloseIdx);
});

test("4C-2 F8/F6 teardown bersih: fallback io/webServer lama, flush kedua, exit 0", () => {
  const lines = [
    ...CHILD_PRELUDE,
    "xp.flush = async () => { order.push('xp.flush'); return 0; };",
    "container.value('dashboardServer', { io: { close: () => order.push('dashboard.io.close') }, webServer: { close: () => order.push('dashboard.webServer.close') } });",
    "const lm = require(J('src/managers/lifecycleManager.js'));",
    "const client = { destroy: () => order.push('client.destroy') };",
    "(async () => { const res = await lm.gracefulTeardown(client, { mode: 'shutdown', reason: 'wave42', user: 'test' }); order.push('teardown.flushFailed.' + Boolean(res && res.flushFailed)); console.log('ORDER:' + JSON.stringify(order)); })().catch((e) => { console.log('ORDER:' + JSON.stringify(order)); console.log('ERR:' + e.message); });",
  ];
  const { status, order } = runTeardownChild(lines);
  assert.equal(status, 0);
  assert.ok(order.includes("dashboard.io.close"));
  assert.ok(order.includes("dashboard.webServer.close"));
  assert.ok(order.includes("cache.flushAll.2"));
  assert.ok(order.includes("teardown.flushFailed.false"));
  assert.ok(
    order.indexOf("cache.flushAll.2") < order.indexOf("sequelize.close"),
  );
});
