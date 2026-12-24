"use strict";

/**
 * @module shop
 * @description Subcommand /survival shop - Toko regional berhalaman dengan ketik angka & konfirmasi.
 *
 * Fitur Utama:
 * - Katalog berhalaman ala /help (deskripsi utuh + statistik + emoji objek kustom)
 * - Pilihan kategori wilayah + kios kupon keliling Gaston
 * - Pembelian cepat via ketik angka di chat atau tombol Pilih Nomor (Modal)
 * - Kontainer Konfirmasi Pembelian sebelum transaksi atomik dijalankan
 * - Potret NPC penjaga toko selalu terpasang segar (tidak pernah avatar pemain)
 */

const { logger } = require("../../../src/managers/logger");

// ============================================================================
// CONSTANTS
// ============================================================================

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  AttachmentBuilder,
  MessageFlags,
} = require("discord.js");

const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const items = require("../../../src/survival/data/items");
const npcs = require("../../../src/survival/data/npcs");
const market = require("../../../src/survival/helpers/marketStock");
const { resolveShop, say } = require("../../../src/survival/data/shopkeepers");
const stock = require("../../../src/survival/data/shopStock");
const coupons = require("../../../src/survival/helpers/shopCoupon");
const purchase = require("../../../src/survival/helpers/shopPurchase");
const currencyHelper = require("../../../src/survival/engines/currency");
const {
  getSeason,
  getWeather,
  getShopMultiplier,
} = require("../../../src/survival/helpers/survivalTime");
const {
  getDifficultyConfig,
} = require("../../../src/survival/helpers/difficultyHelper");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const canvasWorkerPool = require("../../../src/canvas/canvasWorkerPool");
const { CATALOG_BY_ID } = require("../../../src/survival/data/items_catalog");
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
  buildQuantityModal,
  buildQuantityRow,
  buildPurchaseConfirmPayload,
} = require("../../../src/survival/helpers/shopCatalogView");

const COLLECTOR_MS = 120000;
const MAX_OPTIONS = 25;
const ITEMS_PER_PAGE = 6;

function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
}

function safeParseButtonEmoji(name, fallback) {
  return ui.parseEmoji(ui.getEmoji(name) || fallback) || { name: fallback };
}

function shopPrice(item, weather, season, shopPurchases, diffConfig) {
  const flat =
    item.id.startsWith("prop_") ||
    item.id.startsWith("veh_") ||
    item.category === "pass";
  const multiplier = flat ? 1 : getShopMultiplier(item, weather, season);
  const bought = shopPurchases[item.id] || 0;
  let price = Math.floor(item.price * multiplier * (1 + bought * 0.1));
  if (diffConfig.extreme) price = Math.floor(price * 1.5);
  return price;
}

