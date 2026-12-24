"use strict";

// Helper UI terpadu untuk Toko Wilayah (/survival shop) dan Pasar Desa (/survival market).
// Menyediakan katalog berhalaman ala menu /help (tanpa pemotongan deskripsi 100 karakter
// dari dropdown), pembelian lewat ketik angka di chat, kontainer konfirmasi sebelum
// transaksi, serta lampiran potret NPC penjaga toko yang selalu dibuat segar tiap render.

const path = require("path");
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");

const ui = require("../../config/ui");
const { buildContainerV2 } = require("../../utils/NauraContainerBuilder");
const { findPortrait } = require("./npcHelpers");
const npcs = require("../data/npcs");
const { extractConsumableEffects } = require("./itemEffects");
const { resolveItemEmoji } = require("./itemEmojiResolver");

const DEFAULT_PAGE_SIZE = 6;

function e(name, fallback) {
  return ui.getEmoji(name) || fallback || "";
}

function n(value) {
  return (Number(value) || 0).toLocaleString("id-ID");
}

function safeButtonEmoji(key, fallback) {
  const raw = ui.getEmoji(key) || fallback;
  return ui.parseEmoji(raw) || { name: fallback };
}

/**
 * Resolusi path gambar potret NPC penjaga toko dengan fallback aman ke Pak Damar
 * sehingga kartu toko tidak pernah memakai foto profil player.
 * @param {object|null} npc
 * @returns {{ filePath: string|null, fileName: string|null }}
 */
function resolveNpcPortraitSpec(npc) {
  const candidates = [npc, npcs.pak_damar].filter(Boolean);
  for (const candidate of candidates) {
    const filePath = findPortrait(candidate);
    if (filePath) {
      const ext = path.extname(filePath) || ".png";
      return { filePath, fileName: `shopkeeper${ext}` };
    }
  }
  return { filePath: null, fileName: null };
}

/**
 * Buat AttachmentBuilder segar pada setiap render Container V2 agar Discord
 * tidak kehilangan attachment saat interaction.editReply() dipanggil berulang kali.
 */
function createFreshPortraitAttachment(npc) {
  const { filePath, fileName } = resolveNpcPortraitSpec(npc);
  if (!filePath || !fileName) {
    return { files: [], iconURL: null };
  }
  return {
    files: [new AttachmentBuilder(filePath, { name: fileName })],
    iconURL: `attachment://${fileName}`,
  };
}

/**
 * Bangun ringkasan statistik/efek item yang ringkas namun lengkap tanpa memotong teks.
 */
function formatItemStatSummary(item) {
  if (!item || typeof item !== "object") return "";
  const parts = [];
  const eff = extractConsumableEffects(item);
  if (eff.hp > 0) parts.push(`+${n(eff.hp)} HP`);
  if (eff.hunger > 0) parts.push(`+${n(eff.hunger)} Lapar`);
  if (eff.thirst > 0) parts.push(`+${n(eff.thirst)} Haus`);
  if (eff.stamina > 0) parts.push(`+${n(eff.stamina)} Stamina`);

  if (Number(item.atk || item.attack || 0) > 0) {
    parts.push(`+${n(item.atk || item.attack)} ATK`);
  }
  if (Number(item.def || item.defense || 0) > 0) {
    parts.push(`+${n(item.def || item.defense)} DEF`);
  }
  if (Number(item.efficiency || 0) > 0) {
    parts.push(`Efisiensi ${item.efficiency}`);
  }
  if (Number(item.multiplier || 0) > 1) {
    parts.push(`Bonus Kerja ${item.multiplier}x`);
  }
  if (item.rarity) {
    parts.push(String(item.rarity));
  }
  return parts.join(" | ");
}

/**
 * Paginasi daftar item secara deterministik (mengikuti pola halaman helpView).
 */
