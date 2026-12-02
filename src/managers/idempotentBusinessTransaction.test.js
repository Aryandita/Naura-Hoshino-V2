"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Sequelize, DataTypes } = require("sequelize");
const { defineJournal, createJournal } = require("./durableWriteJournal");
const {
  defineBusinessOperation,
  createIdempotentBusinessTransaction,
  businessOperationId,
} = require("./idempotentBusinessTransaction");
const { verifyBusinessOperationSchema } = require("./dbMigrator");

function setup(storage) {
  const db = new Sequelize({ dialect: "sqlite", storage, logging: false });
  const Profile = db.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  const Journal = defineJournal(db);
  const Ledger = defineBusinessOperation(db);
  const journal = createJournal(db, Journal, { profile: Profile });
  return {
    db,
    Profile,
    Ledger,
    execute: createIdempotentBusinessTransaction(journal, Ledger),
  };
}

const refs = [
  { modelKey: "profile", userId: "a" },
  { modelKey: "profile", userId: "b" },
];
const operationId = "a".repeat(64);

test("ID stabil dipisahkan menurut jenis operasi dan identitas pengguna", () => {
  const id = businessOperationId("transfer", "user", "request");
  assert.match(id, /^[a-f0-9]{64}$/);
  assert.equal(id, businessOperationId("transfer", "user", "request"));
  assert.notEqual(id, businessOperationId("deposit", "user", "request"));
  assert.notEqual(id, businessOperationId("transfer", "other", "request"));
  assert.throws(
    () => businessOperationId("transfer", "user", ""),
    /tidak valid/,
  );
});
function request(amount = 4) {
  return {
    operationId,
    kind: "transfer",
    request: { sender: "a", recipient: "b", amount },
    references: refs,
  };
}
function transfer(amount, calls) {
  return async ([sender, recipient], transaction) => {
    calls.count++;
    if (sender.balance < amount) return { ok: false, reason: "insufficient" };
    sender.balance -= amount;
    recipient.balance += amount;
    await sender.save({ transaction });
    await recipient.save({ transaction });
    return { ok: true, amount };
  };
}

test("retry setelah commit tanpa respons mengembalikan hasil tanpa transfer kedua", async (t) => {
  const instance = setup(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await verifyBusinessOperationSchema(instance.db);
  await instance.Profile.bulkCreate([
    { userId: "a", balance: 10 },
    { userId: "b", balance: 0 },
  ]);
  const calls = { count: 0 };
  const transaction = instance.db.transaction.bind(instance.db);
  t.mock.method(instance.db, "transaction", async (...args) => {
    await transaction(...args);
    throw new Error("ack lost");
  });
  await assert.rejects(
    instance.execute(request(), transfer(4, calls)),
    /ack lost/,
  );
  t.mock.reset();
  assert.deepEqual(await instance.execute(request(), transfer(4, calls)), {
    ok: true,
    amount: 4,
  });
  assert.equal(calls.count, 1);
  assert.equal((await instance.Profile.findByPk("a")).balance, 6);
  assert.equal((await instance.Profile.findByPk("b")).balance, 4);
  await assert.rejects(
    instance.execute(request(5), transfer(5, calls)),
    /permintaan berbeda/,
  );
  assert.equal(calls.count, 1);
});

test("kegagalan ledger membatalkan kedua sisi transaksi", async (t) => {
  const instance = setup(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.bulkCreate([
    { userId: "a", balance: 10 },
    { userId: "b", balance: 0 },
  ]);
  t.mock.method(instance.Ledger, "create", async () => {
    throw new Error("ledger failed");
  });
  await assert.rejects(
    instance.execute(request(), transfer(4, { count: 0 })),
    /ledger failed/,
  );
  assert.equal((await instance.Profile.findByPk("a")).balance, 10);
  assert.equal((await instance.Profile.findByPk("b")).balance, 0);
  assert.equal(await instance.Ledger.count(), 0);
});

test("ledger dari koneksi berbeda ditolak", async (t) => {
  const first = setup(":memory:");
  const second = setup(":memory:");
  t.after(() => Promise.all([first.db.close(), second.db.close()]));
  const journal = createJournal(first.db, first.db.models.CacheWriteJournal, {
    profile: first.Profile,
  });
  assert.throws(
    () => createIdempotentBusinessTransaction(journal, second.Ledger),
    /koneksi transaksi yang sama/,
  );
});

test("hasil yang sudah commit dapat dibaca setelah baris sasaran dihapus", async (t) => {
  const instance = setup(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.bulkCreate([
    { userId: "a", balance: 10 },
    { userId: "b", balance: 0 },
  ]);
  const calls = { count: 0 };
  await instance.execute(request(), transfer(4, calls));
  await instance.Profile.destroy({ where: { userId: "b" } });
  assert.deepEqual(await instance.execute(request(), transfer(4, calls)), {
    ok: true,
    amount: 4,
  });
  assert.equal(calls.count, 1);
});

test("dua koneksi dengan ID sama hanya menjalankan satu transfer", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-business-test-"));
  const filename = path.join(dir, "test.sqlite");
  const first = setup(filename);
  const second = setup(filename);
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await first.db.sync();
  await first.Profile.bulkCreate([
    { userId: "a", balance: 10 },
    { userId: "b", balance: 0 },
  ]);
  const calls = { count: 0 };
  const results = await Promise.all([
    first.execute(request(), transfer(4, calls)),
    second.execute(request(), transfer(4, calls)),
  ]);
  assert.deepEqual(results, [
    { ok: true, amount: 4 },
    { ok: true, amount: 4 },
  ]);
  assert.equal(calls.count, 1);
  assert.equal((await first.Profile.findByPk("a")).balance, 6);
  assert.equal((await first.Profile.findByPk("b")).balance, 4);
});

test("hasil transaksi tetap idempoten setelah database dibuka ulang", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-business-restart-"));
  const filename = path.join(dir, "test.sqlite");
  let instance = setup(filename);
  t.after(async () => {
    await instance.db.close();
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await instance.db.sync();
  await instance.Profile.bulkCreate([
    { userId: "a", balance: 10 },
    { userId: "b", balance: 0 },
  ]);
  const calls = { count: 0 };
  assert.deepEqual(await instance.execute(request(), transfer(4, calls)), {
    ok: true,
    amount: 4,
  });
  await instance.db.close();
  instance = setup(filename);
  assert.deepEqual(await instance.execute(request(), transfer(4, calls)), {
    ok: true,
    amount: 4,
  });
  assert.equal(calls.count, 1);
  assert.equal((await instance.Profile.findByPk("a")).balance, 6);
  assert.equal((await instance.Profile.findByPk("b")).balance, 4);
});
