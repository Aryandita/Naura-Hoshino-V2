"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const ensembleRouter = require("../src/ai/aiEnsembleRouter");
const { AiEnsembleRouter, TASK_TYPES } = ensembleRouter;
const env = require("../src/config/env");
const languageManager = require("../src/managers/languageManager");
const redisManager = require("../src/managers/redisManager");
const cacheManager = require("../src/managers/cacheManager");

test("Free user: OpenRouter primary success tidak mengonsumsi kuota fallback", async () => {
  const router = new AiEnsembleRouter();
  router.isProviderConfigured = (p) =>
    p === "openrouter" || p === "gemini" || p === "groq";

  router._callOpenRouter = async () => ({
    text: "Jawaban sukses dari OpenRouter Primary!",
    provider: "openrouter",
    model: "openrouter/free",
  });

  const userId = "free_primary_ok_001";
  const res = await router.generate({
    taskType: TASK_TYPES.GENERAL_CHAT,
    prompt: "Halo Naura!",
    userId,
    userTier: "free",
    isPremium: false,
  });

  assert.equal(res.provider, "openrouter");
  assert.equal(res.text, "Jawaban sukses dari OpenRouter Primary!");
  const status = await router.checkFallbackQuota(userId);
  assert.equal(status.used, 0);
  assert.equal(status.remaining, status.limit);
  assert.equal(status.isUnlimited, false);
});

test("Free user: kegagalan OpenRouter + retry beberapa cloud fallback hanya menagih 1 unit per request", async () => {
  const origLimit = env.AI_FREE_FALLBACK_DAILY_LIMIT;
  env.AI_FREE_FALLBACK_DAILY_LIMIT = 5;

  const router = new AiEnsembleRouter();
  router.isProviderConfigured = (p) =>
    p === "openrouter" || p === "gemini" || p === "groq";

  let geminiCalled = 0;
  let groqCalled = 0;

  router._callOpenRouter = async () => {
    throw new Error("OpenRouter 429 rate limited");
  };
  router._callGemini = async () => {
    geminiCalled++;
    throw new Error("Gemini transient error");
  };
  router._callGroq = async () => {
    groqCalled++;
    return {
      text: "Berhasil lewat Groq fallback!",
      provider: "groq",
      model: "llama-3.3-70b-versatile",
    };
  };

  try {
    const userId = "free_single_charge_001";
    const res = await router.generate({
      taskType: TASK_TYPES.GENERAL_CHAT,
      prompt: "Tes multi-fallback",
      userId,
      userTier: "free",
      isPremium: false,
    });

    assert.equal(geminiCalled, 1);
    assert.equal(groqCalled, 1);
    assert.equal(res.provider, "groq");
    assert.equal(res.text, "Berhasil lewat Groq fallback!");

    const status = await router.checkFallbackQuota(userId);
    assert.equal(status.used, 1, "Satu request hanya menagih tepat 1 unit");
    assert.equal(status.remaining, 4);
  } finally {
    env.AI_FREE_FALLBACK_DAILY_LIMIT = origLimit;
  }
});

