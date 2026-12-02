"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { Sequelize, DataTypes } = require("sequelize");
const {
  defineJournal,
  createJournal,
} = require("../../managers/durableWriteJournal");
const {
  defineBusinessOperation,
  createIdempotentBusinessTransaction,
} = require("../../managers/idempotentBusinessTransaction");
const { createAtomicShopTransaction } = require("./atomicShopTransaction");

function setup(storage = ":memory:") {
  const db = new Sequelize({ dialect: "sqlite", storage, logging: false });
  const Profile = db.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      pratamaDollars: DataTypes.INTEGER,
      medaliPermainan: DataTypes.INTEGER,
      inventory: {
        type: DataTypes.JSON,
        get() {
          const raw = this.getDataValue("inventory");
          if (typeof raw === "string") {
            try {
              const parsed = JSON.parse(raw);
              return Array.isArray(parsed) ? parsed : [];
            } catch {
              return [];
            }
          }
          return Array.isArray(raw) ? raw : [];
        },
      },
    },
    { timestamps: false },
  );
  const Survival = db.define(
    "Survival",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      sukamajuCoins: DataTypes.INTEGER,
      scholarshipVouchers: DataTypes.INTEGER,
      adishaDiamonds: DataTypes.INTEGER,
      propertyId: DataTypes.STRING,
      vehicle: DataTypes.STRING,
    },
    { timestamps: false },
  );
  const Journal = defineJournal(db),
    Ledger = defineBusinessOperation(db),
    journal = createJournal(db, Journal, {
      profile: Profile,
      survival: Survival,
    });
  return {
    db,
    Profile,
    Survival,
    Journal,
    Ledger,
    purchase: createAtomicShopTransaction(
      createIdempotentBusinessTransaction(journal, Ledger),
    ),
  };
}
async function seed(x) {
  await x.db.sync();
  await x.Profile.create({
    userId: "user",
    pratamaDollars: 100,
    medaliPermainan: 10,
    inventory: [],
  });
  await x.Survival.create({
    userId: "user",
    sukamajuCoins: 100,
    scholarshipVouchers: 10,
    adishaDiamonds: 0,
    propertyId: "jalanan",
    vehicle: "none",
  });
}
const order = (requestId, grant, currency = "sukamajuCoins", price = 30) => ({
  userId: "user",
  requestId,
  currency,
  price,
  grant,
});

test("debit dan pemberian properti atau barang disimpan dalam satu transaksi", async (t) => {
  const x = setup();
  t.after(() => x.db.close());
  await seed(x);
  assert.equal(
    (await x.purchase(order("1", { type: "property", value: "kos" }))).ok,
    true,
  );
  assert.equal((await x.Survival.findByPk("user")).sukamajuCoins, 70);
  assert.equal((await x.Survival.findByPk("user")).propertyId, "kos");
  assert.equal(
    (
      await x.purchase(
        order(
          "2",
          { type: "inventory", id: "apple", name: "Apel" },
          "pratamaDollars",
          25,
        ),
      )
    ).ok,
    true,
  );
  const profile = await x.Profile.findByPk("user");
  assert.equal(profile.pratamaDollars, 75);
  assert.deepEqual(profile.inventory, [
    { id: "apple", name: "Apel", amount: 1 },
  ]);
  assert.equal(
    (
      await x.purchase(
        order("3", { type: "vehicle", value: "bicycle" }, "sukamajuCoins", 200),
      )
    ).reason,
    "insufficient",
  );
  assert.equal((await x.Survival.findByPk("user")).vehicle, "none");
});

test("kegagalan simpan barang membatalkan debit dan ledger", async (t) => {
  const x = setup();
  t.after(() => x.db.close());
  await seed(x);
  x.Profile.addHook("beforeUpdate", "fail-item", () => {
    throw Error("simulated failure");
  });
  await assert.rejects(
    x.purchase(order("1", { type: "inventory", id: "apple", name: "Apel" })),
    /simulated failure/,
  );
  assert.equal((await x.Survival.findByPk("user")).sukamajuCoins, 100);
  assert.deepEqual((await x.Profile.findByPk("user")).inventory, []);
  assert.equal(await x.Ledger.count(), 0);
});

test("kegagalan ledger membatalkan pemberian dan debit", async (t) => {
  const x = setup();
  t.after(() => x.db.close());
  await seed(x);
  t.mock.method(x.Ledger, "create", async () => {
    throw Error("ledger unavailable");
  });
  await assert.rejects(
    x.purchase(order("ledger", { type: "property", value: "mansion" })),
    /ledger unavailable/,
  );
  const survival = await x.Survival.findByPk("user");
  assert.equal(survival.sukamajuCoins, 100);
  assert.equal(survival.propertyId, "jalanan");
});

