"use strict";

/**
 * @module achievements
 * @description Subcommand /survival profile achievements - Hall of Fame V2
 * Menampilkan 32 pencapaian (4 kategori x 8) dengan progress bar emoji V7,
 * filter kategori interaktif, auto-sync hadiah atomik, dan pemilih gelar (<=25 opsi).
 */

const { logger } = require("../../../src/managers/logger");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  AttachmentBuilder,
  ComponentType,
} = require("discord.js");
const UserAchievement = require("../../../src/models/UserAchievement");
const achievementsPool = require("../../../src/survival/data/achievementsData");
const achievementTracker = require("../../../src/survival/helpers/achievementTracker");
const canvasWorkerPool = require("../../../src/canvas/canvasWorkerPool");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");

const COLLECTOR_TIMEOUT_MS = 90000;
const CUSTOM_EMOJI_REGEX = /^<(a)?:(\w+):(\d+)>$/;
const ACHIEVEMENT_IMAGE_NAME = "achievement.png";
const SELECT_MENU_CUSTOM_ID = "set_active_title";
const MAX_LABEL_LENGTH = 100;
const MAX_SELECT_OPTIONS = 25;

function getEmoji(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

function toSelectEmoji(raw) {
  if (typeof raw !== "string" || raw.length === 0) return undefined;
  const match = raw.match(CUSTOM_EMOJI_REGEX);
  if (!match) return raw;
  return { id: match[3], name: match[2], animated: Boolean(match[1]) };
}

function buildCategoryRow(activeCatId, disabled = false) {
  const row = new ActionRowBuilder();
  for (const cat of achievementsPool.CATEGORIES) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`ach_cat_${cat.id}`)
        .setLabel(cat.shortLabel)
        .setEmoji(toSelectEmoji(getEmoji(cat.emojiKey, cat.emojiFallback)))
        .setStyle(
          cat.id === activeCatId ? ButtonStyle.Primary : ButtonStyle.Secondary,
        )
        .setDisabled(disabled),
    );
  }
  return row;
}

function buildTitleSelectRow(unlocked, activeCatId, disabled = false) {
  if (!unlocked || unlocked.length === 0) return null;
  // Prioritaskan gelar terbuka di kategori aktif, lalu sisa gelar lain (maks 25 opsi Discord).
  const prioritized = [
    ...unlocked.filter((a) => a.category === activeCatId),
    ...unlocked.filter((a) => a.category !== activeCatId),
  ].slice(0, MAX_SELECT_OPTIONS);

  const options = prioritized.map((a) => {
    const opt = {
      label: a.title.substring(0, MAX_LABEL_LENGTH),
      description: `${a.tierLabel} - ${a.rewardLabel}`.substring(
        0,
        MAX_LABEL_LENGTH,
      ),
      value: a.id,
    };
    const emoji = toSelectEmoji(a.emoji);
    if (emoji) opt.emoji = emoji;
    return opt;
  });

  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(SELECT_MENU_CUSTOM_ID)
      .setPlaceholder("Pilih gelar yang mau dipakai di profilmu...")
      .setDisabled(disabled)
      .addOptions(options),
  );
}

async function renderAchievementBanner(user, achievement) {
  const files = [];
  let bannerName;

  try {
    const buffer = await canvasWorkerPool.execute({
      task: "renderAchievement",
      payload: {
        user,
        title: achievement.title,
        subtitle: achievement.description,
        badgeColor: achievement.color,
      },
      userId: user.id,
    });
    files.push(new AttachmentBuilder(buffer, { name: ACHIEVEMENT_IMAGE_NAME }));
    bannerName = ACHIEVEMENT_IMAGE_NAME;
  } catch (err) {
    logger.warn(
      "[achievements:execute] Render visual canvas gagal: " +
        (err?.message || err),
    );
  }

  return { files, bannerName };
}

