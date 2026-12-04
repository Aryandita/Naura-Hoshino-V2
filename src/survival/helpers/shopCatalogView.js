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
 * @returns {{ ok: boolean, item?: object, index?: number, max?: number }}
 */
function resolveTypedSelection(rawInput, pageItems) {
  const text = String(rawInput || "").trim();
  if (!/^\d+$/.test(text)) return { ok: false, max: pageItems.length };
  const num = Number.parseInt(text, 10);
  if (!Number.isSafeInteger(num) || num < 1 || num > pageItems.length) {
    return { ok: false, max: pageItems.length };
  }
  return { ok: true, index: num, item: pageItems[num - 1] };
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
    `${e("info", "💡")} **Cara Beli:** Ketik angka **\`1\`** s.d. **\`${pageItems.length}\`** langsung di chat ini *(Halaman **${page + 1}/${totalPages}**)* atau tekan tombol **Pilih Nomor**.`,
  );

  return lines.join("\n");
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
  extraFiles = [],
  confirmCustomId,
  backCustomId,
  closeCustomId,
  footerText,
}) {
  const portrait = createFreshPortraitAttachment(npc);
  const itemEmoji = resolveItemEmoji(item);
  const afterBalance = balance - price;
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
    `• **Harga Satuan:** **${n(price)} ${currency.name}** (${currency.short})${inflationPct > 0 ? ` *(termasuk inflasi +${inflationPct}%)*` : ""}`,
    `• **Saldo Sekarang:** **${n(balance)} ${currency.short}**`,
    enough
      ? `• **Sisa Saldo Setelah Beli:** **${n(afterBalance)} ${currency.short}**`
      : `• **Kekurangan Saldo:** **${n(Math.abs(afterBalance))} ${currency.short}**`,
  ].filter(Boolean);

  const confirmRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(confirmCustomId)
      .setLabel("Konfirmasi Beli")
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
    buttonsRow: [confirmRow],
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
  buildCatalogPaginationRow,
  buildPickNumberModal,
  buildPurchaseConfirmPayload,
};
