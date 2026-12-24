"use strict";

/**
 * @module arcadeShop
 * @description Kios Hadiah Arcade (Medali Permainan / MP) dengan katalog berhalaman,
 * input nomor/jumlah, konfirmasi, dan pembayaran atomik.
 */

const crypto = require("crypto");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const cacheManager = require("../managers/cacheManager");
const ui = require("../config/ui");
const items = require("../survival/data/items");
const { getCouponItem } = require("../survival/data/items_coupon");
const currencyHelper = require("../survival/engines/currency");
const {
  addItemsAtomic,
  safeParseInventory,
} = require("../survival/engines/inventoryHelper");
const { executeAtomicPayment } = require("../utils/transactionHelper");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableContainerV2,
} = require("../utils/NauraContainerBuilder");
const {
  paginateCatalog,
  resolveTypedSelection,
  formatCatalogPageBody,
  buildCatalogPaginationRow,
  buildPickNumberModal,
  buildQuantityModal,
  buildQuantityRow,
} = require("../survival/helpers/shopCatalogView");
const { resolveItemEmoji } = require("../survival/helpers/itemEmojiResolver");
const {
  formatItemStatSummary,
} = require("../survival/helpers/shopCatalogView");

const COLLECTOR_MS = 120000;
const ITEMS_PER_PAGE = 6;
const MEDAL = currencyHelper.byKind(currencyHelper.MEDAL);

const RAW_ARCADE_SHOP_SPECS = [
  { id: "boba_tea", type: "item", itemId: "boba_tea", price: 40, maxBulk: 20 },
  {
    id: "energy_drink",
    type: "item",
    itemId: "energy_drink",
    price: 50,
    maxBulk: 20,
  },
  {
    id: "dating_ticket",
    type: "item",
    itemId: "dating_ticket",
    price: 200,
    maxBulk: 10,
  },
  {
    id: "streak_shield",
    type: "item",
    itemId: "streak_shield",
    price: 250,
    maxBulk: 10,
  },
  {
    id: "bronze_dungeon_key",
    type: "item",
    itemId: "bronze_dungeon_key",
    price: 300,
    maxBulk: 10,
  },
  {
    id: "gacha_ticket",
    type: "item",
    itemId: "gacha_ticket",
    price: 350,
    maxBulk: 10,
  },
  {
    id: "arcade_vb_1",
    type: "currency",
    rewardCurrency: "scholarshipVouchers",
    rewardAmount: 1,
    price: 400,
    maxBulk: 10,
    name: "Voucher Beasiswa (1x VB)",
    description:
      "Tukar Medali Permainan menjadi 1 Voucher Beasiswa (VB) untuk berbelanja di Koperasi Draken atau Kios Gaston.",
    category: "special",
    rarity: "Legendary",
  },
  {
    id: "silver_dungeon_key",
    type: "item",
    itemId: "silver_dungeon_key",
    price: 600,
    maxBulk: 10,
  },
  {
    id: "skill_book_str",
    type: "item",
    itemId: "skill_book_str",
    price: 900,
    maxBulk: 5,
  },
  {
    id: "skill_book_agi",
    type: "item",
    itemId: "skill_book_agi",
    price: 900,
    maxBulk: 5,
  },
  {
    id: "skill_book_int",
    type: "item",
    itemId: "skill_book_int",
    price: 900,
    maxBulk: 5,
  },
  {
    id: "banner_cyberpunk",
    type: "item",
    itemId: "banner_cyberpunk",
    price: 1200,
    nonBulk: true,
    maxBulk: 1,
  },
  {
    id: "banner_fantasy",
    type: "item",
    itemId: "banner_fantasy",
    price: 1200,
    nonBulk: true,
    maxBulk: 1,
  },
  {
    id: "banner_dark_gothic",
    type: "item",
    itemId: "banner_dark_gothic",
    price: 1800,
    nonBulk: true,
    maxBulk: 1,
  },
];