test("retry setelah commit ambigu idempoten dan payload berbeda ditolak", async (t) => {
  const x = setup();
  t.after(() => x.db.close());
  await seed(x);
  const original = x.db.transaction.bind(x.db);
  t.mock.method(x.db, "transaction", async (...args) => {
    await original(...args);
    throw Error("ack lost");
  });
  const req = order("stable", { type: "vehicle", value: "motorcycle" });
  await assert.rejects(x.purchase(req), /ack lost/);
  t.mock.reset();
  assert.equal((await x.purchase(req)).ok, true);
  assert.equal((await x.Survival.findByPk("user")).sukamajuCoins, 70);
  await assert.rejects(
    x.purchase(order("stable", { type: "vehicle", value: "bicycle" })),
    /permintaan berbeda/,
  );
  assert.equal((await x.Survival.findByPk("user")).vehicle, "motorcycle");
});

test("mutasi jurnal tertunda dikuras sebelum saldo diperiksa", async (t) => {
  const x = setup();
  t.after(() => x.db.close());
  await seed(x);
  await x.Journal.create({
    operationId: "queued-1",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { pratamaDollars: 10 } },
    applied: false,
  });
  const result = await x.purchase(
    order("1", { type: "property", value: "rumah" }, "pratamaDollars", 105),
  );
  assert.equal(result.ok, true);
  assert.equal((await x.Profile.findByPk("user")).pratamaDollars, 5);
  assert.equal(
    (await x.Journal.findOne({ where: { operationId: "queued-1" } })).applied,
    true,
  );
});

test("dua koneksi dengan ID sama tidak melakukan debit dua kali", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-shop-transaction-"));
  const file = path.join(dir, "isolated.sqlite"),
    first = setup(file),
    second = setup(file);
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  });
  await seed(first);
  const req = order("same", { type: "inventory", id: "apple", name: "Apel" });
  const results = await Promise.all([
    first.purchase(req),
    second.purchase(req),
  ]);
  assert.deepEqual(results[0], results[1]);
  assert.equal((await first.Survival.findByPk("user")).sukamajuCoins, 70);
  assert.deepEqual((await first.Profile.findByPk("user")).inventory, [
    { id: "apple", name: "Apel", amount: 1 },
  ]);
});

test("dua pembelian berbeda tidak dapat menggunakan saldo yang sama", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-shop-balance-"));
  const file = path.join(dir, "isolated.sqlite"),
    first = setup(file),
    second = setup(file);
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  });
  await seed(first);
  const grant = { type: "inventory", id: "apple", name: "Apel" };
  const results = await Promise.all([
    first.purchase(order("a", grant, "sukamajuCoins", 70)),
    second.purchase(order("b", grant, "sukamajuCoins", 70)),
  ]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal(
    results.filter((result) => result.reason === "insufficient").length,
    1,
  );
  assert.equal((await first.Survival.findByPk("user")).sukamajuCoins, 30);
  assert.deepEqual((await first.Profile.findByPk("user")).inventory, [
    { id: "apple", name: "Apel", amount: 1 },
  ]);
});

test("dua barang berbeda tidak saling menimpa inventaris", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-shop-items-"));
  const file = path.join(dir, "isolated.sqlite"),
    first = setup(file),
    second = setup(file);
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(dir);
  });
  await seed(first);
  const results = await Promise.all([
    first.purchase(
      order(
        "a",
        { type: "inventory", id: "apple", name: "Apel" },
        "sukamajuCoins",
        20,
      ),
    ),
    second.purchase(
      order(
        "b",
        { type: "inventory", id: "pear", name: "Pir" },
        "sukamajuCoins",
        20,
      ),
    ),
  ]);
  assert.equal(
    results.every((result) => result.ok),
    true,
  );
  assert.equal((await first.Survival.findByPk("user")).sukamajuCoins, 60);
  assert.deepEqual(
    (await first.Profile.findByPk("user")).inventory
      .map((item) => item.id)
      .sort(),
    ["apple", "pear"],
  );
});

test("efek khusus, metadata tambahan dan input tidak valid ditolak sebelum mutasi", async (t) => {
  const x = setup();
  t.after(() => x.db.close());
  await seed(x);
  for (const grant of [
    { type: "effect", value: "trial_vip_1d" },
    { type: "inventory", id: "x", name: "X", effect: "vip" },
    { type: "property", value: "invalid" },
  ]) {
    await assert.rejects(x.purchase(order("x", grant)), /tidak didukung/);
  }
  await assert.rejects(
    x.purchase(
      order("x", { type: "property", value: "kos" }, "sukamajuCoins", -1),
    ),
    /tidak valid/,
  );
  assert.equal((await x.Survival.findByPk("user")).sukamajuCoins, 100);
  assert.equal(await x.Ledger.count(), 0);
});

test("inventaris JSON rusak tidak ditimpa dan saldo tidak terpotong", async (t) => {
  const x = setup();
  t.after(() => x.db.close());
  await seed(x);
  await x.Profile.update(
    { inventory: "not-json" },
    { where: { userId: "user" } },
  );
  assert.deepEqual((await x.Profile.findByPk("user")).get("inventory"), []);
  await assert.rejects(
    x.purchase(
      order("bad-inventory", { type: "inventory", id: "apple", name: "Apel" }),
    ),
    /Inventaris database tidak valid/,
  );
  assert.equal((await x.Survival.findByPk("user")).sukamajuCoins, 100);
  assert.equal(
    (await x.Profile.findByPk("user")).getDataValue("inventory"),
    "not-json",
  );
  assert.equal(await x.Ledger.count(), 0);
});