function paginateCatalog(entries, page = 0, pageSize = DEFAULT_PAGE_SIZE) {
  const list = Array.isArray(entries) ? entries : [];
  const size = Math.max(1, Math.floor(Number(pageSize) || DEFAULT_PAGE_SIZE));
  const totalPages = Math.max(1, Math.ceil(list.length / size));
  const currentPage = Math.max(
    0,
    Math.min(totalPages - 1, Math.floor(Number(page) || 0)),
  );
  const start = currentPage * size;
  return {
    items: list.slice(start, start + size),
    page: currentPage,
    totalPages,
    totalItems: list.length,
    pageSize: size,
  };
}

/**
 * Validasi angka pilihan yang diketik player terhadap daftar item di halaman aktif.
 * Mendukung angka tunggal ("2") atau nomor + jumlah ("2 5", "2x5", "2*5").
 * @returns {{ ok: boolean, item?: object, index?: number, quantity?: number, max?: number }}
 */
function resolveTypedSelection(rawInput, pageItems) {
  const text = String(rawInput || "").trim();
  const match = text.match(/^(\d+)(?:[\sxX*]+(\d+))?$/);
  if (!match) return { ok: false, max: pageItems.length };
  const num = Number.parseInt(match[1], 10);
  if (!Number.isSafeInteger(num) || num < 1 || num > pageItems.length) {
    return { ok: false, max: pageItems.length };
  }
  const rawQty = match[2] ? Number.parseInt(match[2], 10) : 1;
  const quantity = Number.isSafeInteger(rawQty)
    ? Math.max(1, Math.min(99, rawQty))
    : 1;
  return { ok: true, index: num, item: pageItems[num - 1], quantity };
}

/**
 * Render baris item berhalaman dengan emoji objek kustom, deskripsi utuh, dan harga.
 */
function formatCatalogPageBody({
  pageItems,
  currencyShort,
  getPrice,
  getBadgeNote,
  page,
  totalPages,
}) {
  if (!pageItems || pageItems.length === 0) {
    return "> *(Belum ada barang yang tersedia pada kategori ini.)*";
  }

  const lines = pageItems.map((entry, idx) => {
    const num = idx + 1;
    const itemEmoji = resolveItemEmoji(entry);
    const price = Number(getPrice(entry)) || 0;
    const badgeNote =
      typeof getBadgeNote === "function" ? getBadgeNote(entry) : "";
    const pricePart = `**${n(price)} ${currencyShort}**${badgeNote ? ` *(${badgeNote})*` : ""}`;
    const desc = String(
      entry.description || entry.desc || "Kebutuhan petualangan survival.",
    ).trim();
    const statLine = formatItemStatSummary(entry);
    const block = [
      `**\`[${num}]\`** ${itemEmoji} **${entry.name}** - ${pricePart}`,
      `> ${desc}`,
    ];
    if (statLine) {
      block.push(`> *${e("stats", "📊")} ${statLine}*`);
    }
    return block.join("\n");
  });

  lines.push(
    "",
    `${e("info", "💡")} **Cara Beli:** Ketik angka **\`1\`** s.d. **\`${pageItems.length}\`** *(atau **\`1 5\`** untuk beli 5x)* di chat ini *(Halaman **${page + 1}/${totalPages}**)* atau tekan tombol **Pilih Nomor**.`,
  );

  return lines.join("\n");
}

/**
 * Render baris item berhalaman untuk /survival consume (seragam dengan katalog toko).
 */
function formatConsumeCatalogBody({ pageItems, page, totalPages }) {
  if (!pageItems || pageItems.length === 0) {
    return "> *(Tidak ada item yang dapat dipakai pada kategori ini.)*";
  }

  const lines = pageItems.map((entry, idx) => {
    const num = idx + 1;
    const itemEmoji = resolveItemEmoji(entry);
    const desc = String(
      entry.effect
        ? "Item berkhasiat permanen sekali pakai."
        : entry.description || entry.desc || "Perbekalan survival.",
    ).trim();
    const statLine = formatItemStatSummary(entry);
    const block = [
      `**\`[${num}]\`** ${itemEmoji} **${entry.name}** \`(x${n(entry.count)})\``,
      `> ${desc}`,
    ];
    if (statLine) {
      block.push(`> *${e("stats", "📊")} ${statLine}*`);
    }
    return block.join("\n");
  });

  lines.push(
    "",
    `${e("info", "💡")} **Cara Pakai:** Ketik angka **\`1\`** s.d. **\`${pageItems.length}\`** *(atau **\`1 3\`** untuk pakai 3x)* di chat ini *(Halaman **${page + 1}/${totalPages}**)* atau tekan tombol **Pilih Nomor**.`,
  );

  return lines.join("\n");
}

