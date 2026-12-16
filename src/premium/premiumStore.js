// Seluruh baca-tulis status premium dikumpulkan di sini agar jalur slash dan
// jalur prefix tidak lagi memakai cara yang berbeda.
const cacheManager = require("../managers/cacheManager");
const { logger } = require("../managers/logger");
const env = require("../config/env");

const DAY_MS = 24 * 60 * 60 * 1000;
const TIER_WEIGHTS = {
  none: 0,
  voter: 1,
  vip_starter: 1,
  starter: 1,
  tier1: 2,
  supporter: 2,
  tier2: 3,
  friends: 3,
  tier3: 4,
  vip: 4,
};

function isOwner(userId) {
  return Boolean(env.OWNER_IDS && env.OWNER_IDS.includes(userId));
}

// premiumUntil bisa datang sebagai Date dari database atau string dari cache.
// Tanpa normalisasi ini, perbandingan string dengan Date menghasilkan NaN dan
// member premium aktif terbaca sebagai reguler.
function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function expiryOf(profile) {
  return profile ? toDate(profile.premiumUntil) : null;
}

function isActive(profile, now = Date.now()) {
  if (!profile || !profile.isPremium) return false;
  const expiry = expiryOf(profile);
  return Boolean(expiry && expiry.getTime() > now);
}

function daysLeft(profile, now = Date.now()) {
  const expiry = expiryOf(profile);
  if (!expiry) return 0;
  const diff = expiry.getTime() - now;
  return diff > 0 ? Math.ceil(diff / DAY_MS) : 0;
}

// Menyimpan perubahan lewat instance model bila tersedia, dan jatuh ke
// cacheManager bila cache mengembalikan objek biasa.
async function persist(userId, profile, changes) {
  const fields =
    changes && typeof changes === "object" ? Object.keys(changes) : [];
  if (fields.length === 0) return false;

  if (profile) Object.assign(profile, changes);

  if (profile && typeof profile.save === "function") {
    try {
      await profile.save({ fields });
      return true;
    } catch (error) {
      logger.error(
        "[Premium Store] Gagal menyimpan lewat model:",
        error.message,
      );
    }
  }

  try {
    const saved = await cacheManager.updateUserProfile(userId, changes);
    if (saved !== true) {
      logger.error(
        "[Premium Store] Gagal menyimpan lewat cache: hasil tidak valid",
      );
      return false;
    }
    return true;
  } catch (error) {
    logger.error("[Premium Store] Gagal menyimpan lewat cache:", error.message);
    return false;
  }
}

// Mencabut status yang sudah lewat masa berlakunya, dipanggil saat pengecekan.
async function expireIfNeeded(userId, profile, now = Date.now()) {
  if (!profile || !profile.isPremium) return false;
  const effectiveNow = Number.isFinite(now) ? now : Date.now();
  const expiry = expiryOf(profile);
  if (!expiry || expiry.getTime() > effectiveNow) return false;

  await persist(userId, profile, {
    isPremium: false,
    premiumUntil: null,
    premium_tier: "none",
  });
  return true;
}

// Menambah durasi. Bila premium masih aktif, sisa waktunya ditumpuk.
// Baca ulang profil segar di dalam lock per user agar perpanjangan tidak
// menimpa perubahan dari proses lain, lalu simpan hanya kolom premium.
// Melempar error bila penyimpanan gagal agar pemanggil bisa membatalkan
// klaim yang belum terkonfirmasi; mengembalikan tanggal kedaluwarsa baru
// hanya setelah penyimpanan pasti berhasil.
async function grantPremium(userId, profile, days, options = {}) {
  if (!Number.isInteger(days) || days <= 0) {
    throw new Error("Durasi premium tidak valid: " + days);
  }

  return cacheManager.withLock(
    `lock:premium:grant:${userId}`,
    10_000,
    async () => {
      if (typeof cacheManager.flushUser === "function") {
        await cacheManager.flushUser(userId);
      }
      const fresh = await cacheManager.getUserProfile(userId);
      const lockedProfile = fresh || profile;

      const now = Number.isFinite(options?.now) ? options.now : Date.now();
      const activeNow = isActive(lockedProfile, now);
      const current = activeNow ? expiryOf(lockedProfile) : null;
      const newExpiry = current
        ? new Date(current.getTime() + days * DAY_MS)
        : new Date(now + days * DAY_MS);

      const requestedTier =
        typeof options?.tier === "string" && options.tier.trim()
          ? options.tier.trim()
          : null;
      let nextTier = null;
      if (requestedTier) {
        const currentTier = lockedProfile?.premium_tier || "none";
        const currentWeight = TIER_WEIGHTS[currentTier] || 0;
        const incomingWeight = TIER_WEIGHTS[requestedTier] || 0;
        nextTier =
          !activeNow || incomingWeight >= currentWeight
            ? requestedTier
            : currentTier;
      }

      const changes = {
        isPremium: true,
        premiumUntil: newExpiry,
      };
      if (nextTier) {
        changes.premium_tier = nextTier;
      }

      const saved = await persist(userId, lockedProfile, changes);
      if (saved !== true) {
        throw new Error("Gagal menyimpan status premium untuk user " + userId);
      }
      if (typeof cacheManager.flushUser === "function") {
        await cacheManager.flushUser(userId);
      }
      if (profile && lockedProfile !== profile) {
        Object.assign(profile, changes);
      }
      return newExpiry;
    },
  );
}

async function revokePremium(userId, profile) {
  return persist(userId, profile, {
    isPremium: false,
    premiumUntil: null,
    premium_tier: "none",
  });
}

module.exports = {
  DAY_MS,
  isOwner,
  toDate,
  expiryOf,
  isActive,
  daysLeft,
  persist,
  expireIfNeeded,
  grantPremium,
  revokePremium,
};
