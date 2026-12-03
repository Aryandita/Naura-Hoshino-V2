"use strict";

/**
 * @module market
 * @description Subcommand /survival market - Player marketplace untuk jual-beli item antar pemain.
 *
 * Fitur Utama:
 * - Listing creation dengan price setting
 * - Browse listings dengan filter
 * - Purchase dengan atomic transaction
 * - Cancel listing refund
 */

// Pasar Tradisional Desa. Stok dan transaksinya ada di plugin/survival/marketStock.js,
// berkas ini hanya mengatur percakapan dan tampilannya.
//
// Perbaikan penting dari versi lama:
// - lokasi diperiksa sebagai 'desa' (dulu 'village', sehingga pasarnya tidak pernah terbuka),
// - pakai editReply karena survival.js sudah menunda balasan,
// - hasil penjualan benar-benar masuk ke dompet,
// - nilai pilihan memakai pemisah pipa supaya id bergaris bawah tidak terpotong.

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  MessageFlags,
} = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
// ============================================================================
// CONSTANTS
// ============================================================================

const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const market = require("../../../src/survival/helpers/marketStock");
const currencyHelper = require("../../../src/survival/engines/currency");
const { SHOPS, say } = require("../../../src/survival/data/shopkeepers");
const {
  getSeason,
  getWeather,
} = require("../../../src/survival/helpers/survivalTime");
const {
  getDifficultyConfig,
} = require("../../../src/survival/helpers/difficultyHelper");
const {
  VALID_VILLAGE_LOCATIONS,
  evaluateMarketAccess,
} = require("../../../src/domain/decisions/marketDecisions");
const {
  inspectPlayerProgression,
} = require("../../../src/survival/helpers/playerProgression");

const COLLECTOR_MS = 120000;
const MAX_OPTIONS = 25;
const FRAGMENT = currencyHelper.byKind(currencyHelper.FRAGMENT);

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

function n(value) {
  return (Number(value) || 0).toLocaleString("id-ID");
}

function hidden(payload) {
  return {
    ...payload,
    flags:
      (payload.flags || MessageFlags.IsComponentsV2) | MessageFlags.Ephemeral,
  };
}

// ============================================================================
// HANDLER
// ============================================================================

