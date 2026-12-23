"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const ensembleRouter = require("./aiEnsembleRouter");
const { AiEnsembleRouter, CircuitBreaker } = ensembleRouter;
const env = require("../config/env");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function slowOnSignal(signal) {
  return new Promise((resolve, reject) => {
    if (!signal) return;
    if (signal.aborted) {
      reject(signal.reason || new Error("aborted"));
      return;
    }
    signal.addEventListener(
      "abort",
      () => reject(signal.reason || new Error("aborted")),
      { once: true },
    );
  });
}

test("Wave4A konstanta timeout dan deadline default", () => {
  assert.equal(ensembleRouter.PROVIDER_TIMEOUT_MS.gemini, 15000);
  assert.equal(ensembleRouter.PROVIDER_TIMEOUT_MS.groq, 12000);
  assert.equal(ensembleRouter.PROVIDER_TIMEOUT_MS.openrouter, 12000);
  assert.equal(ensembleRouter.PROVIDER_TIMEOUT_MS.ollama, 4000);
  assert.equal(ensembleRouter.DEFAULT_CASCADE_DEADLINE_MS, 30000);
});

test("Wave4A timeout provider lambat cascade ke provider berikutnya", async () => {
  const router = new AiEnsembleRouter();
  router.isProviderConfigured = (p) => p === "openrouter" || p === "gemini";
  router._callOpenRouter = async ({ signal }) => {
    await slowOnSignal(signal);
    return { text: "tidak tercapai", provider: "openrouter", model: "mock" };
  };
  router._callGemini = async () => ({
    text: "dari gemini",
    provider: "gemini",
    model: "gemini-2.5-flash",
  });

  const started = Date.now();
  const res = await router.generate({
    taskType: ensembleRouter.TASK_TYPES.TACTICAL_REASONING,
    prompt: "halo",
    userTier: "vip",
    deadlineMs: 5000,
    config: { providerTimeoutMs: 30 },
  });

  assert.equal(res.provider, "gemini");
  assert.equal(res.text, "dari gemini");
  assert.ok(Date.now() - started < 2000, "cascade tidak boleh menggantung");
  assert.ok(router.breakers.openrouter.failureCount >= 1);
});

test("Wave4A Groq asli timeout lewat signal fetch", async () => {
  const router = new AiEnsembleRouter();
  const originalFetch = global.fetch;
  const originalKey = env.GROQ_API_KEY;
  let fetchCalls = 0;
  env.GROQ_API_KEY = "test-key";
  global.fetch = async (url, options) => {
    fetchCalls++;
    assert.ok(options.signal instanceof AbortSignal);
    await slowOnSignal(options.signal);
    return { ok: true, json: async () => ({}) };
  };
  try {
    await assert.rejects(
      router._callGroq({
        prompt: "halo",
        parts: [{ text: "halo" }],
        history: [],
        systemInstruction: "sys",
        config: { providerTimeoutMs: 30 },
        signal: AbortSignal.timeout(5000),
      }),
      /Groq timeout/,
    );
    assert.equal(fetchCalls, 1);
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete env.GROQ_API_KEY;
    else env.GROQ_API_KEY = originalKey;
  }
});

test("Wave4A deadline cascade tidak memulai provider berikutnya", async () => {
  const router = new AiEnsembleRouter();
  let geminiCalls = 0;
  router.isProviderConfigured = (p) => p === "openrouter" || p === "gemini";
  router._callOpenRouter = async () => {
    await sleep(80);
    throw new Error("openrouter down");
  };
  router._callGemini = async () => {
    geminiCalls++;
    return { text: "dari gemini", provider: "gemini", model: "mock" };
  };

  const res = await router.generate({
    taskType: ensembleRouter.TASK_TYPES.TACTICAL_REASONING,
    prompt: "halo",
    userTier: "vip",
    deadlineMs: 40,
    config: { providerTimeoutMs: 1000 },
  });

  assert.equal(geminiCalls, 0);
  assert.equal(res.provider, "fallback");
});

