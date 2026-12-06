"use strict";

const cacheManager = require("../managers/cacheManager");
const { logger } = require("../managers/logger");
const { randomUUID, createHash } = require("node:crypto");
const {
  businessOperationId,
  definePaymentIdempotency,
} = require("../managers/idempotentBusinessTransaction");
const { sequelize } = require("../managers/dbManager");

// Ledger pembayaran strict diselesaikan sekali saat modul dimuat dari
// instance sequelize yang sama dengan dbManager. Test dapat menyuntik
// ledger in-memory lewat injeksi modul pada require dbManager, tanpa
// require ulang saat runtime pembayaran.
const paymentLedgerModel =
  sequelize.models.PaymentIdempotency || definePaymentIdempotency(sequelize);

/**
 * Declarative Transaction Helper
 * Membantu pembayaran legacy yang belum terhubung ke transaksi database penuh.
 * Kesalahan aksi sesudah debit bersifat tidak pasti dan memerlukan rekonsiliasi.
 *
 * Mode legacy (default) tidak menjamin idempotensi dan tidak menyentuh ledger.
 * Mode strict hanya aktif bila pemanggil memberi idempotency: "required";
 * mode itu mengklaim kunci idempotensi di ledger payment_idempotency sebelum
 * debit, sehingga retry dengan kunci dan fingerprint yang sama aman direplay
 * tanpa debit atau aksi kedua.
 */

const SNOWFLAKE_RE = /^\d{17,20}$/;
const UUID_V4_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROFILE_CURRENCIES = new Set([
  "economy_wallet",
  "economy_bank",
  "pratamaDollars",
  "medaliPermainan",
]);

// Pemetaan alias kolom mata uang yang sama dengan CURRENCY_COLUMN_ALIASES di
// cacheManager. cacheManager tidak mengekspor resolver kanoniknya, jadi
// pemetaan terkecil ini ditiru lokal agar fingerprint stabil antar alias lama
// dan nama kanonik (mis. starFragments dan sukamajuCoins berbagi fingerprint).
const CURRENCY_ALIASES = {
  starFragments: "sukamajuCoins",
  coupons: "scholarshipVouchers",
  economy_wallet: "pratamaDollars",
};

function canonicalCurrency(field) {
  return CURRENCY_ALIASES[field] || field;
}

function normalizeStrictKey(requestId) {
  if (typeof requestId !== "string") return null;
  if (SNOWFLAKE_RE.test(requestId)) return requestId;
  if (UUID_V4_RE.test(requestId)) return requestId.toLowerCase();
  return null;
}

function paymentLedger() {
  return paymentLedgerModel;
}

function isUniqueConstraintError(error) {
  return Boolean(error) && error.name === "SequelizeUniqueConstraintError";
}

async function finalizeLedger(Ledger, operationId, row, patch) {
  try {
    if (row && typeof row.update === "function") await row.update(patch);
    else await Ledger.update(patch, { where: { operationId } });
  } catch (error) {
    logger.error(
      `[TransactionHelper] Finalisasi ledger gagal operation=${operationId}:`,
      error instanceof Error ? error.message : String(error),
    );
  }
}

function replayExisting(existing, fingerprint, reference) {
  const storedReference = existing.reference || reference;
  if (existing.fingerprint !== fingerprint) {
    return Object.freeze({
      ok: false,
      reason: "REQUEST_CONFLICT",
      reference: storedReference,
    });
  }
  if (existing.status === "completed") {
    return Object.freeze({
      ok: true,
      result: existing.result,
      replayed: true,
      reference: storedReference,
    });
  }
  if (existing.status === "insufficient") {
    return Object.freeze({
      ok: false,
      reason: "insufficient",
      replayed: true,
      reference: storedReference,
    });
  }
  return Object.freeze({
    ok: false,
    reason: "ACTION_UNCONFIRMED",
    reference: storedReference,
  });
}

function storableResult(result) {
  if (result === undefined) return { ok: true };
  try {
    const serialized = JSON.stringify(result);
    if (
      serialized === undefined ||
      Buffer.byteLength(serialized, "utf8") > 16384
    )
      return { ok: true };
    return JSON.parse(serialized);
  } catch {
    return { ok: true };
  }
}

async function debitOnce(userId, currency, safeAmount) {
  if (PROFILE_CURRENCIES.has(currency)) {
    return cacheManager.debitUserProfile(userId, currency, safeAmount);
  }
  return cacheManager.debitUserSurvival(userId, currency, safeAmount);
}

