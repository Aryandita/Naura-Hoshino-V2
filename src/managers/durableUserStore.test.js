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
} = require("./idempotentBusinessTransaction");
const { createDurableUserStore } = require("./durableUserStore");

function setup(storage) {
  const db = new Sequelize({ dialect: "sqlite", storage, logging: false });
  const Profile = db.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: { type: DataTypes.INTEGER, allowNull: false },
      name: DataTypes.STRING,
    },
    { timestamps: false },
  );
  const journal = createJournal(db, defineJournal(db), { profile: Profile });
  const executeBusiness = createIdempotentBusinessTransaction(
    journal,
    defineBusinessOperation(db),
  );
  const store = createDurableUserStore({
    journal,
    executeBusiness,
    models: { profile: Profile },
  });
  return { db, Profile, journal, executeBusiness, store };
}

test("store membaca hasil jurnal dan debit idempoten termasuk saldo tidak cukup", async (t) => {
  const { db, Profile, store } = setup(":memory:");
  t.after(() => db.close());
  await db.sync();
  await Profile.create({ userId: "u", balance: 10 });
  const target = { userId: "u", modelKey: "profile" };
  assert.equal(
    (
      await store.write({
        ...target,
        operationId: "credit",
        payload: { inc: { balance: 5 } },
      })
    ).balance,
    15,
  );
  const debit = {
    ...target,
    operationId: "a".repeat(64),
    field: "balance",
    amount: 12,
  };
  assert.deepEqual(await store.debit(debit), {
    ok: true,
    amount: 12,
    balance: 3,
  });
  assert.deepEqual(await store.debit(debit), {
    ok: true,
    amount: 12,
    balance: 3,
  });
  const insufficient = { ...debit, operationId: "b".repeat(64), amount: 4 };
  assert.deepEqual(await store.debit(insufficient), {
    ok: false,
    reason: "insufficient",
    balance: 3,
  });
  await store.write({
    ...target,
    operationId: "credit2",
    payload: { inc: { balance: 5 } },
  });
  assert.deepEqual(await store.debit(insufficient), {
    ok: false,
    reason: "insufficient",
    balance: 3,
  });
  assert.equal((await store.read(target)).balance, 8);
  await assert.rejects(
    store.debit({ ...debit, amount: 11 }),
    /permintaan berbeda/,
  );
  await assert.rejects(store.debit({ ...debit, field: "name" }), /tidak valid/);
  await assert.rejects(
    store.debit({ ...debit, amount: Number.MAX_SAFE_INTEGER + 1 }),
    /tidak valid/,
  );
  await assert.rejects(
    store.write({
      ...target,
      operationId: "invalid-null",
      payload: { set: { balance: null } },
    }),
    /tidak boleh null/,
  );
  assert.equal(
    await db.models.CacheWriteJournal.count({
      where: { operationId: "invalid-null" },
    }),
    0,
  );
  assert.equal((await store.read(target)).balance, 8);
});

test("store menolak jurnal atau model yang tidak sesuai", async (t) => {
  const first = setup(":memory:");
  const second = setup(":memory:");
  t.after(() => Promise.all([first.db.close(), second.db.close()]));
  assert.throws(
    () =>
      createDurableUserStore({
        journal: first.journal,
        executeBusiness: second.executeBusiness,
        models: { profile: first.Profile },
      }),
    /jurnal yang sama/,
  );
  const store = createDurableUserStore({
    journal: first.journal,
    executeBusiness: first.executeBusiness,
    models: { profile: second.Profile },
  });
  await assert.rejects(
    store.read({ userId: "u", modelKey: "profile" }),
    /koneksi berbeda/,
  );
});

test("dua koneksi tidak dapat mendebit saldo yang sama secara bersamaan", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-store-"));
  const filename = path.join(dir, "test.sqlite");
  const first = setup(filename);
  const second = setup(filename);
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await first.db.sync();
  await first.Profile.create({ userId: "u", balance: 10 });
  const request = {
    userId: "u",
    modelKey: "profile",
    field: "balance",
    amount: 7,
  };
  const results = await Promise.all([
    first.store.debit({ ...request, operationId: "a".repeat(64) }),
    second.store.debit({ ...request, operationId: "b".repeat(64) }),
  ]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.equal(
    results.filter((result) => result.reason === "insufficient").length,
    1,
  );
  assert.equal((await first.Profile.findByPk("u")).balance, 3);
});
