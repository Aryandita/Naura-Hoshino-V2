"use strict";

/**
 * @module guide
 * @description Subcommand /survival profile guide - Panduan interaktif Naura Wilds selaras kodebase terkini.
 */

const { ActionRowBuilder, StringSelectMenuBuilder } = require("discord.js");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const ui = require("../../../src/config/ui");

const COLLECTOR_TIMEOUT_MS = 120000;
const SELECT_MENU_ID = "guide_chapter_select";

function e(key, fallback) {
  return ui.getEmoji(key) || fallback || "";
}

const CHAPTERS = {
  intro: {
    label: "Panduan Awal & 7 Wilayah Adisha",
    emoji: ui.parseEmoji(e("ui_glow_star", "⭐")),
    description:
      "Indikator vital, konsumsi massal, dan peta 7 wilayah Benua Adisha",
    content: [
      `### ${e("ui_glow_star", "⭐")} Bab 1: Memulai Petualangan di Naura Wilds`,
      "Selamat datang di dunia **Benua Adisha**! Berikut dasar yang perlu kamu ketahui:",
      "",
      "**1. Indikator Vital (Kondisi Fisik):**",
      `• ${e("health", "❤️")} **HP (Darah):** Nyawa karaktermu. Jangan sampai habis saat melawan monster dungeon.`,
      `• ${e("hunger", "🍖")} **Lapar** & ${e("thirst", "💧")} **Haus:** Pulihkan lewat \`/survival life consume\` (katalog berhalaman dengan deskripsi utuh & pakai massal \`1 3\`).`,
      `• ${e("stamina", "⚡")} **Stamina (Energi):** Pulihkan lewat \`/survival life rest\` atau minuman hangat Kedai Kopitiam Adisha.`,
      "",
      "**2. Perjalanan Antar 7 Wilayah Benua Adisha:**",
      "• Gunakan `/rpg travel` untuk berpindah antara:",
      "  `Desa Sukamaju` • `Kota Pratama` • `Desa Khul'Khas` • `Hutan Dha Mhai` • `Desa Lauh Than` • `Tambang Raksasa` • `Kampus Universitas Draken`.",
    ].join("\n"),
  },
  gather: {
    label: "Pengumpulan & Perakitan Alat",
    emoji: ui.parseEmoji(e("mc_pickaxe", "⛏️")),
    description: "Menebang, menambang, memancing, jelajah, dan crafting",
    content: [
      `### ${e("mc_pickaxe", "⛏️")} Bab 2: Pengumpulan Sumber Daya & Perakitan`,
      "",
      "**1. Ekstraksi Bahan Alam:**",
      "• `/survival gather collect` : Cari herba liar, bahan pangan, dan serat alami.",
      "• `/survival gather chop` : Tebang pohon untuk bahan kayu bangunan & alat.",
      "• `/survival gather mine` : Tambang bijih tembaga, besi, perak, dan kristal.",
      "• `/survival gather fish` : Pancing ikan segar atau buka Vivarium.",
      "• `/survival roam` : Jelajahi toko sekitar & lokasi kerja di wilayahmu.",
      "",
      "**2. Bengkel Perakitan & Tempa:**",
      "• `/survival life craft` : Rakit kapak, beliung, joran, senjata, dan armor bertingkat.",
      "• `/survival life enchant` : Sematkan permata ke peralatan untuk bonus stat.",
    ].join("\n"),
  },
  economy: {
    label: "5 Mata Uang, Toko & Bursa P2P",
    emoji: ui.parseEmoji(e("rpg_moneybag", "💰")),
    description:
      "SC, PD, VB, BA, MP, toko katalog, lelang & transfer P2P, daily 30 hari",
    content: [
      `### ${e("rpg_moneybag", "💰")} Bab 3: Lima Mata Uang Resmi & Perdagangan`,
      "",
      "**1. Lima Mata Uang Resmi:**",
      `• ${e("sc", "🪙")} **Sukamaju Koin (SC):** Desa Sukamaju & seluruh wilayah alam (Pasar, Warung, Kedai Kopitiam).`,
      `• ${e("pd", "💵")} **Pratama Dollar (PD):** Kota Pratama (Gaji Kerja \`/survival economy work\`, Butik Kota, Properti, Bank Sentral, Kosmetik).`,
      `• ${e("vb", "🎟️")} **Voucher Beasiswa (VB):** Kampus Universitas Draken, Kios Gaston, milestone harian Kedai, & pencapaian.`,
      `• ${e("berlian_adisha", "💎")} **Berlian Adisha (BA):** Mata uang langka endgame (Daily Hari ke-30, story endgame, & Gacha **Mahkota Berlian Adisha**).`,
      `• ${e("medali_permainan", "🏅")} **Medali Permainan (MP):** Khusus Arcade (\`/arcade hub\` & tukar hadiah di \`/arcade shop\`).`,
      "",
      "**2. Toko, Pasar & Bursa Antar-Pemain:**",
      "• `/survival economy shop` & `/survival economy market` : Katalog berhalaman 6 item/halaman, ketik nomor/jumlah (`2 5`), beli & jual massal anti-arbitrase.",
      "• `/survival economy auction` : **Bursa Lelang & Transfer SC P2P** (tab *Bursa Aktif*, *Pasang Lelang*, *Klaim & Lelangku*, dan *Transfer SC P2P*).",
      "• `/survival economy bank` & `/survival economy wallet` : Tabungan, deposito, kurs satu arah SC ke PD, dan subsidi pemula.",
      "• `/daily` : **Kalender Login 30 Hari** berhadiah SC, PD, VB, MP, BA, dan item nyata.",
    ].join("\n"),
  },
  combat: {
    label: "Dungeon, Abyss & World Boss",
    emoji: ui.parseEmoji(e("arcade_duel", "⚔️")),
    description: "Ekspedisi tempur, raid co-op, dan strategi boss",
    content: [
      `### ${e("arcade_duel", "⚔️")} Bab 4: Pertempuran, Dungeon & World Boss`,
      "",
      "**1. Ekspedisi Tempur (`/rpg combat`):**",
      "• `/rpg combat dungeon|abyss|raid|arena|duel|siege` : Dungeon standar, Celestial Abyss co-op, Coliseum PvP, dan perang klan.",
      "• `/rpg custom-dungeon` : Jelajahi dungeon komunitas.",
      "• `/survival raidplan` : Rencanakan komposisi party sebelum menghadapi boss.",
      "",
      "**2. Persiapan Buff Sebelum Raid:**",
      "• Kunjungi `/survival life cafe` dan nikmati **Nasi Bakar Pendekar Adisha** (+25 Raid Damage) atau **Kopi Susu Gula Aren** (+10% peluang kunci dungeon)!",
    ].join("\n"),
  },
  lifestyle: {
    label: "Kedai Kopitiam, Kebun & Klan",
    emoji: ui.parseEmoji(e("life_cafe", "☕")),
    description: "Kedai & Kopitiam Adisha, kebun, peliharaan, rumah, dan klan",
    content: [
      `### ${e("life_cafe", "☕")} Bab 5: Kedai Kopitiam, Kehidupan & Klan`,
      "",
      "**1. Kedai & Kopitiam Adisha (`/survival life cafe`):**",
      "• Masak 6 hidangan Nusantara (`Kopi Susu Gula Aren`, `Soto Mie Rempah Pratama`, `Es Dawet Beri Rimba`, `Nasi Bakar Pendekar Adisha`, `Es Campur Madu Khul'Khas`, `Wedang Jahe Kristal Tambang`).",
      "• **Menu Favorit Harian** memberi bonus `1.5x SC & 2x REP`, dan **3 sajian/hari** menghadiahkan **`+1 VB`**!",
      "• **Kunjungi Kedai Lain** untuk membeli hidangan pemain lain dan mengaktifkan **buff nyata** (XP Profesi, Bonus SC, Raid Damage, Kunci Dungeon, Pet XP, atau +50 Stamina Instan).",
      "• Buka 3 tema interior (`Pendopo Kayu Sukamaju` Lv.1, `Kopitiam Klasik Pratama` Lv.3, `Serambi Teh Pegunungan` Lv.5).",
      "",
      "**2. Kehidupan, Progres & Klan:**",
      "• `/survival life farm` : Kelola kebun & tanam benih.",
      "• `/survival life pet` : Rawat hewan peliharaan & kirim ekspedisi.",
      "• `/survival life house|date|family|town` : Dekorasi rumah, relasi NPC, keluarga, dan alun-alun kota.",
      "• `/survival profile achievements|story|gallery` : Pantau 32 pencapaian, cerita utama, dan galeri.",
      "• `/clan` : Bergabung dengan klan untuk bonus XP/koin dan perang wilayah.",
    ].join("\n"),
  },
};

