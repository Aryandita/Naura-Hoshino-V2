"use strict";

/**
 * @module story
 * @description Subcommand /survival story - Main quest tracker dengan narasi cerita utama Naura Wilds.
 *
 * Fitur Utama:
 * - Arc/chapter tracking dari rpg_state
 * - Narrative text per chapter dari questData
 * - Challenge label dan objective display
 * - Progress indicator (completed/in-progress)
 */

const {
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ComponentType,
} = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
// ============================================================================
// CONSTANTS
// ============================================================================

const ui = require("../../../src/config/ui");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const { sequelize } = require("../../../src/managers/dbManager");
const {
  defineStoryIsolatedModel,
  createStoryIsolatedStore,
} = require("../../../src/survival/engines/storyIsolatedStore");
const {
  createSliceOfLifeSession,
} = require("../../../src/survival/engines/sliceOfLifeSession");
const visualNovelRenderer = require("../../../src/survival/engines/visualNovelRenderer");
const npcBackstoryEngine = require("../../../src/survival/engines/npcBackstoryEngine");
const npcScheduleEngine = require("../../../src/survival/engines/npcScheduleEngine");
const cacheManager = require("../../../src/managers/cacheManager");
const {
  isPrologueStagingMode,
  isAllowedPrologueStagingInteraction,
  getSyntheticUserSurvival,
} = require("../../../src/config/prologueStagingIsolation");
const {
  createManagedCollector,
} = require("../../../src/utils/interactionPipeline");

const storyModel =
  sequelize.models.SliceOfLifeProgressV1 || defineStoryIsolatedModel(sequelize);
const sliceStore = createStoryIsolatedStore(storyModel);
const sliceSession = createSliceOfLifeSession({
  store: sliceStore,
  renderer: visualNovelRenderer,
  createCollector: createManagedCollector,
  buildComplete: (description) =>
    buildContainerV2({
      title: "Cerita Sukamaju",
      description,
      footerText: ui.getFooter("survival"),
    }),
  buildError: (description) =>
    buildErrorContainerV2({
      title: "Cerita Sukamaju",
      description,
      footerText: ui.getFooter("survival"),
    }),
});
// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  data: new SlashCommandBuilder()
    .setName("story")
    .setDescription("Visual Novel Story Mode - Jelajahi cerita Naura Wilds")
    .addSubcommand((sub) =>
      sub.setName("start").setDescription("Mulai atau lanjutkan story mode"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("backstory")
        .setDescription("Baca latar belakang cerita NPC")
        .addStringOption((opt) =>
          opt
            .setName("npc")
            .setDescription("Pilih NPC")
            .setRequired(true)
            .addChoices(
              { name: "Ningsih", value: "ningsih" },
              { name: "Tari", value: "tari" },
              { name: "Bidan Sari", value: "bidan_sari" },
              { name: "Bu Ratna", value: "bu_ratna" },
              { name: "Bagas", value: "bagas" },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName("schedule")
        .setDescription("Lihat jadwal aktivitas NPC")
        .addStringOption((opt) =>
          opt
            .setName("npc")
            .setDescription("Pilih NPC (kosongkan untuk lihat semua)")
            .setRequired(false),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("progress").setDescription("Cek progres story mode kamu"),
    ),

  /**
   * Handler utama untuk command /survival story
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    if (
      isPrologueStagingMode() &&
      !isAllowedPrologueStagingInteraction(interaction)
    ) {
      const payload = buildErrorContainerV2({
        title: "Mode Staging Prolog Terbatas",
        description:
          "Pada mode staging terisolasi, `/survival profile story` hanya dapat dijalankan di server Discord uji yang dikonfigurasi.",
        footerText: ui.getFooter("survival"),
      });
      if (interaction.deferred || interaction.replied) {
        return interaction.editReply(payload).catch(() => {});
      }
      return interaction.reply(payload).catch(() => {});
    }

    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply().catch(() => {});
    }

    const requestedSub = interaction.options.getSubcommand();
    // `/survival ... story` meneruskan nama subcommand induk, bukan `start`.
    const sub = requestedSub === "story" ? "start" : requestedSub;
    const userId = interaction.user.id;
    const lang = interaction.localeLang || "id";

    if (isPrologueStagingMode() && sub !== "start") {
      return interaction.editReply(
        buildErrorContainerV2({
          title: "Mode Staging Prolog",
          description:
            "Pada mode staging terisolasi hanya subcommand prolog yang tersedia.",
          footerText: ui.getFooter("survival"),
        }),
      );
    }

    try {
      if (sub === "start") {
        return await handleStoryStart(interaction, userId, lang);
      } else if (sub === "backstory") {
        return await handleBackstory(interaction, userId, lang);
      } else if (sub === "schedule") {
        return await handleSchedule(interaction, userId, lang);
      } else if (sub === "progress") {
        return await handleProgress(interaction, userId, lang);
      }
    } catch (error) {
      const payload = buildErrorContainerV2({
        title: `${ui.getEmoji("hmph", "❌")} ${lang === "id" ? "Terjadi Kesalahan" : "Error Occurred"}`,
        description:
          error.message ||
          (lang === "id" ? "Coba lagi nanti." : "Please try again later."),
        footerText: ui.getFooter("survival"),
      });
      await interaction.editReply(payload).catch(() => {});
    }
  },
};

/**
 * Handle Story Mode visual novel play
 */
async function handleStoryStart(interaction, userId, lang) {
  const survival = isPrologueStagingMode()
    ? getSyntheticUserSurvival(userId)
    : await cacheManager.getUserSurvival(userId);
  if (!survival) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: `${ui.getEmoji("hmph", "❌")} ${lang === "id" ? "Belum Memulai Petualangan" : "Adventure Not Started"}`,
        description:
          lang === "id"
            ? "Kamu harus memulai petualangan survival terlebih dahulu dengan `/survival start` sebelum bisa mengakses Story Mode."
            : "You must start your survival adventure with `/survival start` before accessing Story Mode.",
        footerText: ui.getFooter("survival"),
      }),
    );
  }

  return sliceSession.start(interaction);
}

