"use strict";
const path = require("node:path");
const { SlashCommandBuilder } = require("discord.js");
const arcadeContract = require("../../src/domain/contracts/arcadeContract");
const ArcadeEngine = require("../../src/arcade/arcadeEngine");
const ui = require("../../src/config/ui");
const languageManager = require("../../src/managers/languageManager");
const { logger } = require("../../src/managers/logger");
const { buildContainerV2 } = require("../../src/utils/NauraContainerBuilder");
const {
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  AttachmentBuilder,
} = require("discord.js");

function n(num) {
  return (Number(num) || 0).toLocaleString("id-ID");
}
function t(lang, key, params) {
  return languageManager.translateSync(lang, key, params || {});
}
async function respond(interaction, payload) {
  if (interaction.deferred || interaction.replied)
    return interaction.editReply(payload);
  return interaction.reply(payload);
}

const GAME_EMOJI_KEYS = {
  blackjack: "card_deck",
  typerace: "education_word",
  tictactoe: "arcade",
  rps: "arcade_duel",
  trivia: "ai_thinking",
  math: "education_math",
  hangman: "education_word",
  memory: "card_deck",
  wordle: "education_word",
  minesweeper: "arcade_target",
  akinator: "ai_thinking",
  tod: "arcade",
  tebakkata: "education_word",
  tebakgambar: "arcade_target",
  duel: "arcade_duel",
};
const ALL_GAMES = Object.fromEntries(
  Object.entries(ArcadeEngine.ALL_GAMES).map(([key, game]) => [
    key,
    { ...game, emoji: ui.getEmoji(GAME_EMOJI_KEYS[key] || "arcade") },
  ]),
);
const GAME_CHOICES = Object.entries(ALL_GAMES)
  .filter(([k]) => k !== "leaderboard")
  .map(([key, game]) => ({ name: game.label, value: key }));

