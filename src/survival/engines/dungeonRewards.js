"use strict";

// Urusan tiket masuk, hadiah kemenangan, dan akibat kekalahan di Infinite
// Dungeon. Dipisahkan dari subcommand supaya alur tombolnya tetap ringkas.

const UserQuest = require("../../models/UserQuest");
const cacheManager = require("../../managers/cacheManager");
const { logger } = require("../../managers/logger");
const {
  countStack,
  addItemsAtomic,
  takeItemsAtomic,
} = require("./inventoryHelper");
const currency = require("./currency");
const { rollCouponDrop, dropLine } = require("../helpers/couponRewards");
const leveling = require("./survivalLeveling");
const { advanceTime } = require("../helpers/survivalTime");
const combat = require("./dungeonCombat");
const {
  DUNGEON_PASS_ID,
  DUNGEON_SPECIAL_PASS_ID,
  SPECIAL_MULTIPLIER,
} = require("../data/items_dungeon");

const KO_HOURS = 4;
const CLEAR_HOURS = 1;

function availablePasses(inventory) {
  return {
    normal: countStack(inventory, DUNGEON_PASS_ID),
    special: countStack(inventory, DUNGEON_SPECIAL_PASS_ID),
  };
}

function multiplierOf(passId) {
  return passId === DUNGEON_SPECIAL_PASS_ID ? SPECIAL_MULTIPLIER : 1;
}

// Tiket dipotong tepat sebelum pertempuran dimulai. Dulu tiket hanya diperiksa
// dan tidak pernah berkurang, jadi satu tiket bisa dipakai selamanya.
//
// Pemeriksaan dan pemotongan sekarang berada di satu transaksi dengan baris
// pemain terkunci. Tanpa kunci itu, dua klik tombol yang tiba bersamaan
// sama-sama lolos, tiket hanya berkurang satu, dan gua dimasuki dua kali.
async function consumePass(userId, passId) {
  const taken = await takeItemsAtomic(userId, { id: passId, amount: 1 });

  if (!taken.ok) {
    if (taken.reason !== "not_enough") {
      logger.error(
        `[Dungeon] Gagal memotong tiket ${passId} untuk ${userId}: ${taken.reason}`,
      );
    }
    return { ok: false, reason: "no_pass" };
  }

  return { ok: true, passId, multiplier: multiplierOf(passId) };
}

async function bumpDungeonQuest(userId) {
  try {
    const { incrementQuestProgress } = require("./questGenerator");
    await incrementQuestProgress(userId, "dungeon");

    const today = new Date().toISOString().split("T")[0];
    const [quest] = await UserQuest.findOrCreate({
      where: { userId },
      defaults: { lastReset: today },
    });
    if (quest.lastReset !== today) {
      quest.workCount = 0;
      quest.dungeonKills = 0;
      quest.collectCount = 0;
      quest.isClaimed = false;
      quest.lastReset = today;
    }
    quest.dungeonKills = (quest.dungeonKills || 0) + 1;
    await quest.save({
      fields: [
        "workCount",
        "dungeonKills",
        "collectCount",
        "isClaimed",
        "lastReset",
      ],
    });
  } catch (err) {
    // Intentional: Misi harian hanya pelengkap; kegagalannya tidak boleh membatalkan hadiah.
  }
}

