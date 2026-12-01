"use strict";

/**
 * Penangan perintah berawalan prefix (Hybrid Slash/Prefix execution).
 * Mengimplementasikan:
 * - Law 1: Guard Clauses / Flat paths (early return saat bukan prefix / kosong)
 * - Law 2: Intent-revealing domain naming
 * - Law 6: Make errors useful (tampilkan pesan DomainError)
 */

const env = require("../../config/env");
const { logger } = require("../../managers/logger");
const { awardXp } = require("../../leveling/levelingEngine");
const { isDomainError } = require("../../errors/DomainError");
const {
  buildLoadingContainerV2,
  buildErrorContainerV2,
} = require("../../utils/NauraContainerBuilder");
const RateLimiter = require("../../utils/rateLimiter");

// Subcommand yang perlu dibuang dari argumen sebelum dibaca sebagai teks bebas.
const SUBCOMMAND_WORDS = Object.freeze([
  "balance",
  "buy",
  "ping",
  "set",
  "add",
  "remove",
  "play",
  "chat",
  "imagine",
  "anime",
  "movie",
  "run",
  "npm",
  "github",
]);

// Pemetaan alias subcommand ke nama subcommand kanonisnya
const SUBCOMMAND_ALIAS_MAP = Object.freeze({
  // Music
  p: "play",
  play: "play",
  q: "queue",
  queue: "queue",
  np: "nowplaying",
  nowplaying: "nowplaying",
  skip: "skip",
  stop: "stop",
  pause: "pause",
  resume: "resume",
  volume: "volume",
  vol: "volume",
  loop: "loop",
  shuffle: "shuffle",
  lyrics: "lyrics",
  ly: "lyrics",
  radio: "dj",
  wrapped: "wrapped",
  profile: "profile",

  // Survival
  inv: "inventory",
  i: "inventory",
  bag: "inventory",
  w: "work",
  work: "work",
  f: "fish",
  fish: "fish",
  m: "mine",
  mine: "mine",
  c: "chop",
  chop: "chop",
  hunt: "dungeon",
  store: "shop",
  shop: "shop",
  bank: "bank",
  craft: "craft",
  forge: "forge",

  // RPG
  dungeon: "dungeon",
  arena: "arena",
  duel: "duel",
  abyss: "abyss",
  raid: "raid",
  pass: "pass",
  quest: "quest",
  travel: "travel",
  clan: "clan",

  // AI
  chat: "chat",
  img: "imagine",
  imagine: "imagine",
});

/**
 * Cari command dari nama atau aliasnya.
 * @param {import('discord.js').Client} client
 * @param {string} commandName
 * @returns {any|null}
 */
function resolveCommand(client, commandName) {
  const directCommand = client.commands.get(commandName);
  if (directCommand) return directCommand;

  const canonicalName = client.aliases?.get(commandName);
  if (canonicalName) {
    const aliasTarget = client.commands.get(canonicalName);
    if (aliasTarget) return aliasTarget;
  }

  return (
    client.commands.find(
      (cmd) => Array.isArray(cmd.aliases) && cmd.aliases.includes(commandName),
    ) || null
  );
}

function buildLoadingPayload(message, client, commandName) {
  const authorName = message.author.displayName || message.author.username;
  return buildLoadingContainerV2({
    authorName: "Naura Task Runner",
    title: "Sedang Memproses Perintah...",
    loadingMessage: `Tunggu sebentar ya, Naura sedang menyiapkan perintah \`${commandName}\` untuk Kak **${authorName}**! ✨`,
    lang: message.localeLang,
    withBanner: true,
  });
}

function normalizeMessagePayload(rawPayload) {
  const basePayload =
    typeof rawPayload === "string"
      ? { content: rawPayload, embeds: [], components: [], files: [] }
      : { content: null, embeds: [], components: [], files: [], ...rawPayload };

  delete basePayload.ephemeral;
  delete basePayload.fetchReply;
  return basePayload;
}

/**
 * Meniru objek Interaction Discord agar Slash Command dapat dipanggil via Prefix
 */
