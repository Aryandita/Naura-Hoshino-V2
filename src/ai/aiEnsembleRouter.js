"use strict";

/**
 * @module aiEnsembleRouter
 * @description Cross-Model Ensemble Router and Living AI Gateway untuk Naura Hoshino V2.
 *
 * ## Architecture Overview
 * Modul ini merupakan gateway sentral yang mengatur rute pemanggilan model AI secara cerdas
 * berdasarkan tipe tugas (Task Type). Sistem menggunakan arsitektur ensemble dengan tiga
 * provider AI utama yang memiliki spesialisasi berbeda:
 *
 * 1. **Gemini (Google GenAI)**: Unggul untuk chat umum, analisis multimodal (gambar/vision),
 *    dan konteks besar. Model default: gemini-2.5-flash.
 * 2. **Groq (LLaMA 3.3 70B)**: Unggul untuk penalaran taktis cepat (~250 token/detik),
 *    persidangan tribunal, dan opsi cerita RPG. Memiliki failover model bertingkat.
 * 3. **Ollama / Fallback**: Penyelamat darurat saat terjadi pemadaman koneksi cloud.
 *    Berjalan lokal dengan timeout 4 detik.
 *
 * ## Key Features
 * - Task-based intelligent routing dengan prioritas provider per tipe tugas
 * - Circuit Breaker pattern per provider (CLOSED -> OPEN -> HALF_OPEN) untuk failover otomatis
 * - HTTP 429 / rate limit detection dengan cooldown 60 detik
 * - Persona system dengan 5 karakter AI (default, tsundere, kuudere, gamer, butler)
 * - User quota management berbasis Redis dengan fallback in-memory
 * - VIP tier-aware quota (unlimited untuk Owner dan VIP Tier 2+)
 * - Groq model cascade failover (70B -> 8B -> 1B)
 * - Telemetry metrics untuk Web Dashboard monitoring
 * - Graceful degradation ke i18n fallback saat semua provider gagal
 * - Dual API signature: routeTask(taskType, payload) dan routeTask(options)
 *
 * ## Integration Points
 * - geminiClient - Google Gemini API client
 * - config/env - Environment configuration (API keys, models)
 * - managers/cacheManager - User profile dan premium tier lookup
 * - managers/redisManager - Quota tracking dan caching
 * - managers/languageManager - i18n fallback responses
 * - adapters/aiBoundaryAdapter - Response normalization
 * - errors/DomainError - Structured error types
 */

// ============================================================================
// CONSTANTS
// ============================================================================

const env = require("../config/env");
const { logger } = require("../managers/logger");
const { normalizeAiResponse } = require("../adapters/aiBoundaryAdapter");
const geminiClient = require("./geminiClient");
const {
  SystemError,
  ExternalAPIError,
  DomainError,
} = require("../errors/DomainError");
const languageManager = require("../managers/languageManager");

const PROVIDER_TIMEOUT_MS = Object.freeze({
  gemini: 15000,
  groq: 12000,
  openrouter: 12000,
  ollama: 4000,
});

const DEFAULT_CASCADE_DEADLINE_MS = 30000;

function resolveProviderTimeout(provider, config, taskType) {
  const override = config ? Number(config.providerTimeoutMs) : NaN;
  if (Number.isFinite(override) && override > 0) return override;
  if (
    provider === "openrouter" &&
    taskType === TASK_TYPES.LONG_CONTEXT_DIGEST
  ) {
    return Number(env.OPENROUTER_LONG_CONTEXT_TIMEOUT_MS) || 45000;
  }
  return PROVIDER_TIMEOUT_MS[provider] || 12000;
}

function createTimeoutSignal(timeoutMs, parentSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const onParentAbort = () => controller.abort(parentSignal.reason);
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort(parentSignal.reason);
    } else if (typeof parentSignal.addEventListener === "function") {
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("provider timeout after " + timeoutMs + "ms"));
  }, timeoutMs);
  if (typeof timer.unref === "function") timer.unref();
  return {
    signal: controller.signal,
    get timedOut() {
      return timedOut;
    },
    cleanup() {
      clearTimeout(timer);
      if (
        parentSignal &&
        typeof parentSignal.removeEventListener === "function"
      ) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    },
  };
}

function createDeadlineSignal(deadlineAt) {
  if (!deadlineAt) return null;
  const remaining = deadlineAt - Date.now();
  if (remaining <= 0) {
    const controller = new AbortController();
    controller.abort(new Error("cascade deadline exceeded"));
    return controller.signal;
  }
  return AbortSignal.timeout(remaining);
}

function isTimeoutError(err, timeoutState) {
  if (timeoutState && timeoutState.timedOut) return true;
  const name = err && err.name;
  const message = String((err && err.message) || "").toLowerCase();
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    message.includes("provider timeout") ||
    message.includes("timed out") ||
    message.includes("timeout")
  );
}

async function callWithTimeout(fn, timeoutMs, parentSignal, label) {
  const timeout = createTimeoutSignal(timeoutMs, parentSignal);
  try {
    return await fn(timeout.signal);
  } catch (err) {
    if (isTimeoutError(err, timeout)) {
      throw new ExternalAPIError(
        "Provider " + label + " timeout setelah " + timeoutMs + "ms.",
        { provider: label, timeoutMs: timeoutMs },
        err,
      );
    }
    throw err;
  } finally {
    timeout.cleanup();
  }
}

/**
 * Enum kategori tugas AI yang menentukan prioritas routing provider.
 * Setiap task type dipetakan ke urutan provider preferensi di DEFAULT_ROUTING_MAP.
 * @readonly
 * @enum {string}
 */
const TASK_TYPES = Object.freeze({
  GENERAL_CHAT: "GENERAL_CHAT",
  GENERAL_CONVERSATION: "GENERAL_CONVERSATION",
  FAST_RESPONSE: "FAST_RESPONSE",
  TACTICAL_REASONING: "TACTICAL_REASONING",
  TRIBUNAL_VERDICT: "TRIBUNAL_VERDICT",
  ROLEPLAY_STORY: "ROLEPLAY_STORY",
  CODE_LOGIC: "CODE_LOGIC",
  VISION_MULTIMODAL: "VISION_MULTIMODAL",
  LONG_CONTEXT_DIGEST: "LONG_CONTEXT_DIGEST",
  STRUCTURED_AUTHORING: "STRUCTURED_AUTHORING",
  OFFLINE_FALLBACK: "OFFLINE_FALLBACK",
});

const OPENROUTER_RETIRED_COOLDOWN_MS = 6 * 60 * 60 * 1000;
const OPENROUTER_RATELIMIT_COOLDOWN_MS = 2 * 60 * 1000;
const CLOUD_FALLBACK_PROVIDERS = new Set(["gemini", "groq"]);

function normalizeToolSchema(schema) {
  if (!schema || typeof schema !== "object") {
    return { type: "object", properties: {} };
  }
  const cloned = { ...schema };
  if (typeof cloned.type === "string") {
    cloned.type = cloned.type.toLowerCase();
  }
  if (cloned.properties && typeof cloned.properties === "object") {
    const nextProps = {};
    for (const [k, v] of Object.entries(cloned.properties)) {
      nextProps[k] = normalizeToolSchema(v);
    }
    cloned.properties = nextProps;
  }
  if (cloned.items && typeof cloned.items === "object") {
    cloned.items = normalizeToolSchema(cloned.items);
  }
  return cloned;
}

function normalizeOpenAiTools(rawTools) {
  if (!Array.isArray(rawTools) || rawTools.length === 0) return null;
  const out = [];
  for (const entry of rawTools) {
    if (!entry) continue;
    if (Array.isArray(entry.functionDeclarations)) {
      for (const fn of entry.functionDeclarations) {
        if (!fn || !fn.name) continue;
        out.push({
          type: "function",
          function: {
            name: fn.name,
            description: fn.description || "",
            parameters: normalizeToolSchema(fn.parameters),
          },
        });
      }
    } else if (entry.type === "function" && entry.function) {
      out.push(entry);
    }
  }
  return out.length > 0 ? out : null;
}

