"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { Sequelize, DataTypes } = require("sequelize");
const { defineJournal, createJournal } = require("./durableWriteJournal");
const { verifyJournalSchema } = require("./dbMigrator");

function databaseAt(storage) {
  const db = new Sequelize({ dialect: "sqlite", storage, logging: false });
  const Profile = db.define(
    "Profile",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      bank: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 0 },
      label: DataTypes.STRING,
      lastSeen: DataTypes.DATE,
    },
    { timestamps: false },
  );
  const Survival = db.define(
    "Survival",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      day: DataTypes.INTEGER,
    },
    { timestamps: false },
  );
  const Journal = defineJournal(db);
  return {
    db,
    Profile,
    Survival,
    Journal,
    journal: createJournal(db, Journal, {
      profile: Profile,
      survival: Survival,
    }),
  };
}

// Meniru entri dari versi lama; bukan API untuk membuat mutasi baru.
async function seedPending(
  instance,
  { operationId, userId, modelKey, payload },
) {
  return instance.Journal.create({
    operationId,
    userId,
    modelKey,
    payload: { set: payload.set || {}, inc: payload.inc || {} },
    applied: false,
  });
}

test("jurnal bertahan setelah restart dan menerapkan operasi satu kali berurutan", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-journal-test-"));
  const filename = path.join(dir, "journal.sqlite");
  let instance = databaseAt(filename);
  t.after(async () => {
    await instance.db.close();
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await instance.db.sync();
  await verifyJournalSchema(instance.db);
  await instance.Profile.create({ userId: "user", bank: 50 });
  const first = {
    operationId: "op-1",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { bank: 100 } },
  };
  await seedPending(instance, first);
  await seedPending(instance, {
    operationId: "op-2",
    userId: "user",
    modelKey: "profile",
    payload: { set: { bank: 20 } },
  });
  await seedPending(instance, {
    operationId: "op-3",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { bank: 7 } },
  });
  await instance.db.close();
  instance = databaseAt(filename);
  assert.equal(await instance.journal.applyNext("user", "profile"), "op-1");
  assert.equal(await instance.journal.applyNext("user", "profile"), "op-2");
  assert.equal(await instance.journal.applyNext("user", "profile"), "op-3");
  assert.equal(await instance.journal.applyNext("user", "profile"), null);
  assert.equal((await instance.Profile.findByPk("user")).bank, 27);
  assert.equal((await instance.journal.writeAtomic(first)).bank, 27);
  assert.equal(await instance.journal.applyNext("user", "profile"), null);
  await assert.rejects(
    instance.journal.writeAtomic({ ...first, payload: { inc: { bank: 101 } } }),
    /sudah digunakan/,
  );
});

test("pemeriksaan skema menolak jurnal tanpa kunci operasi unik", async () => {
  const columns = Object.fromEntries(
    [
      "sequence",
      "operationId",
      "userId",
      "modelKey",
      "payload",
      "applied",
      "createdAt",
      "updatedAt",
    ].map((key) => [
      key,
      {
        primaryKey: key === "sequence",
        autoIncrement: key === "sequence",
        allowNull: false,
        type:
          key === "sequence"
            ? "BIGINT"
            : key === "payload"
              ? "JSON"
              : key === "applied"
                ? "BOOLEAN"
                : "TEXT",
      },
    ]),
  );
  const fake = {
    options: { dialect: "mysql" },
    getQueryInterface: () => ({
      describeTable: async () => columns,
      showIndex: async () => [],
    }),
  };
  await assert.rejects(verifyJournalSchema(fake), /Kunci unik operationId/);
  columns.sequence.type = "TEXT";
  fake.options.dialect = "sqlite";
  await assert.rejects(verifyJournalSchema(fake), /Tipe sequence/);
});

