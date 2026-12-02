"use strict";

const { writeThroughJournal } = require("./durableJournalRuntime");

/**
 * Operasi pengguna dengan pembacaan langsung dari DB dan ID stabil dari pemanggil.
 * Otorisasi, pembuatan profil dan keputusan bisnis tetap tanggung jawab pemanggil.
 */
function createDurableUserStore({ journal, executeBusiness, models }) {
  if (
    !journal ||
    typeof journal.transactAfterDrain !== "function" ||
    typeof journal.modelFor !== "function" ||
    typeof executeBusiness !== "function" ||
    !models
  )
    throw new Error("Dependensi store tidak lengkap");
  if (executeBusiness.journal !== journal)
    throw new Error("Transaksi bisnis harus memakai jurnal yang sama");
  const getModel = (modelKey) => {
    if (!Object.prototype.hasOwnProperty.call(models, modelKey))
      throw new Error("Model store tidak dikenal");
    const Model = models[modelKey];
    if (Model.sequelize !== journal.sequelize)
      throw new Error("Model store memakai koneksi berbeda");
    if (journal.modelFor(modelKey) !== Model)
      throw new Error("Model store tidak sesuai registri jurnal");
    return Model;
  };
  const validateIdentity = (userId, modelKey) => {
    if (
      typeof userId !== "string" ||
      !userId ||
      userId.length > 191 ||
      typeof modelKey !== "string"
    )
      throw new Error("Identitas store tidak valid");
    return getModel(modelKey);
  };
  return {
    async read({ userId, modelKey }) {
      validateIdentity(userId, modelKey);
      return journal.transactAfterDrain(userId, modelKey, (row) =>
        row.toJSON(),
      );
    },
    async write({ userId, modelKey, operationId, payload }) {
      validateIdentity(userId, modelKey);
      if (typeof operationId !== "string" || !operationId)
        throw new Error("ID mutasi stabil diperlukan");
      return writeThroughJournal(journal, {
        operationId,
        userId,
        modelKey,
        payload,
      });
    },
    async debit({ userId, modelKey, operationId, field, amount }) {
      const Model = validateIdentity(userId, modelKey);
      const attribute =
        typeof field === "string" ? Model.rawAttributes[field] : null;
      if (
        !attribute ||
        attribute.primaryKey ||
        !["INTEGER", "BIGINT", "SMALLINT"].includes(attribute.type?.key) ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      )
        throw new Error("Debit store tidak valid");
      return executeBusiness(
        {
          operationId,
          kind: "durable_debit_v1",
          request: { userId, modelKey, field, amount },
          references: [{ userId, modelKey }],
        },
        async ([row], transaction) => {
          const balance = Number(row.get(field) ?? 0);
          if (!Number.isSafeInteger(balance) || balance < 0)
            throw new Error("Saldo database tidak valid");
          if (balance < amount)
            return { ok: false, reason: "insufficient", balance };
          const remaining = balance - amount;
          row.set(field, remaining);
          await row.save({ fields: [field], transaction });
          return { ok: true, amount, balance: remaining };
        },
      );
    },
  };
}

module.exports = { createDurableUserStore };
