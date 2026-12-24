"use strict";

// 🌿 Naura Wilds - Survival UI Helper
//
// Sumber kebenaran tunggal untuk token warna dan helper antarmuka sub-brand
// Naura Wilds (Hybrid Nature-Tech). Referensi desain lengkap ada di DESIGN.md
// bagian "Survival RPG Design System - Naura Wilds".
//
// Aturan pemakaian (AGENTS.md aturan 1.3 no.20):
// - Dilarang hardcode hex warna survival di plugin atau event handler.
// - Bar vital wajib lewat buildVitalsBar() dengan threshold moss/amber/danger.
// - Footer respons survival wajib getFooter() yang mendelegasikan ke
//   ui.getFooter('survival').

const path = require("path");
const fs = require("fs");
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require("discord.js");
const { colors, footers, designTokens } = require("../config/ui/palette");
const ui = require("../config/ui");
const { buildGoalGradientBar } = require("./uxHelper");
const { buildContainerV2 } = require("./NauraContainerBuilder");
const {
  inspectPlayerProgression,
} = require("../survival/helpers/playerProgression");

/**
 * Palet earth-tone Naura Wilds.
 * Harus selalu sinkron dengan tabel "Palet Earth-Tone Survival" di DESIGN.md.
 */
const survivalColors = {
  emerald: designTokens.SURVIVAL.emerald.hex,
  moss: designTokens.SURVIVAL.moss.hex,
  amber: designTokens.SURVIVAL.amber.hex,
  bark: designTokens.SURVIVAL.bark.hex,
  river: designTokens.SURVIVAL.river.hex,
  danger: designTokens.SURVIVAL.danger.hex,
};

/**
 * Material glassmorphism bertint hijau untuk panel survival.
 * Menggantikan surface-glass pink global di dalam domain survival saja.
 */
const survivalGlass = {
  surface: "rgba(134, 239, 172, 0.06)",
  hairline: "rgba(134, 239, 172, 0.2)",
};

/**
 * Skala rarity item untuk inventory, gacha, shop, crafting, dan drop dungeon.
 * Harus selalu sinkron dengan tabel "Skala Rarity Item" di DESIGN.md.
 */
const rarityColors = {
  common: designTokens.RARITY.common.hex,
  uncommon: designTokens.RARITY.uncommon.hex,
  rare: designTokens.RARITY.rare.hex,
  epic: designTokens.RARITY.epic.hex,
  legendary: designTokens.RARITY.legendary.hex,
  mythic: designTokens.RARITY.mythic.hex,
};

/**
 * Mengambil warna survival berdasarkan nama token, dengan fallback aman ke
 * palet global lalu ke emerald sebagai aksen default Naura Wilds.
 * @param {string} name - Nama token (emerald, moss, amber, bark, river, danger)
 * @returns {string} Hex color
 */
function getColor(name) {
  if (name && Object.prototype.hasOwnProperty.call(survivalColors, name)) {
    return survivalColors[name];
  }
  return (name && colors[name]) || survivalColors.emerald;
}

/**
 * Mengambil warna pill badge rarity item secara case-insensitive.
 * Rarity tidak dikenal jatuh ke Common (abu netral) agar tidak pernah crash.
 * @param {string} rarity - common | uncommon | rare | epic | legendary | mythic
 * @returns {string} Hex color
 */
function getRarityColor(rarity) {
  const key = String(rarity || "")
    .trim()
    .toLowerCase();
  return rarityColors[key] || rarityColors.common;
}

/**
 * Threshold vital otomatis sesuai kontrak desain Naura Wilds:
 * - >50%  : moss (sehat)
 * - 20-50%: amber (waspada)
 * - <20%  : danger (kritis)
 * @param {number} percent - Persentase vital (0-100)
 * @returns {string} Hex color
 */
function getVitalColor(percent) {
  const safePercent = Number.isFinite(percent)
    ? Math.max(0, Math.min(100, percent))
    : 0;
  if (safePercent <= 20) {
    return survivalColors.danger;
  }
  if (safePercent <= 50) {
    return survivalColors.amber;
  }
  return survivalColors.moss;
}

/**
 * Karakter blok visual untuk bar vital Naura Wilds.
 * Menggunakan karakter Unicode penuh/parcial untuk representasi visual yang
 * lebih halus daripada ▰/▱ standar.
 */
const VITAL_BLOCKS = {
  full: "█",
  seven: "▇",
  six: "▆",
  five: "▅",
  four: "▄",
  three: "▃",
  two: "▂",
  one: "▁",
  empty: "░",
};

/**
 * Emoji indikator status vital berdasarkan persentase.
 * @param {number} percent - Persentase vital (0-100)
 * @returns {string} Emoji status
 */
function getVitalEmoji(percent) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  if (p <= 20) return "🔴";
  if (p <= 50) return "🟡";
  return "🟢";
}

function getVitalColorKey(percent) {
  const safePercent = Number.isFinite(percent)
    ? Math.max(0, Math.min(100, percent))
    : 0;
  if (safePercent <= 30) return "red";
  if (safePercent <= 74) return "orange";
  return "green";
}

/**
 * Membangun bar vital berbasis custom emoji penuh tanpa gap antar segmen.
 * Threshold warna:
 * - <= 30% : red (kritis)
 * - 31-74% : orange (normal/waspada)
 * - >= 75% : green (sehat/maksimal)
 *
 * @param {object} options
 * @param {number} [options.current=0]
 * @param {number} [options.target=100]
 * @param {number} [options.length=5]
 * @returns {string}
 */
function buildSeamlessEmojiBar({ current = 0, target = 100, length = 5 } = {}) {
  const safeTarget = Math.max(1, Number(target) || 100);
  const safeCurrent = Math.max(0, Number(current) || 0);
  const safeLength = Math.max(2, Math.floor(Number(length) || 5));
  const percent = Math.max(0, Math.min(100, (safeCurrent / safeTarget) * 100));
  const filledCount = Math.round((percent / 100) * safeLength);
  const tone = getVitalColorKey(percent);

  const segments = [];
  for (let i = 0; i < safeLength; i++) {
    const side = i === 0 ? "l" : i === safeLength - 1 ? "r" : "m";
    const key = i < filledCount ? `vbar_${tone}_${side}` : `vbar_empty_${side}`;
    segments.push(ui.getEmoji(key) || (i < filledCount ? "🟩" : "⬛"));
  }
  return segments.join("");
}

