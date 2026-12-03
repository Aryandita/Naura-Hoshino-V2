"use strict";

// Seluruh transaksi Naura Central Bank.
//
// Dua aturan yang dipegang di seluruh berkas ini:
//
// 1. Objek profil berasal dari cacheManager.getUserProfile(), yang mengembalikan
//    JSON biasa. Objek itu TIDAK punya .save() maupun .changed(). Versi
//    sebelumnya memanggil keduanya, sehingga setiap transaksi bank berakhir
//    dengan TypeError. Semua penulisan sekarang lewat cacheManager.
//
// 2. Uang selalu dipotong lebih dulu, baru dikreditkan. Urutan ini membuat klik
//    ganda kehilangan balapan pada langkah pertama, bukan menerbitkan uang baru
//    pada langkah kedua.

const UserSurvival = require("../../models/UserSurvival");
const cacheManager = require("../../managers/cacheManager");
const currencyHelper = require("../engines/currency");
const {
  EMPTY_DEPOSIT,
  MIN_DEPOSIT_COIN,
  MIN_INVEST_COIN,
  termOf,
  assetOf,
} = require("../data/bankConfig");

const COIN = currencyHelper.byKind(currencyHelper.COIN);
const FRAGMENT = currencyHelper.byKind(currencyHelper.FRAGMENT);
const PD_FIELD = "pratamaDollars"; // Kolom kanonikal untuk Pratama Dollar (wallet)

async function freshData(userId) {
  const survival = await UserSurvival.findOne({ where: { userId } });
  const profile = await cacheManager.getUserProfile(userId);
  return { survival, profile, holders: { survival, profile } };
}

function parseAmount(input) {
  const value = parseInt(String(input || "").replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(value) ? value : NaN;
}

/** Saldo lengkap untuk ditampilkan di kartu bank. */
function snapshot({ survival, profile, holders }) {
  return {
    fragment: currencyHelper.balanceOf(FRAGMENT, holders),
    coin: currencyHelper.balanceOf(COIN, holders),
    coupon: currencyHelper.balanceOf(currencyHelper.COUPON, holders),
    diamond: currencyHelper.balanceOf(currencyHelper.DIAMOND, holders),
    bank: Number(profile.economy_bank) || 0,
    wallet: Number(profile[PD_FIELD]) || 0,
    deposit: profile.economy_deposit || { ...EMPTY_DEPOSIT },
    investments: profile.economy_investments || {},
    day: survival.inGameDay || 1,
    survival,
    profile,
  };
}

// ==========================================
// PENUKARAN MATA UANG (1000 NSF = 1 Naura Coin)
// ==========================================
async function exchangeMoney(userId, fromKind, toKind, rawAmount) {
  const amount = parseAmount(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0)
    return { ok: false, reason: "invalid_amount" };

  const data = await freshData(userId);
  if (!data.survival || !data.profile)
    return { ok: false, reason: "no_profile" };

  return currencyHelper.exchange(data.holders, fromKind, toKind, amount);
}

// ==========================================
// TABUNGAN: pindah antara dompet Coin dan rekening bank
// ==========================================
async function moveSavings(userId, rawAmount, toBank) {
  const amount = parseAmount(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0)
    return { ok: false, reason: "invalid_amount" };

  const { profile } = await freshData(userId);
  if (!profile) return { ok: false, reason: "no_profile" };
  const result = await cacheManager.moveProfileSavings(userId, amount, toBank);
  return result.ok ? { ...result, amount, toBank } : result;
}

// ==========================================
// DEPOSITO BERJANGKA
// ==========================================
async function createDeposit(userId, termKey, rawAmount) {
  const term = termOf(termKey);
  if (!term) return { ok: false, reason: "unknown_term" };

  const amount = parseAmount(rawAmount);
  if (!Number.isFinite(amount) || amount < MIN_DEPOSIT_COIN) {
    return { ok: false, reason: "below_minimum", minimum: MIN_DEPOSIT_COIN };
  }

  const { survival, profile } = await freshData(userId);
  if (!survival || !profile) return { ok: false, reason: "no_profile" };

  return cacheManager.openBankDeposit(userId, amount, term);
}

async function claimDeposit(userId) {
  return cacheManager.claimBankDeposit(userId);
}

// ==========================================
// INVESTASI
// Semua data disimpan di profile.economy_investments dengan bentuk yang sama,
// supaya tidak ada lagi dua tempat penyimpanan yang saling bertabrakan.
// ==========================================
async function buyInvestment(userId, assetKey, rawAmount) {
  const asset = assetOf(assetKey);
  if (!asset) return { ok: false, reason: "unknown_asset" };

  const amount = parseAmount(rawAmount);
  if (!Number.isFinite(amount) || amount < MIN_INVEST_COIN) {
    return { ok: false, reason: "below_minimum", minimum: MIN_INVEST_COIN };
  }

  const { survival, profile } = await freshData(userId);
  if (!survival || !profile) return { ok: false, reason: "no_profile" };

  return cacheManager.tradeBankInvestment(userId, assetKey, amount, true);
}

async function sellInvestment(userId, assetKey) {
  const asset = assetOf(assetKey);
  if (!asset) return { ok: false, reason: "unknown_asset" };

  const { survival, profile } = await freshData(userId);
  if (!survival || !profile) return { ok: false, reason: "no_profile" };

  return cacheManager.tradeBankInvestment(userId, assetKey, null, false);
}

/** Nilai portofolio saat ini untuk ditampilkan di papan investasi. */
function valuate(investments, day) {
  const result = {};
  Object.entries(investments || {}).forEach(([key, entry]) => {
    const asset = assetOf(key);
    const legacy = typeof entry === "number" || typeof entry === "string";
    const principal = Number(legacy ? entry : entry?.principal) || 0;
    if (!asset || principal <= 0) return;
    const buyDay = legacy ? investments[`${key}BuyDay`] : entry.buyDay;
    const elapsed = Math.max(0, day - (Number(buyDay) || 1));
    const value = Math.max(0, asset.calcValue(principal, elapsed));
    result[key] = {
      principal,
      elapsed,
      value,
      roi: ((value - principal) / principal) * 100,
    };
  });
  return result;
}

module.exports = {
  freshData,
  snapshot,
  parseAmount,
  exchangeMoney,
  moveSavings,
  createDeposit,
  claimDeposit,
  buyInvestment,
  sellInvestment,
  valuate,
};
