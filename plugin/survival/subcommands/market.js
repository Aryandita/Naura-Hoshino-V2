"use strict";

/**
 * @module market
 * @description Subcommand /survival market - Pasar Tradisional Desa (Pak Damar).
 *
 * Fitur Utama:
 * - Katalog berhalaman dengan deskripsi utuh, statistik, & emoji kustom
 * - Ketik angka di chat atau tombol Pilih Nomor -> Konfirmasi Pembelian -> Transaksi atomik
 * - Potret NPC Pak Damar selalu ditampilkan (tidak pernah foto profil player)
 * - Mode jual hasil panen/tambang/tangkapan dari ransel
 */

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
const npcs = require("../../../src/survival/data/npcs");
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
const {
  createFreshPortraitAttachment,
  paginateCatalog,
  resolveTypedSelection,
  formatCatalogPageBody,
  buildCatalogPaginationRow,
  buildPickNumberModal,
  buildPurchaseConfirmPayload,
} = require("../../../src/survival/helpers/shopCatalogView");

const COLLECTOR_MS = 120000;
const MAX_OPTIONS = 25;
const ITEMS_PER_PAGE = 6;
const FRAGMENT = currencyHelper.byKind(currencyHelper.FRAGMENT);

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

function safeButtonEmoji(name, fallback) {
  return ui.parseEmoji(ui.getEmoji(name) || fallback) || { name: fallback };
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
    const npc = npcs[vendor.npcId] || npcs.pak_damar;
    const vars = { nama: user.displayName || user.username };
    const season = getSeason(survival.inGameDay || 1);
    const weather = getWeather(
      survival.inGameDay || 1,
      survival.inGameHour || 6,
    );
    const diffConfig = getDifficultyConfig(
      survival.rpg_state?.difficulty || "Normal",
    );
    const inGameHour = survival.inGameHour || 12;

    const walletNow = async () => {
      const [freshProfile, freshSurvival] = await Promise.all([
        cacheManager.getUserProfile(user.id),
        cacheManager.getUserSurvival(user.id),
      ]);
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
              title: `${e("akward", "😅")} Pak Damar menggeleng`,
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
      const portrait = createFreshPortraitAttachment(npc);

      return responder.followUp(
        hidden(
          buildContainerV2({
            accentColorHex: ui.getColor("success") || "#22c55e",
            authorName: `Pasar Tradisional Desa - ${npc ? npc.name : vendor.shopName}`,
            title: `${e("ui_check", "✅")} Belanja selesai!`,
            iconURL: portrait.iconURL,
            description: [
              `> *"${say(vendor.dialog.bought, { ...vars, barang: result.itemName })}"*`,
              "",
              `Kamu membayar ${currencyHelper.format(FRAGMENT, result.price)} untuk **${result.itemName}**.`,
              `${currencyHelper.emojiOf(FRAGMENT)} Sisa dompet: \`${n(result.balance)}\``,
              "",
              prog.statusBannerLine,
              `${e("info", "ℹ️")} *${prog.nextMilestoneHint}*`,
            ].join("\n"),
            files: portrait.files,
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

    function card({ title, description, rows = [], withBanner = false }) {
      const portrait = createFreshPortraitAttachment(npc);
      const files = [...portrait.files];
      let bannerName;
      if (withBanner) {
        const bgInfo = survivalUI.getSurvivalBackground("desa", inGameHour);
        if (bgInfo?.attachment) {
          files.push(bgInfo.attachment);
          bannerName = bgInfo.attachmentName;
        }
      }
      return buildContainerV2({
        accentColorHex: vendor.accentColorHex,
        authorName: `Pasar Tradisional Desa - ${npc ? npc.name : vendor.shopName}`,
        title,
        iconURL: portrait.iconURL,
        description,
        topBannerAttachmentName: bannerName,
        files,
        buttonsRow: rows,
        footerText: ui.getFooter("survival"),
      });
    }

    const catKeys = Object.keys(market.CATEGORIES);
    let activeCategory = catKeys[0] || "consumable";
    let activePage = 0;
    let viewMode = "buy"; // "buy" | "sell" | "confirm"
    let pendingConfirm = null;

    const categoryRow = () =>
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("market_category")
          .setPlaceholder("Pilih kategori lapak pasar...")
          .addOptions(
            Object.entries(market.CATEGORIES).map(([value, meta]) => ({
              label: meta.label,
              value,
              emoji: ui.parseEmoji(e(meta.emojiKey)) || undefined,
              default: value === activeCategory,
            })),
          ),
      );

    const modeActionRow = (active = "buy") =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("market_buy_init")
          .setLabel("Katalog Pasar")
          .setEmoji(safeButtonEmoji("ui_cart", "🛒"))
          .setStyle(
            active === "buy" ? ButtonStyle.Primary : ButtonStyle.Secondary,
          ),
        new ButtonBuilder()
          .setCustomId("market_sell_init")
          .setLabel("Jual Hasil Panen")
          .setEmoji(safeButtonEmoji("rpg_moneybag", "💰"))
          .setStyle(
            active === "sell" ? ButtonStyle.Success : ButtonStyle.Secondary,
          ),
      );

    const backRow = (target = "market_back") =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(target)
          .setLabel("Kembali")
          .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
          .setStyle(ButtonStyle.Secondary),
      );

    function currentPoolState() {
      const pool = market.poolFor(activeCategory, diffConfig);
      const paged = paginateCatalog(pool, activePage, ITEMS_PER_PAGE);
      activePage = paged.page;
      return { pool, paged };
    }

    const renderBuyCatalogCard = async ({ withBanner = true } = {}) => {
      viewMode = "buy";
      pendingConfirm = null;
      const { balance, survival: latestSurvival, profile } = await walletNow();
      const prog = inspectPlayerProgression(latestSurvival, profile);
      const meta = market.CATEGORIES[activeCategory];
      const { paged } = currentPoolState();

      const body = formatCatalogPageBody({
        pageItems: paged.items,
        currencyShort: FRAGMENT.short,
        getPrice: (it) => it.finalPrice,
        getBadgeNote: (it) => it.rarity || "",
        page: paged.page,
        totalPages: paged.totalPages,
      });

      const pageRow = buildCatalogPaginationRow({
        prefix: "market",
        page: paged.page,
        totalPages: paged.totalPages,
        itemCount: paged.items.length,
      });

      const ctaRow = survivalUI.buildSurvivalActionRow("economy", user.id, {
        exclude: ["market"],
        survival: latestSurvival,
        profile,
      });

      return card({
        title: `${e(meta.emojiKey)} ${meta.label} - Pasar Desa`,
        description: [
          `> *"${say(vendor.dialog.browse, vars)}"*`,
          "",
          `Sekarang **musim ${season.name}** ${season.emoji} (${weather.name} ${weather.emoji}).`,
          `${currencyHelper.emojiOf(FRAGMENT)} **Dompetmu:** \`${n(balance)}\` ${FRAGMENT.name}`,
          prog.statusBannerLine,
          "",
          body,
        ].join("\n"),
        rows: [modeActionRow("buy"), categoryRow(), pageRow, ctaRow],
        withBanner,
      });
    };

    const renderConfirmCard = async (entry) => {
      viewMode = "confirm";
      const { balance } = await walletNow();
      pendingConfirm = {
        item: entry,
        price: entry.finalPrice,
        encodedValue: market.encode(entry.id, entry.finalPrice, 1),
      };

      return buildPurchaseConfirmPayload({
        accentColorHex: vendor.accentColorHex,
        npc,
        authorLabel: `Pasar Tradisional Desa - ${npc ? npc.name : vendor.shopName}`,
        shopName: vendor.shopName,
        item: entry,
        price: entry.finalPrice,
        currency: FRAGMENT,
        balance,
        confirmCustomId: "market_confirm_buy",
        backCustomId: "market_confirm_back",
        closeCustomId: "market_close",
        footerText: ui.getFooter("survival"),
      });
    };

    const sellCard = async () => {
      viewMode = "sell";
      pendingConfirm = null;
      const { profile, balance } = await walletNow();
      const sellable = market.sellableFrom(profile.inventory, survival);

      if (sellable.length === 0) {
        return card({
          title: `${e("rpg_moneybag")} Jual ke Pak Damar`,
          description: [
            `> *"Belum ada hasil bumi atau buruan di tasmu yang bisa Pak Damar tampung, ${vars.nama}."*`,
            "",
            `*Kumpulkan kayu, batu, ikan, atau hasil kebun dulu lewat \`/survival work\` atau \`/survival gather\`.*`,
          ].join("\n"),
          rows: [modeActionRow("sell"), backRow()],
        });
      }

      const hasMidas = sellable[0].multiplier > 1;
      const bonusNote = hasMidas
        ? `\n${e("sparkle")} *Sarung Tangan Midas aktif - harga jual naik ${Math.round((sellable[0].multiplier - 1) * 100)}%!*\n`
        : "";

      const sellMenu = new StringSelectMenuBuilder()
        .setCustomId("market_sell_pick")
        .setPlaceholder("Pilih hasil yang mau dijual...")
        .addOptions(
          sellable.slice(0, MAX_OPTIONS).map((it) => ({
            label: `${it.name} (${it.amount}x)`.substring(0, 100),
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
        rows: [
          modeActionRow("sell"),
          new ActionRowBuilder().addComponents(sellMenu),
          backRow(),
        ],
      });
    };

    let activeCard = await renderBuyCatalogCard({ withBanner: true });
    const response = await interaction.editReply(activeCard);
    const collector = response.createMessageComponentCollector({
      filter: (i) => i.user.id === user.id,
      time: COLLECTOR_MS,
    });

    let chatCollector = null;
    const stopChatCollector = (reason = "stopped") => {
      if (chatCollector && !chatCollector.ended) {
        try {
          chatCollector.stop(reason);
        } catch (_) {
          // Abaikan jika sudah ditutup
        }
      }
      chatCollector = null;
    };

    if (
      interaction.channel &&
      typeof interaction.channel.createMessageCollector === "function"
    ) {
      chatCollector = interaction.channel.createMessageCollector({
        filter: (msg) =>
          msg.author &&
          msg.author.id === user.id &&
          !msg.author.bot &&
          /^\d{1,3}$/.test(String(msg.content || "").trim()),
        time: COLLECTOR_MS,
      });

      chatCollector.on("collect", async (msg) => {
        if (viewMode !== "buy") return;
        const { paged } = currentPoolState();
        const picked = resolveTypedSelection(msg.content, paged.items);
        msg.delete().catch(() => {});

        if (!picked.ok) {
          const warn = await interaction.channel
            .send({
              content: `<@${user.id}> Angka harus antara **1** sampai **${Math.max(1, paged.items.length)}** sesuai daftar pasar di halaman ini.`,
            })
            .catch(() => null);
          if (warn) {
            setTimeout(() => warn.delete().catch(() => {}), 4000);
          }
          return;
        }

        activeCard = await renderConfirmCard(picked.item);
        await interaction.editReply(activeCard).catch(() => {});
      });
    }

    collector.on("collect", async (i) => {
      if (i.customId === "market_pick_modal") {
        const { paged } = currentPoolState();
        if (paged.items.length === 0) {
          return i.deferUpdate().catch(() => {});
        }
        const modal = buildPickNumberModal({
          customId: `market_modal_${i.id}`,
          maxNumber: paged.items.length,
        });
        await i.showModal(modal);
        const submitted = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `market_modal_${i.id}` && m.user.id === user.id,
            time: 45000,
          })
          .catch(() => null);
        if (!submitted) return;

        await submitted.deferUpdate().catch(() => {});
        const rawNumber = submitted.fields.getTextInputValue("item_number");
        const { paged: freshPaged } = currentPoolState();
        const picked = resolveTypedSelection(rawNumber, freshPaged.items);
        if (!picked.ok) {
          return submitted.followUp(
            hidden(
              buildErrorContainerV2({
                title: "Nomor Tidak Valid",
                description: `Masukkan angka antara **1** sampai **${Math.max(1, freshPaged.items.length)}** sesuai daftar barang di halaman aktif.`,
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        activeCard = await renderConfirmCard(picked.item);
        return submitted.editReply(activeCard).catch(() => {});
      }

      await i.deferUpdate();

      if (i.customId === "market_close") {
        stopChatCollector("closed");
        collector.stop("closed");
        return i.editReply(disableContainerV2(activeCard)).catch(() => {});
      }

      if (
        i.customId === "market_back" ||
        i.customId === "market_buy_init" ||
        i.customId === "market_confirm_back"
      ) {
        activeCard = await renderBuyCatalogCard({ withBanner: false });
        return i.editReply(activeCard);
      }

      if (i.customId === "market_page_prev") {
        activePage = Math.max(0, activePage - 1);
        activeCard = await renderBuyCatalogCard({ withBanner: false });
        return i.editReply(activeCard);
      }

      if (i.customId === "market_page_next") {
        activePage += 1;
        activeCard = await renderBuyCatalogCard({ withBanner: false });
        return i.editReply(activeCard);
      }

      if (i.customId === "market_sell_init") {
        activeCard = await sellCard();
        return i.editReply(activeCard);
      }

      if (i.customId === "market_category") {
        activeCategory = i.values[0];
        activePage = 0;
        activeCard = await renderBuyCatalogCard({ withBanner: false });
        return i.editReply(activeCard);
      }

      if (i.customId === "market_confirm_buy") {
        if (!pendingConfirm) {
          activeCard = await renderBuyCatalogCard({ withBanner: false });
          return i.editReply(activeCard);
        }
        const chosen = pendingConfirm;
        pendingConfirm = null;
        await processBuy(i, chosen.encodedValue);
        activeCard = await renderBuyCatalogCard({ withBanner: false });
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
                title: `${e("akward", "😅")} Belum bisa dijual`,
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
              title: `${e("ui_check", "✅")} Terjual!`,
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

    collector.on("end", async (_collected, reason) => {
      stopChatCollector(reason || "ended");
      if (reason === "navigated" || reason === "closed") return;
      if (activeCard) {
        await interaction
          .editReply(disableContainerV2(activeCard))
          .catch(() => {});
      }
    });
  },
};