function buildMockInteraction(
  message,
  client,
  targetCommand,
  commandName,
  commandArguments,
  loadingMessage,
) {
  let isDeferred = false;
  let isReplied = false;

  const editOrSend = async (payload) => {
    isReplied = true;
    const normalizedPayload = normalizeMessagePayload(payload);
    if (loadingMessage) {
      try {
        return await loadingMessage.edit(normalizedPayload);
      } catch {
        return await message.channel.send(normalizedPayload);
      }
    }
    return await message.channel.send(normalizedPayload);
  };

  const cmdJson = targetCommand?.data
    ? typeof targetCommand.data.toJSON === "function"
      ? targetCommand.data.toJSON()
      : targetCommand.data
    : null;

  const rawTokens = [...commandArguments];
  const firstToken = rawTokens[0]?.toLowerCase();
  let activeSubcommand = null;

  if (
    firstToken &&
    (SUBCOMMAND_ALIAS_MAP[firstToken] ||
      SUBCOMMAND_WORDS.includes(firstToken) ||
      cmdJson?.options?.some(
        (opt) => opt.type === 1 && opt.name.toLowerCase() === firstToken,
      ))
  ) {
    activeSubcommand = SUBCOMMAND_ALIAS_MAP[firstToken] || firstToken;
    rawTokens.shift();
  }

  let declaredOptions = [];
  if (cmdJson?.options && Array.isArray(cmdJson.options)) {
    if (activeSubcommand) {
      const subObj = cmdJson.options.find(
        (opt) => opt.type === 1 && opt.name.toLowerCase() === activeSubcommand,
      );
      if (subObj?.options) {
        declaredOptions = subObj.options;
      }
    } else {
      declaredOptions = cmdJson.options.filter(
        (opt) => opt.type !== 1 && opt.type !== 2,
      );
    }
  }

  return {
    isChatInputCommand: () => true,
    isButton: () => false,
    isStringSelectMenu: () => false,
    isAutocomplete: () => false,
    commandName: targetCommand.data?.name || commandName,
    user: message.author,
    member: message.member,
    guild: message.guild,
    channel: message.channel,
    client,
    createdTimestamp: message.createdTimestamp,
    get deferred() {
      return isDeferred;
    },
    get replied() {
      return isReplied;
    },

    // Bahasa pengguna ikut diteruskan supaya terjemahan juga jalan di prefix.
    lang: message.localeLang,
    localeLang: message.localeLang,
    locale: message.localeLang,

    options: {
      getSubcommand: () =>
        activeSubcommand || commandArguments[0]?.toLowerCase() || null,
      getSubcommandGroup: () => null,
      getString: (name) => {
        if (rawTokens.length === 0) return null;

        // 1. Format eksplisit key:value atau --key value
        if (name) {
          const keyPrefix = `${name.toLowerCase()}:`;
          const explicitToken = rawTokens.find((t) =>
            t.toLowerCase().startsWith(keyPrefix),
          );
          if (explicitToken) {
            return (
              explicitToken
                .slice(keyPrefix.length)
                .replace(/^["']|["']$/g, "")
                .trim() || null
            );
          }
        }

        // 2. Pemetaan posisi berbasis schema slash command jika opsi didefinisikan
        if (name && declaredOptions.length > 0) {
          const targetOpt = declaredOptions.find(
            (o) => o.name.toLowerCase() === name.toLowerCase(),
          );
          if (targetOpt) {
            if (
              Array.isArray(targetOpt.choices) &&
              targetOpt.choices.length > 0
            ) {
              const matchedChoice = rawTokens.find((token) =>
                targetOpt.choices.some(
                  (c) => String(c.value).toLowerCase() === token.toLowerCase(),
                ),
              );
              if (matchedChoice) return matchedChoice;
            }

            const optIdx = declaredOptions.indexOf(targetOpt);
            if (optIdx >= rawTokens.length) {
              return null;
            }
            if (optIdx === declaredOptions.length - 1) {
              return rawTokens.slice(optIdx).join(" ") || null;
            }
            return rawTokens[optIdx] || null;
          }
        }

        // 3. Fallback jika nama tidak diberikan atau tidak terdaftar pada schema
        if (!name) {
          return rawTokens.join(" ") || null;
        }

        if (rawTokens.length === 1) {
          return rawTokens[0];
        }

        return rawTokens.join(" ") || null;
      },
      getUser: () => message.mentions.users.first() || null,
      getMember: () => message.mentions.members?.first() || message.member,
      getInteger: () => {
        const found = commandArguments.find((arg) => !isNaN(parseInt(arg, 10)));
        if (!found) return null;
        const parsed = parseInt(found, 10);
        return isNaN(parsed) ? null : parsed;
      },
      getNumber: () => {
        const found = commandArguments.find((arg) => !isNaN(parseFloat(arg)));
        if (!found) return null;
        const parsed = parseFloat(found);
        return isNaN(parsed) ? null : parsed;
      },
      getBoolean: () => {
        if (
          commandArguments.some((arg) =>
            ["true", "yes", "1", "on"].includes(arg.toLowerCase()),
          )
        ) {
          return true;
        }
        if (
          commandArguments.some((arg) =>
            ["false", "no", "0", "off"].includes(arg.toLowerCase()),
          )
        ) {
          return false;
        }
        return null;
      },
      getChannel: () => {
        const mention = message.mentions.channels.first();
        if (mention) return mention;
        const match = commandArguments.find((arg) => arg.match(/^<#(\d+)>$/));
        return match
          ? message.guild?.channels.cache.get(match.replace(/\D/g, "")) || null
          : null;
      },
      getRole: () => {
        const mention = message.mentions.roles.first();
        if (mention) return mention;
        const match = commandArguments.find((arg) => arg.match(/^<@&(\d+)>$/));
        return match
          ? message.guild?.roles.cache.get(match.replace(/\D/g, "")) || null
          : null;
      },
      getAttachment: () => message.attachments.first() || null,
    },

    reply: editOrSend,
    editReply: editOrSend,
    followUp: async (payload) => {
      const normalizedPayload =
        typeof payload === "string" ? { content: payload } : { ...payload };
      delete normalizedPayload.ephemeral;
      return await message.channel.send(normalizedPayload);
    },
    deferReply: async () => {
      isDeferred = true;
    },
    deleteReply: async () => {
      if (loadingMessage) await loadingMessage.delete().catch(() => {});
    },
  };
}

/**
 * Menjalankan perintah berawalan prefix. Pesan biasa tetap mendapat XP.
 * Selalu mengembalikan true karena ini langkah terakhir dalam rantai messageCreate.
 */
module.exports = async function handlePrefixCommand(message, client) {
  const configuredPrefix = env.PREFIX || "n!";

  // Guard Clause 1: Bukan awalan prefix, jalankan perhitungan XP pesan biasa
  if (
    !message.content.toLowerCase().startsWith(configuredPrefix.toLowerCase())
  ) {
    if (message.guild) {
      await awardXp(
        message.author,
        message.guild,
        message.channel,
        message.content,
      ).catch(() => {});
    }
    return true;
  }

  // Ekstraksi nama command dan argumen
  const commandTokens = message.content
    .slice(configuredPrefix.length)
    .trim()
    .split(/ +/);
  let targetCommandName = commandTokens.shift()?.toLowerCase();

  // Guard Clause 2: Awalan prefix tanpa nama command
  if (!targetCommandName) return true;

  // Guard Clause 2.5: Bot sedang dalam proses shutdown/maintenance
  const isOwnerUser =
    env.OWNER_IDS && env.OWNER_IDS.includes(message.author.id);
  if (client.isShuttingDown || (client.isMaintenance && !isOwnerUser)) {
    const msg = client.isShuttingDown
      ? "Naura sedang dalam proses shutdown / restart server. Mohon tunggu beberapa saat ya!"
      : client.maintenanceReason ||
        "Naura sedang dalam mode pemeliharaan sistem. Hanya Developer yang dapat berinteraksi saat ini.";
    const errPayload = buildErrorContainerV2({
      title: client.isShuttingDown
        ? "Sedang Restart / Shutdown"
        : "Mode Pemeliharaan Sistem",
      errorMessage: msg,
      description: msg,
      footerText: "Naura Hoshino Ecosystem • Maintenance Guard",
      lang: message.localeLang || "id",
    });
    await message.reply(errPayload).catch(() => {});
    return true;
  }

  // Resolusi Shortcut Alias Pengguna
  try {
    const aliasService = require("../../services/aliasService");
    const aliasExpansion = await aliasService.resolveAlias(
      message.author.id,
      targetCommandName,
    );
    if (aliasExpansion) {
      const aliasParts = aliasExpansion.split(/ +/);
      targetCommandName = aliasParts.shift()?.toLowerCase();
      commandTokens.unshift(...aliasParts);
    }
  } catch (err) {
    logger.debug(
      "[prefixCommand] Subrutin layanan gagal: " + (err?.message || err),
    );
  }

  const targetCommand = resolveCommand(client, targetCommandName);
  // Guard Clause 3: Perintah tidak dikenali (Cari saran typo Levenshtein)
  if (!targetCommand) {
    try {
      const { findClosestCommand } = require("../../utils/levenshteinSuggest");
      const availableNames = Array.from(client.commands.keys());
      const suggestion = findClosestCommand(
        targetCommandName,
        availableNames,
        2,
      );

      if (suggestion) {
        const ui = require("../../config/ui");
        const {
          buildContainerV2,
        } = require("../../utils/NauraContainerBuilder");
        const suggestionPayload = buildContainerV2({
          accentColorHex: ui.getColor("warning") || "#F59E0B",
          authorName: "Naura Smart Assistant",
          title: "🤔 Perintah Tidak Dikenali",
          description: [
            `Perintah \`${configuredPrefix}${targetCommandName}\` tidak ditemukan.`,
            "",
            `Maksud Kakak mungkin: \`${configuredPrefix}${suggestion.name}\`?`,
            "- # *Ketik `" +
              configuredPrefix +
              "help` untuk melihat seluruh panduan perintah.*",
          ].join("\n"),
          footerText: ui.getFooter("core"),
        });
        await message.reply(suggestionPayload).catch(() => {});
      }
    } catch (err) {
      logger.debug(
        "[prefixCommand] Subrutin layanan gagal: " + (err?.message || err),
      );
    }
    return true;
  }

  // Guard Clause 4: Pembatas laju eksekusi prefix command (Anti-Spam Gateway)
  const isLimited = await RateLimiter.isRateLimited(
    message.author.id,
    "prefix_cmd",
    5,
    5,
  );
  if (isLimited) {
    const errorPayload = buildErrorContainerV2({
      title: "Cooldown Aktif",
      errorMessage:
        "Kakak terlalu cepat menjalankan perintah! Mohon tunggu sebentar ya... (Batas: 5 perintah / 5 detik).",
      lang: message.localeLang || "id",
    });
    await message.reply(errorPayload).catch(() => {});
    return true;
  }

  const loadingMessage = await message
    .reply(buildLoadingPayload(message, client, targetCommandName))
    .catch(() => null);

  try {
    // Metrik: Catat penggunaan prefix command di Redis Hash via metricsManager
    try {
      const metricsManager = require("../../managers/metricsManager");
      metricsManager.logCommand(targetCommandName);
    } catch (err) {
      logger.warn(
        "[prefixCommand] Operasi cache Redis gagal: " + (err?.message || err),
      );
    }

    // Resolusi Subcommand Alias: jika command yang dipanggil adalah alias dari subcommand
    // (misal: "play", "skip", "inv", "mine", "chat", dll), sisipkan subcommand ke depan commandTokens
    const mappedSubcommand = SUBCOMMAND_ALIAS_MAP[targetCommandName];
    if (
      mappedSubcommand &&
      commandTokens[0]?.toLowerCase() !== mappedSubcommand
    ) {
      commandTokens.unshift(mappedSubcommand);
    }

    if (typeof targetCommand.executePrefix === "function") {
      if (loadingMessage) await loadingMessage.delete().catch(() => {});
      await targetCommand.executePrefix(message, commandTokens, client);
    } else if (
      !targetCommand.data &&
      typeof targetCommand.execute === "function"
    ) {
      if (loadingMessage) await loadingMessage.delete().catch(() => {});
      await targetCommand.execute(client, message, commandTokens);
    } else {
      await targetCommand.execute(
        buildMockInteraction(
          message,
          client,
          targetCommand,
          targetCommandName,
          commandTokens,
          loadingMessage,
        ),
      );
    }
  } catch (error) {
    const callerName = message.author.displayName || message.author.username;
    if (isDomainError(error)) {
      logger.warn(
        `[PREFIX DOMAIN ERROR] Command (${targetCommandName}): [${error.code}] ${error.message}`,
        error.context,
      );
      if (loadingMessage) {
        await loadingMessage
          .edit(
            buildErrorContainerV2({
              authorName: "Naura Action Guard",
              title: "Perintah Gagal",
              errorMessage: error.userMessage,
              lang: message.localeLang,
              withBanner: true,
            }),
          )
          .catch(() => {});
      }
      return true;
    }

    logger.error(`[HYBRID ERROR] Command (${targetCommandName}):`, error);
    if (loadingMessage) {
      await loadingMessage
        .edit(
          buildErrorContainerV2({
            authorName: "Naura System Guard",
            title: "Perintah Terkendala",
            errorMessage: `Maaf ya Kak **${callerName}**, terjadi kendala saat Naura menjalankan perintah \`${targetCommandName}\`. Coba lagi sebentar lagi ya!`,
            lang: message.localeLang,
            withBanner: true,
          }),
        )
        .catch(() => {});
    }
  }

  return true;
};
