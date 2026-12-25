"use strict";

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");
const canvasWorkerPool = require("../../canvas/canvasWorkerPool");
const { logger } = require("../../managers/logger");
const {
  COOLDOWN_MS,
  GRACE_PERIOD_MS,
  CYCLE_DAYS,
  REWARD_TABLE,
} = require("../../domain/dailyClaim");

function formatShortReward(entry) {
  if (entry.adishaDiamonds > 0) return `${entry.adishaDiamonds} BA + Jackpot`;
  if (entry.scholarshipVouchers > 0) return `${entry.scholarshipVouchers}x VB`;
  if (entry.pratamaDollars > 0) {
    return `${entry.pratamaDollars.toLocaleString("id-ID")} PD`;
  }
  if (entry.medaliPermainan > 0) return `${entry.medaliPermainan} MP`;
  return `${entry.sukamajuCoins.toLocaleString("id-ID")} SC`;
}

function getRewardIcon(entry) {
  if (entry.adishaDiamonds > 0) return ui.getEmoji("ui_crown") || "BA";
  if (entry.scholarshipVouchers > 0) return ui.getEmoji("vb") || "VB";
  if (entry.pratamaDollars > 0) return ui.getEmoji("pd") || "PD";
  if (entry.medaliPermainan > 0) return ui.getEmoji("mp") || "MP";
  return ui.getEmoji("sc") || "SC";
}

function formatDayStampLine(entry, activeIndex) {
  const isClaimed = entry.day < activeIndex;
  const isToday = entry.day === activeIndex;
  const badge = isClaimed
    ? ui.getEmoji("ui_check") || "[v]"
    : isToday
      ? ui.getEmoji("ui_fire") || "[*]"
      : ui.getEmoji("mod_lock") || "[ ]";
  const icon = getRewardIcon(entry);
  const label = `D${String(entry.day).padStart(2, "0")}`;
  return `\`[${label}]\` ${badge} ${icon} **${formatShortReward(entry)}**`;
}

function getStreakCalendarCard(currentDay) {
  const safeDay = Math.max(1, Number(currentDay) || 1);
  const activeIndex = ((safeDay - 1) % CYCLE_DAYS) + 1;
  const windowIdx = Math.floor((activeIndex - 1) / 10); // 0 | 1 | 2
  const startDay = windowIdx * 10 + 1;
  const slice = REWARD_TABLE.slice(startDay - 1, startDay + 9);

  const row1 = slice
    .slice(0, 5)
    .map((e) => formatDayStampLine(e, activeIndex))
    .join(" \u2022 ");
  const row2 = slice
    .slice(5, 10)
    .map((e) => formatDayStampLine(e, activeIndex))
    .join(" \u2022 ");

  const progressPercent = Math.round((activeIndex / CYCLE_DAYS) * 100);
  const progressBar = ui.buildProgressEmojiBar({
    current: activeIndex,
    target: CYCLE_DAYS,
    length: 10,
    tone: "sakura",
    fullTone: "gold",
  });

  return [
    `${ui.getEmoji("ui_calendar")} **KALENDER STAMP LOGIN 30 HARI (Hari ${startDay}-${startDay + 9}):**`,
    row1,
    row2,
    "",
    `${ui.getEmoji("ui_chart_up")} **Progres Bulanan:** ${progressBar} \`${progressPercent}%\` *(Hari ${activeIndex}/${CYCLE_DAYS})*`,
  ].join("\n");
}

