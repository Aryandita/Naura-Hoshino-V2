"use strict";

const { DataTypes, Op, Transaction } = require("sequelize");

/** Definisi jurnal dibuat pada koneksi yang sama dengan tabel sasaran. */
function defineJournal(sequelize) {
  return sequelize.define(
    "CacheWriteJournal",
    {
      sequence: {
        type:
          sequelize.getDialect() === "sqlite"
            ? DataTypes.INTEGER
            : DataTypes.BIGINT,
        primaryKey: true,
        autoIncrement: true,
      },
      operationId: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
      },
      userId: { type: DataTypes.STRING(191), allowNull: false },
      modelKey: { type: DataTypes.STRING(32), allowNull: false },
      payload: { type: DataTypes.JSON, allowNull: false },
      applied: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
      },
    },
    {
      tableName: "cache_write_journal",
      timestamps: true,
      indexes: [
        { fields: ["modelKey", "userId", "applied", "sequence"] },
        { fields: ["applied", "sequence"] },
      ],
    },
  );
}

/** Primitive jurnal; pemanggil harus menggunakan operationId yang stabil saat retry. */
function createJournal(sequelize, Journal, models) {
  const registeredTables = new Set();
  const tableKey = (Model) => {
    const name = Model.getTableName();
    const defaultSchema =
      sequelize.getDialect() === "postgres"
        ? "public"
        : sequelize.getDatabaseName() || "";
    return JSON.stringify(
      typeof name === "string"
        ? [defaultSchema, name]
        : [name.schema || defaultSchema, name.tableName],
    );
  };
  for (const Model of Object.values(models)) {
    const key = tableKey(Model);
    if (registeredTables.has(key))
      throw new Error("Model jurnal tidak boleh menunjuk tabel yang sama");
    registeredTables.add(key);
  }
  const options = () =>
    sequelize.getDialect() === "sqlite"
      ? { type: Transaction.TYPES.IMMEDIATE }
      : {};
  const lockOption = () =>
    sequelize.getDialect() === "sqlite" ? {} : { lock: true };
  const target = (modelKey) => {
    if (!Object.prototype.hasOwnProperty.call(models, modelKey))
      throw new Error("Model jurnal tidak dikenal");
    const Model = models[modelKey];
    if (
      Model.primaryKeyAttributes?.length !== 1 ||
      Model.primaryKeyAttributes[0] !== "userId"
    )
      throw new Error("Model jurnal harus memiliki primary key userId tunggal");
    return Model;
  };
  const lockRow = async (Model, userId, transaction) => {
    const row = await Model.findOne({
      where: { userId },
      transaction,
      ...lockOption(),
    });
    if (!row) throw new Error("Baris sasaran jurnal tidak ditemukan");
    return row;
  };
  const jsonSafe = (value, seen = new Set()) => {
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "boolean"
    )
      return true;
    if (typeof value === "number") return Number.isFinite(value);
    if (value instanceof Date) return Number.isFinite(value.getTime());
    if (!value || typeof value !== "object" || seen.has(value)) return false;
    if (
      !Array.isArray(value) &&
      Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null
    )
      return false;
    if (Object.getOwnPropertySymbols(value).length) return false;
    if (
      Array.isArray(value) &&
      (Object.keys(value).length !== value.length ||
        !Array.from({ length: value.length }, (_, index) =>
          Object.prototype.hasOwnProperty.call(value, index),
        ).every(Boolean))
    )
      return false;
    seen.add(value);
    const valid = Object.values(value).every((item) => jsonSafe(item, seen));
    seen.delete(value);
    return valid;
  };
  const canonical = (value) => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, canonical(value[key])]),
      );
    return value;
  };
  const integerLimits = {
    SMALLINT: 32767n,
    INTEGER: 2147483647n,
    BIGINT: BigInt(Number.MAX_SAFE_INTEGER),
  };
  const checkedInteger = (value, type) => {
    if (typeof value === "number" && !Number.isSafeInteger(value))
      throw new Error("Bilangan bulat jurnal tidak aman");
    if (
      typeof value !== "number" &&
      (typeof value !== "string" || value.length > 32 || !/^-?\d+$/.test(value))
    )
      throw new Error("Bilangan bulat jurnal tidak valid");
    const integer = BigInt(value);
    const maximum = integerLimits[type.key];
    const minimum =
      type._unsigned || type.options?.unsigned
        ? 0n
        : type.key === "BIGINT"
          ? -maximum
          : -maximum - 1n;
    if (integer < minimum || integer > maximum)
      throw new Error("Bilangan bulat jurnal di luar rentang aman");
    return integer;
  };
  const validate = (Model, payload) => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      throw new Error("Payload jurnal tidak valid");
    let set = Object.prototype.hasOwnProperty.call(payload, "set")
      ? payload.set
      : {};
    let inc = Object.prototype.hasOwnProperty.call(payload, "inc")
      ? payload.inc
      : {};
    if (
      !set ||
      !inc ||
      typeof set !== "object" ||
      typeof inc !== "object" ||
      Array.isArray(set) ||
      Array.isArray(inc)
    )
      throw new Error("Payload jurnal tidak valid");
    if (!jsonSafe(set) || !jsonSafe(inc))
      throw new Error("Payload jurnal harus aman untuk JSON");
    set = JSON.parse(JSON.stringify(set));
    inc = JSON.parse(JSON.stringify(inc));
    for (const [field, value] of [
      ...Object.entries(set),
      ...Object.entries(inc),
    ]) {
      const attribute = Model.rawAttributes[field];
      if (
        !/^[A-Za-z_][A-Za-z0-9_]*$/.test(field) ||
        !attribute ||
        attribute.primaryKey ||
        attribute.type?.key === "VIRTUAL"
      )
        throw new Error("Kolom jurnal tidak valid");
      if (
        Object.prototype.hasOwnProperty.call(set, field) &&
        value === null &&
        attribute.allowNull === false
      )
        throw new Error("Kolom jurnal tidak boleh null");
      if (
        Object.prototype.hasOwnProperty.call(set, field) &&
        value !== null &&
        Object.hasOwn(integerLimits, attribute.type?.key)
      )
        checkedInteger(value, attribute.type);
      if (
        Object.prototype.hasOwnProperty.call(inc, field) &&
        (typeof value !== "number" ||
          !Number.isFinite(value) ||
          ![
            "INTEGER",
            "BIGINT",
            "FLOAT",
            "DOUBLE",
            "DECIMAL",
            "REAL",
            "SMALLINT",
          ].includes(attribute.type?.key))
      )
        throw new Error("Increment jurnal tidak valid");
      if (
        Object.prototype.hasOwnProperty.call(inc, field) &&
        ["INTEGER", "BIGINT", "SMALLINT"].includes(attribute.type?.key) &&
        !Number.isSafeInteger(value)
      )
        throw new Error("Increment bilangan bulat jurnal tidak valid");
    }
    if (
      Object.keys(set).some((field) =>
        Object.prototype.hasOwnProperty.call(inc, field),
      )
    )
      throw new Error(
        "Kolom jurnal tidak boleh ditulis dan ditambah sekaligus",
      );
    return { set, inc };
  };
  const applyPending = async (Model, userId, modelKey, transaction, row) => {
    const pending = await Journal.findOne({
      where: { userId, modelKey, applied: false },
      order: [["sequence", "ASC"]],
      transaction,
      ...lockOption(),
    });
    if (!pending) return null;
    const { set, inc } = validate(Model, pending.payload);
    if (Object.keys(set).length) {
      const [affected] = await Model.update(set, {
        where: { userId },
        transaction,
        validate: false,
      });
      if (!affected)
        throw new Error("Penulisan jurnal tidak menemukan baris sasaran");
    }
    if (Object.keys(inc).length) {
      const empty = {};
      for (const field of Object.keys(inc)) {
        const previous = row.get(field);
        const type = Model.rawAttributes[field].type;
        if (Object.hasOwn(integerLimits, type.key)) {
          const base = checkedInteger(previous == null ? 0 : previous, type);
          checkedInteger(String(base + BigInt(inc[field])), type);
        }
        if (previous == null) empty[field] = 0;
      }
      if (Object.keys(empty).length)
        await Model.update(empty, {
          where: { userId },
          transaction,
          validate: false,
        });
      await Model.increment(inc, { where: { userId }, transaction });
    }
    if (Object.keys(set).length || Object.keys(inc).length) {
      // Validator lintas kolom harus melihat keadaan akhir sebelum commit.
      await row.reload({ transaction });
      await row.validate();
    }
    await pending.update({ applied: true }, { transaction });
    return pending.operationId;
  };
  const prepare = ({ operationId, userId, modelKey, payload }) => {
    if (
      typeof operationId !== "string" ||
      !operationId ||
      operationId.length > 64 ||
      typeof userId !== "string" ||
      !userId ||
      userId.length > 191
    )
      throw new Error("Identitas jurnal tidak valid");
    const Model = target(modelKey);
    return { Model, clean: validate(Model, payload) };
  };
  const checkExisting = (existing, userId, modelKey, clean) => {
    if (
      existing.userId !== userId ||
      existing.modelKey !== modelKey ||
      JSON.stringify(canonical(existing.payload)) !==
        JSON.stringify(canonical(clean))
    )
      throw new Error("Identitas operasi jurnal sudah digunakan");
  };
  return {
    get sequelize() {
      return sequelize;
    },
    modelFor: target,
    // Mutasi sinkron dan catatan idempotensinya commit atau rollback bersama.
    async writeAtomic({ operationId, userId, modelKey, payload }) {
      const { Model, clean } = prepare({
        operationId,
        userId,
        modelKey,
        payload,
      });
      return sequelize.transaction(options(), async (transaction) => {
        let row = await lockRow(Model, userId, transaction);
        const existing = await Journal.findOne({
          where: { operationId },
          transaction,
        });
        if (existing) checkExisting(existing, userId, modelKey, clean);
        else
          await Journal.create(
            { operationId, userId, modelKey, payload: clean },
            { transaction },
          );
        while (await applyPending(Model, userId, modelKey, transaction, row)) {
          row = await lockRow(Model, userId, transaction);
        }
        return row.toJSON();
      });
    },
    async applyNext(userId, modelKey) {
      const Model = target(modelKey);
      return sequelize.transaction(options(), async (transaction) => {
        const row = await lockRow(Model, userId, transaction);
        return applyPending(Model, userId, modelKey, transaction, row);
      });
    },
    // Cursor hanya berlaku untuk satu sapuan. Ulangi sapuan dari nol karena
    // transaksi lain dapat commit dengan sequence lebih kecil setelah halaman dibaca.
    async recoverPending({ limit = 100, afterSequence = "0", onApplied } = {}) {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000)
        throw new Error("Batas pemulihan jurnal tidak valid");
      if (
        (typeof afterSequence === "number" &&
          (!Number.isSafeInteger(afterSequence) || afterSequence < 0)) ||
        (typeof afterSequence !== "number" &&
          (typeof afterSequence !== "string" ||
            !/^\d{1,19}$/.test(afterSequence)))
      )
        throw new Error("Posisi pemulihan jurnal tidak valid");
      if (onApplied !== undefined && typeof onApplied !== "function")
        throw new Error("Callback pemulihan tidak valid");
      const entries = await Journal.findAll({
        where: { applied: false, sequence: { [Op.gt]: afterSequence } },
        order: [["sequence", "ASC"]],
        limit,
      });
      const applied = [];
      const errors = [];
      const failed = new Set();
      for (const entry of entries) {
        const key = JSON.stringify([entry.modelKey, entry.userId]);
        if (failed.has(key)) continue;
        let operationId = null;
        try {
          operationId = await this.applyNext(entry.userId, entry.modelKey);
          if (operationId) {
            applied.push(operationId);
            if (onApplied)
              await onApplied({
                userId: entry.userId,
                modelKey: entry.modelKey,
                operationId,
              });
          }
        } catch (error) {
          failed.add(key);
          errors.push({
            userId: entry.userId,
            modelKey: entry.modelKey,
            operationId,
            phase: operationId ? "after_commit" : "apply",
            error,
          });
        }
      }
      return {
        applied,
        errors,
        nextSequence: String(
          entries.length ? entries.at(-1).sequence : afterSequence,
        ),
        hasMore: entries.length === limit,
      };
    },
    async transactAfterDrain(userId, modelKey, operation) {
      if (typeof operation !== "function")
        throw new Error("Operasi transaksi tidak valid");
      const Model = target(modelKey);
      return sequelize.transaction(options(), async (transaction) => {
        let row = await lockRow(Model, userId, transaction);
        while (await applyPending(Model, userId, modelKey, transaction, row)) {
          row = await lockRow(Model, userId, transaction);
        }
        return operation(row, transaction);
      });
    },
    async transactAfterDrainMany(references, operation) {
      if (
        !Array.isArray(references) ||
        references.length < 1 ||
        references.length > 20 ||
        typeof operation !== "function"
      )
        throw new Error("Operasi transaksi banyak baris tidak valid");
      const seen = new Set();
      const entries = references.map((reference, position) => {
        const { userId, modelKey } = reference || {};
        if (
          typeof userId !== "string" ||
          !userId ||
          userId.length > 191 ||
          typeof modelKey !== "string"
        )
          throw new Error("Identitas transaksi tidak valid");
        const key = JSON.stringify([modelKey, userId]);
        if (seen.has(key)) throw new Error("Baris transaksi duplikat");
        seen.add(key);
        const Model = target(modelKey);
        return { userId, modelKey, Model, table: tableKey(Model), position };
      });
      entries.sort((left, right) =>
        left.table < right.table
          ? -1
          : left.table > right.table
            ? 1
            : left.userId < right.userId
              ? -1
              : left.userId > right.userId
                ? 1
                : 0,
      );
      return sequelize.transaction(options(), async (transaction) => {
        const rows = new Array(entries.length);
        const physicalRows = new Set();
        for (const entry of entries) {
          const row = await lockRow(entry.Model, entry.userId, transaction);
          const physicalKey = JSON.stringify([
            entry.table,
            String(row.get("userId")),
          ]);
          if (physicalRows.has(physicalKey))
            throw new Error("Baris transaksi duplikat");
          physicalRows.add(physicalKey);
          rows[entry.position] = row;
        }
        for (const entry of entries) {
          while (
            await applyPending(
              entry.Model,
              entry.userId,
              entry.modelKey,
              transaction,
              rows[entry.position],
            )
          ) {
            rows[entry.position] = await lockRow(
              entry.Model,
              entry.userId,
              transaction,
            );
          }
        }
        return operation(rows, transaction);
      });
    },
  };
}

module.exports = { defineJournal, createJournal };
