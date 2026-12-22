"use strict";

const ui = require("../config/ui");
const cacheManager = require("../managers/cacheManager");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../utils/NauraContainerBuilder");
const {
  TRIAL_DURATION_DAYS,
  MIN_ACCOUNT_AGE_DAYS,
  MIN_LEVEL_MILESTONE,
  MIN_VOTES_MILESTONE,
  MIN_DAILY_STREAK_MILESTONE,
  getTrialState,
  isTrialActive,
  parseJsonObject,
  claimMilestoneTrial,
} = require("./premiumTrial");

const MILESTONE_LABELS = {
  story_prologue: "Menamatkan Bab Prolog Survival Story",
  level_5: `Mencapai Level ${MIN_LEVEL_MILESTONE}`,
  vote_3: `Menyelesaikan ${MIN_VOTES_MILESTONE}x Vote Top.gg`,
  daily_3: `Mencapai ${MIN_DAILY_STREAK_MILESTONE} Hari Daily Streak`,
};

function formatExpiry(dateLike) {
  const ms = new Date(dateLike).getTime();
  if (!Number.isFinite(ms)) return "-";
  const sec = Math.floor(ms / 1000);
  return `<t:${sec}:F> (<t:${sec}:R>)`;
}

function buildActiveTrialPayload(user, profile) {
  const trial = getTrialState(profile) || {};
  const stats = parseJsonObject(trial.stats);
  const bonusCoins = Number(stats.bonusCoins) || 0;
  const worksCount = Number(stats.worksCount) || 0;
  const expiryText = formatExpiry(trial.expiresAt || profile?.premiumUntil);

  return buildContainerV2({
    accentColorHex: ui.getPremiumColor("friends") || "#8B5CF6",
    authorName: "Naura Free Trial Status",
    iconURL: user.displayAvatarURL?.(),
    title: "Trial Naura Friends (72 Jam) Sedang Aktif",
    expression: "happy",
    description: [
      `Halo **${user.username}**, paket **Trial Naura Friends** milikmu sedang berjalan!`,
      "",
      `⏳ **Berakhir:** ${expiryText}`,
      `🏆 **Milestone Pembuka:** \`${MILESTONE_LABELS[trial.milestone] || "Petualang Aktif"}\``,
      "",
      "**📊 Rekap Nilai Trial Sejauh Ini:**",
      `• ${ui.getEmoji("pd") || "💵"} **Ekstra Gaji Kerja:** **+${bonusCoins.toLocaleString("id-ID")} Koin** (${worksCount} shift tercatat)`,
      `• ${ui.getEmoji("ai_sparkle") || "✨"} **Buff Aktif:** 1.75x XP, +50% Gaji Kerja, +2 VB & +800 SC harian via \`/premium claim\`, Musik 24/7, Audio DSP & Lossless Hi-Fi`,
      "",
      "-# Suka dengan keistimewaannya? Lanjutkan langganan pakai Kupon in-game via `/premium buy` atau QRIS via `/premium info`.",
    ].join("\n"),
    footerText: ui.getFooter("premium"),
  });
}

function buildActivatedTrialPayload(user, result) {
  const expiryText = formatExpiry(result.expiresAt);
  return buildContainerV2({
    accentColorHex: ui.getPremiumColor("friends") || "#8B5CF6",
    authorName: "Naura Free Trial Service",
    iconURL: user.displayAvatarURL?.(),
    title: `🎉 Trial Naura Friends ${TRIAL_DURATION_DAYS} Hari Aktif!`,
    expression: "celebrate",
    description: [
      `Selamat **${user.username}**! Hadiah uji coba gratis **${TRIAL_DURATION_DAYS} hari** (**Naura Friends**) berhasil diaktifkan.`,
      "",
      `🏆 **Syarat Terpenuhi:** \`${MILESTONE_LABELS[result.milestone] || "Milestone Awal"}\``,
      `⏳ **Aktif Hingga:** ${expiryText}`,
      "",
      "**Keistimewaan yang Langsung Terbuka:**",
      "• 🎁 **Dividen Harian:** +2 VB, +800 SC, & +1 Mystery Box / hari lewat `/premium claim`",
      "• ⚡ **1.75x Global XP** & **+50% Bonus Gaji** di `/survival work`",
      "• 🛡️ **Durability Shield 40%**, Cooldown 30% lebih cepat, Max Energy `135`",
      "• 🎵 **Musik Siaga 24/7**, Filter Audio DSP, & Lossless Hi-Fi",
      "",
      "-# Manfaatkan penuh 72 jam ke depan! Coba `/premium claim` atau `/music 247` sekarang.",
    ].join("\n"),
    footerText: ui.getFooter("premium"),
  });
}