test("pemeriksaan jurnal PostgreSQL menolak RLS mati atau peran tanpa akses", async () => {
  const columns = Object.fromEntries(
    [
      "sequence",
      "operationId",
      "userId",
      "modelKey",
      "payload",
      "applied",
      "createdAt",
      "updatedAt",
    ].map((key) => [
      key,
      {
        primaryKey: key === "sequence",
        allowNull: false,
        type:
          key === "sequence"
            ? "BIGINT"
            : key === "payload"
              ? "JSON"
              : key === "applied"
                ? "BOOLEAN"
                : "TEXT",
      },
    ]),
  );
  const indexes = [
    [true, ["operationId"]],
    [false, ["modelKey", "userId", "applied", "sequence"]],
    [false, ["applied", "sequence"]],
  ].map(([unique, fields]) => ({
    unique,
    fields: fields.map((attribute) => ({ attribute })),
  }));
  let state = {
    enabled: false,
    active: false,
    has_policy: false,
    table_access: true,
    sequence_access: true,
  };
  const fake = {
    options: { dialect: "postgres" },
    getQueryInterface: () => ({
      describeTable: async () => columns,
      showIndex: async () => indexes,
    }),
    query: async () => [[state]],
  };
  await assert.rejects(verifyJournalSchema(fake), /RLS atau peran/);
  state = {
    enabled: true,
    active: true,
    has_policy: false,
    table_access: true,
    sequence_access: true,
  };
  await assert.rejects(verifyJournalSchema(fake), /RLS atau peran/);
  state = {
    enabled: true,
    active: false,
    has_policy: false,
    table_access: true,
    sequence_access: false,
  };
  await assert.rejects(verifyJournalSchema(fake), /RLS atau peran/);
  state = {
    enabled: true,
    active: false,
    has_policy: false,
    table_access: true,
    sequence_access: true,
  };
  await verifyJournalSchema(fake);
});

test("mutasi atomik yang diakui bertahan setelah proses pekerja berhenti mendadak", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-journal-crash-"));
  const filename = path.join(dir, "journal.sqlite");
  let instance = databaseAt(filename);
  t.after(async () => {
    await instance.db.close();
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await instance.db.sync();
  await instance.Profile.create({ userId: "user", bank: 10 });
  await instance.db.close();
  const worker = `
    const { Sequelize, DataTypes } = require('sequelize');
    const { defineJournal, createJournal } = require(process.argv[2]);
    const db = new Sequelize({ dialect: 'sqlite', storage: process.argv[1], logging: false });
    const Profile = db.define('Profile', { userId: { type: DataTypes.STRING, primaryKey: true }, bank: DataTypes.INTEGER, label: DataTypes.STRING, lastSeen: DataTypes.DATE }, { timestamps: false });
    const journal = createJournal(db, defineJournal(db), { profile: Profile });
    journal.writeAtomic({ operationId: 'child-op', userId: 'user', modelKey: 'profile', payload: { inc: { bank: 9 } } }).then(() => process.exit(0), () => process.exit(1));
  `;
  execFileSync(
    process.execPath,
    ["-e", worker, filename, path.join(__dirname, "durableWriteJournal.js")],
    { cwd: path.resolve(__dirname, "../.."), timeout: 30000 },
  );
  instance = databaseAt(filename);
  assert.equal(await instance.journal.applyNext("user", "profile"), null);
  assert.equal(
    (await instance.Journal.findOne({ where: { operationId: "child-op" } }))
      .applied,
    true,
  );
  assert.equal((await instance.Profile.findByPk("user")).bank, 19);
});

test("dua koneksi SQLite tidak menerapkan entri yang sama dua kali", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-journal-race-"));
  const filename = path.join(dir, "journal.sqlite");
  const first = databaseAt(filename);
  const second = databaseAt(filename);
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await first.db.sync();
  await first.Profile.create({ userId: "user", bank: 10 });
  await seedPending(first, {
    operationId: "race",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { bank: 9 } },
  });
  const outcomes = await Promise.all([
    first.journal.applyNext("user", "profile"),
    second.journal.applyNext("user", "profile"),
  ]);
  assert.equal(outcomes.filter((outcome) => outcome === "race").length, 1);
  assert.equal((await first.Profile.findByPk("user")).bank, 19);
});

