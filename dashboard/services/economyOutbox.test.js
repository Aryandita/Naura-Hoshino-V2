"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventBus } = require("../../src/core/eventBus");
const { Sequelize } = require("sequelize");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  defineEconomyEventOutbox,
} = require("../../src/models/EconomyEventOutbox");
const { verifyEconomyOutboxSchema } = require("../../src/managers/dbMigrator");
const { createEconomyOutboxDispatcher } = require("./economyOutbox");
const sharedEventBus = require("../../src/core/eventBus");
const RealtimeBridge = require("./realtimeBridge");
const CacheInvalidationService = require("./cacheInvalidation");
const redisManager = require("../../src/managers/redisManager");

test("outbox menyimpan event sampai listener dipanggil dan mengulang ID yang sama setelah gagal", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const Outbox = defineEconomyEventOutbox(sequelize);
  await sequelize.sync();
  await verifyEconomyOutboxSchema(sequelize);
  await Outbox.create({
    eventId: "event-1",
    payload: { type: "TRANSFER", from: "a", to: "b", grossAmount: 100 },
  });
  const eventBus = new EventBus();
  const dispatcher = createEconomyOutboxDispatcher({
    sequelize,
    Outbox,
    eventBus,
    logger: { warn() {} },
  });
  await assert.rejects(dispatcher.dispatchOnce(), /Listener/);
  assert.equal((await Outbox.findByPk("event-1")).dispatchedAt, null);
  const received = [];
  let failListener = true;
  eventBus.on("economy:transaction", async (payload) => {
    if (failListener) throw new Error("async listener failed");
    received.push(payload.eventId);
  });
  await assert.rejects(dispatcher.dispatchOnce(), /async listener failed/);
  assert.equal((await Outbox.findByPk("event-1")).dispatchedAt, null);
  failListener = false;
  Outbox.addHook("beforeUpdate", "failAck", () => {
    throw new Error("ack failed");
  });
  await assert.rejects(dispatcher.dispatchOnce(), /ack failed/);
  Outbox.removeHook("beforeUpdate", "failAck");
  assert.equal((await Outbox.findByPk("event-1")).dispatchedAt, null);
  assert.equal(await dispatcher.dispatchOnce(), true);
  assert.deepEqual(received, ["event-1", "event-1"]);
  assert.ok((await Outbox.findByPk("event-1")).dispatchedAt);
  assert.equal(await dispatcher.dispatchOnce(), false);
});

test("dua worker SQLite tidak memproses event yang sama secara bersamaan", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-outbox-"));
  const filename = path.join(dir, "test.sqlite");
  const first = new Sequelize({
    dialect: "sqlite",
    storage: filename,
    logging: false,
  });
  const second = new Sequelize({
    dialect: "sqlite",
    storage: filename,
    logging: false,
  });
  t.after(async () => {
    await Promise.all([first.close(), second.close()]);
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  const FirstOutbox = defineEconomyEventOutbox(first);
  const SecondOutbox = defineEconomyEventOutbox(second);
  await first.sync();
  await FirstOutbox.create({
    eventId: "event-1",
    payload: { type: "TRANSFER", from: "a", to: "b" },
  });
  const eventBus = new EventBus();
  let count = 0;
  eventBus.on("economy:transaction", async () => {
    count++;
  });
  const firstWorker = createEconomyOutboxDispatcher({
    sequelize: first,
    Outbox: FirstOutbox,
    eventBus,
    logger: { warn() {} },
  });
  const secondWorker = createEconomyOutboxDispatcher({
    sequelize: second,
    Outbox: SecondOutbox,
    eventBus,
    logger: { warn() {} },
  });
  const result = await Promise.all([
    firstWorker.dispatchOnce(),
    secondWorker.dispatchOnce(),
  ]);
  assert.equal(result.filter(Boolean).length, 1);
  assert.equal(count, 1);
});

test("dispatcher menunggu listener dashboard dan mengulang kegagalan invalidasi", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const Outbox = defineEconomyEventOutbox(sequelize);
  await sequelize.sync();
  await Outbox.create({
    eventId: "event-2",
    payload: { type: "TRANSFER", from: "a", to: "b" },
  });
  const originalListeners = new Set(
    sharedEventBus.rawListeners("economy:transaction"),
  );
  t.after(() => {
    for (const listener of sharedEventBus.rawListeners("economy:transaction"))
      if (!originalListeners.has(listener))
        sharedEventBus.removeListener("economy:transaction", listener);
  });
  let fail = true;
  t.mock.method(redisManager, "deleteCacheStrict", async () => {
    if (fail) throw new Error("redis unavailable");
  });
  t.mock.method(redisManager, "deleteByPrefixStrict", async () => {});
  const received = [];
  const socket = {
    connected: true,
    rooms: new Set(["user:a"]),
    request: {
      session: { passport: { user: { id: "a" } }, reload: (cb) => cb(null) },
    },
    emit: (_event, data) => received.push(data.eventId),
  };
  const io = {
    on() {},
    in: () => ({ fetchSockets: async () => [socket] }),
    emit() {},
    to: () => ({ emit() {} }),
  };
  const bridge = new RealtimeBridge(io, {});
  new CacheInvalidationService({ realtimeBridge: bridge });
  const dispatcher = createEconomyOutboxDispatcher({
    sequelize,
    Outbox,
    eventBus: sharedEventBus,
    logger: { warn() {} },
  });
  await assert.rejects(dispatcher.dispatchOnce(), /redis unavailable/);
  assert.equal((await Outbox.findByPk("event-2")).dispatchedAt, null);
  fail = false;
  assert.equal(await dispatcher.dispatchOnce(), true);
  assert.deepEqual(received, ["event-2", "event-2"]);
});