async function executeStrictPayment({
  userId,
  safeAmount,
  currency,
  action,
  reason,
  requestId,
}) {
  const normalizedKey = normalizeStrictKey(requestId);
  if (!normalizedKey) {
    const reference = randomUUID();
    logger.warn(
      `[TransactionHelper] Pembayaran strict ditolak tanpa kunci idempotensi valid ref=${reference} user=${userId} reason=${reason}`,
    );
    return Object.freeze({
      ok: false,
      reason: "MISSING_REQUEST_ID",
      reference,
    });
  }
  const reference = normalizedKey;
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        kind: "atomic_payment_v1",
        userId,
        amount: safeAmount,
        currency: canonicalCurrency(currency),
        reason,
      }),
    )
    .digest("hex");
  logger.info(
    `[TransactionHelper] Pembayaran strict dimulai ref=${reference} user=${userId} reason=${reason} amount=${safeAmount} currency=${currency}`,
  );

  let Ledger;
  let operationId;
  let row;
  try {
    operationId = businessOperationId(
      "atomic_payment_v1",
      String(userId),
      normalizedKey,
    );
    Ledger = paymentLedger();
    const existing = await Ledger.findOne({ where: { operationId } });
    if (existing) return replayExisting(existing, fingerprint, reference);
    try {
      row = await Ledger.create({
        operationId,
        fingerprint,
        status: "claimed",
        reference,
        result: null,
      });
    } catch (claimError) {
      if (!isUniqueConstraintError(claimError)) throw claimError;
      const raced = await Ledger.findOne({ where: { operationId } });
      if (raced) return replayExisting(raced, fingerprint, reference);
      throw claimError;
    }
  } catch (error) {
    // Ledger tidak tersedia sebelum klaim: tolak tanpa debit dan tanpa jatuh
    // ke mode legacy diam-diam. Reason memakai kosakata lama DEBIT_UNCONFIRMED
    // agar caller tetap memetakannya ke transaction_unconfirmed.
    logger.error(
      `[TransactionHelper] Ledger idempotensi tidak tersedia ref=${reference} user=${userId} (${reason}):`,
      error instanceof Error ? error.message : String(error),
    );
    return Object.freeze({
      ok: false,
      reason: "DEBIT_UNCONFIRMED",
      reference,
    });
  }

  let debitRes;
  try {
    debitRes = await debitOnce(userId, currency, safeAmount);
  } catch (error) {
    logger.error(
      `[TransactionHelper] Status debit belum pasti ref=${reference} user=${userId} (${reason}):`,
      error instanceof Error ? error.message : String(error),
    );
    await finalizeLedger(Ledger, operationId, row, { status: "unconfirmed" });
    return Object.freeze({
      ok: false,
      reason: "DEBIT_UNCONFIRMED",
      reference,
    });
  }

  if (!debitRes || !debitRes.ok) {
    const debitReason = debitRes?.reason || "DEBIT_UNCONFIRMED";
    if (
      debitReason === "insufficient" ||
      debitReason === "INSUFFICIENT_FUNDS"
    ) {
      await finalizeLedger(Ledger, operationId, row, {
        status: "insufficient",
        result: { ok: false, reason: "insufficient" },
      });
      return Object.freeze({
        ok: false,
        reason: debitReason,
        reference,
      });
    }
    logger.error(
      `[TransactionHelper] Status debit belum pasti ref=${reference} user=${userId} reason=${reason} amount=${safeAmount} currency=${currency}`,
    );
    await finalizeLedger(Ledger, operationId, row, { status: "unconfirmed" });
    return Object.freeze({
      ok: false,
      reason: "DEBIT_UNCONFIRMED",
      reference,
    });
  }

  if (typeof action === "function") {
    try {
      const result = await action();
      await finalizeLedger(Ledger, operationId, row, {
        status: "completed",
        result: storableResult(result),
      });
      return Object.freeze({ ok: true, result, reference });
    } catch (actionErr) {
      // Aksi mungkin telah commit atau masih terantre meski melaporkan error.
      // Kredit otomatis di sini dapat memberi barang sekaligus refund.
      const message =
        actionErr instanceof Error ? actionErr.message : String(actionErr);
      logger.error(
        `[TransactionHelper CRITICAL] Rekonsiliasi diperlukan ref=${reference} user=${userId} reason=${reason} amount=${safeAmount} currency=${currency}; refund otomatis tidak dijalankan:`,
        message,
      );
      await finalizeLedger(Ledger, operationId, row, {
        status: "unconfirmed",
      });
      return Object.freeze({
        ok: false,
        reason: "ACTION_UNCONFIRMED",
        reference,
      });
    }
  }

  await finalizeLedger(Ledger, operationId, row, {
    status: "completed",
    result: { ok: true },
  });
  return Object.freeze({ ok: true, reference });
}