/**
 * Membangun bar vital bertema Naura Wilds (HP/Stamina/Hunger/XP).
 * Mendelegasikan rendering bar ke uxHelper.buildGoalGradientBar() agar visual
 * progress konsisten dengan sistem UX psikologi bot, lalu menambahkan warna
 * threshold otomatis (moss/amber/danger) dan emoji indikator status.
 * @param {object} options
 * @param {number} [options.current=0] - Nilai vital saat ini
 * @param {number} [options.target=100] - Nilai vital maksimum
 * @param {number} [options.length=10] - Panjang bar karakter
 * @param {object|string} [options.user=null] - User/interaction untuk pesan penyemangat personal
 * @param {string} [options.lang='id'] - Bahasa pesan penyemangat
 * @returns {{ bar: string, customBar: string, percent: number, current: number, target: number, remaining: number, cheerMessage: string, color: string, vitalEmoji: string, statusLabel: string }}
 */
function buildVitalsBar({
  current = 0,
  target = 100,
  length = 10,
  user = null,
  lang = "id",
} = {}) {
  const result = buildGoalGradientBar({
    current,
    target,
    length,
    user,
    lang,
  });

  // Bangun bar visual dengan blok partial untuk transisi halus
  const safePercent = Math.max(0, Math.min(100, result.percent));
  const blockCount = length * 8; // 8 sub-block per karakter
  const filledBlocks = Math.round((safePercent / 100) * blockCount);
  const fullBlocks = Math.floor(filledBlocks / 8);
  const remainder = filledBlocks % 8;

  let visualBar = "";
  for (let i = 0; i < fullBlocks; i++) {
    visualBar += VITAL_BLOCKS.full;
  }
  if (remainder > 0 && fullBlocks < length) {
    const remainderMap = {
      1: VITAL_BLOCKS.one,
      2: VITAL_BLOCKS.two,
      3: VITAL_BLOCKS.three,
      4: VITAL_BLOCKS.four,
      5: VITAL_BLOCKS.five,
      6: VITAL_BLOCKS.six,
      7: VITAL_BLOCKS.seven,
    };
    visualBar += remainderMap[remainder];
  }
  const remainingEmpty = length - fullBlocks - (remainder > 0 ? 1 : 0);
  visualBar += VITAL_BLOCKS.empty.repeat(Math.max(0, remainingEmpty));

  const color = getVitalColor(result.percent);
  const vitalEmoji = getVitalEmoji(result.percent);
  const emojiBar = buildSeamlessEmojiBar({ current, target, length });
  const statusLabel =
    safePercent <= 20 ? "Kritik" : safePercent <= 50 ? "Waspada" : "Sehat";

  return {
    ...result,
    bar: visualBar,
    emojiBar,
    color,
    vitalEmoji,
    statusLabel,
  };
}

/**
 * Footer terpusat untuk seluruh respons survival.
 * Selalu delegasikan ke footer 'survival' dari palet global agar teks versi
 * tidak pernah ditulis manual di plugin.
 * @returns {string}
 */
function getFooter() {
  return footers.survival || footers.core || "Naura Hoshino";
}

/**
 * Memformat angka stat (HP, damage, saldo fragment) menjadi string lokal id-ID
 * dengan penjagaan terhadap nilai non-numerik.
 * @param {number|string} value
 * @returns {string}
 */
/**
 * Memformat angka stat (HP, damage, saldo fragment) menjadi string lokal id-ID
 * dengan penjagaan terhadap nilai non-numerik.
 * @param {number|string} value
 * @returns {string}
 */
function formatStat(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return "0";
  }
  return num.toLocaleString("id-ID");
}

/**
 * Membangun satu blok HUD mini vital untuk disisipkan di atas deskripsi respons survival.
 * Format: ❤️ HP [▰▰▰▱▱] 80/100 • ⚡ [▰▰▱▱▱] 50/100 • 🍖 [▰▰▰▱▱] 60/100 • 💧 [▰▰▰▰▱] 85/100
 *
 * @param {object} survival - Objek data UserSurvival
 * @param {object} [options]
 * @param {number} [options.customMaxHp] - Batas maksimal HP
 * @param {number} [options.barLength=5] - Panjang bar mini
 * @returns {string} Teks mini HUD
 */
function buildSurvivalHUD(
  survival,
  { customMaxHp = null, barLength = 5 } = {},
) {
  const { getWellFedStatus } = require("../survival/helpers/survivalVitals");
  const maxHp = customMaxHp || 100 + Number(survival?.survival_level || 1) * 20;
  const hp = Math.min(maxHp, Math.max(0, Number(survival?.hp ?? maxHp)));
  const stamina = Math.max(0, Number(survival?.stamina ?? 100));
  const hunger = Math.max(0, Number(survival?.hunger ?? 100));
  const thirst = Math.max(0, Number(survival?.thirst ?? 100));

  const hpBar = buildSeamlessEmojiBar({
    current: hp,
    target: maxHp,
    length: barLength,
  });
  const staBar = buildSeamlessEmojiBar({
    current: stamina,
    target: 100,
    length: barLength,
  });
  const hunBar = buildSeamlessEmojiBar({
    current: hunger,
    target: 100,
    length: barLength,
  });
  const thiBar = buildSeamlessEmojiBar({
    current: thirst,
    target: 100,
    length: barLength,
  });

  const hpIcon = ui.getEmoji("health") || "❤️";
  const staIcon = ui.getEmoji("stamina") || "⚡";
  const hunIcon = ui.getEmoji("hunger") || "🍖";
  const thiIcon = ui.getEmoji("thirst") || "💧";

  const wellFed = getWellFedStatus(survival);
  const wellFedIcon = ui.getEmoji(wellFed.emojiKey) || "🌿";

  return [
    `${hpIcon} HP ${hpBar} \`${hp}/${maxHp}\` \u2022 ${staIcon} ${staBar} \`${stamina}%\``,
    `${hunIcon} ${hunBar} \`${hunger}%\` \u2022 ${thiIcon} ${thiBar} \`${thirst}%\` \u2022 ${wellFedIcon} **${wellFed.badgeText}**`,
  ].join("\n");
}

/**
 * Membangun satu baris indikator waktu, hari, dan lokasi petualang.
 */
function buildTimeLocationLine(survival) {
  const day = survival?.inGameDay || 1;
  const hour = survival?.inGameHour || 6;
  const loc = String(survival?.currentLocation || "desa").toUpperCase();
  const timeEmoji = hour >= 6 && hour < 18 ? "☀️" : "🌙";

  return `${timeEmoji} **Hari ke-${day}**, pukul ${String(hour).padStart(2, "0")}:00 \u2022 📍 **${loc}**`;
}

