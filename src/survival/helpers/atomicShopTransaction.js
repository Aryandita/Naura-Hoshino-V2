"use strict";

const {
  businessOperationId,
} = require("../../managers/idempotentBusinessTransaction");

const BALANCE_OWNER = Object.freeze({
  sukamajuCoins: "survival",
  scholarshipVouchers: "survival",
  adishaDiamonds: "survival",
  pratamaDollars: "profile",
  medaliPermainan: "profile",
});
const PROPERTIES = new Set(["kos", "rumah", "mansion"]);
const VEHICLES = new Set(["motorcycle", "bicycle"]);
const MAX_VALUE = 2147483647;

/**
 * Fondasi transaksi toko, belum untuk dipasang pada alur runtime lama.
 * Pemanggil wajib memvalidasi identitas dan katalog/harga pada server, memakai
 * requestId yang stabil, dan memigrasikan seluruh penulis cache terkait ke
 * jurnal yang sama sebelum service ini digunakan pada sistem multi-shard.
 * Efek barang yang memerlukan layanan lain sengaja tidak didukung.
 */
function createAtomicShopTransaction(executeBusiness) {
  if (typeof executeBusiness !== "function" || !executeBusiness.journal) {
    throw new Error("Transaksi bisnis berjurnal diperlukan");
  }

  return async function purchase({
    userId,
    requestId,
    currency,
    price,
    grant,
  }) {
    if (
      typeof userId !== "string" ||
      !userId ||
      userId.length > 191 ||
      typeof requestId !== "string" ||
      !requestId ||
      requestId.length > 256 ||
      typeof currency !== "string" ||
      !Object.hasOwn(BALANCE_OWNER, currency) ||
      !Number.isSafeInteger(price) ||
      price < 1 ||
      price > MAX_VALUE ||
      !grant ||
      typeof grant !== "object" ||
      Array.isArray(grant) ||
      (Object.getPrototypeOf(grant) !== Object.prototype &&
        Object.getPrototypeOf(grant) !== null) ||
      Object.getOwnPropertySymbols(grant).length
    ) {
      throw new Error("Permintaan pembelian tidak valid");
    }

    let canonicalGrant;
    const keys = Object.keys(grant).sort().join(",");
    if (
      keys === "type,value" &&
      grant.type === "property" &&
      PROPERTIES.has(grant.value)
    ) {
      canonicalGrant = { type: "property", value: grant.value };
    } else if (
      keys === "type,value" &&
      grant.type === "vehicle" &&
      VEHICLES.has(grant.value)
    ) {
      canonicalGrant = { type: "vehicle", value: grant.value };
    } else if (
      keys === "id,name,type" &&
      grant.type === "inventory" &&
      typeof grant.id === "string" &&
      /^[A-Za-z0-9_-]{1,100}$/.test(grant.id) &&
      typeof grant.name === "string" &&
      grant.name.length > 0 &&
      grant.name.length <= 100
    ) {
      canonicalGrant = { type: "inventory", id: grant.id, name: grant.name };
    } else {
      throw new Error("Jenis atau data barang tidak didukung transaksi ini");
    }
    const request = { userId, currency, price, grant: canonicalGrant };
    const operationId = businessOperationId(
      "shop_purchase_v1",
      userId,
      requestId,
    );
    return executeBusiness(
      {
        operationId,
        kind: "shop_purchase_v1",
        request,
        references: [
          { modelKey: "profile", userId },
          { modelKey: "survival", userId },
        ],
      },
      async ([profile, survival], transaction) => {
        const payer =
          BALANCE_OWNER[currency] === "profile" ? profile : survival;
        const balance = Number(payer.get(currency));
        if (
          !Number.isSafeInteger(balance) ||
          balance < 0 ||
          balance > MAX_VALUE
        )
          throw new Error("Saldo database tidak valid");
        if (balance < price)
          return {
            ok: false,
            reason: "insufficient",
            shortage: price - balance,
          };

        const target = canonicalGrant.type === "inventory" ? profile : survival;
        let field, value;
        if (canonicalGrant.type === "inventory") {
          field = "inventory";
          // Baca nilai mentah: getter model produksi mengubah JSON rusak menjadi
          // array kosong, yang dapat menimpa inventaris tanpa sengaja.
          let raw = target.getDataValue(field);
          if (typeof raw === "string") {
            try {
              raw = JSON.parse(raw);
            } catch {
              throw new Error("Inventaris database tidak valid");
            }
          }
          if (raw == null) raw = [];
          if (!Array.isArray(raw))
            throw new Error("Inventaris database tidak valid");
          value = structuredClone(raw);
          const existing = value.find(
            (item) => item && item.id === canonicalGrant.id,
          );
          if (existing) {
            const count = existing.amount == null ? 1 : Number(existing.amount);
            if (!Number.isSafeInteger(count) || count < 1 || count >= MAX_VALUE)
              throw new Error("Jumlah barang tidak valid");
            existing.amount = count + 1;
          } else {
            value.push({
              id: canonicalGrant.id,
              name: canonicalGrant.name,
              amount: 1,
            });
          }
        } else {
          field = canonicalGrant.type === "property" ? "propertyId" : "vehicle";
          value = canonicalGrant.value;
        }
        payer.set(currency, balance - price);
        target.set(field, value);
        if (field === "inventory") target.changed(field, true);
        if (payer === target)
          await payer.save({ fields: [currency, field], transaction });
        else {
          await payer.save({ fields: [currency], transaction });
          await target.save({ fields: [field], transaction });
        }
        return { ok: true, balance: balance - price, grant: canonicalGrant };
      },
    );
  };
}

module.exports = { createAtomicShopTransaction };
