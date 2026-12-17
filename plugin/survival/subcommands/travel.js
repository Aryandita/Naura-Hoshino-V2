"use strict";

/**
 * @module travel
 * @description Subcommand /survival travel - Perpindahan lokasi dengan biaya stamina dan waktu perjalanan.
 *
 * Fitur Utama:
 * - Location selector UI
 * - Travel cost calculation
 * - Time advancement per distance
 * - Random encounter during travel
 */

const { logger } = require("../../../src/managers/logger");

const {
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} = require("discord.js");

// ============================================================================
// CONSTANTS
// ============================================================================

const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const {
  advanceTime,
  getTimeState,
} = require("../../../src/survival/helpers/survivalTime");
const {
  buildContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const currency = require("../../../src/survival/engines/currency");
const encounter = require("../../../src/survival/helpers/npcEncounter");
const roam = require("../../../src/survival/helpers/npcEncounterView");
const storyIntegration = require("../../../src/survival/helpers/storyIntegration");
const {
  VEHICLE_LABELS,
  normalizeSurvivalLocation,
  inspectPlayerProgression,
} = require("../../../src/survival/helpers/playerProgression");

const BANDIT_CHANCE = 0.15;
const BANDIT_LOSS = 50;
const COLLECTOR_MS = 120000;

const LOCATION_ALIAS = {
  village: "desa_sukamaju",
  desa: "desa_sukamaju",
  desa_sukamaju: "desa_sukamaju",
  sukamaju: "desa_sukamaju",
  desa_adisha: "desa_sukamaju",
  adisha: "desa_sukamaju",
  balai_desa: "desa_sukamaju",
  hutan_pinus: "desa_sukamaju",
  tambang_gua: "desa_sukamaju",
  jalanan: "desa_sukamaju",
  city: "kota_pratama",
  kota: "kota_pratama",
  kota_pratama: "kota_pratama",
  pratama: "kota_pratama",
  khulkhas: "desa_khulkhas",
  desa_khulkhas: "desa_khulkhas",
  dhamhai: "hutan_dha_mhai",
  hutan_dha_mhai: "hutan_dha_mhai",
  lauhthan: "desa_lauh_than",
  desa_lauh_than: "desa_lauh_than",
  tambang_raksasa: "tambang_raksasa",
  kampus_draken: "kampus_draken",
  draken: "istana_draken",
  istana_draken: "istana_draken",
  academy: "academy",
};

const LOCATION_NAMES = {
  village: "Desa Adisha",
  desa: "Desa Adisha",
  desa_sukamaju: "Desa Adisha",
  kota: "Kota Pratama",
  city: "Kota Pratama",
  kota_pratama: "Kota Pratama",
  desa_khulkhas: "Desa Khul'Khas",
  khulkhas: "Desa Khul'Khas",
  hutan_dha_mhai: "Hutan Rimba Dha Mhai",
  desa_lauh_than: "Desa Pesisir Lauh Than",
  tambang_raksasa: "Kawasan Tambang Raksasa",
  kampus_draken: "Kampus Universitas Draken",
  istana_draken: "Istana Draken",
  draken: "Istana Draken",
  academy: "Naura Academy",
  hutan: "Hutan Desa Adisha",
  tambang: "Tambang Desa Adisha",
  laut: "Pesisir Adisha",
};

const TRAVEL_DESTINATIONS = [
  {
    value: "desa_sukamaju",
    label: "Desa Adisha (Ekonomi SC)",
    description: "Warung Pak Damar, kebun, pasar tradisional & bahan awal.",
    emoji: "🏡",
  },
  {
    value: "kota_pratama",
    label: "Kota Pratama (Ekonomi PD)",
    description: "Pusat kerja bergaji PD, Butik Mbak Rini & Bank Sentral.",
    emoji: "🏙️",
  },
  {
    value: "academy",
    label: "Naura Academy (Distrik Belajar)",
    description: "Perpustakaan & ujian ijazah Prof. Habibie untuk kerja elite.",
    emoji: "🎓",
  },
  {
    value: "desa_khulkhas",
    label: "Desa Khul'Khas (Pegunungan Salju)",
    description: "Pos herbal hangat, kristal es abadi & jalur pendaki.",
    emoji: "❄️",
  },
  {
    value: "hutan_dha_mhai",
    label: "Hutan Rimba Dha Mhai (Barat Laut)",
    description: "Madu lebah raksasa, damar purba & perlengkapan rimba.",
    emoji: "🌲",
  },
  {
    value: "desa_lauh_than",
    label: "Desa Pesisir Lauh Than (Bahari)",
    description: "Pasar ikan bakar, mutiara karang & penyelaman palung.",
    emoji: "🌊",
  },
  {
    value: "tambang_raksasa",
    label: "Kawasan Tambang Raksasa (Industri SC)",
    description: "Pos pekerja tambang terbuka, peleburan & bijih langka.",
    emoji: "⛏️",
  },
  {
    value: "kampus_draken",
    label: "Kampus Universitas Draken (Ekonomi VB)",
    description: "Lab riset Hextech & koperasi penukaran Voucher Beasiswa.",
    emoji: "🏛️",
  },
  {
    value: "istana_draken",
    label: "Istana Draken (Zona Endgame)",
    description: "Istana kuno di puncak gunung untuk penjelajah berpengalaman.",
    emoji: "🏰",
  },
];

function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

function timePeriodOf(label) {
  const lower = String(label || "").toLowerCase();
  if (lower.includes("siang")) return "siang";
  if (lower.includes("sore")) return "sore";
  if (lower.includes("malam")) return "malam";
  return "pagi";
}

function findBackground(locKey, period) {
  const bg = survivalUI.getSurvivalBackground(locKey, period);
  if (bg) {
    return { full: bg.fullPath, name: bg.attachmentName };
  }
  return null;
}

// ============================================================================
// HANDLER
// ============================================================================

async function performTravel(interaction, user, survival, tujuan) {
  const normalizedNow = normalizeSurvivalLocation(
    survival.currentLocation,
  ).canonicalTravelKey;
  const normalizedTarget =
    LOCATION_ALIAS[String(tujuan || "").toLowerCase()] ||
    normalizeSurvivalLocation(tujuan).canonicalTravelKey;

  if (normalizedNow === normalizedTarget) {
    return ui.sendError(interaction, "err_sys_66", true);
  }

  const progression = inspectPlayerProgression(survival);

  if (
    normalizedTarget !== "desa_sukamaju" &&
    normalizedTarget !== "desa" &&
    !progression.canTravelOutsideVillage
  ) {
    return ui.sendError(interaction, "err_sys_67", true);
  }

  let travelTime = 2;
  let vehName = "jalan kaki";
  const rawVeh = String(survival.vehicle || "").toLowerCase();
  if (rawVeh === "bicycle") {
    travelTime = 1;
    vehName = VEHICLE_LABELS.bicycle;
  } else if (rawVeh === "motorcycle" || rawVeh.startsWith("motor_")) {
    travelTime = 0.5;
    vehName = VEHICLE_LABELS[rawVeh] || "sepeda motor";
  }

  survival.currentLocation = normalizedTarget;
  await cacheManager.updateUserSurvival(user.id, {
    currentLocation: normalizedTarget,
  });

  const questGen = require("../../../src/survival/engines/questGenerator");
  await questGen.incrementQuestProgress(user.id, "travel", 1).catch(() => {});

  const timeUpdate = await advanceTime(user.id, Math.ceil(travelTime));
  const timeState = getTimeState(timeUpdate.hour);

  // Check location-based story event
  const locationStoryEvent = await storyIntegration.checkLocationStoryEvent(
    user.id,
    normalizedTarget,
    timeUpdate.hour || 6,
  );

  // Check first visit story trigger
  const firstVisitTrigger = await storyIntegration.checkActivityStoryTrigger(
    user.id,
    "travel_new_location",
    { location: normalizedTarget },
  );

  let storyText = "";
  if (locationStoryEvent && locationStoryEvent.type === "location_event") {
    storyText = `\n\n${e("edu_word", "📖")} **${locationStoryEvent.scene.speakerName || "Story Event"}**\n${locationStoryEvent.scene.dialogText}`;
  } else if (
    firstVisitTrigger &&
    firstVisitTrigger.type === "exploration_note"
  ) {
    storyText = `\n\n${e("ai_sparkle", "✨")} ${firstVisitTrigger.message}`;
  }

  let encounterText = "";
  const npcPerksEngine = require("../../../src/survival/engines/npcPerksEngine");
  const effectiveBanditChance = await npcPerksEngine.applyPassiveBonus(
    user.id,
    "bandit_chance",
    BANDIT_CHANCE,
  );

  const profile = await cacheManager.getUserProfile(user.id);
  if (!timeUpdate.passedOut && Math.random() < effectiveBanditChance) {
    if (Math.random() < 0.5) {
      const reloadedSurvival = await cacheManager.getUserSurvival(user.id);
      if (reloadedSurvival) Object.assign(survival, reloadedSurvival);
      const lost = Math.min(
        BANDIT_LOSS,
        currency.balanceOf(currency.FRAGMENT, { survival, profile }),
      );

      if (lost > 0)
        await currency.charge(currency.FRAGMENT, { survival, profile }, lost);

      encounterText = [
        "",
        `${e("shocked", "\uD83E\uDD77")} **Ada kejadian di jalan!**`,
        `Kamu dicegat bandit di tengah perjalanan. Untung kamu lolos, tapi ${currency.format(currency.FRAGMENT, lost)} jatuh berserakan. Naura khawatir banget, hati-hati ya!`,
      ].join("\n");
    } else {
      encounterText = [
        "",
        `${e("happy", "\uD83C\uDF92")} **Ada kejadian di jalan!**`,
        'Kamu berpapasan dengan **Pak Damar**. "Psst, kalau butuh barang langka, temui aku di pojok kota malam ini," bisiknya sambil tersenyum.',
      ].join("\n");
    }
  }

  const currentHour = timeUpdate.hour || survival.inGameHour || 6;
  const crowd = encounter.npcsAt(normalizedTarget, currentHour);

  const worldMapData = require("../../../src/survival/data/worldMapData");
  const destPois = worldMapData.getPoisForRegion(normalizedTarget);
  const freshSurvival =
    (await cacheManager.getUserSurvival(user.id)) || survival;
  const arrivedProg = inspectPlayerProgression(freshSurvival, profile);

  const lines = [
    `Kamu berangkat ke **${LOCATION_NAMES[normalizedTarget] || tujuan}** dengan **${vehName}**. Hati-hati di jalan ya!`,
    "",
    `> ${e("sleepy", "\u23F1\uFE0F")} Waktu tempuh: **${travelTime} jam**`,
    `> ${timeState.emoji} Sekarang **hari ke-${timeUpdate.day}, jam ${String(timeUpdate.hour).padStart(2, "0")}:00** (${timeState.label})`,
    `> ${e("npc_group", "\uD83D\uDC65")} Ada **${crowd.length} penduduk** yang sedang berkegiatan di sekitar sini.`,
    "",
    arrivedProg.statusBannerLine,
    `${e("info", "ℹ️")} *${arrivedProg.nextMilestoneHint}*`,
  ];

  if (destPois && destPois.length > 0) {
    lines.push(
      "",
      `${ui.getEmoji("ui_location")} **Gedung & Fasilitas di Wilayah Tujuan:**`,
      ...destPois.slice(0, 4).map((p) => `• ${p.emoji} **${p.name}**`),
    );
  }

  if (encounterText) lines.push(encounterText);
  if (storyText) lines.push(storyText);

  if (timeUpdate.passedOut) {
    lines.push(
      "",
      `${e("cry", "\uD83D\uDE91")} **Kamu pingsan di jalan!**`,
      `Kamu kelelahan atau melanggar jam malam, lalu dilarikan ke **${timeUpdate.clinic}** dan dipulangkan ke desa. Biaya medisnya ${currency.format(currency.FRAGMENT, timeUpdate.penalty)}. Naura sedih lihat kamu begini, tolong jaga kesehatanmu.`,
    );
  }

  const background = findBackground(
    normalizedTarget === "academy" ? "kota" : normalizedTarget,
    timePeriodOf(timeState.label),
  );

  const files = [];
  let bannerAttachmentName;

  if (background) {
    bannerAttachmentName = background.name;
    files.push(
      new AttachmentBuilder(background.full, { name: background.name }),
    );
  }

  const buttonsRow = [];

  if (crowd.length > 0 && !timeUpdate.passedOut) {
    buttonsRow.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("travel_roam")
          .setLabel("Jalan-jalan keliling")
          .setEmoji(e("run", "\uD83C\uDFC3"))
          .setStyle(ButtonStyle.Success),
      ),
    );
  }

  buttonsRow.push(
    survivalUI.buildSurvivalActionRow("town", user.id, {
      survival: freshSurvival,
      profile,
    }),
  );

  const buildTravelPayload = (rows) =>
    buildContainerV2({
      accentColorHex: survivalUI.getColor("moss"),
      authorName: "Naura Travel",
      title: `${e("cheers", "\uD83D\uDDFA\uFE0F")} Kamu sudah sampai!`,
      iconURL: user.displayAvatarURL(),
      expression: timeUpdate.passedOut ? "error" : "success",
      description: lines.join("\n"),
      bannerAttachmentName,
      files,
      buttonsRow: rows,
      footerText: ui.getFooter("survival"),
    });

  const payload = buildTravelPayload(buttonsRow);
  const response = await interaction.editReply(payload);

  if (crowd.length === 0 || timeUpdate.passedOut) return response;
  if (
    !response ||
    typeof response.createMessageComponentCollector !== "function"
  )
    return response;

  const collector = response.createMessageComponentCollector({
    filter: (i) => i.user.id === user.id && i.customId === "travel_roam",
    time: COLLECTOR_MS,
    max: 1,
  });

  collector.on("collect", async (i) => {
    await i.deferUpdate().catch(() => {});

    const disabledRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("travel_roam_done")
        .setLabel("Sedang berkeliling...")
        .setEmoji(e("run", "\uD83C\uDFC3"))
        .setStyle(ButtonStyle.Success)
        .setDisabled(true),
    );

    const disabledRows = [
      disabledRow,
      survivalUI.buildSurvivalActionRow("town", user.id, {
        survival: freshSurvival,
        profile,
      }),
    ];

    await interaction
      .editReply(buildTravelPayload(disabledRows))
      .catch(() => {});

    try {
      await roam.runRoam({
        interaction,
        location: normalizedTarget,
        hour: currentHour,
        luck: survival.luck || 1,
      });
    } catch (error) {
      logger.error(
        "[travel:execute] Alur gameplay gagal: " + (error?.message || error),
        error,
      );
    }
  });

  return response;
}