/**
 * Bangun Modal Discord untuk mengatur jumlah beli/pakai secara bebas.
 */
function buildQuantityModal({
  customId,
  title = "Atur Jumlah Item",
  label,
  placeholder = "Contoh: 5",
  currentQty = 1,
  maxQty = 99,
}) {
  const safeMax = Math.max(1, Math.min(99, Math.floor(Number(maxQty) || 99)));
  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle(String(title).slice(0, 45));
  const input = new TextInputBuilder()
    .setCustomId("item_qty")
    .setLabel(String(label || `Masukkan jumlah (1 - ${safeMax})`).slice(0, 45))
    .setStyle(TextInputStyle.Short)
    .setPlaceholder(placeholder)
    .setValue(String(Math.max(1, Math.min(safeMax, Number(currentQty) || 1))))
    .setMinLength(1)
    .setMaxLength(3)
    .setRequired(true);
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  return modal;
}

/**
 * Bangun baris tombol preset jumlah (mis. 1x, 5x, 10x atau 1x, 3x, Semua) + Atur Jumlah.
 */
function buildQuantityRow({
  prefix,
  currentQty = 1,
  presets = [1, 5, 10],
  maxQty = 99,
  allowAll = false,
}) {
  const safeMax = Math.max(1, Math.min(99, Math.floor(Number(maxQty) || 99)));
  const safeCur = Math.max(1, Math.min(safeMax, Number(currentQty) || 1));
  const row = new ActionRowBuilder();

  for (const preset of presets.slice(0, 3)) {
    const disabled = preset > safeMax;
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${prefix}_qty_${preset}`)
        .setLabel(`${preset}x`)
        .setStyle(
          safeCur === preset ? ButtonStyle.Primary : ButtonStyle.Secondary,
        )
        .setDisabled(disabled),
    );
  }

  if (allowAll && safeMax > 1) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${prefix}_qty_all`)
        .setLabel(`Semua (x${safeMax})`)
        .setStyle(
          safeCur === safeMax ? ButtonStyle.Primary : ButtonStyle.Secondary,
        ),
    );
  }

  row.addComponents(
    new ButtonBuilder()
      .setCustomId(`${prefix}_qty_modal`)
      .setLabel("Atur Jumlah")
      .setEmoji(safeButtonEmoji("ui_calculator", "🧮"))
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(safeMax <= 1),
  );

  return row;
}

/**
 * Bangun baris tombol paginasi dan tombol modal input angka cadangan.
 */
