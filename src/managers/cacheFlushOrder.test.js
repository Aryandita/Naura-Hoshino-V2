"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const cacheManager = require("./cacheManager");

test("flushUser kedua menunggu flush user yang sedang berlangsung", async (t) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  t.mock.method(cacheManager, "_flushOne", async () => {
    if (++calls === 1) await gate;
  });
  const first = cacheManager.flushUser("flush-order-test");
  let finished = false;
  const second = cacheManager.flushUser("flush-order-test").then(() => {
    finished = true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(finished, false);
  assert.equal(calls, 1);
  release();
  await Promise.all([first, second]);
  assert.equal(calls, 4);
});

test("flushAll menunggu flush user sebelum mengambil antrean berikutnya", async (t) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const originalFlushOne = cacheManager._flushOne.bind(cacheManager);
  t.mock.method(cacheManager, "_flushOne", async (queue, ...args) => {
    if (
      queue === cacheManager.writeQueue ||
      queue === cacheManager.survivalQueue
    )
      await gate;
    else await originalFlushOne(queue, ...args);
  });
  const running = cacheManager.flushUser("flush-all-order-test");
  const queue = new Map([["next-user", { set: { value: 1 }, inc: {} }]]);
  const writes = [];
  const model = {
    rawAttributes: { value: {} },
    update: async () => writes.push("update"),
  };
  const flush = cacheManager._flushQueue(queue, model, "test");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(writes.length, 0);
  release();
  await Promise.all([running, flush]);
  assert.deepEqual(writes, ["update"]);
});

test("flushAll tidak selesai saat antrean kosong tetapi flush user masih berjalan", async (t) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  t.mock.method(cacheManager, "_flushOne", async () => {
    await gate;
  });
  const running = cacheManager.flushUser("flush-empty-order-test");
  let completed = false;
  const flush = cacheManager.flushAll().then(() => {
    completed = true;
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(completed, false);
  release();
  await Promise.all([running, flush]);
  assert.equal(completed, true);
});

test("beberapa pemanggil flushAll tidak menjalankan putaran bersamaan", async (t) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let active = 0;
  let peak = 0;
  let calls = 0;
  t.mock.method(cacheManager, "_flushQueue", async () => {
    active++;
    peak = Math.max(peak, active);
    if (++calls <= 2) await gate;
    else await new Promise((resolve) => setImmediate(resolve));
    active--;
  });
  const first = cacheManager.flushAll();
  const second = cacheManager.flushAll();
  const third = cacheManager.flushAll();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
  release();
  await Promise.all([first, second, third]);
  assert.equal(peak, 2);
});