function buildFullCalendarBreakdown(currentDay) {
  const safeDay = Math.max(1, Number(currentDay) || 1);
  const activeIndex = ((safeDay - 1) % CYCLE_DAYS) + 1;
  const blocks = [];

  for (let w = 0; w < 3; w++) {
    const start = w * 10 + 1;
    const end = start + 9;
    const rows = REWARD_TABLE.slice(start - 1, end).map((entry) => {
      const isClaimed = entry.day < activeIndex;
      const isToday = entry.day === activeIndex;
      const mark = isClaimed
        ? ui.getEmoji("ui_check") || "[v]"
        : isToday
          ? ui.getEmoji("ui_fire") || "[*]"
          : ui.getEmoji("mod_lock") || "[ ]";
      const parts = [];
      if (entry.sukamajuCoins > 0)
        parts.push(`${entry.sukamajuCoins.toLocaleString("id-ID")} SC`);
      if (entry.pratamaDollars > 0)
        parts.push(`${entry.pratamaDollars.toLocaleString("id-ID")} PD`);
      if (entry.scholarshipVouchers > 0)
        parts.push(`${entry.scholarshipVouchers} VB`);
      if (entry.medaliPermainan > 0) parts.push(`${entry.medaliPermainan} MP`);
      if (entry.adishaDiamonds > 0) parts.push(`${entry.adishaDiamonds} BA`);
      if (entry.bonus) parts.push(entry.bonus);
      const star =
        entry.milestone === "grand"
          ? ` ${ui.getEmoji("ui_crown")}`
          : entry.milestone === "weekly"
            ? ` ${ui.getEmoji("ui_star")}`
            : "";
      return `${mark} **Hari ${String(entry.day).padStart(2, "0")}:** ${parts.join(" + ")}${star}`;
    });
    blocks.push(
      `**${ui.getEmoji("ui_calendar")} Hari ${start} - ${end}**\n${rows.join("\n")}`,
    );
  }

  return blocks.join("\n\n");
}

function formatRewardBullets(reward, compact = false) {
  const bullets = [];
  if (reward.sukamajuCoins > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("sc")} \`+${reward.sukamajuCoins.toLocaleString("id-ID")} SC\``
        : `• ${ui.getEmoji("sc")} **+${reward.sukamajuCoins.toLocaleString("id-ID")} Sukamaju Koin (SC)**`,
    );
  }
  if (reward.pratamaDollars > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("pd")} \`+${reward.pratamaDollars.toLocaleString("id-ID")} PD\``
        : `• ${ui.getEmoji("pd")} **+${reward.pratamaDollars.toLocaleString("id-ID")} Pratama Dollar (PD)**`,
    );
  }
  if (reward.scholarshipVouchers > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("vb")} \`+${reward.scholarshipVouchers} VB\``
        : `• ${ui.getEmoji("vb")} **+${reward.scholarshipVouchers} Voucher Beasiswa (VB)**`,
    );
  }
  if (reward.medaliPermainan > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("mp")} \`+${reward.medaliPermainan} MP\``
        : `• ${ui.getEmoji("mp")} **+${reward.medaliPermainan} Medali Permainan (MP)**`,
    );
  }
  if (reward.adishaDiamonds > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("ba")} \`+${reward.adishaDiamonds} BA\``
        : `• ${ui.getEmoji("ba")} **+${reward.adishaDiamonds} Berlian Adisha (BA)**`,
    );
  }
  if (reward.xp > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("experience")} \`+${reward.xp} Chat XP\``
        : `• ${ui.getEmoji("experience")} **+${reward.xp} Chat XP**`,
    );
  }
  if (reward.bonus) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("ui_box")} ${reward.bonus}`
        : `• **Bonus Item:** ${ui.getEmoji("ui_box")} ${reward.bonus}`,
    );
  }
  return bullets;
}

function buildChecklistSection({
  isClaimedToday,
  currentStreak,
  questsCompleted,
  totalQuests,
  shieldCount,
}) {
  const claimIcon = isClaimedToday
    ? ui.getEmoji("ui_check")
    : ui.getEmoji("naura_uptime");
  const claimStatus = isClaimedToday ? "Sudah Diambil" : "Siap Diklaim";
  const questIcon =
    questsCompleted >= totalQuests
      ? ui.getEmoji("ui_check")
      : ui.getEmoji("ui_clipboard");
  const shieldIcon =
    shieldCount > 0 ? ui.getEmoji("mod_shield") : ui.getEmoji("rank_unranked");

  return [
    `${ui.getEmoji("ui_pin")} **CHECKLIST AKTIVITAS HARIAN:**`,
    `• ${claimIcon} **Hadiah Harian:** \`${claimStatus}\` (Streak: **${currentStreak} Hari**)`,
    `• ${questIcon} **Misi Harian:** \`${questsCompleted}/${totalQuests} Selesai\` *(Gunakan tombol di bawah)*`,
    `• ${shieldIcon} **Pelindung Streak:** \`${shieldCount} Tersedia di Tas\` *(Mencegah streak putus)*`,
  ].join("\n");
}

