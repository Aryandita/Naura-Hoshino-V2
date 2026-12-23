"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const achievementTracker = require("./achievementTracker");
const achievementsPool = require("../data/achievementsData");
const { AchievementEngine } = require("../engines/achievementEngine");
const cacheManager = require("../../managers/cacheManager");
const UserAchievement = require("../../models/UserAchievement");

test("achievementsData SSOT memiliki 32 achievement (4 kategori x 8) dengan hadiah valid", () => {
  assert.equal(achievementsPool.length, 32);
  assert.equal(achievementsPool.CATEGORIES.length, 4);
  for (const cat of achievementsPool.CATEGORIES) {
    assert.equal(
      achievementsPool.getByCategory(cat.id).length,
      8,
      `Kategori ${cat.id} wajib memiliki 8 achievement`,
    );
  }
  assert.equal(AchievementEngine.getDefinitions().length, 32);
  for (const ach of achievementsPool) {
    assert.ok(ach.id && ach.title && ach.description);
    assert.ok(ach.rewardLabel && ach.rewardLabel.length > 0);
    assert.ok(["bronze", "silver", "gold", "mythic"].includes(ach.tier));
  }
});

test("achievementTracker - checkAndUnlock mendeteksi 4 kategori, idempotent, dan mencairkan hadiah atomik", async (t) => {
  const originalGetUserSurvival = cacheManager.getUserSurvival;
  const originalGetUserProfile = cacheManager.getUserProfile;
  const originalIncSurvival = cacheManager.incrementUserSurvival;
  const originalIncProfile = cacheManager.incrementUserProfile;
  const originalFindOrCreate = UserAchievement.findOrCreate;

  const grantedSurvival = [];
  const grantedProfile = [];

  t.after(() => {
    cacheManager.getUserSurvival = originalGetUserSurvival;
    cacheManager.getUserProfile = originalGetUserProfile;
    cacheManager.incrementUserSurvival = originalIncSurvival;
    cacheManager.incrementUserProfile = originalIncProfile;
    UserAchievement.findOrCreate = originalFindOrCreate;
  });

  const mockSurvival = {
    survival_level: 25,
    inGameDay: 35,
    hunger: 90,
    thirst: 90,
    propertyId: "rumah",
    vehicle: "motor",
    strength: 55,
    intelligence: 20,
    agility: 15,
    luck: 10,
    sukamajuCoins: 12000,
    scholarshipVouchers: 10,
    adishaDiamonds: 1,
    clanId: 7,
    rpg_state: {
      difficulty: "Sulit",
      dungeon_max_floor: 50,
      married_to: "damar",
    },
  };

  const mockProfile = {
    pratamaDollars: 30000,
    economy_bank: 2000,
    medaliPermainan: 600,
    weapon_level: 5,
    dailyStreak: 7,
  };

  const mockUserAch = {
    unlockedAchievements: [],
    activeTitle: null,
    changed: () => {},
    save: async () => {},
  };

  cacheManager.getUserSurvival = async () => ({ ...mockSurvival });
  cacheManager.getUserProfile = async () => ({ ...mockProfile });
  cacheManager.incrementUserSurvival = async (uid, payload, opts) => {
    grantedSurvival.push({ uid, payload, opts });
    return { ok: true };
  };
  cacheManager.incrementUserProfile = async (uid, payload) => {
    grantedProfile.push({ uid, payload });
    return { ok: true };
  };
  UserAchievement.findOrCreate = async () => [mockUserAch, false];

  const unlocked = await achievementTracker.checkAndUnlock("user123");

  assert.ok(unlocked.includes("veteran_adisha"));
  assert.ok(unlocked.includes("well_fed_prima"));
  assert.ok(unlocked.includes("month_explorer"));
  assert.ok(unlocked.includes("iron_will_hardcore"));
  assert.ok(unlocked.includes("mansion_lord"));
  assert.ok(unlocked.includes("adisha_legend"));
  assert.ok(unlocked.includes("blacksmith_master"));
  assert.ok(unlocked.includes("abyss_champion"));
  assert.ok(unlocked.includes("bank_investor"));
  assert.ok(unlocked.includes("pratama_magnate"));
  assert.ok(unlocked.includes("adisha_diamond_keeper"));
  assert.ok(unlocked.includes("arcade_collector"));
  assert.ok(unlocked.includes("daily_week_streak"));
  assert.ok(unlocked.includes("clan_pioneer"));
  assert.ok(unlocked.includes("eternal_vow"));
  assert.strictEqual(mockUserAch.activeTitle, unlocked[0]);
  assert.ok(grantedSurvival.length > 0);
  assert.ok(grantedSurvival.every((call) => call.opts?.silent === true));
  assert.ok(grantedProfile.length > 0);

  // Idempotent: dijalankan ulang tidak menggandakan achievement atau hadiah
  const prevSurvivalCalls = grantedSurvival.length;
  const secondRun = await achievementTracker.checkAndUnlock("user123");
  assert.strictEqual(secondRun.length, 0);
  assert.strictEqual(grantedSurvival.length, prevSurvivalCalls);
});
