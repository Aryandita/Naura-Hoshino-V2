"use strict";

// ==========================================
// FFMPEG: DETEKSI BINARY & KOMPRESI TWO-PASS
// ==========================================
// Two-pass jauh lebih akurat mengenai target ukuran dibanding single-pass:
// lintasan pertama menganalisis video, lintasan kedua memakai statistik itu
// untuk memilih bitrate yang presisi.

const fs = require("fs");
const os = require("os");
const path = require("path");
const { ExternalAPIError } = require("../errors/DomainError");
let _ffmpegStaticCache = null;
function getFfmpegStatic() {
  if (_ffmpegStaticCache === null)
    _ffmpegStaticCache = require("ffmpeg-static");
  return _ffmpegStaticCache;
}
const env = require("../config/env");
const { logger } = require("../managers/logger");
const { NULL_DEVICE } = require("./downloaderCore");

/**
 * Cari binary FFmpeg: FFMPEG_PATH -> ffmpeg-static -> path sistem -> CLI.
 * @returns {string}
 */
function resolveFfmpegPath() {
  if (env.FFMPEG_PATH && fs.existsSync(env.FFMPEG_PATH)) {
    return env.FFMPEG_PATH;
  }

  if (getFfmpegStatic() && fs.existsSync(getFfmpegStatic())) {
    if (process.platform !== "win32") {
      try {
        fs.chmodSync(getFfmpegStatic(), 0o755);
      } catch (err) {
        logger.debug(
          "[downloaderCompress:resolveFfmpegPath] Operasi berkas/proses sistem gagal: " +
            (err?.message || err),
        );
      }
    }
    return getFfmpegStatic();
  }

  const systemPaths = [
    "/usr/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    "/snap/bin/ffmpeg",
    "C:\\ffmpeg\\bin\\ffmpeg.exe",
  ];
  for (const sysPath of systemPaths) {
    if (fs.existsSync(sysPath)) return sysPath;
  }

  return "ffmpeg";
}

const activeFfmpegPath = resolveFfmpegPath();
/** Batas unggah Discord untuk server terkait, disisakan 5 persen. */
const getUploadLimitBytes = (interaction) => {
  const guildLimit = interaction?.guild?.attachmentSizeLimit;
  if (guildLimit && guildLimit > 0) return Math.floor(guildLimit * 0.95);
  return 24 * 1024 * 1024;
};

const getUploadLimitMB = (interaction) =>
  getUploadLimitBytes(interaction) / (1024 * 1024);

/**
 * Kompresi satu video ke ukuran target memakai two-pass encoding.
 * @param {string} inputPath
 * @param {number} targetSizeMB
 * @param {number|null} forcedHeight
 * @param {object|null} cleanup - CleanupManager
 * @returns {Promise<string>} path hasil
 */