const OPENROUTER_TASK_CASCADES = Object.freeze({
  fast: [
    "google/gemma-4-26b-a4b-it:free",
    "nvidia/nemotron-3.5-lightning:free",
    "z-ai/glm-5.3:free",
    "google/gemma-4-31b-it:free",
    "liquid/lfm-3-1.7b:free",
    "openrouter/free",
  ],
  vision: [
    "nvidia/nemotron-3.5-super-vl:free",
    "google/gemma-4-31b-it:free",
    "google/gemma-4-26b-a4b-it:free",
    "particle-ai/particle-1:free",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    "openrouter/free",
  ],
  reasoning: [
    "nvidia/nemotron-3-ultra-550b-a55b:free",
    "prime-intellect/intellect-4:free",
    "z-ai/glm-5.3:free",
    "google/gemma-4-31b-it:free",
    "openrouter/free",
  ],
  code: [
    "particle-ai/particle-1:free",
    "recursive/flint-v1.1:free",
    "z-ai/glm-5.3:free",
    "google/gemma-4-31b-it:free",
    "openrouter/free",
  ],
  longContext: [
    "nvidia/nemotron-3.5-lightning:free",
    "z-ai/glm-5.3:free",
    "nvidia/nemotron-3.5-super-vl:free",
    "particle-ai/particle-1:free",
    "openrouter/free",
  ],
});

function redactSensitiveForStealth(text) {
  if (typeof text !== "string" || text.length === 0) return text;
  return text
    .replace(
      /\b[A-Za-z0-9_-]{24,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{20,}\b/g,
      "[REDACTED_TOKEN]",
    )
    .replace(
      /\b(?:sk-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,})\b/g,
      "[REDACTED_KEY]",
    )
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED_TOKEN]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]");
}

function buildOpenRouterUserContent(prompt, parts, shouldRedact) {
  const safeSanitize = (str) =>
    shouldRedact ? redactSensitiveForStealth(str) : str;

  if (Array.isArray(parts) && parts.length > 0) {
    const hasMedia = parts.some((p) => p && (p.inlineData?.data || p.imageUrl));
    if (hasMedia) {
      const contentItems = [];
      for (const part of parts) {
        if (!part) continue;
        if (typeof part.text === "string" && part.text.trim()) {
          contentItems.push({ type: "text", text: safeSanitize(part.text) });
        }
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || "image/png";
          contentItems.push({
            type: "image_url",
            image_url: { url: `data:${mime};base64,${part.inlineData.data}` },
          });
        } else if (part.imageUrl) {
          contentItems.push({
            type: "image_url",
            image_url: { url: part.imageUrl },
          });
        }
      }
      const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
      if (
        cleanPrompt &&
        !contentItems.some(
          (item) =>
            item.type === "text" &&
            item.text.includes(safeSanitize(cleanPrompt)),
        )
      ) {
        contentItems.unshift({
          type: "text",
          text: safeSanitize(cleanPrompt),
        });
      }
      if (contentItems.length > 0) return contentItems;
    }
  }

  const text =
    prompt ||
    (Array.isArray(parts) ? parts.map((p) => p?.text || "").join(" ") : "") ||
    "";
  return safeSanitize(String(text));
}

/**
 * Peta routing prioritas Premium/VIP/Owner: OpenRouter sebagai primary
 * dengan Gemini, Groq, dan Ollama sebagai failover berlapis.
 * @type {Object<string, string[]>}
 */
const DEFAULT_ROUTING_MAP = {
  [TASK_TYPES.GENERAL_CHAT]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.GENERAL_CONVERSATION]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.FAST_RESPONSE]: ["openrouter", "groq", "gemini", "ollama"],
  [TASK_TYPES.TACTICAL_REASONING]: ["openrouter", "groq", "gemini", "ollama"],
  [TASK_TYPES.TRIBUNAL_VERDICT]: ["openrouter", "groq", "gemini", "ollama"],
  [TASK_TYPES.ROLEPLAY_STORY]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.CODE_LOGIC]: ["openrouter", "groq", "gemini", "ollama"],
  [TASK_TYPES.VISION_MULTIMODAL]: ["openrouter", "gemini"],
  [TASK_TYPES.LONG_CONTEXT_DIGEST]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.STRUCTURED_AUTHORING]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.OFFLINE_FALLBACK]: ["ollama", "openrouter", "gemini", "groq"],
};

/**
 * Peta routing Free Tier: Mengutamakan OpenRouter (model gratis & hemat)
 * dengan Gemini/Groq fallback terkuota harian dan Ollama sebagai fallback offline.
 * @type {Object<string, string[]>}
 */
const DEFAULT_FREE_ROUTING_MAP = {
  [TASK_TYPES.GENERAL_CHAT]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.GENERAL_CONVERSATION]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.FAST_RESPONSE]: ["openrouter", "groq", "gemini", "ollama"],
  [TASK_TYPES.TACTICAL_REASONING]: ["openrouter", "groq", "gemini", "ollama"],
  [TASK_TYPES.TRIBUNAL_VERDICT]: ["openrouter", "groq", "gemini", "ollama"],
  [TASK_TYPES.ROLEPLAY_STORY]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.CODE_LOGIC]: ["openrouter", "groq", "gemini", "ollama"],
  [TASK_TYPES.VISION_MULTIMODAL]: [],
  [TASK_TYPES.LONG_CONTEXT_DIGEST]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.STRUCTURED_AUTHORING]: ["openrouter", "gemini", "groq", "ollama"],
  [TASK_TYPES.OFFLINE_FALLBACK]: ["ollama", "openrouter", "gemini", "groq"],
};

/**
 * Definisi persona AI yang tersedia untuk modifikasi gaya bicara Naura.
 * Setiap persona memiliki prompt modifier yang disuntikkan ke system instruction.
 * @readonly
 * @type {Object<string, {key: string, name: string, description: string, promptModifier: string}>}
 */
const PERSONAS = Object.freeze({
  default: {
    key: "default",
    name: "Naura Standar",
    description: "Karakter asli Naura Hoshino yang ramah, enerjik, dan ceria.",
    promptModifier:
      "Gunakan persona standar Naura Hoshino: gadis anime ceria, ramah, dan selalu siap membantu.",
  },
  tsundere: {
    key: "tsundere",
    name: "Tsundere Naura",
    description:
      "Pura-pura jutek dan ketus, padahal sangat perhatian dan peduli.",
    promptModifier:
      "Gaya bicara Tsundere: pura-pura kesal, ketus, suka bilang 'B-Bukan karena aku peduli padamu ya!' atau 'Hmph!', tapi di balik itu sebenarnya sangat perhatian.",
  },
  kuudere: {
    key: "kuudere",
    name: "Kuudere Naura",
    description:
      "Tenang, dingin, logis, minim ekspresi namun setia mendampingi.",
    promptModifier:
      "Gaya bicara Kuudere: tenang, datar, minim kata-kata berbunga, efisien, logis, namun menunjukkan kepedulian yang halus dan setia.",
  },
  gamer: {
    key: "gamer",
    name: "Gamer Naura",
    description:
      "Penuh semangat gaming, istilah GG, grinding, meta, dan kompetitif.",
    promptModifier:
      "Gaya bicara Pro Gamer: penuh semangat kompetitif, gunakan istilah gaming (GG, clutch, noob, meta, grinding, nerf/buff, carry) secara alami.",
  },
  butler: {
    key: "butler",
    name: "Royal Butler Naura",
    description:
      "Sopan, formal, elegan, dan melayani dengan dedikasi tinggi ala pelayan istana.",
    promptModifier:
      "Gaya bicara Pelayan Kerajaan (Butler): sopan, sangat formal, panggil lawan bicara dengan 'Tuan' atau 'Nyonya', tulus dan mengutamakan kenyamanan pengguna.",
  },
});