/**
 * Eksekusi pembayaran. Mode legacy tidak menjamin atomisitas atau idempotensi;
 * mode strict (idempotency: "required") menjamin satu debit dan satu aksi per
 * kunci idempotensi yang valid, dengan replay aman untuk retry.
 *
 * @param {object} params
 * @param {string} params.userId
 * @param {number} params.amount
 * @param {"sukamajuCoins"|"scholarshipVouchers"|"pratamaDollars"|"economy_bank"|"adishaDiamonds"} [params.currency="sukamajuCoins"]
 * @param {Function} params.action - async () => result
 * @param {string} [params.reason="payment"]
 * @param {string} [params.requestId] - Snowflake interaksi atau UUIDv4 klien.
 * @param {"required"} [params.idempotency] - "required" mengaktifkan mode strict persisten.
 * @returns {Promise<{ ok: boolean, result?: any, reason?: string, reference?: string, replayed?: boolean }>}
 */
async function executeAtomicPayment({
  userId,
  amount,
  currency = "sukamajuCoins",
  action,
  reason = "payment",
  requestId,
  idempotency,
}) {
  const safeAmount = Math.floor(Number(amount) || 0);
  if (!userId || safeAmount <= 0) {
    return Object.freeze({ ok: false, reason: "INVALID_AMOUNT" });
  }
  if (idempotency === "required") {
    return executeStrictPayment({
      userId,
      safeAmount,
      currency,
      action,
      reason,
      requestId,
    });
  }
  const reference =
    typeof requestId === "string" && /^\d{17,20}$/.test(requestId)
      ? requestId
      : randomUUID();
  logger.info(
    `[TransactionHelper] Pembayaran dimulai ref=${reference} user=${userId} reason=${reason} amount=${safeAmount} currency=${currency}`,
  );

  // 1. Lakukan debit awal
  let debitRes;
  try {
    if (
      currency === "economy_wallet" ||
      currency === "economy_bank" ||
      currency === "pratamaDollars"
    ) {
      debitRes = await cacheManager.debitUserProfile(
        userId,
        currency,
        safeAmount,
      );
    } else {
      debitRes = await cacheManager.debitUserSurvival(
        userId,
        currency,
        safeAmount,
      );
    }
  } catch (error) {
    logger.error(
      `[TransactionHelper] Status debit belum pasti ref=${reference} user=${userId} (${reason}):`,
      error instanceof Error ? error.message : String(error),
    );
    return Object.freeze({ ok: false, reason: "DEBIT_UNCONFIRMED", reference });
  }

  if (!debitRes || !debitRes.ok) {
    const debitReason = debitRes?.reason || "DEBIT_UNCONFIRMED";
    if (
      debitReason !== "insufficient" &&
      debitReason !== "INSUFFICIENT_FUNDS"
    ) {
      logger.error(
        `[TransactionHelper] Status debit belum pasti ref=${reference} user=${userId} reason=${reason} amount=${safeAmount} currency=${currency}`,
      );
    }
    return Object.freeze({
      ok: false,
      reason: debitReason,
      reference,
    });
  }

  // 2. Eksekusi aksi jika ada
  if (typeof action === "function") {
    try {
      const result = await action();
      return Object.freeze({ ok: true, result });
    } catch (actionErr) {
      // Aksi mungkin telah commit atau masih terantre meski melaporkan error.
      // Kredit otomatis di sini dapat memberi barang sekaligus refund.
      const message =
        actionErr instanceof Error ? actionErr.message : String(actionErr);
      logger.error(
        `[TransactionHelper CRITICAL] Rekonsiliasi diperlukan ref=${reference} user=${userId} reason=${reason} amount=${safeAmount} currency=${currency}; refund otomatis tidak dijalankan:`,
        message,
      );
      return Object.freeze({
        ok: false,
        reason: "ACTION_UNCONFIRMED",
        reference,
      });
    }
  }

  return Object.freeze({ ok: true });
}

module.exports = {
  executeAtomicPayment,
};