/**
 * Membangun ActionRow berisi tombol aksi kontekstual untuk Naura Wilds,
 * menyesuaikan lokasi, hari bermain, hunian, dan kendaraan pemain.
 *
 * @param {'gathering'|'combat'|'crafting'|'vitals'|'town'|'economy'|'profile'|'custom'} context
 * @param {string} userId - ID pemain pemilik sesi (anti-hijack)
 * @param {object} [options]
 * @param {Array<string>} [options.exclude=[]] - ID aksi yang tidak ingin disertakan
 * @param {Array<{id: string, label: string, emoji?: string, style?: ButtonStyle}>} [options.customButtons=[]]
 * @param {object|null} [options.survival=null] - Snapshot UserSurvival untuk deteksi lokasi & progres
 * @param {object|null} [options.profile=null] - Snapshot UserProfile opsional
 * @returns {ActionRowBuilder}
 */
function buildSurvivalActionRow(
  context,
  userId,
  { exclude = [], customButtons = [], survival = null, profile = null } = {},
) {
  let effectiveContext = context;
  let effectiveUserId = userId;

  // Proteksi jika pemanggil terbalik atau mengoper (userId, lang)
  if (
    typeof effectiveContext === "string" &&
    /^\d{17,20}$/.test(effectiveContext)
  ) {
    effectiveUserId = effectiveContext;
    effectiveContext = "town";
  } else if (
    effectiveContext &&
    typeof effectiveContext === "object" &&
    effectiveContext.id
  ) {
    effectiveUserId = effectiveContext.id;
    effectiveContext = "town";
  }

  const row = new ActionRowBuilder();

  if (Array.isArray(customButtons) && customButtons.length > 0) {
    for (const btn of customButtons.slice(0, 5)) {
      const button = new ButtonBuilder()
        .setCustomId(`survival_act_${btn.id}:${effectiveUserId}`)
        .setLabel(btn.label)
        .setStyle(btn.style || ButtonStyle.Secondary);
      if (btn.emoji) button.setEmoji(btn.emoji);
      row.addComponents(button);
    }
    return row;
  }

  const prog = survival ? inspectPlayerProgression(survival, profile) : null;

  const townButtons = prog?.isPrison
    ? [
        { id: "rest", label: "Rehat", emoji: "💤", style: ButtonStyle.Primary },
        {
          id: "inventory",
          label: "Ransel",
          emoji: "🎒",
          style: ButtonStyle.Secondary,
        },
        {
          id: "info",
          label: "Status Diri",
          emoji: "👤",
          style: ButtonStyle.Secondary,
        },
      ]
    : prog?.isCity
      ? [
          {
            id: "work",
            label: "Kerja Kota",
            emoji: "💼",
            style: ButtonStyle.Success,
          },
          {
            id: "shop",
            label: "Butik Kota",
            emoji: "🛒",
            style: ButtonStyle.Primary,
          },
          {
            id: "bank",
            label: "Bank Sentral",
            emoji: "🏦",
            style: ButtonStyle.Secondary,
          },
          {
            id: "npc",
            label: "Sapa Warga",
            emoji: "👥",
            style: ButtonStyle.Secondary,
          },
          {
            id: "travel",
            label: "Peta Wilayah",
            emoji: "🗺️",
            style: ButtonStyle.Secondary,
          },
        ]
      : prog?.isAcademy
        ? [
            {
              id: "study",
              label: "Belajar",
              emoji: "🎓",
              style: ButtonStyle.Success,
            },
            {
              id: "shop",
              label: "Butik Kota",
              emoji: "🛒",
              style: ButtonStyle.Primary,
            },
            {
              id: "bank",
              label: "Bank Sentral",
              emoji: "🏦",
              style: ButtonStyle.Secondary,
            },
            {
              id: "npc",
              label: "Sapa Warga",
              emoji: "👥",
              style: ButtonStyle.Secondary,
            },
            {
              id: "travel",
              label: "Peta Wilayah",
              emoji: "🗺️",
              style: ButtonStyle.Secondary,
            },
          ]
        : prog?.isOtherRegion
          ? [
              {
                id: "shop",
                label: "Toko Wilayah",
                emoji: "🛒",
                style: ButtonStyle.Primary,
              },
              {
                id: "roam",
                label: "Jelajah Pos",
                emoji: "🧭",
                style: ButtonStyle.Success,
              },
              {
                id: "collect",
                label: "Kumpul Bahan",
                emoji: "🧺",
                style: ButtonStyle.Secondary,
              },
              {
                id: "npc",
                label: "Sapa Warga",
                emoji: "👥",
                style: ButtonStyle.Secondary,
              },
              {
                id: "travel",
                label: "Peta Wilayah",
                emoji: "🗺️",
                style: ButtonStyle.Secondary,
              },
            ]
          : [
              {
                id: "market",
                label: "Pasar Desa",
                emoji: "🏪",
                style: ButtonStyle.Success,
              },
              {
                id: "shop",
                label: "Warung Desa",
                emoji: "🛒",
                style: ButtonStyle.Primary,
              },
              {
                id: "roam",
                label: "Kerja Lapangan",
                emoji: "🌾",
                style: ButtonStyle.Secondary,
              },
              {
                id: "collect",
                label: "Kumpul Bahan",
                emoji: "🧺",
                style: ButtonStyle.Secondary,
              },
              {
                id: "travel",
                label: prog?.canTravelOutsideVillage
                  ? "Merantau"
                  : "Status Travel",
                emoji: prog?.canTravelOutsideVillage ? "🚲" : "🗺️",
                style: ButtonStyle.Secondary,
              },
              {
                id: "npc",
                label: "Sapa Warga",
                emoji: "👥",
                style: ButtonStyle.Secondary,
              },
            ];

  const economyButtons = prog?.isPrison
    ? [
        { id: "rest", label: "Rehat", emoji: "💤", style: ButtonStyle.Primary },
        {
          id: "inventory",
          label: "Buka Ransel",
          emoji: "🎒",
          style: ButtonStyle.Secondary,
        },
        {
          id: "info",
          label: "Status Diri",
          emoji: "👤",
          style: ButtonStyle.Secondary,
        },
      ]
    : prog?.isCity
      ? [
          {
            id: "work",
            label: "Kerja Kota",
            emoji: "💼",
            style: ButtonStyle.Success,
          },
          {
            id: "shop",
            label: "Butik Kota",
            emoji: "🛒",
            style: ButtonStyle.Primary,
          },
          {
            id: "bank",
            label: "Bank Sentral",
            emoji: "🏦",
            style: ButtonStyle.Secondary,
          },
          {
            id: "wallet",
            label: "Cek Dompet",
            emoji: "💰",
            style: ButtonStyle.Secondary,
          },
          {
            id: "travel",
            label: "Peta Wilayah",
            emoji: "🗺️",
            style: ButtonStyle.Secondary,
          },
          {
            id: "town",
            label: "Alun-Alun",
            emoji: "🏰",
            style: ButtonStyle.Secondary,
          },
        ]
      : prog?.isAcademy
        ? [
            {
              id: "study",
              label: "Belajar / Ujian",
              emoji: "🎓",
              style: ButtonStyle.Success,
            },
            {
              id: "shop",
              label: "Butik Kota",
              emoji: "🛒",
              style: ButtonStyle.Primary,
            },
            {
              id: "bank",
              label: "Bank Sentral",
              emoji: "🏦",
              style: ButtonStyle.Secondary,
            },
            {
              id: "wallet",
              label: "Cek Dompet",
              emoji: "💰",
              style: ButtonStyle.Secondary,
            },
            {
              id: "travel",
              label: "Peta Wilayah",
              emoji: "🗺️",
              style: ButtonStyle.Secondary,
            },
          ]
        : prog?.isOtherRegion
          ? [
              {
                id: "roam",
                label: "Kerja Lapangan",
                emoji: "🧭",
                style: ButtonStyle.Success,
              },
              {
                id: "shop",
                label: "Toko Wilayah",
                emoji: "🛒",
                style: ButtonStyle.Primary,
              },
              {
                id: "collect",
                label: "Kumpul Bahan",
                emoji: "🧺",
                style: ButtonStyle.Secondary,
              },
              {
                id: "wallet",
                label: "Cek Dompet",
                emoji: "💰",
                style: ButtonStyle.Secondary,
              },
              {
                id: "travel",
                label: "Peta Wilayah",
                emoji: "🗺️",
                style: ButtonStyle.Secondary,
              },
              {
                id: "inventory",
                label: "Ransel",
                emoji: "🎒",
                style: ButtonStyle.Secondary,
              },
            ]
          : [
              prog?.needsRecovery
                ? {
                    id: "rest",
                    label: "Rehat Dulu",
                    emoji: "🛏️",
                    style: ButtonStyle.Success,
                  }
                : {
                    id: "collect",
                    label: "Kumpul Bahan",
                    emoji: "🧺",
                    style: ButtonStyle.Success,
                  },
              {
                id: "roam",
                label: "Kerja Lapangan",
                emoji: "🌾",
                style: ButtonStyle.Primary,
              },
              {
                id: "market",
                label: "Pasar Desa",
                emoji: "🏪",
                style: ButtonStyle.Primary,
              },
              {
                id: "shop",
                label: "Warung Desa",
                emoji: "🛒",
                style: ButtonStyle.Secondary,
              },
              {
                id: "wallet",
                label: "Dompet & Subsidi",
                emoji: "💰",
                style: ButtonStyle.Secondary,
              },
              {
                id: "auction",
                label: "Bursa Lelang",
                emoji: "🏛️",
                style: ButtonStyle.Secondary,
              },
              {
                id: "travel",
                label: prog?.canTravelOutsideVillage
                  ? "Merantau"
                  : "Status Travel",
                emoji: prog?.canTravelOutsideVillage ? "🚲" : "🗺️",
                style: ButtonStyle.Secondary,
              },
              {
                id: "inventory",
                label: "Buka Ransel",
                emoji: "🎒",
                style: ButtonStyle.Secondary,
              },
            ];

  const defs = {
    gathering: [
      {
        id: "chop",
        label: "Tebang Lagi",
        emoji: "🌲",
        style: ButtonStyle.Success,
      },
      {
        id: "mine",
        label: "Menambang",
        emoji: "⛏️",
        style: ButtonStyle.Secondary,
      },
      {
        id: "fish",
        label: "Memancing",
        emoji: "🎣",
        style: ButtonStyle.Secondary,
      },
      {
        id: "inventory",
        label: "Buka Ransel",
        emoji: "🎒",
        style: ButtonStyle.Primary,
      },
      { id: "rest", label: "Rehat", emoji: "💤", style: ButtonStyle.Secondary },
    ],
    combat: [
      {
        id: "dungeon",
        label: "Jelajah Lagi",
        emoji: "🗡️",
        style: ButtonStyle.Danger,
      },
      {
        id: "consume",
        label: "Pulihkan HP",
        emoji: "🍖",
        style: ButtonStyle.Success,
      },
      {
        id: "inventory",
        label: "Ransel",
        emoji: "🎒",
        style: ButtonStyle.Primary,
      },
      {
        id: "skill",
        label: "Keahlian",
        emoji: "⚡",
        style: ButtonStyle.Secondary,
      },
      {
        id: "rest",
        label: "Klinik / Rehat",
        emoji: "🏥",
        style: ButtonStyle.Secondary,
      },
    ],
    crafting: [
      {
        id: "craft",
        label: "Buat Lagi",
        emoji: "🔨",
        style: ButtonStyle.Success,
      },
      {
        id: "inventory",
        label: "Isi Ransel",
        emoji: "🎒",
        style: ButtonStyle.Primary,
      },
      {
        id: "shop",
        label: prog?.isCity ? "Butik Kota" : "Toko Bahan",
        emoji: "🛒",
        style: ButtonStyle.Secondary,
      },
      {
        id: "dungeon",
        label: "Uji Senjata",
        emoji: "🗡️",
        style: ButtonStyle.Danger,
      },
      {
        id: "info",
        label: "Status Diri",
        emoji: "👤",
        style: ButtonStyle.Secondary,
      },
    ],
    vitals: [
      {
        id: "consume",
        label: "Makan Lagi",
        emoji: "🍖",
        style: ButtonStyle.Success,
      },
      {
        id: "cafe",
        label: "Mampir Kafe",
        emoji: "☕",
        style: ButtonStyle.Primary,
      },
      {
        id: "inventory",
        label: "Buka Ransel",
        emoji: "🎒",
        style: ButtonStyle.Secondary,
      },
      {
        id: "collect",
        label: "Cari Bahan",
        emoji: "🧺",
        style: ButtonStyle.Secondary,
      },
      {
        id: "rest",
        label: "Tidur Pulas",
        emoji: "💤",
        style: ButtonStyle.Secondary,
      },
    ],
    town: townButtons,
    economy: economyButtons,
    profile: [
      {
        id: "inventory",
        label: "Isi Ransel",
        emoji: "🎒",
        style: ButtonStyle.Success,
      },
      {
        id: prog?.isCity ? "shop" : "market",
        label: prog?.isCity ? "Butik Kota" : "Pasar Desa",
        emoji: "🛒",
        style: ButtonStyle.Primary,
      },
      {
        id: "collect",
        label: "Kumpul Bahan",
        emoji: "🧺",
        style: ButtonStyle.Secondary,
      },
      {
        id: "dungeon",
        label: "Gua Misteri",
        emoji: "🗡️",
        style: ButtonStyle.Danger,
      },
      {
        id: "skill",
        label: "Pohon Keahlian",
        emoji: "⚡",
        style: ButtonStyle.Secondary,
      },
    ],
  };

  const list = defs[effectiveContext] || defs.gathering;
  const excludeSet = new Set(exclude);
  const items = list.filter((item) => !excludeSet.has(item.id)).slice(0, 5);

  for (const item of items) {
    const btn = new ButtonBuilder()
      .setCustomId(`survival_act_${item.id}:${effectiveUserId}`)
      .setLabel(item.label)
      .setStyle(item.style);
    if (item.emoji) btn.setEmoji(item.emoji);
    row.addComponents(btn);
  }

  return row;
}

