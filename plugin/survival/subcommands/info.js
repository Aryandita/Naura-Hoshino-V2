"use strict";

/**
 * @module info
 * @description Subcommand /survival info - Kartu profil petualangan lengkap dengan statistik, gear, dan visual canvas.
 *
 * Fitur Utama:
 * - Profil komprehensif: vitals, stat RPG, level, XP, lokasi, cuaca
 * - Canvas profile image generation (fallback ke background statis)
 * - Gear check (kapak, beliung, pancingan, senjata, zirah)
 * - Pet companion display dan bonus stat
 * - Marriage/spouse info dari UserNPC
 * - Achievement title badge (active title + beat_extreme)
 * - Skill tree path synergy display
 * - World Pulse weather flavor text
 * - Balance display (SC, PD, VB, BA, MP)
 * - Perk/berkah aktif listing
 * - Friendship buff dari NPC
 * - Main quest objective tracking
 * - Rescue alert jika pemain baru diselamatkan
 * - Adaptive density view (newbie vs veteran)
 * - Energy reset countdown tracker
 * - Quick action buttons (Ransel, Toko, Kumpul, Farm, Dungeon, Skill Tree)
 */

// Kartu profil petualangan. Perhitungannya ada di plugin/survival/infoStats.js,
// berkas ini fokus pada cara Naura menceritakan keadaan pemain.

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const { logger } = require("../../../src/managers/logger");
const UserPet = require("../../../src/models/UserPet");
const UserNPC = require("../../../src/models/UserNPC");
const UserAchievement = require("../../../src/models/UserAchievement");
const achievementsPool = require("../../../src/survival/data/achievementsData");
const ui = require("../../../src/config/ui");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const skillTree = require("../../../src/survival/engines/skillTreeEngine");
const cacheManager = require("../../../src/managers/cacheManager");
const { buildStats } = require("../../../src/survival/helpers/infoStats");
const {
  extractStoryEndgameSummary,
} = require("../../../src/survival/helpers/storyEndgameMechanics");
const storyEngine = require("../../../src/survival/engines/storyEngine");

// ============================================================================
// CONSTANTS
// ============================================================================

