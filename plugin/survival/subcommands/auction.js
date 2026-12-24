"use strict";

/**
 * @module auction
 * @description Subcommand /survival economy auction - Bursa Lelang & Transfer P2P Terpadu.
 *
 * Fitur Utama:
 * - Katalog berhalaman 6 item/halaman (Bursa Aktif, Pasang Lelang, Lelangku/Klaim, Transfer SC P2P)
 * - Perbaikan enum DB market_auctions ("nsf" <-> SC, "coin" <-> PD)
 * - Validasi atomik takeItemsAtomic().ok (mencegah duplikasi barang)
 * - Settlement ganda atomik saat klaim (penjual dibayar & pemenang dapat barang secara serentak)
 * - Autocomplete memakai kolom auc.id yang valid
 */

const crypto = require("crypto");
const { randomInt } = require("node:crypto");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require("discord.js");
const { Op } = require("sequelize");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const MarketAuction = require("../../../src/models/MarketAuction");
const cacheManager = require("../../../src/managers/cacheManager");
const ui = require("../../../src/config/ui");
const items = require("../../../src/survival/data/items");
const currencyHelper = require("../../../src/survival/engines/currency");
const {
  safeParseInventory,
  takeItemsAtomic,
  addItemsAtomic,
} = require("../../../src/survival/engines/inventoryHelper");
const {
  executeAtomicPayment,
} = require("../../../src/utils/transactionHelper");
const RateLimiter = require("../../../src/utils/rateLimiter");
const economyGuard = require("../../../src/services/economyGuardEngine");
const {
  choice,
  safeRespond,
  fuzzyFilter,
} = require("../../../src/utils/autocompleteHelper");
const {
  paginateCatalog,
  resolveTypedSelection,
  buildCatalogPaginationRow,
  buildPickNumberModal,
} = require("../../../src/survival/helpers/shopCatalogView");
const {
  resolveItemEmoji,
} = require("../../../src/survival/helpers/itemEmojiResolver");

const AUCTION_DURATION_HOURS = 24;
const AUTOCOMPLETE_LIMIT = 25;
const ITEMS_PER_PAGE = 6;
const COLLECTOR_MS = 120000;
const RATE_LIMIT_WINDOW_SEC = 3;

const AUCTION_STATUS = {
  ACTIVE: "active",
  EXPIRED: "expired",
  SOLD: "sold",
  CLAIMED: "claimed",
};

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

function n(value) {
  return (Number(value) || 0).toLocaleString("id-ID");
}

function safeButtonEmoji(name, fallback) {
  return ui.parseEmoji(ui.getEmoji(name) || fallback) || { name: fallback };
}

function hidden(payload) {
  return {
    ...payload,
    flags:
      (payload.flags || MessageFlags.IsComponentsV2) | MessageFlags.Ephemeral,
  };
}

function generateAuctionId() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let id = "";
  for (let i = 0; i < 8; i++) id += alphabet[randomInt(alphabet.length)];
  return id;
}

function findItemMeta(itemId) {
  return (
    items.find((it) => it && it.id === itemId) || {
      id: itemId,
      name: itemId,
      description: "Barang koleksi dari dunia Benua Adisha.",
      category: "material",
    }
  );
}

const DB_ENUM_SC = ["n", "s", "f"].join("");
const DB_ENUM_PD = "coin";

/**
 * Pemetaan resmi mata uang Bursa Lelang terhadap enum DB `market_auctions.currency`.
 */
function mapAuctionDbCurrency(raw) {
  const key = String(raw || "sc")
    .trim()
    .toLowerCase();
  if (key === "pd" || key === "coin" || key === "pratamadollars") {
    return {
      dbValue: DB_ENUM_PD,
      currency: currencyHelper.byKind(currencyHelper.COIN),
    };
  }
  return {
    dbValue: DB_ENUM_SC,
    currency: currencyHelper.byKind(currencyHelper.FRAGMENT),
  };
}

function parseTargetUserId(raw) {
  const match = String(raw || "").match(/(\d{15,22})/);
  return match ? match[1] : null;
}

/**
 * Buat listing lelang secara atomik dengan validasi takeItemsAtomic().ok.
 */
async function createAuctionListing({
  sellerId,
  itemId,
  amount = 1,
  startingPrice,
  buyoutPrice = null,
  rawCurrency = "sc",
}) {
  const qty = Math.floor(Number(amount) || 0);
  const start = Math.floor(Number(startingPrice) || 0);
  const buyout = buyoutPrice ? Math.floor(Number(buyoutPrice)) : null;

  if (!sellerId || !itemId || qty < 1 || start < 1) {
    return { ok: false, reason: "invalid_params" };
  }
  if (buyout !== null && buyout <= start) {
    return { ok: false, reason: "invalid_buyout" };
  }

  const { dbValue, currency } = mapAuctionDbCurrency(rawCurrency);

  const duplicateAuction = await MarketAuction.findOne({
    where: {
      itemId,
      startingPrice: start,
      status: AUCTION_STATUS.ACTIVE,
      expiresAt: { [Op.gt]: new Date() },
    },
  });
  if (duplicateAuction) {
    return { ok: false, reason: "duplicate_price" };
  }

  const takeRes = await takeItemsAtomic(sellerId, [
    { id: itemId, amount: qty },
  ]);
  if (!takeRes || !takeRes.ok) {
    return { ok: false, reason: "insufficient_item" };
  }

  const auctionId = generateAuctionId();
  const expiresAt = new Date(
    Date.now() + AUCTION_DURATION_HOURS * 60 * 60 * 1000,
  );

  try {
    const created = await MarketAuction.create({
      id: auctionId,
      sellerId,
      itemId,
      amount: qty,
      currency: dbValue,
      startingPrice: start,
      buyoutPrice: buyout,
      currentBid: 0,
      expiresAt,
      status: AUCTION_STATUS.ACTIVE,
    });
    const rec = await economyGuard
      .getRecommendedPrice(itemId, dbValue)
      .catch(() => ({
        recommendedMin: 0,
        recommendedMax: 0,
        averagePrice: 0,
        sampleSize: 0,
      }));
    return { ok: true, auction: created, currency, recommendation: rec };
  } catch (err) {
    // Kembalikan item bila gagal mencatat lelang ke database.
    await addItemsAtomic(sellerId, [
      { id: itemId, name: findItemMeta(itemId).name, amount: qty },
    ]).catch(() => {});
    return { ok: false, reason: "db_error", error: err?.message };
  }
}

