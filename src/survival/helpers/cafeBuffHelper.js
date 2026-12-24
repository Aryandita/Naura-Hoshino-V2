"use strict";

/**
 * @module cafeBuffHelper
 * @description Pengelola buff kuliner nyata dari Kedai & Kopitiam Adisha.
 * Seluruh state disimpan atomik di `survival.rpg_state.cafeBuff` tanpa migrasi DB baru.
 */

const cacheManager = require("../../managers/cacheManager");

function parseRpgState(raw) {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

/**
 * Ambil buff kuliner yang sedang aktif pada objek survival.
 * Mengembalikan null bila tidak ada buff atau sudah kedaluwarsa.
 */
function getActiveCafeBuff(survival, nowMs = Date.now()) {
  const state = parseRpgState(survival?.rpg_state);
  const buff = state.cafeBuff;
  if (!buff || typeof buff !== "object") return null;

  const expiresAt = Number(buff.expiresAt) || 0;
  if (expiresAt <= nowMs) return null;

  return {
    type: String(buff.type || ""),
    value: Number(buff.value) || 0,
    dishName: String(buff.dishName || "Hidangan Kedai"),
    recipeId: String(buff.recipeId || ""),
    sellerName: String(buff.sellerName || "Kedai Adisha"),
    description: String(buff.description || ""),
    expiresAt,
    remainingMs: expiresAt - nowMs,
  };
}

/**
 * Pengali persentase untuk buff bertipe rate/yield/XP.
 * Contoh: value = 15 mengembalikan 1.15.
 */
function getCafeBuffMultiplier(survival, buffType, nowMs = Date.now()) {
  const buff = getActiveCafeBuff(survival, nowMs);
  if (!buff || buff.type !== buffType || buff.value <= 0) return 1;
  return 1 + buff.value / 100;
}

/**
 * Tambahan nilai datar (flat) untuk buff seperti RAID_DAMAGE.
 */
function getCafeBuffFlatBonus(survival, buffType, nowMs = Date.now()) {
  const buff = getActiveCafeBuff(survival, nowMs);
  if (!buff || buff.type !== buffType || buff.value <= 0) return 0;
  return buff.value;
}

/**
 * Pasang buff kuliner secara atomik ke `rpg_state.cafeBuff`.
 * Khusus ENERGY_RESTORE, langsung memulihkan stamina pemain hingga batas maksimum.
 */
async function applyCafeBuffAtomic(
  userId,
  recipe,
  { sellerName = "Kedai Adisha", nowMs = Date.now() } = {},
) {
  if (!userId || !recipe || !recipe.buff || !recipe.buff.type) {
    return { ok: false, reason: "INVALID_BUFF" };
  }

  let staminaRestored = 0;
  if (recipe.buff.type === "ENERGY_RESTORE") {
    const survival = await cacheManager.getUserSurvival(userId);
    const curStamina = Math.max(0, Number(survival?.stamina) || 0);
    const maxCap = Math.max(100, Number(survival?.maxStamina) || 100);
    const gain = Math.min(
      Math.max(0, Number(recipe.buff.value) || 0),
      Math.max(0, maxCap - curStamina),
    );
    if (gain > 0) {
      await cacheManager.incrementUserSurvival(userId, { stamina: gain });
      staminaRestored = gain;
    }
  }

  const durationMs =
    Math.max(1, Number(recipe.buff.durationHours) || 2) * 3600000;
  const expiresAt = nowMs + durationMs;
  const buffPayload = {
    type: recipe.buff.type,
    value: Number(recipe.buff.value) || 0,
    description: String(recipe.buff.description || ""),
    dishName: String(recipe.name || recipe.id),
    recipeId: String(recipe.id || ""),
    sellerName: String(sellerName || "Kedai Adisha"),
    expiresAt,
  };

  const mutation = await cacheManager.mutateUserSurvivalJson(
    userId,
    "rpg_state",
    (raw) => {
      const state = { ...parseRpgState(raw) };
      state.cafeBuff = buffPayload;
      return state;
    },
  );

  if (!mutation || !mutation.ok) {
    return { ok: false, reason: "BUFF_SAVE_FAILED", staminaRestored };
  }

  return {
    ok: true,
    buff: { ...buffPayload, remainingMs: durationMs },
    staminaRestored,
  };
}

/**
 * Format 1 baris status buff kuliner aktif untuk profil survival.
 */
function formatActiveCafeBuffLine(survival, nowMs = Date.now()) {
  const buff = getActiveCafeBuff(survival, nowMs);
  if (!buff) return null;
  const expiresSec = Math.floor(buff.expiresAt / 1000);
  return `**${buff.dishName}** (${buff.description}) - berakhir <t:${expiresSec}:R> *(${buff.sellerName})*`;
}

module.exports = {
  getActiveCafeBuff,
  getCafeBuffMultiplier,
  getCafeBuffFlatBonus,
  applyCafeBuffAtomic,
  formatActiveCafeBuffLine,
};
