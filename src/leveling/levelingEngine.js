// ==========================================
// SISTEM LEVELING NAURA - MESIN XP CHAT
// ==========================================
// Memberi XP setiap kali pengguna aktif mengobrol di server.
// Pengguna premium mendapat penggandaan XP otomatis.

const { AttachmentBuilder, MessageFlags } = require("discord.js");
const { logger } = require("../managers/logger");
const redisManager = require("../managers/redisManager");
const UserLeveling = require("../models/UserLeveling");
const cacheManager = require("../managers/cacheManager");
const CanvasUtils = require("../canvas/CanvasUtils");
const ui = require("../config/ui");
const { buildContainerV2 } = require("../utils/NauraContainerBuilder");
const xpBuffer = require("./xpBuffer");

const CONFIG = {
  BASE_XP: 100,
  MULTIPLIER: 1.5,
  MSG_COOLDOWN: 60000, // Jeda minimum antar XP, satu menit
  MSG_XP: { min: 15, max: 25 },
  MIN_LENGTH: 5,
  NOTICE_TTL: 15000,
};

// Formula kuadratik: 5 * lvl^2 + 50 * lvl + 100
function getNextLevelXp(level) {
  return Math.floor(5 * Math.pow(level, 2) + 50 * level + 100);
}

function getRoleBadge(level, tier = "none") {
  if (tier === "vip") return "👑 V.I.P Member";
  if (tier === "friends") return "💫 Friends Member";
  if (tier === "supporter") return "🌟 Supporter Member";
  if (tier === "starter") return "🌱 Starter Member";
  if (tier === "voter") return "🗳️ Voter Member";
  if (level >= 100) return "✦ Legenda Abadi ✦";
  if (level >= 50) return "✧ Pahlawan Senior";
  if (level >= 25) return "✧ Petualang Tangguh";
  if (level >= 10) return "✧ Pengembara Berbakat";
  return "✧ Pendatang Baru";
}

async function isPremiumUser(userId) {
  const profile = await cacheManager.getUserProfile(userId);
  if (!profile || !profile.isPremium || !profile.premiumUntil) return false;
  return new Date(profile.premiumUntil) > new Date();
}

// Perhitungan murni tanpa await, supaya hasilnya bisa langsung disimpan
// sebelum notifikasi yang lambat dijalankan.
function applyLevelUp(profile) {
  profile.level = profile.level || 1;
  let gainedLevels = 0;
  let nextXp = getNextLevelXp(profile.level);

  while (profile.xp >= nextXp) {
    profile.level += 1;
    profile.xp -= nextXp;
    nextXp = getNextLevelXp(profile.level);
    gainedLevels += 1;
  }

  return gainedLevels;
}

async function resolveTargetChannel(guild, fallbackChannel) {
  try {
    const data = await cacheManager.getGuildSettings(guild.id);
    const channelId =
      (data && data.channels && data.channels.levelUp) ||
      (data &&
        data.settings &&
        data.settings.channels &&
        data.settings.channels.levelUp);
    if (!channelId) return fallbackChannel;
    return guild.channels.cache.get(channelId) || fallbackChannel;
  } catch (e) {
    return fallbackChannel;
  }
}