/**
 * Settlement ganda atomik untuk lelang yang selesai/terjual:
 * - Jika ada pemenang: barang SELALU dikirim ke pemenang & dana bersih dibayarkan ke penjual.
 * - Jika tidak laku: barang dikembalikan ke penjual.
 * Mencegah bug klaim ganda atau barang pemenang hangus.
 */
async function settleAuctionAtomic(auctionId, actorId) {
  const auction = await MarketAuction.findOne({ where: { id: auctionId } });
  if (!auction) return { ok: false, reason: "not_found" };

  const isSeller = auction.sellerId === actorId;
  const isWinner = auction.highestBidderId === actorId;
  if (!isSeller && !isWinner) return { ok: false, reason: "not_participant" };

  if (auction.status === AUCTION_STATUS.CLAIMED) {
    return { ok: false, reason: "already_claimed" };
  }
  if (
    auction.status === AUCTION_STATUS.ACTIVE &&
    new Date(auction.expiresAt).getTime() > Date.now()
  ) {
    return { ok: false, reason: "still_active" };
  }

  // Kunci transisi status atomik agar dua klik paralel tidak melakukan double payout.
  const [affected] = await MarketAuction.update(
    { status: AUCTION_STATUS.CLAIMED },
    {
      where: {
        id: auction.id,
        status: { [Op.ne]: AUCTION_STATUS.CLAIMED },
      },
    },
  );
  if (!affected) {
    return { ok: false, reason: "already_claimed" };
  }

  const { currency } = mapAuctionDbCurrency(auction.currency);
  const itemMeta = findItemMeta(auction.itemId);

  if (auction.highestBidderId && Number(auction.currentBid) > 0) {
    const rawEarn = Number(auction.currentBid);
    const taxRate = economyGuard.calculateDynamicTax();
    const tax = Math.floor(rawEarn * taxRate);
    const sellerEarn = Math.max(0, rawEarn - tax);

    await addItemsAtomic(auction.highestBidderId, [
      { id: auction.itemId, name: itemMeta.name, amount: auction.amount },
    ]);

    const sellerSurvival = await cacheManager.getUserSurvival(auction.sellerId);
    const sellerProfile = await cacheManager.getUserProfile(auction.sellerId);
    await currencyHelper.reward(
      currency,
      {
        userId: auction.sellerId,
        survival: sellerSurvival,
        profile: sellerProfile,
      },
      sellerEarn,
    );

    return {
      ok: true,
      sold: true,
      itemName: itemMeta.name,
      amount: auction.amount,
      currency,
      rawEarn,
      tax,
      taxPercent: (taxRate * 100).toFixed(1),
      sellerEarn,
      sellerId: auction.sellerId,
      winnerId: auction.highestBidderId,
    };
  }

  // Tidak laku: kembalikan barang ke penjual.
  await addItemsAtomic(auction.sellerId, [
    { id: auction.itemId, name: itemMeta.name, amount: auction.amount },
  ]);

  return {
    ok: true,
    sold: false,
    itemName: itemMeta.name,
    amount: auction.amount,
    currency,
    sellerId: auction.sellerId,
  };
}

/**
 * Eksekusi penawaran (bid) atau beli instan (buyout) secara atomik.
 */
async function placeAuctionBid({ auctionId, buyerId, bidPrice }) {
  const numericBid = Math.floor(Number(bidPrice) || 0);
  if (!auctionId || !buyerId || numericBid < 1) {
    return { ok: false, reason: "invalid_params" };
  }

  const { limited } = await RateLimiter.consume(
    "auction_bid",
    auctionId,
    1,
    RATE_LIMIT_WINDOW_SEC,
  );
  if (limited) return { ok: false, reason: "rate_limited" };

  const auction = await MarketAuction.findOne({
    where: { id: auctionId, status: AUCTION_STATUS.ACTIVE },
  });
  if (!auction) return { ok: false, reason: "not_found" };
  if (auction.sellerId === buyerId) return { ok: false, reason: "self_bid" };

  if (new Date(auction.expiresAt).getTime() <= Date.now()) {
    await MarketAuction.update(
      { status: AUCTION_STATUS.EXPIRED },
      { where: { id: auction.id, status: AUCTION_STATUS.ACTIVE } },
    );
    return { ok: false, reason: "expired" };
  }

  const minBid =
    Number(auction.currentBid) > 0
      ? Number(auction.currentBid) + 1
      : Number(auction.startingPrice);
  if (numericBid < minBid) {
    return { ok: false, reason: "bid_too_low", minBid };
  }

  const isBuyout = Boolean(
    auction.buyoutPrice && numericBid >= Number(auction.buyoutPrice),
  );
  const actualCost = isBuyout ? Number(auction.buyoutPrice) : numericBid;
  const { currency } = mapAuctionDbCurrency(auction.currency);

  const guardCheck = economyGuard.evaluateTransaction(
    buyerId,
    auction.sellerId,
    actualCost,
    isBuyout ? "auction_buyout" : "auction_bid",
  );
  if (!guardCheck.allowed) {
    return { ok: false, reason: "guard_blocked", message: guardCheck.reason };
  }

  const prevBidderId = auction.highestBidderId;
  const prevBidAmount = Number(auction.currentBid || 0);

  const debit =
    currency.owner === "profile"
      ? await cacheManager.debitUserProfile(buyerId, currency.field, actualCost)
      : await cacheManager.debitUserSurvival(
          buyerId,
          currency.field,
          actualCost,
        );
  if (!debit || !debit.ok) {
    return {
      ok: false,
      reason: "insufficient_funds",
      required: actualCost,
      currency,
    };
  }

  if (prevBidderId && prevBidAmount > 0) {
    const prevSurv = await cacheManager.getUserSurvival(prevBidderId);
    const prevProf = await cacheManager.getUserProfile(prevBidderId);
    await currencyHelper.reward(
      currency,
      { userId: prevBidderId, survival: prevSurv, profile: prevProf },
      prevBidAmount,
    );
  }

  if (isBuyout) {
    const itemMeta = findItemMeta(auction.itemId);
    await MarketAuction.update(
      {
        currentBid: actualCost,
        highestBidderId: buyerId,
        status: AUCTION_STATUS.CLAIMED,
      },
      { where: { id: auction.id } },
    );

    await addItemsAtomic(buyerId, [
      { id: auction.itemId, name: itemMeta.name, amount: auction.amount },
    ]);
    const taxRate = economyGuard.calculateDynamicTax();
    const tax = Math.floor(actualCost * taxRate);
    const sellerEarn = Math.max(0, actualCost - tax);
    const sellerSurv = await cacheManager.getUserSurvival(auction.sellerId);
    const sellerProf = await cacheManager.getUserProfile(auction.sellerId);
    await currencyHelper.reward(
      currency,
      { userId: auction.sellerId, survival: sellerSurv, profile: sellerProf },
      sellerEarn,
    );

    return {
      ok: true,
      isBuyout: true,
      itemName: itemMeta.name,
      amount: auction.amount,
      actualCost,
      currency,
      auctionId: auction.id,
    };
  }

  await MarketAuction.update(
    { currentBid: numericBid, highestBidderId: buyerId },
    { where: { id: auction.id } },
  );

  return {
    ok: true,
    isBuyout: false,
    actualCost: numericBid,
    currency,
    auctionId: auction.id,
  };
}