test("dua koneksi dapat mentransfer dengan referensi berlawanan tanpa menggandakan saldo", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "naura-journal-transfer-"));
  const filename = path.join(dir, "journal.sqlite");
  const first = databaseAt(filename);
  const second = databaseAt(filename);
  t.after(async () => {
    await Promise.all([first.db.close(), second.db.close()]);
    if (fs.existsSync(filename)) fs.unlinkSync(filename);
    fs.rmdirSync(dir);
  });
  await first.db.sync();
  await first.Profile.bulkCreate([
    { userId: "a", bank: 10 },
    { userId: "b", bank: 10 },
  ]);
  const transfer = (journal, from, to) =>
    journal.transactAfterDrainMany(
      [
        { modelKey: "profile", userId: from },
        { modelKey: "profile", userId: to },
      ],
      async ([sender, receiver], transaction) => {
        sender.bank -= 1;
        receiver.bank += 1;
        await sender.save({ transaction });
        await receiver.save({ transaction });
      },
    );
  await Promise.all([
    transfer(first.journal, "a", "b"),
    transfer(second.journal, "b", "a"),
  ]);
  assert.equal((await first.Profile.findByPk("a")).bank, 10);
  assert.equal((await first.Profile.findByPk("b")).bank, 10);
});

test("jurnal menggulung balik penanda saat penulisan gagal", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.create({ userId: "user", bank: 10 });
  await seedPending(instance, {
    operationId: "fail",
    userId: "user",
    modelKey: "profile",
    payload: { set: { label: "done" }, inc: { bank: 5 } },
  });
  const increment = instance.Profile.increment;
  instance.Profile.increment = async () => {
    throw new Error("simulated failure");
  };
  await assert.rejects(
    instance.journal.applyNext("user", "profile"),
    /simulated failure/,
  );
  instance.Profile.increment = increment;
  assert.equal(
    (await instance.Journal.findOne({ where: { operationId: "fail" } }))
      .applied,
    false,
  );
  const unchanged = await instance.Profile.findByPk("user");
  assert.equal(unchanged.bank, 10);
  assert.equal(unchanged.label, null);
  assert.equal(await instance.journal.applyNext("user", "profile"), "fail");
  assert.equal((await instance.Profile.findByPk("user")).bank, 15);
});

test("hasil commit yang hilang tidak mengulangi increment", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.create({ userId: "user", bank: 10 });
  await seedPending(instance, {
    operationId: "lost-ack",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { bank: 5 } },
  });
  const realTransaction = instance.db.transaction.bind(instance.db);
  t.mock.method(instance.db, "transaction", async (...args) => {
    await realTransaction(...args);
    throw new Error("response lost after commit");
  });
  await assert.rejects(
    instance.journal.applyNext("user", "profile"),
    /response lost/,
  );
  t.mock.reset();
  assert.equal(await instance.journal.applyNext("user", "profile"), null);
  assert.equal((await instance.Profile.findByPk("user")).bank, 15);
});

