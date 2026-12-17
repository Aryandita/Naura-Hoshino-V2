"use strict";

const { Op } = require("sequelize");
const UserSurvival = require("../../models/UserSurvival");
const UserProfile = require("../../models/UserProfile");
const {
  drainVitals,
  recoverVitals,
  checkAndRescueDeadEnd,
  checkAndApplyEnergyReset,
} = require("./survivalVitals");
const { logger } = require("../../managers/logger");

const ACTIVE_WINDOW_MS = 4 * 60 * 60 * 1000; // 4 Jam aktif
const BATCH_SIZE = 25;

function parseJsonSafe(rawValue, fallback = {}) {
  if (rawValue && typeof rawValue === "object") return rawValue;
  if (typeof rawValue === "string") {
    try {
      const parsed = JSON.parse(rawValue);
      return parsed && typeof parsed === "object" ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }
  return fallback;
}

/**
 * Proses peluruhan vital untuk satu pemain aktif menggunakan record yang sudah di-batch.
 *
 * @param {object} rawRecord - Record UserSurvival
 * @param {object|null} profileRecord - Record UserProfile (atau null jika tidak ada)
 * @returns {Promise<{ processed: boolean, passedOut: boolean }>}
 */
async function processSingleUserDecay(rawRecord, profileRecord = null) {
  const userId = rawRecord?.userId;
  if (!userId) return { processed: false, passedOut: false };

  const record = {
    ...rawRecord,
    rpg_state: parseJsonSafe(rawRecord.rpg_state, {}),
  };

  // Jika data pemain terindikasi dead-end (sekarat/mati total), selamatkan ke klinik desa
  if (
    Number(record.hp) <= 0 ||
    (Number(record.hp) <= 5 &&
      Number(record.hunger) <= 0 &&
      Number(record.thirst) <= 0 &&
      Number(record.stamina) <= 0)
  ) {
    await checkAndRescueDeadEnd(userId, record, {
      survivalRecord: record,
      profileRecord,
    });
    return { processed: true, passedOut: true };
  }

  if (
    Number(record.hunger) <= 0 &&
    Number(record.thirst) <= 0 &&
    Number(record.hp) <= 1
  ) {
    return { processed: false, passedOut: false };
  }

  const decayOptions = {
    survivalRecord: record,
    profileRecord,
    silent: true,
  };

  await checkAndApplyEnergyReset(userId, record, decayOptions);

  const location = record.currentLocation || "desa";
  const property = record.propertyId || "jalanan";
  const rpgState = record.rpg_state || {};
  const weather = rpgState.weather || "cerah";
  const isSick = Boolean(rpgState.sick);

  const isHome = property === "rumah" || property === "mansion";
  const isHarshEnvironment = ["hutan", "tambang", "laut"].includes(location);

  let hungerDrain = isHarshEnvironment ? 8 : 5;
  let thirstDrain = location === "laut" || location === "tambang" ? 12 : 7;
  const staminaDrain = isHome ? 0 : 3;

  if (weather === "badai") {
    hungerDrain = Math.floor(hungerDrain * 1.5);
    thirstDrain = Math.floor(thirstDrain * 1.5);
  }

  let hpDrain = 0;
  if (Number(record.hunger) <= 0 || Number(record.thirst) <= 0) {
    hpDrain += 5;
  }
  if (isSick) {
    hpDrain += 3;
  }

  // Safety floor: Peluruhan pasif offline tidak boleh membunuh pemain hingga 0 HP
  if (hpDrain > 0) {
    hpDrain = Math.min(hpDrain, Math.max(0, Number(record.hp || 100) - 1));
  }

  const result = await drainVitals(
    userId,
    {
      hunger: hungerDrain,
      thirst: thirstDrain,
      stamina: staminaDrain,
      hp: hpDrain,
    },
    decayOptions,
  );

  if (isHome && Number(record.stamina) < 100) {
    await recoverVitals(userId, { stamina: 10 }, null, decayOptions);
  }

  const passedOut = Boolean(result && result.isExhausted);
  return { processed: true, passedOut };
}

/**
 * Jalankan siklus peluruhan vital (hunger, thirst, stamina, hp) untuk seluruh pemain aktif.
 * Dipanggil oleh cronManager setiap 30 menit.
 *
 * @returns {Promise<{ processedCount: number, passedOutCount: number }>}
 */
async function processVitalDecayCycle() {
  let processedCount = 0;
  let passedOutCount = 0;

  try {
    const recentTime = new Date(Date.now() - ACTIVE_WINDOW_MS);
    const activeUsers = await UserSurvival.findAll({
      where: {
        updatedAt: {
          [Op.gte]: recentTime,
        },
      },
      attributes: [
        "userId",
        "currentLocation",
        "propertyId",
        "hunger",
        "thirst",
        "stamina",
        "hp",
        "sukamajuCoins",
        "survival_level",
        "rpg_state",
      ],
      raw: true,
    });

    for (let i = 0; i < activeUsers.length; i += BATCH_SIZE) {
      const chunk = activeUsers.slice(i, i + BATCH_SIZE);
      const batchIds = chunk.map((r) => r.userId).filter(Boolean);

      const profiles =
        batchIds.length > 0
          ? await UserProfile.findAll({
              where: { userId: { [Op.in]: batchIds } },
              attributes: [
                "userId",
                "isPremium",
                "premiumUntil",
                "premium_tier",
                "pratamaDollars",
              ],
              raw: true,
            })
          : [];

      const profileMap = new Map(profiles.map((p) => [p.userId, p]));

      const settled = await Promise.allSettled(
        chunk.map((record) =>
          processSingleUserDecay(record, profileMap.get(record.userId) || null),
        ),
      );

      for (const outcome of settled) {
        if (outcome.status === "fulfilled" && outcome.value?.processed) {
          processedCount++;
          if (outcome.value.passedOut) {
            passedOutCount++;
          }
        } else if (outcome.status === "rejected") {
          logger.warn(
            `[Survival Decay] Gagal memproses satu pemain dalam batch: ${outcome.reason?.message || outcome.reason}`,
          );
        }
      }
    }

    if (processedCount > 0) {
      logger.info(
        `[Survival Decay] Memproses ${processedCount} pemain aktif (${passedOutCount} kelelahan).`,
      );
    }
  } catch (error) {
    logger.error("[Survival Decay Error]:", error.message);
  }

  return { processedCount, passedOutCount };
}

module.exports = {
  processVitalDecayCycle,
  processSingleUserDecay,
  ACTIVE_WINDOW_MS,
  BATCH_SIZE,
};