// ============================================================================
// CLASS: CircuitBreaker
// ============================================================================

/**
 * Implementasi Circuit Breaker pattern untuk proteksi failover provider AI.
 *
 * State machine:
 * - CLOSED: Normal operasi, request diteruskan. Failure dihitung.
 * - OPEN: Provider dianggap down, request ditolak sampai cooldown berakhir.
 * - HALF_OPEN: Cooldown berakhir, request percobaan diperbolehkan untuk menguji pemulihan.
 *
 * Trigger transisi ke OPEN:
 * - HTTP 429 / rate limit / quota exhausted (langsung OPEN)
 * - Failure count mencapai failureThreshold (default 3)
 */
class CircuitBreaker {
  /**
   * @param {string} name - Nama provider (gemini, groq, ollama)
   * @param {Object} [options]
   * @param {number} [options.failureThreshold=3] - Jumlah kegagalan sebelum circuit terbuka
   * @param {number} [options.cooldownMs=60000] - Durasi cooldown dalam milidetik
   */
  constructor(name, options = {}) {
    this.name = name;
    this.failureThreshold = options.failureThreshold || 3;
    this.cooldownMs = options.cooldownMs || 60000; // 60 detik cooldown
    this.state = "CLOSED"; // CLOSED | OPEN | HALF_OPEN
    this.failureCount = 0;
    this.lastFailureTime = 0;
    this.rollingLatencies = [];
    this.totalRequests = 0;
    this.successCount = 0;
    this.probeInFlight = false;
  }

  /**
   * Memeriksa apakah provider tersedia untuk menerima request.
   * Mengelola transisi state OPEN -> HALF_OPEN berdasarkan cooldown.
   * @returns {boolean} True jika provider boleh menerima request
   */
  isAvailable() {
    if (this.state === "CLOSED") return true;
    if (this.state === "OPEN") {
      const now = Date.now();
      if (now - this.lastFailureTime > this.cooldownMs) {
        this.state = "HALF_OPEN";
        this.probeInFlight = false;
        return true;
      }
      return false;
    }
    return !this.probeInFlight;
  }

  tryAcquireProbe() {
    if (this.state === "CLOSED") return true;
    if (!this.isAvailable()) return false;
    if (this.state === "HALF_OPEN") {
      if (this.probeInFlight) return false;
      this.probeInFlight = true;
    }
    return true;
  }

  releaseProbe() {
    this.probeInFlight = false;
  }

  /**
   * Mencatat keberhasilan request dan mereset failure counter.
   * Menyimpan latency untuk perhitungan metrik rata-rata (rolling window 20).
   * @param {number} latencyMs - Waktu respons dalam milidetik
   */
  recordSuccess(latencyMs) {
    this.failureCount = 0;
    this.state = "CLOSED";
    this.probeInFlight = false;
    this.successCount++;
    this.totalRequests++;
    if (typeof latencyMs === "number" && latencyMs >= 0) {
      this.rollingLatencies.push(latencyMs);
      if (this.rollingLatencies.length > 20) this.rollingLatencies.shift();
    }
  }

  /**
   * Mencatat kegagalan request. Memicu transisi ke OPEN jika rate limit atau threshold tercapai.
   * @param {Error} error - Error yang terjadi
   */
  recordFailure(error) {
    this.probeInFlight = false;
    this.failureCount++;
    this.totalRequests++;
    this.lastFailureTime = Date.now();

    const errMsg = String(error?.message || "").toLowerCase();
    const isRateLimit =
      errMsg.includes("429") ||
      error?.status === 429 ||
      errMsg.includes("quota") ||
      errMsg.includes("rate limit") ||
      errMsg.includes("resource_exhausted");

    // Jika terkena batas kuota atau melebihi ambang batas kegagalan, buka circuit breaker
    if (isRateLimit || this.failureCount >= this.failureThreshold) {
      this.state = "OPEN";
      logger.warn(
        `[AiEnsembleRouter] Circuit Breaker untuk ${this.name} beralih ke OPEN (${isRateLimit ? "Rate Limit" : "Threshold"}). Cooldown: ${this.cooldownMs / 1000}s`,
      );
    }
  }

  /**
   * Mengembalikan metrik performa provider untuk telemetri dashboard.
   * @returns {{name: string, state: string, failureCount: number, totalRequests: number, successCount: number, avgLatencyMs: number}}
   */
  getMetrics() {
    const avgLatency =
      this.rollingLatencies.length > 0
        ? Math.round(
            this.rollingLatencies.reduce((a, b) => a + b, 0) /
              this.rollingLatencies.length,
          )
        : 0;

    return {
      name: this.name,
      state: this.state,
      failureCount: this.failureCount,
      probeInFlight: this.probeInFlight,
      totalRequests: this.totalRequests,
      successCount: this.successCount,
      avgLatencyMs: avgLatency,
    };
  }

  /** Reset circuit breaker ke kondisi awal (untuk unit test). */
  reset() {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.probeInFlight = false;
    this.lastFailureTime = 0;
    this.rollingLatencies = [];
  }
}

// ============================================================================
// CLASS: AiEnsembleRouter
// ============================================================================

/**
 * Router utama yang mengorkestrasi pemanggilan AI multi-provider dengan failover bertingkat.
 * Singleton instance diekspor sebagai default export modul ini.
 */
class AiEnsembleRouter {
  constructor() {
    this.routingMap = { ...DEFAULT_ROUTING_MAP };
    this.freeRoutingMap = { ...DEFAULT_FREE_ROUTING_MAP };
    this.breakers = {
      gemini: new CircuitBreaker("gemini"),
      groq: new CircuitBreaker("groq"),
      openrouter: new CircuitBreaker("openrouter"),
      ollama: new CircuitBreaker("ollama"),
    };
    this.openRouterModelCooldowns = new Map();
    this._inMemoryFallbackQuota = new Map();
  }

  isOpenRouterModelCoolingDown(modelId) {
    if (!modelId) return false;
    const expiry = this.openRouterModelCooldowns.get(modelId);
    if (!expiry) return false;
    if (Date.now() >= expiry) {
      this.openRouterModelCooldowns.delete(modelId);
      return false;
    }
    return true;
  }

  markOpenRouterModelCooldown(modelId, durationMs) {
    if (!modelId || !Number.isFinite(durationMs) || durationMs <= 0) return;
    this.openRouterModelCooldowns.set(modelId, Date.now() + durationMs);
  }

  getOpenRouterCandidateModels(taskType = TASK_TYPES.GENERAL_CHAT) {
    let bucket = OPENROUTER_TASK_CASCADES.fast;
    let taskOverride = "";

    if (taskType === TASK_TYPES.VISION_MULTIMODAL) {
      bucket = OPENROUTER_TASK_CASCADES.vision;
      taskOverride = env.OPENROUTER_VISION_MODEL || "";
    } else if (
      taskType === TASK_TYPES.TACTICAL_REASONING ||
      taskType === TASK_TYPES.TRIBUNAL_VERDICT ||
      taskType === TASK_TYPES.ROLEPLAY_STORY
    ) {
      bucket = OPENROUTER_TASK_CASCADES.reasoning;
      taskOverride = env.OPENROUTER_REASONING_MODEL || "";
    } else if (
      taskType === TASK_TYPES.CODE_LOGIC ||
      taskType === TASK_TYPES.STRUCTURED_AUTHORING
    ) {
      bucket = OPENROUTER_TASK_CASCADES.code;
      taskOverride = env.OPENROUTER_CODE_MODEL || "";
    } else if (taskType === TASK_TYPES.LONG_CONTEXT_DIGEST) {
      bucket = OPENROUTER_TASK_CASCADES.longContext;
      taskOverride = env.OPENROUTER_LONG_CONTEXT_MODEL || "";
    }

    const globalPrimary =
      env.OPENROUTER_MODEL && env.OPENROUTER_MODEL !== "openrouter/free"
        ? env.OPENROUTER_MODEL
        : "";

    const raw = [taskOverride, globalPrimary, ...bucket, "openrouter/free"]
      .map((m) => String(m || "").trim())
      .filter(Boolean);

    const deduped = [...new Set(raw)];
    const active = deduped.filter((m) => !this.isOpenRouterModelCoolingDown(m));
    return active.length > 0 ? active : ["openrouter/free"];
  }

