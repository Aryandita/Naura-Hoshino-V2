"use strict";

/**
 * @module cafe
 * @description Subcommand /survival life cafe - Kedai & Kopitiam Adisha (Naura Wilds)
 *
 * Fitur Utama:
 * - Progresi 2 Cabang Lokasi: Desa Sukamaju (SC) <-> Kota Pratama (PD, Lv 3+, 100 REP, 3.000 SC + 250 PD)
 * - Status kedai dengan Canvas card bertema Nusantara/Adisha
 * - Katalog Masak Menu berhalaman (6 resep dasar + 4 menu eksklusif Kota Pratama dengan buka resep PD)
 * - Menu Favorit Harian (bonus 1.5x SC/PD & 2x REP) + milestone 3 sajian/hari (+1 VB)
 * - Direktori "Kunjungi Kedai Lain" (P2P social loop dengan buff kuliner nyata)
 * - Kustomisasi 3 tema interior kedai berdasarkan level (Lv. 1 / 3 / 5)
 */

const { logger } = require("../../../src/managers/logger");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  MessageFlags,
} = require("discord.js");
const {
  buildContainerV2,
  buildErrorContainerV2,
  disableContainerV2,
} = require("../../../src/utils/NauraContainerBuilder");
const survivalUI = require("../../../src/utils/survivalUIHelper");
const ui = require("../../../src/config/ui");
const cacheManager = require("../../../src/managers/cacheManager");
const currencyHelper = require("../../../src/survival/engines/currency");
const {
  safeParseInventory,
} = require("../../../src/survival/engines/inventoryHelper");
const cafeEngine = require("../../../src/survival/engines/cafeEngine");
const {
  CAFE_BRANCHES,
  CAFE_RECIPES,
  CAFE_THEMES,
  resolveCafeTheme,
  resolveCafeBranch,
  getEffectiveBranchId,
  getRecipePrice,
  checkRecipeAccess,
  getDailyCraving,
  getRecipeById,
} = require("../../../src/survival/data/cafeRecipes");
const {
  formatActiveCafeBuffLine,
} = require("../../../src/survival/helpers/cafeBuffHelper");
const {
  paginateCatalog,
  resolveTypedSelection,
  buildCatalogPaginationRow,
  buildPickNumberModal,
  buildQuantityModal,
  buildQuantityRow,
} = require("../../../src/survival/helpers/shopCatalogView");
const canvasWorkerPool = require("../../../src/canvas/canvasWorkerPool");

const COLLECTOR_MS = 120000;
const ITEMS_PER_PAGE = 6;
const CAFE_IMAGE_NAME = "cafe_status.png";
const DEFAULT_RECIPE_ID = "kopi_gula_aren";
const SC = currencyHelper.byKind(currencyHelper.FRAGMENT);
const PD = currencyHelper.byKind(currencyHelper.COIN);

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

function n(value) {
  return (Number(value) || 0).toLocaleString("id-ID");
}

function safeButtonEmoji(name, fallback) {
  return ui.parseEmoji(ui.getEmoji(name) || fallback) || { name: fallback };
}

function recipeIcon(recipe) {
  return (
    (recipe && recipe.emojiKey && ui.getEmoji(recipe.emojiKey)) ||
    e("life_meal", "")
  );
}

function hidden(payload) {
  return {
    ...payload,
    flags:
      (payload.flags || MessageFlags.IsComponentsV2) | MessageFlags.Ephemeral,
  };
}

function countInventoryMap(rawInv) {
  const counts = {};
  for (const entry of safeParseInventory(rawInv)) {
    if (!entry || !entry.id) continue;
    counts[entry.id] = (counts[entry.id] || 0) + (Number(entry.amount) || 1);
  }
  return counts;
}

function formatDishSummary(dishes, branchId = "desa_sukamaju") {
  const isPratama = branchId === "kota_pratama";
  const cur = isPratama ? "PD" : "SC";
  const entries = Object.entries(dishes || {}).filter(
    ([, count]) => Number(count) > 0,
  );
  if (entries.length === 0) {
    return isPratama
      ? "_Etalase masih kosong. Di Kota Pratama, kas pasif PD hanya berjalan saat etalase terisi!_"
      : "_Etalase masih kosong. Masak hidangan baru agar kas pasif berjalan 100%!_";
  }
  return entries
    .map(([id, count]) => {
      const r = getRecipeById(id);
      const icon = recipeIcon(r);
      const name = r ? r.name : id;
      const price = getRecipePrice(r, branchId);
      return `- ${icon} **${name}**: \`${n(count)} porsi\` (*${n(price)} ${cur}*)`;
    })
    .join("\n");
}

function buildMainButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("cafe_cook_catalog")
      .setLabel("Masak Menu")
      .setEmoji(safeButtonEmoji("life_meal", "🍜"))
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId("cafe_btn_serve")
      .setLabel("Layani Tamu")
      .setEmoji(safeButtonEmoji("npc_group", "👥"))
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("cafe_btn_collect")
      .setLabel("Klaim Kas")
      .setEmoji(safeButtonEmoji("rpg_moneybag", "💰"))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("cafe_visit_list")
      .setLabel("Kunjungi Kedai")
      .setEmoji(safeButtonEmoji("ui_cart", "🛒"))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("cafe_branch_menu")
      .setLabel("Cabang & Tema")
      .setEmoji(safeButtonEmoji("ui_location", "📍"))
      .setStyle(ButtonStyle.Secondary),
  );
}

function getCookFailMessage(reason, targetRecipe, res = {}) {
  switch (reason) {
    case "RECIPE_NOT_FOUND":
      return `Resep dengan ID \`${targetRecipe}\` tidak ditemukan.`;
    case "PRATAMA_LOCKED":
      return "Menu ini eksklusif **Kota Pratama**! Buka lisensi cabang Kota Pratama terlebih dahulu di menu **Cabang & Tema**.";
    case "WRONG_BRANCH":
      return "Menu ini hanya bisa dimasak saat beroperasi di cabang **Kota Pratama**! Pindah cabang lewat menu **Cabang & Tema**.";
    case "RECIPE_PURCHASE_REQUIRED":
      return `Resep eksklusif ini perlu dibuka seharga **${n(res.unlockCostPd)} PD** terlebih dahulu di layar konfirmasi masak.`;
    case "RECIPE_LOCKED":
      return `Resep ini masih terkunci! Memerlukan kedai Level **${res.requiredLevel || 1}**.`;
    case "INSUFFICIENT_INGREDIENTS":
      return "Bahan mentah di ranselmu tidak cukup untuk memasak jumlah tersebut!";
    default:
      return "Gagal memasak menu kedai.";
  }
}

