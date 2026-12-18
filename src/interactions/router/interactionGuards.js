"use strict";

const { MessageFlags } = require("discord.js");
const { logger } = require("../../managers/logger");
const languageManager = require("../../managers/languageManager");
const { ensureComponentsV2Flags } = require("./v2PayloadHelper");

function resolveComponentKind(interaction) {
  if (interaction.isButton()) return "buttons";
  if (interaction.isModalSubmit()) return "modals";
  if (interaction.isAnySelectMenu()) return "selects";
  return null;
}

function translateText(lang, key, placeholders) {
  return languageManager.translateSync(lang, key, placeholders);
}

function withEphemeralFlags(payload) {
  return {
    ...payload,
    flags:
      (payload.flags || MessageFlags.IsComponentsV2) | MessageFlags.Ephemeral,
  };
}

function isEphemeralOption(options) {
  return Boolean(
    options &&
    typeof options === "object" &&
    (options.ephemeral ||
      (options.flags && (options.flags & MessageFlags.Ephemeral) !== 0)),
  );
}

function wrapInteractionSafe(interaction) {
  if (!interaction) return interaction;
  if (!interaction.options) {
    interaction.options = {
      getString: () => null,
      getInteger: () => null,
      getNumber: () => null,
      getBoolean: () => null,
      getUser: () => null,
      getMember: () => null,
      getChannel: () => null,
      getRole: () => null,
      getMentionable: () => null,
      getAttachment: () => null,
      getSubcommand: () => null,
      getSubcommandGroup: () => null,
    };
  }
  const originalReply = interaction.reply?.bind(interaction);
  const originalDeferReply = interaction.deferReply?.bind(interaction);
  const originalUpdate = interaction.update?.bind(interaction);
  const originalEditReply = interaction.editReply?.bind(interaction);
  const originalFollowUp = interaction.followUp?.bind(interaction);
  const originalFetchReply = interaction.fetchReply?.bind(interaction);
  const originalDeleteReply = interaction.deleteReply?.bind(interaction);
  let pendingDeferPromise = null;
  let acknowledgedByRace = false;
  let lazyDefer = null;
  let lastReplyMessage = null;
  let lastReplyEphemeral = false;

  const isCommandLike =
    typeof interaction.isChatInputCommand === "function" &&
    (interaction.isChatInputCommand() ||
      (typeof interaction.isContextMenuCommand === "function" &&
        interaction.isContextMenuCommand()));
  const canLazyDefer =
    isCommandLike &&
    typeof originalReply === "function" &&
    typeof originalDeferReply === "function";

  function cancelLazyDefer() {
    if (!lazyDefer) return null;
    const current = lazyDefer;
    clearTimeout(current.timer);
    lazyDefer = null;
    interaction._lazyDeferActive = false;
    return current;
  }

  function applyPendingEphemeral(options, pendingLazy) {
    if (!pendingLazy?.ephemeral) return options;
    if (!options || typeof options === "string") {
      return { content: options || "", flags: MessageFlags.Ephemeral };
    }
    return { ...options, flags: (options.flags || 0) | MessageFlags.Ephemeral };
  }

  async function executeImmediateDefer(options) {
    if (interaction.deferred || interaction.replied || acknowledgedByRace) {
      return undefined;
    }
    if (pendingDeferPromise) return await pendingDeferPromise;
    let cleanOptions = options;
    if (options && typeof options === "object" && "_immediate" in options) {
      const rest = { ...options };
      delete rest._immediate;
      cleanOptions = Object.keys(rest).length > 0 ? rest : undefined;
    }
    interaction._deferInFlight = true;
    pendingDeferPromise = (async () => {
      try {
        return await originalDeferReply(cleanOptions);
      } catch (err) {
        if (err?.code === 40060) {
          acknowledgedByRace = true;
          return undefined;
        }
        throw err;
      } finally {
        interaction._deferInFlight = false;
        pendingDeferPromise = null;
      }
    })();
    return await pendingDeferPromise;
  }

  async function flushLazyDefer() {
    const current = cancelLazyDefer();
    if (!current) {
      return pendingDeferPromise ? await pendingDeferPromise : undefined;
    }
    if (interaction._replyInFlight) return undefined;
    return await executeImmediateDefer(current.options);
  }

  async function runWith40060Fallback(sender, payload, fallbackOptions) {
    interaction._replyInFlight = true;
    try {
      return await sender(payload);
    } catch (err) {
      if (err?.code === 40060 && typeof interaction.editReply === "function") {
        acknowledgedByRace = true;
        return await interaction.editReply(fallbackOptions);
      }
      throw err;
    } finally {
      interaction._replyInFlight = false;
    }
  }

  interaction._cancelLazyDefer = cancelLazyDefer;

  if (originalDeferReply) {
    interaction.deferReply = async function (options) {
      if (
        this.deferred ||
        this.replied ||
        acknowledgedByRace ||
        this._replyInFlight
      ) {
        return undefined;
      }
      if (pendingDeferPromise) return await pendingDeferPromise;
      const isImmediate =
        this._autoDeferredByGuard || options?._immediate === true;
      if (canLazyDefer && !isImmediate) {
        if (lazyDefer) {
          if (isEphemeralOption(options)) lazyDefer.ephemeral = true;
          return undefined;
        }
        const ageMs =
          typeof this.createdTimestamp === "number"
            ? Math.max(0, Date.now() - this.createdTimestamp)
            : 0;
        const delayMs =
          typeof this._lazyDeferMs === "number"
            ? Math.max(0, this._lazyDeferMs)
            : Math.max(0, Math.min(700, 1100 - ageMs));
        if (delayMs >= 150) {
          // Tunda sebentar pengiriman deferReply agar perintah cepat (<0.7s) bisa membalas
          // langsung lewat callback dengan margin aman sebelum batas 3 detik Discord.
          this._lazyDeferActive = true;
          const timer = setTimeout(() => {
            flushLazyDefer().catch(() => {});
          }, delayMs);
          if (timer.unref) timer.unref();
          lazyDefer = {
            options,
            ephemeral: isEphemeralOption(options),
            timer,
          };
          return undefined;
        }
      }
      cancelLazyDefer();
      return await executeImmediateDefer(options);
    };
  }
  if (originalReply) {
    interaction.reply = async function (options) {
      const pendingLazy = cancelLazyDefer();
      options = ensureComponentsV2Flags(
        applyPendingEphemeral(options, pendingLazy),
      );
      this._autoDeferredByGuard = false;
      if (pendingDeferPromise) await pendingDeferPromise.catch(() => {});
      if (
        (this.deferred || acknowledgedByRace) &&
        !this.replied &&
        typeof this.editReply === "function"
      ) {
        return await this.editReply(options);
      }
      if (this.replied && typeof this.followUp === "function") {
        return await this.followUp(options);
      }
      const callerAskedWithResponse = Boolean(
        options && typeof options === "object" && options.withResponse,
      );
      const canInjectWithResponse =
        typeof this.isRepliable === "function" &&
        options &&
        typeof options === "object" &&
        options.withResponse === undefined;
      let replyOpts = options;
      if (canInjectWithResponse) {
        replyOpts = { ...options, withResponse: true };
        delete replyOpts.fetchReply;
      }
      const res = await runWith40060Fallback(originalReply, replyOpts, options);
      lastReplyEphemeral = isEphemeralOption(options);
      const extractedMsg =
        res?.resource?.message ||
        (res && res.id && typeof res.edit === "function" ? res : null);
      if (extractedMsg) lastReplyMessage = extractedMsg;
      if (canInjectWithResponse && !callerAskedWithResponse && extractedMsg) {
        return extractedMsg;
      }
      return res;
    };
  }
  if (originalUpdate) {
    interaction.update = async function (options) {
      this._autoDeferredByGuard = false;
      options = ensureComponentsV2Flags(options);
      if (pendingDeferPromise) await pendingDeferPromise.catch(() => {});
      if (
        (this.deferred || this.replied || acknowledgedByRace) &&
        typeof this.editReply === "function"
      ) {
        return await this.editReply(options);
      }
      if (
        typeof this.deferUpdate === "function" &&
        typeof this.editReply === "function" &&
        Array.isArray(options?.files) &&
        options.files.length > 0
      ) {
        await this.deferUpdate();
        return await this.editReply(options);
      }
      return await runWith40060Fallback(originalUpdate, options, options);
    };
  }
  if (originalEditReply) {
    interaction.editReply = async function (options) {
      const pendingLazy = cancelLazyDefer();
      options = ensureComponentsV2Flags(
        applyPendingEphemeral(options, pendingLazy),
      );
      if (pendingDeferPromise) await pendingDeferPromise.catch(() => {});
      if (
        !this.deferred &&
        !this.replied &&
        !acknowledgedByRace &&
        typeof this.reply === "function"
      ) {
        return await this.reply(options);
      }
      // Edit pesan publik melalui endpoint channel message sebelum fallback ke /webhooks/*
      if (
        this.replied &&
        !this.deferred &&
        !lastReplyEphemeral &&
        !isEphemeralOption(options) &&
        lastReplyMessage &&
        typeof lastReplyMessage.edit === "function"
      ) {
        try {
          const edited = await lastReplyMessage.edit(options);
          if (edited) lastReplyMessage = edited;
          return edited;
        } catch (editErr) {
          logger.debug(
            "[interactionGuards] Channel message edit gagal, fallback ke editReply: " +
              (editErr?.message || editErr),
          );
        }
      }
      const label = this.commandName
        ? `/${this.commandName}`
        : this.customId || "unknown";
      const fileCount = Array.isArray(options?.files)
        ? options.files.length
        : 0;
      const stallTimer = setTimeout(() => {
        logger.warn(
          `[interactionGuards] editReply >10s masih tertunda: ${label} (files=${fileCount})`,
        );
      }, 10000);
      if (stallTimer.unref) stallTimer.unref();
      try {
        const res = await originalEditReply(options);
        if (res && res.id && typeof res.edit === "function") {
          lastReplyMessage = res;
        }
        return res;
      } finally {
        clearTimeout(stallTimer);
      }
    };
  }
  if (originalFollowUp) {
    interaction.followUp = async function (options) {
      await flushLazyDefer();
      return await originalFollowUp(ensureComponentsV2Flags(options));
    };
  }
  if (originalFetchReply) {
    interaction.fetchReply = async function (message) {
      if (!message && lastReplyMessage) return lastReplyMessage;
      await flushLazyDefer();
      const res = await originalFetchReply(message);
      if (!message && res && res.id && typeof res.edit === "function") {
        lastReplyMessage = res;
      }
      return res;
    };
  }
  if (originalDeleteReply) {
    interaction.deleteReply = async function (message) {
      await flushLazyDefer();
      return await originalDeleteReply(message);
    };
  }
  return interaction;
}

