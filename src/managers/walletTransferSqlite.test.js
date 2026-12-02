"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Sequelize, DataTypes } = require("sequelize");
const cacheManager = require("./cacheManager");
const redisManager = require("./redisManager");
const { sequelize } = require("./dbManager");
const UserProfile = require("../models/UserProfile");
const EconomyTransferTax = require("../models/EconomyTransferTax");
const EconomyEventOutbox = require("../models/EconomyEventOutbox");
const { verifyTransferTaxSchema } = require("./dbMigrator");
const { defineBusinessOperation } = require("./idempotentBusinessTransaction");
const economyContract = require("../domain/contracts/economyContract");
const eventBus = require("../core/eventBus");

test("transfer dompet atomik pada dua koneksi dan membatalkan kedua sisi saat gagal", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-wallet-transfer-"));
  const filename = path.join(dir, "test.sqlite");
  const setup = () => {
    const db = new Sequelize({
      dialect: "sqlite",
      storage: filename,
      logging: false,
    });
    const Profile = db.define(
      "Profile",
      {
        userId: { type: DataTypes.STRING, primaryKey: true },
        pratamaDollars: { type: DataTypes.INTEGER, defaultValue: 0 },
      },
      { paranoid: true },
    );
    const Tax = EconomyTransferTax.defineEconomyTransferTax(db);
    const Ledger = defineBusinessOperation(db);
    const Outbox = EconomyEventOutbox.defineEconomyEventOutbox(db);
    return { db, Profile, Tax, Ledger, Outbox };
  };
  const first = setup();
  const second = setup();
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await first.db.sync();
  await verifyTransferTaxSchema(first.db);
  await first.Profile.bulkCreate([
    { userId: "a", pratamaDollars: 100 },
    { userId: "b", pratamaDollars: 0 },
  ]);
  let failFlush = false;
  t.mock.method(cacheManager, "flushUser", async () => {
    if (failFlush) throw new Error("flush failed");
  });
  const invalidations = [];
  t.mock.method(redisManager, "deleteCache", async (key) => {
    invalidations.push(key);
    return true;
  });
  t.mock.method(sequelize, "getDialect", () => "sqlite");
  let next = 0;
  let loseAck = false;
  t.mock.method(sequelize, "transaction", async (options, callback) => {
    const result = await (next++ % 2 ? second : first).db.transaction(
      options,
      callback,
    );
    if (loseAck) {
      loseAck = false;
      throw new Error("commit response lost");
    }
    return result;
  });
  const select = (options) =>
    options.transaction?.sequelize === second.db ? second : first;
  t.mock.method(UserProfile, "findOne", (options) =>
    select(options).Profile.findOne(options),
  );
  t.mock.method(UserProfile, "findOrCreate", (options) =>
    select(options).Profile.findOrCreate(options),
  );
  let failTax = false;
  t.mock.method(EconomyTransferTax, "create", (values, options) => {
    if (failTax) throw new Error("tax write failed");
    return select(options).Tax.create(values, options);
  });
  const Ledger = sequelize.models.BusinessOperation;
  t.mock.method(Ledger, "findOne", (options) =>
    select(options).Ledger.findOne(options),
  );
  t.mock.method(Ledger, "create", (values, options) =>
    select(options).Ledger.create(values, options),
  );
  let failOutbox = false;
  t.mock.method(EconomyEventOutbox, "create", (values, options) => {
    if (failOutbox) throw new Error("outbox write failed");
    return select(options).Outbox.create(values, options);
  });

  const results = await Promise.all([
    cacheManager.transferProfileWallet("a", "b", 70),
    cacheManager.transferProfileWallet("a", "b", 70),
  ]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal(results.find((result) => !result.ok).reason, "insufficient");
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 30);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 70);
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "absent", 100)).reason,
    "insufficient",
  );
  assert.equal(await first.Profile.findByPk("absent"), null);
  assert.equal(
    (await cacheManager.transferProfileWallet("z-missing", "aa-new", 1)).reason,
    "no_profile",
  );
  assert.equal(await first.Profile.findByPk("aa-new"), null);
  await first.Profile.create({ userId: "aa-deleted", pratamaDollars: 5 });
  await first.Profile.destroy({ where: { userId: "aa-deleted" } });
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "aa-deleted", 100)).reason,
    "insufficient",
  );
  assert.ok(
    (await first.Profile.findByPk("aa-deleted", { paranoid: false })).deletedAt,
  );
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "aa-deleted", 1)).ok,
    true,
  );
  assert.equal((await first.Profile.findByPk("aa-deleted")).pratamaDollars, 6);
  await first.Profile.update(
    { pratamaDollars: 30 },
    { where: { userId: "a" } },
  );

  for (const instance of [first, second])
    instance.Profile.addHook("beforeUpdate", "failure", (row) => {
      if (row.userId === "b") throw new Error("recipient write failed");
    });
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "b", 10)).reason,
    "error",
  );
  for (const instance of [first, second])
    instance.Profile.removeHook("beforeUpdate", "failure");
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 30);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 70);
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "new", 10)).ok,
    true,
  );
  assert.equal((await first.Profile.findByPk("new")).pratamaDollars, 10);
  await first.Profile.update(
    { pratamaDollars: 2147483647 },
    { where: { userId: "b" } },
  );
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "b", 1)).reason,
    "recipient_limit",
  );
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 20);
  await first.Profile.update(
    { pratamaDollars: 70 },
    { where: { userId: "b" } },
  );
  const opposite = await Promise.all([
    cacheManager.transferProfileWallet("a", "b", 10),
    cacheManager.transferProfileWallet("b", "a", 10),
  ]);
  assert.equal(opposite.filter((result) => result.ok).length, 2);
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 20);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 70);
  failTax = true;
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "b", 10, { taxAmount: 2 }))
      .reason,
    "error",
  );
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 20);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 70);
  failTax = false;
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "b", 10, { taxAmount: 2 }))
      .ok,
    true,
  );
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 10);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 78);
  assert.equal((await first.Tax.findOne()).amount, 2);
  await first.Profile.update(
    { pratamaDollars: 100 },
    { where: { userId: "a" } },
  );
  await first.Profile.update({ pratamaDollars: 0 }, { where: { userId: "b" } });
  const requestId = "12345678-1234-4234-8234-123456789abc";
  failOutbox = true;
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "b", 10, { requestId }))
      .reason,
    "error",
  );
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 100);
  assert.equal(await first.Ledger.count(), 0);
  failOutbox = false;
  const repeated = await Promise.all([
    cacheManager.transferProfileWallet("a", "b", 10, { requestId }),
    cacheManager.transferProfileWallet("a", "b", 10, { requestId }),
  ]);
  assert.equal(repeated.filter((item) => item.ok).length, 2);
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 90);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 10);
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "b", 11, { requestId }))
      .reason,
    "request_conflict",
  );
  loseAck = true;
  const lostId = "22345678-1234-4234-8234-123456789abc";
  assert.equal(
    (
      await cacheManager.transferProfileWallet("a", "b", 10, {
        requestId: lostId,
      })
    ).reason,
    "error",
  );
  invalidations.length = 0;
  assert.equal(
    (
      await cacheManager.transferProfileWallet("a", "b", 10, {
        requestId: lostId,
      })
    ).ok,
    true,
  );
  assert.deepEqual(invalidations.sort(), ["user:profile:a", "user:profile:b"]);
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 80);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 20);
  assert.equal(
    (await cacheManager.transferProfileWallet("b", "a", 10, { requestId })).ok,
    true,
  );
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 90);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 10);
  const namedId = "32345678-1234-4234-8234-123456789abc";
  assert.equal(
    (
      await cacheManager.transferProfileWallet("a", "b", 10, {
        requestId: namedId,
        requestTarget: "old-username",
      })
    ).ok,
    true,
  );
  assert.equal(
    (
      await cacheManager.getProfileTransferReplay(
        "a",
        namedId,
        10,
        "old-username",
      )
    ).ok,
    true,
  );
  assert.equal(
    (
      await cacheManager.getProfileTransferReplay(
        "a",
        namedId,
        11,
        "old-username",
      )
    ).reason,
    "request_conflict",
  );
  await first.Profile.update(
    { pratamaDollars: 150 },
    { where: { userId: "a" } },
  );
  await first.Profile.update({ pratamaDollars: 0 }, { where: { userId: "b" } });
  let events = 0;
  t.mock.method(eventBus, "emit", (event) => {
    if (event === "economy:transaction") events++;
    return true;
  });
  const contractId = "42345678-1234-4234-8234-123456789abc";
  loseAck = true;
  assert.equal(
    (await economyContract.transfer("a", "b", 100, { requestId: contractId }))
      .reason,
    "TRANSFER_FAILED",
  );
  const retried = await economyContract.transfer("a", "b", 100, {
    requestId: contractId,
  });
  assert.equal(retried.ok, true);
  assert.equal(retried.netAmountReceived, 95);
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 50);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 95);
  assert.equal(await first.Tax.count(), 2);
  assert.equal(await first.Outbox.count({ where: { dispatchedAt: null } }), 5);
  assert.equal(events, 0);
  assert.equal(
    (await economyContract.transfer("a", "b", 101, { requestId: contractId }))
      .reason,
    "REQUEST_CONFLICT",
  );
  failFlush = true;
  assert.equal(
    (await cacheManager.transferProfileWallet("a", "b", 10)).reason,
    "error",
  );
  assert.equal((await first.Profile.findByPk("a")).pratamaDollars, 50);
  assert.equal((await first.Profile.findByPk("b")).pratamaDollars, 95);
});