test("Wave4A deadlineAt lampau tidak memanggil provider mana pun", async () => {
  const router = new AiEnsembleRouter();
  let calls = 0;
  router.isProviderConfigured = () => true;
  router._callGemini = async () => {
    calls++;
    return { text: "x", provider: "gemini", model: "mock" };
  };
  router._callGroq = async () => {
    calls++;
    return { text: "x", provider: "groq", model: "mock" };
  };

  const res = await router.generate({
    taskType: ensembleRouter.TASK_TYPES.GENERAL_CHAT,
    prompt: "halo",
    userTier: "vip",
    deadlineAt: Date.now() - 1,
  });

  assert.equal(calls, 0);
  assert.equal(res.provider, "fallback");
});

test("Wave4A circuit breaker single-probe unit", async () => {
  const breaker = new CircuitBreaker("test-single-probe", {
    failureThreshold: 1,
    cooldownMs: 30,
  });

  breaker.recordFailure(new Error("boom"));
  assert.equal(breaker.state, "OPEN");
  assert.equal(breaker.isAvailable(), false);

  await sleep(45);
  assert.equal(breaker.isAvailable(), true);
  assert.equal(breaker.state, "HALF_OPEN");
  assert.equal(breaker.tryAcquireProbe(), true);
  assert.equal(breaker.tryAcquireProbe(), false);
  assert.equal(breaker.isAvailable(), false);

  breaker.recordFailure(new Error("boom lagi"));
  assert.equal(breaker.state, "OPEN");
  assert.equal(breaker.probeInFlight, false);

  await sleep(45);
  assert.equal(breaker.isAvailable(), true);
  assert.equal(breaker.tryAcquireProbe(), true);
  breaker.recordSuccess(12);
  assert.equal(breaker.state, "CLOSED");
  assert.equal(breaker.probeInFlight, false);
  assert.equal(breaker.successCount, 1);
});

test("Wave4A single-probe router melewati provider saat probe sibuk", async () => {
  const router = new AiEnsembleRouter();
  const breaker = router.breakers.groq;
  breaker.state = "HALF_OPEN";
  breaker.probeInFlight = true;

  let groqCalls = 0;
  router.isProviderConfigured = (p) => p === "groq" || p === "gemini";
  router._callGroq = async () => {
    groqCalls++;
    return { text: "dari groq", provider: "groq", model: "mock" };
  };
  router._callGemini = async () => ({
    text: "dari gemini",
    provider: "gemini",
    model: "mock",
  });

  const first = await router.generate({
    taskType: ensembleRouter.TASK_TYPES.TACTICAL_REASONING,
    prompt: "halo",
    userTier: "vip",
    deadlineMs: 5000,
  });
  assert.equal(first.provider, "gemini");
  assert.equal(groqCalls, 0);

  breaker.probeInFlight = false;
  const second = await router.generate({
    taskType: ensembleRouter.TASK_TYPES.TACTICAL_REASONING,
    prompt: "halo",
    userTier: "vip",
    deadlineMs: 5000,
  });
  assert.equal(second.provider, "groq");
  assert.equal(groqCalls, 1);
  assert.equal(breaker.state, "CLOSED");
});

test("Wave4A kuota konsumsi memakai increment atomik", async () => {
  const redisId = require.resolve("../managers/redisManager");
  const originalEntry = require.cache[redisId];
  let counter = 0;
  require.cache[redisId] = {
    id: redisId,
    filename: redisId,
    loaded: true,
    exports: {
      isReady: true,
      increment: async () => {
        counter += 1;
        return counter;
      },
    },
  };

  const router = new AiEnsembleRouter();
  router.checkUserQuota = async () => ({
    allowed: true,
    isUnlimited: false,
    used: 0,
    limit: 2,
    remaining: 2,
    tier: "free",
  });

  try {
    const first = await router.consumeUserQuota("user-wave4a");
    const second = await router.consumeUserQuota("user-wave4a");
    const third = await router.consumeUserQuota("user-wave4a");
    assert.equal(first.allowed, true);
    assert.equal(first.used, 1);
    assert.equal(second.allowed, true);
    assert.equal(second.used, 2);
    assert.equal(third.allowed, false);
    assert.equal(third.used, 3);
    assert.equal(counter, 3);
  } finally {
    if (originalEntry) require.cache[redisId] = originalEntry;
    else delete require.cache[redisId];
  }
});