/**
 * Pola A: Status Dashboard Card (Components V2)
 * Digunakan untuk tampilan ringkasan status vital, progres level, dan kondisi lingkungan.
 *
 * @param {object} params
 * @param {object} params.user - Discord User objek
 * @param {object} params.survival - Data UserSurvival
 * @param {object} [params.profile] - Data UserProfile
 * @param {object} [params.pulseInfo] - Output dari worldPulseEngine.getWorldPulse()
 * @param {Array<string>} [params.activeBuffs=[]] - Daftar status buff aktif
 * @param {ActionRowBuilder|Array<ActionRowBuilder>} [params.buttonsRow]
 * @param {string|null} [params.topBannerAttachmentName=null]
 * @param {Array} [params.files=[]]
 * @returns {object} Payload Components V2 siap kirim
 */
function buildStatusDashboardCard({
  user,
  survival,
  profile = null,
  pulseInfo = null,
  activeBuffs = [],
  buttonsRow = null,
  topBannerAttachmentName = null,
  files = [],
} = {}) {
  const userId = user?.id || "0";
  const hud = buildSurvivalHUD(survival);
  const timeLoc = buildTimeLocationLine(survival);

  const level = survival?.survival_level || 1;
  const xp = survival?.survival_xp || 0;
  const nextXp = level * 100;
  const xpBar = ui.buildProgressEmojiBar({
    current: xp,
    target: nextXp,
    length: 8,
    tone: "gold",
  });

  const sc = Number(survival?.sukamajuCoins || 0).toLocaleString("id-ID");
  const vb = Number(survival?.scholarshipVouchers || 0).toLocaleString("id-ID");
  const walletPd = Number(profile?.pratamaDollars || 0).toLocaleString("id-ID");

  const lines = [
    timeLoc,
    pulseInfo?.pulseHeader ? `> ${pulseInfo.pulseHeader}` : "",
    pulseInfo?.flavorText ? `-# 🍃 *${pulseInfo.flavorText}*` : "",
    "",
    "**Status Fisik & Vital:**",
    hud,
    "",
    "**Kemajuan Petualang:**",
    `> Level: **${level}** \u2022 XP: ${xpBar} \`${xp}/${nextXp}\``,
    "",
    "**Dompet & Simpanan:**",
    `> 🌟 **${sc}** SC \u2022 🎟️ **${vb}** VB \u2022 🪙 **${walletPd}** PD`,
  ];

  if (Array.isArray(activeBuffs) && activeBuffs.length > 0) {
    lines.push("", "**Efek Aktif:**");
    for (const buff of activeBuffs.slice(0, 5)) {
      lines.push(`> ✨ ${buff}`);
    }
  }

  const cleanDescription = lines.filter((l) => l !== "").join("\n");
  const defaultButtons = buttonsRow
    ? Array.isArray(buttonsRow)
      ? buttonsRow
      : [buttonsRow]
    : [buildSurvivalActionRow("profile", userId)];

  return buildContainerV2({
    accentColorHex: survivalColors.emerald,
    authorName: user?.displayName
      ? `${user.displayName} \u2022 Status Petualang`
      : "Naura Wilds \u2022 Status Petualang",
    title: "🌿 Naura Wilds: Dashboard Status Petualang",
    iconURL:
      typeof user?.displayAvatarURL === "function"
        ? user.displayAvatarURL()
        : null,
    expression: "info",
    topBannerAttachmentName,
    files,
    description: cleanDescription,
    buttonsRow: defaultButtons,
    footerText: getFooter(),
  });
}

