"use strict";

// ==========================================
// KLIEN GEMINI TUNGGAL
// ==========================================
// Sebelum berkas ini ada, repo memuat DUA SDK Gemini sekaligus:
//   - @google/generative-ai  dipakai plugin/ai/aiRouterManager.js
//   - @google/genai          dipakai src/utils/aiAutomodHelper.js
//
// Keduanya punya bentuk respons yang berbeda, dan perbedaan itu sempat
// menimbulkan bug diam: aiAutomodHelper.js memanggil `response.text?.()`
// padahal di @google/genai `text` adalah getter bernilai string.
//
// Mulai sekarang SDK Gemini hanya boleh disentuh dari berkas ini.

const env = require("../config/env");
const { logger } = require("../managers/logger");
const { stripThinkingArtifacts } = require("../adapters/aiBoundaryAdapter");
const {
  SystemError,
  ExternalAPIError,
  ValidationError,
} = require("../errors/DomainError");

const DEFAULT_MODEL = env.GEMINI_MODEL || "gemini-2.5-flash";

/**
 * Cek apakah model Gemini mendukung parameter `thinkingConfig`.
 * Model lama (mis. gemini-2.0-flash, gemini-1.5-flash) menolak field ini dengan HTTP 400.
 * @param {string} model
 * @returns {boolean}
 */
function supportsThinkingConfig(model) {
  return /gemini-2\.5|gemini-3|-thinking/i.test(String(model || ""));
}

const GEMINI_TIMEOUT_MS = 15000;
const GROQ_FALLBACK_TIMEOUT_MS = 12000;

function resolveAttemptTimeoutMs(config, timeoutMs, defaultMs) {
  const candidates = [timeoutMs, config?.providerTimeoutMs, config?.timeoutMs];
  for (const value of candidates) {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return defaultMs;
}

function createGeminiTimeoutSignal(timeoutMs, parentSignal) {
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

function isGeminiTimeoutError(err, timeoutState) {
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

let cachedClient = null;
let clientResolved = false;

/**
 * Ambil instance GoogleGenAI.
 *
 * SDK sengaja di-require di dalam fungsi, bukan di puncak berkas. Proses yang
 * tidak pernah memakai AI (misalnya shard yang hanya melayani musik) jadi tidak
 * ikut menanggung biaya parsing modul saat boot.
 *
 * @returns {object|null} null bila GEMINI_API tidak dikonfigurasi.
 */
function getClient() {
  if (clientResolved) return cachedClient;
  clientResolved = true;

  if (!env.GEMINI_API) {
    logger.warn(
      "[Gemini] GEMINI_API tidak dikonfigurasi. Seluruh jalur Gemini dinonaktifkan.",
    );
    cachedClient = null;
    return null;
  }

  try {
    const { GoogleGenAI } = require("@google/genai");
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API });
    logger.info("[Gemini] SDK @google/genai dimuat.");
  } catch (e) {
    logger.error("[Gemini] Gagal memuat SDK @google/genai:", e.message);
    cachedClient = null;
  }

  return cachedClient;
}

/** Apakah jalur Gemini bisa dipakai sama sekali. */
function isAvailable() {
  return Boolean(getClient());
}

/**
 * Ambil teks dari respons SDK dengan aman.
 *
 * Bentuk respons berbeda antar versi SDK, jadi ketiga kemungkinan ditangani:
 * getter string (@google/genai), fungsi (SDK lama), dan pembacaan langsung
 * dari candidates sebagai jaring pengaman terakhir.
 *
 * @param {object} response
 * @returns {string}
 */
function extractText(response) {
  if (!response) return "";

  const parts = response?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts) && parts.length > 0) {
    const joined = parts
      .map((p) =>
        p && typeof p.text === "string" && p.thought !== true ? p.text : "",
      )
      .join("");
    return stripThinkingArtifacts(joined);
  }

  const value = response.text;
  if (typeof value === "string") return stripThinkingArtifacts(value);
  if (typeof value === "function") {
    try {
      return stripThinkingArtifacts(String(value.call(response) || ""));
    } catch (err) {
      logger.debug(
        "[geminiClient:extractText] Galat pada rutinitas aplikasi: " +
          (err?.message || err),
      );
    }
  }

  return "";
}