test("Free user: burst paralel membatasi tepat sesuai AI_FREE_FALLBACK_DAILY_LIMIT dan sisanya mendapat pesan i18n terlokalisasi", async () => {
  const origLimit = env.AI_FREE_FALLBACK_DAILY_LIMIT;
  env.AI_FREE_FALLBACK_DAILY_LIMIT = 4;

  const router = new AiEnsembleRouter();
  router.isProviderConfigured = (p) =>
    p === "openrouter" || p === "gemini" || p === "groq";

  let cloudFallbackInvocations = 0;
  router._callOpenRouter = async () => {
    throw new Error("OpenRouter HTTP 429");
  };
  router._callGemini = async () => {
    cloudFallbackInvocations++;
    return {
      text: "OK dari Gemini Fallback",
      provider: "gemini",
      model: "gemini-2.5-flash",
    };
  };

  try {
    const userId = "free_burst_001";
    const requests = Array.from({ length: 8 }, (_, idx) =>
      router.generate({
        taskType: TASK_TYPES.GENERAL_CHAT,
        prompt: `Burst #${idx}`,
        userId,
        userTier: "free",
        isPremium: false,
        lang: "en",
      }),
    );

    const results = await Promise.all(requests);
    const succeeded = results.filter((r) => r.provider === "gemini");
    const exhausted = results.filter((r) => r.fallbackQuotaExhausted === true);

    assert.equal(succeeded.length, 4);
    assert.equal(cloudFallbackInvocations, 4);
    assert.equal(exhausted.length, 4);

    const expectedEn = languageManager.translateSync(
      "en",
      "ai.fallbackQuotaExhausted",
      { limit: 4 },
    );
    for (const item of exhausted) {
      assert.equal(item.provider, "system");
      assert.equal(item.model, null);
      assert.equal(item.isPremiumRestricted, false);
      assert.equal(item.text, expectedEn);
      assert.notEqual(item.text, "ai.fallbackQuotaExhausted");
    }

    const quotaAfter = await router.checkFallbackQuota(userId);
    assert.equal(quotaAfter.allowed, false);
    assert.equal(quotaAfter.used, 4);
    assert.equal(quotaAfter.remaining, 0);
  } finally {
    env.AI_FREE_FALLBACK_DAILY_LIMIT = origLimit;
  }
});

test("Free user: atomik reservasi via Redis increment melakukan rollback/clamp saat melewati batas", async () => {
  const origLimit = env.AI_FREE_FALLBACK_DAILY_LIMIT;
  const origIsReady = Object.getOwnPropertyDescriptor(redisManager, "isReady");
  const origIncrement = redisManager.increment;
  const origGetCache = redisManager.getCache;
  const origSetCache = redisManager.setCache;
  const origClient = redisManager.client;

  env.AI_FREE_FALLBACK_DAILY_LIMIT = 3;
  const store = new Map();

  Object.defineProperty(redisManager, "isReady", {
    configurable: true,
    get: () => true,
  });
  redisManager.increment = async (key) => {
    const next = (store.get(key) || 0) + 1;
    store.set(key, next);
    return next;
  };
  redisManager.client = {
    ...(origClient || {}),
    decr: async (key) => {
      const next = Math.max(0, (store.get(key) || 0) - 1);
      store.set(key, next);
      return next;
    },
  };
  redisManager.getCache = async (key) =>
    store.has(key) ? String(store.get(key)) : null;
  redisManager.setCache = async (key, val) => {
    store.set(key, Number(val));
    return "OK";
  };

  try {
    const router = new AiEnsembleRouter();
    const userId = "free_redis_atomic_001";
    const reservations = await Promise.all(
      Array.from({ length: 6 }, () =>
        router.checkAndReserveFallbackQuota(userId),
      ),
    );

    const allowedCount = reservations.filter((r) => r.allowed).length;
    const deniedCount = reservations.filter((r) => !r.allowed).length;
    assert.equal(allowedCount, 3);
    assert.equal(deniedCount, 3);

    const check = await router.checkFallbackQuota(userId);
    assert.equal(check.used, 3);
    assert.equal(check.remaining, 0);
    assert.equal(check.allowed, false);
  } finally {
    env.AI_FREE_FALLBACK_DAILY_LIMIT = origLimit;
    if (origIsReady)
      Object.defineProperty(redisManager, "isReady", origIsReady);
    else delete redisManager.isReady;
    redisManager.increment = origIncrement;
    redisManager.getCache = origGetCache;
    redisManager.setCache = origSetCache;
    redisManager.client = origClient;
  }
});