function getOrderFailMessage(
  reason,
  targetUserId,
  targetRecipe,
  price,
  currency = "SC",
) {
  switch (reason) {
    case "CANNOT_ORDER_FROM_SELF":
      return "Kamu tidak bisa memesan hidangan dari kedaimu sendiri!";
    case "SELLER_NO_CAFE":
      return `<@${targetUserId}> belum membuka kedai!`;
    case "OUT_OF_STOCK":
      return `Menu \`${targetRecipe}\` di kedai <@${targetUserId}> sedang habis!`;
    case "INSUFFICIENT_FUNDS":
      return `Saldo ${currency === "PD" ? "Pratama Dollar (PD)" : "Sukamaju Koin (SC)"} kamu tidak cukup (${n(price)} ${currency})!`;
    default:
      return "Gagal memesan hidangan.";
  }
}

module.exports = {
  name: "cafe",
  description:
    "Kelola Kedai & Kopitiam Adisha (Sukamaju SC / Pratama PD), masak hidangan berkhasiat, dan kunjungi kedai pemain lain!",

  async execute(interaction) {
    const action = interaction.options?.getString?.("aksi") || "status";
    const recipeId = interaction.options?.getString?.("resep") || null;
    const targetUser = interaction.options?.getUser?.("target_user") || null;
    const userId = interaction.user.id;
    const username = interaction.user.displayName || interaction.user.username;

    if (action === "cook") {
      return handleDirectCook(interaction, userId, recipeId);
    }
    if (action === "serve") {
      return handleDirectServe(interaction, userId);
    }
    if (action === "collect") {
      return handleDirectCollect(interaction, userId);
    }
    if (action === "order") {
      return handleDirectOrder(
        interaction,
        userId,
        username,
        targetUser,
        recipeId,
      );
    }
    return handleCafeHub(interaction, userId, username);
  },
};