function hydratePrize(spec) {
  if (spec.type === "currency") {
    return { ...spec };
  }
  const base =
    getCouponItem(spec.itemId) ||
    items.find((it) => it && it.id === spec.itemId) ||
    null;
  return {
    ...(base || {}),
    id: spec.id,
    type: spec.type,
    itemId: spec.itemId,
    name: base?.name || spec.name || spec.itemId,
    description:
      base?.description ||
      spec.description ||
      "Hadiah eksklusif penukaran Medali Permainan (MP).",
    category: base?.category || spec.category || "special",
    rarity: base?.rarity || spec.rarity || "Langka",
    price: spec.price,
    nonBulk: Boolean(spec.nonBulk),
    maxBulk: spec.nonBulk ? 1 : spec.maxBulk || 10,
  };
}

const ARCADE_SHOP_ITEMS = RAW_ARCADE_SHOP_SPECS.map(hydratePrize);

function findArcadePrize(prizeId) {
  return ARCADE_SHOP_ITEMS.find((entry) => entry.id === prizeId) || null;
}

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

/**
 * Eksekusi penukaran Medali Permainan (MP) secara atomik.
 */
async function buyArcadePrize({ userId, prizeId, quantity = 1, requestId }) {
  const prize = findArcadePrize(prizeId);
  if (!prize) {
    return { ok: false, reason: "invalid_prize" };
  }

  const maxAllowed = prize.nonBulk ? 1 : Math.min(99, prize.maxBulk || 10);
  const qty = prize.nonBulk
    ? 1
    : Math.max(1, Math.min(maxAllowed, Math.floor(Number(quantity) || 1)));
  const totalCost = prize.price * qty;

  const profile = await cacheManager.getUserProfile(userId);
  if (!profile) {
    return { ok: false, reason: "no_profile" };
  }

  if (prize.nonBulk && prize.type === "item") {
    const owned = safeParseInventory(profile.inventory).some(
      (entry) => entry && entry.id === prize.itemId,
    );
    if (owned) {
      return { ok: false, reason: "already_owned", prize };
    }
  }

  const balanceBefore = currencyHelper.balanceOf(MEDAL, { profile });
  if (balanceBefore < totalCost) {
    return {
      ok: false,
      reason: "insufficient",
      cost: totalCost,
      shortage: totalCost - balanceBefore,
      prize,
      quantity: qty,
    };
  }

  const reqId =
    requestId ||
    `arcade_shop_${userId}_${prize.id}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  const payment = await executeAtomicPayment({
    userId,
    amount: totalCost,
    currency: "medaliPermainan",
    requestId: reqId,
    idempotency: "required",
    reason: `arcade_shop_${prize.id}_${qty}x`,
    action: async () => {
      if (prize.type === "currency") {
        const gain = (Number(prize.rewardAmount) || 1) * qty;
        const inc = await cacheManager.incrementUserSurvival(userId, {
          [prize.rewardCurrency]: gain,
        });
        if (!inc) {
          throw new Error("Gagal menambahkan mata uang hadiah arcade");
        }
      } else {
        const stored = await addItemsAtomic(userId, {
          id: prize.itemId,
          name: prize.name,
          amount: qty,
        });
        if (!stored || !stored.ok) {
          throw new Error(
            `Gagal menyimpan hadiah arcade: ${stored?.reason || "unknown"}`,
          );
        }
        if (stored.inventory) {
          profile.inventory = stored.inventory;
        }
      }
    },
  });

  if (!payment || !payment.ok) {
    return {
      ok: false,
      reason: payment?.reason || "payment_failed",
      cost: totalCost,
      prize,
      quantity: qty,
    };
  }

  return {
    ok: true,
    prize,
    quantity: qty,
    unitPrice: prize.price,
    totalCost,
    balanceAfter: Math.max(0, balanceBefore - totalCost),
  };
}

/**
 * Tampilkan Kios Hadiah Arcade (MP) interaktif berhalaman.
 */
async function openArcadeShop(interaction, user) {
  const userId = user.id;
  let activePage = 0;
  let viewMode = "list"; // "list" | "confirm"
  let pendingPrize = null;
  let pendingQty = 1;

  async function balanceNow() {
    const profile = await cacheManager.getUserProfile(userId);
    return {
      profile,
      balance: currencyHelper.balanceOf(MEDAL, { profile }),
    };
  }

  async function renderList() {
    viewMode = "list";
    pendingPrize = null;
    pendingQty = 1;
    const { balance } = await balanceNow();
    const paged = paginateCatalog(
      ARCADE_SHOP_ITEMS,
      activePage,
      ITEMS_PER_PAGE,
    );
    activePage = paged.page;

    const body = formatCatalogPageBody({
      pageItems: paged.items,
      currencyShort: MEDAL.short,
      getPrice: (it) => it.price,
      getBadgeNote: (it) => (it.nonBulk ? "Koleksi Unik" : it.rarity || ""),
      page: paged.page,
      totalPages: paged.totalPages,
    });

    const pageRow = buildCatalogPaginationRow({
      prefix: "arcshop",
      page: paged.page,
      totalPages: paged.totalPages,
      itemCount: paged.items.length,
    });

    const navRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("arcade_hub")
        .setLabel("Kembali ke Arcade Hub")
        .setEmoji(safeButtonEmoji("arcade", "🎮"))
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("arcade_profile")
        .setLabel("Profil & Saldo MP")
        .setEmoji(safeButtonEmoji("users", "👤"))
        .setStyle(ButtonStyle.Secondary),
    );

    return buildContainerV2({
      accentColorHex: "#9B59B6",
      authorName: "Naura Arcade - Kios Hadiah MP",
      title: `${e("ui_cart", "🛒")} Kios Hadiah Arcade`,
      iconURL: user.displayAvatarURL?.(),
      description: [
        `Tukarkan **Medali Permainan (MP)** hasil bermain minigame dengan item, voucher, atau banner koleksi!`,
        `${currencyHelper.emojiOf(MEDAL)} **Saldo MP Kamu:** \`${n(balance)}\` MP`,
        "",
        body,
      ].join("\n"),
      buttonsRow: [pageRow, navRow],
      footerText: "Naura Hoshino Ecosystem - Arcade Shop",
    });
  }

  async function renderConfirm(prize, quantity = 1) {
    viewMode = "confirm";
    const maxQty = prize.nonBulk ? 1 : prize.maxBulk || 10;
    const safeQty = prize.nonBulk
      ? 1
      : Math.max(1, Math.min(maxQty, Math.floor(Number(quantity) || 1)));
    pendingPrize = prize;
    pendingQty = safeQty;

    const { balance } = await balanceNow();
    const totalPrice = prize.price * safeQty;
    const after = balance - totalPrice;
    const stats = formatItemStatSummary(prize);
    const itemEmoji = resolveItemEmoji(prize);

    const qtyRow = prize.nonBulk
      ? null
      : buildQuantityRow({
          prefix: "arcshop",
          currentQty: safeQty,
          presets: [1, 3, 5],
          maxQty,
        });

    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("arcshop_confirm_buy")
        .setLabel(
          safeQty > 1 ? `Konfirmasi Tukar (${safeQty}x)` : "Konfirmasi Tukar",
        )
        .setEmoji(safeButtonEmoji("ui_check", "✅"))
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("arcshop_back")
        .setLabel("Kembali ke Daftar")
        .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("arcshop_close")
        .setLabel("Tutup")
        .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
        .setStyle(ButtonStyle.Danger),
    );

    const lines = [
      `Pastikan hadiah pilihanmu sudah sesuai sebelum Medali Permainan (MP) ditukar:`,
      "",
      `${itemEmoji} **${prize.name}**`,
      `> ${prize.description}`,
      stats ? `> *${e("stats", "📊")} ${stats}*` : null,
      "",
      safeQty > 1 ? `• **Jumlah:** **${safeQty}x**` : null,
      `• **Harga Satuan:** **${n(prize.price)} MP**`,
      safeQty > 1 ? `• **Total Harga:** **${n(totalPrice)} MP**` : null,
      `• **Saldo MP Sekarang:** **${n(balance)} MP**`,
      after >= 0
        ? `• **Sisa MP Setelah Tukar:** **${n(after)} MP**`
        : `• **Kekurangan MP:** **${n(Math.abs(after))} MP**`,
    ].filter(Boolean);

    return buildContainerV2({
      accentColorHex: "#9B59B6",
      authorName: "Naura Arcade - Kios Hadiah MP",
      title: `${e("ui_cart", "🛒")} Konfirmasi Penukaran MP`,
      iconURL: user.displayAvatarURL?.(),
      description: lines.join("\n"),
      buttonsRow: qtyRow ? [qtyRow, confirmRow] : [confirmRow],
      footerText: "Naura Hoshino Ecosystem - Arcade Shop",
    });
  }

  let activeCard = await renderList();
  const response =
    interaction.deferred || interaction.replied
      ? await interaction.editReply(activeCard)
      : await interaction.reply(activeCard);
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
        // Abaikan jika sudah tertutup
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
        msg.author.id === userId &&
        !msg.author.bot &&
        /^\d{1,3}(?:[\sxX*]+\d{1,2})?$/.test(String(msg.content || "").trim()),
      time: COLLECTOR_MS,
    });

    chatCollector.on("collect", async (msg) => {
      if (viewMode !== "list") return;
      const paged = paginateCatalog(
        ARCADE_SHOP_ITEMS,
        activePage,
        ITEMS_PER_PAGE,
      );
      const picked = resolveTypedSelection(msg.content, paged.items);
      msg.delete().catch(() => {});
      if (!picked.ok) return;
      activeCard = await renderConfirm(picked.item, picked.quantity);
      await interaction.editReply(activeCard).catch(() => {});
    });
  }

  collector.on("collect", async (i) => {
    if (
      i.customId === "arcade_hub" ||
      i.customId === "arcade_profile" ||
      i.customId === "arcade_leaderboard" ||
      i.customId === "arcade_daily"
    ) {
      stopChat("navigated");
      collector.stop("navigated");
      return;
    }

    if (i.customId === "arcshop_pick_modal") {
      const paged = paginateCatalog(
        ARCADE_SHOP_ITEMS,
        activePage,
        ITEMS_PER_PAGE,
      );
      const modal = buildPickNumberModal({
        customId: `arcshop_modal_${i.id}`,
        maxNumber: paged.items.length,
      });
      await i.showModal(modal);
      const submitted = await i
        .awaitModalSubmit({
          filter: (m) =>
            m.customId === `arcshop_modal_${i.id}` && m.user.id === userId,
          time: 45000,
        })
        .catch(() => null);
      if (!submitted) return;
      await submitted.deferUpdate().catch(() => {});
      const raw = submitted.fields.getTextInputValue("item_number");
      const picked = resolveTypedSelection(raw, paged.items);
      if (!picked.ok) {
        return submitted.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Nomor Tidak Valid",
              description: `Masukkan angka antara **1** sampai **${paged.items.length}**.`,
              footerText: "Naura Hoshino Ecosystem - Arcade Shop",
            }),
          ),
        );
      }
      activeCard = await renderConfirm(picked.item, picked.quantity);
      return submitted.editReply(activeCard).catch(() => {});
    }

    if (i.customId === "arcshop_qty_modal") {
      if (!pendingPrize || pendingPrize.nonBulk) {
        return i.deferUpdate().catch(() => {});
      }
      const maxQty = pendingPrize.maxBulk || 10;
      const modal = buildQuantityModal({
        customId: `arcshop_qty_${i.id}`,
        title: "Atur Jumlah Tukar",
        label: `Masukkan jumlah (1 - ${maxQty})`,
        currentQty: pendingQty,
        maxQty,
      });
      await i.showModal(modal);
      const submitted = await i
        .awaitModalSubmit({
          filter: (m) =>
            m.customId === `arcshop_qty_${i.id}` && m.user.id === userId,
          time: 45000,
        })
        .catch(() => null);
      if (!submitted) return;
      await submitted.deferUpdate().catch(() => {});
      const rawQty = Number.parseInt(
        submitted.fields.getTextInputValue("item_qty"),
        10,
      );
      if (!Number.isSafeInteger(rawQty) || rawQty < 1 || rawQty > maxQty) {
        return submitted.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Jumlah Tidak Valid",
              description: `Masukkan angka antara **1** sampai **${maxQty}**.`,
              footerText: "Naura Hoshino Ecosystem - Arcade Shop",
            }),
          ),
        );
      }
      activeCard = await renderConfirm(pendingPrize, rawQty);
      return submitted.editReply(activeCard).catch(() => {});
    }

    await i.deferUpdate();

    if (i.customId === "arcshop_close") {
      stopChat("closed");
      collector.stop("closed");
      return i.editReply(disableContainerV2(activeCard)).catch(() => {});
    }

    if (i.customId === "arcshop_back") {
      activeCard = await renderList();
      return i.editReply(activeCard);
    }

    if (i.customId === "arcshop_page_prev") {
      activePage = Math.max(0, activePage - 1);
      activeCard = await renderList();
      return i.editReply(activeCard);
    }

    if (i.customId === "arcshop_page_next") {
      activePage += 1;
      activeCard = await renderList();
      return i.editReply(activeCard);
    }

    if (
      i.customId.startsWith("arcshop_qty_") &&
      pendingPrize &&
      !pendingPrize.nonBulk
    ) {
      const nextQty = Number.parseInt(
        i.customId.replace("arcshop_qty_", ""),
        10,
      );
      if (Number.isSafeInteger(nextQty) && nextQty >= 1) {
        activeCard = await renderConfirm(pendingPrize, nextQty);
        return i.editReply(activeCard);
      }
    }

    if (i.customId === "arcshop_confirm_buy" && pendingPrize) {
      const chosen = pendingPrize;
      const qty = pendingQty;
      const res = await buyArcadePrize({
        userId,
        prizeId: chosen.id,
        quantity: qty,
      });

      if (!res.ok) {
        const msg =
          res.reason === "already_owned"
            ? `Kamu sudah memiliki **${chosen.name}** di ranselmu!`
            : res.reason === "insufficient"
              ? `Saldo MP tidak cukup! Kamu butuh **${n(res.cost)} MP** (kurang **${n(res.shortage)} MP**).`
              : "Penukaran gagal diproses. Saldo MP kamu tetap aman.";
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Penukaran Gagal",
              description: msg,
              footerText: "Naura Hoshino Ecosystem - Arcade Shop",
            }),
          ),
        );
        activeCard = await renderConfirm(chosen, qty);
        return i.editReply(activeCard);
      }

      const label =
        res.quantity > 1
          ? `${res.quantity}x ${res.prize.name}`
          : res.prize.name;
      await i.followUp(
        hidden(
          buildContainerV2({
            accentColorHex: ui.getColor("success") || "#22c55e",
            authorName: "Naura Arcade - Kios Hadiah MP",
            title: `${e("ui_check", "✅")} Penukaran Berhasil!`,
            description: [
              `Kamu menukar **${n(res.totalCost)} MP** dengan **${label}**!`,
              `${currencyHelper.emojiOf(MEDAL)} Sisa saldo MP: \`${n(res.balanceAfter)}\` MP`,
            ].join("\n"),
            footerText: "Naura Hoshino Ecosystem - Arcade Shop",
          }),
        ),
      );
      activeCard = await renderList();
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

  return response;
}

module.exports = {
  ARCADE_SHOP_ITEMS,
  findArcadePrize,
  buyArcadePrize,
  openArcadeShop,
};