test("Free user: saat kuota fallback cloud habis, Ollama offline fallback tetap diizinkan jika tersedia", async () => {
  const origLimit = env.AI_FREE_FALLBACK_DAILY_LIMIT;
  env.AI_FREE_FALLBACK_DAILY_LIMIT = 1;

  const router = new AiEnsembleRouter();
  router.isProviderConfigured = () => true;
  router._callOpenRouter = async () => {
    throw new Error("OpenRouter down");
  };
  router._callGemini = async () => ({
    text: "Gemini fallback",
    provider: "gemini",
    model: "gemini-2.5-flash",
  });
  router._callOllama = async () => ({
    text: "Ollama offline penyelamat!",
    provider: "ollama",
    model: "llama3.1",
  });

  try {
    const userId = "free_ollama_ok_001";
    const first = await router.generate({
      taskType: TASK_TYPES.GENERAL_CHAT,
      prompt: "Request 1",
      userId,
      userTier: "free",
    });
    assert.equal(first.provider, "gemini");

    const second = await router.generate({
      taskType: TASK_TYPES.GENERAL_CHAT,
      prompt: "Request 2",
      userId,
      userTier: "free",
    });
    assert.equal(second.provider, "ollama");
    assert.equal(second.text, "Ollama offline penyelamat!");
  } finally {
    env.AI_FREE_FALLBACK_DAILY_LIMIT = origLimit;
  }
});

test("VIP, Premium, dan Owner selalu bebas kuota fallback (unlimited)", async () => {
  const origLimit = env.AI_FREE_FALLBACK_DAILY_LIMIT;
  const origOwners = env.OWNER_IDS;
  const origGetProfile = cacheManager.getUserProfile;
  env.AI_FREE_FALLBACK_DAILY_LIMIT = 2;
  env.OWNER_IDS = ["owner_unlimited_999"];

  cacheManager.getUserProfile = async (uid) => {
    if (uid === "vip_tier1_user") {
      return {
        userId: uid,
        isPremium: true,
        premiumUntil: new Date(Date.now() + 86400000),
        premium_tier: "tier1",
      };
    }
    return null;
  };

  try {
    const router = new AiEnsembleRouter();
    router.isProviderConfigured = (p) => p === "openrouter" || p === "gemini";
    router._callOpenRouter = async () => {
      throw new Error("OpenRouter busy");
    };
    router._callGemini = async () => ({
      text: "VIP/Owner fallback OK",
      provider: "gemini",
      model: "gemini-2.5-flash",
    });

    for (let i = 0; i < 5; i++) {
      const vipRes = await router.generate({
        taskType: TASK_TYPES.GENERAL_CHAT,
        prompt: `VIP ${i}`,
        userId: "vip_tier1_user",
        userTier: "tier1",
      });
      assert.equal(vipRes.provider, "gemini");
      assert.notEqual(vipRes.fallbackQuotaExhausted, true);

      const ownerRes = await router.generate({
        taskType: TASK_TYPES.GENERAL_CHAT,
        prompt: `Owner ${i}`,
        userId: "owner_unlimited_999",
        isPremium: false,
      });
      assert.equal(ownerRes.provider, "gemini");
      assert.notEqual(ownerRes.fallbackQuotaExhausted, true);
    }

    const vipStatus = await router.checkFallbackQuota("vip_tier1_user");
    assert.equal(vipStatus.isUnlimited, true);
    assert.equal(vipStatus.remaining, Infinity);

    const ownerStatus = await router.checkFallbackQuota("owner_unlimited_999");
    assert.equal(ownerStatus.isUnlimited, true);
    assert.equal(ownerStatus.remaining, Infinity);
  } finally {
    env.AI_FREE_FALLBACK_DAILY_LIMIT = origLimit;
    env.OWNER_IDS = origOwners;
    cacheManager.getUserProfile = origGetProfile;
  }
});

test("System/background calls tanpa userId melewati pelacakan kuota fallback per-user", async () => {
  const router = new AiEnsembleRouter();
  router.isProviderConfigured = (p) => p === "openrouter" || p === "gemini";
  router._callOpenRouter = async () => {
    throw new Error("OpenRouter 503");
  };
  router._callGemini = async () => ({
    text: "System fallback OK",
    provider: "gemini",
    model: "gemini-2.5-flash",
  });

  const res = await router.generate({
    taskType: TASK_TYPES.GENERAL_CHAT,
    prompt: "Narasi world event",
  });
  assert.equal(res.provider, "gemini");
  assert.equal(res.text, "System fallback OK");
});

