"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Sequelize, DataTypes } = require("sequelize");
const {
  initializeDurableJournal,
  initializeBusinessTransactions,
  writeThroughJournal,
  recoverJournalSweep,
} = require("./durableJournalRuntime");

test("inisialisasi SQLite dan pemulihan beberapa halaman memakai database terisolasi", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      day: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.create({ userId: "user", balance: 10 });
  await survival.create({ userId: "user", day: 1 });
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  await sequelize.models.CacheWriteJournal.create({
    operationId: "balance",
    userId: "user",
    modelKey: "profile",
    payload: { set: {}, inc: { balance: 5 } },
  });
  await sequelize.models.CacheWriteJournal.create({
    operationId: "day",
    userId: "user",
    modelKey: "survival",
    payload: { set: {}, inc: { day: 2 } },
  });
  const applied = [];
  const result = await recoverJournalSweep(journal, {
    limit: 1,
    onApplied: (entry) => applied.push(entry.operationId),
  });
  assert.equal(result.complete, true);
  assert.equal(result.scanComplete, true);
  assert.deepEqual(applied, ["balance", "day"]);
  assert.equal((await profile.findByPk("user")).balance, 15);
  assert.equal((await survival.findByPk("user")).day, 3);
  await profile.create({ userId: "recipient", balance: 0 });
  await sequelize.models.CacheWriteJournal.create({
    operationId: "later-credit",
    userId: "user",
    modelKey: "profile",
    payload: { set: {}, inc: { balance: 5 } },
  });
  const execute = await initializeBusinessTransactions({ sequelize, journal });
  const input = {
    operationId: "b".repeat(64),
    kind: "transfer",
    request: { amount: 4 },
    references: [
      { modelKey: "profile", userId: "user" },
      { modelKey: "profile", userId: "recipient" },
    ],
  };
  let calls = 0;
  const transfer = async ([sender, receiver], transaction) => {
    calls++;
    sender.balance -= 4;
    receiver.balance += 4;
    await sender.save({ transaction });
    await receiver.save({ transaction });
    return { ok: true };
  };
  assert.deepEqual(await execute(input, transfer), { ok: true });
  assert.deepEqual(await execute(input, transfer), { ok: true });
  assert.equal(calls, 1);
  assert.equal((await profile.findByPk("user")).balance, 16);
  assert.equal((await profile.findByPk("recipient")).balance, 4);
});

test("pemulihan gagal tidak dilaporkan selesai meskipun halaman sudah habis", async () => {
  const journal = {
    recoverPending: async () => ({
      applied: [],
      errors: [{ phase: "apply" }],
      nextSequence: "5",
      hasMore: false,
    }),
  };
  const result = await recoverJournalSweep(journal);
  assert.equal(result.scanComplete, true);
  assert.equal(result.complete, false);
  assert.equal(result.errors.length, 1);
});

test("pemulihan membatasi jumlah halaman dan mengembalikan posisi lanjutan", async () => {
  const journal = {
    recoverPending: async ({ afterSequence }) => ({
      applied: [],
      errors: [],
      nextSequence: String(Number(afterSequence) + 1),
      hasMore: true,
    }),
  };
  const result = await recoverJournalSweep(journal, { maxPages: 2 });
  assert.equal(result.scanComplete, false);
  assert.equal(result.complete, false);
  assert.equal(result.nextSequence, "2");
});

test("halaman lanjutan tidak mengklaim seluruh pemulihan selesai", async () => {
  const journal = {
    recoverPending: async () => ({
      applied: [],
      errors: [],
      nextSequence: "5",
      hasMore: false,
    }),
  };
  const result = await recoverJournalSweep(journal, { afterSequence: "3" });
  assert.equal(result.scanComplete, true);
  assert.equal(result.complete, false);
});

test("write-through menerapkan secara atomik dan retry memakai ID yang sama", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      day: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.create({ userId: "user", balance: 10 });
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  assert.equal(journal.append, undefined);
  const input = {
    operationId: "stable",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { balance: 5 } },
  };
  const increment = profile.increment;
  profile.increment = async () => {
    throw new Error("apply unavailable");
  };
  await assert.rejects(
    writeThroughJournal(journal, input),
    /apply unavailable/,
  );
  assert.equal((await profile.findByPk("user")).balance, 10);
  assert.equal(
    await sequelize.models.CacheWriteJournal.count({
      where: { operationId: "stable" },
    }),
    0,
  );
  profile.increment = increment;
  assert.equal((await writeThroughJournal(journal, input)).balance, 15);
  assert.equal((await writeThroughJournal(journal, input)).balance, 15);
  assert.equal(
    await sequelize.models.CacheWriteJournal.count({
      where: { operationId: "stable" },
    }),
    1,
  );
  await writeThroughJournal(journal, {
    ...input,
    operationId: "other",
    payload: { inc: { balance: 2 } },
  });
  assert.equal((await writeThroughJournal(journal, input)).balance, 17);
});

