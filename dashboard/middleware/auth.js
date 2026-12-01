"use strict";

/**
 * Middleware autentikasi & otorisasi untuk Dashboard Naura.
 *
 * Sebelumnya seluruh pemeriksaan hak akses ditulis inline di server.js dan
 * beberapa endpoint sensitif sama sekali tidak dijaga. Modul ini menyatukan
 * semuanya agar setiap rute cukup memasang penjaga yang tepat.
 */

const env = require("../../src/config/env");

// Discord permission bit untuk MANAGE_GUILD (1 << 5).
const MANAGE_GUILD = 1n << 5n;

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
  return getOwnerIds().includes(String(userId));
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
    return (perms & MANAGE_GUILD) === MANAGE_GUILD;
  } catch {
    return false;
  }
}

/**
 * Penjaga untuk semua penulisan pengaturan guild.
 *
 * guildId diambil dari body atau query, lalu diverifikasi DI SISI SERVER.
 * Browser tidak pernah dipercaya.
 */
function requireGuildManager(req, res, next) {
  const guildId =
    req.params?.guildId ||
    req.body?.guildId ||
    req.query?.guildId ||
    req.params?.id;

  // Dukungan Hybrid Mode: Sandbox / Demo Server dapat diakses tanpa login
  if (guildId === "sandbox" || guildId === "demo") {
    req.guildId = "sandbox";
    req.isSandbox = true;
    return next();
  }

  if (!isLoggedIn(req)) {
    return res.status(401).json({
      success: false,
      error: "Kamu belum login ya. Masuk dulu lewat Discord.",
    });
  }

  if (!guildId) {
    return res
      .status(400)
      .json({ success: false, error: "Guild ID belum dikirim." });
  }

  if (guildId === "current") {
    return res.status(400).json({
      success: false,
      error: "Pilih server yang dikelola sebelum menjalankan aksi dashboard.",
    });
  }

  if (!SNOWFLAKE_REGEX.test(String(guildId))) {
    return res.status(400).json({
      success: false,
      error:
        "Format Guild ID tidak valid. ID Discord harus berupa 17-20 digit numerik.",
    });
  }

  if (!canManageGuild(req.user, guildId)) {
    return res.status(403).json({
      success: false,
      error: "Kamu tidak punya izin Kelola Server di server itu.",
    });
  }

  req.guildId = String(guildId);
  req.isSandbox = false;
  return next();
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
  requireSelfOrOwner,
};
