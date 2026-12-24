"use strict";

const cacheManager = require("../managers/cacheManager");
const {
  safeParseInventory,
  takeItemsAtomic,
  addItemsAtomic,
} = require("../survival/engines/inventoryHelper");
const { DUNGEON_PASS_ID } = require("../survival/data/items_dungeon");

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const GRACE_PERIOD_MS = 48 * 60 * 60 * 1000;
const CYCLE_DAYS = 30;

function isOk(result) {
  return result === true || result?.ok === true;
}

// Kalender Login 30 Hari Terkalibrasi Anti-Inflasi:
// - Total SC 30 hari: 15.050 SC (selaras harga desa/wilayah 10 - 2.500 SC)
// - Total PD 30 hari: 2.650 PD (selaras harga Kota Pratama 120 - 5.500 PD)
// - Total VB 30 hari: 9 VB (selaras harga Kampus Draken 1 - 15 VB)
// - Total MP 30 hari: 225 MP (arcade global)
// - Total BA 30 hari: 1 BA (milestone Hari ke-30)
const REWARD_TABLE = [
  {
    day: 1,
    sukamajuCoins: 150,
    pratamaDollars: 0,
    xp: 50,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "nasi_bungkus", name: "Nasi Bungkus Warung", amount: 2 }],
    bonus: "2x Nasi Bungkus Warung",
  },
  {
    day: 2,
    sukamajuCoins: 200,
    pratamaDollars: 0,
    xp: 60,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "coconut_water", name: "Air Kelapa Muda", amount: 2 }],
    bonus: "2x Air Kelapa Muda",
  },
  {
    day: 3,
    sukamajuCoins: 250,
    pratamaDollars: 0,
    xp: 75,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "bandage", name: "Perban Medis", amount: 2 }],
    bonus: "2x Perban Medis",
  },
  {
    day: 4,
    sukamajuCoins: 300,
    pratamaDollars: 0,
    xp: 80,
    scholarshipVouchers: 0,
    medaliPermainan: 15,
    adishaDiamonds: 0,
    items: [],
    bonus: null,
  },
  {
    day: 5,
    sukamajuCoins: 250,
    pratamaDollars: 100,
    xp: 100,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "worm_bait", name: "Umpan Cacing", amount: 5 }],
    bonus: "5x Umpan Cacing",
  },
  {
    day: 6,
    sukamajuCoins: 350,
    pratamaDollars: 0,
    xp: 100,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "roasted_meat", name: "Sate Daging Rempah Asap", amount: 2 }],
    bonus: "2x Sate Daging Rempah Asap",
  },
  {
    day: 7,
    sukamajuCoins: 600,
    pratamaDollars: 0,
    xp: 175,
    scholarshipVouchers: 1,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [
      {
        id: DUNGEON_PASS_ID,
        name: "Kunci Perunggu Candi Bawah Tanah",
        amount: 1,
      },
    ],
    bonus: "1x Kunci Dungeon Perunggu",
    milestone: "weekly",
  },
  {
    day: 8,
    sukamajuCoins: 250,
    pratamaDollars: 0,
    xp: 85,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "herb_tea", name: "Jamu & Teh Herbal Desa", amount: 2 }],
    bonus: "2x Jamu & Teh Herbal Desa",
  },
  {
    day: 9,
    sukamajuCoins: 300,
    pratamaDollars: 0,
    xp: 90,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [
      { id: "copper_ore", name: "Bongkahan Bijih Tembaga Mentah", amount: 3 },
    ],
    bonus: "3x Bijih Tembaga",
  },
  {
    day: 10,
    sukamajuCoins: 400,
    pratamaDollars: 150,
    xp: 120,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [
      { id: "energy_drink", name: "Jamu Beras Kencur Mbak Siti", amount: 2 },
    ],
    bonus: "2x Jamu Beras Kencur",
  },
  {
    day: 11,
    sukamajuCoins: 300,
    pratamaDollars: 0,
    xp: 100,
    scholarshipVouchers: 0,
    medaliPermainan: 25,
    adishaDiamonds: 0,
    items: [],
    bonus: null,
  },
  {
    day: 12,
    sukamajuCoins: 350,
    pratamaDollars: 0,
    xp: 110,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "ramen_bowl", name: "Ramen Spesial", amount: 2 }],
    bonus: "2x Ramen Spesial",
  },
  {
    day: 13,
    sukamajuCoins: 400,
    pratamaDollars: 0,
    xp: 120,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "streak_shield", name: "Jimat Pelindung Streak", amount: 1 }],
    bonus: "1x Jimat Pelindung Streak",
  },
  {
    day: 14,
    sukamajuCoins: 800,
    pratamaDollars: 0,
    xp: 225,
    scholarshipVouchers: 1,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "gacha_ticket", name: "Tiket Gacha Premium", amount: 1 }],
    bonus: "1x Tiket Gacha Premium",
    milestone: "weekly",
  },
  {
    day: 15,
    sukamajuCoins: 350,
    pratamaDollars: 200,
    xp: 125,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [
      {
        id: "focus_capsule",
        name: "Kopi Cold Brew Arabika Pratama",
        amount: 2,
      },
    ],
    bonus: "2x Kopi Cold Brew",
  },
  {
    day: 16,
    sukamajuCoins: 400,
    pratamaDollars: 0,
    xp: 130,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "iron_ingot", name: "Batangan Besi", amount: 2 }],
    bonus: "2x Batangan Besi",
  },
  {
    day: 17,
    sukamajuCoins: 450,
    pratamaDollars: 0,
    xp: 135,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [
      { id: "health_potion", name: "Ramuan Penyembuh (Merah)", amount: 2 },
    ],
    bonus: "2x Ramuan Penyembuh",
  },
  {
    day: 18,
    sukamajuCoins: 400,
    pratamaDollars: 0,
    xp: 140,
    scholarshipVouchers: 0,
    medaliPermainan: 35,
    adishaDiamonds: 0,
    items: [],
    bonus: null,
  },
  {
    day: 19,
    sukamajuCoins: 500,
    pratamaDollars: 0,
    xp: 150,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "stamina_tonic", name: "Tonik Stamina", amount: 1 }],
    bonus: "1x Tonik Stamina",
  },
  {
    day: 20,
    sukamajuCoins: 600,
    pratamaDollars: 300,
    xp: 180,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [
      { id: "steel_ingot", name: "Batangan Baja Pamor Tempa", amount: 2 },
    ],
    bonus: "2x Batangan Baja",
  },
  {
    day: 21,
    sukamajuCoins: 1000,
    pratamaDollars: 0,
    xp: 275,
    scholarshipVouchers: 2,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [
      {
        id: "silver_dungeon_key",
        name: "Kunci Perak Ruang Rahasia Candi",
        amount: 1,
      },
    ],
    bonus: "1x Kunci Dungeon Perak",
    milestone: "weekly",
  },
  {
    day: 22,
    sukamajuCoins: 400,
    pratamaDollars: 0,
    xp: 150,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "naura_elixir", name: "Naura Elixir", amount: 1 }],
    bonus: "1x Naura Elixir",
  },
  {
    day: 23,
    sukamajuCoins: 450,
    pratamaDollars: 0,
    xp: 160,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "ramen_bowl", name: "Ramen Spesial", amount: 3 }],
    bonus: "3x Ramen Spesial",
  },
  {
    day: 24,
    sukamajuCoins: 500,
    pratamaDollars: 0,
    xp: 165,
    scholarshipVouchers: 0,
    medaliPermainan: 50,
    adishaDiamonds: 0,
    items: [],
    bonus: null,
  },
  {
    day: 25,
    sukamajuCoins: 550,
    pratamaDollars: 400,
    xp: 200,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "mega_potion", name: "Ramuan Mega (Emas)", amount: 1 }],
    bonus: "1x Ramuan Mega (Emas)",
  },
  {
    day: 26,
    sukamajuCoins: 500,
    pratamaDollars: 0,
    xp: 180,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "streak_shield", name: "Jimat Pelindung Streak", amount: 1 }],
    bonus: "1x Jimat Pelindung Streak",
  },
  {
    day: 27,
    sukamajuCoins: 600,
    pratamaDollars: 0,
    xp: 200,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "gacha_ticket", name: "Tiket Gacha Premium", amount: 1 }],
    bonus: "1x Tiket Gacha Premium",
  },
  {
    day: 28,
    sukamajuCoins: 1200,
    pratamaDollars: 500,
    xp: 350,
    scholarshipVouchers: 2,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "naura_elixir", name: "Naura Elixir", amount: 2 }],
    bonus: "2x Naura Elixir",
    milestone: "weekly",
  },
  {
    day: 29,
    sukamajuCoins: 750,
    pratamaDollars: 0,
    xp: 250,
    scholarshipVouchers: 0,
    medaliPermainan: 0,
    adishaDiamonds: 0,
    items: [{ id: "mega_potion", name: "Ramuan Mega (Emas)", amount: 2 }],
    bonus: "2x Ramuan Mega (Emas)",
  },
  {
    day: 30,
    sukamajuCoins: 1500,
    pratamaDollars: 1000,
    xp: 500,
    scholarshipVouchers: 3,
    medaliPermainan: 100,
    adishaDiamonds: 1,
    items: [
      {
        id: "golden_dungeon_key",
        name: "Kunci Kencana Gerbang Kawah Draken",
        amount: 1,
      },
    ],
    bonus: "1x Kunci Dungeon Emas + Jackpot Bulanan",
    milestone: "grand",
  },
];