function buildIneligiblePayload(user, result) {
  const reason = result?.reason;

  if (reason === "already_premium") {
    return buildContainerV2({
      accentColorHex: ui.getColor("info") || "#3B82F6",
      authorName: "Naura Free Trial Service",
      title: "Status Premium Masih Aktif",
      expression: "happy",
      description: [
        `Hai **${user.username}**, akunmu saat ini sudah berstatus premium aktif.`,
        "",
        "Jatah Free Trial 72 Jam tetap tersimpan aman dan bisa dipakai nanti setelah paket aktifmu selesai (selama belum pernah diklaim).",
        "",
        "-# Gunakan `/premium check` untuk melihat detail paket aktifmu.",
      ].join("\n"),
      footerText: ui.getFooter("premium"),
    });
  }

  if (reason === "already_used") {
    return buildContainerV2({
      accentColorHex: ui.getColor("warning") || "#F59E0B",
      authorName: "Naura Free Trial Service",
      title: "Free Trial Sudah Pernah Digunakan",
      expression: "info",
      description: [
        `Free Trial **Naura Friends (72 Jam)** hanya tersedia 1x per akun Discord, dan akun **${user.username}** sudah pernah mengklaimnya.`,
        "",
        "Kamu tetap bisa menikmati akses premium lewat:",
        "• 🗳️ `/vote` di Top.gg (dapat Kupon + 12 jam Voter + bonus 7-day Streak)",
        "• 🎟️ `/premium buy` menggunakan **Naura Coupon** (mulai 5 Kupon untuk Starter)",
        "• 💎 `/premium info` untuk melihat rincian paket & QRIS",
      ].join("\n"),
      footerText: ui.getFooter("premium"),
    });
  }

  if (reason === "account_too_new") {
    return buildErrorContainerV2({
      title: "Akun Discord Terlalu Baru",
      description: [
        `Untuk mencegah penyalahgunaan trial, akun Discord minimal harus berumur **${MIN_ACCOUNT_AGE_DAYS} hari**.`,
        "",
        `Umur akunmu saat ini sekitar **${result.accountAgeDays} hari** (tunggu **${result.daysRemaining} hari** lagi ya!).`,
        "",
        "-# Selama menunggu, kamu tetap bisa vote lewat `/vote` untuk mendapat bonus Voter 12 jam setiap hari.",
      ].join("\n"),
      footerText: ui.getFooter("premium"),
    });
  }

  const req = result?.requirements || {};
  return buildContainerV2({
    accentColorHex: ui.getColor("primary") || "#FFB6C1",
    authorName: "Naura Free Trial Milestone",
    title: "Selesaikan 1 Milestone untuk Membuka Trial 72 Jam",
    expression: "info",
    description: [
      `Uji coba gratis **Naura Friends (${TRIAL_DURATION_DAYS} Hari)** terbuka otomatis setelah kamu menyelesaikan salah satu milestone awal:`,
      "",
      `• 📖 **Cerita Survival:** Selesaikan Bab Prolog lewat \`/survival story\` (${req.prologueDone ? "Selesai" : "Belum selesai"})`,
      `• ⭐ **Level Petualang:** Capai **Level ${MIN_LEVEL_MILESTONE}** (Saat ini: Level \`${req.level || 1}/${MIN_LEVEL_MILESTONE}\`)`,
      `• 🗳️ **Dukungan Vote:** Lakukan **${MIN_VOTES_MILESTONE}x Vote** via \`/vote\` (Saat ini: \`${req.votes || 0}/${MIN_VOTES_MILESTONE}\`)`,
      `• 📅 **Daily Streak:** Raih **${MIN_DAILY_STREAK_MILESTONE} Hari** streak via \`/daily\` (Saat ini: \`${req.dailyStreak || 0}/${MIN_DAILY_STREAK_MILESTONE}\`)`,
      "",
      "-# Pilih milestone mana saja yang paling cepat bagimu, lalu jalankan `/premium trial` kembali!",
    ].join("\n"),
    footerText: ui.getFooter("premium"),
  });
}

async function runTrial(interaction, initialProfile) {
  const user = interaction.user;
  const profile =
    initialProfile || (await cacheManager.getUserProfile(user.id));

  if (isTrialActive(profile)) {
    return interaction.editReply(buildActiveTrialPayload(user, profile));
  }

  const survival = await cacheManager.getUserSurvival(user.id);
  const result = await claimMilestoneTrial(user.id, {
    userCreatedAt: user.createdAt,
    profile,
    survival,
  });

  if (!result.ok) {
    return interaction.editReply(buildIneligiblePayload(user, result));
  }

  return interaction.editReply(buildActivatedTrialPayload(user, result));
}

module.exports = {
  runTrial,
  buildActiveTrialPayload,
  buildActivatedTrialPayload,
  buildIneligiblePayload,
  MILESTONE_LABELS,
};