test("aiManager.chatCompanion meneruskan userId/tier dan mengembalikan pesan kuota habis dengan benar", async () => {
  const aiManager = require("../src/managers/aiManager");
  const origGenerate = ensembleRouter.generate;
  const origGetProfile = cacheManager.getUserProfile;
  const origGetSurvival = cacheManager.getUserSurvival;

  let capturedOpts = null;
  cacheManager.getUserProfile = async () => ({
    userId: "companion_free_01",
    isPremium: false,
    language: "en",
  });
  cacheManager.getUserSurvival = async () => null;

  ensembleRouter.generate = async (opts) => {
    capturedOpts = opts;
    return {
      text: languageManager.translateSync("en", "ai.fallbackQuotaExhausted", {
        limit: 10,
      }),
      provider: "system",
      model: null,
      fallbackQuotaExhausted: true,
      isPremiumRestricted: false,
    };
  };

  try {
    const out = await aiManager.chatCompanion({
      prompt: "Hai Naura!",
      userId: "companion_free_01",
      username: "Tester",
      isOwner: false,
      isPremium: false,
    });

    assert.equal(capturedOpts.userId, "companion_free_01");
    assert.equal(capturedOpts.userTier, "free");
    assert.equal(capturedOpts.isPremium, false);
    assert.equal(capturedOpts.lang, "en");
    assert.equal(out.source, "system");
    assert.equal(out.username, "Tester");
    assert.equal(out.fallbackQuotaExhausted, true);
    assert.ok(out.reply.includes("10x/day"));
  } finally {
    ensembleRouter.generate = origGenerate;
    cacheManager.getUserProfile = origGetProfile;
    cacheManager.getUserSurvival = origGetSurvival;
  }
});

test("Expired premium user dengan sisa premium_tier tetap masuk tier free dan kena kuota fallback harian", async () => {
  const origLimit = env.AI_FREE_FALLBACK_DAILY_LIMIT;
  const origGetProfile = cacheManager.getUserProfile;
  env.AI_FREE_FALLBACK_DAILY_LIMIT = 1;

  cacheManager.getUserProfile = async (uid) => ({
    userId: uid,
    isPremium: false,
    premiumUntil: new Date(Date.now() - 86400000),
    premium_tier: "tier1",
  });

  try {
    const router = new AiEnsembleRouter();
    router.isProviderConfigured = (p) => p === "openrouter" || p === "gemini";
    router._callOpenRouter = async () => {
      throw new Error("OpenRouter down");
    };
    router._callGemini = async () => ({
      text: "Gemini fallback",
      provider: "gemini",
      model: "gemini-2.5-flash",
    });

    const userId = "expired_vip_001";
    const userQuota = await router.checkUserQuota(userId);
    assert.equal(userQuota.tier, "free");
    assert.equal(userQuota.isUnlimited, false);
    assert.equal(userQuota.limit, 25);

    const first = await router.generate({
      taskType: TASK_TYPES.GENERAL_CHAT,
      prompt: "Msg 1",
      userId,
    });
    assert.equal(first.provider, "gemini");

    const second = await router.generate({
      taskType: TASK_TYPES.GENERAL_CHAT,
      prompt: "Msg 2",
      userId,
    });
    assert.equal(second.fallbackQuotaExhausted, true);
    assert.equal(second.provider, "system");
  } finally {
    env.AI_FREE_FALLBACK_DAILY_LIMIT = origLimit;
    cacheManager.getUserProfile = origGetProfile;
  }
});

