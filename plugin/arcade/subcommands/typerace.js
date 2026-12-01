"use strict";
const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const {
  genGameId,
  setState,
  States,
  rewardOnce,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

module.exports = {
  name: "typerace",
  async execute(interaction, context) {
    const { user, profile, survival, coinEmoji, nsfEmoji, sendError } = context;
    const kesulitan =
      context.kesulitan ||
      interaction.options?.getString?.("kesulitan") ||
      "medium";
    const taruhan =
      context.taruhan || interaction.options?.getInteger?.("taruhan") || 0;
    const gameId = genGameId("typerace", user.id);
    setState(gameId, States.WAITING_INPUT);
    const curSurv = await cacheManager.getUserSurvival(user.id);
    const curNsf = curSurv
      ? Number(curSurv.starFragments || 0)
      : Number(survival.starFragments || 0);
    if (taruhan > 0) {
      if (taruhan < 10)
        return sendError("Minimal taruhan untuk TypeRacer adalah **10 NSF**!");
      if (taruhan > 10000)
        return sendError(
          "Maksimal taruhan untuk TypeRacer adalah **10.000 NSF**!",
        );
      if (curNsf < taruhan)
        return sendError(
          "Saldo Star Fragments (NSF) tidak mencukupi untuk taruhan **" +
            taruhan.toLocaleString() +
            "** " +
            coinEmoji +
            "! (Saldo saat ini: " +
            curNsf.toLocaleString() +
            " " +
            nsfEmoji +
            ")",
        );
      const debitRes = await cacheManager.debitUserSurvival(
        user.id,
        "starFragments",
        taruhan,
      );
      if (!debitRes || !debitRes.ok)
        return sendError("Gagal memotong saldo taruhan. Silakan coba lagi.");
    }
    const typeRaceEngine = require("../../../src/services/typeRaceEngine");
    const lang = interaction.localeLang === "en" ? "en" : "id";
    const quoteObj = typeRaceEngine.getRandomQuote(kesulitan, lang);
    const raceId =
      user.id + "_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    typeRaceEngine.saveRaceSession(raceId, {
      raceId,
      userId: user.id,
      quote: quoteObj.quote,
      difficulty: kesulitan,
      bet: taruhan,
      createdAt: Date.now(),
      isPremium: Boolean(profile?.isPremium || context?.premiumTier > 0),
    });
    const diffLabels = {
      easy: "Mudah (Kalimat Pendek)",
      medium: "Sedang (Paragraf Standar)",
      hard: "Sulit (Kutipan Tantangan)",
    };
    const {
      ActionRowBuilder,
      ButtonBuilder,
      ButtonStyle,
    } = require("discord.js");
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("typerace_start_" + raceId)
        .setLabel("Mulai Ketik")
        .setStyle(ButtonStyle.Success),
    );
    const descriptionLines = [
      "Siapkan jarimu dan uji kecepatan ketik WPM di bawah tekanan waktu!",
      "",
      "Teks Target yang Harus Diketik:",
      ">>> " + quoteObj.quote,
      "",
      "Detail Balapan:",
      "> Tingkat Kesulitan: " + (diffLabels[kesulitan] || kesulitan),
      "> Panjang Teks: `" + quoteObj.length + "` karakter",
      "> Taruhan: " +
        (taruhan > 0
          ? "**" + taruhan.toLocaleString() + "** " + coinEmoji
          : "*Mode Latihan (Bebas Biaya)*"),
      "> Batas Waktu: `90 detik`",
      "",
      "Tekan tombol **[ Mulai Ketik ]** di bawah ini untuk membuka modal pengetikan. Timer dimulai saat modal dibuka!",
    ];
    await interaction.editReply(
      buildContainerV2({
        accentColorHex: "#3B82F6",
        authorName: "TypeRacer Speed Arena",
        iconURL: user.displayAvatarURL(),
        title: "Arena Balapan Ketik",
        description: descriptionLines.join("\n"),
        buttonsRow: row,
        footerText: ui.getFooter("core"),
      }),
    );
    // NOTE: MP reward handled in typeraceButton handler via rewardOnce(gameId)
    context._typeraceGameId = gameId;
  },
};