function buildCatalogPaginationRow({ prefix, page, totalPages, itemCount }) {
  const firstDisabled = page <= 0;
  const lastDisabled = page >= totalPages - 1;

  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${prefix}_page_prev`)
      .setLabel("Prev")
      .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(firstDisabled),
    new ButtonBuilder()
      .setCustomId(`${prefix}_page_indicator`)
      .setLabel(`Hal ${page + 1}/${totalPages}`)
      .setEmoji(safeButtonEmoji("edu_word", "📄"))
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(true),
    new ButtonBuilder()
      .setCustomId(`${prefix}_page_next`)
      .setLabel("Next")
      .setEmoji(safeButtonEmoji("nav_next", "▶️"))
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(lastDisabled),
    new ButtonBuilder()
      .setCustomId(`${prefix}_pick_modal`)
      .setLabel("Pilih Nomor")
      .setEmoji(safeButtonEmoji("ui_cart", "🛒"))
      .setStyle(ButtonStyle.Primary)
      .setDisabled(itemCount <= 0),
    new ButtonBuilder()
      .setCustomId(`${prefix}_close`)
      .setLabel("Tutup")
      .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
      .setStyle(ButtonStyle.Danger),
  );
}

/**
 * Bangun Modal Discord untuk input nomor item (cadangan jika channel membatasi pesan).
 */
function buildPickNumberModal({ customId, maxNumber }) {
  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle("Pilih Nomor Barang");
  const input = new TextInputBuilder()
    .setCustomId("item_number")
    .setLabel(`Masukkan nomor urut barang (1 - ${Math.max(1, maxNumber)})`)
    .setStyle(TextInputStyle.Short)
    .setPlaceholder("Contoh: 1")
    .setMinLength(1)
    .setMaxLength(3)
    .setRequired(true);
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  return modal;
}

/**
 * Bangun Container V2 konfirmasi pembelian sebelum mengeksekusi transaksi atomik.
 */
function buildPurchaseConfirmPayload({
  accentColorHex,
  npc,
  authorLabel,
  shopName,
  item,
  price,
  currency,
  balance,
  inflationPct = 0,
  quantity = 1,
  qtyRow = null,
  extraFiles = [],
  confirmCustomId,
  backCustomId,
  closeCustomId,
  footerText,
}) {
  const portrait = createFreshPortraitAttachment(npc);
  const itemEmoji = resolveItemEmoji(item);
  const safeQty = Math.max(1, Math.min(99, Math.floor(Number(quantity) || 1)));
  const totalPrice = price * safeQty;
  const afterBalance = balance - totalPrice;
  const enough = afterBalance >= 0;
  const stats = formatItemStatSummary(item);
  const descText = String(
    item.description || item.desc || "Barang perlengkapan survival.",
  ).trim();

  const lines = [
    `Pastikan pilihanmu sudah sesuai sebelum transaksi diproses di **${shopName}**:`,
    "",
    `${itemEmoji} **${item.name}**`,
    `> ${descText}`,
    stats ? `> *${e("stats", "📊")} ${stats}*` : null,
    "",
    safeQty > 1 ? `• **Jumlah Beli:** **${safeQty}x**` : null,
    `• **Harga Satuan:** **${n(price)} ${currency.name}** (${currency.short})${inflationPct > 0 ? ` *(termasuk inflasi +${inflationPct}%)*` : ""}`,
    safeQty > 1
      ? `• **Total Harga:** **${n(totalPrice)} ${currency.name}** (${currency.short})`
      : null,
    `• **Saldo Sekarang:** **${n(balance)} ${currency.short}**`,
    enough
      ? `• **Sisa Saldo Setelah Beli:** **${n(afterBalance)} ${currency.short}**`
      : `• **Kekurangan Saldo:** **${n(Math.abs(afterBalance))} ${currency.short}**`,
  ].filter(Boolean);

  const confirmRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(confirmCustomId)
      .setLabel(
        safeQty > 1 ? `Konfirmasi Beli (${safeQty}x)` : "Konfirmasi Beli",
      )
      .setEmoji(safeButtonEmoji("ui_check", "✅"))
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(backCustomId)
      .setLabel("Kembali ke Daftar")
      .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(closeCustomId)
      .setLabel("Tutup")
      .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
      .setStyle(ButtonStyle.Danger),
  );

  return buildContainerV2({
    accentColorHex,
    authorName: authorLabel,
    title: `${e("ui_cart", "🛒")} Konfirmasi Pembelian`,
    iconURL: portrait.iconURL,
    description: lines.join("\n"),
    files: [...portrait.files, ...extraFiles],
    buttonsRow: qtyRow ? [qtyRow, confirmRow] : [confirmRow],
    footerText: footerText || ui.getFooter("survival"),
  });
}

/**
 * Bangun Container V2 konfirmasi pemakaian item dari ransel (/survival consume).
 */
function buildConsumeConfirmPayload({
  accentColorHex,
  iconURL,
  item,
  ownedCount = 1,
  quantity = 1,
  unitEffects = null,
  qtyRow = null,
  confirmCustomId,
  backCustomId,
  closeCustomId,
  footerText,
}) {
  const itemEmoji = resolveItemEmoji(item);
  const safeOwned = Math.max(1, Math.floor(Number(ownedCount) || 1));
  const safeQty = Math.max(
    1,
    Math.min(safeOwned, Math.floor(Number(quantity) || 1)),
  );
  const isSpecial = Boolean(item.effect);
  const descText = String(
    isSpecial
      ? "Item berkhasiat permanen sekali pakai."
      : item.description || item.desc || "Perbekalan survival.",
  ).trim();

  const effectLines = [];
  if (unitEffects && !isSpecial) {
    if (unitEffects.hunger > 0)
      effectLines.push(
        `• ${e("hunger", "🍖")} **Lapar:** +${n(unitEffects.hunger * safeQty)}${safeQty > 1 ? ` *(+${n(unitEffects.hunger)}/unit)*` : ""}`,
      );
    if (unitEffects.thirst > 0)
      effectLines.push(
        `• ${e("thirst", "💧")} **Haus:** +${n(unitEffects.thirst * safeQty)}${safeQty > 1 ? ` *(+${n(unitEffects.thirst)}/unit)*` : ""}`,
      );
    if (unitEffects.stamina > 0)
      effectLines.push(
        `• ${e("stamina", "⚡")} **Stamina:** +${n(unitEffects.stamina * safeQty)}${safeQty > 1 ? ` *(+${n(unitEffects.stamina)}/unit)*` : ""}`,
      );
    if (unitEffects.hp > 0)
      effectLines.push(
        `• ${e("health", "💖")} **HP:** +${n(unitEffects.hp * safeQty)}${safeQty > 1 ? ` *(+${n(unitEffects.hp)}/unit)*` : ""}`,
      );
  }

  const lines = [
    `Atur jumlah item yang ingin digunakan dari ranselmu:`,
    "",
    `${itemEmoji} **${item.name}**`,
    `> ${descText}`,
    "",
    `• **Stok di Ransel:** **${n(safeOwned)} unit**`,
    `• **Jumlah Dipakai:** **${n(safeQty)}x**`,
    `• **Sisa Setelah Pakai:** **${n(Math.max(0, safeOwned - safeQty))} unit**`,
    ...effectLines,
  ];

  const confirmRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(confirmCustomId)
      .setLabel(
        safeQty > 1 ? `Konfirmasi Pakai (${safeQty}x)` : "Konfirmasi Pakai",
      )
      .setEmoji(safeButtonEmoji("ui_check", "✅"))
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(backCustomId)
      .setLabel("Kembali ke Daftar")
      .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(closeCustomId)
      .setLabel("Tutup")
      .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
      .setStyle(ButtonStyle.Danger),
  );

  return buildContainerV2({
    accentColorHex,
    authorName: "Naura Survival Kit",
    title: `${e("rpg_backpack", "🎒")} Konfirmasi Pakai Item`,
    iconURL,
    description: lines.join("\n"),
    buttonsRow: qtyRow ? [qtyRow, confirmRow] : [confirmRow],
    footerText: footerText || ui.getFooter("survival"),
  });
}

/**
 * Render baris item berhalaman untuk mode jual di /survival market (seragam dengan katalog toko).
 */
function formatSellCatalogBody({ pageItems, currencyShort, page, totalPages }) {
  if (!pageItems || pageItems.length === 0) {
    return "> *(Belum ada barang di ranselmu yang bisa dijual.)*";
  }

  const lines = pageItems.map((entry, idx) => {
    const num = idx + 1;
    const itemEmoji = resolveItemEmoji(entry);
    const owned = Number(entry.amount || entry.count || 1);
    const unitPrice = Number(entry.unitPrice) || 0;
    const desc = String(
      entry.description || entry.desc || "Hasil petualangan yang dapat dijual.",
    ).trim();
    const statLine = formatItemStatSummary(entry);
    const block = [
      `**\`[${num}]\`** ${itemEmoji} **${entry.name}** \`(x${n(owned)})\` - **${n(unitPrice)} ${currencyShort}**/unit`,
      `> ${desc}`,
    ];
    if (statLine) {
      block.push(`> *${e("stats", "📊")} ${statLine}*`);
    }
    return block.join("\n");
  });

  lines.push(
    "",
    `${e("info", "💡")} **Cara Jual:** Ketik angka **\`1\`** s.d. **\`${pageItems.length}\`** *(atau **\`1 5\`** untuk jual 5x)* di chat ini *(Halaman **${page + 1}/${totalPages}**)* atau tekan tombol **Pilih Nomor**.`,
  );

  return lines.join("\n");
}