test("_callGemini menormalisasi history { role, content } ke format Gemini parts dan melewati entri malformed", async () => {
  const geminiClient = require("../src/ai/geminiClient");
  const origGenerate = geminiClient.generate;
  let capturedHistory = null;

  geminiClient.generate = async (opts) => {
    capturedHistory = opts.history;
    return "OK";
  };

  try {
    const router = new AiEnsembleRouter();
    const out = await router._callGemini({
      parts: [{ text: "Halo sekarang" }],
      history: [
        { role: "user", content: "Halo dulu" },
        { role: "assistant", content: "Hai balik!" },
        { role: "model", parts: [{ text: "Sudah parts" }] },
        null,
        { role: "user", content: "" },
        { content: "tanpa role" },
      ],
    });

    assert.equal(out.text, "OK");
    assert.deepEqual(capturedHistory, [
      { role: "user", parts: [{ text: "Halo dulu" }] },
      { role: "model", parts: [{ text: "Hai balik!" }] },
      { role: "model", parts: [{ text: "Sudah parts" }] },
    ]);
  } finally {
    geminiClient.generate = origGenerate;
  }
});

test("plugin/ai/subcommands/chat.js menyertakan client pada messageProxy untuk tool dispatch", async () => {
  const chatHandler = require("../plugin/ai/subcommands/chat");
  const AIMemory = require("../src/ai/aiMemory");
  const guildSettingsService = require("../src/managers/guildSettingsService");

  const origGenerate = ensembleRouter.generate;
  const origGetMemory = AIMemory.getMemoryContext;
  const origExtract = AIMemory.extractAndSave;
  const origGetGuildSetting = guildSettingsService.getGuildSetting;

  let capturedOpts = null;
  let editedPayload = null;
  const fakeClient = {
    user: { displayAvatarURL: () => "https://example.com/avatar.png" },
    musicManager: { poru: {} },
  };

  AIMemory.getMemoryContext = async () => "";
  AIMemory.extractAndSave = async () => {};
  guildSettingsService.getGuildSetting = async () => ({ settings: {} });
  ensembleRouter.generate = async (opts) => {
    capturedOpts = opts;
    return {
      text: "Musik siap diputar!",
      provider: "openrouter",
      model: "openrouter/free",
    };
  };

  const fakeInteraction = {
    guildId: "g1",
    guild: { id: "g1" },
    channel: { id: "c1" },
    member: { voice: { channelId: "v1" } },
    user: { id: "u_chat_proxy_1", username: "Tester", displayName: "Tester" },
    client: fakeClient,
    locale: "id",
    options: {
      getString: (name) => (name === "pesan" ? "Putar musik" : null),
      getAttachment: () => null,
    },
    editReply: async (payload) => {
      editedPayload = payload;
      return payload;
    },
  };

  try {
    await chatHandler(fakeInteraction, { isPremiumUser: false });
    assert.ok(capturedOpts.message);
    assert.equal(capturedOpts.message.client, fakeClient);
    assert.ok(editedPayload);
  } finally {
    ensembleRouter.generate = origGenerate;
    AIMemory.getMemoryContext = origGetMemory;
    AIMemory.extractAndSave = origExtract;
    guildSettingsService.getGuildSetting = origGetGuildSetting;
  }
});

test("_inMemoryFallbackQuota memangkas entri tanggal kedaluwarsa saat read/write", async () => {
  const origIsReady = Object.getOwnPropertyDescriptor(redisManager, "isReady");
  const origGetProfile = cacheManager.getUserProfile;
  Object.defineProperty(redisManager, "isReady", {
    configurable: true,
    get: () => false,
  });
  cacheManager.getUserProfile = async () => null;

  try {
    const router = new AiEnsembleRouter();
    const todayKey = new Date().toISOString().slice(0, 10);
    router._inMemoryFallbackQuota.set("ai_fallback_quota:old1:2020-01-01", 5);
    router._inMemoryFallbackQuota.set(
      `ai_fallback_quota:today1:${todayKey}`,
      2,
    );

    const check = await router.checkFallbackQuota("today1");
    assert.equal(check.used, 2);
    assert.equal(
      router._inMemoryFallbackQuota.has("ai_fallback_quota:old1:2020-01-01"),
      false,
    );
    assert.equal(
      router._inMemoryFallbackQuota.has(`ai_fallback_quota:today1:${todayKey}`),
      true,
    );
  } finally {
    if (origIsReady)
      Object.defineProperty(redisManager, "isReady", origIsReady);
    else delete redisManager.isReady;
    cacheManager.getUserProfile = origGetProfile;
  }
});