function attachAutoAcknowledgeGuard(interaction, timeoutMs = 2200) {
  if (
    !interaction ||
    typeof interaction.deferReply !== "function" ||
    (typeof interaction.isAutocomplete === "function" &&
      interaction.isAutocomplete())
  ) {
    return () => {};
  }
  const timer = setTimeout(async () => {
    try {
      if (
        !interaction.replied &&
        !interaction.deferred &&
        !interaction._replyInFlight &&
        !interaction._deferInFlight &&
        !interaction._lazyDeferActive
      ) {
        interaction._autoDeferredByGuard = true;
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      }
    } catch (err) {
      interaction._autoDeferredByGuard = false;
      if (
        err?.code &&
        [10008, 40060, 50027, 50013, 50007, 10062].includes(err.code)
      ) {
        // Intentional: abaikan error lifecycle Discord yang sudah diketahui
      } else {
        logger.debug(
          "[interactionCreate:attachAutoAcknowledgeGuard] Interaksi Discord lifecycle gagal: " +
            (err?.message || err),
        );
      }
    }
  }, timeoutMs);
  return () => clearTimeout(timer);
}

module.exports = {
  resolveComponentKind,
  translateText,
  withEphemeralFlags,
  wrapInteractionSafe,
  attachAutoAcknowledgeGuard,
};
