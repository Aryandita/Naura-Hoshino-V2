"use strict";

const { execFileSync } = require("node:child_process");
const path = require("node:path");
const env = require("../config/env");
const { logger } = require("../managers/logger");
const { createGitAccess, setGitOrigin } = require("../config/gitUpdate");

const ROOT_DIR = path.resolve(__dirname, "../..");
const BRANCH = "main";
const RETRY_BUFFER_MS = 60 * 1000;
const FALLBACK_WAIT_MS = 30 * 60 * 1000;
const MAX_WAIT_MS = 48 * 60 * 60 * 1000;

let recoveryTimer = null;

function maskToken(str) {
  if (typeof str !== "string") return str;
  return str.replace(/https:\/\/[^@\s]+@/g, "https://***@");
}

/**
 * Membaca header retry-after dari error 429 Discord. Error dari discord.js
 * bisa berupa Response (headers.get), rawError.retry_after, atau RateLimitError.
 * @param {*} error
 * @returns {number|null} milidetik, atau null bila bukan 429
 */
function readRetryAfterMs(error) {
  if (!error) return null;
  const is429 = error.status === 429 || error.name === "RateLimitError";
  if (!is429) return null;

  const headers = error.headers;
  const rawHeader =
    typeof headers?.get === "function"
      ? headers.get("retry-after")
      : headers?.["retry-after"];
  const hasHeader =
    rawHeader !== undefined && rawHeader !== null && rawHeader !== "";
  const seconds = Number(hasHeader ? rawHeader : error.rawError?.retry_after);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, MAX_WAIT_MS);
  }

  const ms = Number(
    error.timeToReset !== undefined ? error.timeToReset : error.retryAfter,
  );
  if (Number.isFinite(ms) && ms > 0) {
    return Math.min(ms, MAX_WAIT_MS);
  }

  return FALLBACK_WAIT_MS;
}

/**
 * Menimpa kode lokal dengan commit terbaru origin/main lalu membangun ulang
 * dashboard bila perlu. Hanya berjalan bila NAURA_ALLOW_CODE_UPDATE=1.
 * @param {object} [deps]
 * @returns {boolean} true bila kode berhasil disinkronkan
 */
function syncLatestCode(deps = {}) {
  const enabled =
    deps.enabled !== undefined ? deps.enabled : env.NAURA_ALLOW_CODE_UPDATE;
  const run = deps.exec || execFileSync;
  const log = deps.logger || logger;

  if (!enabled) {
    log.info(
      "[RateLimitRecovery] NAURA_ALLOW_CODE_UPDATE belum aktif, kode tidak ditimpa.",
    );
    return false;
  }

  const { remoteUrl, gitEnv, fetchEnv } = createGitAccess(
    "github.com/Aryandita/Naura-Hoshino-V2.git",
  );
  if (!deps.exec) {
    setGitOrigin(remoteUrl, { cwd: ROOT_DIR, timeout: 5000, env: gitEnv });
  }
  run("git", ["fetch", "--", "origin", BRANCH], {
    cwd: ROOT_DIR,
    env: fetchEnv,
    stdio: "ignore",
    timeout: 60000,
  });
  run("git", ["checkout", "-f", "-B", BRANCH, `origin/${BRANCH}`], {
    cwd: ROOT_DIR,
    env: gitEnv,
    stdio: "ignore",
    timeout: 60000,
  });
  run(process.execPath, ["scripts/ensure-build.js"], {
    cwd: ROOT_DIR,
    stdio: "ignore",
    timeout: 300000,
  });
  run(process.execPath, ["scripts/migrate.js"], {
    cwd: ROOT_DIR,
    stdio: "ignore",
    timeout: 120000,
  });
  log.success("[RateLimitRecovery] Kode disinkronkan ke commit terbaru.");
  return true;
}

function cancelDiscordRateLimitRecovery() {
  if (recoveryTimer) clearTimeout(recoveryTimer);
  recoveryTimer = null;
}

/**
 * Bila error adalah 429 Discord, jadwalkan: tunggu retry-after, tarik commit
 * terbaru, lalu jalankan ulang spawn shard lewat callback retry.
 * @param {*} error
 * @param {() => void} retry
 * @param {object} [deps]
 * @returns {number|null} jeda dalam ms, atau null bila bukan 429
 */
function scheduleDiscordRateLimitRecovery(error, retry, deps = {}) {
  const waitMs = readRetryAfterMs(error);
  if (waitMs === null) return null;

  const setTimer = deps.setTimer || setTimeout;
  const sync = deps.syncCode || syncLatestCode;
  const log = deps.logger || logger;
  const delay = waitMs + RETRY_BUFFER_MS;

  cancelDiscordRateLimitRecovery();
  recoveryTimer = setTimer(() => {
    recoveryTimer = null;
    try {
      sync();
    } catch (err) {
      log.warn(
        `[RateLimitRecovery] Sinkron kode gagal, lanjut dengan kode saat ini: ${maskToken(err?.message || String(err))}`,
      );
    }
    retry();
  }, delay);

  log.warn(
    `[RateLimitRecovery] Discord 429. Spawn shard diulang pada ${new Date(Date.now() + delay).toISOString()} (UTC) setelah menarik commit terbaru.`,
  );
  return delay;
}

module.exports = {
  maskToken,
  readRetryAfterMs,
  syncLatestCode,
  scheduleDiscordRateLimitRecovery,
  cancelDiscordRateLimitRecovery,
};
