"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const aiEnsembleRouter = require("../src/ai/aiEnsembleRouter");
const { normalizeAiResponse } = require("../src/adapters/aiBoundaryAdapter");

describe("AI Tiering & OpenRouter Integration Suite", () => {
  it("aiEnsembleRouter memiliki circuit breaker dan telemetri openrouter", () => {
    assert.ok(
      aiEnsembleRouter.breakers.openrouter,
      "Breaker openrouter harus terdaftar",
    );
    const telemetry = aiEnsembleRouter.getTelemetry();
    assert.ok(
      telemetry.providers.openrouter,
      "Telemetri harus menyertakan status openrouter",
    );
  });

  it("normalizeAiResponse dapat memproses format response openrouter", () => {
    const mockOpenRouterPayload = {
      id: "gen-12345",
      choices: [
        {
          message: {
            role: "assistant",
            content: "Halo! Aku Naura Hoshino siap membantumu hari ini!",
            reasoning_content: "Memikirkan sapaan ramah...",
          },
          finish_reason: "stop",
        },
      ],
      usage: {
        prompt_tokens: 42,
        completion_tokens: 15,
        total_tokens: 57,
      },
    };

    const normalized = normalizeAiResponse("openrouter", mockOpenRouterPayload);
    assert.strictEqual(
      normalized.content,
      "Halo! Aku Naura Hoshino siap membantumu hari ini!",
    );
    assert.strictEqual(normalized.reasoning, "Memikirkan sapaan ramah...");
    assert.strictEqual(normalized.tokenUsage.promptTokens, 42);
    assert.strictEqual(normalized.tokenUsage.completionTokens, 15);
    assert.strictEqual(normalized.tokenUsage.totalTokens, 57);
  });

  it("menolak akses Vision Multimodal untuk Free Tier (Opsi A)", async () => {
    const res = await aiEnsembleRouter.generate({
      taskType: aiEnsembleRouter.TASK_TYPES.VISION_MULTIMODAL,
      userTier: "free",
      prompt: "Tolong jelaskan gambar ini",
    });

    assert.strictEqual(
      res.isPremiumRestricted,
      true,
      "Harus ditandai restricted untuk free tier",
    );
    assert.strictEqual(res.text, "PREMIUM_VISION_REQUIRED");
  });

  it("mengizinkan akses Vision Multimodal untuk VIP/Premium Tier", async () => {
    // Kita uji bahwa untuk VIP, guard isPremiumRestricted tidak memblokir
    // Mock _callGemini untuk menguji routing
    const origCallGemini = aiEnsembleRouter._callGemini;
    const origConfigured = aiEnsembleRouter.isProviderConfigured;
    aiEnsembleRouter.isProviderConfigured = (provider) =>
      provider === "gemini" || origConfigured.call(aiEnsembleRouter, provider);
    aiEnsembleRouter._callGemini = async () => ({
      text: "Ini adalah gambar pemandangan yang indah!",
      provider: "gemini",
      model: "gemini-2.5-flash",
    });

    try {
      const res = await aiEnsembleRouter.generate({
        taskType: aiEnsembleRouter.TASK_TYPES.VISION_MULTIMODAL,
        userTier: "vip",
        prompt: "Tolong jelaskan gambar ini",
      });

      assert.strictEqual(res.isPremiumRestricted, undefined);
      assert.strictEqual(res.provider, "gemini");
      assert.strictEqual(res.text, "Ini adalah gambar pemandangan yang indah!");
    } finally {
      aiEnsembleRouter._callGemini = origCallGemini;
      aiEnsembleRouter.isProviderConfigured = origConfigured;
    }
  });

  it("mengarahkan Free Tier ke kandidat OpenRouter dan Ollama", async () => {
    let calledProvider = null;
    const origCallOpenRouter = aiEnsembleRouter._callOpenRouter;
    aiEnsembleRouter._callOpenRouter = async () => {
      calledProvider = "openrouter";
      return {
        text: "Balasan santai dari OpenRouter Free Pool!",
        provider: "openrouter",
        model: "meta-llama/llama-3.3-70b-instruct:free",
      };
    };

    // Pastikan breaker openrouter aktif
    aiEnsembleRouter.breakers.openrouter.reset();

    try {
      const res = await aiEnsembleRouter.generate({
        taskType: aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT,
        userTier: "free",
        prompt: "Halo Naura apa kabar?",
      });

      // Jika OpenRouter dikonfigurasi, ia akan dipanggil terlebih dahulu
      if (aiEnsembleRouter.isProviderConfigured("openrouter")) {
        assert.strictEqual(calledProvider, "openrouter");
        assert.strictEqual(res.provider, "openrouter");
      }
    } finally {
      aiEnsembleRouter._callOpenRouter = origCallOpenRouter;
    }
  });

  it("memprioritaskan OpenRouter lalu fallback ke Gemini/Groq untuk VIP Tier di General Chat", async () => {
    const router = new aiEnsembleRouter.AiEnsembleRouter();
    const callOrder = [];
    router.isProviderConfigured = (p) =>
      p === "openrouter" || p === "gemini" || p === "groq";
    router._callOpenRouter = async () => {
      callOrder.push("openrouter");
      return {
        text: "Balasan kilat VIP dari OpenRouter Primary!",
        provider: "openrouter",
        model: "openrouter/free",
      };
    };
    router._callGemini = async () => {
      callOrder.push("gemini");
      return {
        text: "Balasan VIP dari Gemini Fallback!",
        provider: "gemini",
        model: "gemini-2.5-flash",
      };
    };

    const primaryRes = await router.generate({
      taskType: aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT,
      userTier: "vip",
      prompt: "Halo Naura VIP!",
    });

    assert.deepStrictEqual(callOrder, ["openrouter"]);
    assert.strictEqual(primaryRes.provider, "openrouter");
    assert.strictEqual(
      primaryRes.text,
      "Balasan kilat VIP dari OpenRouter Primary!",
    );

    callOrder.length = 0;
    router._callOpenRouter = async () => {
      callOrder.push("openrouter");
      throw new Error("OpenRouter 429 rate limited");
    };

    const fallbackRes = await router.generate({
      taskType: aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT,
      userTier: "vip",
      prompt: "Halo Naura VIP fallback!",
    });

    assert.deepStrictEqual(callOrder, ["openrouter", "gemini"]);
    assert.strictEqual(fallbackRes.provider, "gemini");
    assert.strictEqual(fallbackRes.text, "Balasan VIP dari Gemini Fallback!");
  });

  it("getOpenRouterCandidateModels memilih cascade model gratis sesuai taskType dan selalu berakhir di openrouter/free", () => {
    const router = new aiEnsembleRouter.AiEnsembleRouter();
    const { TASK_TYPES } = aiEnsembleRouter;

    const fast = router.getOpenRouterCandidateModels(TASK_TYPES.GENERAL_CHAT);
    assert.strictEqual(fast[fast.length - 1], "openrouter/free");
    assert.ok(fast.includes("google/gemma-4-26b-a4b-it:free"));

    const vision = router.getOpenRouterCandidateModels(
      TASK_TYPES.VISION_MULTIMODAL,
    );
    assert.strictEqual(vision[vision.length - 1], "openrouter/free");
    assert.ok(vision.includes("nvidia/nemotron-3.5-super-vl:free"));

    const digest = router.getOpenRouterCandidateModels(
      TASK_TYPES.LONG_CONTEXT_DIGEST,
    );
    assert.strictEqual(digest[digest.length - 1], "openrouter/free");
    assert.ok(digest.includes("nvidia/nemotron-3.5-lightning:free"));

    const code = router.getOpenRouterCandidateModels(TASK_TYPES.CODE_LOGIC);
    assert.ok(code.includes("particle-ai/particle-1:free"));
    assert.ok(code.includes("z-ai/glm-5.3:free"));

    const reasoning = router.getOpenRouterCandidateModels(
      TASK_TYPES.TACTICAL_REASONING,
    );
    assert.ok(reasoning.includes("prime-intellect/intellect-4:free"));
    assert.ok(reasoning.includes("z-ai/glm-5.3:free"));
    assert.ok(!reasoning.includes("baidu/ernie-5.5-flash-preview:free"));
  });

  it("_callOpenRouter tidak pernah menampilkan reasoning_content saat content kosong", async () => {
    const router = new aiEnsembleRouter.AiEnsembleRouter();
    const env = require("../src/config/env");
    const origKey = env.OPENROUTER_API_KEY;
    const origFetch = globalThis.fetch;
    let calls = 0;

    try {
      env.OPENROUTER_API_KEY = "test-or-key";
      globalThis.fetch = async () => {
        calls++;
        if (calls === 1) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              choices: [
                {
                  message: {
                    content: "",
                    reasoning_content: "Internal reasoning tidak boleh bocor!",
                  },
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            choices: [
              {
                message: {
                  content: "Jawaban bersih dari model kedua.",
                },
              },
            ],
          }),
        };
      };

      const res = await router._callOpenRouter({
        taskType: aiEnsembleRouter.TASK_TYPES.GENERAL_CHAT,
        prompt: "Halo!",
      });

      assert.strictEqual(calls, 2);
      assert.strictEqual(res.text, "Jawaban bersih dari model kedua.");
    } finally {
      env.OPENROUTER_API_KEY = origKey;
      globalThis.fetch = origFetch;
    }
  });

  it("_callOpenRouter menempatkan model HTTP 404 ke cooldown dan langsung failover ke model berikutnya", async () => {
    const router = new aiEnsembleRouter.AiEnsembleRouter();
    const env = require("../src/config/env");
    const origKey = env.OPENROUTER_API_KEY;
    const origLongModel = env.OPENROUTER_LONG_CONTEXT_MODEL;
    const origFetch = globalThis.fetch;

    const calledModels = [];
    const sentBodies = [];

    try {
      env.OPENROUTER_API_KEY = "test-or-key";
      env.OPENROUTER_LONG_CONTEXT_MODEL = "stealth/tinsel-alpha";

      globalThis.fetch = async (url, opts) => {
        const body = JSON.parse(opts.body);
        calledModels.push(body.model);
        sentBodies.push(body);
        if (body.model === "stealth/tinsel-alpha") {
          return {
            ok: false,
            status: 404,
            text: async () => "Model not found",
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            choices: [{ message: { content: "Ringkasan berhasil!" } }],
            usage: {
              prompt_tokens: 10,
              completion_tokens: 5,
              total_tokens: 15,
            },
          }),
        };
      };

      const res = await router._callOpenRouter({
        taskType: aiEnsembleRouter.TASK_TYPES.LONG_CONTEXT_DIGEST,
        prompt: "Email user: rahasia@example.com",
        parts: [
          { text: "Lihat gambar ini" },
          { inlineData: { mimeType: "image/png", data: "AAAA" } },
        ],
      });

      assert.strictEqual(res.text, "Ringkasan berhasil!");
      assert.strictEqual(calledModels[0], "stealth/tinsel-alpha");
      assert.notStrictEqual(calledModels[1], "stealth/tinsel-alpha");
      assert.strictEqual(
        router.isOpenRouterModelCoolingDown("stealth/tinsel-alpha"),
        true,
      );
      // Stealth model harus mendapat teks ter-redact dan image_url multimodal
      assert.match(JSON.stringify(sentBodies[0]), /\[REDACTED_EMAIL\]/);
      assert.match(
        JSON.stringify(sentBodies[0]),
        /data:image\/png;base64,AAAA/,
      );
    } finally {
      env.OPENROUTER_API_KEY = origKey;
      env.OPENROUTER_LONG_CONTEXT_MODEL = origLongModel;
      globalThis.fetch = origFetch;
    }
  });

  it("aiManager.chatVision otomatis fallback ke OpenRouter multimodal saat Gemini tidak tersedia", async () => {
    const aiManager = require("../src/managers/aiManager");
    const origGetGenAI = aiManager.getGenAI;
    const origIsConfigured = aiEnsembleRouter.isProviderConfigured;
    const origGenerate = aiEnsembleRouter.generate;

    let routedTask = null;
    try {
      aiManager.getGenAI = () => null;
      aiEnsembleRouter.isProviderConfigured = (p) => p === "openrouter";
      aiEnsembleRouter.generate = async (opts) => {
        routedTask = opts.taskType;
        return {
          text: "Analisis gambar dari OpenRouter Vision!",
          provider: "openrouter",
          model: "nvidia/nemotron-3.5-super-vl:free",
        };
      };

      const reply = await aiManager.chatVision({
        userId: "u-vis-1",
        prompt: "Apa isi screenshot ini?",
        imageBuffer: Buffer.from("fake-image-bytes"),
        mimeType: "image/png",
      });

      assert.strictEqual(
        routedTask,
        aiEnsembleRouter.TASK_TYPES.VISION_MULTIMODAL,
      );
      assert.strictEqual(reply, "Analisis gambar dari OpenRouter Vision!");
    } finally {
      aiManager.getGenAI = origGetGenAI;
      aiEnsembleRouter.isProviderConfigured = origIsConfigured;
      aiEnsembleRouter.generate = origGenerate;
    }
  });
});
