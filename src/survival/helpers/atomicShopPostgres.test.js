"use strict";
const { test } = require("node:test"),
  assert = require("node:assert/strict");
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
const uri = process.env.NAURA_SHOP_TEST_PG_URI;

function setup() {
  const db = new Sequelize(uri, { logging: false });
  const Profile = db.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      pratamaDollars: DataTypes.INTEGER,
      medaliPermainan: DataTypes.INTEGER,
      inventory: DataTypes.JSON,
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
    Ledger,
    purchase: createAtomicShopTransaction(
      createIdempotentBusinessTransaction(journal, Ledger),
    ),
  };
}
const order = (requestId, price, grant) => ({
  userId: "user",
  requestId,
  currency: "sukamajuCoins",
  price,
  grant,
});

test(
  "PostgreSQL lokal: konkurensi, retry dan rollback transaksi toko",
  { skip: !uri },
  async (t) => {
    const parsed = new URL(uri);
    if (
      parsed.protocol !== "postgresql:" ||
      parsed.hostname !== "127.0.0.1" ||
      !/^\/naura_shop_test_[a-f0-9]{12}$/.test(parsed.pathname)
    )
      throw Error("Hanya database PostgreSQL uji lokal khusus yang diizinkan");
    const first = setup(),
      second = setup();
    t.after(() => Promise.all([first.db.close(), second.db.close()]));
    const [existing] = await first.db.query(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    if (existing.length) throw Error("Database uji harus kosong");
    await first.db.sync();
    await first.Profile.create({
      userId: "user",
      pratamaDollars: 100,
      medaliPermainan: 0,
      inventory: [],
    });
    await first.Survival.create({
      userId: "user",
      sukamajuCoins: 100,
      scholarshipVouchers: 0,
      adishaDiamonds: 0,
      propertyId: "jalanan",
      vehicle: "none",
    });
    const apple = { type: "inventory", id: "apple", name: "Apel" };
    const req = order("same", 20, apple);
    const duplicate = await Promise.all([
      first.purchase(req),
      second.purchase(req),
    ]);
    assert.deepEqual(duplicate[0], duplicate[1]);
    assert.equal((await first.Survival.findByPk("user")).sukamajuCoins, 80);
    assert.deepEqual((await first.Profile.findByPk("user")).inventory, [
      { id: "apple", name: "Apel", amount: 1 },
    ]);
    const competing = await Promise.all([
      first.purchase(order("a", 60, { type: "property", value: "kos" })),
      second.purchase(order("b", 60, { type: "vehicle", value: "bicycle" })),
    ]);
    assert.equal(competing.filter((r) => r.ok).length, 1);
    assert.equal(
      competing.filter((r) => r.reason === "insufficient").length,
      1,
    );
    assert.equal((await first.Survival.findByPk("user")).sukamajuCoins, 20);
    t.mock.method(first.Ledger, "create", async () => {
      throw Error("ledger failure");
    });
    await assert.rejects(
      first.purchase(order("rollback", 10, apple)),
      /ledger failure/,
    );
    assert.equal((await first.Survival.findByPk("user")).sukamajuCoins, 20);
    assert.deepEqual((await first.Profile.findByPk("user")).inventory, [
      { id: "apple", name: "Apel", amount: 1 },
    ]);
  },
);
