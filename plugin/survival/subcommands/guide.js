"use strict";

/**
 * @module guide
 * @description Subcommand /survival guide - Panduan interaktif Naura Wilds dengan select menu navigasi bab.
 *
 * Fitur Utama:
 * - 5 bab panduan lengkap (Intro, Gathering, Economy, Combat, Lifestyle)
 * - Select menu dropdown untuk navigasi antar bab
 * - Collector 120 detik untuk interaksi select menu
 * - UI Components V2 dengan accent color moss
 */

const { ActionRowBuilder, StringSelectMenuBuilder } = require("discord.js");

const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const ui = require("../../../src/config/ui");

// ============================================================================
// CONSTANTS
// ============================================================================

const COLLECTOR_TIMEOUT_MS = 120000;
const SELECT_MENU_ID = "guide_chapter_select";

const CHAPTERS = {
  intro: {
    label: "Panduan Awal & Tri-Vital",
    emoji: ui.parseEmoji(ui.getEmoji("ui_glow_star")),
    description: "Dasar kelangsungan hidup, indikator vital, dan perjalanan",
    content: [
      `### ${ui.getEmoji("ui_glow_star")} Bab 1: Memulai Petualangan di Naura Wilds`,
      "Selamat datang di dunia petualangan **Naura Wilds**! Berikut dasar-dasar yang perlu kamu ketahui:",
      "",
      "**1. Indikator Tri-Vital (Kondisi Fisik):**",
      "• **Health (Darah):** Nyawa karaktermu. Jangan biarkan habis akibat serangan monster atau kelaparan ekstrem!",
      "• **Hunger (Lapar):** Berkurang saat kamu beraktivitas. Pulihkan dengan `/survival consume` memakan makanan seperti apel, ikan bakar, atau hidangan kafe.",
      "• **Stamina (Energi):** Digunakan saat menebang pohon, menambang, memancing, atau menjelajah dungeon. Pulihkan dengan tidur di kasur via `/survival rest`.",
      "",
      "**2. Perpindahan Wilayah (Traveling):**",
      "• Gunakan `/survival travel <lokasi>` untuk berpindah antara: `Desa`, `Hutan`, `Tambang`, `Laut`, `Kota`, `Kampus`, dan `Taman`.",
      "• Berbagai aktivitas hanya dapat dilakukan di wilayah tertentu (contoh: Memancing di Laut, Bank di Kota).",
    ].join("\n"),
  },
  gather: {
    label: "Pengumpulan & Perakitan Alat",
    emoji: ui.parseEmoji(ui.getEmoji("mc_pickaxe") || "⛏️"),
    description: "Menebang, menambang, memancing, dan merakit perlengkapan",
    content: [
      `### ${ui.getEmoji("mc_pickaxe") || "⛏️"} Bab 2: Pengumpulan Sumber Daya & Crafting`,
      "",
      "**1. Ekstraksi Bahan Alam:**",
      "• **/survival gather chop:** Menebang pohon di Hutan untuk mendapatkan berbagai jenis kayu.",
      "• **/survival gather mine:** Menambang batu, bijih tembaga, titanium, dan kristal kosmik di Tambang.",
      "• **/survival gather fish:** Memancing di Laut dangkal atau Samudra dalam untuk koleksi Vivarium.",
      "• **/survival gather collect:** Mencari herba liar, bahan pangan, dan serat alami.",
      "",
      "**2. Meja Perakitan (Crafting Workshop):**",
      "• Gunakan `/survival craft` untuk mengolah bahan mentah menjadi kapak, beliung, pancingan, pedang, dan armor bertingkat.",
      "• Semakin tinggi Tier perlengkapanmu, semakin cepat kamu mengumpulkan bahan langka!",
      "• Perhatikan durabilitas alat! Perbaiki peralatanmu di bengkel sebelum rusak parah.",
    ].join("\n"),
  },
  economy: {
    label: "Sistem Moneter & Dompet",
    emoji: ui.parseEmoji(ui.getEmoji("rpg_moneybag")),
    description:
      "3 mata uang survival (SC, PD, VB), kurs dinamis, & Undian Astral",
    content: [
      `### ${ui.getEmoji("rpg_moneybag")} Bab 3: Tiga Mata Uang Ekonomi Survival & Kurs Bank`,
      "",
      "**1. Tiga Mata Uang Utama Perdagangan Survival:**",
      "• **Sukamaju Koin (SC):** Mata uang **Desa Adisha & Wilayah Alam** (Pasar Desa, Warung, Kumpul Bahan, Bibit, Pondok & Sepeda Pemula).",
      "• **Pratama Dollar (PD):** Mata uang **Kota Pratama** (Gaji Kerja Kota `/survival work`, Butik Mbak Rini, Properti Kota, Tabungan & Investasi Bank).",
      "• **Voucher Beasiswa (VB):** Mata uang **Prestasi & Koperasi Draken** (Event, Kampus Draken, Quest, dan Kios Keliling Gaston).",
      "• *(Pelengkap khusus: **Berlian Adisha (BA)** untuk eksplorasi endgame & **Medali Permainan (MP)** untuk Arcade.)*",
      "• Cek saldo, subsidi pemula, dan informasi **Astral Lottery** lewat `/survival wallet`.",
      "",
      "**2. Kebijakan One-Way Bridge di Central Bank:**",
      "• Kamu dapat menukarkan hasil panen dan jarahan alam (SC) ke mata uang kota (PD) di `/survival bank` atau `/survival town`.",
      "• Penukaran PD ke SC dikunci demi menjaga keseimbangan tantangan survival di desa & alam liar.",
      "",
      "**3. Sistem Daur Ulang Komunitas 100%:**",
      "• Setiap biaya perbaikan dan administrasi bank dialirkan kembali ke Server Treasury untuk membangun fasilitas sektor wilayah, mendanai subsidi harian petualang pemula (Lv 1 - 10), dan jackpot mingguan **Astral Lottery**!",
      "• Cek saldo dan kuota undianmu kapan saja melalui `/survival wallet`.",
    ].join("\n"),
  },
  combat: {
    label: "Dungeon & Celestial Abyss Raid",
    emoji: ui.parseEmoji(ui.getEmoji("arcade_duel") || "⚔️"),
    description: "Pertarungan monster, dungeon prosedural, dan drop pool",
    content: [
      `### ${ui.getEmoji("arcade_duel") || "⚔️"} Bab 4: Pertempuran, Dungeon, & Celestial Abyss`,
      "",
      "**1. Ekspedisi Dungeon Standar:**",
      "• Masuk ke dungeon melalui `/survival dungeon` untuk menguji kekuatan tempurmu melawan monster gua.",
      "• Dapatkan bahan craft langka, relik permata, dan XP musiman.",
      "",
      "**2. Co-Op The Neo-Abyss Celestial Raid:**",
      "• Jelajahi dungeon raid prosedural bertingkat bersama rekan servermu via `/survival activity abyss`.",
      "• Pilih rute ruangan: Pertarungan, Ruang Harta, Istirahat, atau Event Misterius.",
      "• Kalahkan bos lantai untuk mengklaim drop pool legendaris!",
      "",
      "**3. World Boss Raid:**",
      "• Ikuti penaklukan World Boss raksasa secara berkala untuk memperebutkan papan peringkat kerusakan (*Damage Leaderboard*) all-time.",
    ].join("\n"),
  },
  lifestyle: {
    label: "Kehidupan, Rumah & Klan",
    emoji: ui.parseEmoji(ui.getEmoji("life_habitat")),
    description: "Hidroponik greenhouse, kafe maid, klan, dan territory war",
    content: [
      `### ${ui.getEmoji("life_habitat")} Bab 5: Gaya Hidup, Sosial, & Aliansi Klan`,
      "",
      "**1. Cyber-Agronomy Greenhouse:**",
      "• Kelola lahan hidroponik di `/survival farm` untuk menanam benih kosmik dan memanen bahan makanan kafe.",
      "",
      "**2. Hewan Peliharaan (Pet Companion):**",
      "• Jinakkan hewan liar dan rawat di `/survival pet` agar dapat membantumu mencari barang dalam ekspedisi idle.",
      "",
      "**3. Sistem Klan & Perang Wilayah:**",
      "• Bentuk atau bergabung dengan klan via `/clan`.",
      "• Taklukkan 5 sektor strategis di Territory War untuk mendapatkan pendapatan pajak wilayah dan buff pasif seluruh anggota klan!",
    ].join("\n"),
  },
};

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival guide
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId(SELECT_MENU_ID)
      .setPlaceholder("📖 Pilih Bab Panduan yang ingin dipelajari...")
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
      title: `${ui.getEmoji("edu_word") || "📖"} Panduan Lengkap Naura Wilds RPG`,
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
          title: `${ui.getEmoji("edu_word") || "📖"} Panduan Naura Wilds: ${chapter.label}`,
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
