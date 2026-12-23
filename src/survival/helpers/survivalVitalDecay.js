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
const { getDifficultyConfig } = require("./difficultyHelper");
const leveling = require("../engines/survivalLeveling");
const { logger } = require("../../managers/logger");

const ACTIVE_WINDOW_MS = 60 * 60 * 1000; // 1 Jam aktif (maksimal 2 tick)
const PASSIVE_HUNGER_FLOOR = 20;
const PASSIVE_THIRST_FLOOR = 20;
const BATCH_SIZE = 25;

const SHELTER_RECOVERY = {
  gudang: { stamina: 10, hp: 5 },
  kos: { stamina: 10, hp: 5 },
  rumah: { stamina: 15, hp: 10 },
  mansion: { stamina: 15, hp: 10 },
};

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
 * Proses peluruhan vital & pemulihan shelter untuk satu pemain aktif.
 * - Mudah & Normal: 0 passive drain, hanya shelter recovery bertingkat.
 * - Sulit: passive drain ringan dengan lantai 20, 0 HP/stamina drain.
 * - Ekstrim: passive drain aktif dengan lantai 10, 0 HP/stamina drain.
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

  const diffConfig = getDifficultyConfig(
    record.rpg_state?.difficulty || "Normal",
  );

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
      silent: true,
    });
    return { processed: true, passedOut: true };
  }

  const decayOptions = {
    survivalRecord: record,
    profileRecord,
    silent: true,
  };

  const location = record.currentLocation || "desa";
  const property = String(record.propertyId || "jalanan").toLowerCase();
  const shelterBonus = SHELTER_RECOVERY[property] || null;
  const isHome = Boolean(shelterBonus);
  const isHarshEnvironment = ["hutan", "tambang", "laut"].includes(location);

  const maxHp = leveling.calculateMaxHp(
    record,
    record.rpg_state?.class_bonus?.hp || 0,
  );
  const currentHp = Math.max(0, Number(record.hp ?? maxHp));
  const currentStamina = Math.max(0, Number(record.stamina ?? 100));
  const currentHunger = Math.max(0, Number(record.hunger ?? 100));
  const currentThirst = Math.max(0, Number(record.thirst ?? 100));

  const needsShelterRecovery =
    isHome && (currentStamina < 100 || currentHp < maxHp);

  let hungerDrain = 0;
  let thirstDrain = 0;

  if (diffConfig.passiveDecay) {
    const floor = Number.isFinite(diffConfig.passiveFloor)
      ? diffConfig.passiveFloor
      : PASSIVE_HUNGER_FLOOR;
    let baseHungerDrain = 2;
    let baseThirstDrain = 3;

    if (diffConfig.extreme) {
      if (isHome) {
        baseHungerDrain = 2;
        baseThirstDrain = 2;
      } else if (isHarshEnvironment) {
        baseHungerDrain = 5;
        baseThirstDrain = 6;
      } else {
        baseHungerDrain = 3;
        baseThirstDrain = 4;
      }
    } else if (isHome) {
      baseHungerDrain = 1;
      baseThirstDrain = 1;
    } else if (isHarshEnvironment) {
      baseHungerDrain = 3;
      baseThirstDrain = 4;
    }

    hungerDrain = Math.min(baseHungerDrain, Math.max(0, currentHunger - floor));
    thirstDrain = Math.min(baseThirstDrain, Math.max(0, currentThirst - floor));
  }

  // 0 passive drain HP & Stamina di seluruh mode (termasuk Ekstrim)
  const staminaDrain = 0;
  const hpDrain = 0;

  if (hungerDrain === 0 && thirstDrain === 0) {
    if (needsShelterRecovery) {
      await checkAndApplyEnergyReset(userId, record, decayOptions);
      await recoverVitals(
        userId,
        {
          stamina: currentStamina < 100 ? shelterBonus.stamina : 0,
          hp: currentHp < maxHp ? shelterBonus.hp : 0,
        },
        maxHp,
        decayOptions,
      );
      return { processed: true, passedOut: false };
    }
    return { processed: false, passedOut: false };
  }

  await checkAndApplyEnergyReset(userId, record, decayOptions);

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

  if (needsShelterRecovery) {
    await recoverVitals(
      userId,
      {
        stamina: currentStamina < 100 ? shelterBonus.stamina : 0,
        hp: currentHp < maxHp ? shelterBonus.hp : 0,
      },
      maxHp,
      decayOptions,
    );
  }

  const passedOut = Boolean(
    diffConfig.canPassOut && result && result.isExhausted,
  );
  return { processed: true, passedOut };
}

/**
 * Jalankan siklus pemulihan shelter & peluruhan vital mode Sulit/Ekstrim.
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
  PASSIVE_HUNGER_FLOOR,
  PASSIVE_THIRST_FLOOR,
  SHELTER_RECOVERY,
  BATCH_SIZE,
};