/**
 * Pola B: Action Result Card (Components V2)
 * Digunakan untuk hasil aksi gathering (chop, mine, fish, harvest) dengan penekanan drop dan cuaca.
 *
 * @param {object} params
 * @param {object} params.user - Discord User objek
 * @param {string} params.action - Nama aksi (chop, mine, fish, harvest)
 * @param {string} params.title - Judul kartu hasil
 * @param {string} params.description - Narasi hasil aksi
 * @param {Array<{id: string, name: string, amount: number, emoji?: string}>} [params.itemsGained=[]]
 * @param {string} [params.weatherBonus=""] - Catatan efek bonus cuaca
 * @param {string} [params.warning=""] - Peringatan vital/stamina
 * @param {ActionRowBuilder|Array<ActionRowBuilder>} [params.buttonsRow]
 * @param {string|null} [params.topBannerAttachmentName=null]
 * @returns {object} Payload Components V2 siap kirim
 */
function buildActionResultCard({
  user,
  action = "gathering",
  title = "Hasil Petualangan",
  description = "",
  itemsGained = [],
  weatherBonus = "",
  warning = "",
  buttonsRow = null,
  topBannerAttachmentName = null,
  files = [],
} = {}) {
  const userId = user?.id || "0";
  const lines = [description];

  if (Array.isArray(itemsGained) && itemsGained.length > 0) {
    lines.push("", "**Hasil Perolehan:**");
    for (const it of itemsGained.slice(0, 5)) {
      const icon = it.emoji || "📦";
      lines.push(`> ${icon} **${it.name || it.id}** x${it.amount || 1}`);
    }
  }

  if (weatherBonus) {
    lines.push("", `> 🌤️ *${weatherBonus}*`);
  }

  if (warning) {
    lines.push("", warning);
  }

  const cleanDesc = lines.filter((l) => l !== "").join("\n");
  const defaultButtons = buttonsRow
    ? Array.isArray(buttonsRow)
      ? buttonsRow
      : [buttonsRow]
    : [buildSurvivalActionRow("gathering", userId)];

  return buildContainerV2({
    accentColorHex: survivalColors.moss,
    authorName: `Naura Wilds \u2022 ${String(action).toUpperCase()}`,
    title,
    iconURL:
      typeof user?.displayAvatarURL === "function"
        ? user.displayAvatarURL()
        : null,
    expression: "reward",
    topBannerAttachmentName,
    files,
    description: cleanDesc,
    buttonsRow: defaultButtons,
    footerText: getFooter(),
  });
}