async function announceLevelUp(profile, user, guild, currentChannel) {
  let targetChannel = currentChannel;

  try {
    targetChannel = await resolveTargetChannel(guild, currentChannel);
    if (!targetChannel) return;

    const canvas = await CanvasUtils.generateLevel(user, profile.level);
    const buffer = canvas.encodeSync
      ? canvas.encodeSync("webp")
      : canvas.toBuffer();
    const attachment = new AttachmentBuilder(buffer, {
      name: "naura-levelup.webp",
    });

    const userProfile = await cacheManager.getUserProfile(user.id);
    const { getUserPremiumTier } = require("../premium/premiumHelper");
    const badge = getRoleBadge(profile.level, getUserPremiumTier(userProfile));
    const nextXp = getNextLevelXp(profile.level).toLocaleString("id-ID");

    const payload = buildContainerV2({
      accentColorHex: ui.getColor("primary") || "#FFB6C1",
      authorName: "✦ LEVEL UP! ✦",
      title: `Selamat Naik ke Level ${profile.level}!`,
      iconURL: user.displayAvatarURL(),
      expression: "levelup",
      description:
        `Yeay, selamat ya <@${user.id}>!\n` +
        `Kamu baru naik ke **Level ${profile.level}**. Naura ikut senang banget~\n\n` +
        `> Gelar baru kamu: **${badge}**\n` +
        `> XP berikutnya: **${nextXp} XP**`,
      bannerAttachmentName: "naura-levelup.webp",
      files: [attachment],
      footerText: "Makin sering ngobrol, makin kuat. Naura temani terus ya!",
    });

    const sent = await targetChannel.send({
      ...payload,
      flags: payload.flags || MessageFlags.IsComponentsV2,
    });
    setTimeout(() => sent.delete().catch(() => {}), CONFIG.NOTICE_TTL);

    // Sinkronisasi otomatis Discord Role Rewards bila ada konfigurasi milestone
    try {
      const { syncMemberRoles } = require("../services/roleSyncService");
      const member =
        guild.members.cache.get(user.id) ||
        (await guild.members.fetch(user.id).catch(() => null));
      if (member) {
        await syncMemberRoles(member, { level: profile.level });
      }
    } catch (err) {
      logger.debug(
        "[levelingEngine:announceLevelUp] Subrutin layanan gagal: " +
          (err?.message || err),
      );
    }
  } catch (e) {
    logger.error("[LEVELING] Gagal mengirim notifikasi naik level:", e);

    if (!targetChannel) return;
    await targetChannel
      .send(
        `Hore! **${user.username}** baru naik ke **Level ${profile.level}**!`,
      )
      .then((msg) =>
        setTimeout(() => msg.delete().catch(() => {}), CONFIG.NOTICE_TTL),
      )
      .catch(() => {});
  }
}

// Dipertahankan untuk pemanggil lama: menghitung, menyimpan, lalu mengumumkan.
async function checkLevelUp(profile, user, guild, currentChannel) {
  const gained = applyLevelUp(profile);
  if (gained === 0) return 0;

  if (typeof profile.save === "function") {
    await profile
      .save({ fields: ["xp", "level"] })
      .catch((err) =>
        logger.error("[LEVELING] Gagal menyimpan level baru:", err.message),
      );
  }

  await announceLevelUp(profile, user, guild, currentChannel);
  return gained;
}

async function rollXp(userId) {
  const span = CONFIG.MSG_XP.max - CONFIG.MSG_XP.min + 1;
  let gained = Math.floor(Math.random() * span) + CONFIG.MSG_XP.min;
  const userProfile = await cacheManager.getUserProfile(userId);
  const {
    getUserPremiumTier,
    getXpMultiplier,
  } = require("../premium/premiumHelper");
  const tier = getUserPremiumTier(userProfile);
  const multiplier = getXpMultiplier(tier);
  gained = Math.floor(gained * multiplier);
  return gained;
}

/**
 * Jalur lama: satu pesan sama dengan satu baca dan satu tulis ke database.
 * Dipakai hanya bila Redis mati, atau bila penulisan ke penyangga gagal.
 *
 * @param {number|null} precomputedGain XP yang sudah diundi. Bila terisi, jeda
 * berbasis lastActivity dilewati karena kunci jeda di Redis sudah lolos.
 */