module.exports = {
  ALL_GAMES,
  respond,
  data: new SlashCommandBuilder()
    .setName("arcade")
    .setDescription("Naura Arcade - Main game dengan Medali Permainan (MP)")
    .addSubcommand((sub) =>
      sub
        .setName("hub")
        .setDescription("Buka menu pilih game dengan dropdown interaktif"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("play")
        .setDescription("Main game langsung (biaya 5 MP)")
        .addStringOption((opt) =>
          opt
            .setName("game")
            .setDescription("Pilih game yang ingin dimainkan")
            .setRequired(true)
            .addChoices(...GAME_CHOICES),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("taruhan")
            .setDescription(
              "Taruhan MP opsional (escrow, 0 = mode standar 5 MP)",
            )
            .setMinValue(0)
            .setMaxValue(50000),
        )
        .addStringOption((opt) =>
          opt
            .setName("kesulitan")
            .setDescription("Kesulitan game")
            .addChoices(
              { name: "Pemula", value: "pemula" },
              { name: "Lanjut", value: "lanjut" },
              { name: "Master", value: "master" },
              { name: "Grandmaster", value: "grandmaster" },
              { name: "Mudah", value: "mudah" },
              { name: "Sulit", value: "sulit" },
              { name: "Easy", value: "easy" },
              { name: "Medium", value: "medium" },
              { name: "Hard", value: "hard" },
            ),
        )
        .addUserOption((opt) =>
          opt
            .setName("lawan")
            .setDescription("Lawan PvP (Duel, RPS, TicTacToe, TOD teman)"),
        )
        .addUserOption((opt) =>
          opt.setName("teman").setDescription("Teman untuk TOD"),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("ukuran")
            .setDescription("Ukuran papan Minesweeper (5-14)")
            .setMinValue(5)
            .setMaxValue(14),
        )
        .addIntegerOption((opt) =>
          opt
            .setName("bom")
            .setDescription("Jumlah bom Minesweeper")
            .setMinValue(1)
            .setMaxValue(150),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("daily").setDescription("Klaim 50 MP gratis setiap hari"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("leaderboard")
        .setDescription("Lihat peringkat pemain terbaik")
        .addStringOption((opt) =>
          opt
            .setName("scope")
            .setDescription("Cakupan leaderboard")
            .addChoices(
              { name: "Server (Guild)", value: "guild" },
              { name: "Global", value: "global" },
            ),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("profile").setDescription("Cek saldo MP dan status harian"),
    )
    .addSubcommand((sub) =>
      sub
        .setName("shop")
        .setDescription("Tukar Medali Permainan (MP) dengan hadiah menarik"),
    ),

  async execute(interaction) {
    const user = interaction.user;
    let lang = "id";
    try {
      const up = await require("../../src/models/UserProfile").findByPk(
        user.id,
        { attributes: ["language"] },
      );
      lang = up?.language || "id";
    } catch (e) {}
    const subcommand =
      interaction.options &&
      typeof interaction.options.getSubcommand === "function"
        ? interaction.options.getSubcommand()
        : "hub";
    if (!interaction.deferred && !interaction.replied)
      await interaction.deferReply();
    if (subcommand === "profile")
      return this.showProfile(interaction, user, lang);
    if (subcommand === "shop") return this.showShop(interaction, user, lang);
    if (subcommand === "daily") return this.claimDaily(interaction, user, lang);
    if (subcommand === "leaderboard")
      return this.showLeaderboard(interaction, user, lang);
    if (subcommand === "play") return this.playGame(interaction, user, lang);
    return this.showHub(interaction, user, lang);
  },

  async showHub(interaction, user, lang) {
    const mp = await arcadeContract.getBalance(user.id);
    const hasClaimed = await arcadeContract.hasClaimedDaily(user.id);
    const emoji = ui.getEmoji("medali_permainan") || "\uD83C\uDFC5";
    const giftIcon =
      ui.getEmoji("gift") || ui.getEmoji("ui_gift") || "\uD83C\uDF81";
    const gameEntries = Object.entries(ALL_GAMES).filter(
      ([k]) => k !== "leaderboard",
    );
    const roundsAvailable = Math.floor((Number(mp) || 0) / 5);
    const gameOptions = gameEntries.map(([key, game]) => ({
      label: game.label,
      value: key,
      emoji: ui.parseEmoji(game.emoji),
      description: game.desc,
    }));
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId("arcade_select_game")
      .setPlaceholder("Pilih game untuk dimainkan...")
      .addOptions(gameOptions.slice(0, 25));
    const row = new ActionRowBuilder().addComponents(selectMenu);
    const buttonsRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("arcade_daily")
        .setLabel(hasClaimed ? "Sudah Diklaim" : "Klaim Harian (+50 MP)")
        .setStyle(ButtonStyle.Success)
        .setDisabled(hasClaimed)
        .setEmoji(ui.parseEmoji(ui.getEmoji("gift"))),
      new ButtonBuilder()
        .setCustomId("arcade_profile")
        .setLabel("Profil & Saldo")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("users"))),
      new ButtonBuilder()
        .setCustomId("arcade_leaderboard")
        .setLabel("Leaderboard")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("badge_gold"))),
      new ButtonBuilder()
        .setCustomId("arcade_shop")
        .setLabel("Tukar Hadiah MP")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cart"))),
    );
    const desc = [
      "Halo **" +
        (user.displayName || user.username) +
        "**! Pilih permainan dari **" +
        gameEntries.length +
        " minigame** yang tersedia di bawah.",
      "",
      emoji +
        " **Saldo MP:** `" +
        n(mp) +
        " MP` (" +
        roundsAvailable +
        " ronde)",
      giftIcon +
        " **Tiket Harian:** " +
        (hasClaimed ? "Sudah Diklaim" : "Tersedia (+50 MP)"),
      "",
      "**Skema Hadiah Arcade (100% MP):**",
      "> Biaya Main: **5 MP** per ronde",
      "> Menang: **+25 MP** (Tiered: hingga **+75 MP**) | Seri: **+5 MP** | Kalah: **0 MP**",
      "",
      "-# Reset tiket harian setiap 07:00 UTC | Gunakan `/arcade daily` untuk klaim cepat.",
    ].join("\n");
    const arcadeBanner = ui.getBanner("arcade");
    const files = arcadeBanner
      ? [new AttachmentBuilder(arcadeBanner, { name: "banner_arcade.jpeg" })]
      : [];
    const payload = buildContainerV2({
      accentColorHex: "#9B59B6",
      authorName: "Naura Arcade",
      title: "Selamat Datang di Naura Arcade!",
      iconURL: user.displayAvatarURL(),
      expression: "cheers",
      description: desc,
      bannerAttachmentName: arcadeBanner ? "banner_arcade.jpeg" : undefined,
      files,
      buttonsRow: [buttonsRow],
      components: [row],
      footerCategory: "utility",
      footerText: ui.getFooter("utility"),
    });
    return respond(interaction, payload);
  },

  async showProfile(interaction, user, lang) {
    const mp = await arcadeContract.getBalance(user.id);
    const hasClaimed = await arcadeContract.hasClaimedDaily(user.id);
    const emoji = ui.getEmoji("medali_permainan") || "\uD83C\uDFC5";
    const giftIcon =
      ui.getEmoji("gift") || ui.getEmoji("ui_gift") || "\uD83C\uDF81";
    const gameEntries = Object.entries(ALL_GAMES).filter(
      ([k]) => k !== "leaderboard",
    );
    const roundsAvailable = Math.floor((Number(mp) || 0) / 5);
    const desc = [
      "**Pemain:** " + (user.displayName || user.username),
      emoji + " **Medali Permainan (MP):** `" + n(mp) + " MP`",
      "> Kapasitas Main: cukup untuk **" +
        roundsAvailable +
        " ronde** (5 MP/ronde)",
      giftIcon +
        " **Tiket Harian:** " +
        (hasClaimed ? "Sudah Diklaim" : "Tersedia (+50 MP)"),
      "",
      "**Game Tersedia (" + gameEntries.length + "):**",
      ...gameEntries
        .slice(0, 8)
        .map(([k, g]) => "> " + g.emoji + " **" + g.label + "** - " + g.desc),
      "> ...dan **" +
        Math.max(0, gameEntries.length - 8) +
        "** game lainnya di `/arcade hub`!",
      "",
      "-# Seluruh hadiah dan taruhan Arcade menggunakan Medali Permainan (MP).",
    ].join("\n");
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("arcade_daily")
        .setLabel(hasClaimed ? "Sudah Diklaim" : "Klaim Harian (+50 MP)")
        .setStyle(ButtonStyle.Success)
        .setDisabled(hasClaimed)
        .setEmoji(ui.parseEmoji(ui.getEmoji("gift"))),
      new ButtonBuilder()
        .setCustomId("arcade_hub")
        .setLabel("Main Game")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("arcade"))),
      new ButtonBuilder()
        .setCustomId("arcade_leaderboard")
        .setLabel("Leaderboard")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("badge_gold"))),
      new ButtonBuilder()
        .setCustomId("arcade_shop")
        .setLabel("Tukar Hadiah MP")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cart"))),
    );
    const payload = buildContainerV2({
      accentColorHex: ui.getColor("primary") || "#FFB6C1",
      authorName: "Naura Arcade",
      title: "Profil Arcade & Medali Permainan",
      iconURL: user.displayAvatarURL(),
      expression: "happy",
      description: desc,
      buttonsRow: [row],
      footerText: "Naura Hoshino Ecosystem - Arcade System",
    });
    return respond(interaction, payload);
  },

  async showShop(interaction, user) {
    const arcadeShop = require("../../src/arcade/arcadeShop");
    return arcadeShop.openArcadeShop(interaction, user);
  },

  async claimDaily(interaction, user, lang) {
    const result = await arcadeContract.claimDaily(user.id);
    const mpEmoji = ui.getEmoji("medali_permainan") || "\uD83C\uDFC5";
    const giftEmoji =
      ui.getEmoji("gift") || ui.getEmoji("ui_gift") || "\uD83C\uDF81";
    const displayName = user.displayName || user.username || "Pemain";

    if (!result.ok) {
      const messages = {
        ALREADY_CLAIMED: t(lang, "arcade.daily.already_claimed"),
        INVALID_USER: t(lang, "arcade.daily.invalid_user"),
        CLAIM_UNAVAILABLE: t(lang, "arcade.daily.claim_unavailable"),
      };
      const isAlreadyClaimed = result.reason === "ALREADY_CLAIMED";
      const currentBalance =
        result.balance !== undefined
          ? Number(result.balance) || 0
          : await arcadeContract.getBalance(user.id);
      const roundsAvailable = Math.floor(currentBalance / 5);
      const navRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("arcade_hub")
          .setLabel("Main Game")
          .setStyle(ButtonStyle.Primary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("arcade"))),
        new ButtonBuilder()
          .setCustomId("arcade_profile")
          .setLabel("Profil & Saldo")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("users"))),
      );
      const descLines = [
        messages[result.reason] || t(lang, "arcade.daily.error"),
      ];
      if (isAlreadyClaimed) {
        descLines.push(
          "",
          mpEmoji + " **Saldo Saat Ini:** `" + n(currentBalance) + " MP`",
          "> Kapasitas Main: cukup untuk **" +
            roundsAvailable +
            " ronde** (5 MP/ronde)",
          "",
          "-# Reset tiket harian setiap 07:00 UTC | Gunakan `/arcade hub` untuk mulai bermain.",
        );
      }
      return respond(interaction, {
        ...buildContainerV2({
          accentColorHex: isAlreadyClaimed
            ? ui.getColor("warning") || "#F59E0B"
            : ui.getColor("error") || "#EF4444",
          authorName: "Naura Arcade - Tiket Harian",
          title: isAlreadyClaimed
            ? "Tiket Harian Sudah Diklaim"
            : t(lang, "arcade.daily.failed"),
          iconURL: user.displayAvatarURL?.(),
          expression: isAlreadyClaimed ? "happy" : "sad",
          description: descLines.join("\n"),
          buttonsRow: [navRow],
          footerText: "Naura Hoshino Ecosystem - Arcade System",
        }),
        flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      });
    }

    const amount = Number(result.amount) || 50;
    const balance = Number(result.balance) || 0;
    const prevBalance = Math.max(0, balance - amount);
    const roundsAvailable = Math.floor(balance / 5);
    const navRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("arcade_hub")
        .setLabel("Main Game")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("arcade"))),
      new ButtonBuilder()
        .setCustomId("arcade_profile")
        .setLabel("Profil & Saldo")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("users"))),
      new ButtonBuilder()
        .setCustomId("arcade_leaderboard")
        .setLabel("Leaderboard")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("badge_gold"))),
    );
    return respond(interaction, {
      ...buildContainerV2({
        accentColorHex: ui.getColor("success") || "#22C55E",
        authorName: "Naura Arcade - Tiket Harian",
        title: giftEmoji + " Klaim Harian Arcade Berhasil!",
        iconURL: user.displayAvatarURL?.(),
        expression: "cheers",
        description: [
          "Halo **" + displayName + "**, tiket harianmu sudah cair!",
          "",
          mpEmoji + " **Ringkasan Hadiah:**",
          "> **+" + n(amount) + " MP** ditambahkan ke dompet Arcade",
          "> **Saldo MP:** `" + n(prevBalance) + "` -> `" + n(balance) + "` MP",
          "> **Kapasitas Main:** cukup untuk **" +
            roundsAvailable +
            " ronde** (5 MP/ronde)",
          "",
          "-# Reset harian setiap 07:00 UTC | Gunakan `/arcade hub` untuk mulai bermain.",
        ].join("\n"),
        buttonsRow: [navRow],
        footerText: "Naura Hoshino Ecosystem - Arcade System",
      }),
    });
  },

  async showLeaderboard(interaction, user, lang) {
    const scope =
      (interaction.options &&
      typeof interaction.options.getString === "function"
        ? interaction.options.getString("scope")
        : null) || "guild";
    const isGlobal = scope === "global";
    if (!interaction.deferred && !interaction.replied)
      await interaction.deferReply();
    const leaderboard = isGlobal
      ? await arcadeContract.getGlobalLeaderboard(10)
      : await arcadeContract.getLeaderboard(interaction.guildId, 10);
    const navRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("arcade_hub")
        .setLabel("Main Game")
        .setStyle(ButtonStyle.Primary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("arcade"))),
      new ButtonBuilder()
        .setCustomId("arcade_profile")
        .setLabel("Profil & Saldo")
        .setStyle(ButtonStyle.Secondary)
        .setEmoji(ui.parseEmoji(ui.getEmoji("users"))),
      new ButtonBuilder()
        .setCustomId("arcade_daily")
        .setLabel("Klaim Harian (+50 MP)")
        .setStyle(ButtonStyle.Success)
        .setEmoji(ui.parseEmoji(ui.getEmoji("gift"))),
    );
    if (!leaderboard || leaderboard.length === 0) {
      return respond(interaction, {
        ...buildContainerV2({
          accentColorHex: ui.getColor("warning") || "#F59E0B",
          authorName: "Naura Arcade",
          title: t(lang, "arcade.leaderboard.empty"),
          iconURL: user.displayAvatarURL?.(),
          expression: "happy",
          description: t(lang, "arcade.leaderboard.no_data"),
          buttonsRow: [
            new ActionRowBuilder().addComponents(navRow.components[0]),
          ],
          footerText: "Naura Hoshino Ecosystem - Arcade System",
        }),
      });
    }
    const emoji = ui.getEmoji("medali_permainan") || "\uD83C\uDFC5";
    const goldBadge = ui.getEmoji("badge_gold") || "\uD83E\uDD47";
    const silverBadge = ui.getEmoji("badge_silver") || "\uD83E\uDD48";
    const bronzeBadge = ui.getEmoji("badge_bronze") || "\uD83E\uDD49";
    const podium = [];
    const others = [];
    leaderboard.forEach((entry, i) => {
      if (i < 3) {
        const rankIcon =
          i === 0 ? goldBadge : i === 1 ? silverBadge : bronzeBadge;
        podium.push(
          "> " +
            rankIcon +
            " **#" +
            (i + 1) +
            "** <@" +
            entry.userId +
            "> - `" +
            n(entry.mp) +
            " MP`",
        );
      } else {
        others.push(
          "`#" +
            String(i + 1).padStart(2, "0") +
            "` <@" +
            entry.userId +
            "> - `" +
            n(entry.mp) +
            " MP`",
        );
      }
    });
    const descLines = ["**Podium Teratas:**", ...podium];
    if (others.length > 0) {
      descLines.push(
        "",
        "**Peringkat 4-" + leaderboard.length + ":**",
        ...others,
      );
    }
    descLines.push(
      "",
      "-# Peringkat dihitung berdasarkan saldo Medali Permainan (MP).",
    );
    return respond(interaction, {
      ...buildContainerV2({
        accentColorHex: ui.getColor("primary") || "#FFB6C1",
        authorName: "Naura Arcade",
        title: emoji + " Leaderboard " + (isGlobal ? "Global" : "Server"),
        iconURL: user.displayAvatarURL?.(),
        expression: "cheers",
        description: descLines.join("\n"),
        buttonsRow: [navRow],
        footerText: "Naura Hoshino Ecosystem - Arcade System",
      }),
    });
  },

  async playGame(interaction, user, lang, chosenGame) {
    let gameType = chosenGame || null;
    if (
      !gameType &&
      interaction.options &&
      typeof interaction.options.getString === "function"
    )
      gameType = interaction.options.getString("game");
    const taruhan =
      interaction.options &&
      typeof interaction.options.getInteger === "function"
        ? interaction.options.getInteger("taruhan") || 0
        : 0;
    const kesulitan =
      interaction.options && typeof interaction.options.getString === "function"
        ? interaction.options.getString("kesulitan") || null
        : null;
    const lawan =
      interaction.options && typeof interaction.options.getUser === "function"
        ? interaction.options.getUser("lawan") || null
        : null;
    const teman =
      interaction.options && typeof interaction.options.getUser === "function"
        ? interaction.options.getUser("teman") || null
        : null;
    const ukuran =
      interaction.options &&
      typeof interaction.options.getInteger === "function"
        ? interaction.options.getInteger("ukuran") || null
        : null;
    const bom =
      interaction.options &&
      typeof interaction.options.getInteger === "function"
        ? interaction.options.getInteger("bom") || null
        : null;
    const gameInfo = ALL_GAMES[gameType];
    if (!gameInfo) {
      return respond(interaction, {
        ...buildContainerV2({
          accentColorHex: ui.getColor("error") || "#EF4444",
          authorName: "Naura Arcade",
          title: "Game Tidak Ditemukan",
          description:
            "Game `" +
            (gameType || "tidak diketahui") +
            "` tidak tersedia. Gunakan `/arcade hub` untuk melihat daftar game.",
          footerText: "Naura Hoshino Ecosystem - Arcade System",
        }),
      });
    }
    if (
      (gameType === "duel" && !lawan) ||
      (gameType === "wordle" && !interaction.channel) ||
      (gameType === "blackjack" && taruhan > 0 && taruhan < 10)
    ) {
      return respond(interaction, {
        ...buildContainerV2({
          accentColorHex: ui.getColor("warning") || "#F59E0B",
          title: "Pilihan permainan belum lengkap",
          description:
            "Periksa lawan, channel, atau jumlah taruhan. Tidak ada MP yang dipotong.",
        }),
      });
    }
    const { withLock } = require("../../src/arcade/arcadeSession");
    const lockRes = await withLock(user.id, async () => {
      let feeCharged = false;
      try {
        const subcommandFile = path.join(
          __dirname,
          "subcommands",
          gameType + ".js",
        );
        let subcommandModule;
        try {
          subcommandModule = require(subcommandFile);
        } catch (e) {
          logger.error(
            "[Arcade] Failed to require " + subcommandFile + ": " + e.message,
          );
          return respond(interaction, {
            ...buildContainerV2({
              accentColorHex: ui.getColor("error") || "#EF4444",
              authorName: "Naura Arcade",
              title: "Game Engine Tidak Ditemukan",
              description:
                "Engine untuk **" +
                gameInfo.label +
                "** belum tersedia. Tidak ada MP yang dipotong.",
              footerText: "Naura Hoshino Ecosystem - Arcade System",
            }),
          });
        }
        if (
          !subcommandModule ||
          typeof subcommandModule.execute !== "function"
        ) {
          return respond(interaction, {
            ...buildContainerV2({
              accentColorHex: ui.getColor("error") || "#EF4444",
              authorName: "Naura Arcade",
              title: "Game Engine Invalid",
              description: "Engine tidak valid. Tidak ada MP yang dipotong.",
              footerText: "Naura Hoshino Ecosystem - Arcade System",
            }),
          });
        }
        const cacheManager = require("../../src/managers/cacheManager");
        const {
          getUserPremiumTier,
          getMinigameMultiplier,
        } = require("../../src/premium/premiumHelper");
        const profile = await cacheManager.getUserProfile(user.id);
        const survival = await cacheManager.getUserSurvival(user.id);
        if (!profile || !survival)
          throw new Error("Profil permainan tidak tersedia");
        const preGame = await ArcadeEngine.preGame(user.id, gameType);
        if (!preGame.ok) {
          const ctaRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("arcade_daily")
              .setLabel("Klaim Harian (+50 MP)")
              .setStyle(ButtonStyle.Success)
              .setEmoji(ui.parseEmoji(ui.getEmoji("gift"))),
            new ButtonBuilder()
              .setCustomId("arcade_hub")
              .setLabel("Arcade Hub")
              .setStyle(ButtonStyle.Secondary)
              .setEmoji(ui.parseEmoji(ui.getEmoji("arcade"))),
          );
          return respond(interaction, {
            ...buildContainerV2({
              accentColorHex: ui.getColor("error") || "#EF4444",
              authorName: "Naura Arcade",
              title: "Saldo MP Tidak Cukup",
              iconURL: user.displayAvatarURL?.(),
              expression: "sad",
              description: t(lang, "arcade.play.insufficient", {
                balance: n(preGame.balance),
              }),
              buttonsRow: [ctaRow],
              footerText: "Naura Hoshino Ecosystem - Arcade System",
            }),
          });
        }
        feeCharged = true;
        const premiumTier = getUserPremiumTier(profile);
        const nsfMultiplier = getMinigameMultiplier(premiumTier);
        const mpEmoji = ui.getEmoji("medali_permainan") || "\uD83C\uDFC5";
        const context = {
          user,
          profile,
          survival,
          premiumTier,
          nsfMultiplier,
          mpEmoji,
          nsfEmoji: mpEmoji,
          coinEmoji: mpEmoji + " MP",
          taruhan,
          kesulitan: kesulitan || "pemula",
          lawan,
          teman,
          ukuran,
          bom,
          gameType,
          lang,
          sendError: (msg) =>
            respond(interaction, {
              ...buildContainerV2({
                accentColorHex: ui.getColor("error") || "#EF4444",
                authorName: "Naura Arcade",
                title: "Error",
                description: msg,
                footerText: "Naura Hoshino Ecosystem - Arcade System",
              }),
            }),
        };
        await subcommandModule.execute(interaction, context);
      } catch (err) {
        logger.error(
          "[Arcade] Error launching game " + gameType + ": " + err.message,
        );
        let refundNote = "Tidak ada MP yang dipotong.";
        if (feeCharged) {
          try {
            const refunded = await arcadeContract.rewardDraw(user.id);
            refundNote = refunded?.ok
              ? "Biaya permainan telah dikembalikan."
              : "Periksa saldo sebelum mencoba lagi.";
          } catch (refundErr) {
            logger.error("[Arcade] Failed to refund fee: " + refundErr.message);
            refundNote = "Periksa saldo sebelum mencoba lagi.";
          }
        }
        return respond(interaction, {
          ...buildContainerV2({
            accentColorHex: ui.getColor("error") || "#EF4444",
            authorName: "Naura Arcade",
            title: "Gagal Memulai Game",
            description:
              "Terjadi kesalahan saat memulai **" +
              gameInfo.label +
              "**. " +
              refundNote,
            footerText: "Naura Hoshino Ecosystem - Arcade System",
          }),
        });
      }
    });
    if (!lockRes.ok) {
      return respond(interaction, {
        ...buildContainerV2({
          accentColorHex: ui.getColor("warning") || "#F59E0B",
          authorName: "Naura Arcade",
          title: "Masih Ada Game Berjalan",
          description:
            "Kamu sedang memainkan game lain. Selesaikan game tersebut dulu.",
          footerText: "Naura Hoshino Ecosystem - Arcade System",
        }),
      });
    }
    return lockRes.result;
  },
};