/**
 * Satu panggilan generateContent.
 *
 * Riwayat percakapan dikirim sebagai bagian dari `contents`, bukan lewat
 * objek chat tersendiri. Hasilnya setara dengan startChat() pada SDK lama,
 * tetapi tanpa menyimpan state di sisi klien.
 *
 * @param {object} opts
 * @param {Array<object>} opts.parts - Bagian isi pesan: { text } dan/atau { inlineData }.
 * @param {Array<object>} [opts.history] - Riwayat format { role: 'user'|'model', parts: [{ text }] }.
 * @param {string} [opts.model]
 * @param {object} [opts.config] - Diteruskan apa adanya ke SDK (maxOutputTokens, temperature, dsb).
 * @param {object} [opts.message] - Objek message discord untuk dispatcher.
 * @param {AbortSignal} [opts.signal] - Sinyal abort dari pemanggil (router/provider attempt).
 * @param {string} [opts.systemInstruction] - Instruksi sistem; diteruskan ke config.systemInstruction SDK, bukan user parts.
 * @param {number} [opts.timeoutMs] - Timeout percobaan ini dalam ms (default 15000).
 * @returns {Promise<string>} Teks jawaban yang sudah di-trim.
 * @throws {Error} Bila GEMINI_API kosong atau jawaban Gemini kosong.
 */
async function generate({
  parts,
  history = [],
  model = DEFAULT_MODEL,
  config,
  message,
  signal,
  systemInstruction,
  timeoutMs,
} = {}) {
  const client = getClient();
  if (!client) throw new SystemError("GEMINI_API tidak dikonfigurasi.");

  if (!Array.isArray(parts) || parts.length === 0) {
    throw new ValidationError("generate() membutuhkan minimal satu part.");
  }

  const safeHistory = Array.isArray(history)
    ? history.filter((h) => h && h.role && h.parts)
    : [];
  const contents = [...safeHistory, { role: "user", parts }];

  const attemptTimeoutMs = resolveAttemptTimeoutMs(
    config,
    timeoutMs,
    GEMINI_TIMEOUT_MS,
  );
  const parentSignal = signal || config?.abortSignal || null;
  const timeout = createGeminiTimeoutSignal(attemptTimeoutMs, parentSignal);
  const effectiveConfig = { ...(config || {}) };
  const effectiveSystemInstruction =
    systemInstruction || effectiveConfig.systemInstruction;
  delete effectiveConfig.timeoutMs;
  delete effectiveConfig.providerTimeoutMs;
  delete effectiveConfig.deadlineMs;
  delete effectiveConfig.cascadeDeadlineMs;
  if (effectiveSystemInstruction) {
    effectiveConfig.systemInstruction = effectiveSystemInstruction;
  }
  if (
    supportsThinkingConfig(model) &&
    effectiveConfig.thinkingConfig === undefined
  ) {
    effectiveConfig.thinkingConfig = { includeThoughts: false };
  }
  effectiveConfig.abortSignal = timeout.signal;

  try {
    let response;
    try {
      response = await client.models.generateContent({
        model,
        contents,
        config: effectiveConfig,
      });
    } catch (err) {
      if (isGeminiTimeoutError(err, timeout)) {
        throw new ExternalAPIError(
          "Gemini timeout setelah " + attemptTimeoutMs + "ms.",
          { provider: "gemini", timeoutMs: attemptTimeoutMs },
          err,
        );
      }
      if (env.GROQ_API_KEY) {
        logger.warn(
          "[Gemini -> Groq Failover] Gemini error (" +
            err.message +
            "), switching to Groq API...",
        );
        return await generateGroqFallback({
          parts,
          history,
          config: effectiveConfig,
          signal: timeout.signal,
          systemInstruction: effectiveSystemInstruction,
          timeoutMs: attemptTimeoutMs,
        });
      }
      throw err;
    }

    let loopCount = 0;
    while (
      response.functionCalls &&
      response.functionCalls.length > 0 &&
      message &&
      loopCount < 3
    ) {
      loopCount++;
      const { dispatchFunction } = require("./functionDispatcher");
      for (const call of response.functionCalls) {
        const fnResult = await dispatchFunction(call.name, call.args, message);
        contents.push({ role: "model", parts: [{ functionCall: call }] });
        contents.push({
          role: "user",
          parts: [
            { functionResponse: { name: call.name, response: fnResult } },
          ],
        });
      }

      try {
        response = await client.models.generateContent({
          model,
          contents,
          config: effectiveConfig,
        });
      } catch (err) {
        if (isGeminiTimeoutError(err, timeout)) {
          throw new ExternalAPIError(
            "Gemini timeout setelah " + attemptTimeoutMs + "ms.",
            { provider: "gemini", timeoutMs: attemptTimeoutMs },
            err,
          );
        }
        throw err;
      }
    }

    const text = extractText(response).trim();
    if (!text) {
      if (env.GROQ_API_KEY) {
        return await generateGroqFallback({
          parts,
          history,
          config: effectiveConfig,
          signal: timeout.signal,
          systemInstruction: effectiveSystemInstruction,
          timeoutMs: attemptTimeoutMs,
        });
      }
      throw new ExternalAPIError(
        "Respons Gemini kosong atau formatnya tidak dikenali.",
      );
    }

    return text;
  } finally {
    timeout.cleanup();
  }
}