async function awardXpDirect(
  user,
  guild,
  currentChannel,
  precomputedGain = null,
) {
  // Cooldown key for XP awarding
  const cooldownKey = `xp_cooldown_${guild.id}_${user.id}`;

  // If Redis is ready, use it for cooldown tracking and possible XP buffering
  if (redisManager.isReady) {
    await redisManager.setCache(
      cooldownKey,
      true,
      Math.floor(CONFIG.MSG_COOLDOWN / 1000),
    );
    // 1. Fetch current profile from DB
    let profile = await UserLeveling.findOne({
      where: { userId: user.id, guildId: guild.id },
    });
    if (!profile)
      profile = { xp: 0, level: 1, messageCount: 0, lastActivity: new Date(0) };

    // 2. Retrieve cached known level
    const cachedLevelStr = await redisManager.getCache(
      `user_level_${guild.id}_${user.id}`,
    );
    const currentKnownLevel = cachedLevelStr
      ? parseInt(cachedLevelStr, 10)
      : profile.level;

    // 3. Add XP to Redis buffer
    const bufferedXp = await xpBuffer.addXp(
      guild.id,
      user.id,
      precomputedGain === null ? await rollXp(user.id) : precomputedGain,
    );

    if (bufferedXp !== null) {
      const simulatedProfile = {
        level: profile.level,
        xp: (profile.xp || 0) + bufferedXp,
      };
      applyLevelUp(simulatedProfile);
      if (simulatedProfile.level > currentKnownLevel) {
        await redisManager.setCache(
          `user_level_${guild.id}_${user.id}`,
          simulatedProfile.level,
          3600,
        );
        await announceLevelUp(simulatedProfile, user, guild, currentChannel);
      }
      return; // Defer DB write until buffer flush
    }
  }

  // ------------------------------------
  // Fallback path: Redis unavailable or buffering not used
  // ------------------------------------
  // Retrieve or create profile
  const [profile] = await UserLeveling.findOrCreate({
    where: { userId: user.id, guildId: guild.id },
    defaults: { xp: 0, level: 1, messageCount: 0, lastActivity: new Date(0) },
  });

  // Enforce cooldown based on last activity
  const lastActivity = profile.lastActivity
    ? new Date(profile.lastActivity).getTime()
    : 0;
  if (Date.now() - lastActivity < CONFIG.MSG_COOLDOWN) return;

  // Determine XP gain
  const gained =
    precomputedGain === null ? await rollXp(user.id) : precomputedGain;

  // Apply XP to profile
  profile.xp = (profile.xp || 0) + gained;
  profile.messageCount = (profile.messageCount || 0) + 1;
  profile.lastActivity = new Date();

  // Calculate level ups and persist
  const gainedLevels = applyLevelUp(profile);
  await profile.save({
    fields: ["xp", "level", "messageCount", "lastActivity"],
  });

  if (gainedLevels > 0) {
    await announceLevelUp(profile, user, guild, currentChannel);
  }
}

/**
 * Memberi XP atas satu pesan.
 *
 * Bila Redis siap, XP hanya ditambahkan ke penyangga dan database disentuh saat
 * flush berkala atau saat pengguna benar-benar naik level. Nilai dasar dibaca
 * dari cache sehingga obrolan ramai tidak lagi memicu satu findOrCreate dan satu
 * UPDATE untuk setiap pesan.
 */
async function awardXp(user, guild, currentChannel, messageContent = "") {
  if (user.bot || !guild) return;
  if (!messageContent || messageContent.length < CONFIG.MIN_LENGTH) return;

  const cooldownKey = `xp_cooldown_${guild.id}_${user.id}`;

  if (!xpBuffer.isEnabled()) {
    await awardXpDirect(user, guild, currentChannel);
    return;
  }

  const onCooldown = await redisManager.getCache(cooldownKey);
  if (onCooldown) return;
  await redisManager.setCache(
    cooldownKey,
    true,
    Math.floor(CONFIG.MSG_COOLDOWN / 1000),
  );

  const gained = await rollXp(user.id);
  const pending = await xpBuffer.addXp(guild.id, user.id, gained);

  // Redis tumbang tepat setelah jeda tercatat. Jangan buang XP-nya.
  if (pending === null) {
    await awardXpDirect(user, guild, currentChannel, gained);
    return;
  }

  const base = await xpBuffer.readBase(guild.id, user.id);
  if (base.xp + pending < getNextLevelXp(base.level)) return;

  // Ambang terlampaui. Setor sekarang supaya pengumuman naik level tidak
  // tertunda sampai flush berikutnya.
  const row = await xpBuffer.settleUser(guild.id, user.id);
  if (!row) return;

  const gainedLevels = applyLevelUp(row);
  if (gainedLevels === 0) return;

  await row.save({ fields: ["level", "xp"] });
  await xpBuffer.invalidateBase(guild.id, user.id);
  await announceLevelUp(row, user, guild, currentChannel);
}

module.exports = {
  awardXp,
  awardXpDirect,
  rollXp,
  getNextLevelXp,
  getRoleBadge,
  isPremiumUser,
  applyLevelUp,
  checkLevelUp,
  announceLevelUp,
  xpBuffer,
  CONFIG,
};
