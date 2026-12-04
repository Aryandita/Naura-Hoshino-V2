"use strict";

/**
 * Middleware autentikasi & otorisasi untuk Dashboard Naura.
 *
 * Sebelumnya seluruh pemeriksaan hak akses ditulis inline di server.js dan
 * beberapa endpoint sensitif sama sekali tidak dijaga. Modul ini menyatukan
 * semuanya agar setiap rute cukup memasang penjaga yang tepat.
 */

const env = require("../../src/config/env");
const { dashboardAccess: messages } = require("../../assets/language/id.json");

// Discord permission bit untuk MANAGE_GUILD (1 << 5).
const MANAGE_GUILD = 1n << 5n;
const ADMINISTRATOR = 1n << 3n;

// Pola validasi Discord Snowflake ID (17-20 digit angka)
const SNOWFLAKE_REGEX = /^\d{17,20}$/;

/**
 * Kumpulkan daftar owner dari env.OWNER_IDS (array, hasil parse
 * OWNER_IDS / OWNER_ID di src/config/env.js). Hasilnya selalu array
 * string unik.
 */
function getOwnerIds() {
  return Array.isArray(env.OWNER_IDS) ? env.OWNER_IDS.map(String) : [];
}

/**
 * Pencocokan owner yang ketat.
 *
 * Versi lama memakai `OWNER_IDS.includes(req.user.id)` pada sebuah STRING,
 * sehingga ID yang kebetulan menjadi potongan dari string owner ikut lolos.
 * Di sini perbandingan dilakukan per elemen array, bukan substring.
 */
function isOwner(userId) {
  if (!userId) return false;
  return (
    typeof userId === "string" &&
    SNOWFLAKE_REGEX.test(userId) &&
    getOwnerIds().includes(userId)
  );
}

/** Apakah request punya sesi login Discord yang sah? */
function isLoggedIn(req) {
  return (
    typeof req.isAuthenticated === "function" &&
    req.isAuthenticated() &&
    !!req.user
  );
}

/**
 * Halaman HTML & View: Pengguna yang belum login TIDAK langsung dialihkan (redirect).
 * Halaman tetap disajikan dalam mode guest / pratinjau dengan banner informasi resmi
 * yang mengundang pengguna untuk login secara sukarela tanpa pengalihan paksa.
 * Langkah ini krusial agar pengguna tidak mengira situs ini adalah web palsu atau scam.
 */
function requireLogin(req, res, next) {
  const isPreview =
    (req.query?.preview === "1" || req.query?.demo === "1") &&
    req.method === "GET";
  if (isLoggedIn(req) || isPreview) return next();

  // Untuk navigasi dokumen HTML biasa dari browser, izinkan halaman dimuat
  const acceptsHtml = typeof req.accepts === "function" && req.accepts("html");
  const isApi = typeof req.path === "string" && req.path.startsWith("/api/");
  if (acceptsHtml && !isApi && !req.xhr) {
    req.isGuestPreview = true;
    return next();
  }

  return res.status(401).json({
    success: false,
    error:
      "Autentikasi akun Discord resmi diperlukan untuk mengakses endpoint ini.",
  });
}

/** Endpoint JSON: belum login dibalas 401, bukan redirect. */
function requireApiLogin(req, res, next) {
  if (isLoggedIn(req)) return next();
  return res.status(401).json({
    success: false,
    error: "Kamu belum login ya. Masuk dulu lewat Discord.",
  });
}

/** Endpoint khusus owner bot. */
function requireOwner(req, res, next) {
  res.set?.("Cache-Control", "private, no-store");
  if (!isLoggedIn(req)) {
    return res.status(401).json({
      success: false,
      error: "Kamu belum login ya. Masuk dulu lewat Discord.",
    });
  }
  if (!isOwner(req.user.id)) {
    return res
      .status(403)
      .json({ success: false, error: "Area ini khusus Owner. Maaf ya!" });
  }
  return next();
}

/**
 * Ambil daftar guild dari profil passport-discord dan cek apakah pengguna
 * benar-benar punya izin Manage Server di guild tersebut.
 */
function canManageGuild(user, guildId) {
  if (!user || !guildId) return false;
  if (isOwner(user.id)) return true;

  const guilds = Array.isArray(user.guilds) ? user.guilds : [];
  const guild = guilds.find((g) => String(g.id) === String(guildId));
  if (!guild) return false;
  if (guild.owner === true) return true;

  try {
    const perms = BigInt(guild.permissions ?? guild.permissions_new ?? 0);
    return (perms & (MANAGE_GUILD | ADMINISTRATOR)) !== 0n;
  } catch {
    return false;
  }
}

function getGuildScope(req) {
  const candidates = [
    req.params?.guildId ?? req.params?.id,
    req.body?.guildId,
    req.query?.guildId,
  ].filter((id) => id !== undefined);
  const guildId = candidates[0];
  return candidates.every((id) => id === guildId) ? guildId : null;
}