/**
 * Fallback generator menggunakan Groq Cloud OpenAI-compatible endpoint.
 */
async function generateGroqFallback({
  parts,
  history = [],
  config,
  signal,
  systemInstruction,
  timeoutMs,
}) {
  if (!env.GROQ_API_KEY)
    throw new SystemError("GROQ_API_KEY tidak dikonfigurasi.");

  const messages = [];
  const effectiveSystemInstruction =
    systemInstruction || config?.systemInstruction;
  if (effectiveSystemInstruction) {
    messages.push({ role: "system", content: effectiveSystemInstruction });
  }

  for (const h of history) {
    const role = h.role === "model" ? "assistant" : "user";
    const content = h.parts?.map((p) => p.text || "").join(" ") || "";
    if (content) messages.push({ role, content });
  }

  const currentContent = parts.map((p) => p.text || "").join(" ") || "";
  messages.push({ role: "user", content: currentContent });

  const fallbackTimeoutMs = resolveAttemptTimeoutMs(
    config,
    timeoutMs,
    GROQ_FALLBACK_TIMEOUT_MS,
  );
  const parentSignal = signal || config?.abortSignal || null;
  const timeout = createGeminiTimeoutSignal(fallbackTimeoutMs, parentSignal);

  try {
    let res;
    try {
      res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + env.GROQ_API_KEY,
        },
        signal: timeout.signal,
        body: JSON.stringify({
          model: env.GROQ_MODEL || "llama-3.3-70b-versatile",
          messages,
          temperature: config?.temperature ?? 0.7,
          max_tokens: config?.maxOutputTokens ?? 1024,
        }),
      });
    } catch (err) {
      if (isGeminiTimeoutError(err, timeout)) {
        throw new ExternalAPIError(
          "Groq fallback timeout setelah " + fallbackTimeoutMs + "ms.",
          { provider: "groq", timeoutMs: fallbackTimeoutMs },
          err,
        );
      }
      throw err;
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new ExternalAPIError(
        "Groq API Error (" + res.status + "): " + errText,
      );
    }

    const data = await res.json();
    const text = stripThinkingArtifacts(
      data.choices?.[0]?.message?.content || "",
    );
    if (!text) throw new ExternalAPIError("Respons Groq kosong.");
    return text;
  } finally {
    timeout.cleanup();
  }
}

/**
 * Helper untuk pemanggilan satu teks sederhana dengan instruksi sistem.
 * @param {string} systemInstruction
 * @param {string} prompt
 * @returns {Promise<{ text: string }>}
 */
async function generateText(systemInstruction, prompt, options = {}) {
  const parts = [{ text: prompt }];
  const text = await generate({
    parts,
    history: options.history || [],
    model: options.model || DEFAULT_MODEL,
    config: options.config,
    message: options.message,
    signal: options.signal,
    systemInstruction,
    timeoutMs: options.timeoutMs,
  });
  return { text };
}

module.exports = {
  getClient,
  isAvailable,
  extractText,
  supportsThinkingConfig,
  generate,
  generateText,
  generateGroqFallback,
  DEFAULT_MODEL,
  GEMINI_TIMEOUT_MS,
  GROQ_FALLBACK_TIMEOUT_MS,
};
