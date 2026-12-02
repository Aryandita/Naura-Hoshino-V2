"use strict";

const { defineJournal, createJournal } = require("./durableWriteJournal");
const {
  defineBusinessOperation,
  createIdempotentBusinessTransaction,
} = require("./idempotentBusinessTransaction");
const {
  verifyJournalSchema,
  verifyBusinessOperationSchema,
} = require("./dbMigrator");

/** Inisialisasi setelah koneksi database dan migrasi selesai. */
async function initializeDurableJournal({ sequelize, profile, survival }) {
  if (!sequelize || !profile || !survival)
    throw new Error("Dependensi jurnal tidak lengkap");
  if (profile.sequelize !== sequelize || survival.sequelize !== sequelize)
    throw new Error(
      "Model jurnal harus menggunakan koneksi database yang sama",
    );
  const Journal =
    sequelize.models.CacheWriteJournal || defineJournal(sequelize);
  const table = Journal.getTableName();
  if (
    (typeof table === "string" ? table : table.tableName) !==
    "cache_write_journal"
  )
    throw new Error("Model jurnal menunjuk tabel yang salah");
  if (sequelize.getDialect() === "sqlite") await Journal.sync();
  await verifyJournalSchema(sequelize);
  return createJournal(sequelize, Journal, { profile, survival });
}

/** Inisialisasi ledger hasil setelah jurnal dan migrasi tersedia. */
async function initializeBusinessTransactions({ sequelize, journal }) {
  if (!sequelize || !journal || journal.sequelize !== sequelize)
    throw new Error("Koneksi transaksi bisnis tidak sesuai");
  const Ledger =
    sequelize.models.BusinessOperation || defineBusinessOperation(sequelize);
  const table = Ledger.getTableName();
  if (
    (typeof table === "string" ? table : table.tableName) !==
    "business_operations"
  )
    throw new Error("Model ledger menunjuk tabel yang salah");
  if (sequelize.getDialect() === "sqlite") await Ledger.sync();
  await verifyBusinessOperationSchema(sequelize);
  return createIdempotentBusinessTransaction(journal, Ledger);
}

/**
 * Catat dan terapkan mutasi dalam satu transaksi setelah mutasi terdahulu.
 * Hasil adalah snapshot terkini, bukan hasil historis.
 * operationId wajib dipertahankan pemanggil saat retry.
 */
async function writeThroughJournal(
  journal,
  { operationId, userId, modelKey, payload },
) {
  if (!journal || typeof journal.writeAtomic !== "function")
    throw new Error("Jurnal tidak valid");
  return journal.writeAtomic({ operationId, userId, modelKey, payload });
}

/**
 * Pulihkan halaman jurnal. Pemanggil wajib menghentikan penulis selama recovery
 * awal dan mengulangi sapuan dari nol untuk operasi yang commit terlambat.
 * Error callback terjadi setelah commit dan harus direkonsiliasi terpisah.
 */
async function recoverJournalSweep(
  journal,
  { limit = 100, maxPages = 1000, afterSequence = "0", onApplied } = {},
) {
  if (!journal || typeof journal.recoverPending !== "function")
    throw new Error("Jurnal tidak valid");
  if (!Number.isSafeInteger(maxPages) || maxPages < 1)
    throw new Error("Batas halaman tidak valid");
  const applied = [];
  const errors = [];
  let cursor = afterSequence;
  for (let pageNumber = 0; pageNumber < maxPages; pageNumber++) {
    const page = await journal.recoverPending({
      limit,
      afterSequence: cursor,
      onApplied,
    });
    applied.push(...page.applied);
    errors.push(...page.errors);
    cursor = page.nextSequence;
    if (!page.hasMore)
      return {
        applied,
        errors,
        scanComplete: true,
        complete: errors.length === 0 && String(afterSequence) === "0",
      };
  }
  return {
    applied,
    errors,
    scanComplete: false,
    complete: false,
    nextSequence: cursor,
  };
}

module.exports = {
  initializeDurableJournal,
  initializeBusinessTransactions,
  writeThroughJournal,
  recoverJournalSweep,
};
