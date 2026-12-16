"use strict";

const {
  SlashCommandBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require("discord.js");
const { buildInteractiveHubPayload } = require("../../src/utils/hubMenuHelper");
const ui = require("../../src/config/ui");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("tool")
    .setDescription(
      "🛠️ Buka Kotak Perkakas Praktis Naura: kalkulator, QR, password, warna dan pemendek URL",
    ),

  async execute(interaction) {
    const toolBanner = ui.getBanner("utility");
    const files = toolBanner
      ? [new AttachmentBuilder(toolBanner, { name: "banner_tool.jpeg" })]
      : [];
    const payload = buildInteractiveHubPayload({
      title: `${ui.getEmoji("rpg_tools") || "🛠️"} Naura Utility and Tools Suite`,
      authorName: "Naura Perkakas Harian",
      description: [
        `Selamat datang di **Kotak Perkakas Naura**! ${ui.getEmoji("ui_wrench") || "🔧"}`,
        "Gunakan berbagai alat bantu praktis untuk kebutuhan harianmu di Discord, mulai dari berhitung cepat, membuat QR code, sampai memendekkan tautan.",
        "",
        `${ui.getEmoji("ui_idea")} *Klik tombol pintas atau pilih utilitas dari menu dropdown di bawah.*`,
      ].join("\n"),
      accentColorHex: "#00CED1",
      bannerAttachmentName: toolBanner ? "banner_tool.jpeg" : undefined,
      files,
      footerCategory: "utility",
      quickButtons: [
        {
          id: "calc",
          label: "Kalkulator",
          emoji: ui.parseEmoji(ui.getEmoji("ui_calculator") || "🧮"),
          style: ButtonStyle.Primary,
        },
        {
          id: "qr",
          label: "Buat QR",
          emoji: ui.parseEmoji(ui.getEmoji("ui_qr") || "📱"),
          style: ButtonStyle.Success,
        },
        {
          id: "password",
          label: "Acak Password",
          emoji: ui.parseEmoji(ui.getEmoji("ui_password") || "🔐"),
          style: ButtonStyle.Secondary,
        },
      ],
      selectOptions: [
        {
          value: "calc",
          label: "Kalkulator Interaktif",
          emoji: ui.parseEmoji(ui.getEmoji("ui_calculator") || "🧮"),
          description: "Buka kalkulator tombol Discord untuk berhitung cepat",
        },
        {
          value: "qr",
          label: "Generator Kode QR",
          emoji: ui.parseEmoji(ui.getEmoji("ui_qr") || "📱"),
          description: "Ubah teks atau tautan web menjadi gambar kode QR",
        },
        {
          value: "password",
          label: "Generator Password",
          emoji: ui.parseEmoji(ui.getEmoji("ui_password") || "🔐"),
          description: "Hasilkan kombinasi kata sandi acak yang kuat & aman",
        },
        {
          value: "color",
          label: "Inspektur Warna Hex",
          emoji: ui.parseEmoji(ui.getEmoji("ui_palette") || "🎨"),
          description: "Lihat visual preview dan info kode warna HEX",
        },
        {
          value: "shorten",
          label: "Pemendek Tautan URL",
          emoji: ui.parseEmoji(ui.getEmoji("ui_link") || "🔗"),
          description: "Ringkas tautan web yang panjang menjadi URL pendek",
        },
        {
          value: "download",
          label: "Pengunduh Media",
          emoji: ui.parseEmoji(ui.getEmoji("ui_inbox") || "📥"),
          description: "Unduh konten video dan foto dari platform sosial",
        },
      ],
      category: "tool",
      userId: interaction.user.id,
      lang: interaction.localeLang,
    });

    return interaction.reply(payload);
  },
};
