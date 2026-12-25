"use strict";

const { MessageFlags, AttachmentBuilder } = require("discord.js");
const cacheManager = require("../../managers/cacheManager");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");
const {
  safeParseInventory,
  findItem,
} = require("../../survival/engines/inventoryHelper");
const UserQuest = require("../../models/UserQuest");
const { claimGlobalDaily } = require("../../domain/dailyClaim");
const {
  CYCLE_DAYS,
  REWARD_TABLE,
  getStreakCalendarCard,
  formatRewardBullets,
  buildChecklistSection,
  buildDailyHubRow,
  buildDailyFailureContainer,
  buildFullCalendarPayload,
  buildQuestsStatusPayload,
  buildShieldStatusPayload,
  renderDailyCardSafe,
} = require("../helpers/dailyButtonsHelpers");

async function getQuestCounts(userId) {
  const userQuest = await UserQuest.findByPk(userId).catch(() => null);
  let questsCompleted = 0;
  const totalQuests = 3;
  if (userQuest) {
    if (userQuest.workCount >= 1) questsCompleted++;
    if (userQuest.dungeonKills >= 1) questsCompleted++;
    if (userQuest.collectCount >= 3) questsCompleted++;
    if (userQuest.isClaimed) questsCompleted = 3;
  }
  return { userQuest, questsCompleted, totalQuests };
}

function buildCooldownContainer({
  displayName,
  remainingMs,
  currentStreak,
  questsCompleted,
  totalQuests,
  shieldCount,
}) {
  const safeMs = Math.max(0, Number(remainingMs) || 0);
  const remainingHours = Math.floor(safeMs / (60 * 60 * 1000));
  const remainingMinutes = Math.floor(
    (safeMs % (60 * 60 * 1000)) / (60 * 1000),
  );
  const nextDay = (currentStreak % CYCLE_DAYS) + 1;
  const nextReward = REWARD_TABLE[nextDay - 1];

  const checklistText = buildChecklistSection({
    isClaimedToday: true,
    currentStreak,
    questsCompleted,
    totalQuests,
    shieldCount,
  });

  const desc = [
    `Halo **${displayName}**. Hadiah harian kamu untuk hari ini telah selesai diambil.`,
    "",
    checklistText,
    "",
    `${ui.getEmoji("naura_uptime")} **Waktu Tunggu:** \`${remainingHours} jam ${remainingMinutes} menit\` lagi`,
    "",
    `${getStreakCalendarCard(currentStreak)}`,
    "",
    `**Pratinjau Hadiah Berikutnya (Hari ke-${nextDay}/${CYCLE_DAYS}):**`,
    ...formatRewardBullets(nextReward, true),
  ]
    .filter(Boolean)
    .join("\n");

  return buildContainerV2({
    accentColorHex: "#FBBF24",
    authorName: "Daily Rewards & Streak Hub",
    title: "Klaim Harian Dalam Waktu Tunggu",
    description: desc,
    buttonsRow: buildDailyHubRow(true, shieldCount),
    expression: "sleepy",
    footerText: ui.getFooter("core"),
  });
}

async function handleDailyClaim(interaction) {
  const userId = interaction.user.id;
  const displayName = ui.ux.resolveUserName(interaction);
  const now = Date.now();

  const profile = await cacheManager.getUserProfile(userId);
  const inv = safeParseInventory(profile?.inventory);
  const shieldItem = findItem(inv, "streak_shield");
  const initialShieldCount = shieldItem
    ? shieldItem.amount || shieldItem.count || 1
    : 0;

  const { questsCompleted, totalQuests } = await getQuestCounts(userId);

  const claim = await claimGlobalDaily(userId, now);
  if (!claim.ok) {
    if (claim.reason === "COOLDOWN" || claim.reason === "ALREADY_CLAIMED") {
      const currentStreak =
        claim.streak ?? Number(profile?.cooldowns?.daily_streak || 0);
      return interaction.editReply(
        buildCooldownContainer({
          displayName,
          remainingMs: claim.remainingMs || 0,
          currentStreak,
          questsCompleted,
          totalQuests,
          shieldCount: initialShieldCount,
        }),
      );
    }
    return interaction.editReply(
      buildDailyFailureContainer(initialShieldCount),
    );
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
    streakMessage = `${ui.getEmoji("mod_shield")} **Jimat Pelindung Streak Digunakan.** Streak kamu berhasil diselamatkan dan bertambah ke **${newStreak} hari**.`;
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
  const accentColor = isGrand ? "#F59E0B" : isMilestone ? "#FBBF24" : "#34D399";

  const checklistText = buildChecklistSection({
    isClaimedToday: true,
    currentStreak: newStreak,
    questsCompleted,
    totalQuests,
    shieldCount: updatedShieldCount,
  });

  const desc = [
    `Halo **${displayName}**. ${streakMessage}`,
    "",
    checklistText,
    "",
    `${getStreakCalendarCard(newStreak)}`,
    "",
    `**Perolehan Hadiah (Hari ke-${dayInCycle}/${CYCLE_DAYS}):**`,
    ...formatRewardBullets(reward, false),
    "",
    "-# Tips: Tekan Kalender 30 Hari untuk melihat seluruh jadwal hadiah bulanan.",
  ]
    .filter(Boolean)
    .join("\n");

  const cardBuf = await renderDailyCardSafe({
    displayName,
    interactionUser: interaction.user,
    streak: newStreak,
    rewardCoins: reward.sukamajuCoins,
    isGrand,
    isMilestone,
    questsCompleted,
    totalQuests,
  });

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

  return interaction.editReply(container);
}

module.exports = [
  {
    id: "btn_daily_claim",
    label: "daily-claim-digest",
    defer: "update",
    async handler(interaction) {
      return handleDailyClaim(interaction);
    },
  },
  {
    id: "daily_btn_claim",
    label: "daily-claim-hub",
    defer: "update",
    async handler(interaction) {
      return handleDailyClaim(interaction);
    },
  },
  {
    id: "digest_btn_daily",
    label: "daily-claim-digest-alias",
    defer: "update",
    async handler(interaction) {
      return handleDailyClaim(interaction);
    },
  },
  {
    id: "daily_btn_calendar_full",
    label: "daily-calendar-full-30",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const profile = await cacheManager.getUserProfile(interaction.user.id);
      const currentStreak = Number(profile?.cooldowns?.daily_streak || 0);
      const calPayload = buildFullCalendarPayload(currentStreak);
      return interaction.editReply({
        ...calPayload,
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    },
  },
  {
    id: "daily_btn_quests",
    label: "daily-quests-status",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const userQuest = await UserQuest.findByPk(interaction.user.id).catch(
        () => null,
      );
      const questPayload = buildQuestsStatusPayload(userQuest);
      return interaction.editReply({
        ...questPayload,
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    },
  },
  {
    id: "daily_btn_shield",
    label: "daily-shield-status",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const profile = await cacheManager.getUserProfile(interaction.user.id);
      const inv = safeParseInventory(profile?.inventory);
      const shieldItem = findItem(inv, "streak_shield");
      const shieldCount = shieldItem
        ? shieldItem.amount || shieldItem.count || 1
        : 0;
      const currentStreak = Number(profile?.cooldowns?.daily_streak || 0);
      const shieldPayload = buildShieldStatusPayload(
        shieldCount,
        currentStreak,
      );
      return interaction.editReply({
        ...shieldPayload,
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    },
  },
];