const IMAGE_NAME = "naura-survival.png";

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Mengambil emoji dari config atau fallback ke unicode
 * @param {string} name - Nama emoji di config
 * @param {string} fallback - Unicode emoji fallback
 * @returns {string} Emoji string
 */

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival info
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    if (!interaction.deferred && !interaction.replied) {
      if (typeof interaction.deferUpdate === "function") {
        await interaction.deferUpdate().catch(() => {});
      } else if (typeof interaction.deferReply === "function") {
        await interaction.deferReply().catch(() => {});
      }
    }

    const user = interaction.user;

    try {
      const [profile, survival, activePets, marriedNPCs, [userAch]] =
        await Promise.all([
          cacheManager.getUserProfile(user.id),
          cacheManager.getUserSurvival(user.id),
          UserPet.findAll({ where: { userId: user.id, isActive: true } }),
          UserNPC.findAll({ where: { userId: user.id, relationshipLevel: 4 } }),
          UserAchievement.findOrCreate({ where: { userId: user.id } }),
        ]);

      const survivalVitals = require("../../../src/survival/helpers/survivalVitals");
      const energyResetInfo = await survivalVitals.checkAndApplyEnergyReset(
        user.id,
        survival,
        { silent: true },
      );

      const stats = await buildStats({
        userId: user.id,
        profile,
        survival,
        activePets,
      });

      const userName = ui.ux.resolveUserName(interaction);
      const adaptive = ui.ux.buildAdaptiveDensityView({
        level: stats.level || 1,
        isVeteran: stats.rebirthCount > 0 || (stats.level || 1) > 5,
        user: interaction,
        lang: "id",
      });

      const partnerName =
        stats.spouseInfo?.spouseName ||
        (marriedNPCs.length > 0 ? marriedNPCs[0].npcId : null);
      const partnerDisplay = partnerName
        ? `${e("wedding_ring")} **${partnerName}** : Naura ikut senang lihat kalian bahagia!`
        : "Masih sendiri, dan itu sama sekali tidak apa-apa~";

      // --- Gelar dan pencapaian ---
      let titleBadge = "";
      if (stats.rpgState.beat_extreme) {
        titleBadge += `\n${e("naura_impressed")} **Gelar Khusus:** Penyintas Terkuat & Tercerdas`;
      }
      if (userAch && userAch.activeTitle) {
        const active = achievementsPool.find(
          (a) => a.id === userAch.activeTitle,
        );
        if (active) {
          titleBadge +=
            `\n${e("achievement_badge")} **Gelar Aktif:** ${active.emoji || ""} ${active.title}`.replace(
              "  ",
              " ",
            );
        }
      }

      // --- Combat Path Synergy ---
      const synergy = skillTree.getPathSynergy(survival);
      let synergyLine = "";
      if (synergy.hasSynergy) {
        synergyLine = `\n${e("sparkle", "\u2728")} **Path Synergy Aktif:** ${synergy.label}\n> *${synergy.bonusDescription}*`;
      }

      // --- Perlengkapan ---
      const gear = stats.gear;
      const gearLines = [
        `${e("tools")} **Perlengkapanmu:**`,
        `> ${e("axe")} Kapak: ${gear.axe ? "siap dipakai" : "belum ada, masih tangan kosong"}`,
        `> ${e("pickaxe")} Beliung: ${gear.pickaxe ? "siap dipakai" : "belum ada, masih tangan kosong"}`,
        `> ${e("fishing_rod")} Pancingan: ${gear.rod ? "siap dipakai" : "belum ada"}`,
        `> ${e("sword")} Senjata: ${gear.sword || gear.bow ? "sudah ada, hati-hati ya" : "belum ada"}`,
        gear.armorCount > 0
          ? `> ${e("shield")} Zirah: **${gear.armorCount}** keping terpasang (${gear.armorNames.slice(0, 3).join(", ")})`
          : `> ${e("shield")} Zirah: belum ada, Naura khawatir kamu kenapa-kenapa`,
      ].join("\n");

      const vehicleLine = `${e("vehicle")} **Kendaraan:** ${survival.vehicle && survival.vehicle !== "none" ? survival.vehicle : "masih jalan kaki, semangat ya!"}`;

      let questLine = stats.mainObjective
        ? `${e("quest", "🎯")} **Objektif Utama:** Arc ${stats.mainObjective.arc}: ${stats.mainObjective.arcName} - Bab ${stats.mainObjective.chapter}: *${stats.mainObjective.title}*\n> Target: ${stats.mainObjective.challengeLabel} (Buka \`/survival story\`)`
        : `${e("quest")} **Petunjuk Naura:** ${stats.isRegistered ? "Belum ada quest baru, santai dulu sebentar." : "Daftar dulu ke Pak Kades lewat `/survival start` ya!"}`;
      if (
        stats.isRegistered &&
        !stats.mainObjective &&
        !gear.axe &&
        !gear.pickaxe
      ) {
        questLine = `${e("quest")} **Petunjuk Naura:** Kumpulkan bahan dengan tangan kosong lewat \`/survival collect\`, lalu tempa alat pertamamu!`;
      }

      const sickLine = stats.isSick
        ? `\n${e("sick")} **Kamu sedang sakit!** Naura antar ke klinik, ya? Jangan dipaksa kerja dulu.`
        : "";

      const timeLine = `${stats.timeState.emoji} **Hari ke-${survival.inGameDay || 1}** \u2022 pukul ${(survival.inGameHour || 6).toString().padStart(2, "0")}:00 (${stats.timeState.label}) \u2022 cuaca ${stats.weather.emoji} **${stats.weather.name}**${sickLine}`;

      const worldPulseEngine = require("../../../src/survival/engines/worldPulseEngine");
      const pulseInfo = worldPulseEngine.getWorldPulse({
        regionId: survival.currentLocation || "desa_sukamaju",
        action: "info",
      });
      const worldWeatherLine = `> ${pulseInfo.pulseHeader}\n> *${pulseInfo.flavorText}*`;

      const balanceLines = stats.balances
        .map(
          (b) =>
            `> ${b.emoji} **${b.name}:** **${b.amount.toLocaleString("id-ID")}**`,
        )
        .join("\n");

      const perkNames = Object.keys(stats.perks || {});
      const perkLine =
        perkNames.length > 0
          ? `> ${e("sparkle")} Berkah aktif: **${perkNames.length}** (${perkNames.slice(0, 4).join(", ")})`
          : `> ${e("sparkle")} Belum ada berkah khusus. Kumpulkan Voucher Beasiswa (VB) dulu, yuk!`;

      const storyProgress = await storyEngine
        .getUserStoryProgress(user.id)
        .catch(() => null);
      const endgame = extractStoryEndgameSummary({
        progress: storyProgress,
        survival,
      });
      const endgameLine =
        endgame.adishaDiamonds > 0 ||
        endgame.licensesOwned > 0 ||
        endgame.pekanPasarContributions > 0
          ? `\n> ${e("berlian_adisha", "💎")} **Endgame:** \`${endgame.adishaDiamonds} BA\` \u2022 Lisensi \`${endgame.licensesOwned}/${endgame.licensesTotal}\` \u2022 Pasar Raya \`${endgame.pekanPasarContributions}\` kontribusi`
          : "";

      const {
        formatActiveCafeBuffLine,
      } = require("../../../src/survival/helpers/cafeBuffHelper");
      const activeCafeBuff = formatActiveCafeBuffLine(survival);
      const cafeBuffLine = activeCafeBuff
        ? `\n> ${e("life_cafe", "☕")} **Buff Kedai Aktif:** ${activeCafeBuff}`
        : "";

      const friendshipLines =
        stats.friendshipBuffs && stats.friendshipBuffs.length > 0
          ? `\n${ui.getEmoji("ui_heart")} **Buff Persahabatan Penduduk:**\n` +
            stats.friendshipBuffs
              .slice(0, 3)
              .map(
                (b) =>
                  `> ${b.emoji} **${b.npcName}** (${b.levelTitle}): *${b.perkDesc}*`,
              )
              .join("\n")
          : "";

      let files = [];
      let bannerAttachmentName;
      try {
        const canvasWorkerPool = require("../../../src/canvas/canvasWorkerPool");
        const botAvatar = interaction.client.user.displayAvatarURL({
          extension: "png",
          size: 128,
        });
        const plain = (value) =>
          typeof value?.get === "function" ? value.get({ plain: true }) : value;
        const buffer = await canvasWorkerPool.execute("renderSurvivalProfile", {
          user: {
            id: user.id,
            displayName: user.displayName || user.username,
            username: user.username,
            avatarURL: user.displayAvatarURL({ extension: "png", size: 256 }),
          },
          profile: plain(profile),
          survival: plain(survival),
          extras: {
            activePets: activePets.map(plain),
            marriedNPCs: marriedNPCs.map(plain),
            botAvatar,
            gear: stats.gear,
            isRegistered: stats.isRegistered,
            locationName: stats.locationName,
            mainObjective: stats.mainObjective,
            spouseName: partnerName,
          },
        });
        if (buffer) {
          files = [new AttachmentBuilder(buffer, { name: IMAGE_NAME })];
          bannerAttachmentName = IMAGE_NAME;
        }
      } catch (canvasError) {
        logger.warn("[SURVIVAL INFO CANVAS]", canvasError.message);
      }

      if (!bannerAttachmentName) {
        const bgInfo = survivalUI.getSurvivalBackground(
          survival?.currentLocation || "desa",
          survival?.inGameHour || 12,
        );
        if (bgInfo) {
          files = [bgInfo.attachment];
          bannerAttachmentName = bgInfo.attachmentName;
        }
      }

      const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`info_cta_inventory:${user.id}`)
          .setLabel("Ransel")
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_backpack")))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`info_cta_shop:${user.id}`)
          .setLabel("Toko")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cart")))
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`info_cta_gather:${user.id}`)
          .setLabel("Kumpul Bahan")
          .setEmoji(
            ui.parseEmoji(
              ui.getEmoji("rpg_basket") || ui.getEmoji("mc_pickaxe"),
            ) || { name: "🧺" },
          )
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`info_cta_farm:${user.id}`)
          .setLabel("Bertani")
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_plant")))
          .setStyle(ButtonStyle.Secondary),
      );

      const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`info_cta_dungeon:${user.id}`)
          .setLabel("Dungeon")
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_dagger")))
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId(`info_cta_skill:${user.id}`)
          .setLabel("Skill Tree")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ai_vip_fast")))
          .setStyle(ButtonStyle.Secondary),
      );

      const buttonsRow = [
        row1,
        row2,
        survivalUI.buildSurvivalActionRow("town", user.id, {
          exclude: ["info", "collect", "shop"],
          survival,
          profile,
        }),
      ];

      const rescueAlert = stats.rescueResult?.rescued
        ? `\n🚑 **Pertolongan Medis Darurat:**\n> Warga desa menemukanmu pingsan karena kelelahan ekstrim dan membawamu ke Klinik Desa! Kondisimu telah distabilkan, segera makan dan istirahat ya!\n`
        : "";

      const payload = buildContainerV2({
        accentColorHex: survivalUI.getColor("emerald"),
        authorName: `Catatan Petualangan ${userName} \u2022 ${stats.rebirthCount}x Rebirth`,
        title: `${e("help_survival")} Profil Petualangan: ${userName} [${adaptive.modeBadge}]`,
        iconURL: user.displayAvatarURL(),
        expression: "Cheers",
        description: [
          `*${adaptive.focusTip}*`,
          rescueAlert,
          survivalUI.buildSurvivalHUD(survival, { customMaxHp: stats.maxHp }),
          `-# ${e("stamina")} Reset stamina: \`${energyResetInfo.formattedCountdown}\``,
          "",
          `${e("clock")} **Waktu di dunia Naura:**`,
          timeLine,
          worldWeatherLine,
          "",
          `${e("lokasi")} **Kamu sedang di:** ${stats.locationName} \u2022 ${e("property")} **Tempat tinggal:** ${stats.propertyName}`,
          `${stats.difficultyEmoji} **Mode ${stats.difficulty}**${titleBadge}${synergyLine}`,
          "",
          gearLines,
          "",
          vehicleLine,
          questLine,
        ].join("\n"),
        fields: [
          {
            name: `${e("wallet")} Dompet & Kupon`,
            value: `${balanceLines}\n${perkLine}${endgameLine}`,
          },
          {
            name: `${e("experience")} Progres Level (Lv. ${stats.level})`,
            value: `> **XP:** ${stats.xp} / ${stats.reqXP}\n> ${stats.xpBar}`,
          },
          {
            name: `${e("stats")} Statistik RPG (batas ${stats.maxStat})`,
            value: [
              `> ${e("strength")} STR: **${survival.strength || 1}** (+${stats.pet.bonusStrength}) : kekuatan serangan & crafting`,
              `> ${e("agility")} AGI: **${survival.agility || 1}** : peluang menghindar & diskon perjalanan`,
              `> ${e("intelligence")} INT: **${survival.intelligence || 1}** : bonus gaji & pengalaman belajar`,
              `> ${e("luck")} LUK: **${survival.luck || 1}** (+${stats.pet.bonusLuck}) : peluang jarahan langka & panen`,
            ].join("\n"),
          },
          {
            name: `${e("favorite")} Orang-orang di sekitarmu`,
            value: `> **Teman berbulu:** ${stats.pet.display}\n> **Pasangan:** ${partnerDisplay}${friendshipLines}${cafeBuffLine}`,
          },
        ],
        buttonsRow,
        bannerAttachmentName,
        files,
        footerText: ui.getFooter("survival"),
      });

      return await interaction.editReply(payload);
    } catch (error) {
      logger.error("[SURVIVAL INFO ERROR]", error);
      const errPayload = buildErrorContainerV2({
        title: `${e("naura_cry")} Naura gagal membuka catatanmu`,
        description:
          "Maaf ya, ada yang tersangkut waktu Naura menyusun profilmu. Coba lagi sebentar lagi, Naura tunggu!",
        footerText: ui.getFooter("survival"),
      });
      return interaction.editReply(errPayload);
    }
  },
};
