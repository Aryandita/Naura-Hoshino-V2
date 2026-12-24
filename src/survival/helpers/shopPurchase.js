"use strict";

// Logika pembelian toko, dipisah dari antarmuka supaya subcommand shop tetap
// ringan. Modul ini menangani tiga mata uang sekaligus: Naura Star Fragment di
// desa, Naura Coin di kota, dan Naura Coupon di kios Gaston.

const cacheManager = require("../../managers/cacheManager");
const currencyHelper = require("../engines/currency");
const stock = require("../data/shopStock");
const coupons = require("./shopCoupon");
const { addItemsAtomic } = require("../engines/inventoryHelper");
const { applyItemEffect } = require("./specialEffects");
const { executeAtomicPayment } = require("../../utils/transactionHelper");

const COUPON_PREFIX = "kupon:";
const PROPERTY_MAP = {
  prop_kos: "kos",
  prop_rumah: "rumah",
  prop_mansion: "mansion",
};

/** Apakah nilai select menu menunjuk ke etalase kupon Gaston? */
function isCouponCategory(value) {
  return String(value || "").startsWith(COUPON_PREFIX);
}

function couponCategoryOf(value) {
  return String(value || "").slice(COUPON_PREFIX.length);
}

/** Bungkus id, harga, dan penanda kupon menjadi satu nilai select menu. */
function encodeChoice(itemId, price, isCoupon) {
  return `${itemId}|${price}|${isCoupon ? "c" : "n"}`;
}

// Pemisah pipa dipakai karena banyak id memuat garis bawah, sehingga
// split('_') akan memotong id jadi salah.
function decodeChoice(value) {
  const [itemId, priceStr, flag] = String(value || "").split("|");
  return { itemId, price: parseInt(priceStr, 10), isCoupon: flag === "c" };
}

function catalogNameOf(itemId, isCoupon) {
  const entry = isCoupon
    ? coupons.getCouponItem(itemId)
    : stock.findItem(itemId) || stock.propertyById(itemId);
  return entry ? entry.name : itemId;
}

/** Validasi barang terhadap katalog server dan hitung ulang harga pilihan. */
function verifyChoice({
  value,
  isCoupon,
  categories,
  shopKey,
  gastonOpen,
  priceOf,
}) {
  const choice = decodeChoice(value);
  if (choice.isCoupon !== isCoupon || typeof priceOf !== "function")
    return null;
  const entry = isCoupon
    ? coupons.getCouponItem(choice.itemId)
    : stock.findItem(choice.itemId) || stock.propertyById(choice.itemId);
  const exclusive =
    entry &&
    Object.keys(categories).some((category) =>
      stock
        .exclusiveStock(shopKey, category)
        .some((item) => item.id === entry.id),
    );
  const regionalPrice =
    !isCoupon && typeof stock.priceOverrideFor === "function"
      ? stock.priceOverrideFor(shopKey, choice.itemId)
      : null;
  const regionalManaged = Boolean(
    !isCoupon &&
    stock.REGIONAL_STOCK &&
    stock.REGIONAL_STOCK[shopKey] &&
    typeof stock.isAvailableInShop === "function",
  );
  const available = isCoupon
    ? Boolean(
        gastonOpen &&
        entry &&
        coupons.CATEGORIES[entry.category] &&
        Number(entry.couponPrice) > 0,
      )
    : regionalManaged
      ? Boolean(
          entry &&
          (stock.isAvailableInShop(shopKey, entry.id, categories) || exclusive),
        )
      : Boolean(
          entry &&
          ((categories[entry.category] &&
            entry.price > 0 &&
            !stock.isExcluded(entry.id)) ||
            exclusive),
        );
  if (!available) return null;
  const effectiveEntry =
    regionalPrice !== null ? { ...entry, price: regionalPrice } : entry;
  const price = isCoupon ? Number(entry.couponPrice) : priceOf(effectiveEntry);
  if (!Number.isSafeInteger(price) || price <= 0) return null;
  return {
    entry: effectiveEntry,
    price,
    value: encodeChoice(entry.id, price, isCoupon),
  };
}

/**
 * Jalankan satu transaksi pembelian.
 * Selalu membaca ulang data terbaru supaya saldo tidak bisa dipakai dua kali
 * lewat dua kolektor yang terbuka bersamaan.
 */