module.exports = {
  async autocomplete(interaction) {
    const {
      choice,
      safeRespond,
      fuzzyFilter,
    } = require("../../../src/utils/autocompleteHelper");
    const focusedValue = interaction.options.getFocused().toLowerCase();
    const survival = await cacheManager.getUserSurvival(interaction.user.id);

    const loc = String(survival.currentLocation || "").toLowerCase();
    if (!VALID_VILLAGE_LOCATIONS.includes(loc)) {
      return safeRespond(interaction, [
        choice("❌ Pasar desa hanya bisa diakses di wilayah desa", "none"),
      ]);
    }

    const diffConfig = getDifficultyConfig(
      survival.rpg_state?.difficulty || "Normal",
    );

    const available = [];
    for (const cat of Object.keys(market.CATEGORIES)) {
      const pool = market.poolFor(cat, diffConfig);
      pool.forEach((it) => {
        available.push(
          choice(
            `${it.name} (${n(it.finalPrice)} SC)`,
            market.encode(it.id, it.finalPrice, 1),
          ),
        );
      });
    }

    return safeRespond(interaction, fuzzyFilter(available, focusedValue, 25));
  },

  /**
   * Handler utama untuk command /survival market
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const survival = await cacheManager.getUserSurvival(user.id);

    const access = evaluateMarketAccess({
      currentLocation: survival.currentLocation,
    });
    if (!access.isAllowed) {
      return ui.sendError(interaction, access.errorCode, true);
    }

    const vendor = SHOPS.desa;
    const vars = { nama: user.displayName || user.username };
    const season = getSeason(survival.inGameDay || 1);
    const weather = getWeather(
      survival.inGameDay || 1,
      survival.inGameHour || 6,
    );
    const diffConfig = getDifficultyConfig(
      survival.rpg_state?.difficulty || "Normal",
    );

    const bgInfo = survivalUI.getSurvivalBackground(
      "desa",
      survival.inGameHour || 12,
    );
    const bannerFiles = bgInfo ? [bgInfo.attachment] : [];
    const bannerName = bgInfo ? bgInfo.attachmentName : undefined;

    const walletNow = async () => {
      const freshProfile = await cacheManager.getUserProfile(user.id);
      const freshSurvival = await cacheManager.getUserSurvival(user.id);
      return {
        profile: freshProfile,
        survival: freshSurvival,
        balance: currencyHelper.balanceOf(FRAGMENT, {
          survival: freshSurvival,
          profile: freshProfile,
        }),
      };
    };

    async function processBuy(responder, encodedValue) {
      const { itemId, value } = market.decode(encodedValue);
      const result = await market.buy(user.id, itemId, value);

      if (!result.ok) {
        const kurang = `${n(result.shortage || 0)} ${FRAGMENT.name}`;
        return responder.followUp(
          hidden(
            buildErrorContainerV2({
              title: `${e("naura_akward")} Pak Damar menggeleng`,
              description:
                result.reason === "price_changed" ||
                result.reason === "invalid_item"
                  ? "Barang atau harga sudah berubah. Buka kembali katalog untuk melihat pilihan terbaru."
                  : `> *"${say(vendor.dialog.broke, { ...vars, kurang })}"*`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }

      const freshData = await walletNow();
      const prog = inspectPlayerProgression(
        freshData.survival,
        freshData.profile,
      );

      return responder.followUp(
        hidden(
          buildContainerV2({
            accentColorHex: ui.getColor("success") || "#22c55e",
            title: `${e("naura_cheers")} Belanja selesai!`,
            expression: "Cheers",
            description: [
              `> *"${say(vendor.dialog.bought, { ...vars, barang: result.itemName })}"*`,
              "",
              `Kamu membayar ${currencyHelper.format(FRAGMENT, result.price)} untuk **${result.itemName}**.`,
              `${currencyHelper.emojiOf(FRAGMENT)} Sisa dompet: \`${n(result.balance)}\``,
              "",
              prog.statusBannerLine,
              `${e("info", "ℹ️")} *${prog.nextMilestoneHint}*`,
            ].join("\n"),
            buttonsRow: [
              survivalUI.buildSurvivalActionRow("economy", user.id, {
                exclude: ["market"],
                survival: freshData.survival,
                profile: freshData.profile,
              }),
            ],
            footerText: ui.getFooter("survival"),
          }),
        ),
      );
    }

    function card({
      title,
      description,
      rows = [],
      expression = "Happy",
      withBanner = false,
    }) {
      const payload = buildContainerV2({
        accentColorHex: vendor.accentColorHex,
        authorName: `Pasar Tradisional Desa - ${vendor.shopName}`,
        title,
        iconURL: user.displayAvatarURL(),
        expression,
        description,
        topBannerAttachmentName:
          withBanner && bannerName ? bannerName : undefined,
        files: withBanner ? bannerFiles : [],
        buttonsRow: rows,
        footerText: ui.getFooter("survival"),
      });
      return payload;
    }

    const mainRow = () =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("market_buy_init")
          .setLabel("Beli Barang")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("market_sell_init")
          .setLabel("Jual Hasil Panen")
          .setStyle(ButtonStyle.Success),
      );

    const backRow = (target = "market_back") =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(target)
          .setLabel("Kembali")
          .setStyle(ButtonStyle.Secondary),
      );

    const categoryRow = () =>
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("market_category")
          .setPlaceholder("Mau lihat kebutuhan yang mana?")
          .addOptions(
            Object.entries(market.CATEGORIES).map(([value, meta]) => ({
              label: meta.label,
              value,
            })),
          ),
      );

    const mainCard = async () => {
      const {
        survival: freshSurvival,
        profile: freshProfile,
        balance,
      } = await walletNow();
      const prog = inspectPlayerProgression(freshSurvival, freshProfile);
      return card({
        title: `${e("shop_cart")} Pasar Tradisional Desa`,
        description: [
          `> *"${say(vendor.dialog.greet, vars)}"*`,
          "",
          `Sekarang **musim ${season.name}** ${season.emoji} dengan cuaca **${weather.name}** ${weather.emoji}. Harga pangan, bibit, dan properti awal diselaraskan untuk kebutuhan warga desa.`,
          "",
          `${currencyHelper.emojiOf(FRAGMENT)} **Dompetmu:** \`${n(balance)}\` ${FRAGMENT.name}`,
          prog.statusBannerLine,
          `${e("info", "ℹ️")} *${prog.nextMilestoneHint}*`,
        ].join("\n"),
        rows: [
          mainRow(),
          survivalUI.buildSurvivalActionRow("economy", user.id, {
            exclude: ["market"],
            survival: freshSurvival,
            profile: freshProfile,
          }),
        ],
        withBanner: true,
      });
    };

    const targetItem = interaction.options.getString("item");
    if (targetItem) {
      await processBuy(interaction, targetItem);
      return interaction.editReply(await mainCard());
    }

    const sellCard = async () => {
      const {
        survival: freshSurvival,
        profile: freshProfile,
        balance,
      } = await walletNow();
      const sellable = market.sellableFrom(
        freshProfile.inventory,
        freshSurvival,
      );

      if (sellable.length === 0) {
        return card({
          title: `${e("naura_akward")} Tasmu masih kosong`,
          description:
            `> *"Belum ada yang bisa dijual, {nama}. Cari dulu di hutan atau sawah, nanti Pak Damar tunggu di sini."*`.replace(
              "{nama}",
              vars.nama,
            ),
          rows: [mainRow()],
          expression: "Akward",
        });
      }

      const bonusNote =
        sellable[0].multiplier > 1
          ? `\n${e("sparkle")} Sarung Tangan Midas aktif! Harga jualmu naik **${Math.round((sellable[0].multiplier - 1) * 100)}%**.`
          : "";

      const sellMenu = new StringSelectMenuBuilder()
        .setCustomId("market_sell_pick")
        .setPlaceholder("Pilih barang dari tas untuk dijual...")
        .addOptions(
          sellable.slice(0, MAX_OPTIONS).map((it) => ({
            label: `${it.name} (x${it.amount})`.substring(0, 100),
            description:
              `${n(it.unitPrice)} ${FRAGMENT.short} per unit`.substring(0, 100),
            value: market.encode(it.id, it.unitPrice, it.amount),
          })),
        );

      return card({
        title: `${currencyHelper.emojiOf(FRAGMENT)} Jual Hasil Panen`,
        description: [
          `> *"${say(vendor.dialog.browse, vars)}"*`,
          bonusNote,
          "",
          `${currencyHelper.emojiOf(FRAGMENT)} **Dompetmu:** \`${n(balance)}\` ${FRAGMENT.name}`,
        ]
          .filter(Boolean)
          .join("\n"),
        rows: [new ActionRowBuilder().addComponents(sellMenu), backRow()],
        expression: "Cheers",
      });
    };

    let activeCard = await mainCard();
    const response = await interaction.editReply(activeCard);
    const collector = response.createMessageComponentCollector({
      filter: (i) => i.user.id === user.id,
      time: COLLECTOR_MS,
    });

    collector.on("collect", async (i) => {
      await i.deferUpdate();

      if (i.customId === "market_back") {
        activeCard = await mainCard();
        return i.editReply(activeCard);
      }

      if (i.customId === "market_buy_init") {
        const { balance } = await walletNow();
        activeCard = card({
          title: `${e("shop_cart")} Beli Kebutuhan Desa`,
          description: [
            `> *"${say(vendor.dialog.browse, vars)}"*`,
            "",
            `${currencyHelper.emojiOf(FRAGMENT)} **Sisa dompet:** \`${n(balance)}\` ${FRAGMENT.name}`,
          ].join("\n"),
          rows: [categoryRow(), backRow()],
        });
        return i.editReply(activeCard);
      }

      if (i.customId === "market_sell_init") {
        activeCard = await sellCard();
        return i.editReply(activeCard);
      }

      if (i.customId === "market_category") {
        const category = i.values[0];
        const meta = market.CATEGORIES[category];
        const pool = market.poolFor(category, diffConfig);
        const { balance } = await walletNow();

        if (pool.length === 0) {
          activeCard = card({
            title: `${e("shop_box")} ${meta.label}`,
            description: `> *"Aduh, yang itu sedang habis. Besok Pak Damar bawa lagi, ya!"*`,
            rows: [categoryRow(), backRow()],
            expression: "Akward",
          });
          return i.editReply(activeCard);
        }

        const buyMenu = new StringSelectMenuBuilder()
          .setCustomId("market_buy_pick")
          .setPlaceholder(`Beli ${meta.label}...`)
          .addOptions(
            pool.slice(0, MAX_OPTIONS).map((it) => ({
              label: String(it.name).substring(0, 100),
              description:
                `${n(it.finalPrice)} ${FRAGMENT.short} \u2022 ${it.description || it.desc || "Kebutuhan desa"}`.substring(
                  0,
                  100,
                ),
              value: market.encode(it.id, it.finalPrice, 1),
            })),
          );

        activeCard = card({
          title: `${e(meta.emojiKey)} ${meta.label}`,
          description: [
            `> *"${say(vendor.dialog.browse, vars)}"*`,
            "",
            `${currencyHelper.emojiOf(FRAGMENT)} **Sisa dompet:** \`${n(balance)}\` ${FRAGMENT.name}`,
          ].join("\n"),
          rows: [
            new ActionRowBuilder().addComponents(buyMenu),
            categoryRow(),
            backRow("market_buy_init"),
          ],
        });
        return i.editReply(activeCard);
      }

      if (i.customId === "market_buy_pick") {
        await processBuy(i, i.values[0]);
        activeCard = await mainCard();
        return i.editReply(activeCard);
      }

      if (i.customId === "market_sell_pick") {
        const { itemId, value, amount } = market.decode(i.values[0]);
        const item = market.findItem(itemId);

        const confirmRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`market_sell_one|${itemId}`)
            .setLabel("Jual 1")
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`market_sell_all|${itemId}`)
            .setLabel("Jual semua")
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId("market_sell_init")
            .setLabel("Kembali")
            .setStyle(ButtonStyle.Secondary),
        );

        activeCard = card({
          title: `${currencyHelper.emojiOf(FRAGMENT)} Yakin mau dijual?`,
          description: [
            `Barang: **${item ? item.name : itemId}**`,
            `Jumlah di tas: **${amount} unit**`,
            `Harga per unit: ${currencyHelper.format(FRAGMENT, value)}`,
            "",
            `> *"Pak Damar bayar tunai, kok. Mau dijual satu dulu atau semuanya sekalian?"*`,
          ].join("\n"),
          rows: [confirmRow],
          expression: "Thinking",
        });
        return i.editReply(activeCard);
      }

      if (
        i.customId.startsWith("market_sell_one|") ||
        i.customId.startsWith("market_sell_all|")
      ) {
        const sellAll = i.customId.startsWith("market_sell_all|");
        const itemId = i.customId.split("|")[1];
        const result = await market.sell(user.id, itemId, sellAll);

        if (!result.ok) {
          return i.followUp(
            hidden(
              buildErrorContainerV2({
                title: `${e("naura_akward")} Belum bisa dijual`,
                description:
                  result.reason === "inventory_unconfirmed"
                    ? "Status penjualan belum dapat dipastikan. Jangan ulangi transaksi; hubungi pengelola untuk pemeriksaan."
                    : "Barangnya sudah tidak ada di tasmu, atau memang tidak ada yang mau membelinya.",
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }

        const bonusNote =
          result.multiplier > 1
            ? `\n${e("sparkle")} Berkah Sarung Tangan Midas menambah nilai jualnya!`
            : "";

        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: ui.getColor("success") || "#22c55e",
              title: `${e("naura_cheers")} Terjual!`,
              expression: "Cheers",
              description: [
                `Kamu menjual **${result.qty}x ${result.itemName}** dan menerima ${currencyHelper.format(FRAGMENT, result.earned)}.${bonusNote}`,
                "",
                `${currencyHelper.emojiOf(FRAGMENT)} Dompet sekarang: \`${n(result.balance)}\``,
                result.left > 0
                  ? `${e("shop_box")} Sisa di tas: **${result.left} unit**`
                  : "",
              ]
                .filter(Boolean)
                .join("\n"),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );

        activeCard = await sellCard();
        return i.editReply(activeCard);
      }
    });

    collector.on("end", async (collected, reason) => {
      if (reason === "navigated") return;
      if (activeCard) {
        await interaction
          .editReply(disableContainerV2(activeCard))
          .catch(() => {});
      }
    });
  },
};
