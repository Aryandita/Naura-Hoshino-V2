"use strict";

const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require("discord.js");
const typeRaceEngine = require("../../services/typeRaceEngine");
const cacheManager = require("../../managers/cacheManager");
const ui = require("../../config/ui");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../utils/NauraContainerBuilder");

module.exports = [
  {
    prefix: "typerace_modal_",
    label: "typerace-modal-submit",
    defer: "reply",
    async handler(interaction) {
      const raceId = interaction.customId.replace("typerace_modal_", "");
      const session = typeRaceEngine.getRaceSession(raceId);

      if (!session) {
        return interaction.editReply(
          buildErrorContainerV2({
            title: "Sesi Tidak Ditemukan",
            errorMessage:
              "Sesi balapan ketik ini telah berakhir atau tidak valid.",
            expression: "warning",
          }),
        );
      }

      if (interaction.user.id !== session.userId) {
        return interaction.editReply(
          buildErrorContainerV2({
            title: "Akses Ditolak",
            errorMessage:
              "Hanya pemain yang memulai sesi yang dapat mengirimkan hasil balapan.",
            expression: "sad",
          }),
        );
      }

      typeRaceEngine.deleteRaceSession(raceId);

      const typedText =
        interaction.fields.getTextInputValue("typed_text") || "";
      const startTime = session.startedAt || session.createdAt || Date.now();
      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - startTime) / 1000),
      );

      const wpm = typeRaceEngine.calculateWPM(typedText.length, elapsedSeconds);
      const accuracy = typeRaceEngine.calculateAccuracy(
        session.quote,
        typedText,
      );
      const netWPM = typeRaceEngine.calculateNetWPM(wpm, accuracy);
      const isWithinTime = typeRaceEngine.isWithinTimeLimit(elapsedSeconds, 90);

      const mpEmoji = ui.getEmoji("medali_permainan");

      const navRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("arcade_replay_typerace")
          .setLabel("Main Lagi")
          .setStyle(ButtonStyle.Primary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("arcade"))),
        new ButtonBuilder()
          .setCustomId("arcade_hub")
          .setLabel("Hub Arcade")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_home"))),
        new ButtonBuilder()
          .setCustomId("arcade_profile")
          .setLabel("Profil & Saldo")
          .setStyle(ButtonStyle.Secondary)
          .setEmoji(ui.parseEmoji(ui.getEmoji("users"))),
      );

      if (!isWithinTime) {
        return interaction.editReply(
          buildContainerV2({
            accentColorHex: "#EF4444",
            title: `${ui.getEmoji("ui_alarm")} Waktu Pengetikan Habis!`,
            expression: "sad",
            description: [
              `Waktu pengetikanmu adalah **${elapsedSeconds} detik** (melebihi batas maksimal **90 detik**).`,
              "",
              session.bet > 0
                ? `Taruhan sebesar **${session.bet.toLocaleString("id-ID")} ${mpEmoji} MP** hangus.`
                : "Coba lagi dan ketik lebih cepat pada putaran berikutnya!",
            ].join("\n"),
            buttonsRow: [navRow],
            footerText: ui.getFooter("core"),
          }),
        );
      }

      const reward = typeRaceEngine.calculateReward({
        wpm,
        accuracy,
        difficulty: session.difficulty,
        bet: session.bet,
        isPremium: session.isPremium,
      });

      let payoutReceived = 0;
      if (reward.success && reward.payout > 0) {
        payoutReceived = reward.payout;
        await cacheManager.incrementUserProfile(session.userId, {
          medaliPermainan: payoutReceived,
        });
      }

      const isWin =
        reward.success && (session.bet === 0 || payoutReceived > session.bet);
      const isPush =
        reward.success && session.bet > 0 && payoutReceived === session.bet;

      let statusTitle = `${ui.getEmoji("flag_flag")} Balapan Ketik Selesai!`;
      let accentColor = "#3B82F6";
      let expression = "cheers";

      if (accuracy < 85) {
        statusTitle = `${ui.getEmoji("mod_warn")} Akurasi Terlalu Rendah`;
        accentColor = "#F59E0B";
        expression = "warning";
      } else if (isWin) {
        statusTitle = `${ui.getEmoji("ui_party")} Luar Biasa! Kecepatan Menakjubkan!`;
        accentColor = "#22C55E";
        expression = "celebrate";
      } else if (isPush) {
        statusTitle = `${ui.getEmoji("eco_trade")} Hasil Imbang`;
        accentColor = "#EAB308";
        expression = "cheers";
      } else if (session.bet > 0) {
        statusTitle = `${ui.getEmoji("ui_heart_broken")} Taruhan Tidak Tercapai`;
        accentColor = "#EF4444";
        expression = "sad";
      }

      const descriptionLines = [
        "**Statistik Pengetikan:**",
        `> ${ui.getEmoji("ai_vip_fast")} **Kecepatan (Gross):** \`${wpm}\` WPM`,
        `> ${ui.getEmoji("arcade_target")} **Akurasi:** \`${accuracy}%\``,
        `> ${ui.getEmoji("ui_rocket")} **Kecepatan Bersih (Net):** \`${netWPM}\` WPM`,
        `> ${ui.getEmoji("ui_stopwatch")} **Waktu:** \`${elapsedSeconds}\` detik`,
        "",
      ];

      if (session.bet > 0) {
        if (payoutReceived > session.bet) {
          const profit = payoutReceived - session.bet;
          descriptionLines.push(
            `${ui.getEmoji("rpg_moneybag")} **Hasil Taruhan:** Menang! Mendapatkan **+${payoutReceived.toLocaleString("id-ID")} ${mpEmoji} MP** (Profit: +${profit.toLocaleString("id-ID")} MP)`,
          );
        } else if (payoutReceived === session.bet) {
          descriptionLines.push(
            `${ui.getEmoji("rpg_moneybag")} **Hasil Taruhan:** Balik modal. Taruhan **${session.bet.toLocaleString("id-ID")} ${mpEmoji} MP** dikembalikan.`,
          );
        } else {
          descriptionLines.push(
            `${ui.getEmoji("ui_cross")} **Hasil Taruhan:** Kalah. Kehilangan taruhan **${session.bet.toLocaleString("id-ID")} ${mpEmoji} MP**.`,
          );
        }
      } else if (payoutReceived > 0) {
        descriptionLines.push(
          `${ui.getEmoji("ui_gift")} **Hadiah MP:** Kamu mendapatkan **+${payoutReceived.toLocaleString("id-ID")} ${mpEmoji} MP**!`,
        );
      } else {
        descriptionLines.push(
          `${ui.getEmoji("ui_idea")} *Tips: Capai minimal akurasi 85% untuk membawa pulang hadiah Medali Permainan (MP).*`,
        );
      }

      return interaction.editReply(
        buildContainerV2({
          accentColorHex: accentColor,
          title: statusTitle,
          expression,
          description: descriptionLines.join("\n"),
          buttonsRow: [navRow],
          footerText: ui.getFooter("core"),
        }),
      );
    },
  },
];