async function handleCafeHub(interaction, userId, username) {
  let viewMode = "main"; // "main" | "cook" | "cook_confirm" | "visit_list" | "visit_menu" | "visit_confirm" | "branch" | "themes"
  let cookPage = 0;
  let visitPage = 0;
  let pendingRecipe = null;
  let pendingQty = 1;
  let selectedCafe = null;
  let selectedCafeDish = null;

  async function renderMain() {
    viewMode = "main";
    pendingRecipe = null;
    selectedCafe = null;
    selectedCafeDish = null;

    const [cafe, survival] = await Promise.all([
      cafeEngine.openOrGetCafe(userId, username),
      cacheManager.getUserSurvival(userId),
    ]);
    const theme = resolveCafeTheme(cafe.theme);
    const branchId = getEffectiveBranchId(cafe);
    const branchInfo = resolveCafeBranch(branchId);
    const isPratama = branchId === "kota_pratama";
    const cur = isPratama ? "PD" : "SC";
    const pendingCash = isPratama
      ? Number(cafe.uncollectedPd || 0)
      : Number(cafe.uncollectedRevenue || 0);
    const craving = getDailyCraving(Date.now(), branchId);
    const today = cafeEngine.utcDateKey();
    const dailyState = survival?.rpg_state?.cafeDaily;
    const dailyServed =
      dailyState && dailyState.date === today
        ? Number(dailyState.served || 0)
        : 0;
    const vbDone = Boolean(
      dailyState && dailyState.date === today && dailyState.vbClaimed,
    );
    const activeBuffLine = formatActiveCafeBuffLine(survival);
    const files = [];
    try {
      const cardBuffer = await canvasWorkerPool.execute("renderCafe", cafe);
      files.push(new AttachmentBuilder(cardBuffer, { name: CAFE_IMAGE_NAME }));
    } catch (err) {
      logger.warn(
        "[cafe:renderMain] Render canvas kedai gagal: " + (err?.message || err),
      );
    }

    const rateDesc = isPratama
      ? cafe.showcaseActive
        ? `${cafe.hourlyRate} PD/jam`
        : "0 PD/jam - isi etalase!"
      : cafe.showcaseActive
        ? `100% Aktif (${cafe.hourlyRate} SC/jam)`
        : `25% Istirahat (${cafe.hourlyRate} SC/jam)`;

    const lines = [
      `${e("ui_location", "📍")} **Cabang Aktif:** **${branchInfo.regionLabel}** *(Mata Uang: **${cur}**)* • ${e("ui_palette", "🎨")} **Tema:** **${theme.name}**`,
      `${e("ui_star", "⭐")} **Reputasi:** \`${n(cafe.reputation)} REP\` *(Lv. ${cafe.level} -> ${cafe.level * 100} REP)* • ${e("npc_group", "👥")} **Tamu:** \`${n(cafe.customersServed)}\``,
      `${e("rpg_moneybag", "💰")} **Kas Pasif:** \`${n(pendingCash)} ${cur}\` *(${rateDesc})*`,
      `${e("ui_trophy", "🏆")} **Menu Favorit Hari Ini:** ${recipeIcon(craving)} **${craving.name}** *(Bonus 1.5x ${cur} & 2x REP)*`,
      `${e("vb", "🎟️")} **Target Sajian Harian:** \`${Math.min(dailyServed, cafeEngine.DAILY_VB_TARGET)}/${cafeEngine.DAILY_VB_TARGET}\` ${vbDone ? "*(+1 VB hari ini selesai!)*" : "*(Sajikan 3x untuk +1 VB)*"}`,
      activeBuffLine
        ? `${e("sparkle", "✨")} **Buff Aktif:** ${activeBuffLine}`
        : null,
      "",
      `${e("life_meal", "🍜")} **Menu Aktif di Etalase:**`,
      formatDishSummary(cafe.activeDishes, branchId),
    ].filter((line) => line !== null);

    return buildContainerV2({
      accentColorHex: theme.primary,
      authorName: "Kedai & Kopitiam Adisha",
      title: `${e("life_cafe", "☕")} ${cafe.cafeName} (Level ${cafe.level})`,
      description: lines.join("\n"),
      files,
      buttonsRow: [
        buildMainButtons(),
        survivalUI.buildSurvivalActionRow("vitals", userId, {
          exclude: ["cafe"],
          survival,
        }),
      ],
      footerText: ui.getFooter("survival"),
    });
  }

  async function renderBranchMenu() {
    viewMode = "branch";
    const [cafe, survival, profile] = await Promise.all([
      cafeEngine.openOrGetCafe(userId, username),
      cacheManager.getUserSurvival(userId),
      cacheManager.getUserProfile(userId),
    ]);
    const branchId = getEffectiveBranchId(cafe);
    const meta = CAFE_BRANCHES.kota_pratama;
    const balSc = currencyHelper.balanceOf(SC, { survival });
    const balPd = currencyHelper.balanceOf(PD, { profile });

    if (!cafe.pratamaUnlocked) {
      const okLv = (cafe.level || 1) >= meta.requiredLevel;
      const okRep = (cafe.reputation || 0) >= meta.requiredReputation;
      const okSc = balSc >= meta.unlockCostSc;
      const okPd = balPd >= meta.unlockCostPd;
      const canUnlock = okLv && okRep && okSc && okPd;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("cafe_unlock_pratama")
          .setLabel("Buka Lisensi Pratama")
          .setEmoji(safeButtonEmoji("ui_unlock", "🔓"))
          .setStyle(ButtonStyle.Success)
          .setDisabled(!canUnlock),
        new ButtonBuilder()
          .setCustomId("cafe_theme_menu")
          .setLabel("Ganti Tema")
          .setEmoji(safeButtonEmoji("ui_palette", "🎨"))
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("cafe_back_main")
          .setLabel("Kembali")
          .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
          .setStyle(ButtonStyle.Secondary),
      );

      return buildContainerV2({
        accentColorHex: "#F59E0B",
        authorName: "Cabang & Lisensi Kedai Adisha",
        title: `${e("ui_location", "📍")} Ekspansi ke Kota Pratama`,
        description: [
          "Saat ini kedaimu beroperasi di **Desa Sukamaju** *(menghasilkan **SC**)*.",
          "Buka **Lisensi Cabang Kota Pratama** agar bisa berpindah lokasi operasional antara **Sukamaju (SC)** dan **Kota Pratama (PD)** kapan saja!",
          "",
          "**Keuntungan Cabang Kota Pratama:**",
          "- Pendapatan pasif **8 - 25 PD/jam** *(wajib stok etalase, maks 12 jam)*",
          "- Penjualan tamu & P2P langsung dibayar dalam **Pratama Dollar (PD)**",
          "- Akses **4 Menu Spesial Eksklusif Kota Pratama** *(gratis Kopi Arabika +12% PD)*",
          "",
          "**Syarat Lisensi:**",
          `- ${okLv ? e("ui_check", "") : e("ui_cross", "")} Level Kedai: \`${cafe.level}/${meta.requiredLevel}\``,
          `- ${okRep ? e("ui_check", "") : e("ui_cross", "")} Reputasi: \`${n(cafe.reputation)}/${n(meta.requiredReputation)} REP\``,
          `- ${okSc ? e("ui_check", "") : e("ui_cross", "")} Saldo SC: \`${n(balSc)}/${n(meta.unlockCostSc)} SC\``,
          `- ${okPd ? e("ui_check", "") : e("ui_cross", "")} Saldo PD: \`${n(balPd)}/${n(meta.unlockCostPd)} PD\``,
        ].join("\n"),
        buttonsRow: [row],
        footerText: ui.getFooter("survival"),
      });
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("cafe_switch_desa_sukamaju")
        .setLabel("Desa Sukamaju (SC)")
        .setEmoji(safeButtonEmoji("ui_home", "🏡"))
        .setStyle(
          branchId === "desa_sukamaju"
            ? ButtonStyle.Success
            : ButtonStyle.Primary,
        )
        .setDisabled(branchId === "desa_sukamaju"),
      new ButtonBuilder()
        .setCustomId("cafe_switch_kota_pratama")
        .setLabel("Kota Pratama (PD)")
        .setEmoji(safeButtonEmoji("rpg_castle", "🏙️"))
        .setStyle(
          branchId === "kota_pratama"
            ? ButtonStyle.Success
            : ButtonStyle.Primary,
        )
        .setDisabled(branchId === "kota_pratama"),
      new ButtonBuilder()
        .setCustomId("cafe_theme_menu")
        .setLabel("Ganti Tema")
        .setEmoji(safeButtonEmoji("ui_palette", "🎨"))
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("cafe_back_main")
        .setLabel("Kembali")
        .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
        .setStyle(ButtonStyle.Secondary),
    );

    return buildContainerV2({
      accentColorHex: branchId === "kota_pratama" ? "#38BDF8" : "#10B981",
      authorName: "Cabang & Lisensi Kedai Adisha",
      title: `${e("ui_location", "📍")} Kelola Cabang Operasional`,
      description: [
        `Cabang aktif saat ini: **${resolveCafeBranch(branchId).name}** (**${branchId === "kota_pratama" ? "PD" : "SC"}**)`,
        "",
        `- **Desa Sukamaju (SC):** Pasif \`100%\` aktif / \`25%\` istirahat, ramah pemula.`,
        `- **Kota Pratama (PD):** Pasif \`8-25 PD/jam\` *(wajib stok etalase)* + 4 menu eksklusif Pratama.`,
        "",
        "-# Kas pasif yang masih tersimpan akan dicairkan otomatis saat kamu berpindah cabang.",
      ].join("\n"),
      buttonsRow: [row],
      footerText: ui.getFooter("survival"),
    });
  }

  async function renderCookCatalog() {
    viewMode = "cook";
    pendingRecipe = null;
    const [cafe, profile] = await Promise.all([
      cafeEngine.openOrGetCafe(userId, username),
      cacheManager.getUserProfile(userId),
    ]);
    const branchId = getEffectiveBranchId(cafe);
    const cur = branchId === "kota_pratama" ? "PD" : "SC";
    const invMap = countInventoryMap(profile?.inventory);
    const paged = paginateCatalog(CAFE_RECIPES, cookPage, ITEMS_PER_PAGE);
    cookPage = paged.page;
    const craving = getDailyCraving(Date.now(), branchId);

    const lines = paged.items.map((r, idx) => {
      const access = checkRecipeAccess(cafe, r);
      const price = getRecipePrice(r, branchId);
      const cravingTag =
        r.id === craving.id ? ` ${e("ui_trophy", "")} *(Favorit!)*` : "";
      const branchTag =
        r.branchExclusive === "kota_pratama" ? " `[Pratama]`" : "";
      let lockTag = "";
      if (!access.allowed) {
        if (access.reason === "PRATAMA_LOCKED") {
          lockTag = ` ${e("mod_lock", "")} *(Lisensi Pratama)*`;
        } else if (access.reason === "WRONG_BRANCH") {
          lockTag = ` ${e("ui_location", "")} *(Pindah ke Pratama)*`;
        } else if (access.reason === "RECIPE_PURCHASE_REQUIRED") {
          lockTag = ` ${e("mod_lock", "")} *(Beli Resep: ${n(access.unlockCostPd)} PD)*`;
        } else {
          lockTag = ` ${e("mod_lock", "")} *(Lv. ${r.requiredLevel})*`;
        }
      }
      const ingStatus = r.ingredients
        .map((ing) => {
          const owned = invMap[ing.id] || 0;
          return `${ing.name} \`${owned}/${ing.amount}\``;
        })
        .join(", ");
      return [
        `**\`[${idx + 1}]\`** ${recipeIcon(r)} **${r.name}**${branchTag} - **${n(price)} ${cur}**${cravingTag}${lockTag}`,
        `> ${r.description}`,
        `> *${e("stats", "")} Khasiat: ${r.buff.description} (${r.buff.durationHours}j)*`,
        `> *Bahan: ${ingStatus}*`,
      ].join("\n");
    });

    lines.push(
      "",
      `${e("info", "")} **Cara Masak:** Ketik angka **\`1\`** s.d. **\`${paged.items.length}\`** *(atau **\`1 3\`** untuk masak 3x)* di chat ini atau tekan tombol **Pilih Nomor**.`,
    );

    const pageRow = buildCatalogPaginationRow({
      prefix: "cafecook",
      page: paged.page,
      totalPages: paged.totalPages,
      itemCount: paged.items.length,
    });
    const backRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("cafe_back_main")
        .setLabel("Kembali ke Kedai")
        .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
        .setStyle(ButtonStyle.Secondary),
    );

    return buildContainerV2({
      accentColorHex: resolveCafeTheme(cafe.theme).primary,
      authorName: "Dapur Kedai Adisha",
      title: `${e("life_meal", "")} Buku Resep & Masak Menu (${cur})`,
      description: lines.join("\n"),
      buttonsRow: [pageRow, backRow],
      footerText: ui.getFooter("survival"),
    });
  }

  async function renderCookConfirm(recipe, quantity = 1) {
    viewMode = "cook_confirm";
    const safeQty = Math.max(
      1,
      Math.min(10, Math.floor(Number(quantity) || 1)),
    );
    pendingRecipe = recipe;
    pendingQty = safeQty;

    const [cafe, profile] = await Promise.all([
      cafeEngine.openOrGetCafe(userId, username),
      cacheManager.getUserProfile(userId),
    ]);
    const branchId = getEffectiveBranchId(cafe);
    const cur = branchId === "kota_pratama" ? "PD" : "SC";
    const price = getRecipePrice(recipe, branchId);
    const invMap = countInventoryMap(profile?.inventory);
    const access = checkRecipeAccess(cafe, recipe);
    const balPd = currencyHelper.balanceOf(PD, { profile });
    const canAffordAll = recipe.ingredients.every(
      (ing) => (invMap[ing.id] || 0) >= ing.amount * safeQty,
    );

    const ingLines = recipe.ingredients.map((ing) => {
      const owned = invMap[ing.id] || 0;
      const need = ing.amount * safeQty;
      const mark = owned >= need ? e("ui_check", "") : e("ui_cross", "");
      return `• ${mark} **${ing.name}**: \`${owned}/${need}\``;
    });

    const rows = [];
    if (access.reason === "RECIPE_PURCHASE_REQUIRED") {
      const unlockRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("cafecook_unlock_recipe")
          .setLabel(`Buka Resep (${n(access.unlockCostPd)} PD)`)
          .setEmoji(safeButtonEmoji("ui_unlock", "🔓"))
          .setStyle(ButtonStyle.Success)
          .setDisabled(balPd < access.unlockCostPd),
        new ButtonBuilder()
          .setCustomId("cafe_cook_catalog")
          .setLabel("Kembali ke Resep")
          .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("cafe_close")
          .setLabel("Tutup")
          .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
          .setStyle(ButtonStyle.Danger),
      );
      rows.push(unlockRow);
    } else {
      const qtyRow = buildQuantityRow({
        prefix: "cafecook",
        currentQty: safeQty,
        presets: [1, 3, 5],
        maxQty: 10,
      });
      let btnLabel = safeQty > 1 ? `Masak ${safeQty} Porsi` : "Masak 1 Porsi";
      if (!access.allowed) {
        if (access.reason === "PRATAMA_LOCKED")
          btnLabel = "Butuh Lisensi Pratama";
        else if (access.reason === "WRONG_BRANCH")
          btnLabel = "Pindah ke Pratama";
        else btnLabel = `Terkunci (Lv. ${recipe.requiredLevel})`;
      }
      const confirmRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("cafecook_confirm")
          .setLabel(btnLabel)
          .setEmoji(safeButtonEmoji("ui_check", "✅"))
          .setStyle(ButtonStyle.Success)
          .setDisabled(!access.allowed || !canAffordAll),
        new ButtonBuilder()
          .setCustomId("cafe_cook_catalog")
          .setLabel("Kembali ke Resep")
          .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("cafe_close")
          .setLabel("Tutup")
          .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
          .setStyle(ButtonStyle.Danger),
      );
      rows.push(qtyRow, confirmRow);
    }

    const extraNote =
      access.reason === "RECIPE_PURCHASE_REQUIRED"
        ? `\n${e("ui_lock", "")} **Resep Spesial Kota Pratama** - Buka sekali seharga **${n(access.unlockCostPd)} PD** *(Saldo PD kamu: \`${n(balPd)} PD\`)*`
        : "";

    return buildContainerV2({
      accentColorHex: resolveCafeTheme(cafe.theme).primary,
      authorName: "Dapur Kedai Adisha",
      title: `${recipeIcon(recipe)} Konfirmasi Masak: ${recipe.name}`,
      description: [
        `> ${recipe.description}`,
        `> *${e("stats", "")} Harga Jual: **${n(price)} ${cur}**/porsi • Buff: ${recipe.buff.description} (${recipe.buff.durationHours}j)*`,
        extraNote,
        "",
        `**Jumlah Masak:** **${safeQty} porsi** *(+${n(safeQty * 10)} REP)*`,
        `**Kebutuhan Bahan:**`,
        ...ingLines,
      ]
        .filter((line) => line !== "")
        .join("\n"),
      buttonsRow: rows,
      footerText: ui.getFooter("survival"),
    });
  }

  async function renderVisitList() {
    viewMode = "visit_list";
    selectedCafe = null;
    selectedCafeDish = null;
    const cafes = await cafeEngine.listOpenCafes(userId, 24);
    if (cafes.length === 0) {
      return buildContainerV2({
        accentColorHex: "#D97706",
        authorName: "Direktori Kedai Adisha",
        title: `${e("ui_cart", "")} Kunjungi Kedai Pemain Lain`,
        description:
          "Saat ini belum ada kedai pemain lain yang memiliki stok etalase. Masak menu di kedaimu agar namamu muncul di sini!",
        buttonsRow: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("cafe_back_main")
              .setLabel("Kembali ke Kedai")
              .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
              .setStyle(ButtonStyle.Secondary),
          ),
        ],
        footerText: ui.getFooter("survival"),
      });
    }

    const paged = paginateCatalog(cafes, visitPage, ITEMS_PER_PAGE);
    visitPage = paged.page;
    const lines = paged.items.map((c, idx) => {
      const bLabel =
        c.branch === "kota_pratama" ? "Pratama - PD" : "Sukamaju - SC";
      return [
        `**\`[${idx + 1}]\`** ${e("life_cafe", "")} **${c.cafeName}** \`[${bLabel}]\` *(Lv. ${c.level} • ${n(c.reputation)} REP)*`,
        `> Pemilik: <@${c.userId}> • Tema: **${c.themeInfo.name}** • Etalase: **${c.menuKinds} menu (${n(c.dishCount)} porsi)**`,
      ].join("\n");
    });
    lines.push(
      "",
      `${e("info", "")} **Pilih Kedai:** Ketik angka **\`1\`** s.d. **\`${paged.items.length}\`** di chat ini atau tekan tombol **Pilih Nomor**.`,
    );

    const pageRow = buildCatalogPaginationRow({
      prefix: "cafevisit",
      page: paged.page,
      totalPages: paged.totalPages,
      itemCount: paged.items.length,
    });
    const backRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("cafe_back_main")
        .setLabel("Kembali ke Kedai")
        .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
        .setStyle(ButtonStyle.Secondary),
    );

    return {
      cafes: paged.items,
      payload: buildContainerV2({
        accentColorHex: "#D97706",
        authorName: "Direktori Kedai Adisha",
        title: `${e("ui_cart", "")} Kunjungi Kedai Pemain Lain`,
        description: lines.join("\n"),
        buttonsRow: [pageRow, backRow],
        footerText: ui.getFooter("survival"),
      }),
    };
  }

  async function renderVisitMenu(targetCafe) {
    viewMode = "visit_menu";
    selectedCafe = targetCafe;
    selectedCafeDish = null;
    const branchId = getEffectiveBranchId(targetCafe);
    const isPratama = branchId === "kota_pratama";
    const cur = isPratama ? "PD" : "SC";
    const [survival, profile] = await Promise.all([
      cacheManager.getUserSurvival(userId),
      cacheManager.getUserProfile(userId),
    ]);
    const bal = currencyHelper.balanceOf(isPratama ? PD : SC, {
      survival,
      profile,
    });
    const stockEntries = Object.entries(targetCafe.activeDishes || {})
      .filter(([, cnt]) => Number(cnt) > 0)
      .map(([id, cnt]) => {
        const r = getRecipeById(id);
        return r
          ? {
              ...r,
              stock: Number(cnt),
              displayPrice: getRecipePrice(r, branchId),
            }
          : null;
      })
      .filter(Boolean);

    const lines = stockEntries.map((r, idx) =>
      [
        `**\`[${idx + 1}]\`** ${recipeIcon(r)} **${r.name}** \`(Stok: ${n(r.stock)})\` - **${n(r.displayPrice)} ${cur}**`,
        `> ${r.description}`,
        `> *${e("stats", "")} Khasiat Nyata: ${r.buff.description} (${r.buff.durationHours}j)*`,
      ].join("\n"),
    );
    lines.push(
      "",
      `${e("info", "")} **Pesan Menu:** Ketik angka **\`1\`** s.d. **\`${stockEntries.length}\`** di chat ini atau tekan tombol **Pilih Nomor**.`,
    );

    const pageRow = buildCatalogPaginationRow({
      prefix: "cafemenu",
      page: 0,
      totalPages: 1,
      itemCount: stockEntries.length,
    });
    const backRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("cafe_visit_list")
        .setLabel("Daftar Kedai")
        .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("cafe_back_main")
        .setLabel("Kembali ke Kedai")
        .setStyle(ButtonStyle.Secondary),
    );

    return {
      dishes: stockEntries,
      payload: buildContainerV2({
        accentColorHex: targetCafe.themeInfo?.primary || "#D97706",
        authorName: `Kedai ${isPratama ? "Kota Pratama" : "Desa Sukamaju"} - ${targetCafe.themeInfo?.name || "Adisha"}`,
        title: `${e("life_cafe", "")} ${targetCafe.cafeName}`,
        description: [
          `Pemilik: <@${targetCafe.userId}> • ${currencyHelper.emojiOf(isPratama ? PD : SC)} **Saldo Kamu:** \`${n(bal)} ${cur}\``,
          "",
          lines.join("\n") || "> *(Etalase sedang kosong.)*",
        ].join("\n"),
        buttonsRow: [pageRow, backRow],
        footerText: ui.getFooter("survival"),
      }),
    };
  }

  async function renderVisitConfirm(targetCafe, dish) {
    viewMode = "visit_confirm";
    selectedCafe = targetCafe;
    selectedCafeDish = dish;
    const branchId = getEffectiveBranchId(targetCafe);
    const isPratama = branchId === "kota_pratama";
    const cur = isPratama ? "PD" : "SC";
    const price = dish.displayPrice || getRecipePrice(dish, branchId);
    const [survival, profile] = await Promise.all([
      cacheManager.getUserSurvival(userId),
      cacheManager.getUserProfile(userId),
    ]);
    const bal = currencyHelper.balanceOf(isPratama ? PD : SC, {
      survival,
      profile,
    });
    const after = bal - price;

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("cafemenu_confirm_order")
        .setLabel("Konfirmasi Pesan")
        .setEmoji(safeButtonEmoji("ui_check", "✅"))
        .setStyle(ButtonStyle.Success)
        .setDisabled(after < 0),
      new ButtonBuilder()
        .setCustomId("cafemenu_back")
        .setLabel("Kembali ke Menu")
        .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("cafe_close")
        .setLabel("Tutup")
        .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
        .setStyle(ButtonStyle.Danger),
    );

    return buildContainerV2({
      accentColorHex: targetCafe.themeInfo?.primary || "#D97706",
      authorName: targetCafe.cafeName,
      title: `${recipeIcon(dish)} Konfirmasi Pesanan`,
      description: [
        `Pesan **${dish.name}** dari **${targetCafe.cafeName}** (<@${targetCafe.userId}>):`,
        `> ${dish.description}`,
        `> *${e("stats", "")} Khasiat Langsung Aktif: ${dish.buff.description} (${dish.buff.durationHours}j)*`,
        "",
        `• **Harga:** **${n(price)} ${cur}**`,
        `• **Saldo Sekarang:** **${n(bal)} ${cur}**`,
        after >= 0
          ? `• **Sisa Saldo:** **${n(after)} ${cur}**`
          : `• **Kekurangan:** **${n(Math.abs(after))} ${cur}**`,
      ].join("\n"),
      buttonsRow: [row],
      footerText: ui.getFooter("survival"),
    });
  }

  async function renderThemes() {
    viewMode = "themes";
    const cafe = await cafeEngine.openOrGetCafe(userId, username);
    const current = resolveCafeTheme(cafe.theme);
    const themes = Object.values(CAFE_THEMES);

    const lines = themes.map((t) => {
      const unlocked = (cafe.level || 1) >= t.requiredLevel;
      const tag =
        t.id === current.id
          ? ` ${e("ui_check", "")} *(Aktif)*`
          : unlocked
            ? ""
            : ` ${e("mod_lock", "")} *(Lv. ${t.requiredLevel})*`;
      return `• **${t.name}**${tag}\n> ${t.description}`;
    });

    const row = new ActionRowBuilder().addComponents(
      ...themes.map((t) =>
        new ButtonBuilder()
          .setCustomId(`cafe_set_theme_${t.id}`)
          .setLabel(t.name.slice(0, 24))
          .setStyle(
            t.id === current.id ? ButtonStyle.Success : ButtonStyle.Secondary,
          )
          .setDisabled((cafe.level || 1) < t.requiredLevel),
      ),
      new ButtonBuilder()
        .setCustomId("cafe_branch_menu")
        .setLabel("Kembali")
        .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
        .setStyle(ButtonStyle.Secondary),
    );

    return buildContainerV2({
      accentColorHex: current.primary,
      authorName: "Dekorasi Kedai Adisha",
      title: `${e("ui_palette", "")} Pilih Tema Interior Kedai`,
      description: lines.join("\n\n"),
      buttonsRow: [row],
      footerText: ui.getFooter("survival"),
    });
  }

  let activeCard = await renderMain();
  let lastVisitList = [];
  let lastVisitDishes = [];
  const msg = await interaction.editReply(activeCard);
  if (!msg || typeof msg.createMessageComponentCollector !== "function") {
    return msg;
  }

  const collector = msg.createMessageComponentCollector({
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
        /^\d{1,3}(?:[\sxX*]+\d{1,2})?$/.test(String(m.content || "").trim()),
      time: COLLECTOR_MS,
    });

    chatCollector.on("collect", async (m) => {
      if (viewMode === "cook") {
        const paged = paginateCatalog(CAFE_RECIPES, cookPage, ITEMS_PER_PAGE);
        const picked = resolveTypedSelection(m.content, paged.items);
        m.delete().catch(() => {});
        if (!picked.ok) return;
        activeCard = await renderCookConfirm(picked.item, picked.quantity);
        await interaction.editReply(activeCard).catch(() => {});
      } else if (viewMode === "visit_list" && lastVisitList.length > 0) {
        const picked = resolveTypedSelection(m.content, lastVisitList);
        m.delete().catch(() => {});
        if (!picked.ok) return;
        const menu = await renderVisitMenu(picked.item);
        lastVisitDishes = menu.dishes;
        activeCard = menu.payload;
        await interaction.editReply(activeCard).catch(() => {});
      } else if (
        viewMode === "visit_menu" &&
        selectedCafe &&
        lastVisitDishes.length > 0
      ) {
        const picked = resolveTypedSelection(m.content, lastVisitDishes);
        m.delete().catch(() => {});
        if (!picked.ok) return;
        activeCard = await renderVisitConfirm(selectedCafe, picked.item);
        await interaction.editReply(activeCard).catch(() => {});
      }
    });
  }

  collector.on("collect", async (i) => {
    if (i.customId === "cafecook_pick_modal") {
      const paged = paginateCatalog(CAFE_RECIPES, cookPage, ITEMS_PER_PAGE);
      const modal = buildPickNumberModal({
        customId: `cafecook_modal_${i.id}`,
        maxNumber: paged.items.length,
      });
      await i.showModal(modal);
      const submitted = await i
        .awaitModalSubmit({
          filter: (m) =>
            m.customId === `cafecook_modal_${i.id}` && m.user.id === userId,
          time: 45000,
        })
        .catch(() => null);
      if (!submitted) return;
      await submitted.deferUpdate().catch(() => {});
      const picked = resolveTypedSelection(
        submitted.fields.getTextInputValue("item_number"),
        paged.items,
      );
      if (!picked.ok) return;
      activeCard = await renderCookConfirm(picked.item, picked.quantity);
      return submitted.editReply(activeCard).catch(() => {});
    }

    if (i.customId === "cafecook_qty_modal" && pendingRecipe) {
      const modal = buildQuantityModal({
        customId: `cafecook_qty_${i.id}`,
        title: "Atur Jumlah Masak",
        label: "Masukkan jumlah porsi (1 - 10)",
        currentQty: pendingQty,
        maxQty: 10,
      });
      await i.showModal(modal);
      const submitted = await i
        .awaitModalSubmit({
          filter: (m) =>
            m.customId === `cafecook_qty_${i.id}` && m.user.id === userId,
          time: 45000,
        })
        .catch(() => null);
      if (!submitted) return;
      await submitted.deferUpdate().catch(() => {});
      const rawQty = Number.parseInt(
        submitted.fields.getTextInputValue("item_qty"),
        10,
      );
      if (!Number.isSafeInteger(rawQty) || rawQty < 1 || rawQty > 10) return;
      activeCard = await renderCookConfirm(pendingRecipe, rawQty);
      return submitted.editReply(activeCard).catch(() => {});
    }

    if (i.customId === "cafevisit_pick_modal" && lastVisitList.length > 0) {
      const modal = buildPickNumberModal({
        customId: `cafevisit_modal_${i.id}`,
        maxNumber: lastVisitList.length,
      });
      await i.showModal(modal);
      const submitted = await i
        .awaitModalSubmit({
          filter: (m) =>
            m.customId === `cafevisit_modal_${i.id}` && m.user.id === userId,
          time: 45000,
        })
        .catch(() => null);
      if (!submitted) return;
      await submitted.deferUpdate().catch(() => {});
      const picked = resolveTypedSelection(
        submitted.fields.getTextInputValue("item_number"),
        lastVisitList,
      );
      if (!picked.ok) return;
      const menu = await renderVisitMenu(picked.item);
      lastVisitDishes = menu.dishes;
      activeCard = menu.payload;
      return submitted.editReply(activeCard).catch(() => {});
    }

    if (
      i.customId === "cafemenu_pick_modal" &&
      selectedCafe &&
      lastVisitDishes.length > 0
    ) {
      const modal = buildPickNumberModal({
        customId: `cafemenu_modal_${i.id}`,
        maxNumber: lastVisitDishes.length,
      });
      await i.showModal(modal);
      const submitted = await i
        .awaitModalSubmit({
          filter: (m) =>
            m.customId === `cafemenu_modal_${i.id}` && m.user.id === userId,
          time: 45000,
        })
        .catch(() => null);
      if (!submitted) return;
      await submitted.deferUpdate().catch(() => {});
      const picked = resolveTypedSelection(
        submitted.fields.getTextInputValue("item_number"),
        lastVisitDishes,
      );
      if (!picked.ok) return;
      activeCard = await renderVisitConfirm(selectedCafe, picked.item);
      return submitted.editReply(activeCard).catch(() => {});
    }

    await i.deferUpdate();

    if (
      i.customId === "cafe_close" ||
      i.customId === "cafecook_close" ||
      i.customId === "cafevisit_close" ||
      i.customId === "cafemenu_close"
    ) {
      stopChat("closed");
      collector.stop("closed");
      return i.editReply(disableContainerV2(activeCard)).catch(() => {});
    }

    if (i.customId === "cafe_back_main") {
      activeCard = await renderMain();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafe_branch_menu") {
      activeCard = await renderBranchMenu();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafe_unlock_pratama") {
      const res = await cafeEngine.unlockPratamaBranch(userId);
      if (!res.success) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Gagal Membuka Lisensi Pratama",
              description: `Syarat belum terpenuhi (\`${res.reason}\`). Pastikan Level >= 3, Reputasi >= 100, serta saldo mencukupi 3.000 SC & 250 PD.`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      } else {
        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: "#38BDF8",
              title: `${e("ui_party", "")} Lisensi Kota Pratama Aktif!`,
              description: [
                "Cabang **Kopitiam & Kafe Kota Pratama** kini resmi dibuka!",
                `- Resep gratis terbuka: **${res.unlockedRecipe?.name || "Kopi Susu Arabika Pratama"}** *(+12% PD)*`,
                res.autoCollectedSc > 0
                  ? `- Kas SC sebelumnya otomatis dicairkan: **+${n(res.autoCollectedSc)} SC**`
                  : null,
                "- Kas pasif kini berjalan dalam **Pratama Dollar (PD)** selama etalase terisi!",
              ]
                .filter(Boolean)
                .join("\n"),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      activeCard = await renderMain();
      return i.editReply(activeCard);
    }

    if (i.customId.startsWith("cafe_switch_")) {
      const target = i.customId.replace("cafe_switch_", "");
      const res = await cafeEngine.switchCafeBranch(userId, target);
      if (!res.success) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Gagal Berpindah Cabang",
              description:
                res.reason === "PRATAMA_LOCKED"
                  ? "Kamu belum membuka lisensi cabang Kota Pratama."
                  : "Tidak bisa berpindah ke cabang yang dipilih.",
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      } else {
        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: target === "kota_pratama" ? "#38BDF8" : "#10B981",
              title: `${e("ui_check", "")} Cabang Aktif Dipindahkan!`,
              description: [
                `Kedaimu kini beroperasi di **${res.branch.regionLabel}** (**${res.branch.currencyCode}**).`,
                res.autoCollected?.amount > 0
                  ? `Kas pasif sebelumnya otomatis dicairkan: **+${n(res.autoCollected.amount)} ${res.autoCollected.currency}**!`
                  : null,
              ]
                .filter(Boolean)
                .join("\n"),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      activeCard = await renderMain();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafe_cook_catalog") {
      activeCard = await renderCookCatalog();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafecook_page_prev") {
      cookPage = Math.max(0, cookPage - 1);
      activeCard = await renderCookCatalog();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafecook_page_next") {
      cookPage += 1;
      activeCard = await renderCookCatalog();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafecook_unlock_recipe" && pendingRecipe) {
      const unlockRes = await cafeEngine.unlockPratamaRecipe(
        userId,
        pendingRecipe.id,
      );
      if (!unlockRes.success) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Gagal Membuka Resep",
              description:
                unlockRes.reason === "INSUFFICIENT_PD"
                  ? `Saldo Pratama Dollar (PD) tidak cukup (${n(unlockRes.balance)}/${n(unlockRes.required)} PD).`
                  : `Resep belum dapat dibuka (\`${unlockRes.reason}\`).`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      } else {
        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: "#22C55E",
              title: `${e("ui_party", "")} Resep Eksklusif Terbuka!`,
              description: `Kamu membuka resep **${unlockRes.recipe.name}** seharga **${n(unlockRes.costPd)} PD**! Sekarang bisa langsung dimasak.`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      activeCard = await renderCookConfirm(pendingRecipe, pendingQty);
      return i.editReply(activeCard);
    }

    if (i.customId.startsWith("cafecook_qty_") && pendingRecipe) {
      const nextQty = Number.parseInt(
        i.customId.replace("cafecook_qty_", ""),
        10,
      );
      if (Number.isSafeInteger(nextQty) && nextQty >= 1) {
        activeCard = await renderCookConfirm(pendingRecipe, nextQty);
        return i.editReply(activeCard);
      }
    }

    if (i.customId === "cafecook_confirm" && pendingRecipe) {
      const cookRes = await cafeEngine.cookRecipe(
        userId,
        pendingRecipe.id,
        pendingQty,
      );
      if (!cookRes.success) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Gagal Memasak",
              description: getCookFailMessage(
                cookRes.reason,
                pendingRecipe.id,
                cookRes,
              ),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      } else {
        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: ui.getColor("success") || "#22c55e",
              title: `${e("ui_check", "")} Masakan Siap di Etalase!`,
              description: [
                `Berhasil memasak **${cookRes.quantity}x ${recipeIcon(cookRes)} ${cookRes.dishName}**!`,
                `${e("ui_star", "")} **Reputasi:** \`+${cookRes.repGain} REP\` *(Total: \`${cookRes.currentRep} REP\`)*`,
                `${e("ui_box", "")} **Total Stok:** \`${cookRes.totalStock} porsi\``,
                cookRes.levelUp
                  ? `${e("ui_party", "")} **Kedai Naik Level!** Sekarang **Level ${cookRes.newLevel}**!`
                  : "",
              ]
                .filter(Boolean)
                .join("\n"),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      activeCard = await renderMain();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafe_btn_serve") {
      const serveRes = await cafeEngine.serveNpcCustomers(userId);
      if (!serveRes.success) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Etalase Kosong",
              description:
                "Tidak ada hidangan siap saji di etalase! Tekan **Masak Menu** terlebih dahulu.",
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      } else {
        const cur = serveRes.currency || "SC";
        const questGen = require("../../../src/survival/engines/questGenerator");
        await questGen
          .incrementQuestProgress(userId, "cafe_serve", 1)
          .catch(() => {});
        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: "#38BDF8",
              title: `${e("npc_group", "")} Tamu Telah Dilayani!`,
              description: [
                `Tamu membeli **${serveRes.soldQuantity}x ${recipeIcon(serveRes)} ${serveRes.dishName}**!`,
                serveRes.isCravingBonus
                  ? `${e("ui_trophy", "")} **Bonus Menu Favorit Hari Ini:** \`1.5x ${cur} & 2x REP!\``
                  : null,
                `${e("rpg_moneybag", "")} **Hasil:** \`+${n(serveRes.earnings)} ${cur}\` *(Tips: \`${n(serveRes.tips)} ${cur}\`)*`,
                `${e("ui_star", "")} **Reputasi:** \`+${serveRes.repGain} REP\` • **Target Harian:** \`${Math.min(serveRes.dailyServed, serveRes.dailyVbTarget)}/${serveRes.dailyVbTarget}\``,
                serveRes.dailyMilestoneVb
                  ? `${e("vb", "")} **Hadiah Harian Tercapai!** Kamu memperoleh **+1 Voucher Beasiswa (VB)**!`
                  : null,
              ]
                .filter(Boolean)
                .join("\n"),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      activeCard = await renderMain();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafe_btn_collect") {
      const collectRes = await cafeEngine.collectIdleRevenue(userId);
      if (!collectRes.success) {
        const cur = collectRes.currency || "SC";
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Belum Ada Kas Pasif",
              description: `Belum ada akumulasi **${cur}** yang bisa diklaim saat ini.${cur === "PD" ? " Pastikan etalase terisi hidangan!" : ""}`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      } else {
        const cur = collectRes.currency || "SC";
        const curName =
          cur === "PD" ? "Pratama Dollar (PD)" : "Sukamaju Koin (SC)";
        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: ui.getColor("success") || "#22c55e",
              title: `${e("rpg_moneybag", "")} Kas Pasif Berhasil Diklaim!`,
              description: `Kamu mengambil **+${n(collectRes.collectedAmount)} ${curName}** dari kas kedaimu.`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      activeCard = await renderMain();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafe_visit_list") {
      const list = await renderVisitList();
      if (list.payload) {
        lastVisitList = list.cafes;
        activeCard = list.payload;
      } else {
        lastVisitList = [];
        activeCard = list;
      }
      return i.editReply(activeCard);
    }

    if (i.customId === "cafevisit_page_prev") {
      visitPage = Math.max(0, visitPage - 1);
      const list = await renderVisitList();
      lastVisitList = list.cafes || [];
      activeCard = list.payload || list;
      return i.editReply(activeCard);
    }

    if (i.customId === "cafevisit_page_next") {
      visitPage += 1;
      const list = await renderVisitList();
      lastVisitList = list.cafes || [];
      activeCard = list.payload || list;
      return i.editReply(activeCard);
    }

    if (i.customId === "cafemenu_back" && selectedCafe) {
      const menu = await renderVisitMenu(selectedCafe);
      lastVisitDishes = menu.dishes;
      activeCard = menu.payload;
      return i.editReply(activeCard);
    }

    if (
      i.customId === "cafemenu_confirm_order" &&
      selectedCafe &&
      selectedCafeDish
    ) {
      const res = await cafeEngine.orderDishFromUser(
        userId,
        selectedCafe.userId,
        selectedCafeDish.id,
        username,
      );
      if (!res.success) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Pesanan Gagal",
              description: getOrderFailMessage(
                res.reason,
                selectedCafe.userId,
                selectedCafeDish.id,
                res.price,
                res.currency,
              ),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      } else {
        const cur = res.currency || "SC";
        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: ui.getColor("success") || "#22c55e",
              title: `${e("ui_check", "")} Pesanan Dinikmati & Buff Aktif!`,
              description: [
                `Kamu memesan **${recipeIcon(res)} ${res.dishName}** dari **${res.sellerCafeName}** seharga **${n(res.price)} ${cur}**.`,
                `${e("sparkle", "")} **Buff Aktif:** *${res.buff.description}* (${res.buff.durationHours} jam)`,
                res.staminaRestored > 0
                  ? `${e("stamina", "")} **Stamina Dipulihkan:** \`+${res.staminaRestored}\``
                  : null,
              ]
                .filter(Boolean)
                .join("\n"),
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      activeCard = await renderMain();
      return i.editReply(activeCard);
    }

    if (i.customId === "cafe_theme_menu") {
      activeCard = await renderThemes();
      return i.editReply(activeCard);
    }

    if (i.customId.startsWith("cafe_set_theme_")) {
      const themeId = i.customId.replace("cafe_set_theme_", "");
      const res = await cafeEngine.setCafeTheme(userId, themeId);
      if (!res.success) {
        await i.followUp(
          hidden(
            buildErrorContainerV2({
              title: "Tema Belum Terbuka",
              description: `Tema ini memerlukan kedai Level **${res.requiredLevel || 1}**.`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      } else {
        await i.followUp(
          hidden(
            buildContainerV2({
              accentColorHex: res.theme.primary,
              title: `${e("ui_check", "")} Tema Kedai Diperbarui`,
              description: `Interior kedaimu kini memakai tema **${res.theme.name}**!`,
              footerText: ui.getFooter("survival"),
            }),
          ),
        );
      }
      activeCard = await renderMain();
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
}

async function handleDirectCook(interaction, userId, recipeId) {
  const targetRecipe = recipeId || DEFAULT_RECIPE_ID;
  const cookRes = await cafeEngine.cookRecipe(userId, targetRecipe, 1);
  if (!cookRes.success) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: "Gagal Memasak",
        description: getCookFailMessage(cookRes.reason, targetRecipe, cookRes),
        footerText: ui.getFooter("survival"),
      }),
    );
  }
  return interaction.editReply(
    buildContainerV2({
      accentColorHex: "#D97706",
      authorName: "Dapur Kedai Adisha",
      title: `${e("ui_check", "")} Masakan Selesai & Masuk Etalase!`,
      description: `Kamu memasak **1x ${recipeIcon(cookRes)} ${cookRes.dishName}** (+${cookRes.repGain} REP, stok: ${cookRes.totalStock}).`,
      footerText: ui.getFooter("survival"),
    }),
  );
}

async function handleDirectServe(interaction, userId) {
  const serveRes = await cafeEngine.serveNpcCustomers(userId);
  if (!serveRes.success) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: "Etalase Kosong",
        description:
          "Tidak ada hidangan siap saji di etalasemu! Masak terlebih dahulu.",
        footerText: ui.getFooter("survival"),
      }),
    );
  }
  const cur = serveRes.currency || "SC";
  return interaction.editReply(
    buildContainerV2({
      accentColorHex: "#38BDF8",
      authorName: "Kedai & Kopitiam Adisha",
      title: `${e("npc_group", "")} Tamu Menikmati Pesanan!`,
      description: `Terjual **${serveRes.soldQuantity}x ${serveRes.dishName}** untuk **+${n(serveRes.earnings)} ${cur}**.`,
      buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
      footerText: ui.getFooter("survival"),
    }),
  );
}