module.exports = {
  /**
   * Handler utama untuk command /survival travel
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const tujuan = interaction.options?.getString?.("lokasi") || null;
    const survival = await cacheManager.getUserSurvival(user.id);

    if (survival.currentLocation === "prison") {
      return ui.sendError(
        interaction,
        `${e("hmph", "\u26D3\uFE0F")} Kamu masih di penjara, jadi belum bisa ke mana-mana. Naura tunggu sampai kamu bebas, ya.`,
        true,
      );
    }

    if (tujuan) {
      return performTravel(interaction, user, survival, tujuan);
    }

    const profile = await cacheManager.getUserProfile(user.id);
    const prog = inspectPlayerProgression(survival, profile);

    const reqLines = [
      `• **Hunian Tetap:** ${prog.hasProperty ? `✅ ${prog.propertyLabel}` : "❌ Belum punya -> Beli **Pondok Bambu (1.500 SC)** di `/survival market`"}`,
      `• **Kendaraan:** ${prog.hasVehicle ? `✅ ${prog.vehicleLabel}` : "❌ Belum punya -> Beli **Sepeda Onthel (2.000 SC)** di `/survival market`"}`,
    ];

    const mapLines = [
      prog.statusBannerLine,
      "",
      "**Status Izin Perjalanan Antar Wilayah:**",
      ...reqLines,
      "",
      `${e("info", "ℹ️")} *${prog.nextMilestoneHint}*`,
    ];

    const rows = [];
    if (prog.canTravelOutsideVillage) {
      const choices = TRAVEL_DESTINATIONS.filter(
        (d) => d.value !== prog.canonicalTravelKey,
      );
      rows.push(
        new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId("travel_select_dest")
            .setPlaceholder("Pilih wilayah tujuan perjalanan...")
            .addOptions(choices.slice(0, 25)),
        ),
      );
      rows.push(
        survivalUI.buildSurvivalActionRow("town", user.id, {
          exclude: ["travel"],
          survival,
          profile,
        }),
      );
    } else {
      rows.push(
        survivalUI.buildSurvivalActionRow("economy", user.id, {
          exclude: ["travel"],
          survival,
          profile,
        }),
      );
    }

    const mapPayload = buildContainerV2({
      accentColorHex: survivalUI.getColor(
        prog.canTravelOutsideVillage ? "moss" : "amber",
      ),
      authorName: "Naura Travel • Peta & Status Perjalanan",
      title: `${e("edu_map", "\uD83D\uDDFA\uFE0F")} Peta Wilayah Nusantara Adisha`,
      iconURL: user.displayAvatarURL(),
      expression: prog.canTravelOutsideVillage ? "Happy" : "Thinking",
      description: mapLines.join("\n"),
      buttonsRow: rows,
      footerText: ui.getFooter("survival"),
    });

    const response = await interaction.editReply(mapPayload);
    if (
      !prog.canTravelOutsideVillage ||
      !response ||
      typeof response.createMessageComponentCollector !== "function"
    ) {
      return response;
    }

    const collector = response.createMessageComponentCollector({
      filter: (i) =>
        i.user.id === user.id && i.customId === "travel_select_dest",
      time: COLLECTOR_MS,
      max: 1,
    });

    collector.on("collect", async (i) => {
      await i.deferUpdate().catch(() => {});
      const chosenDest = i.values?.[0];
      if (!chosenDest) return;
      const freshSurvival =
        (await cacheManager.getUserSurvival(user.id)) || survival;
      return performTravel(i, user, freshSurvival, chosenDest);
    });

    return response;
  },
};
