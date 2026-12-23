"use strict";

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");
const canvasWorkerPool = require("../../canvas/canvasWorkerPool");
const { logger } = require("../../managers/logger");

const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const GRACE_PERIOD_MS = 48 * 60 * 60 * 1000;

const REWARD_TABLE = [
  { day: 1, sukamajuCoins: 1000, xp: 50, scholarshipVouchers: 0, bonus: null },
  { day: 2, sukamajuCoins: 1500, xp: 75, scholarshipVouchers: 0, bonus: null },
  {
    day: 3,
    sukamajuCoins: 2000,
    xp: 100,
    scholarshipVouchers: 0,
    bonus: `${ui.getEmoji("ui_box")} 1x Mystery Lootbox`,
  },
  { day: 4, sukamajuCoins: 2500, xp: 150, scholarshipVouchers: 0, bonus: null },
  {
    day: 5,
    sukamajuCoins: 3500,
    xp: 200,
    scholarshipVouchers: 1,
    bonus: `${ui.getEmoji("rpg_ticket_vip")} 1x Voucher Beasiswa`,
  },
  { day: 6, sukamajuCoins: 5000, xp: 250, scholarshipVouchers: 0, bonus: null },
  {
    day: 7,
    sukamajuCoins: 10000,
    xp: 500,
    scholarshipVouchers: 3,
    bonus: `${ui.getEmoji("ui_glow_star")} 3x Voucher Beasiswa + ${ui.getEmoji("arcade_hanafuda")} Rare Card Pack`,
  },
];

function formatCalendarStampRow(daysSubset, activeIndex) {
  return daysSubset
    .map((d) => {
      const isClaimed = d.day < activeIndex;
      const isToday = d.day === activeIndex;
      const badge = isClaimed
        ? ui.getEmoji("ui_check")
        : isToday
          ? ui.getEmoji("ui_fire")
          : ui.getEmoji("mod_lock");
      return `\`[${d.label}]\` ${badge} ${d.icon} **${d.reward}**`;
    })
    .join("  •  ");
}

function getStreakCalendarCard(currentDay) {
  const activeIndex = ((currentDay - 1) % 7) + 1;
  const days = [
    {
      day: 1,
      label: "Day 1",
      reward: "1.000 SC",
      icon: ui.getEmoji("eco_cash"),
    },
    {
      day: 2,
      label: "Day 2",
      reward: "1.500 SC",
      icon: ui.getEmoji("eco_cash"),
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
      icon: ui.getEmoji("eco_cash"),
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
      icon: ui.getEmoji("eco_cash"),
    },
    {
      day: 7,
      label: "Day 7",
      reward: "Jackpot Kosmik",
      icon: ui.getEmoji("ui_crown"),
    },
  ];

  const stampRow1 = formatCalendarStampRow(days.slice(0, 4), activeIndex);
  const stampRow2 = formatCalendarStampRow(days.slice(4), activeIndex);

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
      .setEmoji(ui.parseEmoji(ui.getEmoji("ui_clipboard") || "📋"))
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId("daily_btn_shield")
      .setLabel(`Pelindung Streak (${shieldCount})`)
      .setEmoji(ui.parseEmoji(ui.getEmoji("mod_shield") || "🛡️"))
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

async function renderDailyCardSafe({
  displayName,
  interactionUser,
  streak,
  rewardCoins,
  isMilestone,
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
      bonusMultiplier: isMilestone ? "1.5x" : "1.0x",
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
  REWARD_TABLE,
  getStreakCalendarCard,
  buildChecklistSection,
  buildDailyHubRow,
  buildDailyFailureContainer,
  renderDailyCardSafe,
};