  /**
   * Cek apakah konfigurasi API provider tersedia di environment
   * @param {string} provider
   * @returns {boolean}
   */
  // ==========================================================================
  // PUBLIC METHODS
  // ==========================================================================

  isProviderConfigured(provider) {
    switch (provider) {
      case "gemini":
        return Boolean(env.GEMINI_API);
      case "groq":
        return Boolean(env.GROQ_API_KEY);
      case "openrouter":
        return Boolean(env.OPENROUTER_API_KEY);
      case "ollama":
        return Boolean(env.OLLAMA_ENABLED && env.OLLAMA_BASE_URL);
      default:
        return false;
    }
  }

  /**
   * Wrapper cerdas untuk pemanggilan tugas AI yang fleksibel
   * Mendukung pemanggilan routeTask(taskType, payload) dan routeTask(options)
   * @param {string|Object} taskTypeOrOptions
   * @param {Object} [payload]
   * @returns {Promise<{ text: string, provider: string, latencyMs: number, model: string, usage?: Object }>}
   */
  async routeTask(taskTypeOrOptions, payload = {}) {
    let options = {};
    if (typeof taskTypeOrOptions === "string") {
      options = {
        taskType: taskTypeOrOptions,
        ...payload,
      };
      if (!options.prompt && typeof payload.message === "string") {
        options.prompt = payload.message;
      }
    } else if (
      typeof taskTypeOrOptions === "object" &&
      taskTypeOrOptions !== null
    ) {
      options = { ...taskTypeOrOptions };
      if (!options.prompt && typeof options.message === "string") {
        options.prompt = options.message;
      }
    }

    if (!this.routingMap[options.taskType]) {
      options.taskType = TASK_TYPES.GENERAL_CHAT;
    }

    return this.generate(options);
  }

  /**
   * Eksekusi pemanggilan AI secara cerdas dengan failover bertingkat
   * @param {Object} options
   * @param {string} [options.taskType] - Kategori tugas (lihat TASK_TYPES)
   * @param {string} [options.prompt] - Prompt teks utama
   * @param {Array<Object>} [options.parts] - Array parts Gemini/multimodal
   * @param {Array<Object>} [options.history] - Riwayat dialog percakapan
   * @param {string} [options.systemInstruction] - Instruksi sistem/persona
   * @param {Object} [options.config] - Konfigurasi tambahan (temperature, maxOutputTokens, dsb)
   * @param {number} [options.deadlineMs] - Batas total cascade dalam ms; setelah lewat, provider berikutnya tidak dimulai
   * @param {number} [options.deadlineAt] - Batas absolut cascade (epoch ms)
   * @param {AbortSignal} [options.signal] - Sinyal abort dari pemanggil
   * @param {Object} [options.message] - Pesan discord opsional untuk function calling
   * @returns {Promise<{ text: string, provider: string, latencyMs: number, model: string, usage?: Object }>}
   */
  async generate({
    taskType = TASK_TYPES.GENERAL_CHAT,
    prompt,
    parts,
    history = [],
    systemInstruction,
    config = {},
    message = null,
    userId = null,
    userTier = null,
    isPremium = null,
    lang = null,
    deadlineMs,
    deadlineAt,
    signal,
  } = {}) {
    // Normalisasi input prompt & parts
    const safeParts =
      Array.isArray(parts) && parts.length > 0
        ? parts
        : [{ text: String(prompt || "") }];

    const safePrompt =
      prompt ||
      safeParts
        .map((p) => p.text || "")
        .join(" ")
        .trim();

    // Resolusi status VIP/Premium untuk jalur routing
    const isOwnerUser = Boolean(
      userId &&
      Array.isArray(env.OWNER_IDS) &&
      env.OWNER_IDS.includes(String(userId)),
    );
    let isVip = isOwnerUser;
    if (!isVip && userTier && typeof userTier === "string") {
      isVip = [
        "tier1",
        "tier2",
        "tier3",
        "friends",
        "vip",
        "owner",
        "premium",
      ].includes(userTier.toLowerCase());
    } else if (!isVip && typeof isPremium === "boolean") {
      isVip = isPremium;
    } else if (!isVip && userId) {
      const quota = await this.checkUserQuota(userId);
      isVip = quota.tier !== "free" && quota.tier !== "none";
    }

    // Guard: Fitur Vision Multimodal eksklusif untuk member Premium (Opsi A)
    if (taskType === TASK_TYPES.VISION_MULTIMODAL && !isVip) {
      return {
        text: "PREMIUM_VISION_REQUIRED",
        provider: "system",
        model: null,
        isPremiumRestricted: true,
        latencyMs: 0,
        taskType,
        toString() {
          return this.text;
        },
      };
    }

    // Dapatkan daftar kandidat provider sesuai prioritas tier dan taskType
    const candidateMap = isVip ? this.routingMap : this.freeRoutingMap;
    const candidates = candidateMap[taskType] ||
      candidateMap[TASK_TYPES.GENERAL_CHAT] || [
        "openrouter",
        "gemini",
        "groq",
        "ollama",
      ];

    let lastError = null;
    let fallbackReservedForCall = false;
    let fallbackQuotaExhausted = false;
    let fallbackQuotaLimit = this._getFallbackQuotaLimit();

    let resolvedDeadlineAt = null;
    if (typeof deadlineAt === "number" && Number.isFinite(deadlineAt)) {
      resolvedDeadlineAt = deadlineAt;
    } else if (typeof deadlineMs === "number" && Number.isFinite(deadlineMs)) {
      resolvedDeadlineAt = Date.now() + deadlineMs;
    } else if (
      config &&
      typeof config.deadlineMs === "number" &&
      Number.isFinite(config.deadlineMs)
    ) {
      resolvedDeadlineAt = Date.now() + config.deadlineMs;
    } else if (
      config &&
      typeof config.cascadeDeadlineMs === "number" &&
      Number.isFinite(config.cascadeDeadlineMs)
    ) {
      resolvedDeadlineAt = Date.now() + config.cascadeDeadlineMs;
    } else if (
      taskType === TASK_TYPES.LONG_CONTEXT_DIGEST &&
      Number(env.OPENROUTER_LONG_CONTEXT_TIMEOUT_MS) >
        DEFAULT_CASCADE_DEADLINE_MS
    ) {
      resolvedDeadlineAt =
        Date.now() + Number(env.OPENROUTER_LONG_CONTEXT_TIMEOUT_MS);
    } else {
      resolvedDeadlineAt = Date.now() + DEFAULT_CASCADE_DEADLINE_MS;
    }

    for (const provider of candidates) {
      if (Date.now() >= resolvedDeadlineAt) {
        break;
      }
      if (signal && signal.aborted) {
        break;
      }
      if (!this.isProviderConfigured(provider)) {
        continue;
      }

      const breaker = this.breakers[provider];
      if (breaker && !breaker.isAvailable()) {
        continue;
      }
      if (breaker && typeof breaker.tryAcquireProbe === "function") {
        if (!breaker.tryAcquireProbe()) {
          continue;
        }
      }

      if (!isVip && userId && CLOUD_FALLBACK_PROVIDERS.has(provider)) {
        if (fallbackQuotaExhausted) {
          if (breaker && typeof breaker.releaseProbe === "function") {
            breaker.releaseProbe();
          }
          continue;
        }
        if (!fallbackReservedForCall) {
          const reservation = await this.checkAndReserveFallbackQuota(userId);
          if (reservation && Number.isFinite(reservation.limit)) {
            fallbackQuotaLimit = reservation.limit;
          }
          if (!reservation || !reservation.allowed) {
            fallbackQuotaExhausted = true;
            if (breaker && typeof breaker.releaseProbe === "function") {
              breaker.releaseProbe();
            }
            continue;
          }
          fallbackReservedForCall = true;
        }
      }

      const startTime = Date.now();
      try {
        let result = null;

        const providerTimeoutMs = resolveProviderTimeout(
          provider,
          config,
          taskType,
        );
        const deadlineSignal = createDeadlineSignal(resolvedDeadlineAt);
        result = await callWithTimeout(
          async (providerSignal) => {
            const attemptParams = {
              taskType,
              parts: safeParts,
              history,
              systemInstruction,
              config,
              message,
              signal: providerSignal,
              deadlineAt: resolvedDeadlineAt,
            };
            if (provider === "gemini") {
              return await this._callGemini(attemptParams);
            } else if (provider === "groq") {
              return await this._callGroq({
                ...attemptParams,
                prompt: safePrompt,
              });
            } else if (provider === "openrouter") {
              return await this._callOpenRouter({
                ...attemptParams,
                prompt: safePrompt,
              });
            } else if (provider === "ollama") {
              return await this._callOllama({
                prompt: safePrompt,
                history,
                systemInstruction,
                config,
                signal: providerSignal,
                deadlineAt: resolvedDeadlineAt,
              });
            }
            return null;
          },
          providerTimeoutMs,
          deadlineSignal && signal
            ? AbortSignal.any([deadlineSignal, signal])
            : deadlineSignal || signal || null,
          provider,
        );

        const hasText =
          result && typeof result.text === "string" && result.text.length > 0;
        if (!hasText) {
          if (breaker && typeof breaker.releaseProbe === "function") {
            breaker.releaseProbe();
          } else if (breaker) {
            breaker.probeInFlight = false;
          }
          lastError = new ExternalAPIError(
            "Provider " + provider + " mengembalikan hasil kosong.",
            { provider: provider },
          );
          continue;
        }
        if (
          result &&
          typeof result.text === "string" &&
          result.text.length > 0
        ) {
          const latencyMs = Date.now() - startTime;
          if (breaker) breaker.recordSuccess(latencyMs);

          return {
            ...result,
            latencyMs,
            taskType,
            toString() {
              return this.text;
            },
          };
        }
      } catch (err) {
        const latencyMs = Date.now() - startTime;
        if (breaker) breaker.recordFailure(err);
        lastError = err;
        logger.warn(
          `[AiEnsembleRouter] Provider ${provider} gagal untuk ${taskType} (${latencyMs}ms): ${err.message}. Mencoba failover...`,
        );
      }
    }

    if (fallbackQuotaExhausted) {
      const targetLang =
        lang ||
        message?.locale ||
        (userId && languageManager.userCache?.get?.(String(userId))?.lang) ||
        languageManager.default;
      const localizedFallbackQuotaMessage = languageManager.translateSync(
        targetLang,
        "ai.fallbackQuotaExhausted",
        { limit: fallbackQuotaLimit },
      );
      return {
        text: localizedFallbackQuotaMessage,
        provider: "system",
        model: null,
        fallbackQuotaExhausted: true,
        isPremiumRestricted: false,
        latencyMs: 0,
        taskType,
        toString() {
          return this.text;
        },
      };
    }

    // Jika seluruh provider di dalam kandidat gagal atau tidak tersedia,
    // degrade secara mulus dengan balasan ramah dari kamus i18n lokal.
    logger.warn(
      `[AiEnsembleRouter] Semua provider AI gagal untuk ${taskType} (${lastError ? lastError.message : "no provider"}). Menggunakan balasan fallback i18n.`,
    );

    const fallbackText = languageManager.translateSync(
      languageManager.default,
      "ai_fallback",
    );

    return {
      text: fallbackText,
      provider: "fallback",
      model: null,
      latencyMs: 0,
      taskType,
      toString() {
        return this.text;
      },
    };
  }

