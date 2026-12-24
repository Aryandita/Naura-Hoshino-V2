"use strict";

/**
 * @module gacha
 * @description Subcommand /survival gacha - Katalog Banner Gacha 4 mata uang (SC, PD, VB, BA) dengan pity & multi-roll.
 *
 * Fitur Utama:
 * - Tampilan katalog bernomor utuh (tanpa pemotongan deskripsi)
 * - Mendukung 4 mata uang resmi: SC (gold), PD (standard), VB (premium), BA (adisha)
 * - Transaksi atomik via executeAtomicPayment + auto-refund jika gagal
 * - Konfirmasi multi-roll (1x / 5x / 10x atau 1x / 3x / 5x untuk adisha)
 */

const crypto = require("crypto");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const ui = require("../../../src/config/ui");
const cacheManager = require("../../../src/managers/cacheManager");
const currencyHelper = require("../../../src/survival/engines/currency");
const {
  addItemsAtomic,
} = require("../../../src/survival/engines/inventoryHelper");
const {
  BANNERS,
  getBannerPool,
} = require("../../../src/survival/data/gachaBanners");
const {
  executeAtomicPayment,
} = require("../../../src/utils/transactionHelper");
const {
  paginateCatalog,
  resolveTypedSelection,
  buildCatalogPaginationRow,
  buildPickNumberModal,
  buildQuantityModal,
  buildQuantityRow,
} = require("../../../src/survival/helpers/shopCatalogView");

const COLLECTOR_MS = 120000;
const ITEMS_PER_PAGE = 6;