test("write-through memerlukan implementasi atomik", async () => {
  await assert.rejects(
    writeThroughJournal(
      { append() {}, transactAfterDrain() {} },
      { operationId: "x" },
    ),
    /Jurnal tidak valid/,
  );
});

test("kesalahan constraint tidak menyisakan entri yang menghalangi mutasi berikutnya", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: { type: DataTypes.INTEGER, validate: { max: 20 } },
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      day: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.create({ userId: "user", balance: 10 });
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  const target = { userId: "user", modelKey: "profile" };
  await assert.rejects(
    writeThroughJournal(journal, {
      ...target,
      operationId: "invalid",
      payload: { set: { balance: 21 } },
    }),
    /Validation/,
  );
  assert.equal(
    await sequelize.models.CacheWriteJournal.count({
      where: { operationId: "invalid" },
    }),
    0,
  );
  await assert.rejects(
    writeThroughJournal(journal, {
      ...target,
      operationId: "invalid-increment",
      payload: { inc: { balance: 11 } },
    }),
    /Validation/,
  );
  assert.equal(
    await sequelize.models.CacheWriteJournal.count({
      where: { operationId: "invalid-increment" },
    }),
    0,
  );
  assert.equal((await profile.findByPk("user")).balance, 10);
  assert.equal(
    (
      await writeThroughJournal(journal, {
        ...target,
        operationId: "valid",
        payload: { set: { balance: 12 } },
      })
    ).balance,
    12,
  );
  assert.equal(
    (
      await writeThroughJournal(journal, {
        ...target,
        operationId: "valid-increment",
        payload: { inc: { balance: 2 } },
      })
    ).balance,
    14,
  );
});

test("CHECK database menggulung balik catatan dan increment secara bersamaan", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: DataTypes.INTEGER,
    },
    { timestamps: false, tableName: "profiles" },
  );
  const survival = sequelize.define(
    "Survival",
    { userId: { type: DataTypes.STRING, primaryKey: true } },
    { timestamps: false },
  );
  await sequelize.query(
    "CREATE TABLE profiles (userId VARCHAR(255) PRIMARY KEY, balance INTEGER CHECK (balance <= 20))",
  );
  await survival.sync();
  await profile.create({ userId: "user", balance: 10 });
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  const target = { userId: "user", modelKey: "profile" };
  await assert.rejects(
    writeThroughJournal(journal, {
      ...target,
      operationId: "overflow",
      payload: { inc: { balance: 11 } },
    }),
  );
  assert.equal(
    await sequelize.models.CacheWriteJournal.count({
      where: { operationId: "overflow" },
    }),
    0,
  );
  assert.equal(
    (
      await writeThroughJournal(journal, {
        ...target,
        operationId: "valid-after",
        payload: { inc: { balance: 3 } },
      })
    ).balance,
    13,
  );
});

test("validator increment melihat nilai set dalam transaksi dan rollback saat gagal", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      limit: DataTypes.INTEGER,
      balance: {
        type: DataTypes.INTEGER,
        validate: {
          withinLimit(value) {
            if (value > this.limit) throw new Error("limit exceeded");
          },
        },
      },
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    { userId: { type: DataTypes.STRING, primaryKey: true } },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.create({ userId: "user", balance: 10, limit: 20 });
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  const input = {
    operationId: "combined",
    userId: "user",
    modelKey: "profile",
    payload: { set: { limit: 12 }, inc: { balance: 3 } },
  };
  await assert.rejects(writeThroughJournal(journal, input), /limit exceeded/);
  const row = await profile.findByPk("user");
  assert.equal(row.balance, 10);
  assert.equal(row.limit, 20);
  assert.equal(
    await sequelize.models.CacheWriteJournal.count({
      where: { operationId: "combined" },
    }),
    0,
  );
  await assert.rejects(
    writeThroughJournal(journal, {
      ...input,
      operationId: "inverse",
      payload: { set: { balance: 15 }, inc: { limit: -10 } },
    }),
    /limit exceeded/,
  );
  const afterInverse = await profile.findByPk("user");
  assert.equal(afterInverse.balance, 10);
  assert.equal(afterInverse.limit, 20);
  assert.equal(
    await sequelize.models.CacheWriteJournal.count({
      where: { operationId: "inverse" },
    }),
    0,
  );
});

test("normalisasi null divalidasi setelah increment menghasilkan nilai akhir", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: {
        type: DataTypes.INTEGER,
        allowNull: true,
        validate: { min: 1 },
      },
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    { userId: { type: DataTypes.STRING, primaryKey: true } },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.create({ userId: "user", balance: null });
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  const target = { userId: "user", modelKey: "profile" };
  assert.equal(
    (
      await writeThroughJournal(journal, {
        ...target,
        operationId: "valid",
        payload: { inc: { balance: 3 } },
      })
    ).balance,
    3,
  );
  await assert.rejects(
    writeThroughJournal(journal, {
      ...target,
      operationId: "invalid",
      payload: { inc: { balance: -3 } },
    }),
    /Validation/,
  );
  assert.equal((await profile.findByPk("user")).balance, 3);
});

