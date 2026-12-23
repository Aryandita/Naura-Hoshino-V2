"use strict";

/**
 * @namespace: plugin/utility/daily.js
 * @type: Command
 * @description: Interactive Daily Hub (Klaim Harian, Misi, & Proteksi Streak)
 *
 * Mengintegrasikan kartu status checklist interaktif:
 * - [🎁 Klaim Hadiah] / [✅ Hadiah Diklaim]
 * - [📋 Misi Harian] dengan pelacak progres misi aktif
 * - [🛡️ Pelindung Streak] penyelamat rantai streak via item streak_shield
 *
 * Mematuhi prinsip Components V2 dan bebas karakter em-dash (U+2014).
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
  REWARD_TABLE: CORE_REWARD_TABLE,
  claimGlobalDaily,
} = require("../../src/domain/dailyClaim");
const UserQuest = require("../../src/models/UserQuest");

const DISCORD_BONUS_LABELS = {
  3: `${ui.getEmoji("ui_box")} 1x Mystery Lootbox`,
  5: `${ui.getEmoji("rpg_ticket_vip")} 1x Voucher Beasiswa`,
  7: `${ui.getEmoji("ui_glow_star")} 3x Voucher Beasiswa + ${ui.getEmoji("arcade_hanafuda")} Rare Card Pack`,
};

const REWARD_TABLE = CORE_REWARD_TABLE.map((entry) => ({
  ...entry,
  bonus: DISCORD_BONUS_LABELS[entry.day] || entry.bonus || null,
}));

function getStreakCalendarCard(currentDay) {
  const activeIndex = ((currentDay - 1) % 7) + 1;
  const days = [
    {
      day: 1,
      label: "Day 1",
      reward: "1.000 SC",
      icon: ui.getEmoji("eco_cash") || "🪙",
    },
    {
      day: 2,
      label: "Day 2",
      reward: "1.500 SC",
      icon: ui.getEmoji("eco_cash") || "🪙",
    },
    {
      day: 3,
      label: "Day 3",
      reward: "Mystery Box",
      icon: ui.getEmoji("ui_box"),
    },
    {
      day: 4,
      label: "Day 4",
      reward: "2.500 SC",
      icon: ui.getEmoji("eco_cash") || "🪙",
    },
    {
      day: 5,
      label: "Day 5",
      reward: "1x VB",
      icon: ui.getEmoji("rpg_ticket_vip"),
    },
    {
      day: 6,
      label: "Day 6",
      reward: "5.000 SC",
      icon: ui.getEmoji("eco_cash") || "🪙",
    },
    {
      day: 7,
      label: "Day 7",
      reward: "Jackpot Kosmik",
      icon: ui.getEmoji("ui_crown"),
    },
  ];

  const stampRow1 = days
    .slice(0, 4)
    .map((d) => {
      const isClaimed = d.day < activeIndex;
      const isToday = d.day === activeIndex;
      const badge = isClaimed
        ? ui.getEmoji("ui_check")
        : isToday
          ? ui.getEmoji("ui_fire")
          : ui.getEmoji("mod_lock") || "🔒";
      return `\`[${d.label}]\` ${badge} ${d.icon} **${d.reward}**`;
    })
    .join("  •  ");

  const stampRow2 = days
    .slice(4)
    .map((d) => {
      const isClaimed = d.day < activeIndex;
      const isToday = d.day === activeIndex;
      const badge = isClaimed
        ? ui.getEmoji("ui_check")
        : isToday
          ? ui.getEmoji("ui_fire")
          : ui.getEmoji("mod_lock") || "🔒";
      return `\`[${d.label}]\` ${badge} ${d.icon} **${d.reward}**`;
    })
    .join("  •  ");

  const progressPercent = Math.round((activeIndex / 7) * 100);
  const progressBar = ui.buildProgressEmojiBar({
    current: activeIndex,
    target: 7,
    length: 7,
    tone: "sakura",
    fullTone: "gold",
  });

  return [
    `${ui.getEmoji("ui_calendar")} **KALENDER STAMP LOGIN 7 HARI:**`,
    stampRow1,
    stampRow2,
    "",
    `${ui.getEmoji("ui_chart_up")} **Progres Mingguan:** ${progressBar} \`${progressPercent}%\` *(Hari ${activeIndex}/7)*`,
  ].join("\n");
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
      "🎁 Klaim hadiah harian, pantau misi, dan kelola Daily Login Streak! 🔥",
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
    const shieldCount = shieldItem ? shieldItem.count || 1 : 0;

    // Ambil data misi harian untuk checklist
    const userQuest = await UserQuest.findByPk(userId).catch(() => null);
    let questsCompleted = 0;
    const totalQuests = 3;
    if (userQuest) {
      if (userQuest.workCount >= 1) questsCompleted++;
      if (userQuest.dungeonKills >= 1) questsCompleted++;
      if (userQuest.collectCount >= 3) questsCompleted++;
      if (userQuest.isClaimed) questsCompleted = 3;
    }

    // ─────────────────────────────────────────────────────────────
    // FUNGSI EKSEKUSI KLAIM HADIAH HARIAN (SHARED ATOMIC LOCK DOMAIN)
    // ─────────────────────────────────────────────────────────────
    const executeClaim = async () => {
      const claim = await claimGlobalDaily(userId, now);
      if (!claim.ok) {
        return { claim };
      }

      const {
        streak: newStreak,
        dayInCycle,
        reward: coreReward,
        shieldUsed,
        remainingShieldCount: updatedShieldCount,
        streakStatus,
      } = claim;
      const reward = {
        ...coreReward,
        bonus: DISCORD_BONUS_LABELS[dayInCycle] || coreReward.bonus || null,
      };

      let streakMessage = "";
      if (streakStatus === "first") {
        streakMessage =
          "Selamat datang di klaim harian pertamamu. Masuk setiap hari untuk bonus bertingkat.";
      } else if (streakStatus === "continued") {
        streakMessage = `Konsistensi luar biasa. Kamu telah login selama **${newStreak} hari berturut-turut**.`;
      } else if (streakStatus === "shielded" || shieldUsed) {
        streakMessage = `${ui.getEmoji("mod_shield") || "🛡️"} **Jimat Pelindung Streak Digunakan.** Streak kamu berhasil diselamatkan dan bertambah ke **${newStreak} hari**.`;
      } else {
        streakMessage =
          "Streak sebelumnya terhenti karena melewati batas waktu 48 jam. Memulai kembali streak baru.";
      }

      const isMilestone = dayInCycle === 7;
      const titleText = isMilestone
        ? "Pencapaian Spesial: Hadiah Siklus 7 Hari Selesai"
        : "Klaim Hadiah Harian Berhasil";
      const accentColor = isMilestone ? "#FBBF24" : "#34D399";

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
        `**Perolehan Hadiah (Hari ke-${dayInCycle}):**`,
        `• ${ui.getEmoji("eco_cash") || "🪙"} **+${reward.sukamajuCoins.toLocaleString("id-ID")} Sukamaju Koin (SC)**`,

        `• ${ui.getEmoji("npc_talk")} **+${reward.xp} Chat XP**`,
        reward.scholarshipVouchers > 0
          ? `• ${ui.getEmoji("rpg_ticket_vip")} **+${reward.scholarshipVouchers} Voucher Beasiswa (VB)**`
          : "",
        reward.bonus ? `• **Bonus Tambahan:** ${reward.bonus}` : "",
        ``,
        `-# Tips: Pasang jimat di toko survival agar streak tetap terlindungi jika berhalangan.`,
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
          bonusMultiplier: isMilestone ? "1.5x" : "1.0x",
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

    // ─────────────────────────────────────────────────────────────
    // TAMPILAN HUB KETIKA MASIH DALAM WAKTU TUNGGU (COOLDOWN)
    // ─────────────────────────────────────────────────────────────
    const renderCooldownHub = async (cooldownRemainingMs, streakVal) => {
      const remainingHours = Math.floor(cooldownRemainingMs / (60 * 60 * 1000));
      const remainingMinutes = Math.floor(
        (cooldownRemainingMs % (60 * 60 * 1000)) / (60 * 1000),
      );

      const nextDay = (streakVal % 7) + 1;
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
        `**Pratinjau Hadiah Berikutnya (Hari ke-${nextDay}):**`,
        `• ${ui.getEmoji("eco_cash") || "🪙"} \`+${nextReward.sukamajuCoins.toLocaleString("id-ID")} SC\``,

        `• ${ui.getEmoji("npc_talk")} \`+${nextReward.xp} XP\``,
        nextReward.bonus ? `• ${nextReward.bonus}` : "",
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

    // ─────────────────────────────────────────────────────────────
    // JIKA BELUM KLAIM: JALANKAN KLAIM & TAMPILKAN HUB
    // ─────────────────────────────────────────────────────────────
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

/**
 * Setup collector untuk tombol interaktif Daily Hub
 */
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
    // 1. Tombol Misi Harian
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
        authorName: "Pusat Misi Harian • Naura Wilds",
        title: `${ui.getEmoji("arcade_target") || "🎯"} Daftar Misi Harian Aktif`,
        description: questLines,
        footerText: ui.getFooter("survival"),
      });

      return i.reply({
        ...questPayload,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Tombol Pelindung Streak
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
            `${ui.getEmoji("ui_idea")} **Tips:** Dapatkan **Jimat Pelindung Streak** di Toko Survival (\`/survival shop\`) untuk mengamankan streak panjangmu!`;

      const shieldPayload = buildContainerV2({
        accentColorHex: shieldCount > 0 ? "#10B981" : "#F59E0B",
        authorName: "Sistem Proteksi Streak • Naura",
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
