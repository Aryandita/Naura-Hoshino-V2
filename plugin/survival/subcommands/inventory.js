// Lokasi: plugin/survival/subcommands/inventory.js
// Subcommand /survival profile inventory (dan shortcut /survival inventory)
// Menampilkan Ransel Petualang dengan render Canvas adaptif dan detail item

"use strict";

/**
 * @module inventory
 * @description Subcommand /survival inventory - Ransel pemain dengan sorting, filtering, dan item management.
 *
 * Fitur Utama:
 * - Item list pagination
 * - Sort by type/name/amount
 * - Filter by category
 * - Item detail view
 * - Quick use/discard buttons
 */

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  StringSelectMenuBuilder,
} = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const { logger } = require("../../../src/managers/logger");
// ============================================================================
// CONSTANTS
// ============================================================================

const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const {
  safeParseAndRemapInventory,
} = require("../../../src/survival/engines/inventoryHelper");
const { CATALOG_BY_ID } = require("../../../src/survival/data/items_catalog");
const canvasWorkerPool = require("../../../src/canvas/canvasWorkerPool");
const {
  resolveItemEmoji,
} = require("../../../src/survival/helpers/itemEmojiResolver");

const IMAGE_NAME = "naura-backpack.png";

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  /**
   * Handler utama untuk command /survival inventory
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
      const [profile, survival] = await Promise.all([
        cacheManager.getUserProfile(user.id),
        cacheManager.getUserSurvival(user.id),
      ]);

      const rawInventory = safeParseAndRemapInventory(profile?.inventory);

      // Agregasi item untuk statistik deskriptif
      const aggregatedMap = new Map();
      let totalUnits = 0;
      let totalSellValue = 0;
      const categoryCounts = {
        weapon: 0,
        armor: 0,
        tool: 0,
        consumable: 0,
        material: 0,
        other: 0,
      };

      for (const item of rawInventory) {
        if (!item) continue;
        const id = item.id || (typeof item === "string" ? item : "unknown");
        const amount = Number(item.amount) || 1;
        totalUnits += amount;

        const catalogItem = CATALOG_BY_ID.get(id);
        const cat = catalogItem
          ? catalogItem.category
          : item.category || "other";
        if (categoryCounts[cat] !== undefined) {
          categoryCounts[cat] += amount;
        } else {
          categoryCounts.other += amount;
        }

        const sellPrice = catalogItem
          ? catalogItem.sellPrice
          : item.sellPrice || 10;
        totalSellValue += sellPrice * amount;

        if (aggregatedMap.has(id)) {
          aggregatedMap.get(id).amount += amount;
        } else {
          aggregatedMap.set(id, {
            id,
            name: item.name || (catalogItem ? catalogItem.name : id),
            amount,
            tier: catalogItem ? catalogItem.tier : item.tier || 1,
            tierColor: catalogItem ? catalogItem.tierColor : "#9CA3AF",
            emoji: resolveItemEmoji(catalogItem || item),
          });
        }
      }

      const uniqueTypesCount = aggregatedMap.size;
      const displayName = ui.ux
        ? ui.ux.resolveUserName(interaction)
        : user.displayName || user.username;

      // Render Visual Canvas Ransel Petualang via Worker Thread Pool
      let files = [];
      let bannerAttachmentName;
      try {
        const imageBuffer = await canvasWorkerPool.execute(
          "renderInventory",
          {
            user: {
              id: user.id,
              username: user.username,
              displayName: user.displayName || user.username,
            },
            inventory: rawInventory,
            profile: {
              coins: profile?.coins || profile?.balance || 0,
              coupons: profile?.coupons || profile?.userSurvival?.coupons || 0,
            },
            options: {
              survival,
            },
          },
          user.id,
        );
        if (imageBuffer) {
          files = [new AttachmentBuilder(imageBuffer, { name: IMAGE_NAME })];
          bannerAttachmentName = IMAGE_NAME;
        }
      } catch (canvasErr) {
        logger.warn("[SURVIVAL INVENTORY CANVAS ERROR]", canvasErr.message);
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

      // Filter & Sort Select Menu
      const filterSelect = new StringSelectMenuBuilder()
        .setCustomId("inv_filter_select")
        .setPlaceholder("🔍 Filter Kategori atau Urutkan Barang...")
        .addOptions(
          {
            label: "Semua Kategori (Bawaan)",
            value: "all",
            emoji: ui.parseEmoji(ui.getEmoji("rpg_backpack")),
          },
          {
            label: "Senjata (Weapon)",
            value: "weapon",
            emoji: ui.parseEmoji(e("arcade_duel", "⚔️")),
          },
          {
            label: "Zirah (Armor)",
            value: "armor",
            emoji: ui.parseEmoji(e("mod_shield", "🛡️")),
          },
          {
            label: "Alat Kerja (Tool)",
            value: "tool",
            emoji: ui.parseEmoji(e("mc_pickaxe", "⛏️")),
          },
          {
            label: "Konsumsi (Consumable)",
            value: "consumable",
            emoji: ui.parseEmoji(ui.getEmoji("rpg_potion")),
          },
          {
            label: "Material & Bahan Mentah",
            value: "material",
            emoji: ui.parseEmoji(e("naura_shard", "💎")),
          },
          {
            label: "Urutkan: Tier Tertinggi",
            value: "sort_tier",
            emoji: ui.parseEmoji(ui.getEmoji("ui_star")),
          },
          {
            label: "Urutkan: Jumlah Terbanyak",
            value: "sort_amount",
            emoji: ui.parseEmoji(ui.getEmoji("ui_poll")),
          },
          {
            label: "Urutkan: Nilai Jual Tertinggi",
            value: "sort_price",
            emoji: ui.parseEmoji(e("eco_cash", "🪙")),
          },
        );
      const selectRow = new ActionRowBuilder().addComponents(filterSelect);

      // Tombol Aksi Cepat Interaktif
      const buttonsRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("inv_cta_consume")
          .setLabel("Konsumsi Makanan")
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_potion")))
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("inv_cta_craft")
          .setLabel("Bengkel Tempa")
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_forge")))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("inv_cta_shop")
          .setLabel("Kunjungi Toko")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_cart")))
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("inv_cta_info")
          .setLabel("Status Profil")
          .setEmoji(ui.parseEmoji(ui.getEmoji("ui_user")))
          .setStyle(ButtonStyle.Secondary),
      );

      // Deskripsi & Catatan Naura
      let descriptionText = `${ui.getEmoji("rpg_backpack")} **Ransel Petualang ${displayName}** tersusun rapi dengan sabuk kulit dan pengait kuningan.\n`;
      if (uniqueTypesCount === 0) {
        descriptionText += `> *Ranselmu masih kosong. Jelajahi alam liar dengan \`/survival gather collect\` atau tebang kayu untuk mengisinya!*`;
      } else if (uniqueTypesCount > 15) {
        descriptionText += `> *Wah, bawaanmu penuh sekali! Kotak terakhir pada ransel menampilkan **... +${uniqueTypesCount - 14} barang lainnya** yang tersimpan di saku dalam.*`;
      } else {
        descriptionText += `> *Ukuran saku ransel otomatis menyesuaikan ruang agar seluruh perlengkapanmu tersimpan sempurna dan mudah dijangkau.*`;
      }

      const inventoryFields = [
        {
          name: `${ui.getEmoji("ui_poll")} Kapasitas & Muatan`,
          value: [
            `> ${e("box", "📦")} **Jenis Item Unik:** \`${uniqueTypesCount}\` jenis`,
            `> ${e("inventory", "🎒")} **Total Muatan:** \`${totalUnits}\` unit barang`,
            `> ${e("coin", "🪙")} **Estimasi Nilai Jual:** \`${totalSellValue.toLocaleString("id-ID")}\` Sukamaju Koin (SC)`,
          ].join("\n"),
          inline: true,
        },
        {
          name: `${ui.getEmoji("ui_box")} Kategori Muatan`,
          value: [
            `> ${e("arcade_duel", "⚔️")} **Senjata:** \`${categoryCounts.weapon}\` • ${e("mod_shield", "🛡️")} **Zirah:** \`${categoryCounts.armor}\``,
            `> ${e("mc_pickaxe", "⛏️")} **Alat:** \`${categoryCounts.tool}\` • ${ui.getEmoji("rpg_potion")} **Konsumsi:** \`${categoryCounts.consumable}\``,
            `> ${e("naura_shard", "💎")} **Bahan Baku:** \`${categoryCounts.material}\``,
          ].join("\n"),
          inline: true,
        },
      ];

      const navRow = survivalUI.buildSurvivalActionRow("town", user.id);

      const payload = buildContainerV2({
        accentColorHex: survivalUI.getColor("emerald") || "#86EFAC",
        authorName: `Naura Wilds • Sistem Manajemen Ransel Petualang`,
        title: `${ui.getEmoji("rpg_backpack")} Isi Ransel Petualang: ${displayName}`,
        iconURL: user.displayAvatarURL(),
        expression: uniqueTypesCount > 0 ? "Cheers" : "idle",
        description: descriptionText,
        fields: inventoryFields,
        buttonsRow: [selectRow, buttonsRow, navRow],
        bannerAttachmentName,
        files,
        footerText: ui.getFooter("survival"),
      });

      const replyMsg = await interaction.editReply(payload);

      if (
        !replyMsg ||
        typeof replyMsg.createMessageComponentCollector !== "function"
      ) {
        return;
      }

      const collector = replyMsg.createMessageComponentCollector({
        filter: (i) =>
          i.user.id === user.id &&
          (i.customId.startsWith("inv_cta_") ||
            i.customId === "inv_filter_select"),
        time: 90000,
      });

      collector.on("collect", async (i) => {
        try {
          if (i.customId === "inv_filter_select") {
            const selectedVal = i.values[0];
            let filteredItems = Array.from(aggregatedMap.values());

            if (selectedVal.startsWith("sort_")) {
              if (selectedVal === "sort_tier") {
                filteredItems.sort((a, b) => (b.tier || 1) - (a.tier || 1));
              } else if (selectedVal === "sort_amount") {
                filteredItems.sort((a, b) => (b.amount || 1) - (a.amount || 1));
              } else if (selectedVal === "sort_price") {
                filteredItems.sort((a, b) => {
                  const pA = CATALOG_BY_ID.get(a.id)?.sellPrice || 10;
                  const pB = CATALOG_BY_ID.get(b.id)?.sellPrice || 10;
                  return pB * (b.amount || 1) - pA * (a.amount || 1);
                });
              }
            } else if (selectedVal !== "all") {
              filteredItems = filteredItems.filter((item) => {
                const cat =
                  CATALOG_BY_ID.get(item.id)?.category || item.category;
                return cat === selectedVal;
              });
            }

            const itemListStr =
              filteredItems.length > 0
                ? filteredItems
                    .slice(0, 15)
                    .map(
                      (it) =>
                        `> ${it.emoji} **${it.name}** \`x${it.amount}\` (Tier ${it.tier})`,
                    )
                    .join("\n")
                : "> *Tidak ada barang yang cocok dengan filter ini.*";

            const updatePayload = buildContainerV2({
              accentColorHex: survivalUI.getColor("emerald") || "#86EFAC",
              authorName: `Naura Wilds • Sistem Manajemen Ransel Petualang`,
              title: `${ui.getEmoji("rpg_backpack")} Filter Ransel [${selectedVal.toUpperCase()}]: ${displayName}`,
              description: [
                `Menampilkan hasil filter atau pengurutan item:`,
                "",
                itemListStr,
              ].join("\n"),
              fields: inventoryFields,
              buttonsRow: [selectRow, buttonsRow, navRow],
              bannerAttachmentName,
              files,
              footerText: ui.getFooter("survival"),
            });

            return i.update(updatePayload);
          }
          if (i.customId === "inv_cta_consume") {
            await i.deferUpdate().catch(() => {});
            collector.stop("navigated");
            const {
              adaptSurvivalInteraction,
            } = require("../../../src/survival/helpers/survivalContext");
            adaptSurvivalInteraction(i, "consume");
            const consumeSub = require("./consume.js");
            return consumeSub.execute(i);
          }
          if (i.customId === "inv_cta_craft") {
            await i.deferUpdate().catch(() => {});
            collector.stop("navigated");
            const {
              adaptSurvivalInteraction,
            } = require("../../../src/survival/helpers/survivalContext");
            adaptSurvivalInteraction(i, "craft");
            const craftSub = require("./craft.js");
            return craftSub.execute(i);
          }
          if (i.customId === "inv_cta_shop") {
            await i.deferUpdate().catch(() => {});
            collector.stop("navigated");
            const {
              adaptSurvivalInteraction,
            } = require("../../../src/survival/helpers/survivalContext");
            adaptSurvivalInteraction(i, "shop");
            const shopSub = require("./shop.js");
            return shopSub.execute(i);
          }
          if (i.customId === "inv_cta_info") {
            await i.deferUpdate().catch(() => {});
            collector.stop("navigated");
            const {
              adaptSurvivalInteraction,
            } = require("../../../src/survival/helpers/survivalContext");
            adaptSurvivalInteraction(i, "info");
            const infoSub = require("./info.js");
            return infoSub.execute(i);
          }
        } catch (collectorErr) {
          logger.error("[SURVIVAL INVENTORY COLLECTOR ERROR]", collectorErr);
        }
      });
    } catch (err) {
      logger.error("[SURVIVAL INVENTORY ERROR]", err);
      const errPayload = buildErrorContainerV2({
        title: `${e("naura_cry", "😭")} Gagal Membuka Ransel`,
        description:
          "Maaf ya, ada kendala saat Naura membukakan ranselmu. Coba ulangi sebentar lagi ya!",
        footerText: ui.getFooter("survival"),
      });
      return interaction.editReply(errPayload);
    }
  },
};
