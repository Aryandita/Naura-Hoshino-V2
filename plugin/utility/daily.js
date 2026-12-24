"use strict";

/**
 * @namespace: plugin/utility/daily.js
 * @type: Command
 * @description: Interactive Daily Hub 30-Hari (Klaim Harian, Kalender Bulanan, Misi, & Proteksi Streak)
 */

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  AttachmentBuilder,
} = require("discord.js");
const { logger } = require("../../src/managers/logger");
const canvasWorkerPool = require("../../src/canvas/canvasWorkerPool");

const cacheManager = require("../../src/managers/cacheManager");
const { buildContainerV2 } = require("../../src/utils/NauraContainerBuilder");
const ui = require("../../src/config/ui");
const {
  safeParseInventory,
  findItem,
} = require("../../src/survival/engines/inventoryHelper");
const {
  COOLDOWN_MS,
  CYCLE_DAYS,
  REWARD_TABLE,
  claimGlobalDaily,
} = require("../../src/domain/dailyClaim");
const UserQuest = require("../../src/models/UserQuest");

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
  if (entry.adishaDiamonds > 0) return ui.getEmoji("ui_crown") || "👑";
  if (entry.scholarshipVouchers > 0) return ui.getEmoji("vb") || "🎟️";
  if (entry.pratamaDollars > 0) return ui.getEmoji("pd") || "🪙";
  if (entry.medaliPermainan > 0) return ui.getEmoji("mp") || "🏅";
  return ui.getEmoji("sc") || "🪙";
}