async function handleDirectCollect(interaction, userId) {
  const collectRes = await cafeEngine.collectIdleRevenue(userId);
  if (!collectRes.success) {
    const cur = collectRes.currency || "SC";
    return interaction.editReply(
      buildErrorContainerV2({
        title: "Belum Ada Kas Pasif",
        description: `Belum ada akumulasi **${cur}** yang bisa diklaim saat ini.`,
        footerText: ui.getFooter("survival"),
      }),
    );
  }
  const cur = collectRes.currency || "SC";
  const curName = cur === "PD" ? "Pratama Dollar (PD)" : "Sukamaju Koin (SC)";
  return interaction.editReply(
    buildContainerV2({
      accentColorHex: ui.getColor("success") || "#22c55e",
      authorName: "Kasir Kedai Adisha",
      title: `${e("rpg_moneybag", "")} Kas Pasif Diklaim!`,
      description: `Diterima **+${n(collectRes.collectedAmount)} ${curName}** dari **${collectRes.cafeName}**.`,
      buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
      footerText: ui.getFooter("survival"),
    }),
  );
}

async function handleDirectOrder(
  interaction,
  userId,
  username,
  targetUser,
  recipeId,
) {
  if (!targetUser) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: "Pemain Tidak Ditentukan",
        description:
          "Gunakan tombol **Kunjungi Kedai** di `/survival life cafe` untuk memesan menu dari kedai pemain lain.",
        footerText: ui.getFooter("survival"),
      }),
    );
  }
  const targetRecipe = recipeId || DEFAULT_RECIPE_ID;
  const orderRes = await cafeEngine.orderDishFromUser(
    userId,
    targetUser.id,
    targetRecipe,
    username,
  );
  if (!orderRes.success) {
    return interaction.editReply(
      buildErrorContainerV2({
        title: "Pesanan Gagal",
        description: getOrderFailMessage(
          orderRes.reason,
          targetUser.id,
          targetRecipe,
          orderRes.price,
          orderRes.currency,
        ),
        footerText: ui.getFooter("survival"),
      }),
    );
  }
  const cur = orderRes.currency || "SC";
  return interaction.editReply(
    buildContainerV2({
      accentColorHex: ui.getColor("success") || "#22c55e",
      authorName: "Pesanan Kedai Antar-Pemain",
      title: `${e("ui_check", "")} Pesanan Kuliner Berhasil!`,
      description: `Kamu memesan **1x ${recipeIcon(orderRes)} ${orderRes.dishName}** dari **${orderRes.sellerCafeName}** (**${n(orderRes.price)} ${cur}**). Buff aktif: *${orderRes.buff.description}*!`,
      buttonsRow: [survivalUI.buildSurvivalActionRow("town", userId)],
      footerText: ui.getFooter("survival"),
    }),
  );
}