module.exports = {
  /**
   * Handler utama untuk command /survival profile guide
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId(SELECT_MENU_ID)
      .setPlaceholder("Pilih Bab Panduan yang ingin dipelajari...")
      .addOptions(
        Object.entries(CHAPTERS).map(([key, ch]) => ({
          label: ch.label,
          description: ch.description,
          value: key,
          emoji: ch.emoji,
        })),
      );

    const row = new ActionRowBuilder().addComponents(selectMenu);

    const payload = buildContainerV2({
      accentColorHex: survivalUI.getColor("moss"),
      authorName: "Naura Hoshino \u2022 Survival Academy",
      title: `${e("edu_word", "📖")} Panduan Lengkap Naura Wilds RPG`,
      iconURL: user.displayAvatarURL(),
      description: CHAPTERS.intro.content,
      buttonsRow: row,
      footerText:
        "Pilih menu dropdown di atas untuk membaca bab panduan lainnya.",
    });

    const reply = await interaction.editReply(payload);
    if (!reply) return;

    const collector = reply.createMessageComponentCollector({
      filter: (i) => i.user.id === user.id,
      time: COLLECTOR_TIMEOUT_MS,
    });

    collector.on("collect", async (i) => {
      if (i.customId === SELECT_MENU_ID) {
        const selectedKey = i.values[0];
        const chapter = CHAPTERS[selectedKey] || CHAPTERS.intro;

        const updatedPayload = buildContainerV2({
          accentColorHex: survivalUI.getColor("moss"),
          authorName: "Naura Hoshino \u2022 Survival Academy",
          title: `${e("edu_word", "📖")} Panduan Naura Wilds: ${chapter.label}`,
          iconURL: user.displayAvatarURL(),
          description: chapter.content,
          buttonsRow: row,
          footerText:
            "Pilih menu dropdown di atas untuk membaca bab panduan lainnya.",
        });

        await i.update(updatedPayload);
      }
    });
  },
};