function buildDailyHubRow(isClaimedToday, shieldCount) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("daily_btn_claim")
      .setLabel(isClaimedToday ? "Hadiah Diklaim" : "Klaim Hadiah")
      .setEmoji(
        ui.parseEmoji(
          isClaimedToday ? ui.getEmoji("ui_check") : ui.getEmoji("ui_gift"),
        ),
      )
      .setStyle(isClaimedToday ? ButtonStyle.Secondary : ButtonStyle.Success)
      .setDisabled(isClaimedToday),
    new ButtonBuilder()
      .setCustomId("daily_btn_calendar_full")
      .setLabel("Kalender 30 Hari")
      .setEmoji(ui.parseEmoji(ui.getEmoji("ui_calendar")))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("daily_btn_quests")
      .setLabel("Misi Harian")
      .setEmoji(ui.parseEmoji(ui.getEmoji("ui_clipboard")))
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId("daily_btn_shield")
      .setLabel(`Pelindung Streak (${shieldCount})`)
      .setEmoji(ui.parseEmoji(ui.getEmoji("mod_shield")))
      .setStyle(ButtonStyle.Secondary),
  );
}

function buildDailyFailureContainer(shieldCount) {
  return buildContainerV2({
    accentColorHex: "#FBBF24",
    authorName: "Daily Rewards & Streak Hub",
    title: "Klaim Harian Gagal",
    description:
      "Hadiah harianmu belum bisa diproses saat ini. Silakan coba lagi nanti.",
    buttonsRow: buildDailyHubRow(false, shieldCount),
    footerText: ui.getFooter("core"),
  });
}

function buildFullCalendarPayload(streak) {
  return buildContainerV2({
    accentColorHex: "#F472B6",
    authorName: "Kalender Login 30 Hari",
    title: `${ui.getEmoji("ui_calendar")} Daftar Lengkap Hadiah Bulanan`,
    description: buildFullCalendarBreakdown(streak),
    footerText: ui.getFooter("core"),
  });
}

function buildQuestsStatusPayload(userQuest) {
  const wCount = userQuest ? userQuest.workCount || 0 : 0;
  const dCount = userQuest ? userQuest.dungeonKills || 0 : 0;
  const cCount = userQuest ? userQuest.collectCount || 0 : 0;
  const claimed = userQuest ? Boolean(userQuest.isClaimed) : false;

  const questLines = [
    `${ui.getEmoji("ui_clipboard")} **STATUS MISI HARIAN NAURA WILDS:**`,
    "",
    `1. **Bekerja di Kota:** \`${wCount}/1 Selesai\` ${wCount >= 1 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime")} *(Gunakan \`/survival life work\`)*`,
    `2. **Taklukkan Monster Dungeon:** \`${dCount}/1 Selesai\` ${dCount >= 1 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime")} *(Gunakan \`/survival rpg dungeon\`)*`,
    `3. **Kumpulkan Bahan Alam:** \`${cCount}/3 Selesai\` ${cCount >= 3 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime")} *(Gunakan \`/survival life gather\`)*`,
    "",
    `${ui.getEmoji("ui_gift")} **Hadiah Penyelesaian Semua Misi:** Cek rincian & klaim langsung lewat \`/survival profile quest\`.`,
    claimed
      ? `\n${ui.getEmoji("ui_check")} *Semua hadiah misi harian telah berhasil diklaim hari ini!*`
      : `\n${ui.getEmoji("ui_idea")} *Selesaikan ketiga misi di atas lalu jalankan \`/survival profile quest\` untuk klaim hadiah!*`,
  ].join("\n");

  return buildContainerV2({
    accentColorHex: "#38BDF8",
    authorName: "Pusat Misi Harian",
    title: `${ui.getEmoji("arcade_target")} Daftar Misi Harian Aktif`,
    description: questLines,
    footerText: ui.getFooter("survival"),
  });
}