const RARITY_RANK = {
  Biasa: 1,
  Langka: 2,
  Epic: 3,
  Legendary: 4,
  Mythic: 5,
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

function rarityMeta(rarity) {
  switch (rarity) {
    case "Mythic":
      return { color: "#EF4444", icon: e("berlian_adisha", "💎") };
    case "Legendary":
      return { color: "#F59E0B", icon: e("fire", "🔥") };
    case "Epic":
      return { color: "#A855F7", icon: e("sparkles", "✨") };
    case "Langka":
      return { color: "#3B82F6", icon: e("star", "🌟") };
    default:
      return { color: "#A0A0A0", icon: e("star", "⭐") };
  }
}

function pickPityRarity(bannerId) {
  if (bannerId === "premium" || bannerId === "adisha") return "Mythic";
  if (bannerId === "gold") return "Legendary";
  return Math.random() > 0.75 ? "Legendary" : "Epic";
}

function rollSingleRarity(banner, isPity) {
  if (isPity) return pickPityRarity(banner.id);
  const rng = Math.random() * 100;
  let cumulative = 0;
  for (const rate of banner.rates) {
    cumulative += rate.chance;
    if (rng <= cumulative) return rate.rarity;
  }
  return banner.rates[0].rarity;
}

/**
 * Eksekusi roll gacha secara atomik (mendukung 1 s.d. maxBatch roll sekaligus).
 */
async function executeGachaRoll({ userId, bannerId, quantity = 1, requestId }) {
  const bannerData = await getBannerPool(bannerId);
  if (!bannerData) {
    return { ok: false, reason: "invalid_banner" };
  }

  const { banner, pool } = bannerData;
  const maxBatch = banner.maxBatch || 10;
  const qty = Math.max(
    1,
    Math.min(maxBatch, Math.floor(Number(quantity) || 1)),
  );
  const c = currencyHelper.byKind(banner.currency);
  const totalCost = banner.cost * qty;
  const reqId =
    requestId ||
    `gacha_${userId}_${bannerId}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  const [profile, survival] = await Promise.all([
    cacheManager.getUserProfile(userId),
    cacheManager.getUserSurvival(userId),
  ]);
  const balanceBefore = currencyHelper.balanceOf(c, { profile, survival });
  if (balanceBefore < totalCost) {
    return {
      ok: false,
      reason: "insufficient",
      currency: c,
      cost: totalCost,
      shortage: totalCost - balanceBefore,
    };
  }

  const wonResults = [];
  let pityHitCount = 0;
  let finalPity = 0;

  const payment = await executeAtomicPayment({
    userId,
    amount: totalCost,
    currency: c.field,
    requestId: reqId,
    idempotency: "required",
    reason: `gacha_${bannerId}_${qty}x`,
    action: async () => {
      const mutateRes = await cacheManager.mutateUserSurvivalJson(
        userId,
        "rpg_state",
        (raw) => {
          const state =
            typeof raw === "string" ? JSON.parse(raw) : raw ? { ...raw } : {};
          if (!state.gacha) state.gacha = {};
          const prevPity = Number(state.gacha[bannerId]?.pity || 0);
          let curPity = prevPity;

          for (let idx = 0; idx < qty; idx += 1) {
            curPity += 1;
            const isPity = curPity >= banner.pityMax;
            const rarityRolled = rollSingleRarity(banner, isPity);
            if (isPity) {
              pityHitCount += 1;
              curPity = 0;
            }
            const candidates = pool[rarityRolled] || [];
            if (candidates.length === 0) {
              throw new Error(`Pool rarity ${rarityRolled} kosong`);
            }
            const itemWon =
              candidates[Math.floor(Math.random() * candidates.length)];
            wonResults.push({ item: itemWon, rarity: rarityRolled, isPity });
          }

          state.gacha[bannerId] = { pity: curPity };
          finalPity = curPity;
          return state;
        },
      );

      if (!mutateRes || !mutateRes.ok) {
        throw new Error("Gagal menyimpan pity gacha");
      }

      const itemPayload = wonResults.map((entry) => ({
        id: entry.item.id,
        name: entry.item.name,
        amount: 1,
      }));
      const addResult = await addItemsAtomic(userId, itemPayload);
      if (!addResult || !addResult.ok) {
        throw new Error("Gagal menambahkan hadiah gacha ke ransel");
      }
    },
  });

  if (!payment.ok) {
    return {
      ok: false,
      reason: payment.reason || "payment_failed",
      currency: c,
      cost: totalCost,
    };
  }

  return {
    ok: true,
    banner,
    currency: c,
    quantity: qty,
    totalCost,
    results: wonResults,
    pityHitCount,
    currentPity: finalPity,
    balanceAfter: Math.max(0, balanceBefore - totalCost),
  };
}

function formatRollResultPayload(res) {
  const top = res.results.reduce(
    (best, cur) =>
      (RARITY_RANK[cur.rarity] || 0) > (RARITY_RANK[best.rarity] || 0)
        ? cur
        : best,
    res.results[0],
  );
  const meta = rarityMeta(top.rarity);
  const currencyEmoji = currencyHelper.emojiOf(res.currency);

  const lines = [
    `Kamu melakukan **${res.quantity}x roll** di **${res.banner.name}** (${currencyEmoji} **-${n(res.totalCost)} ${res.currency.short}**):`,
    "",
  ];

  if (res.results.length === 1) {
    const entry = res.results[0];
    const em = rarityMeta(entry.rarity).icon;
    lines.push(
      `${em} **${entry.item.name}**`,
      `> *Kelangkaan:* **${entry.rarity}**${entry.isPity ? ` ${e("celebrate", "🎉")} *(Pity!)*` : ""}`,
      `> *Deskripsi:* ${entry.item.description || "Barang langka hasil gacha."}`,
    );
  } else {
    res.results.forEach((entry, idx) => {
      const em = rarityMeta(entry.rarity).icon;
      const pityTag = entry.isPity ? " *(Pity!)*" : "";
      lines.push(
        `**\`[${idx + 1}]\`** ${em} **${entry.item.name}** - *${entry.rarity}*${pityTag}`,
      );
    });
  }

  lines.push(
    "",
    `${currencyEmoji} Sisa saldo ${res.currency.short}: \`${n(res.balanceAfter)}\``,
    res.pityHitCount > 0
      ? `${e("celebrate", "🎉")} **Pity Tercapai (${res.pityHitCount}x)!** Pity sekarang: \`${res.currentPity}/${res.banner.pityMax}\``
      : `${e("info", "ℹ️")} *Pity Banner: \`${res.currentPity}/${res.banner.pityMax}\`*`,
  );

  return buildContainerV2({
    accentColorHex: meta.color,
    authorName: "Naura Wilds - Gacha & Peti Relik",
    title: `${e("gacha_store", "🎰")} Hasil Gacha: ${res.banner.name}`,
    description: lines.join("\n"),
    footerText: ui.getFooter("survival"),
  });
}