// Menang: jarahan masuk tas, lantai naik, upah dibayar dalam Naura Star Fragment
// karena guanya berada di wilayah desa, lalu peluang Naura Coupon dilempar.
async function grantVictory({
  userId,
  survival,
  floor,
  diffConfig,
  stats,
  multiplier,
  playerHp,
}) {
  await bumpDungeonQuest(userId);

  const isBoss = floor % combat.BOSS_EVERY === 0;
  const reward = combat.rewardsFor(floor, diffConfig, multiplier);
  const loot = combat.rollLoot(floor, stats.luck, multiplier);

  const profile = await cacheManager.getUserProfile(userId);

  // Jarahan ditambahkan lewat transaksi berkunci. Lantai berikutnya tetap nilai
  // absolut karena memang berasal dari lantai yang baru saja diselesaikan.
  if (loot.length > 0) {
    const stored = await addItemsAtomic(
      userId,
      loot.map((item) => ({
        id: item.id,
        name: item.name,
        amount: item.amount,
      })),
    );
    if (!stored.ok) {
      logger.error(
        `[Dungeon] Gagal menyimpan jarahan untuk ${userId}: ${stored.reason}`,
      );
    }

    try {
      const { incrementQuestProgress } = require("./questGenerator");
      for (const item of loot) {
        await incrementQuestProgress(
          userId,
          "collect_specific_item",
          item.amount || 1,
          { itemId: item.id },
        );
      }
    } catch (_qErr) {
      // Intentional: Lingkungan atau modul opsional dilewati
    }
  }

  await cacheManager.updateUserProfile(userId, { dungeon_floor: floor + 1 });

  const hpLeft = Math.max(1, playerHp);
  await cacheManager.updateUserSurvival(userId, { hp: hpLeft });
  survival.hp = hpLeft;

  let weatherMoneyBonus = 1;
  try {
    const astralService = require("../../services/astralService");
    const weather = await astralService.getGuildAstralWeather("global");
    if (weather?.id === "cosmic_storm") {
      weatherMoneyBonus = 1.25; // +25% fragment reward saat badai kosmik
    }
  } catch (_err) {
    // Intentional: Lingkungan atau modul opsional dilewati
  }

  const { calculateVitalRewardBonus } = require("../helpers/survivalVitals");
  const wellFedReward = calculateVitalRewardBonus(reward.money, survival, {
    type: "coin",
    currencyKind: currency.FRAGMENT,
    includeDifficulty: false,
  });
  const finalMoney = Math.floor(wellFedReward.finalAmount * weatherMoneyBonus);
  const balance = await currency.reward(
    currency.FRAGMENT,
    { survival, profile },
    finalMoney,
  );
  await advanceTime(userId, CLEAR_HOURS);
  await leveling.addPlayerXP(userId, reward.xp);

  try {
    const seasonEngine = require("../../services/seasonEngine");
    await seasonEngine.addSeasonXp(userId, isBoss ? 75 : 35);
  } catch (err) {
    // Intentional: Abaikan error SeasonEngine agar tidak membatalkan kemenangan dungeon
  }

  const { getCafeBuffMultiplier } = require("../helpers/cafeBuffHelper");
  const cafeDropMult = getCafeBuffMultiplier(survival, "DUNGEON_PASS_DROP");
  const coupon = await rollCouponDrop(
    isBoss ? "dungeon_boss" : "dungeon_clear",
    { survival, bonusMultiplier: cafeDropMult },
  );

  const lootText =
    loot.length > 0
      ? loot.map((item) => "- **" + item.name + "** x" + item.amount).join("\n")
      : "*Kali ini tidak ada yang tertinggal. Naura sudah periksa setiap sudut, kok!*";

  return {
    reward,
    loot,
    lootText,
    balance,
    couponText: dropLine(coupon),
    nextFloor: floor + 1,
    isBoss,
  };
}

// Kalah: pemain diseret keluar gua, pulang ke desa dengan HP sisa satu.
async function applyDefeat(userId) {
  await cacheManager.updateUserSurvival(userId, {
    hp: 1,
    currentLocation: "desa",
  });
  await advanceTime(userId, KO_HOURS);
}

async function applyFleePenalty(userId, playerHp, floor) {
  const penalty = Math.floor(10 + floor * 2);
  const hpLeft = Math.max(1, playerHp - penalty);
  await cacheManager.updateUserSurvival(userId, { hp: hpLeft });
  return { penalty, hpLeft };
}

module.exports = {
  KO_HOURS,
  CLEAR_HOURS,
  availablePasses,
  multiplierOf,
  consumePass,
  grantVictory,
  applyDefeat,
  applyFleePenalty,
};