/** Verifikasi keanggotaan dan izin terbaru untuk pasangan guild dan pengguna. */
async function guildManagerStatus(client, user, guildId) {
  const userId = user?.id;
  if (
    typeof guildId !== "string" ||
    !SNOWFLAKE_REGEX.test(guildId) ||
    typeof userId !== "string" ||
    !SNOWFLAKE_REGEX.test(userId)
  )
    return 403;
  if (
    !Array.isArray(user.guilds) ||
    !user.guilds.some((guild) => guild?.id === guildId)
  )
    return 403;

  // Fungsi ini juga dijalankan pada cluster Discord yang memiliki guild target.
  async function verify(remoteClient, context) {
    const guild = remoteClient?.guilds?.cache?.get(context.guildId);
    if (!guild?.members?.fetch) return 503;
    try {
      const member = await guild.members.fetch({
        user: context.userId,
        force: true,
      });
      return member?.id === context.userId &&
        member.guild?.id === context.guildId &&
        member.permissions?.has(32n)
        ? 200
        : 403;
    } catch (error) {
      return error?.code === 10007 ? 403 : 503;
    }
  }

  const context = { guildId, userId };
  try {
    if (client?.guilds?.cache?.has(guildId))
      return await verify(client, context);
    const sharding = client?.cluster?.broadcastEval
      ? client.cluster
      : client?.shard;
    if (!sharding?.broadcastEval) return 503;
    const values = await sharding.broadcastEval(verify, {
      context,
      timeout: 5000,
    });
    const results = Array.isArray(values) ? values : [values];
    if (results.includes(403)) return 403;
    return results.includes(200) ? 200 : 503;
  } catch {
    return 503;
  }
}

function guildAccessError(res, status) {
  const error = {
    400: messages.chooseGuild,
    401: messages.loginRequired,
    403: messages.noGuildPermission,
    503: messages.verificationUnavailable,
  }[status];
  return res.status(status).json({ success: false, error });
}

async function authorizeGuild(req, res, next, allowLegacy = false) {
  res.set?.("Cache-Control", "private, no-store");
  if (!allowLegacy && !isLoggedIn(req)) return guildAccessError(res, 401);
  const guildId = getGuildScope(req);
  if (allowLegacy && (guildId === "sandbox" || guildId === "demo")) {
    req.guildId = "sandbox";
    req.isSandbox = true;
    return next();
  }
  if (!isLoggedIn(req)) return guildAccessError(res, 401);
  if (guildId == null || guildId === "current")
    return guildAccessError(res, 400);
  if (typeof guildId !== "string" || !SNOWFLAKE_REGEX.test(guildId)) {
    return res
      .status(400)
      .json({ success: false, error: messages.invalidGuildId });
  }
  if (allowLegacy && !canManageGuild(req.user, guildId))
    return guildAccessError(res, 403);

  if (!(allowLegacy && isOwner(req.user.id))) {
    const status = await guildManagerStatus(
      req.app?.locals?.discordClient,
      req.user,
      guildId,
    );
    if (status !== 200) return guildAccessError(res, status);
  }
  req.guildId = guildId;
  req.isSandbox = false;
  return next();
}

function requireGuildManager(req, res, next) {
  return authorizeGuild(req, res, next, true);
}

function requireLiveGuildManager(req, res, next) {
  return authorizeGuild(req, res, next);
}

/**
 * Penjaga untuk endpoint yang menyentuh data milik satu pengguna
 * (inventory, profil, dan sejenisnya).
 *
 * Sebelumnya userId cukup dikirim lewat body tanpa verifikasi apa pun,
 * sehingga siapa pun bisa menjual isi tas orang lain.
 */
function requireSelfOrOwner(req, res, next) {
  const isGet = req.method === "GET";
  const isPreview =
    (req.query?.preview === "1" || req.query?.demo === "1") && isGet;

  if (isPreview) {
    req.targetUserId = "demo_user";
    req.isPreview = true;
    return next();
  }

  if (!isLoggedIn(req)) {
    if (isGet) {
      req.targetUserId = "demo_user";
      req.isPreview = true;
      return next();
    }
    return res.status(401).json({
      success: false,
      error: "Kamu belum login ya. Masuk dulu lewat Discord.",
    });
  }

  const isMutation = ["POST", "PUT", "DELETE", "PATCH"].includes(
    String(req.method || "").toUpperCase(),
  );

  let targetId;
  if (isMutation) {
    // Pada metode mutasi (POST/PUT/DELETE), req.query?.userId dilarang
    if (
      req.query?.userId &&
      String(req.query.userId) !== String(req.user.id) &&
      !isOwner(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        error:
          "Akses ditolak: Kamu hanya boleh melihat atau mengubah datamu sendiri.",
      });
    }

    if (isOwner(req.user.id) && req.body?.userId) {
      targetId = req.body.userId;
    } else {
      targetId = req.user.id;
    }

    if (
      req.body?.userId &&
      String(req.body.userId) !== String(req.user.id) &&
      !isOwner(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        error:
          "Akses ditolak: Kamu hanya boleh melihat atau mengubah datamu sendiri.",
      });
    }
  } else {
    targetId = req.body?.userId || req.query?.userId || req.user.id;
    if (String(targetId) !== String(req.user.id) && !isOwner(req.user.id)) {
      return res.status(403).json({
        success: false,
        error:
          "Akses ditolak: Kamu hanya boleh melihat atau mengubah datamu sendiri.",
      });
    }
  }

  const targetUserIdStr = String(targetId);
  if (
    targetUserIdStr !== "demo_user" &&
    !SNOWFLAKE_REGEX.test(targetUserIdStr)
  ) {
    return res.status(400).json({
      success: false,
      error: "User ID tidak valid. Format Snowflake Discord diperlukan.",
    });
  }

  req.targetUserId = targetUserIdStr;
  return next();
}

module.exports = {
  MANAGE_GUILD,
  getOwnerIds,
  isOwner,
  isLoggedIn,
  canManageGuild,
  requireLogin,
  requireApiLogin,
  requireOwner,
  requireGuildManager,
  requireLiveGuildManager,
  getGuildScope,
  guildManagerStatus,
  guildAccessError,
  requireSelfOrOwner,
};