async function sendResult(interaction, payload) {
  if (interaction.deferred || interaction.replied) {
    return interaction.editReply(payload);
  }
  return interaction.reply(payload);
}

module.exports = {
  executeGachaRoll,
  /**
   * Handler utama untuk command /survival gacha
   * @param {import("discord.js").ChatInputCommandInteraction} interaction
   */
  async execute(interaction) {
    const user = interaction.user;
    const userId = user.id;
    const directBannerId = interaction.options?.getString?.("banner");

    if (directBannerId) {
      const result = await executeGachaRoll({
        userId,
        bannerId: directBannerId,
        quantity: 1,
      });
      if (!result.ok) {
        if (result.reason === "invalid_banner") {
          return ui.sendError(
            interaction,
            "Banner gacha tersebut tidak ditemukan.",
            true,
          );
        }
        if (result.reason === "insufficient") {
          return ui.sendError(
            interaction,
            `Kamu membutuhkan **${n(result.cost)} ${result.currency.name} (${result.currency.short})** untuk roll di banner ini!`,
            true,
          );
        }
        return ui.sendError(
          interaction,
          "Terjadi kesalahan saat memproses gacha. Saldo kamu tetap aman.",
          true,
        );
      }
      return sendResult(interaction, formatRollResultPayload(result));
    }

    const bannerList = Object.values(BANNERS);
    let activePage = 0;
    let viewMode = "list"; // "list" | "confirm"
    let pendingBanner = null;
    let pendingQty = 1;

    async function readState() {
      const [profile, survival] = await Promise.all([
        cacheManager.getUserProfile(userId),
        cacheManager.getUserSurvival(userId),
      ]);
      const gachaState = survival?.rpg_state?.gacha || {};
      return { profile, survival, holders: { profile, survival }, gachaState };
    }

    async function renderList() {
      viewMode = "list";
      pendingBanner = null;
      pendingQty = 1;
      const { holders, gachaState } = await readState();
      const paged = paginateCatalog(bannerList, activePage, ITEMS_PER_PAGE);
      activePage = paged.page;

      const walletLine = [
        currencyHelper.FRAGMENT,
        currencyHelper.COIN,
        currencyHelper.COUPON,
        currencyHelper.DIAMOND,
      ]
        .map((kind) => {
          const cur = currencyHelper.byKind(kind);
          return `${currencyHelper.emojiOf(cur)} \`${n(currencyHelper.balanceOf(cur, holders))} ${cur.short}\``;
        })
        .join(" • ");

      const bodyLines = paged.items.map((b, idx) => {
        const cur = currencyHelper.byKind(b.currency);
        const curEmoji = currencyHelper.emojiOf(cur);
        const pityNow = Number(gachaState[b.id]?.pity || 0);
        const rateSummary = b.rates
          .map((r) => `${r.rarity} ${r.chance}%`)
          .join(" | ");
        return [
          `**\`[${idx + 1}]\`** ${curEmoji} **${b.name}** - **${n(b.cost)} ${cur.short}**/roll`,
          `> ${b.description}`,
          `> *${e("stats", "📊")} Pity: \`${pityNow}/${b.pityMax}\` • Peluang: ${rateSummary}*`,
        ].join("\n");
      });

      bodyLines.push(
        "",
        `${e("info", "💡")} **Cara Roll:** Ketik angka **\`1\`** s.d. **\`${paged.items.length}\`** *(atau **\`1 5\`** untuk 5x roll)* di chat ini *(Halaman **${paged.page + 1}/${paged.totalPages}**)* atau tekan tombol **Pilih Nomor**.`,
      );

      const pageRow = buildCatalogPaginationRow({
        prefix: "gacha",
        page: paged.page,
        totalPages: paged.totalPages,
        itemCount: paged.items.length,
      });

      return {
        paged,
        payload: buildContainerV2({
          accentColorHex: "#A855F7",
          authorName: "Naura Wilds - Gacha & Peti Relik",
          title: `${e("gacha_store", "🎰")} Katalog Peti Gacha (4 Mata Uang)`,
          iconURL: user.displayAvatarURL?.(),
          description: [
            `**Dompetmu:** ${walletLine}`,
            "",
            bodyLines.join("\n"),
          ].join("\n"),
          buttonsRow: [pageRow],
          footerText: ui.getFooter("survival"),
        }),
      };
    }

    async function renderConfirm(banner, quantity = 1) {
      viewMode = "confirm";
      const maxBatch = banner.maxBatch || 10;
      const safeQty = Math.max(
        1,
        Math.min(maxBatch, Math.floor(Number(quantity) || 1)),
      );
      pendingBanner = banner;
      pendingQty = safeQty;

      const { holders, gachaState } = await readState();
      const cur = currencyHelper.byKind(banner.currency);
      const balance = currencyHelper.balanceOf(cur, holders);
      const totalCost = banner.cost * safeQty;
      const after = balance - totalCost;
      const pityNow = Number(gachaState[banner.id]?.pity || 0);
      const rateSummary = banner.rates
        .map((r) => `${r.rarity} ${r.chance}%`)
        .join(" | ");

      const presets = banner.id === "adisha" ? [1, 3, 5] : [1, 5, 10];
      const qtyRow = buildQuantityRow({
        prefix: "gacha",
        currentQty: safeQty,
        presets,
        maxQty: maxBatch,
      });

      const confirmRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("gacha_confirm_roll")
          .setLabel(
            safeQty > 1 ? `Konfirmasi Roll (${safeQty}x)` : "Konfirmasi Roll",
          )
          .setEmoji(safeButtonEmoji("ui_check", "✅"))
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("gacha_back")
          .setLabel("Kembali ke Daftar")
          .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("gacha_close")
          .setLabel("Tutup")
          .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
          .setStyle(ButtonStyle.Danger),
      );

      return buildContainerV2({
        accentColorHex: "#A855F7",
        authorName: "Naura Wilds - Gacha & Peti Relik",
        title: `${e("gacha_store", "🎰")} Konfirmasi Roll Gacha`,
        iconURL: user.displayAvatarURL?.(),
        description: [
          `${currencyHelper.emojiOf(cur)} **${banner.name}**`,
          `> ${banner.description}`,
          `> *${e("stats", "📊")} Pity: \`${pityNow}/${banner.pityMax}\` • Peluang: ${rateSummary}*`,
          "",
          `• **Jumlah Roll:** **${safeQty}x**`,
          `• **Biaya per Roll:** **${n(banner.cost)} ${cur.name}** (${cur.short})`,
          `• **Total Biaya:** **${n(totalCost)} ${cur.name}** (${cur.short})`,
          `• **Saldo Sekarang:** **${n(balance)} ${cur.short}**`,
          after >= 0
            ? `• **Sisa Saldo Setelah Roll:** **${n(after)} ${cur.short}**`
            : `• **Kekurangan Saldo:** **${n(Math.abs(after))} ${cur.short}**`,
        ].join("\n"),
        buttonsRow: [qtyRow, confirmRow],
        footerText: ui.getFooter("survival"),
      });
    }

    const initial = await renderList();
    let activeCard = initial.payload;
    const response = await sendResult(interaction, activeCard);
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
          /^\d{1,3}(?:[\sxX*]+\d{1,2})?$/.test(
            String(msg.content || "").trim(),
          ),
        time: COLLECTOR_MS,
      });

      chatCollector.on("collect", async (msg) => {
        if (viewMode !== "list") return;
        const paged = paginateCatalog(bannerList, activePage, ITEMS_PER_PAGE);
        const picked = resolveTypedSelection(msg.content, paged.items);
        msg.delete().catch(() => {});
        if (!picked.ok) return;
        activeCard = await renderConfirm(picked.item, picked.quantity);
        await interaction.editReply(activeCard).catch(() => {});
      });
    }

    collector.on("collect", async (i) => {
      if (i.customId === "gacha_pick_modal") {
        const paged = paginateCatalog(bannerList, activePage, ITEMS_PER_PAGE);
        const modal = buildPickNumberModal({
          customId: `gacha_modal_${i.id}`,
          maxNumber: paged.items.length,
        });
        await i.showModal(modal);
        const submitted = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `gacha_modal_${i.id}` && m.user.id === userId,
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
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        activeCard = await renderConfirm(picked.item, picked.quantity);
        return submitted.editReply(activeCard).catch(() => {});
      }

      if (i.customId === "gacha_qty_modal") {
        if (!pendingBanner) return i.deferUpdate().catch(() => {});
        const maxBatch = pendingBanner.maxBatch || 10;
        const modal = buildQuantityModal({
          customId: `gacha_qty_${i.id}`,
          title: "Atur Jumlah Roll",
          label: `Masukkan jumlah roll (1 - ${maxBatch})`,
          currentQty: pendingQty,
          maxQty: maxBatch,
        });
        await i.showModal(modal);
        const submitted = await i
          .awaitModalSubmit({
            filter: (m) =>
              m.customId === `gacha_qty_${i.id}` && m.user.id === userId,
            time: 45000,
          })
          .catch(() => null);
        if (!submitted) return;
        await submitted.deferUpdate().catch(() => {});
        const rawQty = Number.parseInt(
          submitted.fields.getTextInputValue("item_qty"),
          10,
        );
        if (!Number.isSafeInteger(rawQty) || rawQty < 1 || rawQty > maxBatch) {
          return submitted.followUp(
            hidden(
              buildErrorContainerV2({
                title: "Jumlah Tidak Valid",
                description: `Masukkan angka antara **1** sampai **${maxBatch}**.`,
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
        }
        activeCard = await renderConfirm(pendingBanner, rawQty);
        return submitted.editReply(activeCard).catch(() => {});
      }

      await i.deferUpdate();

      if (i.customId === "gacha_close") {
        stopChat("closed");
        collector.stop("closed");
        return i.editReply(disableContainerV2(activeCard)).catch(() => {});
      }

      if (i.customId === "gacha_back") {
        const list = await renderList();
        activeCard = list.payload;
        return i.editReply(activeCard);
      }

      if (i.customId === "gacha_page_prev") {
        activePage = Math.max(0, activePage - 1);
        const list = await renderList();
        activeCard = list.payload;
        return i.editReply(activeCard);
      }

      if (i.customId === "gacha_page_next") {
        activePage += 1;
        const list = await renderList();
        activeCard = list.payload;
        return i.editReply(activeCard);
      }

      if (i.customId.startsWith("gacha_qty_") && pendingBanner) {
        const nextQty = Number.parseInt(
          i.customId.replace("gacha_qty_", ""),
          10,
        );
        if (Number.isSafeInteger(nextQty) && nextQty >= 1) {
          activeCard = await renderConfirm(pendingBanner, nextQty);
          return i.editReply(activeCard);
        }
      }

      if (i.customId === "gacha_confirm_roll" && pendingBanner) {
        const chosen = pendingBanner;
        const qty = pendingQty;
        const result = await executeGachaRoll({
          userId,
          bannerId: chosen.id,
          quantity: qty,
        });

        if (!result.ok) {
          await i.followUp(
            hidden(
              buildErrorContainerV2({
                title: `${e("akward", "😅")} Roll Gagal`,
                description:
                  result.reason === "insufficient"
                    ? `Saldo **${result.currency.name} (${result.currency.short})** tidak cukup! Butuh **${n(result.cost)} ${result.currency.short}**.`
                    : "Terjadi kesalahan saat memproses gacha. Saldo kamu tetap aman.",
                footerText: ui.getFooter("survival"),
              }),
            ),
          );
          activeCard = await renderConfirm(chosen, qty);
          return i.editReply(activeCard);
        }

        await i.followUp(hidden(formatRollResultPayload(result)));
        const list = await renderList();
        activeCard = list.payload;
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
