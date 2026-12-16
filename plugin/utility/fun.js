"use strict";

const {
  SlashCommandBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require("discord.js");
const { buildInteractiveHubPayload } = require("../../src/utils/hubMenuHelper");
const ui = require("../../src/config/ui");

module.exports = {
  category: "fun",
  data: new SlashCommandBuilder()
    .setName("fun")
    .setDescription(
      "🎉 Buka Hub Hiburan interaktif Naura: omikuji, bola ajaib, dadu, meme, ship, dan tod",
    ),

  async execute(interaction) {
    const funBanner = ui.getBanner("arcade");
    const files = funBanner
      ? [new AttachmentBuilder(funBanner, { name: "banner_fun.jpeg" })]
      : [];
    const payload = buildInteractiveHubPayload({
      title: `${ui.getEmoji("ui_party")} Naura Fun and Casual Hub`,
      authorName: "Naura Entertainment Hub",
      description: [
        `Hai hai! Selamat datang di **Pusat Hiburan Naura**! ${ui.getEmoji("ai_sparkle") || "✨"}`,
        "Lagi bosan atau butuh hiburan santai? Coba ramal harimu dengan Omikuji, tanyakan sesuatu pada bola ajaib, atau lempar dadu hoki!",
        "",
        `${ui.getEmoji("ui_idea")} *Pilih salah satu tombol cepat di bawah atau buka menu dropdown untuk melihat semua permainan seru.*`,
      ].join("\n"),
      accentColorHex: "#F59E0B",
      bannerAttachmentName: funBanner ? "banner_fun.jpeg" : undefined,
      files,
      footerCategory: "utility",
      quickButtons: [
        {
          id: "fortune",
          label: "Omikuji Hoki",
          emoji: ui.parseEmoji(ui.getEmoji("life_sakura") || "🌸"),
          style: ButtonStyle.Success,
        },
        {
          id: "8ball",
          label: "Bola Ajaib",
          emoji: ui.parseEmoji(ui.getEmoji("arcade_8ball") || "🎱"),
          style: ButtonStyle.Primary,
        },
        {
          id: "dice",
          label: "Lempar Dadu",
          emoji: ui.parseEmoji(ui.getEmoji("arcade_dice") || "🎲"),
          style: ButtonStyle.Secondary,
        },
      ],
      selectOptions: [
        {
          value: "fortune",
          label: "Ramalan Omikuji",
          emoji: ui.parseEmoji(ui.getEmoji("life_sakura") || "🌸"),
          description: "Cek keberuntungan harian dan buff berkah RPG",
        },
        {
          value: "8ball",
          label: "Magic 8-Ball",
          emoji: ui.parseEmoji(ui.getEmoji("arcade_8ball") || "🎱"),
          description: "Tanyakan apa saja pada bola ajaib Naura",
        },
        {
          value: "dice",
          label: "Lempar Dadu",
          emoji: ui.parseEmoji(ui.getEmoji("arcade_dice") || "🎲"),
          description: "Lempar dadu keberuntungan 6 sisi",
        },
        {
          value: "coin",
          label: "Lempar Koin",
          emoji: ui.parseEmoji(ui.getEmoji("eco_cash") || "🪙"),
          description: "Tentukan pilihan dengan lemparan koin (Heads / Tails)",
        },
        {
          value: "meme",
          label: "Meme Acak",
          emoji: ui.parseEmoji(ui.getEmoji("ui_meme") || "😂"),
          description: "Ambil meme kocak dari internet untuk menghibur harimu",
        },
        {
          value: "quote",
          label: "Kutipan Bijak",
          emoji: ui.parseEmoji(ui.getEmoji("edu_word") || "📖"),
          description: "Kata mutiara dan inspirasi penuh makna",
        },
        {
          value: "ship",
          label: "Kalkulator Cinta",
          emoji: ui.parseEmoji(ui.getEmoji("ui_heart_arrow") || "💘"),
          description: "Ukur persentase kecocokanmu dengan seseorang",
        },
        {
          value: "tod",
          label: "Truth or Dare",
          emoji: ui.parseEmoji(ui.getEmoji("ui_mask") || "🎭"),
          description: "Tantangan jujur atau berani seru bersama teman",
        },
      ],
      category: "fun",
      userId: interaction.user.id,
      lang: interaction.localeLang,
    });

    return interaction.reply(payload);
  },
};