/**
 * Pola C: Danger Zone Card (Components V2)
 * Digunakan untuk dungeon, abyss, boss, dan ancaman bertingkat tinggi.
 *
 * @param {object} params
 * @param {object} params.user - Discord User objek
 * @param {string} params.title - Judul zona bahaya
 * @param {string} params.description - Deskripsi ancaman
 * @param {string} [params.threatLevel="TINGGI"] - Tingkat ancaman (SEDANG, TINGGI, EKSTREM)
 * @param {string} [params.dangerWarning=""] - Pesan peringatan bahaya
 * @param {ActionRowBuilder|Array<ActionRowBuilder>} [params.buttonsRow]
 * @param {string|null} [params.topBannerAttachmentName=null]
 * @returns {object} Payload Components V2 siap kirim
 */
function buildDangerZoneCard({
  user,
  title = "Zona Bahaya Terdeteksi!",
  description = "",
  threatLevel = "TINGGI",
  dangerWarning = "",
  buttonsRow = null,
  topBannerAttachmentName = null,
  files = [],
} = {}) {
  const userId = user?.id || "0";
  const lines = [
    `⚠️ **PERINGATAN TINGKAT ANCAMAN [${threatLevel.toUpperCase()}]**`,
    "",
    description,
  ];

  if (dangerWarning) {
    lines.push("", `> 💀 **Peringatan:** ${dangerWarning}`);
  }

  const cleanDesc = lines.filter((l) => l !== "").join("\n");
  const defaultButtons = buttonsRow
    ? Array.isArray(buttonsRow)
      ? buttonsRow
      : [buttonsRow]
    : [buildSurvivalActionRow("combat", userId)];

  return buildContainerV2({
    accentColorHex: survivalColors.danger,
    authorName: `Naura Wilds \u2022 ZONA BAHAYA [${threatLevel.toUpperCase()}]`,
    title,
    iconURL:
      typeof user?.displayAvatarURL === "function"
        ? user.displayAvatarURL()
        : null,
    expression: "alert",
    topBannerAttachmentName,
    files,
    description: cleanDesc,
    buttonsRow: defaultButtons,
    footerText: getFooter(),
  });
}

/**
 * Pola D: Empty State Card (Components V2)
 * Digunakan saat data survival kosong (belum start, inventaris kosong, dll.)
 * dengan tombol navigasi kontekstual agar pemain tidak terdampar di kartu buntu.
 *
 * @param {object} params
 * @param {object} params.user - Discord User objek
 * @param {string} params.title - Judul empty state
 * @param {string} params.description - Deskripsi kondisi kosong
 * @param {string} [params.primaryActionId="start"] - ID aksi utama tombol utama
 * @param {string} [params.primaryActionLabel="Mulai Petualangan"] - Label tombol utama
 * @param {ActionRowBuilder|Array<ActionRowBuilder>} [params.buttonsRow]
 * @returns {object} Payload Components V2 siap kirim
 */
function buildEmptyStateCard({
  user,
  title = "Belum Memulai Petualangan",
  description = "Kamu belum terdaftar sebagai petualang Naura Wilds. Mulai perjalananmu sekarang!",
  primaryActionId = "start",
  primaryActionLabel = "Mulai Petualangan",
  buttonsRow = null,
} = {}) {
  const userId = user?.id || "0";
  const userName = user?.displayName || user?.username || "Petualang";

  const defaultButtons = buttonsRow
    ? Array.isArray(buttonsRow)
      ? buttonsRow
      : [buttonsRow]
    : [
        buildSurvivalActionRow("gathering", userId, {
          exclude: ["chop", "mine", "fish", "rest"],
          customButtons: [
            {
              id: primaryActionId,
              label: primaryActionLabel,
              emoji: "🌱",
              style: ButtonStyle.Success,
            },
            {
              id: "info",
              label: "Panduan",
              emoji: "📖",
              style: ButtonStyle.Secondary,
            },
            {
              id: "town",
              label: "Desa Sukamaju",
              emoji: "🏘️",
              style: ButtonStyle.Secondary,
            },
          ],
        }),
      ];

  return buildContainerV2({
    accentColorHex: survivalColors.moss,
    authorName: "Naura Wilds • Kosong",
    title,
    iconURL:
      typeof user?.displayAvatarURL === "function"
        ? user.displayAvatarURL()
        : null,
    expression: "thinking",
    description: `Hai ${userName}! ${description}`,
    buttonsRow: defaultButtons,
    footerText: getFooter(),
  });
}

module.exports = {
  survivalColors,
  survivalGlass,
  rarityColors,
  getColor,
  getRarityColor,
  getVitalColor,
  buildVitalsBar,
  getFooter,
  formatStat,
  buildSurvivalHUD,
  buildTimeLocationLine,
  buildSurvivalActionRow,
  buildStatusDashboardCard,
  buildActionResultCard,
  buildDangerZoneCard,
  buildEmptyStateCard,
};

/**
 * Pola E: Premium Benefit Preview Card (Components V2)
 * Kartu preview manfaat setiap tier VIP (Tier 1/2/3) untuk konversi non-P2W.
 * Tidak memberikan keunggulan statistik in-game, hanya estetika & kenyamanan.
 *
 * @param {object} params
 * @param {object} params.user - Discord User objek
 * @param {string} [params.currentTier="none"] - Tier pengguna saat ini
 * @param {ActionRowBuilder|Array<ActionRowBuilder>} [params.buttonsRow]
 * @returns {object} Payload Components V2 siap kirim
 */