function buildShieldStatusPayload(shieldCount, streak) {
  const shieldDesc =
    shieldCount > 0
      ? `${ui.getEmoji("mod_shield")} **Jimat Pelindung Streak Aktif!**\n\n` +
        `Kamu memiliki **${shieldCount}x Jimat Pelindung Streak** di tas penyimpanan.\n` +
        "Jika suatu saat kamu berhalangan hadir dan melewatkan login harian (antara 48 s/d 72 jam), jimat ini akan otomatis digunakan untuk menyelamatkan rantai streak milikmu agar tidak tereset ke Hari ke-1.\n\n" +
        `• **Streak Saat Ini:** **${streak} Hari**\n` +
        `• **Status Perlindungan:** **AMAN & AKTIF** ${ui.getEmoji("mod_shield")}`
      : `${ui.getEmoji("rank_unranked")} **Belum Memiliki Pelindung Streak**\n\n` +
        "Kamu saat ini tidak memiliki Jimat Pelindung Streak di tas.\n" +
        "Jika kamu melewatkan login lebih dari 48 jam, streak harianmu akan terputus dan kembali ke Hari ke-1.\n\n" +
        `${ui.getEmoji("ui_idea")} **Tips:** Dapatkan **Jimat Pelindung Streak** di Toko Survival (\`/survival economy shop\`), Kios Arcade (\`/arcade shop\`), atau hadiah Login Hari ke-13 & 26!`;

  return buildContainerV2({
    accentColorHex: shieldCount > 0 ? "#10B981" : "#F59E0B",
    authorName: "Sistem Proteksi Streak",
    title:
      shieldCount > 0
        ? `${ui.getEmoji("mod_shield")} Streak Kamu Dilindungi`
        : `${ui.getEmoji("mod_warn")} Perhatian Streak Harian`,
    description: shieldDesc,
    footerText: ui.getFooter("core"),
  });
}

async function renderDailyCardSafe({
  displayName,
  interactionUser,
  streak,
  rewardCoins,
  isGrand = false,
  isMilestone = false,
  questsCompleted,
  totalQuests,
}) {
  try {
    return await canvasWorkerPool.execute("renderDailyCard", {
      username: displayName,
      avatarURL: interactionUser?.displayAvatarURL
        ? interactionUser.displayAvatarURL({ extension: "png" })
        : null,
      streak,
      rewardCoins,
      claimed: true,
      bonusMultiplier: isGrand ? "2.0x" : isMilestone ? "1.5x" : "1.0x",
      activeMission: "Misi Harian Komunitas",
      missionProgress: questsCompleted,
      missionTotal: totalQuests,
    });
  } catch (err) {
    logger.warn(
      "[dailyButtons:handleDailyClaim] Render visual canvas gagal: " +
        (err?.message || err),
    );
    return null;
  }
}

module.exports = {
  COOLDOWN_MS,
  GRACE_PERIOD_MS,
  CYCLE_DAYS,
  REWARD_TABLE,
  formatShortReward,
  getRewardIcon,
  formatDayStampLine,
  getStreakCalendarCard,
  buildFullCalendarBreakdown,
  formatRewardBullets,
  buildChecklistSection,
  buildDailyHubRow,
  buildDailyFailureContainer,
  buildFullCalendarPayload,
  buildQuestsStatusPayload,
  buildShieldStatusPayload,
  renderDailyCardSafe,
};
