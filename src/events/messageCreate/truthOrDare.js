const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const ui = require("../../config/ui");
const { logger } = require("../../managers/logger");
const gemini = require("./gemini");

const SESSION_MS = 60000;

const FALLBACK_TRUTHS = [
  "Apa rahasia terbesar yang belum pernah kamu ceritakan ke siapa pun di server ini?",
  "Kapan terakhir kali kamu menangis, dan apa penyebabnya?",
  "Siapa orang yang diam-diam kamu sukai di server Discord ini?",
  "Apa hal terkonyol yang pernah kamu lakukan demi menarik perhatian seseorang?",
  "Kalau bisa bertukar tubuh dengan salah satu temanmu selama sehari, kamu pilih siapa dan kenapa?",
];

const FALLBACK_DARES = [
  "Kirim voice note nyanyi bagian chorus lagu favoritmu di chat umum sekarang juga!",
  "Ganti nickname Discord-mu jadi 'Hamba Sahaya Naura' selama 24 jam ke depan!",
  "Pakai foto profil badut lucu selama tiga hari berturut-turut!",
  "Kirim pesan gombal ke salah satu bot di server ini, lalu screenshot balasannya!",
  "Tirukan suara hewan lewat voice note, lalu kirim ke grup!",
];

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function choiceRow(playerId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`tod_chan_truth_${playerId}`)
      .setLabel("Truth")
      .setStyle(ButtonStyle.Success)
      .setEmoji(
        ui.parseEmoji(
          ui.getEmoji("ui_notes") ||
            ui.getEmoji("naura_read") ||
            "\uD83D\uDCDD",
        ),
      ),
    new ButtonBuilder()
      .setCustomId(`tod_chan_dare_${playerId}`)
      .setLabel("Dare")
      .setStyle(ButtonStyle.Danger)
      .setEmoji(ui.parseEmoji(ui.getEmoji("arcade_dare") || "\uD83D\uDE08")),
    new ButtonBuilder()
      .setCustomId(`tod_chan_spin_${playerId}`)
      .setLabel("Spin")
      .setStyle(ButtonStyle.Primary)
      .setEmoji(
        ui.parseEmoji(
          ui.getEmoji("tod_spin") ||
            ui.getEmoji("ui_refresh") ||
            "\uD83D\uDD04",
        ),
      ),
  );
}