test("jurnal menolak data yang tidak aman dan menangani saldo null", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.create({ userId: "user", bank: null });
  const base = { operationId: "bad", userId: "user", modelKey: "profile" };
  await assert.rejects(
    instance.journal.writeAtomic({
      ...base,
      payload: { set: { bank: undefined } },
    }),
    /aman untuk JSON/,
  );
  await assert.rejects(
    instance.journal.writeAtomic({ ...base, payload: { set: { bank: NaN } } }),
    /aman untuk JSON/,
  );
  await assert.rejects(
    instance.journal.writeAtomic({ ...base, payload: { set: null } }),
    /Payload jurnal tidak valid/,
  );
  await assert.rejects(
    instance.journal.writeAtomic({ ...base, payload: { inc: { label: 1 } } }),
    /Increment jurnal tidak valid/,
  );
  await assert.rejects(
    instance.journal.writeAtomic({
      ...base,
      payload: { inc: { bank: Number.MAX_SAFE_INTEGER + 1 } },
    }),
    /bilangan bulat jurnal tidak valid/,
  );
  await assert.rejects(
    instance.journal.writeAtomic({ ...base, payload: { inc: { bank: 0.5 } } }),
    /bilangan bulat jurnal tidak valid/,
  );
  const multiple = instance.db.define("Multiple", {
    userId: DataTypes.STRING,
    balance: DataTypes.INTEGER,
  });
  const unsafeJournal = createJournal(instance.db, instance.Journal, {
    multiple,
  });
  await assert.rejects(
    unsafeJournal.writeAtomic({
      ...base,
      modelKey: "multiple",
      payload: { inc: { balance: 1 } },
    }),
    /primary key userId/,
  );
  await instance.journal.writeAtomic({
    ...base,
    operationId: "null-balance",
    payload: { inc: { bank: 5 } },
  });
  assert.equal((await instance.Profile.findByPk("user")).bank, 5);
});

test("retry memperlakukan urutan kunci yang berbeda sebagai operasi yang sama", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.create({ userId: "user", bank: 10 });
  const base = {
    operationId: "date-test",
    userId: "user",
    modelKey: "profile",
  };
  const stamp = new Date("2026-01-01T00:00:00.000Z");
  const first = await instance.journal.writeAtomic({
    ...base,
    payload: { set: { label: "hello", lastSeen: stamp } },
  });
  const second = await instance.journal.writeAtomic({
    ...base,
    payload: { set: { lastSeen: stamp, label: "hello" } },
  });
  assert.deepEqual(first, second);
  assert.equal(
    (await instance.Profile.findByPk("user")).lastSeen.toISOString(),
    stamp.toISOString(),
  );
});

test("debit setelah drain melihat kredit tertunda dan rollback bersama saat gagal", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.create({ userId: "user", bank: 10 });
  await seedPending(instance, {
    operationId: "credit",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { bank: 20 } },
  });
  await assert.rejects(
    instance.journal.transactAfterDrain("user", "profile", async () => {
      throw new Error("abort debit");
    }),
    /abort debit/,
  );
  assert.equal((await instance.Profile.findByPk("user")).bank, 10);
  assert.equal(
    (await instance.Journal.findOne({ where: { operationId: "credit" } }))
      .applied,
    false,
  );
  const balance = await instance.journal.transactAfterDrain(
    "user",
    "profile",
    async (row, transaction) => {
      assert.equal(row.bank, 30);
      row.bank -= 25;
      await row.save({ transaction });
      return row.bank;
    },
  );
  assert.equal(balance, 5);
  assert.equal(
    (await instance.Journal.findOne({ where: { operationId: "credit" } }))
      .applied,
    true,
  );
});

test("beberapa baris dikuras dan diubah dalam satu transaksi dengan urutan lock konsisten", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.bulkCreate([
    { userId: "a", bank: 10 },
    { userId: "b", bank: 20 },
  ]);
  await instance.Survival.create({ userId: "a", day: 1 });
  await seedPending(instance, {
    operationId: "credit-a",
    userId: "a",
    modelKey: "profile",
    payload: { inc: { bank: 5 } },
  });
  await seedPending(instance, {
    operationId: "day-a",
    userId: "a",
    modelKey: "survival",
    payload: { inc: { day: 2 } },
  });
  const refs = [
    { modelKey: "survival", userId: "a" },
    { modelKey: "profile", userId: "b" },
    { modelKey: "profile", userId: "a" },
  ];
  await assert.rejects(
    instance.journal.transactAfterDrainMany(refs, async () => {
      throw new Error("abort");
    }),
    /abort/,
  );
  assert.equal((await instance.Profile.findByPk("a")).bank, 10);
  assert.equal((await instance.Survival.findByPk("a")).day, 1);
  assert.equal(await instance.Journal.count({ where: { applied: false } }), 2);
  const result = await instance.journal.transactAfterDrainMany(
    refs,
    async ([survival, receiver, sender], transaction) => {
      assert.equal(survival.day, 3);
      assert.equal(sender.bank, 15);
      sender.bank -= 7;
      receiver.bank += 7;
      await sender.save({ transaction });
      await receiver.save({ transaction });
      return [sender.bank, receiver.bank];
    },
  );
  assert.deepEqual(result, [8, 27]);
  assert.equal(await instance.Journal.count({ where: { applied: false } }), 0);
  await assert.rejects(
    instance.journal.transactAfterDrainMany([refs[0], refs[0]], async () => {}),
    /duplikat/,
  );
});