/**
 * Bangun Container V2 konfirmasi penjualan barang dari ransel ke pasar.
 */
function buildSellConfirmPayload({
  accentColorHex,
  npc,
  authorLabel,
  shopName,
  item,
  unitPrice,
  ownedCount = 1,
  quantity = 1,
  currency,
  balance,
  bonusNote = "",
  qtyRow = null,
  confirmCustomId,
  backCustomId,
  closeCustomId,
  footerText,
}) {
  const portrait = createFreshPortraitAttachment(npc);
  const itemEmoji = resolveItemEmoji(item);
  const safeOwned = Math.max(1, Math.floor(Number(ownedCount) || 1));
  const safeQty = Math.max(
    1,
    Math.min(safeOwned, Math.floor(Number(quantity) || 1)),
  );
  const safeUnit = Math.max(0, Math.floor(Number(unitPrice) || 0));
  const totalPayout = safeUnit * safeQty;
  const afterBalance = (Number(balance) || 0) + totalPayout;
  const stats = formatItemStatSummary(item);
  const descText = String(
    item.description || item.desc || "Hasil petualangan yang dapat dijual.",
  ).trim();

  const lines = [
    `Pastikan jumlah penjualanmu di **${shopName}** sudah sesuai:`,
    bonusNote ? bonusNote.trim() : null,
    "",
    `${itemEmoji} **${item.name}**`,
    `> ${descText}`,
    stats ? `> *${e("stats", "📊")} ${stats}*` : null,
    "",
    `• **Stok di Ransel:** **${n(safeOwned)} unit**`,
    `• **Jumlah Dijual:** **${n(safeQty)}x**`,
    `• **Harga Satuan:** **${n(safeUnit)} ${currency.name}** (${currency.short})`,
    `• **Total Diterima:** **+${n(totalPayout)} ${currency.name}** (${currency.short})`,
    `• **Saldo Sekarang:** **${n(balance)} ${currency.short}**`,
    `• **Saldo Setelah Jual:** **${n(afterBalance)} ${currency.short}**`,
  ].filter((line) => line !== null);

  const confirmRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(confirmCustomId)
      .setLabel(
        safeQty > 1 ? `Konfirmasi Jual (${safeQty}x)` : "Konfirmasi Jual",
      )
      .setEmoji(safeButtonEmoji("ui_check", "✅"))
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(backCustomId)
      .setLabel("Kembali ke Daftar")
      .setEmoji(safeButtonEmoji("nav_prev", "◀️"))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(closeCustomId)
      .setLabel("Tutup")
      .setEmoji(safeButtonEmoji("ui_cross", "✖️"))
      .setStyle(ButtonStyle.Danger),
  );

  return buildContainerV2({
    accentColorHex,
    authorName: authorLabel,
    title: `${e("rpg_moneybag", "💰")} Konfirmasi Penjualan`,
    iconURL: portrait.iconURL,
    description: lines.join("\n"),
    files: [...portrait.files],
    buttonsRow: qtyRow ? [qtyRow, confirmRow] : [confirmRow],
    footerText: footerText || ui.getFooter("survival"),
  });
}

module.exports = {
  DEFAULT_PAGE_SIZE,
  resolveNpcPortraitSpec,
  createFreshPortraitAttachment,
  formatItemStatSummary,
  paginateCatalog,
  resolveTypedSelection,
  formatCatalogPageBody,
  formatConsumeCatalogBody,
  formatSellCatalogBody,
  buildCatalogPaginationRow,
  buildPickNumberModal,
  buildQuantityModal,
  buildQuantityRow,
  buildPurchaseConfirmPayload,
  buildConsumeConfirmPayload,
  buildSellConfirmPayload,
};
