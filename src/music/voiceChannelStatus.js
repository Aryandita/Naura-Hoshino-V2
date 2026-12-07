"use strict";

/**
 * Pengelola status teks + emoji GIF animasi Naura untuk Voice Channel Discord
 * (`PUT /channels/{id}/voice-status`), lengkap dengan deduplikasi per channel.
 *
 * @module src/music/voiceChannelStatus
 */

const ui = require("../config/ui");
const { logger } = require("../managers/logger");

const DISCORD_API = "https://discord.com/api/v10";
const MAX_VOICE_STATUS_LENGTH = 500;

/**
 * Definisi state status Voice Channel dengan rantai emoji GIF animasi Naura.
 */
const VOICE_STATUS_STATES = Object.freeze({
  playing: {
    emojis: ["naura_chirping", "naura_happy", "naura_cheers"],
    fallbackEmoji: "\ud83c\udfb5",
    format: (detail) => `Mendengarkan: ${detail || "Unknown Track"}`,
  },
  paused: {
    emojis: ["naura_thinking", "naura_sleepy", "naura_happy"],
    fallbackEmoji: "\u23f8\ufe0f",
    format: (detail) => (detail ? `Dijeda: ${detail}` : "Musik sedang dijeda"),
  },
  speaking: {
    emojis: ["naura_cheers", "naura_happy", "naura_chirping"],
    fallbackEmoji: "\ud83c\udf99\ufe0f",
    format: (detail) => detail || "Naura sedang berbicara...",
  },
  listening: {
    emojis: ["naura_happy", "naura_chirping", "naura_cheers"],
    fallbackEmoji: "\ud83c\udfa7",
    format: (detail) => detail || "Mengobrol di VC bersama Naura",
  },
  idle: {
    emojis: ["naura_sleepy", "naura_thinking", "naura_happy"],
    fallbackEmoji: "\ud83d\udca4",
    format: (detail) => detail || "Santai di VC, menunggu lagu berikutnya...",
  },
  standby247: {
    emojis: ["naura_sleepy", "naura_thinking", "naura_happy"],
    fallbackEmoji: "\ud83d\udca4",
    format: (detail) => detail || "Standby 24/7 di VC",
  },
  goodbye: {
    emojis: ["naura_blow_kiss", "naura_happy", "naura_cheers"],
    fallbackEmoji: "\ud83d\udc4b",
    format: (detail) => detail || "Naura pamit dari VC ya~",
  },
});

// Cache status terakhir per channel ID agar update berulang yang identik tidak memicu spam API.
const lastStatusByChannel = new Map();

function resolveStateEmoji(config) {
  for (const key of config.emojis) {
    const resolved =
      typeof ui.getEmoji === "function" ? ui.getEmoji(key) : null;
    if (resolved) return resolved;
  }
  return config.fallbackEmoji;
}

/**
 * Membangun teks status Voice Channel berdasarkan state dan detail opsional.
 * @param {string} state - Salah satu key di VOICE_STATUS_STATES atau "clear"
 * @param {string} [detail=""]
 * @returns {string}
 */
function buildVoiceStatusText(state, detail = "") {
  if (state === "clear") return "";
  const config = VOICE_STATUS_STATES[state] || VOICE_STATUS_STATES.playing;
  const emoji = resolveStateEmoji(config);
  const cleanDetail = typeof detail === "string" ? detail.trim() : "";
  const body = config.format(cleanDetail);
  return `${emoji} ${body}`.substring(0, MAX_VOICE_STATUS_LENGTH);
}

/**
 * Mengirim pembaruan status Voice Channel ke Discord API dengan deduplikasi per channel.
 * @param {object} params
 * @param {object} [params.client]
 * @param {string} [params.token]
 * @param {string} params.channelId
 * @param {string} [params.state="playing"]
 * @param {string} [params.detail=""]
 * @param {boolean} [params.force=false]
 * @returns {Promise<boolean>}
 */
async function setVoiceChannelStatus({
  client,
  token,
  channelId,
  state = "playing",
  detail = "",
  force = false,
} = {}) {
  const authToken = token || client?.token;
  if (!channelId || !authToken) return false;

  const status = buildVoiceStatusText(state, detail);
  const cacheKey = String(channelId);

  if (!force && lastStatusByChannel.get(cacheKey) === status) {
    return true;
  }

  try {
    const res = await fetch(
      `${DISCORD_API}/channels/${cacheKey}/voice-status`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bot ${authToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      },
    );

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      logger.warn(
        `[Voice Status Warn] HTTP ${res.status} (${state}): ${errBody.slice(0, 120)}`,
      );
      return false;
    }

    if (status === "") {
      lastStatusByChannel.delete(cacheKey);
    } else {
      lastStatusByChannel.set(cacheKey, status);
    }
    return true;
  } catch (e) {
    logger.warn("[Voice Status Warn]", e?.message || e);
    return false;
  }
}

/**
 * Membersihkan status Voice Channel secara eksplisit (mis. saat bot meninggalkan VC).
 * @param {object|string} clientOrToken
 * @param {string} channelId
 * @returns {Promise<boolean>}
 */
async function clearVoiceChannelStatus(clientOrToken, channelId) {
  const token =
    typeof clientOrToken === "string" ? clientOrToken : clientOrToken?.token;
  const client =
    clientOrToken && typeof clientOrToken === "object" ? clientOrToken : null;
  return setVoiceChannelStatus({
    client,
    token,
    channelId,
    state: "clear",
    force: true,
  });
}

function resetVoiceStatusCache() {
  lastStatusByChannel.clear();
}

module.exports = {
  VOICE_STATUS_STATES,
  buildVoiceStatusText,
  setVoiceChannelStatus,
  clearVoiceChannelStatus,
  resetVoiceStatusCache,
};
