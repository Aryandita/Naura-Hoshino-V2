"use strict";

const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const env = require("../config/env");
const { logger } = require("../managers/logger");

const CACHE_DIR = path.resolve(__dirname, "../../.cache");
const BASE_BACKOFF_MS = 5000;
const MAX_BACKOFF_MS = 30000;

let activeChild = null;
let reconnectTimer = null;
let isStopping = false;
let currentAttempt = 0;

/**
 * Menentukan URL rilis resmi cloudflared untuk Linux hosting tanpa ketergantungan npm tambahan.
 * @param {string} [platform]
 * @param {string} [arch]
 * @returns {string|null}
 */
function resolveCloudflaredDownloadUrl(
  platform = process.platform,
  arch = process.arch,
) {
  if (platform !== "linux") return null;
  if (arch === "x64") {
    return "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64";
  }
  if (arch === "arm64") {
    return "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64";
  }
  return null;
}

function isCommandAvailable(binName) {
  try {
    execFileSync(binName, ["--version"], {
      stdio: "ignore",
      timeout: 3000,
    });
    return true;
  } catch {
    return false;
  }
}

function sanitizeTunnelLog(line, token) {
  let clean = String(line || "").trim();
  if (token && clean.includes(token)) {
    clean = clean.split(token).join("[REDACTED_TUNNEL_TOKEN]");
  }
  return clean;
}

async function ensureCloudflaredBinary(explicitPath) {
  const candidate = explicitPath || env.CLOUDFLARED_PATH;
  if (candidate && fs.existsSync(candidate)) {
    return candidate;
  }

  const cachedBin = path.join(
    CACHE_DIR,
    process.platform === "win32" ? "cloudflared.exe" : "cloudflared",
  );
  if (fs.existsSync(cachedBin)) {
    return cachedBin;
  }

  if (isCommandAvailable("cloudflared")) {
    return "cloudflared";
  }

  const downloadUrl = resolveCloudflaredDownloadUrl();
  if (!downloadUrl) {
    return null;
  }

  if (typeof fetch !== "function") {
    return null;
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });
  logger.info(
    "[CloudflareTunnel] Mengunduh binary cloudflared resmi ke .cache...",
  );
  const resp = await fetch(downloadUrl, { redirect: "follow" });
  if (!resp.ok) {
    throw new Error(`Gagal mengunduh cloudflared: HTTP ${resp.status}`);
  }
  const bytes = Buffer.from(await resp.arrayBuffer());
  const tmpBin = `${cachedBin}.tmp.${process.pid}`;
  fs.writeFileSync(tmpBin, bytes);
  fs.chmodSync(tmpBin, 0o755);
  fs.renameSync(tmpBin, cachedBin);
  logger.success("[CloudflareTunnel] Binary cloudflared siap di .cache.");
  return cachedBin;
}

function buildSanitizedChildEnv(token, baseEnv = process.env) {
  return {
    ...baseEnv,
    TUNNEL_TOKEN: token,
  };
}

/**
 * Menjalankan Cloudflare Tunnel secara opt-in bila CLOUDFLARE_TUNNEL_TOKEN diset.
 * Token diteruskan lewat env.TUNNEL_TOKEN (tidak pernah via argumen CLI maupun log).
 *
 * @param {object} [opts]
 * @returns {Promise<{ started: boolean, reason?: string, binary?: string }>}
 */
async function startCloudflareTunnel(opts = {}) {
  const token = String(
    opts.token !== undefined ? opts.token : env.CLOUDFLARE_TUNNEL_TOKEN || "",
  ).trim();

  if (!token) {
    return { started: false, reason: "disabled" };
  }
  if (env.NODE_ENV === "test" && !opts.allowInTest) {
    return { started: false, reason: "test_mode" };
  }
  if (activeChild) {
    return { started: true, reason: "already_running" };
  }

  isStopping = false;
  const binary =
    opts.binaryPath || (await ensureCloudflaredBinary(opts.binaryPath));
  if (!binary) {
    logger.warn(
      "[CloudflareTunnel] CLOUDFLARE_TUNNEL_TOKEN aktif, tetapi binary cloudflared tidak ditemukan.",
    );
    return { started: false, reason: "missing_binary" };
  }

  const spawnImpl = opts.spawnImpl || spawn;
  const args = ["tunnel", "--no-autoupdate", "run"];
  const childEnv = buildSanitizedChildEnv(token, opts.baseEnv);

  const launch = () => {
    if (isStopping) return null;
    const child = spawnImpl(binary, args, {
      env: childEnv,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    activeChild = child;

    const handleChunk = (buf) => {
      const lines = String(buf || "").split(/\r?\n/);
      for (const raw of lines) {
        const line = sanitizeTunnelLog(raw, token);
        if (!line) continue;
        if (/ERR|failed|error/i.test(line)) {
          logger.warn(`[CloudflareTunnel] ${line}`);
        } else if (/Registered tunnel connection/i.test(line)) {
          currentAttempt = 0;
          logger.success(`[CloudflareTunnel] ${line}`);
        }
      }
    };

    child.stdout?.on?.("data", handleChunk);
    child.stderr?.on?.("data", handleChunk);

    child.on?.("error", (err) => {
      logger.warn(`[CloudflareTunnel] Process error: ${err.message}`);
    });

    child.on?.("exit", (code, signal) => {
      if (activeChild === child) activeChild = null;
      if (isStopping || opts.disableReconnect) return;

      const delay = Math.min(
        MAX_BACKOFF_MS,
        BASE_BACKOFF_MS * Math.pow(2, Math.min(currentAttempt, 3)),
      );
      currentAttempt += 1;
      logger.warn(
        `[CloudflareTunnel] Tunnel keluar (code=${code}, signal=${signal}). Mencoba ulang dalam ${Math.round(delay / 1000)}s...`,
      );
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        launch();
      }, delay);
      reconnectTimer.unref?.();
    });

    return child;
  };

  launch();
  return { started: true, binary };
}

/**
 * Menghentikan Cloudflare Tunnel child process dan membatalkan jadwal reconnect.
 */
function stopCloudflareTunnel() {
  isStopping = true;
  currentAttempt = 0;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (activeChild) {
    const child = activeChild;
    activeChild = null;
    try {
      child.kill("SIGTERM");
    } catch {
      try {
        child.kill();
      } catch {}
    }
    return true;
  }
  return false;
}

module.exports = {
  startCloudflareTunnel,
  stopCloudflareTunnel,
  resolveCloudflaredDownloadUrl,
  sanitizeTunnelLog,
};