function formatDayStampLine(entry, activeIndex) {
  const isClaimed = entry.day < activeIndex;
  const isToday = entry.day === activeIndex;
  const badge = isClaimed
    ? ui.getEmoji("ui_check") || "✅"
    : isToday
      ? ui.getEmoji("ui_fire") || "🔥"
      : ui.getEmoji("mod_lock") || "🔒";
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
        ? ui.getEmoji("ui_check") || "✅"
        : isToday
          ? ui.getEmoji("ui_fire") || "🔥"
          : ui.getEmoji("mod_lock") || "🔒";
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
          ? ` ${ui.getEmoji("ui_crown") || "👑"}`
          : entry.milestone === "weekly"
            ? ` ${ui.getEmoji("ui_star") || "⭐"}`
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
        ? `• ${ui.getEmoji("sc") || "🪙"} \`+${reward.sukamajuCoins.toLocaleString("id-ID")} SC\``
        : `• ${ui.getEmoji("sc") || "🪙"} **+${reward.sukamajuCoins.toLocaleString("id-ID")} Sukamaju Koin (SC)**`,
    );
  }
  if (reward.pratamaDollars > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("pd") || "🪙"} \`+${reward.pratamaDollars.toLocaleString("id-ID")} PD\``
        : `• ${ui.getEmoji("pd") || "🪙"} **+${reward.pratamaDollars.toLocaleString("id-ID")} Pratama Dollar (PD)**`,
    );
  }
  if (reward.scholarshipVouchers > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("vb") || "🎟️"} \`+${reward.scholarshipVouchers} VB\``
        : `• ${ui.getEmoji("vb") || "🎟️"} **+${reward.scholarshipVouchers} Voucher Beasiswa (VB)**`,
    );
  }
  if (reward.medaliPermainan > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("mp") || "🏅"} \`+${reward.medaliPermainan} MP\``
        : `• ${ui.getEmoji("mp") || "🏅"} **+${reward.medaliPermainan} Medali Permainan (MP)**`,
    );
  }
  if (reward.adishaDiamonds > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("ba") || "💎"} \`+${reward.adishaDiamonds} BA\``
        : `• ${ui.getEmoji("ba") || "💎"} **+${reward.adishaDiamonds} Berlian Adisha (BA)**`,
    );
  }
  if (reward.xp > 0) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("experience") || "✨"} \`+${reward.xp} Chat XP\``
        : `• ${ui.getEmoji("experience") || "✨"} **+${reward.xp} Chat XP**`,
    );
  }
  if (reward.bonus) {
    bullets.push(
      compact
        ? `• ${ui.getEmoji("ui_box") || "📦"} ${reward.bonus}`
        : `• **Bonus Item:** ${ui.getEmoji("ui_box") || "📦"} ${reward.bonus}`,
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
    : ui.getEmoji("naura_uptime") || "⏳";
  const claimStatus = isClaimedToday ? "Sudah Diambil" : "Siap Diklaim";
  const questIcon =
    questsCompleted >= totalQuests
      ? ui.getEmoji("ui_check")
      : ui.getEmoji("ui_clipboard");
  const shieldIcon =
    shieldCount > 0
      ? ui.getEmoji("mod_shield") || "🛡️"
      : ui.getEmoji("rank_unranked");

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
          isClaimedToday
            ? ui.getEmoji("ui_check") || "✅"
            : ui.getEmoji("ui_gift") || "🎁",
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
      .setEmoji(ui.parseEmoji(ui.getEmoji("mod_shield") || "🛡️"))
      .setStyle(ButtonStyle.Secondary),
  );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("daily")
    .setDescription(
      "Klaim hadiah harian 30 hari, pantau misi, dan kelola Daily Login Streak!",
    ),

  async execute(interaction) {
    await interaction.deferReply();
    const userId = interaction.user.id;
    const displayName =
      interaction.user.displayName || interaction.user.username;
    const now = Date.now();

    const profile = await cacheManager.getUserProfile(userId);
    const cooldowns = profile.cooldowns || {};
    const lastDaily = cooldowns.daily ? new Date(cooldowns.daily).getTime() : 0;
    const currentStreak = cooldowns.daily_streak || 0;
    const timeDiff = now - lastDaily;
    const isClaimedToday = timeDiff < COOLDOWN_MS;

    const inv = safeParseInventory(profile.inventory);
    const shieldItem = findItem(inv, "streak_shield");
    const shieldCount = shieldItem
      ? shieldItem.amount || shieldItem.count || 1
      : 0;

    const userQuest = await UserQuest.findByPk(userId).catch(() => null);
    let questsCompleted = 0;
    const totalQuests = 3;
    if (userQuest) {
      if (userQuest.workCount >= 1) questsCompleted++;
      if (userQuest.dungeonKills >= 1) questsCompleted++;
      if (userQuest.collectCount >= 3) questsCompleted++;
      if (userQuest.isClaimed) questsCompleted = 3;
    }

    const executeClaim = async () => {
      const claim = await claimGlobalDaily(userId, now);
      if (!claim.ok) {
        return { claim };
      }

      const {
        streak: newStreak,
        dayInCycle,
        reward,
        shieldUsed,
        remainingShieldCount: updatedShieldCount,
        streakStatus,
      } = claim;

      let streakMessage = "";
      if (streakStatus === "first") {
        streakMessage =
          "Selamat datang di klaim harian pertamamu. Masuk setiap hari untuk membuka kalender 30 hari.";
      } else if (streakStatus === "continued") {
        streakMessage = `Konsistensi luar biasa. Kamu telah login selama **${newStreak} hari berturut-turut**.`;
      } else if (streakStatus === "shielded" || shieldUsed) {
        streakMessage = `${ui.getEmoji("mod_shield") || "🛡️"} **Jimat Pelindung Streak Digunakan.** Streak kamu berhasil diselamatkan dan bertambah ke **${newStreak} hari**.`;
      } else {
        streakMessage =
          "Streak sebelumnya terhenti karena melewati batas waktu 48 jam. Memulai kembali siklus baru.";
      }

      const isGrand = dayInCycle === CYCLE_DAYS;
      const isMilestone = isGrand || dayInCycle % 7 === 0;
      const titleText = isGrand
        ? "Jackpot Bulanan: Kalender Login 30 Hari Selesai!"
        : isMilestone
          ? `Milestone Mingguan: Hadiah Hari ke-${dayInCycle}`
          : "Klaim Hadiah Harian Berhasil";
      const accentColor = isGrand
        ? "#F59E0B"
        : isMilestone
          ? "#FBBF24"
          : "#34D399";

      const checklistText = buildChecklistSection({
        isClaimedToday: true,
        currentStreak: newStreak,
        questsCompleted,
        totalQuests,
        shieldCount: updatedShieldCount,
      });

      const desc = [
        `Halo **${displayName}**. ${streakMessage}`,
        ``,
        checklistText,
        ``,
        `${getStreakCalendarCard(newStreak)}`,
        ``,
        `**Perolehan Hadiah (Hari ke-${dayInCycle}/${CYCLE_DAYS}):**`,
        ...formatRewardBullets(reward, false),
        ``,
        `-# Tips: Tekan Kalender 30 Hari untuk melihat seluruh jadwal hadiah bulanan.`,
      ]
        .filter(Boolean)
        .join("\n");

      let cardBuf = null;
      try {
        cardBuf = await canvasWorkerPool.execute("renderDailyCard", {
          username: displayName,
          avatarURL: interaction.user.displayAvatarURL({ extension: "png" }),
          streak: newStreak,
          rewardCoins: reward.sukamajuCoins,
          claimed: true,
          bonusMultiplier: isGrand ? "2.0x" : isMilestone ? "1.5x" : "1.0x",
          activeMission: "Misi Harian Komunitas",
          missionProgress: questsCompleted,
          missionTotal: totalQuests,
        });
      } catch (err) {
        logger.warn(
          "[daily:executeClaim] Render visual canvas gagal: " +
            (err?.message || err),
        );
      }

      const files = [];
      if (cardBuf) {
        files.push(new AttachmentBuilder(cardBuf, { name: "daily_card.png" }));
      }

      const container = buildContainerV2({
        accentColorHex: accentColor,
        authorName: "Daily Rewards & Streak Hub",
        title: titleText,
        description: desc,
        buttonsRow: buildDailyHubRow(true, updatedShieldCount),
        expression: isMilestone ? "cheers" : "happy",
        footerText: ui.getFooter("core"),
        bannerAttachmentName: cardBuf ? "daily_card.png" : null,
        files,
      });

      return { claim, container, cardBuf, newStreak, updatedShieldCount };
    };

    const renderCooldownHub = async (cooldownRemainingMs, streakVal) => {
      const remainingHours = Math.floor(cooldownRemainingMs / (60 * 60 * 1000));
      const remainingMinutes = Math.floor(
        (cooldownRemainingMs % (60 * 60 * 1000)) / (60 * 1000),
      );

      const nextDay = (streakVal % CYCLE_DAYS) + 1;
      const nextReward = REWARD_TABLE[nextDay - 1];

      const checklistText = buildChecklistSection({
        isClaimedToday: true,
        currentStreak: streakVal,
        questsCompleted,
        totalQuests,
        shieldCount,
      });

      const desc = [
        `Halo **${displayName}**. Hadiah harian kamu untuk hari ini telah selesai diambil.`,
        ``,
        checklistText,
        ``,
        `${ui.getEmoji("naura_uptime") || "⏳"} **Waktu Tunggu:** \`${remainingHours} jam ${remainingMinutes} menit\` lagi`,
        ``,
        `${getStreakCalendarCard(streakVal)}`,
        ``,
        `**Pratinjau Hadiah Berikutnya (Hari ke-${nextDay}/${CYCLE_DAYS}):**`,
        ...formatRewardBullets(nextReward, true),
      ]
        .filter(Boolean)
        .join("\n");

      const container = buildContainerV2({
        accentColorHex: "#FBBF24",
        authorName: "Daily Rewards & Streak Hub",
        title: "Klaim Harian Dalam Waktu Tunggu",
        description: desc,
        buttonsRow: buildDailyHubRow(true, shieldCount),
        expression: "sleepy",
        footerText: ui.getFooter("core"),
      });

      const reply = await interaction.editReply({
        ...container,
        fetchReply: true,
      });

      setupDailyCollector(
        reply,
        interaction,
        userId,
        questsCompleted,
        totalQuests,
        shieldCount,
        streakVal,
      );
    };

    if (isClaimedToday) {
      await renderCooldownHub(COOLDOWN_MS - timeDiff, currentStreak);
      return;
    }

    const claimExecution = await executeClaim();
    if (claimExecution.claim && !claimExecution.claim.ok) {
      if (claimExecution.claim.reason === "COOLDOWN") {
        await renderCooldownHub(
          claimExecution.claim.remainingMs,
          claimExecution.claim.streak || currentStreak,
        );
        return;
      }
      await interaction.editReply({
        ...buildContainerV2({
          accentColorHex: "#EF4444",
          authorName: "Daily Rewards & Streak Hub",
          title: "Klaim Harian Sementara Gagal",
          description:
            "Layanan klaim harian sedang sibuk memproses penyimpanan. Coba beberapa saat lagi ya.",
          footerText: ui.getFooter("core"),
        }),
      });
      return;
    }

    const {
      container: claimPayload,
      newStreak,
      updatedShieldCount,
    } = claimExecution;
    const reply = await interaction.editReply({
      ...claimPayload,
      fetchReply: true,
    });

    setupDailyCollector(
      reply,
      interaction,
      userId,
      questsCompleted,
      totalQuests,
      updatedShieldCount,
      newStreak,
    );
  },
};

