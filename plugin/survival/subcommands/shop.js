"use strict";

/**
 * @module shop
 * @description Subcommand /survival shop - Toko desa dengan item catalog dan purchase system.
 *
 * Fitur Utama:
 * - Item catalog pagination
 * - Price display dengan currency type
 * - Purchase validation (saldo, level req)
 * - Atomic inventory write
 */

const { logger } = require("../../../src/managers/logger");

// ============================================================================
// CONSTANTS
// ============================================================================

const path = require("path");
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
const { findPortrait } = require("../../../src/survival/helpers/npcHelpers");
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

const COLLECTOR_MS = 120000;
const PORTRAIT_NAME = "shopkeeper.png";
const MAX_OPTIONS = 25;

function e(name, fallback) {
  return ui.getEmoji(name) || fallback;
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

function portraitOf(npc) {
  const file = findPortrait(npc);
  if (!file) return { files: [], iconURL: null };
  const name = `shopkeeper${path.extname(file) || path.extname(PORTRAIT_NAME)}`;
  return {
    files: [new AttachmentBuilder(file, { name })],
    iconURL: `attachment://${name}`,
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
    if (!interaction.deferred && !interaction.replied) {
      if (typeof interaction.deferUpdate === "function") {
        await interaction.deferUpdate().catch(() => {});
      } else if (typeof interaction.deferReply === "function") {
        await interaction.deferReply().catch(() => {});
      }
    }

    const user = interaction.user;
    const profile = await cacheManager.getUserProfile(user.id);
    const survival = await cacheManager.getUserSurvival(user.id);

    if (survival.currentLocation === "prison")
      return ui.sendError(interaction, "err_sys_58", true);

    const shop = resolveShop(survival.currentLocation);
    if (!shop)
      return ui.sendError(
        interaction,
        "Di sini nggak ada penjual, lho. Coba ke desa atau kota dulu yaa!",
        true,
      );

    const gastonShop = coupons.COUPON_SHOP;
    const npc = npcs[shop.npcId] || { id: shop.npcId, name: shop.shopName };
    const gaston = npcs[gastonShop.npcId] || {
      id: gastonShop.npcId,
      name: gastonShop.shopName,
    };

    const holders = { survival, profile };
    const vars = { nama: user.displayName || user.username };
    const categories = {
      ...shop.categories,
      ...stock.extraCategories(shop.key),
    };

    const shopArt = portraitOf(npc);
    const gastonArt = portraitOf(gaston);

    const currentDay = survival.inGameDay || 1;
    const currentHour = survival.inGameHour || 6;
    const season = getSeason(currentDay);
    const weather = getWeather(currentDay, currentHour);
    const diffConfig = getDifficultyConfig(
      survival.rpg_state?.difficulty || "Normal",
    );

    // Gaston berpindah setiap hari dan hanya buka pada jendela jam tertentu.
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
      return {
        active,
        person: isCoupon ? gaston : npc,
        art: isCoupon ? gastonArt : shopArt,
        currency: currencyHelper.byKind(active.currency),
      };
    }

    async function processBuy(responder, valueToBuy, isCoupon) {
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
              title: `${e("sad", "\uD83D\uDE22")} ${ctx.person.name} menggeleng`,
              description: `> *"${line}"*`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }

      if (!result.isCoupon) {
        shopPurchases[result.itemId] = (shopPurchases[result.itemId] || 0) + 1;
        await cacheManager.mutateUserSurvivalJson(
          user.id,
          "shop_purchases",
          (current) => {
            const map = current && typeof current === "object" ? current : {};
            map[result.itemId] = (map[result.itemId] || 0) + 1;
            return map;
          },
        );
      }

      const freshProfile =
        (await cacheManager.getUserProfile(user.id)) || holders.profile;
      const freshSurvival =
        (await cacheManager.getUserSurvival(user.id)) || holders.survival;
      holders.profile = freshProfile;
      holders.survival = freshSurvival;
      const prog = inspectPlayerProgression(freshSurvival, freshProfile);

      const boughtLine = isCoupon
        ? coupons.say("bought", { ...vars, barang: result.itemName })
        : say(shop.dialog.bought, { ...vars, barang: result.itemName });

      const buyArt = portraitOf(ctx.person);
      const successPayload = buildContainerV2({
        accentColorHex: ui.getColor("success") || "#22c55e",
        authorName: `${ctx.person.name} - ${ctx.person.title || "Penjual"}`,
        title: `${e("cheers", "\uD83E\uDD42")} Transaksi berhasil!`,
        iconURL: buyArt.iconURL || user.displayAvatarURL(),
        files: buyArt.files,
        description: [
          `> *"${boughtLine}"*`,
          "",
          `Kamu membayar ${currencyHelper.format(ctx.currency, result.price)} untuk **${result.itemName}**.`,
          result.effectNote
            ? `\n${e("sparkle", "\u2728")} ${result.effectNote}`
            : "",
          "",
          prog.statusBannerLine,
          `${e("info", "ℹ️")} *${prog.nextMilestoneHint}*`,
        ]
          .filter(Boolean)
          .join("\n"),
        buttonsRow: [
          survivalUI.buildSurvivalActionRow("economy", user.id, {
            exclude: ["shop"],
            survival: freshSurvival,
            profile: freshProfile,
          }),
        ],
        footerText: ui.getFooter("survival"),
      });

      return responder.followUp(successPayload);
    }

    const modeRow = (activeMode = "buy") =>
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("shop_mode_buy")
          .setLabel("Katalog Beli")
          .setEmoji(e("shop_cart", "🛒"))
          .setStyle(
            activeMode === "buy" ? ButtonStyle.Primary : ButtonStyle.Secondary,
          ),
        new ButtonBuilder()
          .setCustomId("shop_mode_sell")
          .setLabel("Jual dari Ransel")
          .setEmoji(ui.parseEmoji(ui.getEmoji("rpg_moneybag")))
          .setStyle(
            activeMode === "sell" ? ButtonStyle.Success : ButtonStyle.Secondary,
          ),
      );

    const categoryRow = () => {
      const options = Object.entries(categories).map(([value, label]) => ({
        label,
        value,
      }));
      if (gastonOpen) {
        Object.entries(coupons.availableCategories()).forEach(
          ([key, label]) => {
            options.push({
              label: `Kios Gaston: ${label}`.substring(0, 100),
              description: "Dibayar dengan Voucher Beasiswa (VB)",
              value: purchase.COUPON_PREFIX + key,
            });
          },
        );
      }
      return new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("shop_category")
          .setPlaceholder("Mau lihat dagangan yang mana?")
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
        iconURL: ctx.art.iconURL || user.displayAvatarURL(),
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
            const inspectPayload = buildContainerV2({
              accentColorHex: itemData.tierColor || "#38BDF8",
              authorName: `${npc.name} - Inspeksi Item`,
              title: `${ui.getEmoji("ui_search")} Hologram: ${itemData.name}`,
              bannerAttachmentName: "item_card.png",
              description: [
                `> *"${itemData.description || "Tidak ada deskripsi."}"*`,
                "",
                `• **Kategori:** ${String(itemData.category).toUpperCase()}`,
                `• **Tier:** T${itemData.tier || 1} (${itemData.rarity || "Common"})`,
                `• **Harga Beli (${shop.shopName}):** ${displayPrice.toLocaleString("id-ID")} ${shopCur.short}`,
                `• **Estimasi Harga Jual:** ${sellVal.toLocaleString("id-ID")} SC`,
              ].join("\n"),
              files: [file],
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
      await processBuy(interaction, targetItem, isCoupon);

      const openPayload = shopPayload(
        `${e("shop_cart", "🛒")} ${shop.shopName}`,
        say(shop.dialog.greet, vars),
        `\n*Buka menu di bawah untuk melihat barang lainnya.*`,
        false,
        [modeRow("buy"), categoryRow(), navActionRow()],
      );
      return interaction.editReply(openPayload);
    }

    const renderSellView = async () => {
      const freshProfile = await cacheManager.getUserProfile(user.id);
      const freshSurvival = await cacheManager.getUserSurvival(user.id);
      holders.profile = freshProfile;
      holders.survival = freshSurvival;

      const sellable = market.sellableFrom(
        freshProfile?.inventory,
        freshSurvival,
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

    const gastonNote = gastonOpen
      ? `\n${e("coupon", "🎟️")} *Psst, Gaston sedang menggelar tikar di sini! Kios kuponnya ada di daftar paling bawah.*`
      : `\n${e("npc_talk", "💬")} *${coupons.rumor(currentDay)}*`;

    const openPayload = shopPayload(
      `${e("shop_cart", "🛒")} ${shop.shopName}`,
      say(shop.dialog.greet, vars),
      `\n*Harga bergerak mengikuti cuaca, musim, dan seberapa sering kamu membeli barang yang sama bulan ini.*${gastonNote}`,
      false,
      [modeRow("buy"), categoryRow(), navActionRow()],
    );

    let activePayload = openPayload;
    const response = await interaction.editReply(activePayload);

    const collector = response.createMessageComponentCollector({
      filter: (i) => i.user.id === user.id,
      time: COLLECTOR_MS,
    });

    let activeIsCoupon = false;

    collector.on("collect", async (i) => {
      await i.deferUpdate();

      if (i.customId === "shop_mode_buy") {
        const freshProfile = await cacheManager.getUserProfile(user.id);
        const freshSurvival = await cacheManager.getUserSurvival(user.id);
        holders.profile = freshProfile;
        holders.survival = freshSurvival;

        const mainPayload = shopPayload(
          `${e("shop_cart", "🛒")} ${shop.shopName}`,
          say(shop.dialog.greet, vars),
          `\n*Harga bergerak mengikuti cuaca, musim, dan seberapa sering kamu membeli barang yang sama bulan ini.*${gastonNote}`,
          false,
          [modeRow("buy"), categoryRow(), navActionRow()],
        );
        activePayload = mainPayload;
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_mode_sell") {
        activePayload = await renderSellView();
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
                title: `${e("sad", "😢")} Belum bisa dijual`,
                description:
                  result.reason === "inventory_unconfirmed"
                    ? "Status penjualan belum dapat dipastikan. Jangan ulangi transaksi; hubungi pengelola untuk pemeriksaan."
                    : "Barangnya sudah tidak ada di ranselmu, atau tidak ada yang mau membelinya.",
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }

        const freshProfile = await cacheManager.getUserProfile(user.id);
        const freshSurvival = await cacheManager.getUserSurvival(user.id);
        holders.profile = freshProfile;
        holders.survival = freshSurvival;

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

      if (i.customId === "shop_category") {
        const raw = i.values[0];
        activeIsCoupon = purchase.isCouponCategory(raw);

        if (activeIsCoupon && !gastonOpen) {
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

        const ctx = contextOf(activeIsCoupon);
        const category = activeIsCoupon ? purchase.couponCategoryOf(raw) : raw;
        const label = activeIsCoupon
          ? coupons.CATEGORIES[category]
          : categories[category];

        const pool = activeIsCoupon
          ? coupons.stockByCategory(category)
          : stock.stockForShop(shop.key, category);

        if (pool.length === 0) {
          const emptyPayload = shopPayload(
            `${e("shop_cart", "🛒")} ${label}`,
            "Aduh, yang itu sedang kosong. Stoknya belum datang dari pemasok.",
            "",
            activeIsCoupon,
            [modeRow("buy"), categoryRow(), navActionRow()],
          );
          activePayload = emptyPayload;
          return i.editReply(activePayload);
        }

        const buyRow = new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId("shop_buy")
            .setPlaceholder(`Beli dari ${label}...`)
            .addOptions(
              pool.slice(0, MAX_OPTIONS).map((it) => {
                const finalPrice = activeIsCoupon
                  ? Number(it.couponPrice)
                  : priceOf(it);
                const note = activeIsCoupon
                  ? `${finalPrice} ${ctx.currency.short} • ${it.rarity || "Langka"}`
                  : `${finalPrice.toLocaleString("id-ID")} ${ctx.currency.short} • inflasi ${(shopPurchases[it.id] || 0) * 10}%`;
                return {
                  label: it.name.substring(0, 100),
                  description: note.substring(0, 100),
                  value: purchase.encodeChoice(
                    it.id,
                    finalPrice,
                    activeIsCoupon,
                  ),
                };
              }),
            ),
        );

        const dialogue = activeIsCoupon
          ? coupons.say("browse", vars)
          : say(shop.dialog.browse, vars);

        const listPayload = shopPayload(
          `${e(activeIsCoupon ? "coupon" : "shop_cart", "🛒")} ${label}`,
          dialogue,
          "",
          activeIsCoupon,
          [modeRow("buy"), categoryRow(), buyRow, navActionRow()],
        );
        activePayload = listPayload;
        return i.editReply(activePayload);
      }

      if (i.customId === "shop_buy") {
        await processBuy(i, i.values[0], activeIsCoupon);
        const freshProfile = await cacheManager.getUserProfile(user.id);
        const freshSurvival = await cacheManager.getUserSurvival(user.id);
        holders.profile = freshProfile;
        holders.survival = freshSurvival;
      }
    });

    collector.on("end", async (collected, reason) => {
      if (reason === "navigated") return;
      if (activePayload) {
        await interaction
          .editReply(disableContainerV2(activePayload))
          .catch(() => {});
      }
    });
  },
};
