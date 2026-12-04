"use strict";

/**
 * @module family
 * @description Subcommand /survival family - Sistem pernikahan dan keluarga dengan NPC companion.
 *
 * Fitur Utama:
 * - Marriage proposal ke NPC (friendship level 4)
 * - Spouse benefits dan buff pasif
 * - Family home decoration
 */

const { MessageFlags } = require("discord.js");
// ============================================================================
// CONSTANTS
// ============================================================================

const familyEngine = require("../../../src/survival/engines/familyEngine");
const {
  buildContainerV2,
  buildErrorContainerV2,
  buildSuccessContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const ui = require("../../../src/config/ui");

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  name: "family",
  description: "👨‍👩‍👧 Interaksi Pengasuhan Keluarga & Magang Bakat Anak",

  /**
   * Handler utama untuk command /survival family
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const action = interaction.options.getString("aksi") || "status";
    const user = interaction.user;

    const child = await familyEngine.getChild(user.id);
    if (!child) {
      const payload = buildErrorContainerV2({
        title: "Belum Memiliki Anak",
        description: [
          "Kamu belum memiliki anak dalam perjalanan hidupmu di Naura Wilds.",
          "",
          "> **Syarat Memulai Keluarga:**",
          "> 1. Menikah dengan salah satu wanita romansa resmi (`/survival date`).",
          "> 2. Tingkatkan keharmonisan rumah tangga hingga memicu event kelahiran anak (*Parenthood Event*).",
        ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 1. STATUS ANAK
    if (action === "status") {
      const hungerBar = survivalUI.buildVitalsBar({
        current: child.hunger,
        target: 100,
        length: 10,
        showPercentage: true,
      });
      const happyBar = survivalUI.buildVitalsBar({
        current: child.happiness,
        target: 100,
        length: 10,
        showPercentage: true,
      });

      const stageLabels = {
        Toddler: "🍼 Balita (Toddler)",
        Kid: `${ui.getEmoji("rpg_backpack")} Anak Sekolah (Kid)`,
        Apprentice: `${ui.getEmoji("ui_star")} Murid Magang Berbakat (Apprentice)`,
      };

      const payload = buildContainerV2({
        accentColorHex: "#F472B6",
        authorName: "NAURA WILDS FAMILY SYSTEM",
        title: `👨‍👩‍👧 Profil Buah Hati: ${child.name}`,
        description: [
          `Buah cinta pernikahan bahagiamu bersama **${child.motherName}**.\n`,
          `🌱 **Fase Pertumbuhan:** \`${stageLabels[child.stage] || child.stage}\``,
          `${ui.getEmoji("ui_star")} **Level Tumbuh Kembang:** \`Level ${child.level} / 10\` (\`${child.xp} / ${child.nextLevelXp} XP\`)`,
          "",
          `🍗 **Kenyang:** \`${hungerBar.bar}\``,
          `${ui.getEmoji("ui_heart")} **Kebahagiaan:** \`${happyBar.bar}\``,
          "",
          child.level >= 8
            ? `${ui.getEmoji("ai_sparkle") || `${ui.getEmoji("ai_sparkle") || "✨"}`} *Anakmu sudah cukup dewasa dan siap membantu mata pencaharian keluarga! Gunakan \`/survival family aksi:apprentice\` untuk mengklaim bantuan harian.*`
            : `${ui.getEmoji("edu_word") || "📖"} *Rawat dan bimbing anakmu dengan \`/survival family aksi:feed\` dan \`/survival family aksi:teach\` agar cepat tumbuh dewasa.*`,
        ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 2. MEMBERI MAKAN (FEED)
    if (action === "feed") {
      const feedRes = await familyEngine.feedChild(user.id);
      if (!feedRes.ok) {
        const payload = buildErrorContainerV2({
          title: "Gagal Menyuapi Anak",
          description: "Terjadi kendala saat menyuapi buah hati.",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const desc = [
        `Kamu menyiapkan sarapan hangat penuh cinta untuk **${child.name}**.`,
        `Si kecil tersenyum ceria dan menyantap makanannya sampai habis!`,
        "",
        `🍗 **Kenyang:** \`+30%\` (Sekarang: \`${feedRes.child.hunger}%\`)`,
        `${ui.getEmoji("ui_heart")} **Kebahagiaan:** \`+15%\` (Sekarang: \`${feedRes.child.happiness}%\`)`,
        `${ui.getEmoji("ui_star")} **EXP Tumbuh Kembang:** \`+25 XP\``,
      ];

      if (feedRes.leveledUp) {
        desc.push(
          "",
          `${ui.getEmoji("ui_party")} **Selamat! ${child.name} naik ke Level ${feedRes.child.level} (${feedRes.child.stage})!**`,
        );
      }

      const payload = buildSuccessContainerV2({
        title: `Momen Hangat Bersama ${child.name}`,
        description: desc.join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 3. BIMBINGAN BELAJAR (TEACH)
    if (action === "teach") {
      const teachRes = await familyEngine.teachChild(user.id);
      if (!teachRes.ok) {
        const payload = buildErrorContainerV2({
          title: "Gagal Membimbing Belajar",
          description: "Terjadi kendala saat membimbing buah hati.",
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const desc = [
        `Kamu meluangkan waktu duduk bersama **${child.name}**, membacakan buku dongeng dan mengajarinya keterampilan dasar.`,
        `Matanya berbinar penuh rasa ingin tahu terhadap dunia petualangan!`,
        "",
        `${ui.getEmoji("ui_heart")} **Kebahagiaan:** \`+10%\` (Sekarang: \`${teachRes.child.happiness}%\`)`,
        `${ui.getEmoji("ui_star")} **EXP Tumbuh Kembang:** \`+40 XP\``,
      ];

      if (teachRes.leveledUp) {
        desc.push(
          "",
          `${ui.getEmoji("ui_party")} **Selamat! ${child.name} naik ke Level ${teachRes.child.level} (${teachRes.child.stage})!**`,
        );
      }

      const payload = buildSuccessContainerV2({
        title: `Pelajaran Penuh Kasih Bersama ${child.name}`,
        description: desc.join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    // 4. BANTUAN MAGANG (APPRENTICE PERK)
    if (action === "apprentice") {
      const perkRes = await familyEngine.claimApprenticePerk(user.id);
      if (!perkRes.ok) {
        const payload = buildErrorContainerV2({
          title: "Belum Memenuhi Syarat Magang",
          description: [
            `**${child.name}** saat ini masih berada di \`Level ${child.level}\` (${child.stage}).`,
            "",
            "> Buah hatimu baru bisa membantu mata pencaharian keluarga setelah mencapai **Level 8 (Apprentice)**.",
            "> Terus bimbing belajarnya setiap hari!",
          ].join("\n"),
          footerText: ui.getFooter("survival"),
        });
        return interaction.reply({
          ...payload,
          flags: MessageFlags.IsComponentsV2,
        });
      }

      const payload = buildSuccessContainerV2({
        title: `Bantuan Magang: ${perkRes.perkName}`,
        description: [
          `**${child.name}** dengan bangga menyerahkan hasil kerja magangnya hari ini sesuai keahlian sang ibu (${child.motherName}):`,
          "",
          `${ui.getEmoji("ui_gift")} **Hasil Magang:** **${perkRes.rewardDesc}**`,
          `${ui.getEmoji("rpg_moneybag")} Saldo Sukamaju Koin (SC) dan Voucher Beasiswamu (VB) telah bertambah secara otomatis!`,
        ].join("\n"),
        footerText: ui.getFooter("survival"),
      });

      return interaction.reply({
        ...payload,
        flags: MessageFlags.IsComponentsV2,
      });
    }

    return interaction.reply({
      content: "Aksi tidak dikenal.",
      flags: MessageFlags.Ephemeral,
    });
  },
};