test("recovery mempertahankan entri lama yang melanggar validator dan memproses pengguna lain", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: { type: DataTypes.INTEGER, validate: { max: 20 } },
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    { userId: { type: DataTypes.STRING, primaryKey: true } },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.bulkCreate([
    { userId: "bad", balance: 10 },
    { userId: "good", balance: 10 },
  ]);
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  const Journal = sequelize.models.CacheWriteJournal;
  await Journal.create({
    operationId: "bad-old",
    userId: "bad",
    modelKey: "profile",
    payload: { set: {}, inc: { balance: 11 } },
  });
  await Journal.create({
    operationId: "good-old",
    userId: "good",
    modelKey: "profile",
    payload: { set: {}, inc: { balance: 5 } },
  });
  const result = await recoverJournalSweep(journal);
  assert.equal(result.complete, false);
  assert.equal(result.errors.length, 1);
  assert.equal(
    (await Journal.findOne({ where: { operationId: "bad-old" } })).applied,
    false,
  );
  assert.equal((await profile.findByPk("bad")).balance, 10);
  assert.equal((await profile.findByPk("good")).balance, 15);
});

test("batas integer diperiksa sebelum penulisan atau increment", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: DataTypes.INTEGER,
      small: DataTypes.SMALLINT,
      total: DataTypes.BIGINT,
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    { userId: { type: DataTypes.STRING, primaryKey: true } },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.create({
    userId: "user",
    balance: 2147483647,
    small: -32768,
    total: Number.MAX_SAFE_INTEGER,
  });
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  const target = { userId: "user", modelKey: "profile" };
  const write = (operationId, payload) =>
    writeThroughJournal(journal, { ...target, operationId, payload });
  await assert.rejects(write("over", { inc: { balance: 1 } }), /rentang aman/);
  await assert.rejects(write("under", { inc: { small: -1 } }), /rentang aman/);
  await assert.rejects(write("unsafe", { inc: { total: 1 } }), /rentang aman/);
  await assert.rejects(
    write("set-over", { set: { balance: 2147483648 } }),
    /rentang aman/,
  );
  await assert.rejects(
    write("set-fraction", { set: { balance: 1.5 } }),
    /tidak aman/,
  );
  await assert.rejects(
    write("set-long", { set: { total: "0".repeat(1000) } }),
    /tidak valid/,
  );
  await assert.rejects(
    write("set-unsafe-string", { set: { total: "9007199254740992" } }),
    /rentang aman/,
  );
  assert.equal(await sequelize.models.CacheWriteJournal.count(), 0);
  const row = await write("valid", {
    set: { balance: -2147483648 },
    inc: { small: 1, total: -1 },
  });
  assert.equal(row.balance, -2147483648);
  assert.equal(row.small, -32767);
  assert.equal(Number(row.total), Number.MAX_SAFE_INTEGER - 1);
  assert.equal(
    Number((await write("safe-string", { set: { total: "42" } })).total),
    42,
  );
});

test("recovery melaporkan overflow lama tanpa kehilangan mutasi atau menghambat pengguna lain", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    { userId: { type: DataTypes.STRING, primaryKey: true } },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.bulkCreate([
    { userId: "bad", balance: 2147483647 },
    { userId: "good", balance: 10 },
  ]);
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  const Journal = sequelize.models.CacheWriteJournal;
  await Journal.create({
    operationId: "overflow-old",
    userId: "bad",
    modelKey: "profile",
    payload: { set: {}, inc: { balance: 1 } },
  });
  await Journal.create({
    operationId: "good-old",
    userId: "good",
    modelKey: "profile",
    payload: { set: {}, inc: { balance: 2 } },
  });
  const result = await recoverJournalSweep(journal);
  assert.equal(result.complete, false);
  assert.equal(result.errors.length, 1);
  assert.equal(
    (await Journal.findOne({ where: { operationId: "overflow-old" } })).applied,
    false,
  );
  assert.equal((await profile.findByPk("bad")).balance, 2147483647);
  assert.equal((await profile.findByPk("good")).balance, 12);
});

test("respons commit yang hilang tidak menerapkan mutasi atomik dua kali", async (t) => {
  const sequelize = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => sequelize.close());
  const profile = sequelize.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      balance: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  const survival = sequelize.define(
    "Survival",
    { userId: { type: DataTypes.STRING, primaryKey: true } },
    { timestamps: false },
  );
  await profile.sync();
  await survival.sync();
  await profile.create({ userId: "user", balance: 10 });
  const journal = await initializeDurableJournal({
    sequelize,
    profile,
    survival,
  });
  const input = {
    operationId: "lost",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { balance: 5 } },
  };
  const transaction = sequelize.transaction.bind(sequelize);
  t.mock.method(sequelize, "transaction", async (...args) => {
    await transaction(...args);
    throw new Error("ack lost");
  });
  await assert.rejects(writeThroughJournal(journal, input), /ack lost/);
  t.mock.reset();
  assert.equal((await writeThroughJournal(journal, input)).balance, 15);
  assert.equal(
    await sequelize.models.CacheWriteJournal.count({
      where: { operationId: "lost" },
    }),
    1,
  );
});
