"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { RedisSessionStore } = require("../middleware/redisSessionStore");

function createMockRedis(initial = {}) {
  const store = new Map(Object.entries(initial));
  const setCalls = [];
  const delCalls = [];
  return {
    store,
    setCalls,
    delCalls,
    async getCache(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async setCache(key, data, ttlSeconds) {
      store.set(key, data);
      setCalls.push({ key, data, ttlSeconds });
      return "OK";
    },
    async deleteCache(key) {
      store.delete(key);
      delCalls.push(key);
    },
  };
}

function callStore(fn, ...args) {
  return new Promise((resolve, reject) => {
    fn(...args, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

describe("RedisSessionStore", () => {
  it("menyimpan dan membaca sesi dengan prefix naura:sess: dan TTL dari cookie.maxAge", async () => {
    const mockRedis = createMockRedis();
    const store = new RedisSessionStore({ redis: mockRedis });

    const sess = {
      cookie: { maxAge: 3600_000 },
      user: { id: "123" },
    };

    await callStore(store.set.bind(store), "abc-1", sess);
    assert.equal(mockRedis.setCalls.length, 1);
    assert.equal(mockRedis.setCalls[0].key, "naura:sess:abc-1");
    assert.equal(mockRedis.setCalls[0].ttlSeconds, 3600);

    const loaded = await callStore(store.get.bind(store), "abc-1");
    assert.deepEqual(loaded, sess);
  });

  it("menghitung TTL dari cookie.expires dan memakai defaultTtlSeconds saat cookie tanpa expiry", async () => {
    const mockRedis = createMockRedis();
    const store = new RedisSessionStore({
      redis: mockRedis,
      prefix: "custom:",
      defaultTtlSeconds: 7200,
    });

    const futureIso = new Date(Date.now() + 90_000).toISOString();
    await callStore(store.set.bind(store), "s1", {
      cookie: { expires: futureIso },
    });
    assert.equal(mockRedis.setCalls[0].key, "custom:s1");
    assert.ok(
      mockRedis.setCalls[0].ttlSeconds >= 88 &&
        mockRedis.setCalls[0].ttlSeconds <= 91,
    );

    await callStore(store.touch.bind(store), "s2", { cookie: {} });
    assert.equal(mockRedis.setCalls[1].key, "custom:s2");
    assert.equal(mockRedis.setCalls[1].ttlSeconds, 7200);
  });

  it("mengembalikan null saat key tidak ditemukan dan meneruskan destroy serta error", async () => {
    const mockRedis = createMockRedis();
    const store = new RedisSessionStore({ redis: mockRedis });

    const missing = await callStore(store.get.bind(store), "missing");
    assert.equal(missing, null);

    await callStore(store.set.bind(store), "del-1", { ok: true });
    await callStore(store.destroy.bind(store), "del-1");
    assert.deepEqual(mockRedis.delCalls, ["naura:sess:del-1"]);
    assert.equal(await callStore(store.get.bind(store), "del-1"), null);

    const brokenStore = new RedisSessionStore({
      redis: {
        async getCache() {
          throw new Error("redis down");
        },
        async setCache() {
          throw new Error("redis down");
        },
        async deleteCache() {
          throw new Error("redis down");
        },
      },
    });
    await assert.rejects(
      () => callStore(brokenStore.get.bind(brokenStore), "x"),
      /redis down/,
    );
    await assert.rejects(
      () => callStore(brokenStore.set.bind(brokenStore), "x", {}),
      /redis down/,
    );
    await assert.rejects(
      () => callStore(brokenStore.destroy.bind(brokenStore), "x"),
      /redis down/,
    );
  });
});