function buildPremiumPreviewCard({
  user,
  currentTier = "none",
  buttonsRow = null,
} = {}) {
  const userId = user?.id || "0";
  const tierData = {
    none: {
      name: "Tanpa Tier",
      color: survivalColors.emerald,
      perks: [
        "Akses ke semua fitur survival dasar",
        "Chat AI dengan kuota harian terbatas",
        "Profil Canvas standar",
      ],
      emoji: "🆓",
    },
    tier1: {
      name: "Naura Star Pass",
      color: "#86EFAC",
      perks: [
        "Frame neon hologram pada profil Canvas",
        "Badge VIP emas di chat server",
        "Kuota chat AI ditingkatkan",
      ],
      emoji: "⭐",
    },
    tier2: {
      name: "Naura VIP Member",
      color: "#93C5FD",
      perks: [
        "Semua Tier 1, plus:",
        "Living AI Persona unlimited (tsundere, kuudere, gamer, butler)",
        "Fish Audio Signature Greeting 3-5 detik saat memutar musik",
        "Ekspansi slot soundboard kustom",
      ],
      emoji: "💎",
    },
    tier3: {
      name: "Naura VVIP Elite / Guild Patron",
      color: "#F9A8D4",
      perks: [
        "Semua Tier 2, plus:",
        "Mode 24/7 Standby voice channel",
        "Ekspansi slot soundboard hingga 50 slot",
        "Badge Mythic pink pada profil",
      ],
      emoji: "👑",
    },
  };

  const current = tierData[currentTier] || tierData.none;
  const lines = [
    `${current.emoji} **Tier Saat Ini:** ${current.name}`,
    "",
    "**Manfaat Non-P2W (Estetika & Kenyamanan):**",
  ];
  for (const perk of current.perks) {
    lines.push(`> ${perk}`);
  }
  lines.push(
    "",
    "*Premium tidak memberikan keunggulan statistik in-game, bypass ekonomi, atau merusak keseimbangan survival.*",
  );

  const defaultButtons = buttonsRow
    ? Array.isArray(buttonsRow)
      ? buttonsRow
      : [buttonsRow]
    : [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`premium_buy:${userId}`)
            .setLabel("Beli Tier Premium")
            .setStyle(ButtonStyle.Primary)
            .setEmoji(ui.parseEmoji(ui.getEmoji("eco_bank")) || { name: "💳" }),
          new ButtonBuilder()
            .setCustomId(`premium_info:${userId}`)
            .setLabel("Info Detail Tier")
            .setStyle(ButtonStyle.Secondary)
            .setEmoji(
              ui.parseEmoji(ui.getEmoji("ui_clipboard")) || { name: "📋" },
            ),
        ),
      ];

  return buildContainerV2({
    accentColorHex: current.color,
    authorName: "Naura Premium • Manfaat Tier",
    title: "Preview Manfaat Premium Naura",
    iconURL:
      typeof user?.displayAvatarURL === "function"
        ? user.displayAvatarURL()
        : null,
    expression: "Cheers",
    description: lines.join("\n"),
    buttonsRow: defaultButtons,
    footerText: getFooter(),
  });
}

module.exports = {
  survivalColors,
  survivalGlass,
  rarityColors,
  getColor,
  getRarityColor,
  getVitalColor,
  buildVitalsBar,
  getFooter,
  formatStat,
  buildSurvivalHUD,
  buildTimeLocationLine,
  buildSurvivalActionRow,
  buildStatusDashboardCard,
  buildActionResultCard,
  buildDangerZoneCard,
  buildEmptyStateCard,
  buildPremiumPreviewCard,
};

/**
 * Pola F: Vote Streak Celebration Card (Components V2)
 * Animasi/celebrasi saat mencapai streak vote 7, 30, 60 hari.
 *
 * @param {object} params
 * @param {object} params.user - Discord User objek
 * @param {number} params.streak - Jumlah streak vote saat ini
 * @param {boolean} [params.isMilestone=false] - Apakah streak ini milestone (7/30/60)
 * @param {ActionRowBuilder|Array<ActionRowBuilder>} [params.buttonsRow]
 * @returns {object} Payload Components V2 siap kirim
 */
function buildVoteStreakCelebrationCard({
  user,
  streak = 0,
  isMilestone = false,
  buttonsRow = null,
} = {}) {
  const userId = user?.id || "0";
  const milestoneText = isMilestone
    ? `\n🎉 **MILESTONE CAPAIAN!** Kamu telah vote ${streak} hari berturut-turut!`
    : "";
  const emoji =
    streak >= 60 ? "👑" : streak >= 30 ? "💎" : streak >= 7 ? "⭐" : "✨";

  const lines = [
    `${emoji} **Terima kasih telah vote Naura!**`,
    "",
    `🔥 **Vote Streak:** ${streak} hari`,
    milestoneText,
    "",
    "Jangan lupa balik lagi 12 jam lagi untuk melanjutkan streakmu!",
  ];

  const defaultButtons = buttonsRow
    ? Array.isArray(buttonsRow)
      ? buttonsRow
      : [buttonsRow]
    : [
        buildSurvivalActionRow("town", userId, {
          customButtons: [
            {
              id: "vote_again",
              label: "Vote Lagi 12 Jam",
              emoji: "🗳️",
              style: ButtonStyle.Success,
            },
            {
              id: "inventory",
              label: "Buka Ransel",
              emoji: "🎒",
              style: ButtonStyle.Secondary,
            },
          ],
        }),
      ];

  return buildContainerV2({
    accentColorHex: streak >= 30 ? survivalColors.amber : survivalColors.moss,
    authorName: `Naura Wilds • Vote Streak ${streak} Hari`,
    title: `${emoji} Vote Streak Capai ${streak} Hari!`,
    iconURL:
      typeof user?.displayAvatarURL === "function"
        ? user.displayAvatarURL()
        : null,
    expression: "Cheers",
    description: lines.join("\n"),
    buttonsRow: defaultButtons,
    footerText: getFooter(),
  });
}