function getRewardForStreak(streak) {
  const safeStreak = Math.max(1, Number(streak) || 1);
  const dayInCycle = ((safeStreak - 1) % CYCLE_DAYS) + 1;
  return {
    dayInCycle,
    cycleDays: CYCLE_DAYS,
    reward: REWARD_TABLE[dayInCycle - 1],
  };
}

/**
 * Klaim hadiah harian global secara atomik dan terlindungi lock per user.
 * Dipakai bersama oleh slash command /daily dan endpoint dashboard web.
 */
async function claimGlobalDaily(userId, now = Date.now()) {
  if (!userId) {
    return { ok: false, reason: "INVALID_USER" };
  }

  return cacheManager.withLock(`daily:${userId}`, 10_000, async () => {
    const profile = await cacheManager.getUserProfile(userId);
    if (!profile) {
      return { ok: false, reason: "STORAGE_UNAVAILABLE" };
    }

    let cooldowns = profile.cooldowns;
    if (typeof cooldowns === "string") {
      try {
        cooldowns = JSON.parse(cooldowns);
      } catch {
        cooldowns = {};
      }
    }
    if (
      !cooldowns ||
      typeof cooldowns !== "object" ||
      Array.isArray(cooldowns)
    ) {
      cooldowns = {};
    }
    const parsedLastDaily = cooldowns.daily
      ? new Date(cooldowns.daily).getTime()
      : 0;
    const lastDaily = Number.isFinite(parsedLastDaily) ? parsedLastDaily : 0;
    const currentStreak = Number(cooldowns.daily_streak) || 0;
    const timeDiff = now - lastDaily;

    if (lastDaily > 0 && timeDiff < COOLDOWN_MS) {
      return {
        ok: false,
        reason: "COOLDOWN",
        remainingMs: COOLDOWN_MS - timeDiff,
        nextClaimAt: lastDaily + COOLDOWN_MS,
        streak: currentStreak,
      };
    }

    const inv = safeParseInventory(profile.inventory);
    let newStreak = 1;
    let streakStatus = "first";
    let shieldUsed = false;
    const shieldItem = inv.find((i) => i && i.id === "streak_shield");
    const initialShieldCount = shieldItem ? shieldItem.count || 1 : 0;

    if (lastDaily === 0) {
      newStreak = 1;
      streakStatus = "first";
    } else if (timeDiff <= GRACE_PERIOD_MS) {
      newStreak = currentStreak + 1;
      streakStatus = "continued";
    } else if (initialShieldCount > 0 && currentStreak > 1) {
      let taken = null;
      try {
        taken = await takeItemsAtomic(userId, [
          { id: "streak_shield", amount: 1 },
        ]);
      } catch {
        taken = null;
      }
      if (isOk(taken)) {
        newStreak = currentStreak + 1;
        streakStatus = "shielded";
        shieldUsed = true;
      } else {
        newStreak = 1;
        streakStatus = "reset";
      }
    } else {
      newStreak = 1;
      streakStatus = "reset";
    }

    const { dayInCycle, reward } = getRewardForStreak(newStreak);

    const refundShield = async () => {
      if (!shieldUsed) return;
      await addItemsAtomic(userId, [{ id: "streak_shield", amount: 1 }]).catch(
        () => null,
      );
    };

    let alreadyClaimedInTx = false;
    let claimResult = null;
    try {
      claimResult = await cacheManager.mutateUserProfileJson(
        userId,
        "cooldowns",
        (cd) => {
          let parsedCd = cd;
          if (typeof parsedCd === "string") {
            try {
              parsedCd = JSON.parse(parsedCd);
            } catch {
              parsedCd = {};
            }
          }
          const nextCd =
            parsedCd && typeof parsedCd === "object" && !Array.isArray(parsedCd)
              ? { ...parsedCd }
              : {};
          const txLastDaily = nextCd.daily
            ? new Date(nextCd.daily).getTime()
            : 0;
          if (
            Number.isFinite(txLastDaily) &&
            txLastDaily > 0 &&
            now - txLastDaily < COOLDOWN_MS
          ) {
            alreadyClaimedInTx = true;
            return null;
          }
          nextCd.daily = new Date(now).toISOString();
          nextCd.daily_streak = newStreak;
          return nextCd;
        },
      );
    } catch {
      claimResult = null;
    }
    if (!isOk(claimResult)) {
      await refundShield();
      if (alreadyClaimedInTx) {
        return {
          ok: false,
          reason: "COOLDOWN",
          remainingMs: COOLDOWN_MS,
          nextClaimAt: now + COOLDOWN_MS,
          streak: currentStreak,
        };
      }
      return { ok: false, reason: "STORAGE_UNAVAILABLE" };
    }

    const rewardSteps = [
      () =>
        cacheManager.incrementUserSurvival(
          userId,
          "sukamajuCoins",
          reward.sukamajuCoins,
          { silent: true },
        ),
      () => cacheManager.incrementUserProfile(userId, "leveling_xp", reward.xp),
    ];
    if (reward.pratamaDollars > 0) {
      rewardSteps.push(() =>
        cacheManager.incrementUserProfile(
          userId,
          "pratamaDollars",
          reward.pratamaDollars,
        ),
      );
    }
    if (reward.scholarshipVouchers > 0) {
      rewardSteps.push(() =>
        cacheManager.incrementUserSurvival(
          userId,
          "scholarshipVouchers",
          reward.scholarshipVouchers,
          { silent: true },
        ),
      );
    }
    if (reward.medaliPermainan > 0) {
      rewardSteps.push(() =>
        cacheManager.incrementUserProfile(
          userId,
          "medaliPermainan",
          reward.medaliPermainan,
        ),
      );
    }
    if (reward.adishaDiamonds > 0) {
      rewardSteps.push(() =>
        cacheManager.incrementUserSurvival(
          userId,
          "adishaDiamonds",
          reward.adishaDiamonds,
          { silent: true },
        ),
      );
    }

    for (const step of rewardSteps) {
      let stepResult = false;
      try {
        stepResult = await step();
      } catch {
        stepResult = false;
      }
      if (stepResult === false || stepResult?.ok === false) {
        return { ok: false, reason: "STORAGE_UNAVAILABLE" };
      }
    }

    let grantedItems = [];
    if (Array.isArray(reward.items) && reward.items.length > 0) {
      try {
        const added = await addItemsAtomic(userId, reward.items);
        if (isOk(added)) {
          grantedItems = reward.items;
        }
      } catch {
        grantedItems = [];
      }
    }

    await cacheManager
      .updateUserProfile(userId, { dailyReminded: false })
      .catch(() => null);

    cacheManager.smartInvalidateUserCanvas(userId);

    const shieldAdded = grantedItems
      .filter((it) => it && it.id === "streak_shield")
      .reduce((sum, it) => sum + (Number(it.amount) || 1), 0);

    return {
      ok: true,
      streak: newStreak,
      dayInCycle,
      cycleDays: CYCLE_DAYS,
      reward,
      grantedItems,
      shieldUsed,
      remainingShieldCount: Math.max(
        0,
        initialShieldCount - (shieldUsed ? 1 : 0) + shieldAdded,
      ),
      streakStatus,
      nextClaimAt: now + COOLDOWN_MS,
    };
  });
}

module.exports = {
  COOLDOWN_MS,
  GRACE_PERIOD_MS,
  CYCLE_DAYS,
  REWARD_TABLE,
  getRewardForStreak,
  claimGlobalDaily,
};