test("referensi berbeda yang menunjuk baris sama ditolak sebelum callback", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.db.query(
    'CREATE TABLE "case_rows" ("userId" TEXT PRIMARY KEY COLLATE NOCASE, "bank" INTEGER)',
  );
  const CaseRow = instance.db.define(
    "CaseRow",
    {
      userId: { type: DataTypes.STRING, primaryKey: true },
      bank: DataTypes.INTEGER,
    },
    { tableName: "case_rows", timestamps: false },
  );
  await CaseRow.create({ userId: "a", bank: 10 });
  const journal = createJournal(instance.db, instance.Journal, {
    caseRow: CaseRow,
  });
  let invoked = false;
  await assert.rejects(
    journal.transactAfterDrainMany(
      [
        { modelKey: "caseRow", userId: "a" },
        { modelKey: "caseRow", userId: "A" },
      ],
      async () => {
        invoked = true;
      },
    ),
    /duplikat/,
  );
  assert.equal(invoked, false);
  assert.equal((await CaseRow.findByPk("a")).bank, 10);
});

test("pemulihan melanjutkan pengguna lain ketika satu baris sasaran hilang", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.bulkCreate([
    { userId: "missing", bank: 5 },
    { userId: "valid", bank: 10 },
  ]);
  await seedPending(instance, {
    operationId: "bad-row",
    userId: "missing",
    modelKey: "profile",
    payload: { inc: { bank: 3 } },
  });
  await seedPending(instance, {
    operationId: "valid-row",
    userId: "valid",
    modelKey: "profile",
    payload: { inc: { bank: 7 } },
  });
  await instance.Profile.destroy({ where: { userId: "missing" } });
  const notified = [];
  const first = await instance.journal.recoverPending({
    limit: 1,
    onApplied: (entry) => notified.push(entry),
  });
  assert.equal(first.errors.length, 1);
  assert.equal(first.errors[0].userId, "missing");
  assert.equal(first.hasMore, true);
  const result = await instance.journal.recoverPending({
    limit: 1,
    afterSequence: first.nextSequence,
    onApplied: (entry) => notified.push(entry),
  });
  assert.deepEqual(result.applied, ["valid-row"]);
  assert.equal(notified[0].userId, "valid");
  assert.equal((await instance.Profile.findByPk("valid")).bank, 17);
  assert.equal(
    (await instance.Journal.findOne({ where: { operationId: "bad-row" } }))
      .applied,
    false,
  );
});

test("pemulihan melaporkan kegagalan callback setelah transaksi sudah commit", async (t) => {
  const instance = databaseAt(":memory:");
  t.after(() => instance.db.close());
  await instance.db.sync();
  await instance.Profile.create({ userId: "user", bank: 10 });
  await seedPending(instance, {
    operationId: "callback",
    userId: "user",
    modelKey: "profile",
    payload: { inc: { bank: 5 } },
  });
  const result = await instance.journal.recoverPending({
    onApplied: () => {
      throw new Error("cache unavailable");
    },
  });
  assert.deepEqual(result.applied, ["callback"]);
  assert.equal(result.errors[0].phase, "after_commit");
  assert.equal(result.errors[0].operationId, "callback");
  assert.equal((await instance.Profile.findByPk("user")).bank, 15);
  assert.equal(await instance.journal.applyNext("user", "profile"), null);
});