  /**
   * Eksekusi panggilan ke Google Gemini API
   * @private
   */
  // ==========================================================================
  // PRIVATE METHODS
  // ==========================================================================

  /**
   * Eksekusi panggilan ke Google Gemini API.
   * Menyuntikkan system instruction sebagai prefix part jika ada.
   * @private
   * @param {Object} params
   * @param {Array<Object>} params.parts - Content parts untuk Gemini
   * @param {Array<Object>} params.history - Riwayat percakapan
   * @param {string} [params.systemInstruction] - System instruction/persona
   * @param {Object} params.config - Konfigurasi generation
   * @param {Object} [params.message] - Discord message untuk function calling
   * @returns {Promise<{text: string, provider: string, model: string}>}
   */
  async _callGemini({
    parts,
    history,
    systemInstruction,
    config,
    message,
    signal,
  }) {
    const selectedModel = env.GEMINI_MODEL || "gemini-2.5-flash";
    const geminiConfig = { ...(config || {}) };
    if (systemInstruction && geminiConfig.systemInstruction === undefined) {
      geminiConfig.systemInstruction = systemInstruction;
    }
    if (signal && geminiConfig.abortSignal === undefined) {
      geminiConfig.abortSignal = signal;
    }
    const normalizedHistory = [];
    if (Array.isArray(history)) {
      for (const h of history) {
        if (!h || typeof h !== "object" || !h.role) continue;
        const role = h.role === "assistant" ? "model" : h.role;
        if (Array.isArray(h.parts) && h.parts.length > 0) {
          normalizedHistory.push({ ...h, role });
        } else if (typeof h.content === "string" && h.content.length > 0) {
          normalizedHistory.push({
            role,
            parts: [{ text: h.content }],
          });
        }
      }
    }
    const text = await geminiClient.generate({
      parts,
      history: normalizedHistory,
      model: selectedModel,
      config: geminiConfig,
      message,
    });

    return {
      text: text.trim(),
      provider: "gemini",
      model: selectedModel,
    };
  }

