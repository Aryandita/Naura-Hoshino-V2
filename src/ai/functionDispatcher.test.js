"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  tools,
  dispatchFunction,
  validateFunctionArgs,
} = require("./functionDispatcher");
const cacheManager = require("../managers/cacheManager");
const redisManager = require("../managers/redisManager");
const UserReminder = require("../models/UserReminder");

test("functionDispatcher - tools declaration schema", () => {
  assert.equal(tools.length, 15);
  const toolNames = tools.map((t) => t.name);

  assert.ok(toolNames.includes("check_balance"));
  assert.ok(toolNames.includes("get_user_info"));
  assert.ok(toolNames.includes("play_music"));
  assert.ok(toolNames.includes("get_inventory"));
  assert.ok(toolNames.includes("get_leaderboard"));
  assert.ok(toolNames.includes("get_server_stats"));
  assert.ok(toolNames.includes("create_reminder"));
  assert.ok(toolNames.includes("give_daily"));
  assert.ok(toolNames.includes("harvest_greenhouse"));
  assert.ok(toolNames.includes("check_omikuji"));
  assert.ok(toolNames.includes("check_stock_market"));
  assert.ok(toolNames.includes("appraise_loot_image"));
  assert.ok(toolNames.includes("get_survival_brief"));
  assert.ok(toolNames.includes("get_music_status"));
  assert.ok(toolNames.includes("summarize_recent_messages"));

  for (const tool of tools) {
    assert.equal(tool.parameters.type, "OBJECT");
    assert.ok(tool.description.length > 10);
  }
});

test("functionDispatcher - dispatch check_balance", async () => {
  const originalGetProfile = cacheManager.getUserProfile;
  const originalGetSurvival = cacheManager.getUserSurvival;

  cacheManager.getUserProfile = async () => ({
    pratamaDollars: 1500,
    economy_bank: 5000,
  });
  cacheManager.getUserSurvival = async () => ({
    sukamajuCoins: 250,
    scholarshipVouchers: 3,
  });

  const mockMsg = { author: { id: "test_user_1", username: "NauraTester" } };
  const res = await dispatchFunction("check_balance", {}, mockMsg);

  assert.equal(res.economyWallet, 1500);
  assert.equal(res.economyBank, 5000);
  assert.equal(res.totalCoins, 6500);
  assert.equal(res.sukamajuCoins, 250);
  assert.equal(res.scholarshipVouchers, 3);

  // Restore
  cacheManager.getUserProfile = originalGetProfile;
  cacheManager.getUserSurvival = originalGetSurvival;
});

test("functionDispatcher - dispatch get_user_info", async () => {
  const originalGetProfile = cacheManager.getUserProfile;
  const originalGetSurvival = cacheManager.getUserSurvival;

  cacheManager.getUserProfile = async () => ({
    leveling_level: 12,
    leveling_xp: 450,
    reputation: 99,
    characterClass: "Mage",
    isPremium: true,
    premiumUntil: new Date(Date.now() + 86400000),
    language: "id",
  });
  cacheManager.getUserSurvival = async () => ({
    survival_level: 5,
    survival_xp: 120,
  });

  const mockMsg = { author: { id: "test_user_2", username: "MagePlayer" } };
  const res = await dispatchFunction("get_user_info", {}, mockMsg);

  assert.equal(res.username, "MagePlayer");
  assert.equal(res.chatLevel, 12);
  assert.equal(res.survivalLevel, 5);
  assert.equal(res.isPremium, true);
  assert.equal(res.characterClass, "Mage");

  cacheManager.getUserProfile = originalGetProfile;
  cacheManager.getUserSurvival = originalGetSurvival;
});

test("functionDispatcher - dispatch get_inventory", async () => {
  const originalGetProfile = cacheManager.getUserProfile;

  cacheManager.getUserProfile = async () => ({
    inventory: [
      { id: "wood", name: "Kayu Oak", amount: 15 },
      { id: "iron_ore", name: "Bijih Besi", amount: 5 },
    ],
  });

  const mockMsg = { author: { id: "test_user_inv", username: "Lumberjack" } };
  const res = await dispatchFunction("get_inventory", {}, mockMsg);

  assert.equal(res.totalItemTypes, 2);
  assert.equal(res.items[0].name, "Kayu Oak");
  assert.equal(res.items[0].amount, 15);
  assert.equal(res.isEmpty, false);

  cacheManager.getUserProfile = originalGetProfile;
});

test("functionDispatcher - dispatch get_server_stats", async () => {
  const mockMsg = {
    author: { id: "user_srv", username: "GuildOwner" },
    guild: {
      name: "Naura Sanctuary",
      memberCount: 250,
      channels: { cache: { size: 15 } },
      roles: { cache: { size: 8 } },
      premiumTier: 2,
      premiumSubscriptionCount: 7,
    },
  };

  const res = await dispatchFunction("get_server_stats", {}, mockMsg);
  assert.equal(res.serverName, "Naura Sanctuary");
  assert.equal(res.memberCount, 250);
  assert.equal(res.channelsCount, 15);
  assert.equal(res.boostTier, 2);
});

