"use strict";

const UserAchievement = require("../../models/UserAchievement");
const cacheManager = require("../../managers/cacheManager");
const { logger } = require("../../managers/logger");
const achievementsPool = require("../data/achievementsData");
const { grantAchievementRewards } = require("./achievementHelper");

async function safeCountPets(userId) {
  try {
    const UserPet = require("../../models/UserPet");
    if (typeof UserPet?.count !== "function") return 0;
    return Number(await UserPet.count({ where: { userId } })) || 0;
  } catch {
    return 0;
  }
}

function evaluateAll(survival, profile, petCount = 0) {
  const s = survival || {};
  const p = profile || {};
  const rpgState = s.rpg_state || {};

  const level = Number(s.survival_level || 1);
  const day = Number(s.inGameDay || 1);
  const hunger = Number(s.hunger ?? 100);
  const thirst = Number(s.thirst ?? 100);
  const str = Number(s.strength || 1);
  const int = Number(s.intelligence || 1);
  const agi = Number(s.agility || 1);
  const lck = Number(s.luck || 1);
  const propertyId = String(s.propertyId || "jalanan").toLowerCase();
  const difficulty = String(rpgState.difficulty || "Normal").toLowerCase();
  const isHardcore = difficulty === "sulit" || difficulty === "ekstrim";
  const hasVehicle = Boolean(s.vehicle);
  const isMansionOrHouse = propertyId === "rumah" || propertyId === "mansion";

  const maxFloor = Math.max(
    Number(rpgState.dungeon_max_floor || 0),
    Number(p.dungeon_floor || 1),
  );
  const pickaxeLv = Number(p.tool_pickaxeLevel || 1);
  const axeLv = Number(p.tool_axeLevel || 1);
  const rodLv = Number(p.tool_fishingRodLevel || 1);
  const weaponLv = Number(p.weapon_level || 1);
  const hasEnchant = Boolean(
    rpgState.enchanted_gear && Object.keys(rpgState.enchanted_gear).length > 0,
  );
  const rebirthCount = Number(rpgState.rebirth_count || 0);
  const bossExtremeCleared = Boolean(
    rpgState.boss_extreme_cleared || rpgState.extreme_boss_defeated,
  );

  const sc = Number(s.sukamajuCoins ?? s.starFragments ?? 0);
  const pdWallet = Number(p.pratamaDollars ?? p.economy_wallet ?? 0);
  const pdBank = Number(p.economy_bank || 0);
  const pdTotal = pdWallet + pdBank;
  const vb = Number(s.scholarshipVouchers ?? s.coupons ?? 0);
  const ba = Number(s.adishaDiamonds || 0);
  const mp = Number(p.medaliPermainan || 0);

  const deposit = p.economy_deposit || {};
  const investments = p.economy_investments || {};
  const hasActiveDeposit = Number(deposit.amount || 0) > 0;
  const hasActiveInvestment = [
    "gold",
    "prop",
    "tech",
    "energy",
    "capital",
  ].some((k) => Number(investments[k] || 0) > 0);

  const arcadeWins =
    Number(p.minigame_rpsWin || 0) +
    Number(p.minigame_tttWin || 0) +
    Number(p.minigame_wordleWin || 0) +
    Number(p.minigame_mathScore || 0) +
    Number(p.minigame_triviaScore || 0) +
    Number(p.minigame_duelScore || 0);

  const dailyStreak = Math.max(
    Number(p.dailyStreak || 0),
    Number(p.daily_streak || 0),
    Number(rpgState.daily_streak || 0),
  );
  const voteStreak = Math.max(
    Number(p.voteStreak || 0),
    Number(p.vote_streak || 0),
    Number(rpgState.vote_streak || 0),
  );

  return {
    // 1. Survival & Adisha
    adisha_newcomer: level >= 5,
    well_fed_prima: hunger >= 80 && thirst >= 80,
    shelter_owner: propertyId !== "jalanan" && propertyId !== "",
    veteran_adisha: level >= 25,
    month_explorer: day >= 30,
    iron_will_hardcore: isHardcore && level >= 15,
    mansion_lord: isMansionOrHouse && hasVehicle,
    adisha_legend:
      level >= 75 || str >= 50 || int >= 50 || agi >= 50 || lck >= 50,

    // 2. Tempur & RPG
    first_expedition: maxFloor >= 5,
    craftsman_apprentice:
      pickaxeLv > 1 || axeLv > 1 || rodLv > 1 || weaponLv > 1,
    dungeon_delver: maxFloor >= 25,
    blacksmith_master: weaponLv >= 5,
    gem_enchanter: hasEnchant,
    abyss_champion: maxFloor >= 50,
    rebirth_awakened: rebirthCount >= 1,
    dungeon_sovereign: maxFloor >= 100 || bossExtremeCleared,

    // 3. Ekonomi 5 Mata Uang
    first_savings: sc >= 5000,
    city_earner: pdTotal >= 100,
    bank_investor: pdBank >= 1000 || hasActiveDeposit || hasActiveInvestment,
    village_tycoon: sc >= 50000,
    scholarship_scholar: vb >= 10,
    pratama_magnate: pdTotal >= 25000,
    adisha_diamond_keeper: ba >= 1,
    sultan_adisha: pdTotal >= 100000,

    // 4. Arcade, Daily & Sosial
    arcade_rookie: mp >= 150 || arcadeWins >= 1,
    daily_week_streak: dailyStreak >= 7,
    arcade_collector: mp >= 500,
    pet_companion: petCount >= 1 || Boolean(s.activePetId || rpgState.pet_id),
    clan_pioneer: Boolean(s.clanId),
    eternal_vow: Boolean(rpgState.married_to),
    arcade_champion: mp >= 2000 || arcadeWins >= 25,
    naura_biggest_fan: voteStreak >= 30 || dailyStreak >= 30,
  };
}

