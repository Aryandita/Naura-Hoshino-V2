"use strict";

const { MessageFlags, AttachmentBuilder } = require("discord.js");
const astralService = require("../../services/astralService");
const mysteryEngine = require("../../ai/mysteryEngine");
const canvasWorkerPool = require("../../canvas/canvasWorkerPool");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../utils/NauraContainerBuilder");
const {
  adaptSurvivalInteraction,
} = require("../../survival/helpers/survivalContext");
const ui = require("../../config/ui");

module.exports = [
  {
    id: "astral_weather_quick",
    label: "astral-weather-quick",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const weather = await astralService.getGuildAstralWeather(
        interaction.guildId,
        [],
      );
      const files = [];
      let mediaUrl;
      try {
        const bannerBuffer = await canvasWorkerPool.execute({
          task: "renderAstralWeather",
          payload: { weather },
          userId: interaction.user.id,
        });
        if (bannerBuffer) {
          files.push(
            new AttachmentBuilder(bannerBuffer, { name: "astral-weather.png" }),
          );
          mediaUrl = "attachment://astral-weather.png";
        }
      } catch {
        // Fallback tanpa banner gambar jika worker canvas sedang sibuk.
      }
      const buffList = Object.entries(weather.buffs || {})
        .map(([k, v]) => `- **${k}**: \`+${v}%\``)
        .join("\n");
      const payload = buildContainerV2({
        authorName: "HOSHINO ASTRAL SANCTUARY",
        title: `${weather.emoji} Cuaca Astral: ${weather.name}`,
        description: [
          weather.description,
          "",
          `${ui.getEmoji("ai_sparkle") || "✨"} **Efek & Buff Server Aktif:**`,
          buffList || "- Tidak ada buff aktif saat ini.",
        ].join("\n"),
        mediaUrl,
        files,
        footerText: ui.getFooter("utility"),
      });
      return interaction.editReply({
        ...payload,
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
    },
  },
  {
    id: "mystery_btn_clue",
    label: "mystery-btn-clue",
    defer: "reply",
    async handler(interaction) {
      const guildId = interaction.guildId;
      if (!guildId) {
        return interaction.editReply(
          buildErrorContainerV2({
            title: "Khusus Server",
            description: "Fitur investigasi hanya tersedia di dalam server.",
            footerText: ui.getFooter("utility"),
          }),
        );
      }
      const res = await mysteryEngine.revealNextClue(guildId);
      if (!res.success) {
        let msg = "Gagal membuka petunjuk.";
        if (res.reason === "NO_ACTIVE_INVESTIGATION") {
          msg =
            "Tidak ada kasus aktif di server ini! Mulai dengan `/mystery start`.";
        } else if (res.reason === "ALL_CLUES_REVEALED") {
          msg =
            "Seluruh petunjuk forensik di TKP sudah terbuka! Saatnya sidang `/mystery accuse`.";
        }
        return interaction.editReply(
          buildErrorContainerV2({
            title: "Petunjuk Tidak Tersedia",
            description: msg,
            footerText: ui.getFooter("utility"),
          }),
        );
      }
      const payload = buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "Laporan Forensik Cyber-Police",
        title: `Bukti Forensik Terungkap (${res.clueNumber}/${res.totalClues})`,
        description: [
          "Tim investigasi berhasil mengamankan barang bukti baru dari TKP:",
          "",
          res.clue,
          "",
          `-# ${ui.getEmoji("ui_idea")} Analisis bukti ini bersama alibi tersangka sebelum mengajukan vonis!`,
        ].join("\n"),
        footerText: ui.getFooter("utility"),
      });
      return interaction.editReply(payload);
    },
  },
  {
    id: "mystery_btn_status",
    label: "mystery-btn-status",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const guildId = interaction.guildId;
      const session = guildId ? await mysteryEngine.getSession(guildId) : null;
      if (!session) {
        return interaction.editReply(
          buildErrorContainerV2({
            title: "Tidak Ada Kasus",
            description:
              "Belum ada kasus aktif di server ini. Gunakan `/mystery start` untuk memulai.",
            footerText: ui.getFooter("utility"),
          }),
        );
      }
      const suspectsList = session.scenario.suspects
        .map((s, idx) => `**${idx + 1}. ${s.name}** (\`${s.id}\`)`)
        .join("\n");
      const payload = buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "Berkas Kasus Aktif",
        title: session.scenario.title,
        description: [
          `${ui.getEmoji("ui_user")} **Korban:** \`${session.scenario.victim}\``,
          `${ui.getEmoji("ui_location")} **Lokasi:** \`${session.scenario.location}\``,
          `${ui.getEmoji("ui_search")} **Petunjuk Terbuka:** \`${session.currentClueIndex} / ${session.scenario.clues.length}\``,
          `${ui.getEmoji("ai_voice") || "🎙️"} **Total Interogasi:** \`${session.interrogations.length} Tanya Jawab\``,
          "",
          `${ui.getEmoji("npc_group")} **Tersangka:**\n${suspectsList}`,
        ].join("\n"),
        footerText: ui.getFooter("utility"),
      });
      return interaction.editReply({
        ...payload,
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
    },
  },
  {
    id: "sensei_nav_daily",
    label: "sensei-nav-daily",
    defer: "reply",
    async handler(interaction) {
      const dailyCmd = require("../../../plugin/utility/daily");
      return dailyCmd.execute(interaction);
    },
  },
  {
    id: "sensei_nav_survival",
    label: "sensei-nav-survival",
    defer: "reply",
    async handler(interaction) {
      const hubCmd = require("../../../plugin/survival/subcommands/hub");
      const adapted = adaptSurvivalInteraction(interaction, "hub");
      return hubCmd.execute(adapted, interaction.client);
    },
  },
  {
    id: "farm_quick_water",
    label: "farm-quick-water",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const farmCmd = require("../../../plugin/survival/subcommands/farm");
      const adapted = adaptSurvivalInteraction(interaction, "farm_water");
      adapted.options = {
        ...adapted.options,
        getSubcommand: () => "water",
        getString: (name) => (name === "aksi" ? "water" : null),
      };
      return farmCmd.execute(adapted, interaction.client);
    },
  },
  {
    id: "farm_quick_harvest",
    label: "farm-quick-harvest",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const farmCmd = require("../../../plugin/survival/subcommands/farm");
      const adapted = adaptSurvivalInteraction(interaction, "farm_harvest");
      adapted.options = {
        ...adapted.options,
        getSubcommand: () => "harvest",
        getString: (name) => (name === "aksi" ? "harvest" : null),
      };
      return farmCmd.execute(adapted, interaction.client);
    },
  },
  {
    id: "farm_open_shop",
    label: "farm-open-shop",
    defer: "reply",
    flags: MessageFlags.Ephemeral,
    async handler(interaction) {
      const shopCmd = require("../../../plugin/survival/subcommands/shop");
      const adapted = adaptSurvivalInteraction(interaction, "shop");
      return shopCmd.execute(adapted, interaction.client);
    },
  },
];