test("functionDispatcher - dispatch create_reminder", async () => {
  const originalCreate = UserReminder.create;
  let savedData = null;
  UserReminder.create = async (data) => {
    savedData = data;
    return data;
  };

  const mockMsg = {
    author: { id: "user_remind", username: "BusyUser" },
    channel: { id: "channel_123" },
  };

  const res = await dispatchFunction(
    "create_reminder",
    { duration: "30m", message: "Kerjakan PR Matematika" },
    mockMsg,
  );

  assert.equal(res.status, "success");
  assert.ok(savedData);
  assert.equal(savedData.message, "Kerjakan PR Matematika");
  assert.equal(savedData.userId, "user_remind");

  UserReminder.create = originalCreate;
});

test("functionDispatcher - dispatch give_daily", async () => {
  const originalIncrement = cacheManager.incrementUserSurvival;
  const originalGetProfile = cacheManager.getUserProfile;
  const originalGetCache = redisManager.getCache;
  const originalSetCache = redisManager.setCache;

  const increments = [];
  cacheManager.incrementUserSurvival = async (userId, field, amount) => {
    increments.push({ field, amount });
    return true;
  };
  cacheManager.getUserProfile = async () => ({ isPremium: false });
  redisManager.getCache = async () => null; // No cooldown
  redisManager.setCache = async () => true;

  const mockMsg = { author: { id: "user_daily", username: "DailyHunter" } };
  const res = await dispatchFunction("give_daily", {}, mockMsg);

  assert.equal(res.status, "success");
  assert.equal(res.rewardFragments, 200);
  assert.equal(res.rewardXp, 50);
  assert.equal(increments.length, 2);

  // Restore
  cacheManager.incrementUserSurvival = originalIncrement;
  cacheManager.getUserProfile = originalGetProfile;
  redisManager.getCache = originalGetCache;
  redisManager.setCache = originalSetCache;
});

test("functionDispatcher - strict JSON schema validation", () => {
  const missingRequired = validateFunctionArgs("create_reminder", {});
  assert.equal(missingRequired.valid, false);
  assert.ok(missingRequired.error.includes("Parameter wajib"));

  const validArgs = validateFunctionArgs("create_reminder", {
    duration: "10m",
    message: "Meeting tim",
  });
  assert.equal(validArgs.valid, true);
  assert.equal(validArgs.sanitizedArgs.duration, "10m");

  const invalidFunc = validateFunctionArgs("invalid_function_call", {});
  assert.equal(invalidFunc.valid, false);
});

test("functionDispatcher - dispatch copilot tools (survival brief, music status, recent messages)", async () => {
  const originalGetSurvival = cacheManager.getUserSurvival;
  cacheManager.getUserSurvival = async () => ({
    hp: 25,
    hunger: 80,
    thirst: 75,
    stamina: 60,
    survival_level: 9,
    survival_xp: 420,
    sukamajuCoins: 3000,
    scholarshipVouchers: 2,
    adishaDiamonds: 1,
    currentLocation: "kota",
  });

  try {
    const survivalRes = await dispatchFunction(
      "get_survival_brief",
      {},
      { author: { id: "u-surv-brief", username: "Explorer" } },
    );
    assert.equal(survivalRes.status, "success");
    assert.equal(survivalRes.survivalLevel, 9);
    assert.equal(survivalRes.currencies.sukamajuCoins, 3000);
    assert.match(survivalRes.recommendation, /HP kritis/);

    const musicRes = await dispatchFunction(
      "get_music_status",
      {},
      {
        author: { id: "u-music", username: "Listener" },
        guild: { id: "g-music" },
        client: {
          musicManager: {
            poru: {
              players: new Map([
                [
                  "g-music",
                  {
                    isPlaying: true,
                    isPaused: false,
                    is247: true,
                    voiceChannel: "vc-1",
                    currentTrack: {
                      info: {
                        title: "Diri",
                        author: "Tulus",
                        uri: "https://example.com",
                      },
                    },
                    queue: [{}, {}],
                  },
                ],
              ]),
            },
          },
        },
      },
    );
    assert.equal(musicRes.status, "active");
    assert.equal(musicRes.isPlaying, true);
    assert.equal(musicRes.is247, true);
    assert.equal(musicRes.currentTrack.title, "Diri");
    assert.equal(musicRes.queueLength, 2);

    const fetchedMessages = new Map([
      [
        "1",
        {
          content: "Halo semua!",
          createdTimestamp: 100,
          author: { bot: false, username: "A" },
        },
      ],
      [
        "2",
        {
          content: "Bot ping reply",
          createdTimestamp: 150,
          author: { bot: true, username: "Naura" },
        },
      ],
      [
        "3",
        {
          content: "Ayo main dungeon jam 8!",
          createdTimestamp: 200,
          author: { bot: false, username: "B" },
        },
      ],
    ]);
    const summaryRes = await dispatchFunction(
      "summarize_recent_messages",
      { limit: 15 },
      {
        author: { id: "u-sum", username: "Reader" },
        channel: { messages: { fetch: async () => fetchedMessages } },
      },
    );
    assert.equal(summaryRes.status, "success");
    assert.equal(summaryRes.messageCount, 2);
    assert.equal(summaryRes.transcript[0].author, "A");
    assert.equal(summaryRes.transcript[1].author, "B");
  } finally {
    cacheManager.getUserSurvival = originalGetSurvival;
  }
});
