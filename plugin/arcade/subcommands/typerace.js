"use strict";

const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} = require("discord.js");
const cacheManager = require("../../../src/managers/cacheManager");
const arcadeContract = require("../../../src/domain/contracts/arcadeContract");
const canvasWorkerPool = require("../../../src/canvas/canvasWorkerPool");
const typeRaceEngine = require("../../../src/services/typeRaceEngine");
const ui = require("../../../src/config/ui");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const { buildArcadeEndRow } = require("../helpers/minigameShared");
const {
  genGameId,
  cid,
  parseCid,
  setState,
  States,
  rewardOnce,
} = require("../../../src/arcade/arcadeSession");
const ArcadeEngine = require("../../../src/arcade/arcadeEngine");

const DIFF_LABELS = {
  easy: "Mudah (Kalimat Pendek)",
  medium: "Sedang (Kalimat Adisha)",
  hard: "Sulit (Kutipan Panjang)",
};

const TIME_LIMIT_SEC = 90;

module.exports = {
  name: "typerace",
  async execute(interaction, context) {
    const { user, profile, coinEmoji, mpEmoji, sendError } = context;
    if (!interaction.channel) {
      return sendError("Channel tidak tersedia untuk memulai TypeRacer.");
    }

    const rawDiff =
      context.kesulitan ||
      interaction.options?.getString?.("kesulitan") ||
      "medium";
    const difficulty = typeRaceEngine.normalizeDifficulty(rawDiff);
    const taruhan =
      context.taruhan || interaction.options?.getInteger?.("taruhan") || 0;

    const gameId = genGameId("typerace", user.id);
    setState(gameId, States.WAITING_INPUT);

    const mpIcon = mpEmoji || ui.getEmoji("medali_permainan");
    const curMp = await arcadeContract.getBalance(user.id);
    if (taruhan > 0) {
      if (taruhan < 10) {
        return sendError("Minimal taruhan untuk TypeRacer adalah **10 MP**!");
      }
      if (taruhan > 10000) {
        return sendError(
          "Maksimal taruhan untuk TypeRacer adalah **10.000 MP**!",
        );
      }
      if (curMp < taruhan) {
        return sendError(
          `Saldo Medali Permainan (MP) tidak mencukupi untuk taruhan **${taruhan.toLocaleString("id-ID")}** ${coinEmoji}! (Saldo saat ini: ${curMp.toLocaleString("id-ID")} ${mpIcon})`,
        );
      }
      const debitRes = await cacheManager.debitUserProfile(
        user.id,
        "medaliPermainan",
        taruhan,
      );
      if (!debitRes || !debitRes.ok) {
        return sendError("Gagal memotong saldo taruhan MP. Silakan coba lagi.");
      }
    }

    const lang = interaction.localeLang === "en" ? "en" : "id";
    const quoteObj = typeRaceEngine.getRandomQuote(difficulty, lang);
    const isPremium = Boolean(profile?.isPremium || context?.premiumTier > 0);
    const entryFee = ArcadeEngine.getConfig("typerace").fee;

    const lobbyRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(cid(gameId, "tr_start"))
        .setLabel("Mulai Ketik")
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_rocket")))
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(cid(gameId, "tr_cancel"))
        .setLabel("Batal")
        .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cross")))
        .setStyle(ButtonStyle.Secondary),
    );

    const lobbyDesc = [
      "Siapkan jarimu dan uji kecepatan ketik WPM langsung di chat!",
      "Teks target akan ditampilkan sebagai **gambar Canvas anti copy-paste** begitu kamu menekan tombol mulai, sehingga tetap terbaca utuh di HP maupun PC.",
      "",
      "**Detail Balapan:**",
      `> ${ui.getEmoji("arcade_target")} **Tingkat Kesulitan:** ${DIFF_LABELS[difficulty] || difficulty}`,
      `> ${ui.getEmoji("desc")} **Panjang Teks:** \`${quoteObj.length}\` karakter`,
      `> ${ui.getEmoji("ui_stopwatch")} **Batas Waktu:** \`${TIME_LIMIT_SEC} detik\``,
      `> ${ui.getEmoji("mp")} **Biaya Masuk Arena:** \`${entryFee} MP\` *(sudah dipotong)*`,
      `> ${ui.getEmoji("rpg_moneybag")} **Taruhan Tambahan:** ` +
        (taruhan > 0
          ? `**${taruhan.toLocaleString("id-ID")} ${mpIcon} MP** *(menang = ${isPremium ? "2.2x" : "2x"} jika akurasi >= 90% & WPM >= 35)*`
          : "*Mode Standar Arcade (Hadiah 15 - 45 MP sesuai kecepatan & akurasi)*"),
      "",
      "Tekan **[ Mulai Ketik ]** jika sudah siap. Timer baru dimulai setelah gambar muncul!",
    ].join("\n");

    await interaction.editReply(
      buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "TypeRacer Speed Arena",
        iconURL: user.displayAvatarURL(),
        title: `${ui.getEmoji("ui_rocket")} Arena Balapan Ketik`,
        description: lobbyDesc,
        buttonsRow: [lobbyRow],
        footerText: ui.getFooter("core"),
      }),
    );

    const message = await interaction.fetchReply();
    let started = false;
    let finished = false;

    const btnCollector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 60000,
    });

    btnCollector.on("collect", async (i) => {
      if (started || finished) return;
      if (i.user.id !== user.id) return ui.sendError(i, "err_sys_9", true);
      const parsed = parseCid(i.customId);
      if (!parsed || parsed.gameId !== gameId) {
        return ui.sendError(i, "err_sys_9", true);
      }

      if (parsed.action === "tr_cancel") {
        finished = true;
        setState(gameId, States.FINISHED);
        btnCollector.stop("cancel");
        if (taruhan > 0) {
          await cacheManager.incrementUserProfile(user.id, {
            medaliPermainan: taruhan,
          });
        }
        await i.update(
          buildContainerV2({
            accentColorHex: "#F59E0B",
            authorName: "TypeRacer Speed Arena",
            title: `${ui.getEmoji("ui_cross")} Balapan Dibatalkan`,
            description:
              taruhan > 0
                ? `Taruhan **${taruhan.toLocaleString("id-ID")} ${mpIcon} MP** telah dikembalikan.`
                : "Kamu membatalkan ronde TypeRacer sebelum dimulai.",
            buttonsRow: [buildArcadeEndRow("typerace")],
            footerText: ui.getFooter("core"),
          }),
        );
        return;
      }

      if (parsed.action === "tr_start") {
        started = true;
        btnCollector.stop("started");
        await i.deferUpdate();

        let cardBuf = null;
        try {
          cardBuf = await canvasWorkerPool.execute("renderTypeRaceCard", {
            quote: quoteObj.quote,
            difficulty,
            difficultyLabel: DIFF_LABELS[difficulty],
            length: quoteObj.length,
            timeLimitSeconds: TIME_LIMIT_SEC,
          });
        } catch {
          cardBuf = null;
        }

        const files = [];
        const activeLines = [
          `${ui.getEmoji("ui_stopwatch")} **Timer dimulai!** Ketik ulang seluruh kalimat target langsung di channel ini dalam **${TIME_LIMIT_SEC} detik**.`,
          "*Perhatikan huruf besar, kecil, dan tanda baca agar akurasi minimal 85%.*",
        ];
        if (!cardBuf) {
          activeLines.push(
            "",
            `**Teks Target:**`,
            `>>> ${typeRaceEngine.obfuscateForAntiCopy(quoteObj.quote)}`,
          );
        } else {
          files.push(
            new AttachmentBuilder(cardBuf, { name: "typerace_quote.png" }),
          );
        }

        const disabledRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(cid(gameId, "tr_running"))
            .setLabel("Balapan Sedang Berlangsung...")
            .setEmoji(ui.parseEmoji(ui.getEmoji("ui_stopwatch")))
            .setStyle(ButtonStyle.Primary)
            .setDisabled(true),
        );

        await interaction.editReply(
          buildContainerV2({
            accentColorHex:
              difficulty === "hard"
                ? "#F59E0B"
                : difficulty === "easy"
                  ? "#22C55E"
                  : "#38BDF8",
            authorName: "TypeRacer Speed Arena",
            iconURL: user.displayAvatarURL(),
            title: `${ui.getEmoji("flag_flag")} Ketik Sekarang!`,
            description: activeLines.join("\n"),
            bannerAttachmentName: cardBuf ? "typerace_quote.png" : null,
            bannerPosition: "top",
            files,
            buttonsRow: [disabledRow],
            footerText: ui.getFooter("core"),
          }),
        );

        const startedAt = Date.now();
        const msgCollector = interaction.channel.createMessageCollector({
          filter: (m) => m.author.id === user.id && m.content.trim().length > 0,
          time: TIME_LIMIT_SEC * 1000,
          max: 1,
        });

        msgCollector.on("collect", async (m) => {
          if (finished) return;
          finished = true;
          setState(gameId, States.FINISHED);

          const typedText = m.content.trim();
          const elapsedMs = Date.now() - startedAt;
          const elapsedSeconds = Math.max(1, Math.round(elapsedMs / 1000));

          // Anti-paste check: superhuman speed (< 2s for quotes > 40 chars)
          if (elapsedMs < 2000 && quoteObj.length > 40) {
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(user.id, "typerace", "loss"),
            );
            await m.reply(
              buildContainerV2({
                accentColorHex: "#EF4444",
                authorName: "TypeRacer Speed Arena",
                title: `${ui.getEmoji("mod_warn")} Anti-Paste Terdeteksi`,
                expression: "warning",
                description: [
                  `Waktu kirim terlalu cepat (\`${(elapsedMs / 1000).toFixed(1)} detik\`) untuk teks sepanjang \`${quoteObj.length}\` karakter.`,
                  taruhan > 0
                    ? `Hadiah dibatalkan dan taruhan **${taruhan.toLocaleString("id-ID")} ${mpIcon} MP** hangus.`
                    : "Hadiah dibatalkan. Yuk ketik secara manual di ronde berikutnya!",
                ].join("\n"),
                buttonsRow: [buildArcadeEndRow("typerace")],
                footerText: ui.getFooter("core"),
              }),
            );
            return;
          }

          const wpm = typeRaceEngine.calculateWPM(
            typedText.length,
            elapsedSeconds,
          );
          const accuracy = typeRaceEngine.calculateAccuracy(
            quoteObj.quote,
            typedText,
          );
          const netWPM = typeRaceEngine.calculateNetWPM(wpm, accuracy);
          const reward = typeRaceEngine.calculateReward({
            wpm,
            accuracy,
            difficulty,
            bet: taruhan,
            isPremium,
          });

          let payoutReceived = 0;
          if (reward.success && reward.payout > 0) {
            payoutReceived = reward.payout;
            await rewardOnce(gameId, async () => {
              await cacheManager.incrementUserProfile(user.id, {
                medaliPermainan: payoutReceived,
              });
              return { ok: true, reward: payoutReceived };
            });
          } else {
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(user.id, "typerace", "loss"),
            );
          }

          const isWin =
            reward.success && (taruhan === 0 || payoutReceived > taruhan);

          let statusTitle = `${ui.getEmoji("flag_flag")} Balapan Ketik Selesai!`;
          let accentColor = "#38BDF8";
          let expression = "cheers";

          if (accuracy < 85) {
            statusTitle = `${ui.getEmoji("mod_warn")} Akurasi Belum Memenuhi Syarat`;
            accentColor = "#F59E0B";
            expression = "warning";
          } else if (isWin) {
            statusTitle = `${ui.getEmoji("ui_party")} Luar Biasa! Balapan Berhasil!`;
            accentColor = "#22C55E";
            expression = "celebrate";
          } else if (taruhan > 0) {
            statusTitle = `${ui.getEmoji("ui_heart_broken")} Taruhan Belum Tercapai`;
            accentColor = "#EF4444";
            expression = "sad";
          }

          const resultLines = [
            "**Statistik Pengetikan:**",
            `> ${ui.getEmoji("ai_vip_fast")} **Kecepatan (Gross):** \`${wpm}\` WPM`,
            `> ${ui.getEmoji("arcade_target")} **Akurasi:** \`${accuracy}%\``,
            `> ${ui.getEmoji("ui_rocket")} **Kecepatan Bersih (Net):** \`${netWPM}\` WPM`,
            `> ${ui.getEmoji("ui_stopwatch")} **Waktu:** \`${elapsedSeconds}\` detik`,
            "",
          ];

          if (taruhan > 0) {
            if (payoutReceived > taruhan) {
              const profit = payoutReceived - taruhan;
              resultLines.push(
                `${ui.getEmoji("rpg_moneybag")} **Hasil Taruhan:** Menang! **+${payoutReceived.toLocaleString("id-ID")} ${mpIcon} MP** (Profit: +${profit.toLocaleString("id-ID")} MP)`,
              );
            } else {
              resultLines.push(
                `${ui.getEmoji("ui_cross")} **Hasil Taruhan:** Belum mencapai target (\`akurasi >= 90%\` & \`WPM >= 35\`). Taruhan **${taruhan.toLocaleString("id-ID")} ${mpIcon} MP** hangus.`,
              );
            }
          } else if (payoutReceived > 0) {
            resultLines.push(
              `${ui.getEmoji("ui_gift")} **Hadiah Arcade:** **+${payoutReceived.toLocaleString("id-ID")} ${mpIcon} MP**${isPremium ? " *(termasuk bonus VIP +25%)*" : ""}!`,
            );
          } else {
            resultLines.push(
              `${ui.getEmoji("ui_idea")} *Tips: Capai minimal akurasi **85%** untuk membawa pulang hadiah Medali Permainan (MP).*`,
            );
          }

          await m.reply(
            buildContainerV2({
              accentColorHex: accentColor,
              authorName: "TypeRacer Speed Arena",
              iconURL: user.displayAvatarURL(),
              title: statusTitle,
              expression,
              description: resultLines.join("\n"),
              buttonsRow: [buildArcadeEndRow("typerace")],
              footerText: ui.getFooter("core"),
            }),
          );
        });

        msgCollector.on("end", async (collected, reason) => {
          if (reason === "time" && !finished) {
            finished = true;
            setState(gameId, States.EXPIRED);
            await rewardOnce(gameId, () =>
              ArcadeEngine.postGame(user.id, "typerace", "loss"),
            );
            await interaction
              .editReply(
                buildContainerV2({
                  accentColorHex: "#EF4444",
                  authorName: "TypeRacer Speed Arena",
                  title: `${ui.getEmoji("ui_alarm")} Waktu Habis!`,
                  expression: "sad",
                  description: [
                    `Kamu melewati batas waktu **${TIME_LIMIT_SEC} detik** sebelum mengirim jawaban.`,
                    taruhan > 0
                      ? `Taruhan sebesar **${taruhan.toLocaleString("id-ID")} ${mpIcon} MP** hangus.`
                      : "Coba lagi dan ketik lebih cepat di putaran berikutnya!",
                  ].join("\n"),
                  buttonsRow: [buildArcadeEndRow("typerace")],
                  footerText: ui.getFooter("core"),
                }),
              )
              .catch(() => {});
          }
        });
      }
    });

    btnCollector.on("end", async (_collected, reason) => {
      if (reason === "time" && !started && !finished) {
        finished = true;
        setState(gameId, States.EXPIRED);
        if (taruhan > 0) {
          await cacheManager.incrementUserProfile(user.id, {
            medaliPermainan: taruhan,
          });
        }
        await interaction
          .editReply(
            buildContainerV2({
              accentColorHex: "#F59E0B",
              authorName: "TypeRacer Speed Arena",
              title: `${ui.getEmoji("ui_alarm")} Sesi Lobi Kedaluwarsa`,
              description:
                taruhan > 0
                  ? `Kamu tidak menekan Mulai Ketik tepat waktu. Taruhan **${taruhan.toLocaleString("id-ID")} ${mpIcon} MP** telah dikembalikan.`
                  : "Kamu tidak menekan Mulai Ketik tepat waktu.",
              buttonsRow: [buildArcadeEndRow("typerace")],
              footerText: ui.getFooter("core"),
            }),
          )
          .catch(() => {});
      }
    });
  },
};