/**
 * Handle NPC Backstories list & detail reading
 */
async function handleBackstory(interaction, userId, lang) {
  const npcId = interaction.options.getString("npc");
  const backstories = await npcBackstoryEngine.getAvailableBackstories(
    userId,
    npcId,
  );

  if (backstories.length === 0) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: `${ui.getEmoji("hmph", "❌")} ${lang === "id" ? "Tidak Ada Backstory" : "No Backstory Available"}`,
        description:
          lang === "id"
            ? "Kamu belum membuka backstory untuk NPC ini. Tingkatkan relationship level untuk membuka cerita latar belakang mereka."
            : "You haven't unlocked any backstory for this NPC yet. Increase your relationship level to unlock their background stories.",
        buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
        footerText: ui.getFooter("survival"),
      }),
    );
  }

  const lines = backstories.map((b) => {
    const status = b.isUnlocked
      ? ui.getEmoji("ui_check")
      : ui.getEmoji("mod_lock") || "🔒";
    return `${status} **Level ${b.level}:** ${b.title}`;
  });

  const unlockedBackstories = backstories.filter((b) => b.isUnlocked);
  const components = [];

  if (unlockedBackstories.length > 0) {
    const select = new StringSelectMenuBuilder()
      .setCustomId("story_read_backstory")
      .setPlaceholder(
        lang === "id"
          ? "Pilih kisah yang ingin dibaca..."
          : "Select story to read...",
      )
      .addOptions(
        unlockedBackstories.map((b) => ({
          label: `Level ${b.level}: ${b.title}`.substring(0, 100),
          description: b.unlockCondition.substring(0, 100),
          value: `${b.level}`,
        })),
      );
    components.push(new ActionRowBuilder().addComponents(select));
  }

  components.push(survivalUI.buildSurvivalActionRow("town", userId));

  const payload = buildContainerV2({
    accentColorHex: survivalUI.getColor("emerald"),
    authorName:
      lang === "id" ? "NPC Backstory Collection" : "NPC Backstory Collection",
    title: `${ui.getEmoji("book", "📚")} ${lang === "id" ? "Daftar Backstory" : "Backstory List"}`,
    description: `${lines.join("\n")}\n\n${lang === "id" ? "Pilih salah satu kisah yang sudah terbuka dari menu dropdown di bawah untuk membaca lengkap kisahnya." : "Select an unlocked story from dropdown below to read full lore."}`,
    buttonsRow: components,
    footerText: ui.getFooter("survival"),
  });

  const message = await interaction.editReply(payload);

  if (unlockedBackstories.length > 0) {
    createManagedCollector(message, interaction.user, {
      time: 120000,
      componentType: ComponentType.StringSelect,
      onCollect: async (i) => {
        await i.deferUpdate().catch(() => {});
        const selectedLevel = parseInt(i.values[0], 10);
        const storyItem = unlockedBackstories.find(
          (b) => b.level === selectedLevel,
        );

        if (!storyItem) return;

        const readerPayload = buildContainerV2({
          accentColorHex: survivalUI.getColor("moss"),
          authorName: `Backstory • ${npcId.toUpperCase()}`,
          title: `${ui.getEmoji("edu_word") || "📖"} ${storyItem.title}`,
          description: storyItem.content,
          buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
          footerText: ui.getFooter("survival"),
        });

        return i.editReply(readerPayload);
      },
    });
  }

  return message;
}