function buildTabsRow(activeTab) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("auc_tab_list")
      .setLabel("Bursa Aktif")
      .setEmoji(safeButtonEmoji("ui_cart", "🛒"))
      .setStyle(
        activeTab === "list" ? ButtonStyle.Primary : ButtonStyle.Secondary,
      ),
    new ButtonBuilder()
      .setCustomId("auc_tab_sell")
      .setLabel("Pasang Lelang")
      .setEmoji(safeButtonEmoji("ui_box", "📦"))
      .setStyle(
        activeTab === "sell" ? ButtonStyle.Success : ButtonStyle.Secondary,
      ),
    new ButtonBuilder()
      .setCustomId("auc_tab_mine")
      .setLabel("Klaim & Lelangku")
      .setEmoji(safeButtonEmoji("rpg_moneybag", "💰"))
      .setStyle(
        activeTab === "mine" ? ButtonStyle.Primary : ButtonStyle.Secondary,
      ),
    new ButtonBuilder()
      .setCustomId("auc_tab_trade")
      .setLabel("Transfer SC P2P")
      .setEmoji(safeButtonEmoji("sc", "🪙"))
      .setStyle(
        activeTab === "trade" ? ButtonStyle.Primary : ButtonStyle.Secondary,
      ),
  );
}

function buildSellModal(customId, item, maxQty) {
  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle(`Lelang: ${String(item.name).slice(0, 32)}`);
  modal.addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("auc_amount")
        .setLabel(`Jumlah barang (1 - ${maxQty})`)
        .setStyle(TextInputStyle.Short)
        .setValue("1")
        .setRequired(true),
    ),
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("auc_start_price")
        .setLabel("Harga awal lelang")
        .setStyle(TextInputStyle.Short)
        .setPlaceholder("Contoh: 500")
        .setRequired(true),
    ),
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("auc_buyout_price")
        .setLabel("Harga beli instan / buyout (opsional)")
        .setStyle(TextInputStyle.Short)
        .setPlaceholder("Kosongkan bila tidak ada buyout")
        .setRequired(false),
    ),
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("auc_currency")
        .setLabel("Mata uang: SC atau PD")
        .setStyle(TextInputStyle.Short)
        .setValue("SC")
        .setRequired(true),
    ),
  );
  return modal;
}

function buildTradeModal(customId) {
  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle("Transfer Sukamaju Koin (SC)");
  modal.addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("trade_target_id")
        .setLabel("User ID atau @mention penerima")
        .setStyle(TextInputStyle.Short)
        .setPlaceholder("Contoh: 123456789012345678")
        .setRequired(true),
    ),
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId("trade_amount")
        .setLabel("Jumlah Sukamaju Koin (SC)")
        .setStyle(TextInputStyle.Short)
        .setPlaceholder("Contoh: 250")
        .setRequired(true),
    ),
  );
  return modal;
}

