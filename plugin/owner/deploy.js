const { REST, Routes } = require("discord.js");
const { logger } = require("../../src/managers/logger");
const env = require("../../src/config/env");
const ui = require("../../src/config/ui");
const {
  buildContainerV2,
  buildErrorContainerV2,
  buildLoadingContainerV2,
} = require("../../src/utils/NauraContainerBuilder");

const { SLASH_DEPLOY_EXCLUDE } = require("../../src/managers/CommandHandler");
const {
  getContextMenuCommands,
} = require("../../src/interactions/contextMenus");

module.exports = {
  name: "deploy",
  aliases: ["sync"],
  description:
    "Manual deploy slash commands ke server atau global (Owner Only).",
  category: "owner",

  async executePrefix(message, args, client) {
    if (!env.OWNER_IDS.includes(message.author.id)) {
      return ui.sendError(message, "err_sys_23");
    }

    const loadingPayload = buildLoadingContainerV2({
      authorName: "Naura Deploy System",
      title: "Menyiapkan Registrasi...",
      loadingMessage: "Mengambil daftar command terdaftar...",
      withBanner: true,
      footerText: ui.getFooter("core"),
    });
    const msg = await message.reply(loadingPayload);

    const commandsData = [];
    const loadedNames = [];

    const USER_INSTALLABLE_COMMANDS = new Set([
      "profile",
      "ask",
      "weather",
      "card",
      "translate",
      "calculator",
      "coinflip",
      "8ball",
    ]);

    client.commands.forEach((command) => {
      if (command.data) {
        const cmdName = command.data.name;
        if (SLASH_DEPLOY_EXCLUDE && SLASH_DEPLOY_EXCLUDE.has(cmdName)) {
          return;
        }
        const cmdJson = command.data.toJSON();
        if (USER_INSTALLABLE_COMMANDS.has(cmdName)) {
          if (!cmdJson.integration_types) cmdJson.integration_types = [0, 1];
          if (!cmdJson.contexts) cmdJson.contexts = [0, 1, 2];
        }
        commandsData.push(cmdJson);
        loadedNames.push(cmdName);
      }
    });

    try {
      const contextMenus = getContextMenuCommands();
      for (const cm of contextMenus) {
        commandsData.push(cm);
      }
    } catch (err) {
      logger.warn(`[DEPLOY] Gagal memuat context menu: ${err.message}`);
    }

    const MAX_TOTAL_COMMANDS = 130;
    const MAX_CHAT_INPUT = 100;
    const chatInputCount = commandsData.filter(
      (c) => !c.type || c.type === 1,
    ).length;

    if (
      commandsData.length > MAX_TOTAL_COMMANDS ||
      chatInputCount > MAX_CHAT_INPUT
    ) {
      const limitError = `Batas Discord terlampaui! CHAT_INPUT: ${chatInputCount}/${MAX_CHAT_INPUT}, Total: ${commandsData.length}/${MAX_TOTAL_COMMANDS}.`;
      logger.error(`[DEPLOY ERROR] ${limitError}`);
      const errPayload = buildErrorContainerV2({
        authorName: "Naura Deploy System",
        title: "Deploy Dibatalkan (Quota Exceeded)",
        errorMessage: limitError,
        withBanner: true,
        footerText: ui.getFooter("core"),
      });
      return msg.edit(errPayload);
    }

    const guildId =
      args[0] === "global" ? null : env.GUILD_ID || message.guild.id;

    if (commandsData.length === 0) {
      const errPayload = buildErrorContainerV2({
        authorName: "Naura Deploy System",
        title: "Deploy Gagal",
        errorMessage: "Tidak ada slash command valid yang ditemukan.",
        withBanner: true,
        footerText: ui.getFooter("core"),
      });
      return msg.edit(errPayload);
    }

    const rest = new REST({ version: "10" }).setToken(env.TOKEN);
    const clientId = env.CLIENT_ID;

    try {
      const updatingPayload = buildLoadingContainerV2({
        authorName: "Naura Deploy System",
        title: "Mendaftarkan Commands...",
        loadingMessage: `Mendaftarkan ${commandsData.length} slash commands ke Discord API...`,
        withBanner: true,
        footerText: ui.getFooter("core"),
      });
      await msg.edit(updatingPayload);

      if (guildId) {
        await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
          body: commandsData,
        });
        const successPayload = buildContainerV2({
          accentColorHex: ui.getColor("success") || "#22c55e",
          title: `${ui.getEmoji("ui_rocket")} Deploy Server Berhasil`,
          description: `${ui.getEmoji("success") || `${ui.getEmoji("check") || "✅"}`} Berhasil registrasi **${commandsData.length}** commands ke Server (${guildId}).\n\nGunakan \`n!deploy global\` untuk sinkronisasi semua server (bisa memakan waktu 1 jam).`,
          footerText: ui.getFooter("core"),
        });
        await msg.edit(successPayload);
      } else {
        await rest.put(Routes.applicationCommands(clientId), {
          body: commandsData,
        });
        const successPayload = buildContainerV2({
          accentColorHex: ui.getColor("success") || "#22c55e",
          title: "🌍 Deploy Global Berhasil",
          description: `${ui.getEmoji("success") || `${ui.getEmoji("check") || "✅"}`} Berhasil registrasi **${commandsData.length}** commands secara GLOBAL.\n\nPerubahan mungkin membutuhkan waktu hingga 1 jam untuk sinkronisasi.`,
          footerText: ui.getFooter("core"),
        });
        await msg.edit(successPayload);
      }
    } catch (error) {
      logger.error("[DEPLOY ERROR]", error);
      const errPayload = buildErrorContainerV2({
        title: "Deploy Error",
        description: `${ui.getEmoji("error") || `${ui.getEmoji("cross") || "❌"}`} Gagal deploy command. Periksa log console.`,
        footerText: ui.getFooter("core"),
      });
      await msg.edit(errPayload);
    }
  },
};