function setupDailyCollector(
  message,
  interaction,
  userId,
  questsCompleted,
  totalQuests,
  shieldCount,
  streak,
) {
  if (!message || !message.createMessageComponentCollector) return;

  const collector = message.createMessageComponentCollector({
    filter: (i) => i.user.id === userId,
    time: 60000,
  });

  collector.on("collect", async (i) => {
    if (i.customId === "daily_btn_calendar_full") {
      const calPayload = buildContainerV2({
        accentColorHex: "#F472B6",
        authorName: "Kalender Login 30 Hari",
        title: `${ui.getEmoji("ui_calendar")} Daftar Lengkap Hadiah Bulanan`,
        description: buildFullCalendarBreakdown(streak),
        footerText: ui.getFooter("core"),
      });

      return i.reply({
        ...calPayload,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (i.customId === "daily_btn_quests") {
      const userQuest = await UserQuest.findByPk(userId).catch(() => null);
      const wCount = userQuest ? userQuest.workCount || 0 : 0;
      const dCount = userQuest ? userQuest.dungeonKills || 0 : 0;
      const cCount = userQuest ? userQuest.collectCount || 0 : 0;
      const claimed = userQuest ? userQuest.isClaimed : false;

      const questLines = [
        `${ui.getEmoji("ui_clipboard")} **STATUS MISI HARIAN NAURA WILDS:**`,
        ``,
        `1. **Bekerja di Kota:** \`${wCount}/1 Selesai\` ${wCount >= 1 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime") || "⏳"} *(Gunakan \`/survival work\`)*`,
        `2. **Taklukkan Monster Dungeon:** \`${dCount}/1 Selesai\` ${dCount >= 1 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime") || "⏳"} *(Gunakan \`/survival dungeon\`)*`,
        `3. **Kumpulkan Bahan Alam:** \`${cCount}/3 Selesai\` ${cCount >= 3 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime") || "⏳"} *(Gunakan \`/survival collect\`)*`,
        ``,
        `${ui.getEmoji("ui_gift")} **Hadiah Penyelesaian Semua Misi:** \`+2.500 SC\`, \`+150 XP\`, \`+1x Mystery Crate\``,
        claimed
          ? `\n${ui.getEmoji("ui_check")} *Semua hadiah misi harian telah berhasil diklaim hari ini!*`
          : `\n${ui.getEmoji("ui_idea")} *Selesaikan ketiga misi di atas lalu jalankan \`/survival quest\` untuk klaim hadiah!*`,
      ].join("\n");

      const questPayload = buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "Pusat Misi Harian",
        title: `${ui.getEmoji("arcade_target") || "🎯"} Daftar Misi Harian Aktif`,
        description: questLines,
        footerText: ui.getFooter("survival"),
      });

      return i.reply({
        ...questPayload,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (i.customId === "daily_btn_shield") {
      const shieldDesc =
        shieldCount > 0
          ? `${ui.getEmoji("mod_shield") || "🛡️"} **Jimat Pelindung Streak Aktif!**\n\n` +
            `Kamu memiliki **${shieldCount}x Jimat Pelindung Streak** di tas penyimpanan.\n` +
            `Jika suatu saat kamu berhalangan hadir dan melewatkan login harian (antara 48 s/d 72 jam), jimat ini akan otomatis digunakan untuk menyelamatkan rantai streak milikmu agar tidak tereset ke Hari ke-1.\n\n` +
            `• **Streak Saat Ini:** **${streak} Hari**\n` +
            `• **Status Perlindungan:** **AMAN & AKTIF** ${ui.getEmoji("mod_shield") || "🛡️"}`
          : `${ui.getEmoji("rank_unranked")} **Belum Memiliki Pelindung Streak**\n\n` +
            `Kamu saat ini tidak memiliki Jimat Pelindung Streak di tas.\n` +
            `Jika kamu melewatkan login lebih dari 48 jam, streak harianmu akan terputus dan kembali ke Hari ke-1.\n\n` +
            `${ui.getEmoji("ui_idea")} **Tips:** Dapatkan **Jimat Pelindung Streak** di Toko Survival (\`/survival shop\`) atau dari hadiah Login Hari ke-13 & 26!`;

      const shieldPayload = buildContainerV2({
        accentColorHex: shieldCount > 0 ? "#10B981" : "#F59E0B",
        authorName: "Sistem Proteksi Streak",
        title:
          shieldCount > 0
            ? `${ui.getEmoji("mod_shield") || "🛡️"} Streak Kamu Dilindungi`
            : `${ui.getEmoji("mod_warn") || "⚠️"} Perhatian Streak Harian`,
        description: shieldDesc,
        footerText: ui.getFooter("core"),
      });

      return i.reply({
        ...shieldPayload,
        flags: MessageFlags.Ephemeral,
      });
    }
  });
}