async function buy({ userId, value, currency, requestId, quantity = 1 }) {
  const { itemId, price, isCoupon } = decodeChoice(value);
  if (!itemId || !Number.isFinite(price))
    return { ok: false, reason: "invalid" };

  const couponItem = isCoupon ? coupons.getCouponItem(itemId) : null;
  const nonBulk =
    itemId.startsWith("prop_") ||
    itemId.startsWith("veh_") ||
    Boolean(couponItem && couponItem.effect);
  const qty = nonBulk
    ? 1
    : Math.max(1, Math.min(99, Math.floor(Number(quantity) || 1)));
  const totalPrice = price * qty;
  if (!Number.isSafeInteger(totalPrice) || totalPrice <= 0) {
    return { ok: false, reason: "invalid" };
  }

  const profile = await cacheManager.getUserProfile(userId);
  const survival = await cacheManager.getUserSurvival(userId);
  if (!survival || !profile) return { ok: false, reason: "no_profile" };

  const c = currencyHelper.resolve(currency);
  const holders = { survival, profile };
  const balance = currencyHelper.balanceOf(c, holders);
  if (balance < totalPrice) {
    return {
      ok: false,
      reason: "broke",
      shortage: totalPrice - balance,
      quantity: qty,
    };
  }

  const itemName = catalogNameOf(itemId, isCoupon);
  let effectNote = "";

  const payment = await executeAtomicPayment({
    userId,
    amount: totalPrice,
    currency: c.field,
    requestId,
    idempotency: "required",
    reason: `shop_buy_${itemId}`,
    action: async () => {
      if (itemId.startsWith("prop_")) {
        const updated = await cacheManager.updateUserSurvival(userId, {
          propertyId: PROPERTY_MAP[itemId] || survival.propertyId,
        });
        if (!updated) throw new Error("Gagal menyimpan kepemilikan properti");
      } else if (itemId.startsWith("veh_")) {
        const updated = await cacheManager.updateUserSurvival(userId, {
          vehicle: itemId === "veh_motor" ? "motorcycle" : "bicycle",
        });
        if (!updated) throw new Error("Gagal menyimpan kepemilikan kendaraan");
      } else if (couponItem && couponItem.effect) {
        const applied = await applyItemEffect(couponItem.effect, {
          survival,
          userId,
        });
        if (applied && applied.ok) {
          effectNote = applied.message || "Khasiatnya langsung terpasang!";
        } else {
          effectNote =
            "Khasiatnya belum bisa dipasang sekarang, jadi barangnya Naura simpan di tas dulu.";
          await storeItem(userId, profile, itemId, itemName, 1);
        }
      } else {
        await storeItem(userId, profile, itemId, itemName, qty);
      }
    },
  });

  if (!payment.ok) {
    if (payment.reason === "ACTION_UNCONFIRMED")
      return {
        ok: false,
        reason: "transaction_unconfirmed",
        reference: payment.reference,
      };
    if (
      payment.reason !== "insufficient" &&
      payment.reason !== "INSUFFICIENT_FUNDS"
    )
      return {
        ok: false,
        reason: "transaction_unconfirmed",
        reference: payment.reference,
      };
    return {
      ok: false,
      reason: "broke",
      shortage: Math.max(0, totalPrice - balance),
      quantity: qty,
    };
  }

  return {
    ok: true,
    itemId,
    itemName,
    unitPrice: price,
    price: totalPrice,
    quantity: qty,
    isCoupon,
    effectNote,
  };
}

// Barang masuk tas lewat transaksi berkunci, bukan tulis-ulang seluruh array.
// Dua pembelian yang tiba bersamaan dulu bisa membuat salah satu barang hilang.
async function storeItem(userId, profile, itemId, itemName, amount = 1) {
  const safeAmount = Math.max(1, Math.min(99, Math.floor(Number(amount) || 1)));
  const stored = await addItemsAtomic(userId, {
    id: itemId,
    name: itemName,
    amount: safeAmount,
  });
  if (!stored.ok)
    throw new Error(`Penyimpanan barang gagal: ${stored.reason || "unknown"}`);

  // Objek profile yang dipegang pemanggil ikut disegarkan supaya tampilan tas
  // sesudah pembelian tidak memperlihatkan isi tas yang lama.
  if (profile && stored.ok && stored.inventory)
    profile.inventory = stored.inventory;
  return stored;
}

module.exports = {
  COUPON_PREFIX,
  isCouponCategory,
  couponCategoryOf,
  encodeChoice,
  decodeChoice,
  verifyChoice,
  catalogNameOf,
  buy,
};
