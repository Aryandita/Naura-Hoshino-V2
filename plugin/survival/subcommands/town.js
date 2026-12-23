"use strict";

/**
 * @module town
 * @description Subcommand /survival town - Hub desa Sukamaju dengan akses ke fasilitas NPC dan bangunan.
 *
 * Fitur Utama:
 * - Building directory (kafe, bank, klinik, dll)
 * - NPC interaction shortcuts
 * - Town map visualization
 * - Facility status display
 */

// ============================================================================
// CONSTANTS
// ============================================================================

const path = require("path");
const fs = require("fs");
const {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require("discord.js");
const {
  buildContainerV2,
  disableContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const ui = require("../../../src/config/ui");
const cacheManager = require("../../../src/managers/cacheManager");
const currency = require("../../../src/survival/engines/currency");
const worldMapData = require("../../../src/survival/data/worldMapData");
const poiEngine = require("../../../src/survival/engines/poiEngine");
const townEngine = require("../../../src/survival/engines/townEngine");
const {
  inspectPlayerProgression,
} = require("../../../src/survival/helpers/playerProgression");
const {
  DIFFICULTY_ORDER,
  DIFFICULTY_CONFIGS,
  canChangeDifficulty,
} = require("../../../src/survival/helpers/difficultyHelper");
const {
  formatResetCountdown,
} = require("../../../src/survival/helpers/survivalVitals");

const COLLECTOR_MS = 90000;

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival town
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const survival = await cacheManager.getUserSurvival(user.id);
    const profile = await cacheManager.getUserProfile(user.id);

    const now = new Date();
    const inGameHour = (now.getUTCHours() * 2) % 24;

    const locKey = survival.currentLocation || "desa_sukamaju";
    const region =
      worldMapData.getRegion(locKey) || worldMapData.REGIONS.desa_sukamaju;

    const activePois = poiEngine.getActivePois(region.id, inGameHour);
    const townState = townEngine.getTownSquareState(inGameHour);
    const merchant = await townEngine
      .getWanderingMerchant()
      .catch(() => ({ isPresent: false, items: [] }));

    let selectedPoiId = null;

    // Resolusi latar belakang dinamis berdasarkan wilayah dan waktu
    const files = [];
    let topBannerAttachmentName;
    const period = townState.period || "siang";
    const bgPrefix = region.id.includes("kota") ? "kota" : "desa";
    const bgPath = path.join(
      process.cwd(),
      "assets",
      "survival",
      "background",
      `${bgPrefix}_${period}.jpeg`,
    );
    if (fs.existsSync(bgPath)) {
      topBannerAttachmentName = "town_bg.jpeg";
      files.push(
        new AttachmentBuilder(bgPath, { name: topBannerAttachmentName }),
      );
    }

    const buildPayload = (extraSnippet = "") => {
      const prog = inspectPlayerProgression(survival, profile);
      const descLines = [
        `> *"${region.description}"*`,
        "",
        prog.statusBannerLine,
        `${ui.getEmoji("ui_alarm")} **Waktu Wilayah:** Jam ${String(inGameHour).padStart(2, "0")}:00 (${townState.period.toUpperCase()})`,
        `${ui.getEmoji("rpg_moneybag")} **Mata Uang Utama:** **${region.primaryCurrency}**`,
        `${ui.getEmoji("ui_info")} *${prog.nextMilestoneHint}*`,
      ];

      if (region.id === "kota_pratama") {
        descLines.push(
          `${ui.getEmoji("eco_bank") || "🏦"} **Layanan Bank Pratama:** Kamu dapat menukarkan Sukamaju Koin (SC) ke Pratama Dollar (PD) di sini!`,
        );
      }

      if (merchant.isPresent) {
        descLines.push(
          "",
          `🧳 **Pedagang Pengembara Hadir:** *"${merchant.merchantName}"* (${merchant.merchantTitle}) sedang menggelar lapak relik langka!`,
        );
      }

      descLines.push(
        "",
        `${ui.getEmoji("ui_location")} **Gedung & Titik Kunjungan (POIs) di Wilayah Ini:**`,
        ...activePois.map((p) => {
          const statusTag = p.isOpen
            ? `${ui.getEmoji("tier_uncommon")} Buka`
            : `${ui.getEmoji("tier_red_dot")} Tutup`;
          const npcNames =
            p.residents.map((r) => r.name).join(", ") || "Penjaga Otomatis";
          return `• **${p.emoji} ${p.name}** [${statusTag}]\n  > Pengelola: *${npcNames}*`;
        }),
      );

      if (extraSnippet) {
        descLines.push("", extraSnippet);
      }

      // 1. Select menu untuk mengunjungi POI
      const poiOptions = activePois.slice(0, 25).map((p) => ({
        label: p.name.substring(0, 100),
        description:
          `${p.isOpen ? "Buka" : "Tutup"} - Pengelola: ${p.residents.map((r) => r.name).join(", ") || "Umum"}`.substring(
            0,
            100,
          ),
        value: p.id,
        emoji: ui.parseEmoji(p.emoji || ui.getEmoji("ui_location") || "📍"),
      }));

      // 2. Select menu sapa penduduk
      const npcList = [];
      for (const p of activePois) {
        for (const r of p.residents) {
          if (!npcList.some((n) => n.id === r.id)) {
            npcList.push({ ...r, poiName: p.name });
          }
        }
      }

      const npcOptions = npcList.slice(0, 25).map((n) => ({
        label: `Sapa ${n.name}`,
        description: `${n.title} di ${n.poiName}`.substring(0, 100),
        value: n.id,
        emoji: ui.parseEmoji(ui.getEmoji("npc_greet") || "👋"),
      }));

      const rows = [];
      if (poiOptions.length > 0) {
        rows.push(
          new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId("town_select_poi")
              .setPlaceholder(
                "Pilih gedung / titik kunjungan untuk diinspeksi...",
              )
              .addOptions(poiOptions),
          ),
        );
      }

      if (npcOptions.length > 0) {
        rows.push(
          new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId("town_greet_npc")
              .setPlaceholder("Pilih penduduk setempat untuk disapa...")
              .addOptions(npcOptions),
          ),
        );
      }

      const actionRowButtons = [];
      if (region.id === "kota_pratama") {
        actionRowButtons.push(
          new ButtonBuilder()
            .setCustomId("town_exchange_sc")
            .setLabel("Tukar SC -> PD (Bank Pratama)")
            .setEmoji(ui.parseEmoji(ui.getEmoji("eco_bank") || "🏦"))
            .setStyle(ButtonStyle.Success),
        );
      }
      actionRowButtons.push(
        new ButtonBuilder()
          .setCustomId("town_difficulty_menu")
          .setLabel("Mode Kesulitan")
          .setEmoji(
            ui.parseEmoji(
              ui.getEmoji(
                DIFFICULTY_CONFIGS[survival?.rpg_state?.difficulty || "Normal"]
                  ?.emojiKey || "diff_normal",
              ),
            ) || { name: "⚙️" },
          )
          .setStyle(ButtonStyle.Secondary),
      );
      rows.push(new ActionRowBuilder().addComponents(actionRowButtons));

      rows.push(
        survivalUI.buildSurvivalActionRow("town", user.id, {
          exclude: ["town"],
          survival,
          profile,
        }),
      );

      return buildContainerV2({
        accentColorHex:
          survivalUI.getColor(region.themeColor) ||
          survivalUI.getColor("emerald"),
        authorName: `Naura Wilds - ${region.name}`,
        title: `${ui.getEmoji("edu_map") || "🗺️"} ${region.title}`,
        topBannerAttachmentName,
        files,
        description: descLines.join("\n"),
        buttonsRow: rows,
        footerText: ui.getFooter("survival"),
      });
    };

    let currentPayload = buildPayload();
    const reply = await interaction.editReply(currentPayload);
    if (!reply) return;

    const collector = reply.createMessageComponentCollector({
      filter: (i) => i.user.id === user.id,
      time: COLLECTOR_MS,
    });

    collector.on("collect", async (i) => {
      if (i.customId === "town_select_poi") {
        await i.deferUpdate().catch(() => {});
        selectedPoiId = i.values[0];
        const detail = await poiEngine.getPoiDetail(
          selectedPoiId,
          inGameHour,
          user.id,
        );

        if (!detail) {
          const payload = buildPayload(
            `${ui.getEmoji("mod_warn") || "⚠️"} Tempat yang kamu tuju sedang tidak dapat diakses.`,
          );
          return i.editReply(payload).catch(() => {});
        }

        const residentLines = detail.residents.map((r) => {
          const discountInfo =
            r.discountPercent > 0
              ? ` (Diskon Relasi: ${r.discountPercent}%)`
              : "";
          return `• **${r.name}** [${r.relationshipTitle} - ${r.affection} RP]${discountInfo}\n  > *"${r.personality}"*`;
        });

        const snippet = [
          `🏢 **Kamu sedang berada di:** **${detail.name}** [${detail.statusLabel}]`,
          `> *"${detail.atmosphere}"*`,
          "",
          `${ui.getEmoji("npc_group")} **Penghuni / Pengelola yang Ditemui:**`,
          residentLines.length > 0
            ? residentLines.join("\n")
            : "• Tidak ada pengelola tetap di lokasi ini.",
          "",
          `🛠️ **Fasilitas Tersedia:** ${detail.facilities.join(", ")}`,
        ].join("\n");

        currentPayload = buildPayload(snippet);
        await i.editReply(currentPayload).catch(() => {});
      } else if (i.customId === "town_greet_npc") {
        await i.deferUpdate().catch(() => {});
        const selectedNpcId = i.values[0];
        const result = await townEngine.talkToTownNpc(
          selectedNpcId,
          user.id,
          inGameHour,
        );

        const targetNpc = activePois
          .flatMap((p) => p.residents)
          .find((n) => n.id === selectedNpcId);
        const npcName = targetNpc ? targetNpc.name : "Penduduk";

        const talkSnippet = [
          `${ui.getEmoji("npc_talk")} **${npcName}:** "${result.reply}"`,
          result.affinityText ? result.affinityText : "",
          result.bonusText ? result.bonusText : "",
        ]
          .filter(Boolean)
          .join("\n");

        currentPayload = buildPayload(talkSnippet);
        await i.editReply(currentPayload).catch(() => {});
      } else if (
        i.customId === "town_exchange_sc" ||
        i.customId === "town_exchange_nsf"
      ) {
        await i.deferUpdate().catch(() => {});
        const quote = await currency.getDynamicRateAndFee(1100);
        const minNeeded = Math.ceil(quote.rate / (1 - quote.feePercent));
        const amountToExchange = Math.max(1000, minNeeded);
        const currentSc = currency.balanceOf(currency.FRAGMENT, {
          survival,
          profile,
        });
        if (currentSc < amountToExchange) {
          const errPayload = buildPayload(
            `${ui.getEmoji("mod_warn") || "⚠️"} **Bank Pratama:** Saldo Sukamaju Koin (SC) milikmu kurang (${currentSc.toLocaleString("id-ID")} / butuh ${amountToExchange.toLocaleString("id-ID")} SC).`,
          );
          return i.editReply(errPayload).catch(() => {});
        }

        const result = await currency.exchange(
          { survival, profile },
          currency.FRAGMENT,
          currency.COIN,
          amountToExchange,
        );
        if (!result.ok) {
          let errReason = "Gagal memproses penukaran kurs di Bank Pratama.";
          if (result.reason === "insufficient") {
            errReason = `Saldo Sukamaju Koin (SC) milikmu kurang (${result.balance.toLocaleString("id-ID")} / butuh ${result.needed.toLocaleString("id-ID")} SC).`;
          } else if (result.reason === "below_minimum") {
            errReason = `Jumlah penukaran di bawah batas minimum (minimal ${result.minimum.toLocaleString("id-ID")} SC untuk 1 PD).`;
          }
          const errPayload = buildPayload(
            `${ui.getEmoji("mod_warn") || "⚠️"} **Bank Pratama:** ${errReason}`,
          );
          return i.editReply(errPayload).catch(() => {});
        }

        const successSnippet = `${ui.getEmoji("eco_bank") || "🏦"} **Transaksi Sukses:** Kamu menukarkan **${result.spent.toLocaleString("id-ID")} SC** menjadi **${result.received.toLocaleString("id-ID")} Pratama Dollar (PD)** di Bank Sentral Pratama!\n*(Biaya Spread: ${result.feeNsf.toLocaleString("id-ID")} SC dialirkan ke Server Treasury & Kas Kota)*`;
        currentPayload = buildPayload(successSnippet);
        await i.editReply(currentPayload).catch(() => {});
      } else if (i.customId === "town_difficulty_menu") {
        await i.deferUpdate().catch(() => {});
        const currentDiff = survival?.rpg_state?.difficulty || "Normal";
        const diffMenu = new StringSelectMenuBuilder()
          .setCustomId("town_set_difficulty")
          .setPlaceholder("Pilih mode kesulitan baru di Balai Desa...")
          .addOptions(
            DIFFICULTY_ORDER.map((diffKey) => {
              const cfg = DIFFICULTY_CONFIGS[diffKey];
              return {
                label: `${cfg.label}${diffKey === currentDiff ? " (Aktif)" : ""}`,
                value: diffKey,
                description: cfg.description.substring(0, 100),
                emoji: ui.parseEmoji(ui.getEmoji(cfg.emojiKey)) || undefined,
              };
            }),
          );
        const backBtn = new ButtonBuilder()
          .setCustomId("town_back_main")
          .setLabel("Kembali ke Kota")
          .setEmoji(ui.parseEmoji(ui.getEmoji("nav_prev")) || { name: "◀️" })
          .setStyle(ButtonStyle.Secondary);

        const diffLines = [
          `Mode aktif saat ini: ${ui.getEmoji(DIFFICULTY_CONFIGS[currentDiff]?.emojiKey || "diff_normal")} **${currentDiff}**`,
          "",
          ...DIFFICULTY_ORDER.map((diffKey) => {
            const cfg = DIFFICULTY_CONFIGS[diffKey];
            return `• ${ui.getEmoji(cfg.emojiKey)} **${cfg.label}**: ${cfg.description}`;
          }),
          "",
          "-# *Pindah Mudah <-> Normal bebas kapan saja. Masuk/keluar Sulit atau Ekstrim memiliki cooldown 24 jam.*",
        ];

        currentPayload = buildContainerV2({
          accentColorHex: survivalUI.getColor("emerald"),
          authorName: "Balai Desa - Pengaturan Mode Kesulitan",
          title: `${ui.getEmoji("ui_gear") || "⚙️"} Pilih Tingkat Tantangan`,
          description: diffLines.join("\n"),
          selectMenu: new ActionRowBuilder().addComponents(diffMenu),
          buttonsRow: [new ActionRowBuilder().addComponents(backBtn)],
          footerText: ui.getFooter("survival"),
        });
        await i.editReply(currentPayload).catch(() => {});
      } else if (i.customId === "town_set_difficulty") {
        await i.deferUpdate().catch(() => {});
        const targetDiff = i.values[0];
        if (survival.currentLocation === "prison") {
          currentPayload = buildPayload(
            `${ui.getEmoji("mod_warn") || "⚠️"} Kamu tidak dapat mengganti mode kesulitan saat berada di penjara.`,
          );
          return i.editReply(currentPayload).catch(() => {});
        }
        const check = canChangeDifficulty(survival.rpg_state, targetDiff);
        if (!check.ok) {
          let msg = "Mode kesulitan tidak valid.";
          if (check.reason === "same") {
            msg = `Kamu sudah berada di mode **${targetDiff}**.`;
          } else if (check.reason === "cooldown") {
            msg = `Pergantian mode melibatkan **Sulit/Ekstrim** sedang cooldown. Coba lagi dalam **${formatResetCountdown(check.remainingMs)}**.`;
          }
          currentPayload = buildPayload(
            `${ui.getEmoji("mod_warn") || "⚠️"} **Balai Desa:** ${msg}`,
          );
          return i.editReply(currentPayload).catch(() => {});
        }

        const nowIso = new Date().toISOString();
        const mutRes = await cacheManager.mutateUserSurvivalJson(
          user.id,
          "rpg_state",
          (raw) => {
            const state = raw && typeof raw === "object" ? { ...raw } : {};
            const liveCheck = canChangeDifficulty(state, targetDiff);
            if (!liveCheck.ok) return null;
            state.difficulty = targetDiff;
            if (liveCheck.requiresCooldown) {
              state.last_difficulty_change_at = nowIso;
            }
            return state;
          },
        );
        if (!mutRes.ok) {
          currentPayload = buildPayload(
            `${ui.getEmoji("mod_warn") || "⚠️"} **Balai Desa:** Gagal menyimpan perubahan mode kesulitan. Coba sebentar lagi.`,
          );
          return i.editReply(currentPayload).catch(() => {});
        }
        survival.rpg_state = mutRes.value;
        const cfg = DIFFICULTY_CONFIGS[targetDiff];
        currentPayload = buildPayload(
          `${ui.getEmoji(cfg.emojiKey)} **Balai Desa:** Mode kesulitan berhasil diubah menjadi **${cfg.label}**! *${cfg.description}*`,
        );
        await i.editReply(currentPayload).catch(() => {});
      } else if (i.customId === "town_back_main") {
        await i.deferUpdate().catch(() => {});
        currentPayload = buildPayload();
        await i.editReply(currentPayload).catch(() => {});
      }
    });

    collector.on("end", async (collected, reason) => {
      if (reason === "navigated") return;
      if (currentPayload) {
        await interaction
          .editReply(disableContainerV2(currentPayload))
          .catch(() => {});
      }
    });
  },
};