function ephemeral(payload) {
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
    const shop = resolveShop(survival.currentLocation);
    if (!shop) return safeRespond(interaction, []);

    const currentDay = survival.inGameDay || 1;
    const currentHour = survival.inGameHour || 6;
    const season = getSeason(currentDay);
    const weather = getWeather(currentDay, currentHour);
    const shopPurchases = survival.shop_purchases || {};
    const diffConfig = getDifficultyConfig(
      survival.rpg_state?.difficulty || "Normal",
    );

    const available = [];
    const shopCurrency = currencyHelper.byKind(shop.currency);
    const categories = {
      ...shop.categories,
      ...stock.extraCategories(shop.key),
    };

    for (const cat of Object.keys(categories)) {
      const pool = stock.stockForShop(shop.key, cat);

      pool.forEach((it) => {
        const finalPrice = shopPrice(
          it,
          weather,
          season,
          shopPurchases,
          diffConfig,
        );
        available.push(
          choice(
            `${it.name} (${finalPrice.toLocaleString("id-ID")} ${shopCurrency.short})`,
            purchase.encodeChoice(it.id, finalPrice, false),
          ),
        );
      });
    }

    if (coupons.isOpen(survival.currentLocation, currentDay, currentHour)) {
      Object.keys(coupons.CATEGORIES).forEach((cat) => {
        coupons.stockByCategory(cat).forEach((it) => {
          available.push(
            choice(
              `🎟️ ${it.name} (${it.couponPrice} Kupon)`,
              purchase.encodeChoice(it.id, it.couponPrice, true),
            ),
          );
        });
      });
    }

    return safeRespond(interaction, fuzzyFilter(available, focusedValue, 25));
  },

  /**
   * Handler utama untuk command /survival shop
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const profile = await cacheManager.getUserProfile(user.id);
    const survival = await cacheManager.getUserSurvival(user.id);

    const shop = resolveShop(survival.currentLocation);
    if (!shop) {
      return ui.sendError(interaction, "err_sys_15", true);
    }

    const gastonShop = coupons.COUPON_SHOP;
    const npc = npcs[shop.npcId] || {
      id: shop.npcId,
      name: "Penjaga Toko",
      title: shop.shopName,
      image: "pak_damar.png",
    };
    const gaston = npcs[gastonShop.npcId] || {
      id: "gaston",
      name: "Gaston",
      title: gastonShop.shopName,
      image: "gaston.png",
    };

    const holders = { survival, profile };
    const vars = { nama: user.displayName || user.username };
    const categories = {
      ...shop.categories,
      ...stock.extraCategories(shop.key),
    };

    const currentDay = survival.inGameDay || 1;
    const currentHour = survival.inGameHour || 6;
    const season = getSeason(currentDay);
    const weather = getWeather(currentDay, currentHour);
    const diffConfig = getDifficultyConfig(
      survival.rpg_state?.difficulty || "Normal",
    );

    const gastonOpen = coupons.isOpen(
      survival.currentLocation,
      currentDay,
      currentHour,
    );

    let shopPurchases = survival.shop_purchases || {};
    if (currentDay >= (survival.shop_last_reset_day || 1) + 30) {
      shopPurchases = {};
      await cacheManager.mutateUserSurvivalJson(
        user.id,
        "shop_purchases",
        () => ({}),
      );
      await cacheManager.updateUserSurvival(user.id, {
        shop_last_reset_day: currentDay,
      });
    }

    function priceOf(item) {
      return shopPrice(item, weather, season, shopPurchases, diffConfig);
    }

    function contextOf(isCoupon) {
      const active = isCoupon ? gastonShop : shop;
      const person = isCoupon ? gaston : npc;
      return {
        active,
        person,
        art: createFreshPortraitAttachment(person),
        currency: currencyHelper.byKind(active.currency),
      };
    }

    async function refreshHolders() {
      const [freshProfile, freshSurvival] = await Promise.all([
        cacheManager.getUserProfile(user.id),
        cacheManager.getUserSurvival(user.id),
      ]);
      if (freshProfile) holders.profile = freshProfile;
      if (freshSurvival) {
        holders.survival = freshSurvival;
        shopPurchases = freshSurvival.shop_purchases || shopPurchases;
      }
    }

    async function executePurchase(
      responder,
      valueToBuy,
      isCoupon,
      quantity = 1,
    ) {
      const ctx = contextOf(isCoupon);
      const verified = purchase.verifyChoice({
        value: valueToBuy,
        isCoupon,
        categories,
        shopKey: shop.key,
        gastonOpen,
        priceOf,
      });
      if (!verified) {
        return responder.followUp(
          ephemeral(
            buildErrorContainerV2({
              title: "Barang tidak tersedia",
              description:
                "Pilihan ini tidak tersedia di toko saat ini. Buka kembali daftar barang dan coba lagi.",
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      const result = await purchase.buy({
        userId: user.id,
        value: verified.value,
        currency: ctx.currency,
        requestId: responder.id,
        quantity,
      });

      if (!result.ok) {
        if (
          result.reason === "operation_failed" ||
          result.reason === "transaction_unconfirmed"
        ) {
          return responder.followUp(
            ephemeral(
              buildErrorContainerV2({
                title: "Transaksi belum berhasil",
                description: `Status barang dan saldo belum dapat dipastikan; refund otomatis tidak dijalankan. Jangan ulangi transaksi. Hubungi pengelola untuk pemeriksaan.${result.reference ? `\nReferensi: \`${result.reference}\`` : ""}`,
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        const kurang = `${(result.shortage || 0).toLocaleString("id-ID")} ${ctx.currency.name}`;
        const line = isCoupon
          ? coupons.say("broke", { ...vars, kurang })
          : say(shop.dialog.broke, { ...vars, kurang });
        return responder.followUp(
          ephemeral(
            buildErrorContainerV2({
              title: `${e("akward", "😅")} ${ctx.person.name} menggeleng`,
              description: `> *"${line}"*`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }

      if (
        !isCoupon &&
        !result.itemId.startsWith("prop_") &&
        !result.itemId.startsWith("veh_")
      ) {
        shopPurchases[result.itemId] = (shopPurchases[result.itemId] || 0) + 1;
        await cacheManager.mutateUserSurvivalJson(
          user.id,
          "shop_purchases",
          (cur) => {
            const next = cur && typeof cur === "object" ? { ...cur } : {};
            next[result.itemId] = (next[result.itemId] || 0) + 1;
            return next;
          },
        );
      }

      await refreshHolders();

      const freshBalance = currencyHelper.balanceOf(ctx.currency, holders);
      const line = isCoupon
        ? coupons.say("bought", { ...vars, barang: result.itemName })
        : say(shop.dialog.bought, { ...vars, barang: result.itemName });

      const prog = inspectPlayerProgression(holders.survival, holders.profile);
      const art = createFreshPortraitAttachment(ctx.person);

      return responder.followUp(
        ephemeral(
          buildContainerV2({
            accentColorHex: ui.getColor("success") || "#22c55e",
            authorName: `${ctx.person.name} - ${ctx.person.title || "Penjual"}`,
            title: `${e("ui_check", "✅")} Pembelian selesai`,
            iconURL: art.iconURL,
            description: [
              `> *"${line}"*`,
              "",
              `Kamu membeli **${result.quantity || 1}x ${result.itemName}** seharga **${result.price.toLocaleString("id-ID")} ${ctx.currency.name}**.`,
              `${currencyHelper.emojiOf(ctx.currency)} Sisa saldo: **${freshBalance.toLocaleString("id-ID")} ${ctx.currency.name}**`,
              result.effectNote ? `\n${result.effectNote}` : "",
              "",
              prog.statusBannerLine,
              `${e("info", "ℹ️")} *${prog.nextMilestoneHint}*`,
            ]
              .filter(Boolean)
              .join("\n"),
            files: art.files,
            buttonsRow: [
              survivalUI.buildSurvivalActionRow("economy", user.id, {
                exclude: ["shop"],
                survival: holders.survival,
                profile: holders.profile,
              }),
            ],
            footerText: ui.getFooter("survival"),
          }),
        ),
      );
    }

    const modeRow = (activeMode = "buy") =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("shop_mode_buy")
          .setLabel("Katalog Beli")
          .setEmoji(safeParseButtonEmoji("ui_cart", "🛒"))
          .setStyle(
            activeMode === "buy" ? ButtonStyle.Primary : ButtonStyle.Secondary,
          ),
        new ButtonBuilder()
          .setCustomId("shop_mode_sell")
          .setLabel("Jual dari Ransel")
          .setEmoji(safeParseButtonEmoji("rpg_moneybag", "💰"))
          .setStyle(
            activeMode === "sell" ? ButtonStyle.Success : ButtonStyle.Secondary,
          ),
      );

    const categoryKeys = Object.keys(categories);
    let activeCategoryKey = categoryKeys[0] || "consumable";
    let activeIsCoupon = false;
    let activePage = 0;
    let viewMode = "buy"; // "buy" | "sell" | "confirm"
    let pendingConfirm = null;

    const categoryRow = () => {
      const options = Object.entries(categories).map(([value, label]) => ({
        label: String(label).substring(0, 100),
        value,
        default: !activeIsCoupon && value === activeCategoryKey,
      }));
      if (gastonOpen) {
        Object.entries(coupons.availableCategories()).forEach(
          ([key, label]) => {
            options.push({
              label: `Kios Gaston: ${label}`.substring(0, 100),
              description: "Dibayar dengan Voucher Beasiswa (VB)",
              value: purchase.COUPON_PREFIX + key,
              default: activeIsCoupon && key === activeCategoryKey,
            });
          },
        );
      }
      return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("shop_category")
          .setPlaceholder("Pilih kategori dagangan...")
          .addOptions(options.slice(0, MAX_OPTIONS)),
      );
    };

    const navActionRow = () =>
      survivalUI.buildSurvivalActionRow("economy", user.id, {
        exclude: ["shop"],
        survival: holders.survival,
        profile: holders.profile,
      });

    function shopPayload(
      title,
      dialogue,
      extra = "",
      isCoupon = false,
      rows = [],
    ) {
      const ctx = contextOf(isCoupon);
      const balance = currencyHelper.balanceOf(ctx.currency, holders);
      const prog = inspectPlayerProgression(holders.survival, holders.profile);
      return buildContainerV2({
        accentColorHex: ctx.active.accentColorHex,
        authorName: `${ctx.person.name} - ${ctx.person.title || "Penjual"}`,
        title,
        iconURL: ctx.art.iconURL,
        description: [
          `> *"${dialogue}"*`,
          "",
          `${e("lokasi", "📍")} **${ctx.active.shopName}** - Musim **${season.name}** ${season.emoji}, cuaca **${weather.name}** ${weather.emoji}.`,
          `${currencyHelper.emojiOf(ctx.currency)} Saldomu: **${balance.toLocaleString("id-ID")} ${ctx.currency.name}**`,
          `📅 Hari ke-**${prog.inGameDay}** \u2022 ${prog.hasVehicle ? `🚲 ${prog.vehicleLabel}` : "🚶 Jalan Kaki"}`,
          extra,
        ]
          .filter(Boolean)
          .join("\n"),
        files: ctx.art.files,
        buttonsRow: rows,
        footerText: ui.getFooter("survival"),
      });
    }

    function currentPoolState() {
      const pool = activeIsCoupon
        ? coupons.stockByCategory(activeCategoryKey)
        : stock.stockForShop(shop.key, activeCategoryKey);
      const paged = paginateCatalog(pool, activePage, ITEMS_PER_PAGE);
      activePage = paged.page;
      return { pool, paged };
    }

    const gastonNote = gastonOpen
      ? `${e("mod_ticket", "🎟️")} *Gaston sedang membuka lapak! Pilih kategori Kios Gaston di dropdown bawah.*`
      : `${e("npc_talk", "💬")} *${coupons.rumor(currentDay)}*`;

    function renderCatalogView() {
      viewMode = "buy";
      pendingConfirm = null;
      const ctx = contextOf(activeIsCoupon);
      const { paged } = currentPoolState();
      const catLabel = activeIsCoupon
        ? coupons.CATEGORIES[activeCategoryKey]
        : categories[activeCategoryKey];
      const dialogue = activeIsCoupon
        ? coupons.say("browse", vars)
        : say(shop.dialog.browse, vars);

      const listBody = formatCatalogPageBody({
        pageItems: paged.items,
        currencyShort: ctx.currency.short,
        getPrice: (it) =>
          activeIsCoupon ? Number(it.couponPrice) : priceOf(it),
        getBadgeNote: (it) => {
          if (activeIsCoupon) return it.rarity || "Langka";
          const inf = (shopPurchases[it.id] || 0) * 10;
          return inf > 0 ? `inflasi +${inf}%` : "";
        },
        page: paged.page,
        totalPages: paged.totalPages,
      });

      const bodyExtra = [
        "",
        `**${e("ui_cart", "🛒")} ${catLabel}** (${paged.totalItems} barang)`,
        listBody,
        gastonNote,
      ].join("\n");

      const pageRow = buildCatalogPaginationRow({
        prefix: "shop",
        page: paged.page,
        totalPages: paged.totalPages,
        itemCount: paged.items.length,
      });

      return shopPayload(
        `${e(activeIsCoupon ? "mod_ticket" : "shop_cart", "🛒")} ${ctx.active.shopName}`,
        dialogue,
        bodyExtra,
        activeIsCoupon,
        [modeRow("buy"), categoryRow(), pageRow, navActionRow()],
      );
    }

    function renderConfirmView(entry, initialQty = 1) {
      viewMode = "confirm";
      const ctx = contextOf(activeIsCoupon);
      const finalPrice = activeIsCoupon
        ? Number(entry.couponPrice)
        : priceOf(entry);
      const balance = currencyHelper.balanceOf(ctx.currency, holders);
      const inflationPct = activeIsCoupon
        ? 0
        : (shopPurchases[entry.id] || 0) * 10;
      const canBulk =
        !entry.id.startsWith("prop_") &&
        !entry.id.startsWith("veh_") &&
        !(activeIsCoupon && entry.effect);
      const safeQty = canBulk
        ? Math.max(1, Math.min(99, Math.floor(Number(initialQty) || 1)))
        : 1;

      pendingConfirm = {
        item: entry,
        price: finalPrice,
        quantity: safeQty,
        canBulk,
        isCoupon: activeIsCoupon,
        encodedValue: purchase.encodeChoice(
          entry.id,
          finalPrice,
          activeIsCoupon,
        ),
      };

      const qtyRow = canBulk
        ? buildQuantityRow({
            prefix: "shop",
            currentQty: safeQty,
            presets: [1, 5, 10],
            maxQty: 99,
          })
        : null;

      return buildPurchaseConfirmPayload({
        accentColorHex: ctx.active.accentColorHex,
        npc: ctx.person,
        authorLabel: `${ctx.person.name} - ${ctx.person.title || "Penjual"}`,
        shopName: ctx.active.shopName,
        item: entry,
        price: finalPrice,
        currency: ctx.currency,
        balance,
        inflationPct,
        quantity: safeQty,
        qtyRow,
        confirmCustomId: "shop_confirm_buy",
        backCustomId: "shop_confirm_back",
        closeCustomId: "shop_close",
        footerText: ui.getFooter("survival"),
      });
    }

    // Jalur slash dengan opsi item langsung (beli atau inspeksi hologram)
    const targetItem = interaction.options?.getString?.("item") || null;
    const targetAksi = interaction.options?.getString?.("aksi") || "buy";

    if (targetItem) {
      if (targetAksi === "inspect") {
        const decoded = purchase.decodeChoice(targetItem);
        const itemId = decoded.itemId || targetItem;
        const itemData =
          CATALOG_BY_ID.get(itemId) ||
          items.find((it) => it && it.id === itemId);

        if (itemData) {
          try {
            const shopCur = currencyHelper.byKind(shop.currency);
            const regionalOverride = stock.priceOverrideFor(shop.key, itemId);
            const displayPrice =
              regionalOverride !== null
                ? regionalOverride
                : itemData.price || 0;
            const sellVal =
              itemData.sellPrice ||
              Math.floor((Number(displayPrice) || 0) * 0.5);
            const cardBuffer = await canvasWorkerPool.runTask(
              "renderItemCard",
              { ...itemData, price: displayPrice },
            );
            const file = new AttachmentBuilder(cardBuffer, {
              name: "item_card.png",
            });
            const portrait = createFreshPortraitAttachment(npc);
            const inspectPayload = buildContainerV2({
              accentColorHex: itemData.tierColor || "#38BDF8",
              authorName: `${npc.name} - Inspeksi Item`,
              title: `${ui.getEmoji("ui_search")} Hologram: ${itemData.name}`,
              iconURL: portrait.iconURL,
              bannerAttachmentName: "item_card.png",
              description: [
                `> *"${itemData.description || "Tidak ada deskripsi."}"*`,
                "",
                `• **Kategori:** ${String(itemData.category).toUpperCase()}`,
                `• **Tier:** T${itemData.tier || 1} (${itemData.rarity || "Common"})`,
                `• **Harga Beli (${shop.shopName}):** ${displayPrice.toLocaleString("id-ID")} ${shopCur.short}`,
                `• **Estimasi Harga Jual:** ${sellVal.toLocaleString("id-ID")} SC`,
              ].join("\n"),
              files: [...portrait.files, file],
              buttonsRow: [modeRow("buy"), categoryRow(), navActionRow()],
              footerText: ui.getFooter("survival"),
            });
            return interaction.editReply(inspectPayload);
          } catch (err) {
            logger.warn(
              "[shop:execute] Render visual canvas atau pemuatan aset gagal: " +
                (err?.message || err),
            );
          }
        }
      }

      const { isCoupon } = purchase.decodeChoice(targetItem);
      await executePurchase(interaction, targetItem, isCoupon);
      return interaction.editReply(renderCatalogView());
    }

    const renderSellView = async () => {
      viewMode = "sell";
      pendingConfirm = null;
      await refreshHolders();

      const sellable = market.sellableFrom(
        holders.profile?.inventory,
        holders.survival,
      );

      if (sellable.length === 0) {
        return shopPayload(
          `${ui.getEmoji("rpg_moneybag")} ${shop.shopName} - Jual dari Ransel`,
          `Belum ada barang di ranselmu yang bisa kujual-belikan, ${vars.nama}.`,
          `\n*Kumpulkan hasil tebang pohon, memancing, menambang, atau panen untuk ditukarkan ke sini!*`,
          false,
          [modeRow("sell"), navActionRow()],
        );
      }

      const bonusNote =
        sellable[0].multiplier > 1
          ? `\n${e("ai_sparkle", "✨")} **Sarung Tangan Midas aktif!** Harga jualmu naik **${Math.round((sellable[0].multiplier - 1) * 100)}%**.`
          : "";

      const sellSelectMenu = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("shop_sell_pick")
          .setPlaceholder("Pilih barang yang ingin kamu jual...")
          .addOptions(
            sellable.slice(0, MAX_OPTIONS).map((it) => ({
              label: `${it.name} (x${it.amount})`.substring(0, 100),
              description:
                `${it.unitPrice.toLocaleString("id-ID")} SC per unit`.substring(
                  0,
                  100,
                ),
              value: market.encode(it.id, it.unitPrice, it.amount),
            })),
          ),
      );

      return shopPayload(
        `${ui.getEmoji("rpg_moneybag")} ${shop.shopName} - Jual dari Ransel`,
        `Mau jual hasil petualangan yang mana hari ini, ${vars.nama}? Kubayar tunai pakai SC!`,
        bonusNote,
        false,
        [modeRow("sell"), sellSelectMenu, navActionRow()],
      );
    };

    let activePayload = renderCatalogView();
    const response = await interaction.editReply(activePayload);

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
          // Abaikan bila collector sudah berakhir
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
          /^\d{1,3}(?:[\sxX*]+\d{1,2})?$/.test(
            String(msg.content || "").trim(),
          ),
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
              content: `<@${user.id}> Angka harus antara **1** sampai **${Math.max(1, paged.items.length)}** sesuai daftar di halaman ini (contoh: \`1\` atau \`1 5\`).`,
            })
            .catch(() => null);
          if (warn) {
            setTimeout(() => warn.delete().catch(() => {}), 4000);
          }
          return;
        }

        await refreshHolders();
        activePayload = renderConfirmView(picked.item, picked.quantity || 1);
        await interaction.editReply(activePayload).catch(() => {});
      });
    }

    collector.on("collect", async (i) => {
      if (i.customId === "shop_pick_modal") {
        const { paged } = currentPoolState();
        if (paged.items.length === 0) {
          return i.deferUpdate().catch(() => {});
        }
        const modal = buildPickNumberModal({
          customId: `shop_modal_${i.id}`,
          maxNumber: paged.items.length,
        });
        await i.showModal(modal);
        const submitted = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `shop_modal_${i.id}` && m.user.id === user.id,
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
            ephemeral(
              buildErrorContainerV2({
                title: "Nomor Tidak Valid",
                description: `Masukkan angka antara **1** sampai **${Math.max(1, freshPaged.items.length)}** sesuai daftar barang di halaman aktif.`,
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        await refreshHolders();
        activePayload = renderConfirmView(picked.item, picked.quantity || 1);
        return submitted.editReply(activePayload).catch(() => {});
      }

      if (i.customId === "shop_qty_modal") {
        if (!pendingConfirm || !pendingConfirm.canBulk) {
          return i.deferUpdate().catch(() => {});
        }
        const modal = buildQuantityModal({
          customId: `shop_qty_submit_${i.id}`,
          title: "Atur Jumlah Beli",
          label: "Masukkan jumlah pembelian (1 - 99)",
          placeholder: "Contoh: 5",
          currentQty: pendingConfirm.quantity,
          maxQty: 99,
        });
        await i.showModal(modal);
        const submitted = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `shop_qty_submit_${i.id}` && m.user.id === user.id,
            time: 45000,
          })
          .catch(() => null);
        if (!submitted) return;

        await submitted.deferUpdate().catch(() => {});
        const rawQty = String(
          submitted.fields.getTextInputValue("item_qty") || "",
        ).trim();
        const parsedQty = /^\d+$/.test(rawQty)
          ? Number.parseInt(rawQty, 10)
          : NaN;
        if (
          !Number.isSafeInteger(parsedQty) ||
          parsedQty < 1 ||
          parsedQty > 99
        ) {
          return submitted.followUp(
            ephemeral(
              buildErrorContainerV2({
                title: "Jumlah Tidak Valid",
                description:
                  "Masukkan angka jumlah antara **1** sampai **99**.",
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        await refreshHolders();
        activePayload = renderConfirmView(pendingConfirm.item, parsedQty);
        return submitted.editReply(activePayload).catch(() => {});
      }

      await i.deferUpdate();

      if (
        i.customId === "shop_qty_1" ||
        i.customId === "shop_qty_5" ||
        i.customId === "shop_qty_10"
      ) {
        if (!pendingConfirm || !pendingConfirm.canBulk) {
          activePayload = renderCatalogView();
          return i.editReply(activePayload);
        }
        const nextQty = Number.parseInt(i.customId.split("_").pop(), 10) || 1;
        await refreshHolders();
        activePayload = renderConfirmView(pendingConfirm.item, nextQty);
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_close") {
        stopChatCollector("closed");
        collector.stop("closed");
        const closedPayload = disableContainerV2(activePayload);
        return i.editReply(closedPayload).catch(() => {});
      }

      if (
        i.customId === "shop_mode_buy" ||
        i.customId === "shop_confirm_back"
      ) {
        await refreshHolders();
        activePayload = renderCatalogView();
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_mode_sell") {
        activePayload = await renderSellView();
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_page_prev") {
        activePage = Math.max(0, activePage - 1);
        activePayload = renderCatalogView();
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_page_next") {
        activePage += 1;
        activePayload = renderCatalogView();
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_category") {
        const raw = i.values[0];
        const nextIsCoupon = purchase.isCouponCategory(raw);

        if (nextIsCoupon && !gastonOpen) {
          return i.followUp(
            ephemeral(
              buildErrorContainerV2({
                title: `${e("npc_talk", "💬")} Gaston sudah pergi`,
                description: coupons.rumor(currentDay),
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }

        activeIsCoupon = nextIsCoupon;
        activeCategoryKey = nextIsCoupon ? purchase.couponCategoryOf(raw) : raw;
        activePage = 0;
        activePayload = renderCatalogView();
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_confirm_buy") {
        if (!pendingConfirm) {
          activePayload = renderCatalogView();
          return i.editReply(activePayload);
        }
        const chosen = pendingConfirm;
        pendingConfirm = null;
        await executePurchase(
          i,
          chosen.encodedValue,
          chosen.isCoupon,
          chosen.quantity || 1,
        );
        await refreshHolders();
        activePayload = renderCatalogView();
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_sell_pick") {
        const { itemId, value, amount } = market.decode(i.values[0]);
        const item = market.findItem(itemId);

        const confirmRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`shop_sell_one|${itemId}`)
            .setLabel("Jual 1")
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`shop_sell_all|${itemId}`)
            .setLabel("Jual Semua")
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId("shop_mode_sell")
            .setLabel("Kembali")
            .setStyle(ButtonStyle.Secondary),
        );

        activePayload = shopPayload(
          `${ui.getEmoji("rpg_moneybag")} Konfirmasi Penjualan`,
          `Barang: **${item ? item.name : itemId}**\nJumlah di ransel: **${amount} unit**\nHarga per unit: **${value.toLocaleString("id-ID")} SC**\n\nMau dijual 1 unit dulu atau semuanya sekaligus?`,
          "",
          false,
          [confirmRow],
        );
        return i.editReply(activePayload);
      }

      if (
        i.customId.startsWith("shop_sell_one|") ||
        i.customId.startsWith("shop_sell_all|")
      ) {
        const sellAll = i.customId.startsWith("shop_sell_all|");
        const itemId = i.customId.split("|")[1];
        const result = await market.sell(user.id, itemId, sellAll);

        if (!result.ok) {
          return i.followUp(
            ephemeral(
              buildErrorContainerV2({
                title: `${e("akward", "😅")} Belum bisa dijual`,
                description:
                  result.reason === "inventory_unconfirmed"
                    ? "Status penjualan belum dapat dipastikan. Jangan ulangi transaksi; hubungi pengelola untuk pemeriksaan."
                    : "Barangnya sudah tidak ada di ranselmu, atau tidak ada yang mau membelinya.",
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }

        await refreshHolders();

        await i.followUp(
          ephemeral(
            buildContainerV2({
              accentColorHex: ui.getColor("success") || "#22c55e",
              title: `${ui.getEmoji("rpg_moneybag")} Penjualan Berhasil!`,
              description: [
                `Kamu berhasil menjual **${result.qty}x ${result.itemName}** seharga **${result.earned.toLocaleString("id-ID")} SC**!`,
                `Dompetmu sekarang: \`${result.balance.toLocaleString("id-ID")} SC\``,
              ].join("\n"),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );

        activePayload = await renderSellView();
        return i.editReply(activePayload);
      }
    });

    collector.on("end", async (_collected, reason) => {
      stopChatCollector(reason || "ended");
      if (reason === "navigated" || reason === "closed") return;
      if (activePayload) {
        await interaction
          .editReply(disableContainerV2(activePayload))
          .catch(() => {});
      }
    });
  },
};