module.exports = async function handleTruthOrDare(message, client, ctx) {
  const channelId = ctx.guildChannels.tod;
  if (!channelId || message.channel.id !== channelId) return false;

  await message.delete().catch(() => {});

  let currentPlayerId = message.author.id;

  const intro = buildContainerV2({
    accentColorHex: ui.getColor("primary") || "#FFC0CB",
    title: `${ui.getEmoji("happy") || "🎭"} Truth or Dare bareng Naura!`,
    description:
      `Hai <@${currentPlayerId}>! Naura udah siap jadi wasitnya, hihi.\n\n` +
      "Pilih salah satu tombol di bawah buat mulai tantanganmu, yaa!",
    headerIconURL: message.author.displayAvatarURL(),
    buttonsRow: choiceRow(currentPlayerId),
    footerText: ui.getFooter("naura"),
  });

  const board = await message.channel.send(intro);

  const collector = board.createMessageComponentCollector({
    filter: (i) => i.customId.startsWith("tod_chan_"),
    time: SESSION_MS,
  });

  collector.on("collect", async (i) => {
    if (i.user.id !== currentPlayerId) {
      return i.reply({
        content: `${ui.getExpressionEmoji("awkward") || ui.getEmoji("ui_cross") || "\u274C"} Tombol ini punya <@${currentPlayerId}>, yaa. Sabar sebentar!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    await i.deferUpdate();

    // Penting: cabang selesai/giliran-baru harus diperiksa lebih dulu.
    // Keduanya juga berawalan tod_chan_, jadi kalau dibiarkan jatuh ke
    // bawah, tombol Selesai akan ikut dianggap sebagai Dare.
    if (i.customId.startsWith("tod_chan_done_")) {
      const done = buildContainerV2({
        accentColorHex: ui.getColor("success") || "#2ecc71",
        title: `${ui.getEmoji("cheers") || "🎉"} Tantangan selesai!`,
        description: `Hebat banget, <@${currentPlayerId}>! Naura bangga sama kamu.\n\nMau lanjut satu ronde lagi?`,
        buttonsRow: new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`tod_chan_next_${currentPlayerId}`)
            .setLabel("Main lagi")
            .setStyle(ButtonStyle.Primary),
        ),
        footerText: ui.getFooter("naura"),
      });

      return i.editReply(done);
    }

    if (i.customId.startsWith("tod_chan_next_")) {
      const again = buildContainerV2({
        accentColorHex: ui.getColor("primary") || "#FFC0CB",
        title: `${ui.getEmoji("happy") || "🎭"} Ronde baru!`,
        description: `Giliran <@${currentPlayerId}> lagi. Mau **Truth** atau **Dare**?`,
        headerIconURL: i.user.displayAvatarURL(),
        buttonsRow: choiceRow(currentPlayerId),
        footerText: ui.getFooter("naura"),
      });

      return i.editReply(again);
    }

    if (i.customId.startsWith("tod_chan_spin_")) {
      let chosen = i.user;
      try {
        const members = await message.guild.members.fetch();
        const candidates = members.filter(
          (m) => !m.user.bot && m.user.id !== currentPlayerId,
        );
        if (candidates.size > 0) chosen = candidates.random().user;
      } catch (err) {
        logger.error("[TOD Spin Error]", err);
      }

      currentPlayerId = chosen.id;

      const spun = buildContainerV2({
        accentColorHex: ui.getColor("primary") || "#FFC0CB",
        title: `${ui.getExpressionEmoji("shocked") || "🔄"} Botolnya berhenti!`,
        description: `Waah, botolnya nunjuk <@${currentPlayerId}>!\n\nSekarang giliran kamu pilih **Truth** atau **Dare**, yaa!`,
        headerIconURL: chosen.displayAvatarURL(),
        buttonsRow: choiceRow(currentPlayerId),
        footerText: ui.getFooter("naura"),
      });

      return i.editReply(spun);
    }

    const isTruth = i.customId.startsWith("tod_chan_truth_");
    const label = isTruth ? "Truth" : "Dare";
    const labelEmoji = isTruth
      ? ui.getEmoji("ui_notes") || ui.getEmoji("naura_read") || "📝"
      : ui.getEmoji("arcade_dare") || ui.getEmoji("naura_hmph") || "😈";

    const thinking = buildContainerV2({
      accentColorHex: ui.getColor("primary") || "#FFC0CB",
      description: `${ui.getEmoji("thinking") || "⏳"} Bentar yaa, Naura lagi mikirin ${label} yang seru buat kamu...`,
      footerText: ui.getFooter("naura"),
    });

    await i.editReply(thinking);

    const prompt = isTruth
      ? "Buatkan 1 pertanyaan Truth yang memalukan, lucu, dan seru untuk dijawab di depan teman-teman. Jawab hanya teks pertanyaannya dalam Bahasa Indonesia, tanpa tambahan apa pun."
      : "Buatkan 1 tantangan Dare yang lucu, konyol, aman, dan menghibur. Jawab hanya teks tantangannya dalam Bahasa Indonesia, tanpa tambahan apa pun.";

    let challenge = null;
    try {
      challenge = await gemini.generateText(prompt);
    } catch (err) {
      logger.error("[TOD Gemini Error]", err);
    }
    if (!challenge)
      challenge = pick(isTruth ? FALLBACK_TRUTHS : FALLBACK_DARES);

    const player = await i.client.users
      .fetch(currentPlayerId)
      .catch(() => i.user);
    const card = buildContainerV2({
      accentColorHex: isTruth
        ? ui.getColor("success") || "#2ecc71"
        : ui.getColor("error") || "#e74c3c",
      authorName: `${label} untuk ${player.username}`,
      headerIconURL: player.displayAvatarURL(),
      description: `### ${labelEmoji} ${label}\n\n> **${challenge}**\n\n*Kalau sudah selesai, pencet tombol Selesai di bawah yaa!*`,
      buttonsRow: new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`tod_chan_done_${currentPlayerId}`)
          .setLabel("Selesai")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`tod_chan_next_${currentPlayerId}`)
          .setLabel("Giliran baru")
          .setStyle(ButtonStyle.Primary),
      ),
      footerText: ui.getFooter("naura"),
    });

    return i.editReply(card);
  });

  collector.on("end", () => {
    board.delete().catch(() => {});
  });

  return true;
};
