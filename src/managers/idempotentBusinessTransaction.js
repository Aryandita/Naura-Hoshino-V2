"use strict";

const { createHash } = require("node:crypto");
const { DataTypes } = require("sequelize");

function defineBusinessOperation(sequelize) {
  return sequelize.define(
    "BusinessOperation",
    {
      operationId: { type: DataTypes.STRING(64), primaryKey: true },
      fingerprint: { type: DataTypes.STRING(64), allowNull: false },
      result: { type: DataTypes.JSON, allowNull: false },
    },
    { tableName: "business_operations", timestamps: true },
  );
}

/** Kunci harus berasal dari event/request stabil yang sudah diautentikasi. */
function businessOperationId(namespace, actorId, requestId) {
  if (
    typeof namespace !== "string" ||
    !/^[a-z0-9_]{1,48}$/.test(namespace) ||
    typeof actorId !== "string" ||
    !actorId ||
    actorId.length > 191 ||
    typeof requestId !== "string" ||
    !requestId ||
    requestId.length > 256
  )
    throw new Error("Identitas operasi tidak valid");
  return createHash("sha256")
    .update(
      JSON.stringify(["naura-business-v1", namespace, actorId, requestId]),
    )
    .digest("hex");
}

function normalized(value, seen = new Set(), depth = 0) {
  if (depth > 32) throw new Error("Data operasi terlalu dalam");
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return value;
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    (!Number.isInteger(value) || Number.isSafeInteger(value))
  )
    return value;
  if (!value || typeof value !== "object" || seen.has(value))
    throw new Error("Data operasi tidak valid");
  if (
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) !== Object.prototype &&
    Object.getPrototypeOf(value) !== null
  )
    throw new Error("Data operasi tidak valid");
  if (Object.getOwnPropertySymbols(value).length)
    throw new Error("Data operasi tidak valid");
  if (
    Array.isArray(value) &&
    (Object.keys(value).length !== value.length ||
      !Array.from({ length: value.length }, (_, i) =>
        Object.prototype.hasOwnProperty.call(value, i),
      ).every(Boolean))
  )
    throw new Error("Data operasi tidak valid");
  seen.add(value);
  const output = Array.isArray(value)
    ? value.map((item) => normalized(item, seen, depth + 1))
    : Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, normalized(value[key], seen, depth + 1)]),
      );
  seen.delete(value);
  return output;
}

/**
 * Callback hanya boleh menulis ke database melalui transaksi yang diberikan.
 * Pemanggil wajib memeriksa otorisasi sebelum memanggil, menyertakan identitas
 * serta seluruh argumen semantik di request, dan memakai ID stabil saat retry.
 */
function definePaymentIdempotency(sequelize) {
  return sequelize.define(
    "PaymentIdempotency",
    {
      operationId: { type: DataTypes.STRING(64), primaryKey: true },
      fingerprint: { type: DataTypes.STRING(64), allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false },
      reference: { type: DataTypes.STRING(64), allowNull: true },
      result: { type: DataTypes.JSON, allowNull: true },
    },
    {
      tableName: "payment_idempotency",
      timestamps: true,
      indexes: [
        {
          name: "payment_idempotency_pending",
          fields: ["status", "updatedAt"],
        },
      ],
    },
  );
}

function createIdempotentBusinessTransaction(journal, Ledger) {
  if (
    !journal ||
    typeof journal.transactAfterDrainMany !== "function" ||
    !Ledger
  )
    throw new Error("Dependensi transaksi tidak lengkap");
  if (!journal.sequelize || Ledger.sequelize !== journal.sequelize)
    throw new Error("Ledger harus menggunakan koneksi transaksi yang sama");
  const execute = async (
    { operationId, kind, request, references },
    action,
  ) => {
    if (
      typeof operationId !== "string" ||
      !/^[a-f0-9]{64}$/.test(operationId) ||
      typeof kind !== "string" ||
      !/^[a-z0-9_]{1,48}$/.test(kind) ||
      typeof action !== "function"
    )
      throw new Error("Identitas transaksi tidak valid");
    const requestData = normalized({ kind, request, references });
    const serialized = JSON.stringify(requestData);
    if (Buffer.byteLength(serialized, "utf8") > 16384)
      throw new Error("Data operasi terlalu besar");
    const fingerprint = createHash("sha256").update(serialized).digest("hex");
    const existingResult = (previous) => {
      if (previous.fingerprint !== fingerprint)
        throw new Error(
          "ID transaksi sudah digunakan untuk permintaan berbeda",
        );
      return previous.result;
    };
    const completed = await Ledger.findOne({ where: { operationId } });
    if (completed) return existingResult(completed);
    try {
      return await journal.transactAfterDrainMany(
        requestData.references,
        async (rows, transaction) => {
          if (Ledger.sequelize !== transaction.sequelize)
            throw new Error(
              "Ledger harus menggunakan koneksi transaksi yang sama",
            );
          const previous = await Ledger.findOne({
            where: { operationId },
            transaction,
          });
          if (previous) return existingResult(previous);
          const result = normalized(await action(rows, transaction));
          if (Buffer.byteLength(JSON.stringify(result), "utf8") > 16384)
            throw new Error("Hasil operasi terlalu besar");
          await Ledger.create(
            { operationId, fingerprint, result },
            { transaction },
          );
          return result;
        },
      );
    } catch (error) {
      if (error.name === "SequelizeUniqueConstraintError") {
        const previous = await Ledger.findOne({ where: { operationId } });
        if (previous) return existingResult(previous);
      }
      throw error;
    }
  };
  Object.defineProperty(execute, "journal", { value: journal });
  return execute;
}

module.exports = {
  defineBusinessOperation,
  definePaymentIdempotency,
  createIdempotentBusinessTransaction,
  businessOperationId,
};