/**
 * Pengecekan otomatis 32 achievement SSOT secara non-blocking.
 * Hadiah sekali-dapat dicairkan atomik saat achievement pertama kali terbuka.
 *
 * @param {string} userId
 * @param {object} [options]
 * @param {boolean} [options.grantRewards=true]
 * @returns {Promise<string[]>} Daftar ID achievement baru yang berhasil dibuka
 */
async function checkAndUnlock(userId, { grantRewards = true } = {}) {
  if (!userId) return [];

  try {
    const [survival, profile, petCount] = await Promise.all([
      cacheManager.getUserSurvival(userId),
      cacheManager.getUserProfile(userId),
      safeCountPets(userId),
    ]);
    if (!survival && !profile) return [];

    const [userAch] = await UserAchievement.findOrCreate({
      where: { userId },
    });

    const unlocked = Array.isArray(userAch.unlockedAchievements)
      ? [...userAch.unlockedAchievements]
      : [];
    const results = evaluateAll(survival, profile, petCount);
    const newlyUnlocked = [];

    for (const ach of achievementsPool) {
      if (results[ach.id] && !unlocked.includes(ach.id)) {
        unlocked.push(ach.id);
        newlyUnlocked.push(ach.id);
      }
    }

    if (newlyUnlocked.length > 0) {
      userAch.unlockedAchievements = unlocked;
      if (!userAch.activeTitle) {
        userAch.activeTitle = newlyUnlocked[0];
      }
      userAch.changed?.("unlockedAchievements", true);
      await userAch.save({ fields: ["unlockedAchievements", "activeTitle"] });

      if (grantRewards) {
        for (const id of newlyUnlocked) {
          const ach = achievementsPool.getById(id);
          if (ach) {
            await grantAchievementRewards(userId, ach);
          }
        }
      }

      logger.info(
        `[AchievementTracker] User ${userId} membuka ${newlyUnlocked.length} achievement baru: ${newlyUnlocked.join(", ")}`,
      );
    }

    return newlyUnlocked;
  } catch (error) {
    logger.error("[AchievementTracker Error]:", error?.message || error);
    return [];
  }
}

module.exports = {
  checkAndUnlock,
  evaluateAll,
};