const compressWithFFmpeg = async (
  inputPath,
  targetSizeMB = 23,
  forcedHeight = null,
  cleanup = null,
) => {
  const { execFile, spawn } = require("node:child_process");
  const binary = resolveFfmpegPath();
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const outputPath = inputPath.replace(/\.[^.]+$/, `_compressed_${stamp}.mp4`);
  const passlogPrefix = path.join(os.tmpdir(), `naura_pass_${stamp}`);
  const duration = await new Promise((resolve) => {
    execFile(
      binary,
      ["-i", inputPath],
      { timeout: 30000 },
      (_error, stdout, stderr) => {
        const match = `${stderr}${stdout}`.match(
          /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i,
        );
        if (match)
          return resolve(
            Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]),
          );
        try {
          return resolve(
            Math.max(
              10,
              Math.min(300, fs.statSync(inputPath).size / (1024 * 1024 * 0.8)),
            ),
          );
        } catch {
          return resolve(60);
        }
      },
    );
  });
  const audioBitrate = duration > 300 ? 96 : 128;
  const videoBitrate = Math.max(
    Math.floor((targetSizeMB * 8192 * 0.97) / Math.max(duration, 1)) -
      audioBitrate,
    150,
  );
  const filters = forcedHeight
    ? ["-vf", `scale=-2:min(${forcedHeight}\\,ih)`]
    : videoBitrate < 400
      ? ["-vf", "scale=-2:480"]
      : videoBitrate < 1000
        ? ["-vf", "scale=-2:720"]
        : [];
  const run = (args) =>
    new Promise((resolve, reject) => {
      const child = spawn(binary, args, {
        windowsHide: true,
        stdio: ["ignore", "ignore", "pipe"],
      });
      let errorTail = "";
      child.stderr.on("data", (chunk) => {
        errorTail = (errorTail + chunk).slice(-4096);
      });
      child.once("error", (err) =>
        reject(new ExternalAPIError(`FFmpeg gagal: ${err.message}`)),
      );
      child.once("close", (code) =>
        code === 0
          ? resolve()
          : reject(
              new ExternalAPIError(`FFmpeg gagal (kode ${code}): ${errorTail}`),
            ),
      );
    });
  try {
    const base = [
      "-y",
      "-i",
      inputPath,
      "-c:v",
      "libx264",
      "-b:v",
      `${videoBitrate}k`,
      "-passlogfile",
      passlogPrefix,
      "-preset",
      "fast",
      ...filters,
    ];
    await run([...base, "-pass", "1", "-an", "-f", "null", NULL_DEVICE]);
    await run([
      ...base,
      "-pass",
      "2",
      "-c:a",
      "aac",
      "-b:a",
      `${audioBitrate}k`,
      "-movflags",
      "+faststart",
      outputPath,
    ]);
    return outputPath;
  } catch (error) {
    try {
      fs.unlinkSync(outputPath);
    } catch (_) {}
    throw error;
  } finally {
    if (cleanup) cleanup.cleanupPasslog(passlogPrefix);
    else
      for (const suffix of ["-0.log", "-0.log.mbtree", ".log", ".log.mbtree"]) {
        try {
          fs.unlinkSync(passlogPrefix + suffix);
        } catch (_) {}
      }
  }
};

/**
 * Ulangi kompresi dengan bitrate makin rendah sampai muat batas unggah.
 * @returns {Promise<{success: boolean, path: string, sizeBytes: number, generatedFiles: string[]}>}
 */
const compressUntilFits = async (
  inputPath,
  limitBytes,
  limitMB,
  maxAttempts = 3,
  forcedHeight = null,
  cleanup = null,
) => {
  let targetMB = Math.max(Math.floor(limitMB - 1), 10);
  const generatedFiles = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const outputPath = await compressWithFFmpeg(
      inputPath,
      targetMB,
      forcedHeight,
      cleanup,
    );
    generatedFiles.push(outputPath);
    if (cleanup) cleanup.track(outputPath);

    const stats = fs.statSync(outputPath);
    if (stats.size <= limitBytes) {
      return {
        success: true,
        path: outputPath,
        sizeBytes: stats.size,
        generatedFiles,
      };
    }

    logger.info(
      `[Downloader] Percobaan ${attempt}/${maxAttempts}: ${(stats.size / (1024 * 1024)).toFixed(1)}MB melebihi ${limitMB.toFixed(1)}MB.`,
    );
    targetMB = Math.max(
      Math.floor(targetMB * (limitBytes / stats.size) * 0.9),
      8,
    );
  }

  const lastPath = generatedFiles[generatedFiles.length - 1];
  return {
    success: false,
    path: lastPath,
    sizeBytes: fs.statSync(lastPath).size,
    generatedFiles,
  };
};

module.exports = {
  resolveFfmpegPath,
  activeFfmpegPath,
  getUploadLimitBytes,
  getUploadLimitMB,
  compressWithFFmpeg,
  compressUntilFits,
};