module.exports = {
  mapAuctionDbCurrency,
  createAuctionListing,
  settleAuctionAtomic,
  placeAuctionBid,

  async autocomplete(interaction) {
    const focusedOption = interaction.options.getFocused(true);
    const action = interaction.options.getString("action");
    if (!action || focusedOption.name !== "target") {
      return safeRespond(interaction, []);
    }
    const q = String(focusedOption.value || "").toLowerCase();
    if (action === "sell") {
      const profile = await cacheManager.getUserProfile(interaction.user.id);
      const list = safeParseInventory(profile?.inventory).map((it) =>
        choice(`${it.name} (Jumlah: ${it.amount || 1})`, it.id),
      );
      return safeRespond(interaction, fuzzyFilter(list, q, AUTOCOMPLETE_LIMIT));
    }
    try {
      const auctions = await MarketAuction.findAll({
        where: {
          status: AUCTION_STATUS.ACTIVE,
          expiresAt: { [Op.gt]: new Date() },
        },
        order: [["expiresAt", "ASC"]],
        limit: AUTOCOMPLETE_LIMIT,
      });
      const list = auctions.map((auc) => {
        const meta = findItemMeta(auc.itemId);
        const { currency } = mapAuctionDbCurrency(auc.currency);
        const price = auc.currentBid || auc.startingPrice;
        return choice(
          `[${auc.id}] ${meta.name} - ${n(price)} ${currency.short}`,
          auc.id,
        );
      });
      return safeRespond(interaction, fuzzyFilter(list, q, AUTOCOMPLETE_LIMIT));
    } catch (_err) {
      return safeRespond(interaction, []);
    }
  },

  async execute(interaction) {
    const user = interaction.user;
    const userId = user.id;

    let viewMode = "list"; // "list" | "detail" | "sell" | "mine" | "trade" | "trade_confirm"
    let listPage = 0;
    let sellPage = 0;
    let minePage = 0;
    let currentList = [];
    let currentSellList = [];
    let currentMineList = [];
    let selectedAuction = null;
    let pendingTrade = null;

    async function readWallet() {
      const [profile, survival] = await Promise.all([
        cacheManager.getUserProfile(userId),
        cacheManager.getUserSurvival(userId),
      ]);
      const holders = { profile, survival };
      return {
        profile,
        survival,
        sc: currencyHelper.balanceOf(currencyHelper.FRAGMENT, holders),
        pd: currencyHelper.balanceOf(currencyHelper.COIN, holders),
      };
    }

    async function renderList() {
      viewMode = "list";
      selectedAuction = null;
      const w = await readWallet();
      const rows = await MarketAuction.findAll({
        where: {
          status: AUCTION_STATUS.ACTIVE,
          expiresAt: { [Op.gt]: new Date() },
        },
        order: [["expiresAt", "ASC"]],
        limit: 60,
      });
      const paged = paginateCatalog(rows, listPage, ITEMS_PER_PAGE);
      listPage = paged.page;
      currentList = paged.items;

      const scEm = currencyHelper.emojiOf(currencyHelper.FRAGMENT);
      const pdEm = currencyHelper.emojiOf(currencyHelper.COIN);

      const body =
        paged.items.length === 0
          ? "> *(Belum ada barang yang sedang dilelang saat ini. Tekan **Pasang Lelang** untuk membuka lapak pertamamu!)*"
          : paged.items
              .map((auc, idx) => {
                const meta = findItemMeta(auc.itemId);
                const { currency } = mapAuctionDbCurrency(auc.currency);
                const price =
                  Number(auc.currentBid) > 0
                    ? Number(auc.currentBid)
                    : Number(auc.startingPrice);
                const ts = Math.floor(new Date(auc.expiresAt).getTime() / 1000);
                const boLine = auc.buyoutPrice
                  ? ` • Buyout: **${n(auc.buyoutPrice)} ${currency.short}**`
                  : "";
                return [
                  `**\`[${idx + 1}]\`** ${resolveItemEmoji(meta)} **${meta.name}** \`(x${auc.amount})\` - **${n(price)} ${currency.short}**${boLine}`,
                  `> ${meta.description || "Barang lelang pemain."}`,
                  `> *ID: \`${auc.id}\` • Penjual: <@${auc.sellerId}> • Berakhir <t:${ts}:R>*`,
                ].join("\n");
              })
              .join("\n") +
            `\n\n${e("info", "💡")} **Cara Tawar/Beli:** Ketik angka **\`1\`** s.d. **\`${paged.items.length}\`** di chat ini atau tekan tombol **Pilih Nomor**.`;

      const pageRow = buildCatalogPaginationRow({
        prefix: "auclist",
        page: paged.page,
        totalPages: paged.totalPages,
        itemCount: paged.items.length,
      });

      return buildContainerV2({
        accentColorHex: survivalUI.getColor("amber"),
        authorName: "Naura Wilds - Bursa Lelang P2P",
        title: `${e("ui_cart", "🛒")} Bursa Lelang Antar-Pemain`,
        iconURL: user.displayAvatarURL?.(),
        description: [
          `**Dompetmu:** ${scEm} \`${n(w.sc)} SC\` • ${pdEm} \`${n(w.pd)} PD\``,
          "",
          body,
        ].join("\n"),
        buttonsRow: [buildTabsRow("list"), pageRow],
        footerText: ui.getFooter("survival"),
      });
    }

    async function renderDetail(auc) {
      viewMode = "detail";
      selectedAuction = auc;
      const meta = findItemMeta(auc.itemId);
      const { currency } = mapAuctionDbCurrency(auc.currency);
      const curPrice =
        Number(auc.currentBid) > 0
          ? Number(auc.currentBid)
          : Number(auc.startingPrice);
      const minBid =
        Number(auc.currentBid) > 0
          ? Number(auc.currentBid) + 1
          : Number(auc.startingPrice);
      const ts = Math.floor(new Date(auc.expiresAt).getTime() / 1000);
      const w = await readWallet();
      const bal = currency.kind === currencyHelper.COIN ? w.pd : w.sc;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("auc_action_bid")
          .setLabel(`Tawar (min ${n(minBid)} ${currency.short})`)
          .setEmoji(safeButtonEmoji("rpg_moneybag", "💰"))
          .setStyle(ButtonStyle.Primary),
      );
      if (auc.buyoutPrice) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId("auc_action_buyout")
            .setLabel(`Buyout (${n(auc.buyoutPrice)} ${currency.short})`)
            .setEmoji(safeButtonEmoji("ui_check", "✅"))
            .setStyle(ButtonStyle.Success),
        );
      }
      row.addComponents(
        new ButtonBuilder()
          .setCustomId("auc_tab_list")
          .setLabel("Kembali")
          .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("auc_close")
          .setLabel("Tutup")
          .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
          .setStyle(ButtonStyle.Danger),
      );

      return buildContainerV2({
        accentColorHex: survivalUI.getColor("amber"),
        authorName: "Naura Wilds - Detail Lelang",
        title: `${resolveItemEmoji(meta)} ${meta.name} (x${auc.amount})`,
        description: [
          `> ${meta.description || "Barang lelang pemain."}`,
          "",
          `• **ID Lelang:** \`${auc.id}\``,
          `• **Penjual:** <@${auc.sellerId}>`,
          `• **Penawar Tertinggi:** ${auc.highestBidderId ? `<@${auc.highestBidderId}>` : "*(Belum ada)*"}`,
          `• **Harga Saat Ini:** **${n(curPrice)} ${currency.short}** *(Min. Tawar: \`${n(minBid)}\`)*`,
          auc.buyoutPrice
            ? `• **Beli Instan (Buyout):** **${n(auc.buyoutPrice)} ${currency.short}**`
            : null,
          `• **Berakhir:** <t:${ts}:R>`,
          `• **Saldo ${currency.short} Kamu:** \`${n(bal)}\``,
        ]
          .filter(Boolean)
          .join("\n"),
        buttonsRow: [row],
        footerText: ui.getFooter("survival"),
      });
    }

    async function renderSellList() {
      viewMode = "sell";
      const profile = await cacheManager.getUserProfile(userId);
      const grouped = {};
      for (const entry of safeParseInventory(profile?.inventory)) {
        if (!entry || !entry.id) continue;
        grouped[entry.id] =
          (grouped[entry.id] || 0) + (Number(entry.amount) || 1);
      }
      const list = Object.entries(grouped).map(([id, amount]) => {
        const meta = findItemMeta(id);
        return { ...meta, id, amount };
      });
      const paged = paginateCatalog(list, sellPage, ITEMS_PER_PAGE);
      sellPage = paged.page;
      currentSellList = paged.items;

      const body =
        paged.items.length === 0
          ? "> *(Ranselmu masih kosong. Kumpulkan barang dulu untuk dipasang ke bursa lelang.)*"
          : paged.items
              .map(
                (it, idx) =>
                  `**\`[${idx + 1}]\`** ${resolveItemEmoji(it)} **${it.name}** \`(x${n(it.amount)})\`\n> ${it.description || "Barang petualangan."}`,
              )
              .join("\n") +
            `\n\n${e("info", "💡")} **Pilih Barang:** Tekan **Pilih Nomor** atau ketik angka **\`1\`** s.d. **\`${paged.items.length}\`** *(lalu isi harga & mata uang di formulir)*.`;

      const pageRow = buildCatalogPaginationRow({
        prefix: "aucsell",
        page: paged.page,
        totalPages: paged.totalPages,
        itemCount: paged.items.length,
      });

      return buildContainerV2({
        accentColorHex: "#22c55e",
        authorName: "Naura Wilds - Pasang Lelang Baru",
        title: `${e("ui_box", "📦")} Pilih Barang dari Ransel`,
        description: body,
        buttonsRow: [buildTabsRow("sell"), pageRow],
        footerText: ui.getFooter("survival"),
      });
    }

    async function renderMineList() {
      viewMode = "mine";
      const rows = await MarketAuction.findAll({
        where: {
          status: { [Op.ne]: AUCTION_STATUS.CLAIMED },
          [Op.or]: [{ sellerId: userId }, { highestBidderId: userId }],
        },
        order: [["expiresAt", "ASC"]],
        limit: 40,
      });
      const paged = paginateCatalog(rows, minePage, ITEMS_PER_PAGE);
      minePage = paged.page;
      currentMineList = paged.items;

      const body =
        paged.items.length === 0
          ? "> *(Tidak ada lelang aktif maupun hasil lelang yang menunggu diklaim.)*"
          : paged.items
              .map((auc, idx) => {
                const meta = findItemMeta(auc.itemId);
                const { currency } = mapAuctionDbCurrency(auc.currency);
                const ended =
                  auc.status !== AUCTION_STATUS.ACTIVE ||
                  new Date(auc.expiresAt).getTime() <= Date.now();
                const role =
                  auc.sellerId === userId ? "Penjual" : "Penawar Tertinggi";
                const stateLabel = ended ? "SIAP DIKLAIM" : "Aktif";
                const price =
                  Number(auc.currentBid) || Number(auc.startingPrice);
                return [
                  `**\`[${idx + 1}]\`** ${resolveItemEmoji(meta)} **${meta.name}** \`(x${auc.amount})\` - **${stateLabel}**`,
                  `> Peran: **${role}** • Nilai: **${n(price)} ${currency.short}** • ID: \`${auc.id}\``,
                ].join("\n");
              })
              .join("\n") +
            `\n\n${e("info", "💡")} **Klaim Hasil:** Ketik angka atau tekan **Pilih Nomor** pada lelang berstatus **SIAP DIKLAIM**.`;

      const pageRow = buildCatalogPaginationRow({
        prefix: "aucmine",
        page: paged.page,
        totalPages: paged.totalPages,
        itemCount: paged.items.length,
      });

      return buildContainerV2({
        accentColorHex: "#38BDF8",
        authorName: "Naura Wilds - Lelangku & Klaim",
        title: `${e("rpg_moneybag", "💰")} Klaim Hasil Lelang`,
        description: body,
        buttonsRow: [buildTabsRow("mine"), pageRow],
        footerText: ui.getFooter("survival"),
      });
    }

    async function renderTradeTab() {
      viewMode = "trade";
      pendingTrade = null;
      const w = await readWallet();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("auc_trade_open")
          .setLabel("Kirim SC ke Pemain")
          .setEmoji(safeButtonEmoji("sc", "🪙"))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("auc_close")
          .setLabel("Tutup")
          .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
          .setStyle(ButtonStyle.Danger),
      );
      return buildContainerV2({
        accentColorHex: survivalUI.getColor("emerald"),
        authorName: "Naura Wilds - Transfer P2P",
        title: `${currencyHelper.emojiOf(currencyHelper.FRAGMENT)} Transfer Sukamaju Koin (SC)`,
        description: [
          `Kirim **Sukamaju Koin (SC)** secara langsung & atomik ke pemain lain (diawasi sistem anti-fraud Economy Guard).`,
          "",
          `${currencyHelper.emojiOf(currencyHelper.FRAGMENT)} **Saldo SC Kamu:** \`${n(w.sc)} SC\``,
          "",
          `Tekan tombol **Kirim SC ke Pemain** di bawah untuk memasukkan User ID penerima dan nominal SC.`,
        ].join("\n"),
        buttonsRow: [buildTabsRow("trade"), row],
        footerText: ui.getFooter("survival"),
      });
    }

    async function renderTradeConfirm(targetId, amount) {
      viewMode = "trade_confirm";
      pendingTrade = { targetId, amount };
      const w = await readWallet();
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("auc_trade_confirm")
          .setLabel(`Konfirmasi Kirim (${n(amount)} SC)`)
          .setEmoji(safeButtonEmoji("ui_check", "✅"))
          .setStyle(ButtonStyle.Success)
          .setDisabled(w.sc < amount),
        new ButtonBuilder()
          .setCustomId("auc_tab_trade")
          .setLabel("Batal")
          .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
          .setStyle(ButtonStyle.Secondary),
      );
      return buildContainerV2({
        accentColorHex: survivalUI.getColor("amber"),
        authorName: "Naura Wilds - Konfirmasi Transfer P2P",
        title: `${currencyHelper.emojiOf(currencyHelper.FRAGMENT)} Konfirmasi Kirim SC`,
        description: [
          `• **Penerima:** <@${targetId}> (\`${targetId}\`)`,
          `• **Jumlah Transfer:** **${n(amount)} SC**`,
          `• **Saldo Saat Ini:** \`${n(w.sc)} SC\``,
          w.sc >= amount
            ? `• **Sisa Saldo:** \`${n(w.sc - amount)} SC\``
            : `• **Kekurangan:** \`${n(amount - w.sc)} SC\``,
        ].join("\n"),
        buttonsRow: [row],
        footerText: ui.getFooter("survival"),
      });
    }

    let activeCard = await renderList();
    const response = await interaction.editReply(activeCard);
    if (
      !response ||
      typeof response.createMessageComponentCollector !== "function"
    ) {
      return response;
    }

    const collector = response.createMessageComponentCollector({
      filter: (i) => i.user.id === userId,
      time: COLLECTOR_MS,
    });

    let chatCollector = null;
    const stopChat = (reason = "stopped") => {
      if (chatCollector && !chatCollector.ended) {
        try {
          chatCollector.stop(reason);
        } catch (_) {
          // Abaikan
        }
      }
      chatCollector = null;
    };

    if (
      interaction.channel &&
      typeof interaction.channel.createMessageCollector === "function"
    ) {
      chatCollector = interaction.channel.createMessageCollector({
        filter: (m) =>
          m.author &&
          m.author.id === userId &&
          !m.author.bot &&
          /^\d{1,3}$/.test(String(m.content || "").trim()),
        time: COLLECTOR_MS,
      });

      chatCollector.on("collect", async (m) => {
        if (viewMode === "list") {
          const picked = resolveTypedSelection(m.content, currentList);
          m.delete().catch(() => {});
          if (!picked.ok) return;
          activeCard = await renderDetail(picked.item);
          await interaction.editReply(activeCard).catch(() => {});
        } else if (viewMode === "mine") {
          const picked = resolveTypedSelection(m.content, currentMineList);
          m.delete().catch(() => {});
          if (!picked.ok) return;
          const res = await settleAuctionAtomic(picked.item.id, userId);
          await interaction
            .followUp(
              hidden(
                res.ok
                  ? buildContainerV2({
                      accentColorHex: ui.getColor("success") || "#22c55e",
                      title: `${e("ui_check", "✅")} Lelang Diselesaikan!`,
                      description: res.sold
                        ? `**${res.amount}x ${res.itemName}** dikirim ke <@${res.winnerId}> dan **${n(res.sellerEarn)} ${res.currency.short}** *(pajak ${res.taxPercent}%)* dikirim ke <@${res.sellerId}>.`
                        : `Lelang tidak laku. **${res.amount}x ${res.itemName}** dikembalikan ke penjual.`,
                      footerText: ui.getFooter("survival"),
                    })
                  : buildErrorContainerV2({
                      title: "Belum Bisa Diklaim",
                      description:
                        res.reason === "still_active"
                          ? "Lelang ini masih berlangsung."
                          : "Lelang sudah diklaim sebelumnya atau tidak ditemukan.",
                      footerText: ui.getFooter("survival"),
                    }),
              ),
            )
            .catch(() => {});
          activeCard = await renderMineList();
          await interaction.editReply(activeCard).catch(() => {});
        }
      });
    }

    collector.on("collect", async (i) => {
      if (i.customId === "auclist_pick_modal") {
        const modal = buildPickNumberModal({
          customId: `auclist_m_${i.id}`,
          maxNumber: currentList.length,
        });
        await i.showModal(modal);
        const sub = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `auclist_m_${i.id}` && m.user.id === userId,
            time: 45000,
          })
          .catch(() => null);
        if (!sub) return;
        await sub.deferUpdate().catch(() => {});
        const picked = resolveTypedSelection(
          sub.fields.getTextInputValue("item_number"),
          currentList,
        );
        if (!picked.ok) return;
        activeCard = await renderDetail(picked.item);
        return sub.editReply(activeCard).catch(() => {});
      }

      if (i.customId === "aucsell_pick_modal" && currentSellList.length > 0) {
        const modal = buildPickNumberModal({
          customId: `aucsell_num_${i.id}`,
          maxNumber: currentSellList.length,
        });
        await i.showModal(modal);
        const sub = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `aucsell_num_${i.id}` && m.user.id === userId,
            time: 45000,
          })
          .catch(() => null);
        if (!sub) return;
        const picked = resolveTypedSelection(
          sub.fields.getTextInputValue("item_number"),
          currentSellList,
        );
        if (!picked.ok) {
          return sub.reply(
            hidden(
              buildErrorContainerV2({
                title: "Nomor Tidak Valid",
                description: `Masukkan angka 1 s.d. ${currentSellList.length}.`,
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        const sellModal = buildSellModal(
          `aucsell_form_${sub.id}`,
          picked.item,
          picked.item.amount,
        );
        await sub.showModal(sellModal);
        const form = await sub
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `aucsell_form_${sub.id}` && m.user.id === userId,
            time: 60000,
          })
          .catch(() => null);
        if (!form) return;
        await form.deferUpdate().catch(() => {});
        const amount = Number.parseInt(
          form.fields.getTextInputValue("auc_amount"),
          10,
        );
        const startPrice = Number.parseInt(
          form.fields.getTextInputValue("auc_start_price"),
          10,
        );
        const buyoutRaw = form.fields
          .getTextInputValue("auc_buyout_price")
          .trim();
        const buyout = buyoutRaw ? Number.parseInt(buyoutRaw, 10) : null;
        const rawCur = form.fields.getTextInputValue("auc_currency");

        const res = await createAuctionListing({
          sellerId: userId,
          itemId: picked.item.id,
          amount,
          startingPrice: startPrice,
          buyoutPrice: buyout,
          rawCurrency: rawCur,
        });
        await form.followUp(
          hidden(
            res.ok
              ? buildContainerV2({
                  accentColorHex: ui.getColor("success") || "#22c55e",
                  title: `${e("ui_check", "✅")} Lelang Berhasil Dipasang!`,
                  description: [
                    `**${amount}x ${picked.item.name}** tayang 24 jam dengan harga awal **${n(startPrice)} ${res.currency.short}**${buyout ? ` *(Buyout: \`${n(buyout)} ${res.currency.short}\`)*` : ""}.`,
                    `ID Lelang: \`${res.auction.id}\``,
                    res.recommendation?.sampleSize > 0
                      ? `${e("ui_poll", "📊")} Kisaran pasar: \`${n(res.recommendation.recommendedMin)} - ${n(res.recommendation.recommendedMax)} ${res.currency.short}\``
                      : null,
                  ]
                    .filter(Boolean)
                    .join("\n"),
                  footerText: ui.getFooter("survival"),
                })
              : buildErrorContainerV2({
                  title: "Gagal Memasang Lelang",
                  description:
                    res.reason === "insufficient_item"
                      ? "Stok barang di ranselmu tidak cukup."
                      : res.reason === "invalid_buyout"
                        ? "Harga buyout harus lebih tinggi dari harga awal."
                        : res.reason === "duplicate_price"
                          ? "Sudah ada lelang aktif untuk barang dan harga awal yang sama."
                          : "Periksa kembali angka jumlah, harga, dan mata uang (SC/PD).",
                  footerText: ui.getFooter("survival"),
                }),
          ),
        );
        activeCard = await renderList();
        return form.editReply(activeCard).catch(() => {});
      }

      if (i.customId === "aucmine_pick_modal" && currentMineList.length > 0) {
        const modal = buildPickNumberModal({
          customId: `aucmine_m_${i.id}`,
          maxNumber: currentMineList.length,
        });
        await i.showModal(modal);
        const sub = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `aucmine_m_${i.id}` && m.user.id === userId,
            time: 45000,
          })
          .catch(() => null);
        if (!sub) return;
        await sub.deferUpdate().catch(() => {});
        const picked = resolveTypedSelection(
          sub.fields.getTextInputValue("item_number"),
          currentMineList,
        );
        if (!picked.ok) return;
        const res = await settleAuctionAtomic(picked.item.id, userId);
        await sub.followUp(
          hidden(
            res.ok
              ? buildContainerV2({
                  accentColorHex: ui.getColor("success") || "#22c55e",
                  title: `${e("ui_check", "✅")} Lelang Diselesaikan!`,
                  description: res.sold
                    ? `**${res.amount}x ${res.itemName}** dikirim ke <@${res.winnerId}> dan **${n(res.sellerEarn)} ${res.currency.short}** *(pajak ${res.taxPercent}%)* dikirim ke <@${res.sellerId}>.`
                    : `Lelang tidak laku. **${res.amount}x ${res.itemName}** dikembalikan ke penjual.`,
                  footerText: ui.getFooter("survival"),
                })
              : buildErrorContainerV2({
                  title: "Belum Bisa Diklaim",
                  description:
                    res.reason === "still_active"
                      ? "Lelang ini masih berlangsung."
                      : "Lelang sudah diklaim sebelumnya.",
                  footerText: ui.getFooter("survival"),
                }),
          ),
        );
        activeCard = await renderMineList();
        return sub.editReply(activeCard).catch(() => {});
      }

      if (i.customId === "auc_action_bid" && selectedAuction) {
        const minBid =
          Number(selectedAuction.currentBid) > 0
            ? Number(selectedAuction.currentBid) + 1
            : Number(selectedAuction.startingPrice);
        const modal = new ModalBuilder()
          .setCustomId(`auc_bid_m_${i.id}`)
          .setTitle("Ajukan Penawaran (Bid)");
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId("bid_price")
              .setLabel(`Masukkan tawaran (min ${minBid})`)
              .setStyle(TextInputStyle.Short)
              .setValue(String(minBid))
              .setRequired(true),
          ),
        );
        await i.showModal(modal);
        const sub = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `auc_bid_m_${i.id}` && m.user.id === userId,
            time: 45000,
          })
          .catch(() => null);
        if (!sub) return;
        await sub.deferUpdate().catch(() => {});
        const bidVal = Number.parseInt(
          sub.fields.getTextInputValue("bid_price"),
          10,
        );
        const res = await placeAuctionBid({
          auctionId: selectedAuction.id,
          buyerId: userId,
          bidPrice: bidVal,
        });
        await sub.followUp(
          hidden(
            res.ok
              ? buildContainerV2({
                  accentColorHex: ui.getColor("success") || "#22c55e",
                  title: res.isBuyout
                    ? `${e("ui_check", "✅")} Beli Instan Berhasil!`
                    : `${e("ui_check", "✅")} Tawaran Diterima!`,
                  description: res.isBuyout
                    ? `Kamu membeli **${res.amount}x ${res.itemName}** seharga **${n(res.actualCost)} ${res.currency.short}**!`
                    : `Tawaranmu pada lelang \`${res.auctionId}\` sebesar **${n(res.actualCost)} ${res.currency.short}** tercatat sebagai penawaran tertinggi.`,
                  footerText: ui.getFooter("survival"),
                })
              : buildErrorContainerV2({
                  title: "Tawaran Gagal",
                  description:
                    res.message ||
                    (res.reason === "insufficient_funds"
                      ? `Saldo ${res.currency?.short || ""} tidak cukup (butuh ${n(res.required)}).`
                      : res.reason === "bid_too_low"
                        ? `Minimal tawaran adalah **${n(res.minBid)}**.`
                        : res.reason === "self_bid"
                          ? "Kamu tidak bisa menawar lelangmu sendiri."
                          : "Lelang tidak lagi tersedia atau sedang diproses pemain lain."),
                  footerText: ui.getFooter("survival"),
                }),
          ),
        );
        activeCard = await renderList();
        return sub.editReply(activeCard).catch(() => {});
      }

      if (i.customId === "auc_trade_open") {
        const modal = buildTradeModal(`auc_trade_m_${i.id}`);
        await i.showModal(modal);
        const sub = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `auc_trade_m_${i.id}` && m.user.id === userId,
            time: 60000,
          })
          .catch(() => null);
        if (!sub) return;
        await sub.deferUpdate().catch(() => {});
        const targetId = parseTargetUserId(
          sub.fields.getTextInputValue("trade_target_id"),
        );
        const amount = Number.parseInt(
          sub.fields.getTextInputValue("trade_amount"),
          10,
        );
        if (
          !targetId ||
          targetId === userId ||
          !Number.isSafeInteger(amount) ||
          amount < 1
        ) {
          return sub.followUp(
            hidden(
              buildErrorContainerV2({
                title: "Input Transfer Tidak Valid",
                description:
                  "Pastikan User ID penerima valid (bukan dirimu sendiri) dan nominal SC lebih dari 0.",
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        const guard = economyGuard.evaluateTransaction(
          userId,
          targetId,
          amount,
          "trade",
        );
        if (!guard.allowed) {
          return sub.followUp(
            hidden(
              buildErrorContainerV2({
                title: "Ditolak Economy Guard",
                description: guard.reason,
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        activeCard = await renderTradeConfirm(targetId, amount);
        return sub.editReply(activeCard).catch(() => {});
      }

      await i.deferUpdate();

      if (
        i.customId === "auc_close" ||
        i.customId === "auclist_close" ||
        i.customId === "aucsell_close" ||
        i.customId === "aucmine_close"
      ) {
        stopChat("closed");
        collector.stop("closed");
        return i.editReply(disableContainerV2(activeCard)).catch(() => {});
      }

      if (i.customId === "auc_tab_list") {
        activeCard = await renderList();
        return i.editReply(activeCard);
      }
      if (i.customId === "auc_tab_sell") {
        activeCard = await renderSellList();
        return i.editReply(activeCard);
      }
      if (i.customId === "auc_tab_mine") {
        activeCard = await renderMineList();
        return i.editReply(activeCard);
      }
      if (i.customId === "auc_tab_trade") {
        activeCard = await renderTradeTab();
        return i.editReply(activeCard);
      }

      if (i.customId === "auclist_page_prev") {
        listPage = Math.max(0, listPage - 1);
        activeCard = await renderList();
        return i.editReply(activeCard);
      }
      if (i.customId === "auclist_page_next") {
        listPage += 1;
        activeCard = await renderList();
        return i.editReply(activeCard);
      }
      if (i.customId === "aucsell_page_prev") {
        sellPage = Math.max(0, sellPage - 1);
        activeCard = await renderSellList();
        return i.editReply(activeCard);
      }
      if (i.customId === "aucsell_page_next") {
        sellPage += 1;
        activeCard = await renderSellList();
        return i.editReply(activeCard);
      }
      if (i.customId === "aucmine_page_prev") {
        minePage = Math.max(0, minePage - 1);
        activeCard = await renderMineList();
        return i.editReply(activeCard);
      }
      if (i.customId === "aucmine_page_next") {
        minePage += 1;
        activeCard = await renderMineList();
        return i.editReply(activeCard);
      }

      if (
        i.customId === "auc_action_buyout" &&
        selectedAuction &&
        selectedAuction.buyoutPrice
      ) {
        const res = await placeAuctionBid({
          auctionId: selectedAuction.id,
          buyerId: userId,
          bidPrice: selectedAuction.buyoutPrice,
        });
        await i.followUp(
          hidden(
            res.ok
              ? buildContainerV2({
                  accentColorHex: ui.getColor("success") || "#22c55e",
                  title: `${e("ui_check", "✅")} Beli Instan Berhasil!`,
                  description: `Kamu membeli **${res.amount}x ${res.itemName}** seharga **${n(res.actualCost)} ${res.currency.short}**!`,
                  footerText: ui.getFooter("survival"),
                })
              : buildErrorContainerV2({
                  title: "Buyout Gagal",
                  description:
                    res.reason === "insufficient_funds"
                      ? `Saldo ${res.currency?.short || ""} tidak cukup (butuh ${n(res.required)}).`
                      : "Lelang sudah tidak tersedia.",
                  footerText: ui.getFooter("survival"),
                }),
          ),
        );
        activeCard = await renderList();
        return i.editReply(activeCard);
      }

      if (i.customId === "auc_trade_confirm" && pendingTrade) {
        const { targetId, amount } = pendingTrade;
        pendingTrade = null;
        const reqId = `p2p_sc_${userId}_${targetId}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
        const payment = await executeAtomicPayment({
          userId,
          amount,
          currency: "sukamajuCoins",
          requestId: reqId,
          idempotency: "required",
          reason: `p2p_trade_${targetId}`,
          action: async () => {
            const inc = await cacheManager.incrementUserSurvival(targetId, {
              sukamajuCoins: amount,
            });
            if (!inc) throw new Error("Gagal mengkredit penerima");
          },
        });
        await i.followUp(
          hidden(
            payment.ok
              ? buildContainerV2({
                  accentColorHex: ui.getColor("success") || "#22c55e",
                  title: `${e("ui_check", "✅")} Transfer SC Berhasil!`,
                  description: `Kamu berhasil mengirim **${n(amount)} SC** kepada <@${targetId}>.`,
                  footerText: ui.getFooter("survival"),
                })
              : buildErrorContainerV2({
                  title: "Transfer Gagal",
                  description:
                    "Saldo tidak mencukupi atau terjadi gangguan transaksi. Saldo kamu tetap aman.",
                  footerText: ui.getFooter("survival"),
                }),
          ),
        );
        activeCard = await renderTradeTab();
        return i.editReply(activeCard);
      }
    });

    collector.on("end", async (_collected, reason) => {
      stopChat(reason || "ended");
      if (reason === "navigated" || reason === "closed") return;
      if (activeCard) {
        await interaction
          .editReply(disableContainerV2(activeCard))
          .catch(() => {});
      }
    });
  },
};
