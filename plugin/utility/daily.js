"use strict";

/**
 * @namespace: plugin/utility/daily.js
 * @type: Command
 * @description: Interactive Daily Hub 30-Hari (Klaim Harian, Kalender Bulanan, Misi, & Proteksi Streak)
 */

const {
  SlashCommandBuilder,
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
const {
  getStreakCalendarCard,
  formatRewardBullets,
  buildChecklistSection,
  buildDailyHubRow,
  buildFullCalendarPayload,
  buildQuestsStatusPayload,
  buildShieldStatusPayload,
} = require("../../src/interactions/helpers/dailyButtonsHelpers");
const UserQuest = require("../../src/models/UserQuest");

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
      return i.reply({
        ...buildFullCalendarPayload(streak),
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    }

    if (i.customId === "daily_btn_quests") {
      const userQuest = await UserQuest.findByPk(userId).catch(() => null);
      return i.reply({
        ...buildQuestsStatusPayload(userQuest),
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    }

    if (i.customId === "daily_btn_shield") {
      return i.reply({
        ...buildShieldStatusPayload(shieldCount, streak),
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    }
  });
}
