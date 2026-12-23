"use strict";

const { MessageFlags, AttachmentBuilder } = require("discord.js");
const cacheManager = require("../../managers/cacheManager");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");
const {
  safeParseInventory,
  findItem,
  takeItemsAtomic,
  addItemsAtomic,
} = require("../../survival/engines/inventoryHelper");
const UserQuest = require("../../models/UserQuest");
const { withDistributedLock } = require("../../utils/redisLockHelper");
const {
  COOLDOWN_MS,
  GRACE_PERIOD_MS,
  REWARD_TABLE,
  getStreakCalendarCard,
  buildChecklistSection,
  buildDailyHubRow,
  buildDailyFailureContainer,
  renderDailyCardSafe,
} = require("../helpers/dailyButtonsHelpers");

async function handleDailyClaim(interaction) {
  const userId = interaction.user.id;
  return withDistributedLock(`daily:${userId}`, 10_000, async () => {
    const displayName = ui.ux.resolveUserName(interaction);
    const now = Date.now();

    const profile = await cacheManager.getUserProfile(userId);
    const cooldowns = profile?.cooldowns || {};
    const lastDaily = cooldowns.daily ? new Date(cooldowns.daily).getTime() : 0;
    const currentStreak = Number(cooldowns.daily_streak || 0);
    const timeDiff = now - lastDaily;
    const isClaimedToday = timeDiff < COOLDOWN_MS;

    const inv = safeParseInventory(profile?.inventory);
    const shieldItem = findItem(inv, "streak_shield");
    const shieldCount = shieldItem ? shieldItem.count || 1 : 0;

    const userQuest = await UserQuest.findByPk(userId).catch(() => null);
    let questsCompleted = 0;
    const totalQuests = 3;
    if (userQuest) {
      if (userQuest.workCount >= 1) questsCompleted++;
      if (userQuest.dungeonKills >= 1) questsCompleted++;
      if (userQuest.collectCount >= 3) questsCompleted++;
      if (userQuest.isClaimed) questsCompleted = 3;
    }

    if (isClaimedToday) {
      const remainingMs = COOLDOWN_MS - timeDiff;
      const remainingHours = Math.floor(remainingMs / (60 * 60 * 1000));
      const remainingMinutes = Math.floor(
        (remainingMs % (60 * 60 * 1000)) / (60 * 1000),
      );
      const nextDay = (currentStreak % 7) + 1;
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
        `**Pratinjau Hadiah Berikutnya (Hari ke-${nextDay}):**`,
        `• ${ui.getEmoji("eco_cash")} \`+${nextReward.sukamajuCoins.toLocaleString("id-ID")} SC\``,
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

      return interaction.editReply(container);
    }

    let newStreak = 1;
    let streakMessage = "";
    let shieldUsed = false;

    if (lastDaily === 0) {
      newStreak = 1;
      streakMessage =
        "Selamat datang di klaim harian pertamamu. Masuk setiap hari untuk bonus bertingkat.";
    } else if (timeDiff <= GRACE_PERIOD_MS) {
      newStreak = currentStreak + 1;
      streakMessage = `Konsistensi luar biasa. Kamu telah login selama **${newStreak} hari berturut-turut**.`;
    } else {
      const shieldIdx = inv.findIndex((i) => i && i.id === "streak_shield");
      if (shieldIdx !== -1 && currentStreak > 1) {
        let shieldResult = null;
        try {
          shieldResult = await takeItemsAtomic(userId, [
            { id: "streak_shield", amount: 1 },
          ]);
        } catch {
          shieldResult = null;
        }
        if (shieldResult === true || shieldResult?.ok === true) {
          shieldUsed = true;
          newStreak = currentStreak + 1;
          streakMessage = `${ui.getEmoji("mod_shield")} **Jimat Pelindung Streak Digunakan.** Streak kamu berhasil diselamatkan dan bertambah ke **${newStreak} hari**.`;
        } else {
          newStreak = 1;
          streakMessage =
            "Streak sebelumnya terhenti karena melewati batas waktu 48 jam. Memulai kembali streak baru.";
        }
      } else {
        newStreak = 1;
        streakMessage =
          "Streak sebelumnya terhenti karena melewati batas waktu 48 jam. Memulai kembali streak baru.";
      }
    }

    const dayInCycle = ((newStreak - 1) % 7) + 1;
    const reward = REWARD_TABLE[dayInCycle - 1];

    const refundShield = async () => {
      if (!shieldUsed) return;
      await addItemsAtomic(userId, [{ id: "streak_shield", amount: 1 }]).catch(
        () => null,
      );
    };

    let claimResult = null;
    try {
      claimResult = await cacheManager.mutateUserProfileJson(
        userId,
        "cooldowns",
        (cd) => {
          let parsedCd = cd;
          if (typeof parsedCd === "string") {
            try {
              parsedCd = JSON.parse(parsedCd);
            } catch {
              parsedCd = {};
            }
          }
          const nextCd =
            parsedCd && typeof parsedCd === "object" && !Array.isArray(parsedCd)
              ? { ...parsedCd }
              : {};
          const txLastDaily = nextCd.daily
            ? new Date(nextCd.daily).getTime()
            : 0;
          if (
            Number.isFinite(txLastDaily) &&
            txLastDaily > 0 &&
            now - txLastDaily < COOLDOWN_MS
          ) {
            return null;
          }
          nextCd.daily = new Date(now).toISOString();
          nextCd.daily_streak = newStreak;
          return nextCd;
        },
      );
    } catch {
      claimResult = null;
    }
    if (claimResult !== true && claimResult?.ok !== true) {
      await refundShield();
      return interaction.editReply(buildDailyFailureContainer(shieldCount));
    }

    const rewardSteps = [
      () =>
        cacheManager.incrementUserSurvival(
          userId,
          "sukamajuCoins",
          reward.sukamajuCoins,
          { silent: true },
        ),
      () => cacheManager.incrementUserProfile(userId, "leveling_xp", reward.xp),
    ];
    if (reward.scholarshipVouchers > 0) {
      rewardSteps.push(() =>
        cacheManager.incrementUserSurvival(
          userId,
          "scholarshipVouchers",
          reward.scholarshipVouchers,
          { silent: true },
        ),
      );
    }
    for (const step of rewardSteps) {
      let stepResult = false;
      try {
        stepResult = await step();
      } catch {
        stepResult = false;
      }
      if (stepResult === false || stepResult?.ok === false) {
        return interaction.editReply(buildDailyFailureContainer(shieldCount));
      }
    }

    await cacheManager
      .updateUserProfile(userId, { dailyReminded: false })
      .catch(() => null);

    cacheManager.smartInvalidateUserCanvas(userId);

    const isMilestone = dayInCycle === 7;
    const titleText = isMilestone
      ? "Pencapaian Spesial: Hadiah Siklus 7 Hari Selesai"
      : "Klaim Hadiah Harian Berhasil";
    const accentColor = isMilestone ? "#FBBF24" : "#34D399";

    const updatedShieldCount = shieldItem
      ? Math.max(0, (shieldItem.count || 1) - (shieldUsed ? 1 : 0))
      : 0;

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
      `**Perolehan Hadiah (Hari ke-${dayInCycle}):**`,
      `• ${ui.getEmoji("eco_cash")} **+${reward.sukamajuCoins.toLocaleString("id-ID")} Sukamaju Koin (SC)**`,
      `• ${ui.getEmoji("npc_talk")} **+${reward.xp} Chat XP**`,
      reward.scholarshipVouchers > 0
        ? `• ${ui.getEmoji("rpg_ticket_vip")} **+${reward.scholarshipVouchers} Voucher Beasiswa (VB)**`
        : "",
      reward.bonus ? `• **Bonus Tambahan:** ${reward.bonus}` : "",
      "",
      "-# Tips: Pasang jimat di toko survival agar streak tetap terlindungi jika berhalangan.",
    ]
      .filter(Boolean)
      .join("\n");

    const cardBuf = await renderDailyCardSafe({
      displayName,
      interactionUser: interaction.user,
      streak: newStreak,
      rewardCoins: reward.sukamajuCoins,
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
  });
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
    id: "daily_btn_quests",
    label: "daily-quests-status",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const userId = interaction.user.id;
      const userQuest = await UserQuest.findByPk(userId).catch(() => null);
      const wCount = userQuest ? userQuest.workCount || 0 : 0;
      const dCount = userQuest ? userQuest.dungeonKills || 0 : 0;
      const cCount = userQuest ? userQuest.collectCount || 0 : 0;
      const claimed = userQuest ? userQuest.isClaimed : false;

      const questLines = [
        `${ui.getEmoji("ui_clipboard")} **STATUS MISI HARIAN NAURA WILDS:**`,
        "",
        `1. **Bekerja di Kota:** \`${wCount}/1 Selesai\` ${wCount >= 1 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime")} *(Gunakan \`/survival work\`)*`,
        `2. **Taklukkan Monster Dungeon:** \`${dCount}/1 Selesai\` ${dCount >= 1 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime")} *(Gunakan \`/survival dungeon\`)*`,
        `3. **Kumpulkan Bahan Alam:** \`${cCount}/3 Selesai\` ${cCount >= 3 ? ui.getEmoji("ui_check") : ui.getEmoji("naura_uptime")} *(Gunakan \`/survival collect\`)*`,
        "",
        `${ui.getEmoji("ui_gift")} **Hadiah Penyelesaian Semua Misi:** \`+2.500 SC\`, \`+150 XP\`, \`+1x Mystery Crate\``,
        claimed
          ? `\n${ui.getEmoji("ui_check")} *Semua hadiah misi harian telah berhasil diklaim hari ini!*`
          : `\n${ui.getEmoji("ui_idea")} *Selesaikan ketiga misi di atas lalu jalankan \`/survival quest\` untuk klaim hadiah!*`,
      ].join("\n");

      const questPayload = buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "Pusat Misi Harian • Naura Wilds",
        title: `${ui.getEmoji("arcade_target")} Daftar Misi Harian Aktif`,
        description: questLines,
        footerText: ui.getFooter("survival"),
      });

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
      const userId = interaction.user.id;
      const profile = await cacheManager.getUserProfile(userId);
      const inv = safeParseInventory(profile?.inventory);
      const shieldItem = findItem(inv, "streak_shield");
      const shieldCount = shieldItem ? shieldItem.count || 1 : 0;
      const currentStreak = profile?.cooldowns?.daily_streak || 0;

      const shieldDesc =
        shieldCount > 0
          ? `${ui.getEmoji("mod_shield")} **Jimat Pelindung Streak Aktif!**\n\n` +
            `Kamu memiliki **${shieldCount}x Jimat Pelindung Streak** di tas penyimpanan.\n` +
            "Jika suatu saat kamu berhalangan hadir dan melewatkan login harian (antara 48 s/d 72 jam), jimat ini akan otomatis digunakan untuk menyelamatkan rantai streak milikmu agar tidak tereset ke Hari ke-1.\n\n" +
            `• **Streak Saat Ini:** **${currentStreak} Hari**\n` +
            `• **Status Perlindungan:** **AMAN & AKTIF** ${ui.getEmoji("mod_shield")}`
          : `${ui.getEmoji("rank_unranked")} **Belum Memiliki Pelindung Streak**\n\n` +
            "Kamu saat ini tidak memiliki Jimat Pelindung Streak di tas.\n" +
            "Jika kamu melewatkan login lebih dari 48 jam, streak harianmu akan terputus dan kembali ke Hari ke-1.\n\n" +
            `${ui.getEmoji("ui_idea")} **Tips:** Dapatkan **Jimat Pelindung Streak** di Toko Survival (\`/survival shop\`) untuk mengamankan streak panjangmu!`;

      const shieldPayload = buildContainerV2({
        accentColorHex: shieldCount > 0 ? "#10B981" : "#F59E0B",
        authorName: "Sistem Proteksi Streak • Naura",
        title:
          shieldCount > 0
            ? `${ui.getEmoji("mod_shield")} Streak Kamu Dilindungi`
            : `${ui.getEmoji("mod_warn")} Perhatian Streak Harian`,
        description: shieldDesc,
        footerText: ui.getFooter("core"),
      });

      return interaction.editReply({
        ...shieldPayload,
        flags: MessageFlags.Ephemeral | MessageFlags.IsComponentsV2,
      });
    },
  },
];