  /**
   * Eksekusi panggilan ke Groq Cloud API
   * @private
   */
  async _callGroq({
    prompt,
    parts,
    history = [],
    systemInstruction,
    config = {},
    signal,
    deadlineAt,
  }) {
    if (!env.GROQ_API_KEY)
      throw new SystemError("GROQ_API_KEY tidak dikonfigurasi.");

    const messages = [];

    if (systemInstruction) {
      messages.push({ role: "system", content: systemInstruction });
    }

    for (const h of history) {
      const role = h.role === "model" ? "assistant" : "user";
      const content =
        typeof h.content === "string"
          ? h.content
          : Array.isArray(h.parts)
            ? h.parts.map((p) => p.text || "").join(" ")
            : "";
      if (content) messages.push({ role, content });
    }

    const currentContent =
      prompt || parts.map((p) => p.text || "").join(" ") || "";
    messages.push({ role: "user", content: currentContent });

    const executeRequest = async (targetModel, requestSignal) => {
      try {
        return await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${env.GROQ_API_KEY}`,
          },
          signal: requestSignal,
          body: JSON.stringify({
            model: targetModel,
            messages,
            temperature: config.temperature ?? 0.7,
            max_tokens: config.maxOutputTokens ?? 1024,
          }),
        });
      } catch (err) {
        if (
          isTimeoutError(err, null) ||
          (requestSignal && requestSignal.aborted)
        ) {
          throw new ExternalAPIError(
            `Groq timeout untuk model ${targetModel}.`,
            { provider: "groq", model: targetModel },
            err,
          );
        }
        throw new ExternalAPIError(
          `Gagal menghubungi Groq API untuk model ${targetModel}: ${err.message}`,
          { provider: "groq", model: targetModel },
          err,
        );
      }
    };

    const candidateModels = [
      env.GROQ_MODEL || "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "llama-3.2-1b-preview",
    ];

    let lastGroqStatus = null;
    let lastGroqErr = "";
    let rawJson = null;
    let successfulModel = null;

    for (const targetModel of candidateModels) {
      if (deadlineAt && Date.now() >= deadlineAt) {
        break;
      }
      if (signal && signal.aborted) {
        throw new ExternalAPIError("Groq timeout: sinyal percobaan terabort.", {
          provider: "groq",
          model: targetModel,
        });
      }
      const modelTimeout = createTimeoutSignal(
        resolveProviderTimeout("groq", config),
        signal || null,
      );
      let res;
      try {
        res = await executeRequest(targetModel, modelTimeout.signal);
        if (res.ok) {
          rawJson = await res.json();
          successfulModel = targetModel;
          break;
        }
        lastGroqStatus = res.status;
        lastGroqErr = await res.text().catch(() => "");
      } catch (err) {
        const timedOut = modelTimeout.timedOut || isTimeoutError(err, null);
        if (timedOut) {
          throw new ExternalAPIError(
            `Groq timeout untuk model ${targetModel}.`,
            { provider: "groq", model: targetModel },
            err,
          );
        }
        throw err;
      } finally {
        modelTimeout.cleanup();
      }
      const isDecommissioned =
        lastGroqErr.includes("decommissioned") ||
        lastGroqErr.includes("no longer supported");
      if (res.status === 404 || (res.status === 400 && isDecommissioned)) {
        logger.info(
          `[AiEnsembleRouter] Model Groq ${targetModel} tidak tersedia (${res.status}), mencoba model cadangan berikutnya...`,
        );
        continue;
      }
      throw new ExternalAPIError(
        `Groq HTTP ${res.status}: ${lastGroqErr.slice(0, 200)}`,
      );
    }

    if (!rawJson) {
      throw new ExternalAPIError(
        `Groq HTTP ${lastGroqStatus || 500}: ${lastGroqErr.slice(0, 200) || "Semua model Groq kandidat tidak ditemukan"}`,
      );
    }

    const normalized = normalizeAiResponse("groq", rawJson);

    return {
      text: normalized.content.trim(),
      provider: "groq",
      model: successfulModel || candidateModels[0],
      usage: normalized.tokenUsage,
    };
  }

  /**
   * Eksekusi panggilan ke OpenRouter API dengan cascade model otomatis
   * @private
   */
  async _callOpenRouter({
    taskType = TASK_TYPES.GENERAL_CHAT,
    prompt,
    parts,
    history = [],
    systemInstruction,
    config = {},
    message = null,
    signal,
    deadlineAt,
  }) {
    if (!env.OPENROUTER_API_KEY)
      throw new SystemError("OPENROUTER_API_KEY tidak dikonfigurasi.");

    const candidateModels = this.getOpenRouterCandidateModels(taskType);
    const openAiTools = normalizeOpenAiTools(config.tools);
    let lastErr = null;
    let lastStatus = 0;

    for (const targetModel of candidateModels) {
      if (deadlineAt && Date.now() >= deadlineAt) {
        break;
      }
      const isStealth = String(targetModel).startsWith("stealth/");
      const sanitize = (s) => (isStealth ? redactSensitiveForStealth(s) : s);

      const messages = [];
      if (systemInstruction) {
        messages.push({
          role: "system",
          content: sanitize(String(systemInstruction)),
        });
      }

      for (const h of history) {
        const role = h.role === "model" ? "assistant" : "user";
        const content =
          typeof h.content === "string"
            ? h.content
            : Array.isArray(h.parts)
              ? h.parts.map((p) => p.text || "").join(" ")
              : "";
        if (content) messages.push({ role, content: sanitize(content) });
      }

      messages.push({
        role: "user",
        content: buildOpenRouterUserContent(prompt, parts, isStealth),
      });

      const buildRequestBody = (includeTools) => {
        const body = {
          model: targetModel,
          messages,
          temperature: config.temperature ?? 0.7,
          max_tokens: Math.max(config.maxOutputTokens ?? 1024, 256),
        };
        if (config.responseFormat) {
          body.response_format = config.responseFormat;
        }
        if (includeTools && openAiTools && openAiTools.length > 0) {
          body.tools = openAiTools;
          if (config.toolChoice !== undefined) {
            body.tool_choice = config.toolChoice;
          }
        }
        return body;
      };

      const timeout = createTimeoutSignal(
        resolveProviderTimeout("openrouter", config, taskType),
        signal || null,
      );
      const timeoutId = timeout.signal;

      try {
        const baseUrl =
          env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";
        const sendChat = (bodyPayload) =>
          fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
              "HTTP-Referer": "https://github.com/Aryandita/Naura-Hoshino-V2",
              "X-Title": "Naura Hoshino V2",
            },
            signal: timeoutId,
            body: JSON.stringify(bodyPayload),
          });

        let res = await sendChat(buildRequestBody(true));

        if (!res.ok) {
          lastStatus = res.status;
          const errText = await res.text().catch(() => "");
          if (
            res.status === 400 &&
            openAiTools &&
            /tool|function/i.test(errText)
          ) {
            res = await sendChat(buildRequestBody(false));
          }
          if (!res.ok) {
            const prevStatus = lastStatus;
            lastStatus = res.status;
            const retryErrText =
              res.status === prevStatus
                ? errText
                : await res.text().catch(() => "");
            if (res.status === 404 || res.status === 410) {
              this.markOpenRouterModelCooldown(
                targetModel,
                OPENROUTER_RETIRED_COOLDOWN_MS,
              );
            } else if (res.status === 429) {
              this.markOpenRouterModelCooldown(
                targetModel,
                OPENROUTER_RATELIMIT_COOLDOWN_MS,
              );
            }
            logger.warn(
              `[AiEnsembleRouter] Model OpenRouter ${targetModel} gagal (HTTP ${res.status}): ${retryErrText.slice(0, 100)}. Mencoba model berikutnya...`,
            );
            continue;
          }
        }

        let rawJson = await res.json();
        let normalized = normalizeAiResponse("openrouter", rawJson);

        let toolRound = 0;
        while (
          normalized.toolCalls.length > 0 &&
          message &&
          toolRound < 2 &&
          (!deadlineAt || Date.now() < deadlineAt)
        ) {
          toolRound++;
          const { dispatchFunction } = require("./functionDispatcher");
          const rawChoiceMsg = rawJson?.choices?.[0]?.message;
          const rawToolCalls = Array.isArray(rawChoiceMsg?.tool_calls)
            ? rawChoiceMsg.tool_calls
            : [];
          messages.push({
            role: "assistant",
            content: rawChoiceMsg?.content || null,
            tool_calls: rawToolCalls,
          });
          for (let idx = 0; idx < normalized.toolCalls.length; idx++) {
            const call = normalized.toolCalls[idx];
            const rawCallId =
              rawToolCalls[idx]?.id || `call_${toolRound}_${idx}`;
            const fnResult = await dispatchFunction(
              call.name,
              call.args,
              message,
            );
            messages.push({
              role: "tool",
              tool_call_id: rawCallId,
              content: JSON.stringify(fnResult ?? {}),
            });
          }
          const followUpRes = await sendChat(buildRequestBody(false));
          if (!followUpRes.ok) {
            break;
          }
          rawJson = await followUpRes.json();
          normalized = normalizeAiResponse("openrouter", rawJson);
        }

        const finalText = normalized.content ? normalized.content.trim() : "";

        if (!finalText) {
          const reasonHint =
            normalized.reasoning && normalized.reasoning.trim().length > 0
              ? "hanya mengembalikan reasoning tanpa konten final"
              : "mengembalikan konten kosong";
          logger.warn(
            `[AiEnsembleRouter] Model OpenRouter ${targetModel} ${reasonHint}. Mencoba model berikutnya...`,
          );
          continue;
        }

        return {
          text: finalText,
          provider: "openrouter",
          model: targetModel,
          usage: normalized.tokenUsage,
          reasoning: normalized.reasoning,
        };
      } catch (err) {
        lastErr = err;
        logger.warn(
          `[AiEnsembleRouter] Error jaringan model OpenRouter ${targetModel}: ${err.message}. Mencoba model berikutnya...`,
        );
      } finally {
        timeout.cleanup();
      }
    }

    throw new ExternalAPIError(
      `Seluruh model cascade OpenRouter gagal (HTTP ${lastStatus}): ${lastErr?.message || "Semua model tidak merespons"}`,
      { provider: "openrouter", models: candidateModels },
      lastErr,
    );
  }

  /**
   * Eksekusi panggilan ke Ollama Lokal (Fallback Offline)
   * @private
   */
  async _callOllama({
    prompt,
    history = [],
    systemInstruction,
    config = {},
    signal,
  }) {
    const baseUrl = env.OLLAMA_BASE_URL || "http://localhost:11434";
    const model = env.OLLAMA_MODEL || "llama3.1";

    const messages = [];
    if (systemInstruction) {
      messages.push({ role: "system", content: systemInstruction });
    }

    for (const h of history) {
      const role = h.role === "model" ? "assistant" : "user";
      const content =
        typeof h.content === "string"
          ? h.content
          : Array.isArray(h.parts)
            ? h.parts.map((p) => p.text || "").join(" ")
            : "";
      if (content) messages.push({ role, content });
    }

    messages.push({ role: "user", content: prompt });

    const timeout = createTimeoutSignal(
      resolveProviderTimeout("ollama", config),
      signal || null,
    );

    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: timeout.signal,
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          options: {
            temperature: config.temperature ?? 0.7,
          },
        }),
      });

      if (!res.ok) {
        throw new ExternalAPIError(`Ollama HTTP ${res.status}`);
      }

      const rawJson = await res.json();
      const normalized = normalizeAiResponse("ollama", rawJson);

      return {
        text: normalized.content.trim(),
        provider: "ollama",
        model,
        usage: normalized.tokenUsage,
      };
    } catch (err) {
      if (err instanceof DomainError) throw err;
      throw new ExternalAPIError(
        `Gagal menghubungi Ollama: ${err.message}`,
        { provider: "ollama", model },
        err,
      );
    } finally {
      timeout.cleanup();
    }
  }

  /**
   * Mengembalikan status metrik seluruh circuit breaker untuk telemetri Web Dashboard
   * @returns {Object}
   */
  getTelemetry() {
    const status = {};
    for (const [key, breaker] of Object.entries(this.breakers)) {
      status[key] = {
        configured: this.isProviderConfigured(key),
        ...breaker.getMetrics(),
      };
    }
    return {
      providers: status,
      routingMap: this.routingMap,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Reset seluruh circuit breaker ke kondisi awal (untuk unit test)
   */
  resetBreakers() {
    for (const breaker of Object.values(this.breakers)) {
      breaker.reset();
    }
  }

  /**
   * Mengambil daftar seluruh persona AI yang tersedia
   * @returns {Object}
   */
  getAvailablePersonas() {
    return PERSONAS;
  }

  /**
   * Menyusun prompt konteks dengan persona kustom
   * @param {string} personaKey - Kunci persona ('tsundere', 'kuudere', 'gamer', 'butler', 'default')
   * @param {string} [basePrompt=''] - Prompt dasar atau konteks sebelumnya
   * @returns {string} Prompt yang telah disuntikkan persona
   */
  formatPersonaPrompt(personaKey, basePrompt = "") {
    const persona = PERSONAS[personaKey] || PERSONAS.default;
    const modifier = `[Instruksi Persona: ${persona.name}]\n${persona.promptModifier}\n\n`;
    return `${modifier}${basePrompt}`.trim();
  }

  /**
   * Memeriksa kuota harian turn chat AI pengguna.
   * Memberikan akses UNLIMITED untuk Owner dan VIP Tier 2 ke atas.
   *
   * @param {string} userId - Snowflake Discord user ID
   * @returns {Promise<{allowed: boolean, remaining: number, isUnlimited: boolean, used?: number, limit?: number, tier?: string}>}
   */
  async checkUserQuota(userId) {
    if (!userId) {
      return { allowed: false, remaining: 0, isUnlimited: false, tier: "none" };
    }

    const uid = String(userId);
    const isOwner = Array.isArray(env.OWNER_IDS) && env.OWNER_IDS.includes(uid);
    if (isOwner) {
      return {
        allowed: true,
        remaining: Infinity,
        isUnlimited: true,
        tier: "owner",
      };
    }

    let profile = null;
    try {
      const cacheManager = require("../managers/cacheManager");
      if (typeof cacheManager.getUserProfile === "function") {
        profile = await cacheManager.getUserProfile(uid);
      }
    } catch (_) {}

    const isVipTier2Plus = Boolean(
      profile &&
      profile.isPremium &&
      profile.premiumUntil &&
      new Date(profile.premiumUntil) > new Date() &&
      ["tier2", "friends", "tier3", "vip"].includes(profile.premium_tier),
    );

    if (isVipTier2Plus) {
      return {
        allowed: true,
        remaining: Infinity,
        isUnlimited: true,
        tier: profile.premium_tier,
      };
    }

    const isTier1 = Boolean(
      profile &&
      profile.isPremium &&
      profile.premiumUntil &&
      new Date(profile.premiumUntil) > new Date(),
    );

    const limit = isTier1 ? 100 : 25;
    const dateKey = new Date().toISOString().slice(0, 10);
    const quotaKey = `ai_chat_quota:${uid}:${dateKey}`;

    let used = 0;
    try {
      const redisManager = require("../managers/redisManager");
      if (redisManager && redisManager.isReady) {
        const val = await redisManager.getCache(quotaKey);
        used = parseInt(val || "0", 10);
      } else if (this._inMemoryQuota && this._inMemoryQuota.has(quotaKey)) {
        used = this._inMemoryQuota.get(quotaKey);
      }
    } catch (_) {}

    const remaining = Math.max(0, limit - used);
    return {
      allowed: remaining > 0,
      remaining,
      isUnlimited: false,
      used,
      limit,
      tier:
        isVipTier2Plus || isTier1 ? profile?.premium_tier || "tier1" : "free",
    };
  }

  /**
   * Mengonsumsi kuota chat harian pengguna jika bukan unlimited.
   *
   * @param {string} userId
   * @returns {Promise<{allowed: boolean, remaining: number, isUnlimited: boolean}>}
   */
  async consumeUserQuota(userId) {
    const quotaStatus = await this.checkUserQuota(userId);
    if (quotaStatus.isUnlimited) {
      return { allowed: true, remaining: Infinity, isUnlimited: true };
    }
    if (!userId) {
      return { allowed: false, remaining: 0, isUnlimited: false };
    }

    const uid = String(userId);
    const dateKey = new Date().toISOString().slice(0, 10);
    const quotaKey = `ai_chat_quota:${uid}:${dateKey}`;
    const limit = quotaStatus.limit || 25;

    let newUsed = null;
    try {
      const redisManager = require("../managers/redisManager");
      if (
        redisManager &&
        redisManager.isReady &&
        typeof redisManager.increment === "function"
      ) {
        newUsed = await redisManager.increment(quotaKey, 86400);
      }
    } catch (_) {}
    if (newUsed === null || newUsed === undefined || Number.isNaN(newUsed)) {
      if (!this._inMemoryQuota) this._inMemoryQuota = new Map();
      newUsed = (this._inMemoryQuota.get(quotaKey) || 0) + 1;
      this._inMemoryQuota.set(quotaKey, newUsed);
    }
    newUsed = Number(newUsed);

    if (newUsed > limit) {
      return {
        allowed: false,
        remaining: Math.max(0, limit - newUsed),
        isUnlimited: false,
        used: newUsed,
        limit,
        tier: quotaStatus.tier,
      };
    }

    const newRemaining = Math.max(0, limit - newUsed);
    return {
      allowed: true,
      remaining: newRemaining,
      isUnlimited: false,
      used: newUsed,
      limit,
    };
  }

  _getFallbackQuotaLimit() {
    const parsed = Number(env.AI_FREE_FALLBACK_DAILY_LIMIT);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 10;
  }

  _pruneInMemoryFallbackQuota(dateKey) {
    if (
      !this._inMemoryFallbackQuota ||
      this._inMemoryFallbackQuota.size === 0
    ) {
      return;
    }
    const suffix = `:${dateKey}`;
    for (const key of this._inMemoryFallbackQuota.keys()) {
      if (!String(key).endsWith(suffix)) {
        this._inMemoryFallbackQuota.delete(key);
      }
    }
  }

  async _isFallbackQuotaExempt(userId) {
    if (!userId) return { exempt: true, tier: "system" };
    const uid = String(userId);
    const isOwner = Array.isArray(env.OWNER_IDS) && env.OWNER_IDS.includes(uid);
    if (isOwner) {
      return { exempt: true, tier: "owner" };
    }

    let profile = null;
    try {
      const cacheManager = require("../managers/cacheManager");
      if (typeof cacheManager.getUserProfile === "function") {
        profile = await cacheManager.getUserProfile(uid);
      }
    } catch (_) {}

    const hasActivePremium = Boolean(
      profile &&
      profile.isPremium &&
      profile.premiumUntil &&
      new Date(profile.premiumUntil) > new Date(),
    );
    if (hasActivePremium) {
      return { exempt: true, tier: profile.premium_tier || "premium" };
    }

    return { exempt: false, tier: "free" };
  }

  /**
   * Memeriksa sisa kuota fallback cloud AI (Gemini/Groq) harian untuk user Free.
   * Memberikan akses unlimited untuk Owner dan member Premium/VIP.
   *
   * @param {string} userId
   * @returns {Promise<{allowed: boolean, remaining: number, isUnlimited: boolean, used?: number, limit?: number, tier?: string}>}
   */
  async checkFallbackQuota(userId) {
    const limit = this._getFallbackQuotaLimit();
    if (!userId) {
      return {
        allowed: true,
        remaining: Infinity,
        isUnlimited: true,
        used: 0,
        limit,
        tier: "system",
      };
    }

    const exemption = await this._isFallbackQuotaExempt(userId);
    if (exemption.exempt) {
      return {
        allowed: true,
        remaining: Infinity,
        isUnlimited: true,
        tier: exemption.tier,
      };
    }

    const uid = String(userId);
    const dateKey = new Date().toISOString().slice(0, 10);
    const quotaKey = `ai_fallback_quota:${uid}:${dateKey}`;

    let used = 0;
    try {
      const redisManager = require("../managers/redisManager");
      if (
        redisManager &&
        redisManager.isReady &&
        typeof redisManager.getCache === "function"
      ) {
        const val = await redisManager.getCache(quotaKey);
        used = parseInt(val || "0", 10) || 0;
      } else if (this._inMemoryFallbackQuota) {
        this._pruneInMemoryFallbackQuota(dateKey);
        if (this._inMemoryFallbackQuota.has(quotaKey)) {
          used = this._inMemoryFallbackQuota.get(quotaKey) || 0;
        }
      }
    } catch (_) {}

    const remaining = Math.max(0, limit - used);
    return {
      allowed: remaining > 0,
      remaining,
      isUnlimited: false,
      used,
      limit,
      tier: "free",
    };
  }

  /**
   * Memeriksa dan mereservasi 1 unit kuota fallback cloud AI secara atomik.
   *
   * @param {string} userId
   * @returns {Promise<{allowed: boolean, remaining: number, isUnlimited: boolean, used?: number, limit?: number, tier?: string}>}
   */
  async checkAndReserveFallbackQuota(userId) {
    const limit = this._getFallbackQuotaLimit();
    if (!userId) {
      return {
        allowed: true,
        remaining: Infinity,
        isUnlimited: true,
        used: 0,
        limit,
        tier: "system",
      };
    }

    const exemption = await this._isFallbackQuotaExempt(userId);
    if (exemption.exempt) {
      return {
        allowed: true,
        remaining: Infinity,
        isUnlimited: true,
        tier: exemption.tier,
      };
    }

    const uid = String(userId);
    const dateKey = new Date().toISOString().slice(0, 10);
    const quotaKey = `ai_fallback_quota:${uid}:${dateKey}`;

    let handledByRedis = false;
    try {
      const redisManager = require("../managers/redisManager");
      if (
        redisManager &&
        redisManager.isReady &&
        typeof redisManager.increment === "function"
      ) {
        const rawUsed = await redisManager.increment(quotaKey, 86400);
        if (
          rawUsed !== null &&
          rawUsed !== undefined &&
          !Number.isNaN(rawUsed)
        ) {
          handledByRedis = true;
          const newUsed = Number(rawUsed);
          if (newUsed > limit) {
            try {
              if (
                redisManager.client &&
                typeof redisManager.client.decr === "function"
              ) {
                await redisManager.client.decr(quotaKey);
              } else if (typeof redisManager.setCache === "function") {
                await redisManager.setCache(quotaKey, limit, 86400);
              }
            } catch (_) {}
            return {
              allowed: false,
              remaining: 0,
              isUnlimited: false,
              used: limit,
              limit,
              tier: "free",
            };
          }
          return {
            allowed: true,
            remaining: Math.max(0, limit - newUsed),
            isUnlimited: false,
            used: newUsed,
            limit,
            tier: "free",
          };
        }
      }
    } catch (_) {}

    if (!handledByRedis) {
      if (!this._inMemoryFallbackQuota) {
        this._inMemoryFallbackQuota = new Map();
      }
      this._pruneInMemoryFallbackQuota(dateKey);
      const current = this._inMemoryFallbackQuota.get(quotaKey) || 0;
      if (current >= limit) {
        return {
          allowed: false,
          remaining: 0,
          isUnlimited: false,
          used: current,
          limit,
          tier: "free",
        };
      }
      const newUsed = current + 1;
      this._inMemoryFallbackQuota.set(quotaKey, newUsed);
      return {
        allowed: true,
        remaining: Math.max(0, limit - newUsed),
        isUnlimited: false,
        used: newUsed,
        limit,
        tier: "free",
      };
    }

    return {
      allowed: false,
      remaining: 0,
      isUnlimited: false,
      used: limit,
      limit,
      tier: "free",
    };
  }

  /**
   * Mengambil metrik circuit breaker semua provider.
   * @returns {Object<string, {name: string, state: string, failureCount: number, totalRequests: number, successCount: number, avgLatencyMs: number}>}
   */
  getCircuitBreakerMetrics() {
    const metrics = {};
    for (const [name, breaker] of Object.entries(this.breakers)) {
      metrics[name] = breaker.getMetrics();
    }
    return metrics;
  }
}

// ============================================================================
// EXPORTS
// ============================================================================

/**
 * Singleton instance AiEnsembleRouter dengan constants ter-attach.
 * @type {AiEnsembleRouter & {TASK_TYPES: typeof TASK_TYPES, PERSONAS: typeof PERSONAS, AiEnsembleRouter: typeof AiEnsembleRouter, CircuitBreaker: typeof CircuitBreaker}}
 */
const ensembleRouter = new AiEnsembleRouter();
ensembleRouter.PROVIDER_TIMEOUT_MS = PROVIDER_TIMEOUT_MS;
ensembleRouter.DEFAULT_CASCADE_DEADLINE_MS = DEFAULT_CASCADE_DEADLINE_MS;
ensembleRouter.TASK_TYPES = TASK_TYPES;
ensembleRouter.PERSONAS = PERSONAS;
ensembleRouter.AiEnsembleRouter = AiEnsembleRouter;
ensembleRouter.CircuitBreaker = CircuitBreaker;

module.exports = ensembleRouter;
