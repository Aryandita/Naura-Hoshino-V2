"use strict";

const { Events } = require("discord.js");
const { logger } = require("../managers/logger");
const languageManager = require("../managers/languageManager");
const { respondError } = require("../interactions/safeExecute");
const {
  wrapInteractionSafe,
  attachAutoAcknowledgeGuard,
  resolveComponentKind,
  translateText,
  withEphemeralFlags,
} = require("../interactions/router/interactionGuards");
const { handleSlashCommand } = require("../interactions/router/slashRouter");
const {
  handleContextMenu,
} = require("../interactions/router/contextMenuRouter");
const { handleComponent } = require("../interactions/router/componentRouter");
const {
  routeAutocomplete,
} = require("../interactions/router/autocompleteRouter");
const { checkMaintenance } = require("../interactions/router/maintenanceGuard");

const { buildContainerV2 } = require("../utils/NauraContainerBuilder");
const {
  isPrologueStagingMode,
  describePrologueStagingInteractionRejection,
} = require("../config/prologueStagingIsolation");

function buildStagingRejectionDescription(reason) {
  if (reason === "dm_not_allowed" || reason === "wrong_guild") {
    return "Bot sedang berjalan pada mode staging prolog. Interaksi hanya diizinkan di server Discord uji yang dikonfigurasi (bukan DM atau server lain).";
  }
  if (
    reason === "invalid_staging_guild_config" ||
    reason === "conflicting_guild_id"
  ) {
    return "Konfigurasi GUILD_ID staging tidak valid atau bertentangan, sehingga seluruh interaksi staging ditolak (fail-closed).";
  }
  return "Bot sedang berjalan pada mode staging khusus untuk menguji `/survival profile story`. Interaksi dan perintah lain dinonaktifkan sementara.";
}

module.exports = {
  name: Events.InteractionCreate,
  attachAutoAcknowledgeGuard,
  wrapInteractionSafe,
  resolveComponentKind,
  translateText,
  withEphemeralFlags,
  handleSlashCommand,
  handleContextMenu,
  handleComponent,

  async execute(interaction, client) {
    const stagingMode = isPrologueStagingMode();
    const stagingRejection = stagingMode
      ? describePrologueStagingInteractionRejection(interaction)
      : null;
    if (interaction.isAutocomplete()) {
      if (stagingMode && stagingRejection) {
        return interaction.respond([]).catch(() => {});
      }
      return routeAutocomplete(interaction, client);
    }
    wrapInteractionSafe(interaction);
    const cleanupGuard = attachAutoAcknowledgeGuard(interaction);
    try {
      if (stagingMode && stagingRejection) {
        const noticePayload = withEphemeralFlags(
          buildContainerV2({
            authorName: "Prologue Staging Mode",
            title: "Mode Uji Terisolasi Aktif",
            description: buildStagingRejectionDescription(stagingRejection),
          }),
        );
        if (!interaction.replied && !interaction.deferred) {
          await interaction.reply(noticePayload).catch(() => {});
        }
        return;
      }

      interaction.localeLang = await Promise.race([
        languageManager
          .getUserLanguage(interaction.user.id, interaction.guildId)
          .catch(() => "id"),
        new Promise((resolve) => {
          const t = setTimeout(() => resolve("id"), 1000);
          if (t.unref) t.unref();
        }),
      ]);
      const maintResult = checkMaintenance(interaction, client);
      if (maintResult !== undefined) return maintResult;
      if (interaction.isChatInputCommand()) {
        return await handleSlashCommand(interaction, client);
      }
      if (interaction.isContextMenuCommand()) {
        return await handleContextMenu(interaction, client);
      }
      return await handleComponent(interaction, client);
    } catch (error) {
      logger.error(
        "[INTERAKSI CREATE] Galat tak tertangani pada interaksi:",
        error,
      );
      try {
        await respondError(
          interaction,
          "Terjadi kesalahan sistem saat memproses interaksi ini.",
        );
      } catch (respondErr) {
        logger.debug(
          "[INTERAKSI CREATE] Tidak dapat mengirim balasan galat: " +
            (respondErr?.message || respondErr),
        );
      }
    } finally {
      cleanupGuard();
      if (typeof interaction._cancelLazyDefer === "function") {
        interaction._cancelLazyDefer();
      }
    }
  },
};