/**
 * Pola G: Durability Warning Card (Components V2)
 * Notifikasi otomatis saat item terpilih durability < 20%.
 *
 * @param {object} params
 * @param {object} params.user - Discord User objek
 * @param {object} params.item - Objek item dengan durability rendah
 * @param {number} params.repairCost - Biaya NSF untuk perbaikan
 * @param {ActionRowBuilder|Array<ActionRowBuilder>} [params.buttonsRow]
 * @returns {object} Payload Components V2 siap kirim
 */
function buildDurabilityWarningCard({
  user,
  item,
  repairCost = 0,
  buttonsRow = null,
} = {}) {
  const userId = user?.id || "0";
  const itemName = item?.name || item?.id || "Peralatan";
  const durability = Number(item?.durability ?? 0);
  const color = durability <= 10 ? survivalColors.danger : survivalColors.amber;

  const lines = [
    `⚠️ **Peralatanmu Shows Tanda Keausan Parah!**`,
    "",
    `📦 **Item:** ${itemName}`,
    `❤️ **Durabilitas:** ${durability}%`,
    `${durability <= 10 ? "🔴 **KRITIS** - Perbaikan segera disarankan!" : "🟡 **WASPADA** - Segera perbaiki sebelum hancur!"}`,
    "",
  ];

  if (repairCost > 0) {
    lines.push(
      `💰 **Biaya Perbaikan:** ${repairCost.toLocaleString("id-ID")} SC`,
    );
    lines.push("");
  }

  lines.push("Klik tombol di bawah untuk memperbaiki segera.");

  const defaultButtons = buttonsRow
    ? Array.isArray(buttonsRow)
      ? buttonsRow
      : [buttonsRow]
    : [
        new ActionRowBuilder().addComponents(
          repairCost > 0
            ? new ButtonBuilder()
                .setCustomId(
                  `durability_repair_${item.id || item.name}:${userId}`,
                )
                .setLabel("Perbaiki Sekarang")
                .setStyle(ButtonStyle.Danger)
                .setEmoji(
                  ui.parseEmoji(ui.getEmoji("rpg_forge")) || { name: "🔧" },
                )
            : new ButtonBuilder()
                .setCustomId(`durability_ignore:${userId}`)
                .setLabel("Tandai Selesai")
                .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId(`durability_inventory:${userId}`)
            .setLabel("Lihat Ransel")
            .setStyle(ButtonStyle.Secondary)
            .setEmoji(
              ui.parseEmoji(ui.getEmoji("rpg_backpack")) || { name: "🎒" },
            ),
        ),
      ];

  return buildContainerV2({
    accentColorHex: color,
    authorName: "Naura Wilds • Peringatan Durabilitas",
    title: "⚠️ Peralatan Butuh Perbaikan",
    iconURL:
      typeof user?.displayAvatarURL === "function"
        ? user.displayAvatarURL()
        : null,
    expression: "alert",
    description: lines.join("\n"),
    buttonsRow: defaultButtons,
    footerText: getFooter(),
  });
}

/**
 * Menentukan periode waktu (pagi/siang/sore/malam) berdasarkan input jam atau string.
 * @param {number|string} hourOrPeriod
 * @returns {'pagi'|'siang'|'sore'|'malam'}
 */
function resolvePeriod(hourOrPeriod) {
  if (typeof hourOrPeriod === "string") {
    const lower = hourOrPeriod.toLowerCase();
    if (lower.includes("pagi")) return "pagi";
    if (lower.includes("siang")) return "siang";
    if (lower.includes("sore")) return "sore";
    if (lower.includes("malam")) return "malam";
    return "siang";
  }
  const h = Number(hourOrPeriod);
  if (!Number.isFinite(h)) return "siang";
  const hour = ((Math.floor(h) % 24) + 24) % 24;
  if (hour >= 6 && hour < 11) return "pagi";
  if (hour >= 11 && hour < 16) return "siang";
  if (hour >= 16 && hour < 19) return "sore";
  return "malam";
}

/**
 * Mengambil aset latar belakang dinamis yang cocok dari assets/survival/background/
 * berdasarkan tipe lokasi dan waktu in-game.
 * @param {string} type - 'desa'|'kota'|'hutan'|'tambang'|'laut'|'academy'|'park'|dll
 * @param {number|string} [hourOrPeriod='siang']
 * @returns {{ fullPath: string, fileName: string, attachmentName: string, attachment: AttachmentBuilder } | null}
 */
function getSurvivalBackground(type = "desa", hourOrPeriod = "siang") {
  const period = resolvePeriod(hourOrPeriod);
  const normalizedType = String(type || "desa")
    .toLowerCase()
    .trim();
  const bgDir = path.join(process.cwd(), "assets", "survival", "background");

  let key = normalizedType;
  if (key === "village" || key === "desa_sukamaju") key = "desa";
  if (key === "city" || key === "kota_pratama") key = "kota";
  if (key === "forest" || key === "hutan_sukamaju") key = "hutan";
  if (key === "mine" || key === "tambang_sukamaju") key = "tambang";
  if (key === "sea" || key === "laut_sukamaju" || key === "pesisir")
    key = "laut";
  if (
    key === "school" ||
    key === "sekolah" ||
    key === "kampus" ||
    key === "naura_academy"
  )
    key = "academy";
  if (key === "taman" || key === "taman_hiburan") key = "park";

  const candidates = [
    `${key}_${period}.jpeg`,
    `${key}_${period}.jpg`,
    `${key}_${period}.png`,
    `${key}.jpeg`,
    `${key}.jpg`,
    `${key}.png`,
    `desa_${period}.jpeg`,
    "desa_siang.jpeg",
  ];

  for (const name of candidates) {
    const full = path.join(bgDir, name);
    if (fs.existsSync(full)) {
      const attachmentName = `banner_${name}`;
      return {
        fullPath: full,
        fileName: name,
        attachmentName,
        attachment: new AttachmentBuilder(full, { name: attachmentName }),
      };
    }
  }

  return null;
}

module.exports = {
  survivalColors,
  survivalGlass,
  rarityColors,
  getColor,
  getRarityColor,
  getVitalColor,
  getVitalColorKey,
  getVitalEmoji,
  buildSeamlessEmojiBar,
  buildVitalsBar,
  getFooter,
  formatStat,
  buildSurvivalHUD,
  buildTimeLocationLine,
  buildSurvivalActionRow,
  buildStatusDashboardCard,
  buildActionResultCard,
  buildDangerZoneCard,
  buildEmptyStateCard,
  buildPremiumPreviewCard,
  buildVoteStreakCelebrationCard,
  buildDurabilityWarningCard,
  resolvePeriod,
  getSurvivalBackground,
};
