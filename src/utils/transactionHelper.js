"use strict";

const cacheManager = require("../managers/cacheManager");
const { logger } = require("../managers/logger");
const { randomUUID } = require("node:crypto");

/**
 * Declarative Transaction Helper
 * Membantu pembayaran legacy yang belum terhubung ke transaksi database penuh.
 * Kesalahan aksi sesudah debit bersifat tidak pasti dan memerlukan rekonsiliasi.
 */

/**
 * Eksekusi pembayaran legacy. Tidak menjamin atomisitas atau idempotensi.
 *
 * @param {object} params
 * @param {string} params.userId
 * @param {number} params.amount
 * @param {"sukamajuCoins"|"scholarshipVouchers"|"pratamaDollars"|"economy_bank"|"adishaDiamonds"} [params.currency="sukamajuCoins"]
 * @param {Function} params.action - async () => result
 * @param {string} [params.reason="payment"]
 * @param {string} [params.requestId] - ID interaksi untuk korelasi log, bukan kunci idempotensi.
 * @returns {Promise<{ ok: boolean, result?: any, reason?: string }>}
 */
async function executeAtomicPayment({
  userId,
  amount,
  currency = "sukamajuCoins",
  action,
  reason = "payment",
  requestId,
}) {
  const safeAmount = Math.floor(Number(amount) || 0);
  if (!userId || safeAmount <= 0) {
    return Object.freeze({ ok: false, reason: "INVALID_AMOUNT" });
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