function buildHallOfFamePayload({
  user,
  unlockedIds,
  activeTitleId,
  activeCatId,
  newlyUnlockedIds = [],
  disabled = false,
  bannerName,
  files = [],
  statusNotice = "",
}) {
  const validIds = new Set(achievementsPool.map((a) => a.id));
  const cleanUnlockedIds = [
    ...new Set((unlockedIds || []).filter((id) => validIds.has(id))),
  ];
  const unlockedSet = new Set(cleanUnlockedIds);
  const unlocked = achievementsPool.filter((a) => unlockedSet.has(a.id));

  const totalCount = achievementsPool.length;
  const totalPct =
    totalCount > 0
      ? Math.round((cleanUnlockedIds.length / totalCount) * 100)
      : 0;
  const totalBar = ui.buildProgressEmojiBar({
    current: cleanUnlockedIds.length,
    target: totalCount,
    length: 8,
    tone: "sakura",
    fullTone: "gold",
  });

  const activeCat =
    achievementsPool.CATEGORY_MAP[activeCatId] ||
    achievementsPool.CATEGORIES[0];
  const catItems = achievementsPool.getByCategory(activeCat.id);
  const catUnlocked = catItems.filter((a) => unlockedSet.has(a.id)).length;
  const catBar = ui.buildProgressEmojiBar({
    current: catUnlocked,
    target: catItems.length,
    length: 8,
    tone: "gold",
    fullTone: "gold",
  });

  const activeTitle = activeTitleId
    ? achievementsPool.getById(activeTitleId)
    : null;

  const lines = [];
  if (statusNotice) {
    lines.push(statusNotice, "");
  }
  if (newlyUnlockedIds.length > 0) {
    const newNames = newlyUnlockedIds
      .map((id) => achievementsPool.getById(id))
      .filter(Boolean)
      .map((a) => `**${a.title}** (\`${a.rewardLabel}\`)`)
      .join(", ");
    lines.push(
      `${getEmoji("gift", "🎁")} **Baru Terbuka & Cair:** ${newNames}`,
      "",
    );
  }

  lines.push(
    `**Progres Total:** ${totalBar} \`${cleanUnlockedIds.length}/${totalCount}\` (${totalPct}%)`,
    `**Gelar Aktif:** ${activeTitle ? `${activeTitle.emoji} **${activeTitle.title}**` : "*Belum dipasang*"}`,
    "",
    `### ${getEmoji(activeCat.emojiKey, activeCat.emojiFallback)} ${activeCat.label}`,
    `${catBar} \`${catUnlocked}/${catItems.length}\``,
    "",
  );

  for (const ach of catItems) {
    const isOpen = unlockedSet.has(ach.id);
    const tierMeta =
      achievementsPool.TIERS[ach.tier] || achievementsPool.TIERS.bronze;
    const statusIcon = isOpen
      ? getEmoji("ui_check", "✅")
      : getEmoji("mod_lock", "🔒");
    lines.push(
      `${statusIcon} ${ach.emoji} **${ach.title}** \`[${tierMeta.label}]\` - \`${ach.rewardLabel}\`\n> *${ach.description}*`,
    );
  }

  if (unlocked.length === 0) {
    lines.push(
      "",
      "-# Mainkan aktivitas Survival, Tempur, Ekonomi, atau Arcade untuk membuka pencapaian pertamamu!",
    );
  } else {
    lines.push(
      "",
      "-# Pilih kategori dengan tombol di bawah, atau pasang gelar dari dropdown.",
    );
  }

  const rows = [buildCategoryRow(activeCat.id, disabled)];
  const selectRow = buildTitleSelectRow(unlocked, activeCat.id, disabled);
  if (selectRow) rows.push(selectRow);

  return buildContainerV2({
    accentColorHex: activeCat.color || "#FFD700",
    authorName: "Naura Hall of Fame",
    title: `${getEmoji("trophy", "🏆")} Koleksi Pencapaian ${user.displayName || user.username}`,
    iconURL: user.displayAvatarURL(),
    description: lines.join("\n"),
    buttonsRow: rows,
    bannerAttachmentName: bannerName,
    files,
    footerText: activeTitle
      ? `Gelar aktif: ${activeTitle.title} | Naura Wilds Hall of Fame`
      : ui.getFooter("survival"),
  });
}

module.exports = {
  async execute(interaction) {
    const user = interaction.user;

    // Auto-sinkronisasi & pencairan atomik hadiah untuk milestone yang baru terpenuhi.
    const newlyUnlockedIds = await achievementTracker
      .checkAndUnlock(user.id)
      .catch(() => []);

    const [achievementData] = await UserAchievement.findOrCreate({
      where: { userId: user.id },
    });

    let activeCatId = "survival";
    const unlockedIds = Array.isArray(achievementData.unlockedAchievements)
      ? achievementData.unlockedAchievements
      : [];
    let activeTitleId = achievementData.activeTitle || null;

    const initialPayload = buildHallOfFamePayload({
      user,
      unlockedIds,
      activeTitleId,
      activeCatId,
      newlyUnlockedIds,
    });

    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(initialPayload);
    } else {
      await interaction.reply(initialPayload);
    }
    const message = await interaction.fetchReply();

    const collector = message.createMessageComponentCollector({
      filter: (i) => i.user.id === user.id,
      time: COLLECTOR_TIMEOUT_MS,
      componentType: undefined,
    });

    collector.on("collect", async (i) => {
      if (i.customId.startsWith("ach_cat_")) {
        const nextCat = i.customId.replace("ach_cat_", "");
        if (!achievementsPool.CATEGORY_MAP[nextCat]) return;
        activeCatId = nextCat;
        await i.deferUpdate();
        return i.editReply(
          buildHallOfFamePayload({
            user,
            unlockedIds,
            activeTitleId,
            activeCatId,
          }),
        );
      }

      if (
        i.customId === SELECT_MENU_CUSTOM_ID &&
        i.componentType === ComponentType.StringSelect
      ) {
        await i.deferUpdate();
        const selected = achievementsPool.getById(i.values[0]);
        if (!selected || !unlockedIds.includes(selected.id)) return;

        activeTitleId = selected.id;
        achievementData.activeTitle = selected.id;
        await achievementData.save({ fields: ["activeTitle"] });

        const { files, bannerName } = await renderAchievementBanner(
          user,
          selected,
        );

        return i.editReply(
          buildHallOfFamePayload({
            user,
            unlockedIds,
            activeTitleId,
            activeCatId,
            bannerName,
            files,
            statusNotice: `${getEmoji("ui_check", "✅")} Gelar aktif diganti menjadi **${selected.title}**!`,
          }),
        );
      }
    });

    collector.on("end", async (collected, reason) => {
      if (reason !== "time") return;
      await interaction
        .editReply(
          buildHallOfFamePayload({
            user,
            unlockedIds,
            activeTitleId,
            activeCatId,
            disabled: true,
          }),
        )
        .catch(() => {});
    });
  },
};