/**
 * Handle NPC schedule inspection
 */
async function handleSchedule(interaction, userId, lang) {
  const npcId = interaction.options.getString("npc");
  const survival = await cacheManager.getUserSurvival(userId);
  const hour = survival?.inGameHour || 8;

  if (npcId) {
    const state = npcScheduleEngine.getNpcStateAtTime(npcId, hour);
    const appearanceDesc = npcScheduleEngine.getAppearanceDescription(
      npcId,
      state.portraitVariant,
    );

    const payload = buildContainerV2({
      accentColorHex: survivalUI.getColor("emerald"),
      authorName: lang === "id" ? "NPC Schedule" : "NPC Schedule",
      title: `${ui.getEmoji("clock", "🕐")} ${lang === "id" ? "Jadwal Aktivitas NPC" : "NPC Activity Schedule"}`,
      description:
        lang === "id"
          ? `**Jam In-Game:** ${hour}:00\n**Lokasi:** ${state.location}\n**Aktivitas:** ${state.activity}\n**Status:** ${state.isAvailable ? "Tersedia" : "Tidak Tersedia"}${appearanceDesc ? `\n**Penampilan:** ${appearanceDesc}` : ""}`
          : `**In-Game Hour:** ${hour}:00\n**Location:** ${state.location}\n**Activity:** ${state.activity}\n**Status:** ${state.isAvailable ? "Available" : "Unavailable"}${appearanceDesc ? `\n**Appearance:** ${appearanceDesc}` : ""}`,
      buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
      footerText: ui.getFooter("survival"),
    });

    return await interaction.editReply(payload);
  }

  const locations = [
    "town_square",
    "market",
    "cafe",
    "farm",
    "clinic",
    "school",
    "smithy",
  ];
  const availableNpcs = [];

  for (const loc of locations) {
    const npcs = npcScheduleEngine.getAvailableNpcsAtLocation(loc, hour);
    availableNpcs.push(...npcs);
  }

  if (availableNpcs.length === 0) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: `${ui.getEmoji("hmph", "❌")} ${lang === "id" ? "Tidak Ada NPC" : "No NPCs Available"}`,
        description:
          lang === "id"
            ? `Tidak ada NPC yang tersedia pada jam ${hour}:00. Coba cek lagi di waktu lain.`
            : `No NPCs available at hour ${hour}:00. Try checking again at a different time.`,
        buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
        footerText: ui.getFooter("survival"),
      }),
    );
  }

  const lines = availableNpcs.slice(0, 10).map((npc) => {
    return `• **${npc.name}** (${npc.title})\n  ${ui.getEmoji("ui_location")} ${npc.currentState.location} - ${npc.currentState.activity}`;
  });

  const payload = buildContainerV2({
    accentColorHex: survivalUI.getColor("emerald"),
    authorName: lang === "id" ? "NPC Schedule" : "NPC Schedule",
    title: `${ui.getEmoji("clock", "🕐")} ${lang === "id" ? "NPC Tersedia Saat Ini" : "Currently Available NPCs"}`,
    description: `${lang === "id" ? `**Jam In-Game:** ${hour}:00\n\n` : `**In-Game Hour:** ${hour}:00\n\n`}${lines.join("\n\n")}`,
    buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
    footerText: ui.getFooter("survival"),
  });

  return await interaction.editReply(payload);
}

/**
 * Handle user's story progress report
 */
async function handleProgress(interaction, userId) {
  const result = await sliceStore.read(userId);
  if (!result.ok)
    return interaction.editReply(
      buildErrorContainerV2({
        title: "Progres belum tersedia",
        description: "Progres cerita belum dapat dibaca. Coba lagi nanti.",
        footerText: ui.getFooter("survival"),
      }),
    );
  const description = result.progress.completed
    ? "Prolog sudah selesai."
    : "Prolog sedang berjalan. Gunakan `/survival profile story` untuk melanjutkan.";
  return interaction.editReply(
    buildContainerV2({
      title: "Progres Cerita",
      description,
      footerText: ui.getFooter("survival"),
    }),
  );
}