test("Wave4A router meneruskan systemInstruction sebagai config SDK", async () => {
  const geminiClient = require("./geminiClient");
  const originalGenerate = geminiClient.generate;
  let captured = null;
  geminiClient.generate = async (args) => {
    captured = args;
    return "ok";
  };

  const router = new AiEnsembleRouter();
  const signal = AbortSignal.timeout(1000);
  try {
    const out = await router._callGemini({
      parts: [{ text: "isi user" }],
      history: [],
      systemInstruction: "INSTRUKSI SISTEM",
      config: { temperature: 0.2 },
      signal,
    });
    assert.equal(out.text, "ok");
    assert.deepEqual(captured.parts, [{ text: "isi user" }]);
    assert.equal(captured.config.systemInstruction, "INSTRUKSI SISTEM");
    assert.equal(captured.config.abortSignal, signal);
    assert.ok(!JSON.stringify(captured.parts).includes("INSTRUKSI SISTEM"));
  } finally {
    geminiClient.generate = originalGenerate;
  }
});

test("Wave4A geminiClient systemInstruction dan timeout via require.cache", async () => {
  const fakeState = { behavior: "ok", captured: null };
  class FakeGoogleGenAI {
    constructor() {
      this.models = {
        generateContent: async (args) => {
          fakeState.captured = args;
          if (fakeState.behavior === "slow") {
            await slowOnSignal(args.config && args.config.abortSignal);
          }
          return { text: "jawaban gemini" };
        },
      };
    }
  }

  const genaiId = require.resolve("@google/genai");
  const geminiId = require.resolve("./geminiClient");
  const originalGenai = require.cache[genaiId];
  const originalGemini = require.cache[geminiId];
  const originalGeminiKey = env.GEMINI_API;
  const originalGroqKey = env.GROQ_API_KEY;

  env.GEMINI_API = "fake-key";
  env.GROQ_API_KEY = "";
  require.cache[genaiId] = {
    id: genaiId,
    filename: genaiId,
    loaded: true,
    exports: { GoogleGenAI: FakeGoogleGenAI },
  };
  delete require.cache[geminiId];
  const client = require("./geminiClient");

  try {
    const text = await client.generate({
      parts: [{ text: "isi user" }],
      systemInstruction: "INSTRUKSI SISTEM",
      timeoutMs: 1000,
    });
    assert.equal(text, "jawaban gemini");
    assert.equal(
      fakeState.captured.config.systemInstruction,
      "INSTRUKSI SISTEM",
    );
    assert.ok(fakeState.captured.config.abortSignal instanceof AbortSignal);
    assert.deepEqual(fakeState.captured.contents, [
      { role: "user", parts: [{ text: "isi user" }] },
    ]);
    assert.ok(
      !JSON.stringify(fakeState.captured.contents).includes("INSTRUKSI SISTEM"),
    );
    assert.deepEqual(fakeState.captured.config.thinkingConfig, {
      includeThoughts: false,
    });

    // Model lama tidak boleh menerima thinkingConfig agar tidak HTTP 400
    await client.generate({
      model: "gemini-2.0-flash",
      parts: [{ text: "halo" }],
      timeoutMs: 1000,
    });
    assert.equal(fakeState.captured.config.thinkingConfig, undefined);

    // extractText wajib menyaring part thought: true dan tag <think>
    assert.equal(
      client.extractText({
        text: "Bocor thought",
        candidates: [
          {
            content: {
              parts: [
                { text: "Pemikiran internal", thought: true },
                { text: "<think>Catatan rahasia</think>Jawaban bersih" },
              ],
            },
          },
        ],
      }),
      "Jawaban bersih",
    );
    assert.equal(
      client.extractText({
        text: "Jangan dipakai",
        candidates: [
          {
            content: {
              parts: [{ text: "Hanya thought", thought: true }],
            },
          },
        ],
      }),
      "",
    );

    fakeState.behavior = "slow";
    const started = Date.now();
    await assert.rejects(
      client.generate({ parts: [{ text: "halo" }], timeoutMs: 30 }),
      /Gemini timeout/,
    );
    assert.ok(Date.now() - started < 2000);
  } finally {
    if (originalGenai) require.cache[genaiId] = originalGenai;
    else delete require.cache[genaiId];
    if (originalGemini) require.cache[geminiId] = originalGemini;
    else delete require.cache[geminiId];
    if (originalGeminiKey === undefined) delete env.GEMINI_API;
    else env.GEMINI_API = originalGeminiKey;
    if (originalGroqKey === undefined) delete env.GROQ_API_KEY;
    else env.GROQ_API_KEY = originalGroqKey;
  }
});
