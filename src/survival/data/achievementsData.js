"use strict";

// SSOT Achievement System V2 (32 pencapaian: 4 kategori x 8).
// Seluruh emoji memakai ikon objek murni (tanpa wajah Naura) agar aman untuk
// Select Menu, tombol, dan Dashboard Web (RULES.md 1.4.2).
const ui = require("../../config/ui");

const CATEGORIES = Object.freeze([
  {
    id: "survival",
    label: "Survival & Adisha",
    shortLabel: "Survival",
    emojiKey: "ui_compass",
    emojiFallback: "🧭",
    color: "#34D399",
  },
  {
    id: "combat",
    label: "Tempur & RPG",
    shortLabel: "Tempur",
    emojiKey: "arcade_duel",
    emojiFallback: "⚔️",
    color: "#F87171",
  },
  {
    id: "economy",
    label: "Ekonomi 5 Mata Uang",
    shortLabel: "Ekonomi",
    emojiKey: "pd",
    emojiFallback: "🪙",
    color: "#FBBF24",
  },
  {
    id: "social",
    label: "Arcade, Daily & Sosial",
    shortLabel: "Arcade & Sosial",
    emojiKey: "arcade",
    emojiFallback: "🎮",
    color: "#F472B6",
  },
]);

const CATEGORY_MAP = Object.freeze(
  Object.fromEntries(CATEGORIES.map((c) => [c.id, c])),
);

const TIERS = Object.freeze({
  bronze: {
    id: "bronze",
    label: "Perunggu",
    rarity: "Bronze",
    color: "#CD7F32",
    badgeEmojiKey: "badge_bronze",
    badgeFallback: "🥉",
  },
  silver: {
    id: "silver",
    label: "Perak",
    rarity: "Silver",
    color: "#C0C0C0",
    badgeEmojiKey: "badge_silver",
    badgeFallback: "🥈",
  },
  gold: {
    id: "gold",
    label: "Emas",
    rarity: "Gold",
    color: "#FFD700",
    badgeEmojiKey: "badge_gold",
    badgeFallback: "🥇",
  },
  mythic: {
    id: "mythic",
    label: "Mitos",
    rarity: "Mythic",
    color: "#F472B6",
    badgeEmojiKey: "ui_crown",
    badgeFallback: "👑",
  },
});

const TIER_REWARDS = Object.freeze({
  standard: {
    bronze: Object.freeze({ sc: 350 }),
    silver: Object.freeze({ sc: 1200, pd: 250 }),
    gold: Object.freeze({ pd: 1000, vb: 2 }),
    mythic: Object.freeze({ pd: 2500, vb: 4, ba: 1 }),
  },
  arcade: {
    bronze: Object.freeze({ mp: 25 }),
    silver: Object.freeze({ mp: 75 }),
    gold: Object.freeze({ mp: 150, vb: 1 }),
    mythic: Object.freeze({ mp: 300, vb: 3, ba: 1 }),
  },
});

function formatRewardLabel(rewards = {}) {
  const parts = [];
  if (rewards.sc)
    parts.push(`+${Number(rewards.sc).toLocaleString("id-ID")} SC`);
  if (rewards.pd)
    parts.push(`+${Number(rewards.pd).toLocaleString("id-ID")} PD`);
  if (rewards.mp)
    parts.push(`+${Number(rewards.mp).toLocaleString("id-ID")} MP`);
  if (rewards.vb)
    parts.push(`+${Number(rewards.vb).toLocaleString("id-ID")} VB`);
  if (rewards.ba)
    parts.push(`+${Number(rewards.ba).toLocaleString("id-ID")} BA`);
  return parts.join(" + ") || "Gelar Profil";
}

function getEmojiSafe(key, fallback) {
  return ui.getEmoji(key) || fallback;
}

const RAW_ACHIEVEMENTS = [
  // 1. Survival & Adisha (8)
  {
    id: "adisha_newcomer",
    title: "Langkah Awal Adisha",
    description: "Capai Level Survival 5 di Dunia Adisha.",
    category: "survival",
    tier: "bronze",
    emojiKey: "ui_star",
    emojiFallback: "⭐",
    color: "#4ADE80",
  },
  {
    id: "well_fed_prima",
    title: "Kondisi Prima",
    description: "Capai status Well-Fed Prima (Lapar & Haus minimal 80%).",
    category: "survival",
    tier: "bronze",
    emojiKey: "vital_prima",
    emojiFallback: "🌟",
    color: "#34D399",
  },
  {
    id: "shelter_owner",
    title: "Punya Tempat Teduh",
    description: "Pindah dari jalanan dan miliki tempat tinggal pertama.",
    category: "survival",
    tier: "bronze",
    emojiKey: "ui_home",
    emojiFallback: "🏠",
    color: "#60A5FA",
  },
  {
    id: "veteran_adisha",
    title: "Penyintas Veteran",
    description: "Capai Level Survival 25.",
    category: "survival",
    tier: "silver",
    emojiKey: "badge_silver",
    emojiFallback: "🥈",
    color: "#86EFAC",
  },
  {
    id: "month_explorer",
    title: "Bulan Pertama di Adisha",
    description: "Bertahan hidup hingga Hari ke-30 di Dunia Adisha.",
    category: "survival",
    tier: "silver",
    emojiKey: "ui_calendar",
    emojiFallback: "📅",
    color: "#38BDF8",
  },
  {
    id: "iron_will_hardcore",
    title: "Jiwa Baja Adisha",
    description:
      "Capai Level Survival 15+ di Mode Kesulitan Sulit atau Ekstrim.",
    category: "survival",
    tier: "gold",
    emojiKey: "rpg_shield",
    emojiFallback: "🛡️",
    color: "#F59E0B",
  },
  {
    id: "mansion_lord",
    title: "Tuan Tanah Adisha",
    description: "Tinggal di Rumah/Mansion dan miliki kendaraan pribadi.",
    category: "survival",
    tier: "gold",
    emojiKey: "rpg_castle",
    emojiFallback: "🏰",
    color: "#FFD700",
  },
  {
    id: "adisha_legend",
    title: "Legenda Hidup Adisha",
    description:
      "Capai Level Survival 75 atau stat dasar (STR/AGI/INT/LUK) 50.",
    category: "survival",
    tier: "mythic",
    emojiKey: "ui_crown",
    emojiFallback: "👑",
    color: "#F472B6",
  },

  // 2. Tempur & RPG (8)
  {
    id: "first_expedition",
    title: "Ekspedisi Pertama",
    description: "Tembus Lantai 5 Dungeon di Dunia Adisha.",
    category: "combat",
    tier: "bronze",
    emojiKey: "rpg_dagger",
    emojiFallback: "🗡️",
    color: "#FB923C",
  },
  {
    id: "craftsman_apprentice",
    title: "Perajin Pemula",
    description: "Upgrade perkakas atau senjata pertama di atas Level 1.",
    category: "combat",
    tier: "bronze",
    emojiKey: "rpg_tools",
    emojiFallback: "🛠️",
    color: "#94A3B8",
  },
  {
    id: "dungeon_delver",
    title: "Penjelajah Labirin",
    description: "Tembus Lantai 25 Dungeon.",
    category: "combat",
    tier: "silver",
    emojiKey: "arcade_duel",
    emojiFallback: "⚔️",
    color: "#60A5FA",
  },
  {
    id: "blacksmith_master",
    title: "Empu Tempa Adisha",
    description: "Tempa senjata utama hingga mencapai Level +5.",
    category: "combat",
    tier: "silver",
    emojiKey: "rpg_forge",
    emojiFallback: "⚒️",
    color: "#CBD5E1",
  },
  {
    id: "gem_enchanter",
    title: "Ahli Permata Kosmik",
    description: "Sematkan permata kosmik (enchant) pertama ke peralatanmu.",
    category: "combat",
    tier: "silver",
    emojiKey: "rpg_gem",
    emojiFallback: "💎",
    color: "#A78BFA",
  },
  {
    id: "abyss_champion",
    title: "Juara Samudera Gelap",
    description: "Tembus Lantai 50 Infinite Dungeon.",
    category: "combat",
    tier: "gold",
    emojiKey: "rpg_boss_crown",
    emojiFallback: "👑",
    color: "#3B82F6",
  },
  {
    id: "rebirth_awakened",
    title: "Kebangkitan Reinkarnasi",
    description: "Lakukan Rebirth pertama untuk membuka aura prestise.",
    category: "combat",
    tier: "gold",
    emojiKey: "ui_recycle",
    emojiFallback: "♻️",
    color: "#22D3EE",
  },
  {
    id: "dungeon_sovereign",
    title: "Penguasa Labirin Abadi",
    description:
      "Taklukkan Lantai 100 Dungeon atau kalahkan Boss Dungeon Ekstrim.",
    category: "combat",
    tier: "mythic",
    emojiKey: "rpg_skull",
    emojiFallback: "💀",
    color: "#EF4444",
  },

  // 3. Ekonomi 5 Mata Uang (8)
  {
    id: "first_savings",
    title: "Penabung Cerdas",
    description: "Kumpulkan saldo 5.000 SC (Sukamaju Koin).",
    category: "economy",
    tier: "bronze",
    emojiKey: "sc",
    emojiFallback: "🪙",
    color: "#FBBF24",
  },
  {
    id: "city_earner",
    title: "Pekerja Kota Pratama",
    description: "Kumpulkan 100 PD (Pratama Dollar) di dompet atau bank.",
    category: "economy",
    tier: "bronze",
    emojiKey: "pd",
    emojiFallback: "💵",
    color: "#4ADE80",
  },
  {
    id: "bank_investor",
    title: "Investor Bank Sentral",
    description:
      "Simpan 1.000 PD di Bank atau miliki deposito/investasi aktif.",
    category: "economy",
    tier: "silver",
    emojiKey: "eco_bank",
    emojiFallback: "🏦",
    color: "#38BDF8",
  },
  {
    id: "village_tycoon",
    title: "Saudagar Desa Adisha",
    description: "Kumpulkan saldo 50.000 SC (Sukamaju Koin).",
    category: "economy",
    tier: "silver",
    emojiKey: "eco_shop",
    emojiFallback: "🏪",
    color: "#F59E0B",
  },
  {
    id: "scholarship_scholar",
    title: "Peraih Beasiswa Draken",
    description: "Kumpulkan 10 VB (Voucher Beasiswa).",
    category: "economy",
    tier: "silver",
    emojiKey: "vb",
    emojiFallback: "🎟️",
    color: "#C084FC",
  },
  {
    id: "pratama_magnate",
    title: "Konglomerat Pratama",
    description: "Capai total kekayaan 25.000 PD (Dompet + Bank).",
    category: "economy",
    tier: "gold",
    emojiKey: "ui_briefcase",
    emojiFallback: "💼",
    color: "#FFD700",
  },
  {
    id: "adisha_diamond_keeper",
    title: "Penjaga Berlian Adisha",
    description: "Miliki Berlian Adisha (BA) pertamamu.",
    category: "economy",
    tier: "gold",
    emojiKey: "berlian_adisha",
    emojiFallback: "💎",
    color: "#67E8F9",
  },
  {
    id: "sultan_adisha",
    title: "Sultan Dunia Adisha",
    description: "Capai total kekayaan 100.000 PD (Dompet + Bank).",
    category: "economy",
    tier: "mythic",
    emojiKey: "ui_trophy",
    emojiFallback: "🏆",
    color: "#FBBF24",
  },

  // 4. Arcade, Daily & Sosial (8)
  {
    id: "arcade_rookie",
    title: "Pendatang Arcade",
    description: "Menangkan game Arcade pertamamu atau kumpulkan 150 MP.",
    category: "social",
    tier: "bronze",
    rewardTrack: "arcade",
    emojiKey: "arcade",
    emojiFallback: "🎮",
    color: "#A78BFA",
  },
  {
    id: "daily_week_streak",
    title: "Rajin Absen 7 Hari",
    description: "Capai streak Daily Login 7 hari berturut-turut.",
    category: "social",
    tier: "bronze",
    rewardTrack: "arcade",
    emojiKey: "ui_fire",
    emojiFallback: "🔥",
    color: "#F97316",
  },
  {
    id: "arcade_collector",
    title: "Kolektor Medali Permainan",
    description: "Kumpulkan 500 MP (Medali Permainan).",
    category: "social",
    tier: "silver",
    rewardTrack: "arcade",
    emojiKey: "medali_permainan",
    emojiFallback: "🏅",
    color: "#38BDF8",
  },
  {
    id: "pet_companion",
    title: "Sahabat Satwa Adisha",
    description: "Rawat peliharaan aktif di Dunia Adisha.",
    category: "social",
    tier: "silver",
    emojiKey: "rpg_paw",
    emojiFallback: "🐾",
    color: "#FCD34D",
  },
  {
    id: "clan_pioneer",
    title: "Pilar Komunitas",
    description: "Bergabung atau mendirikan Klan di Dunia Adisha.",
    category: "social",
    tier: "silver",
    emojiKey: "npc_group",
    emojiFallback: "👥",
    color: "#60A5FA",
  },
  {
    id: "eternal_vow",
    title: "Janji Suci Abadi",
    description: "Menikah dan membangun keluarga di Dunia Adisha.",
    category: "social",
    tier: "gold",
    emojiKey: "ui_heart",
    emojiFallback: "💖",
    color: "#EC4899",
  },
  {
    id: "arcade_champion",
    title: "Juara Hall of Arcade",
    description: "Kumpulkan 2.000 MP atau raih 25 kemenangan/skor minigame.",
    category: "social",
    tier: "gold",
    rewardTrack: "arcade",
    emojiKey: "badge_gold",
    emojiFallback: "🥇",
    color: "#FFD700",
  },
  {
    id: "naura_biggest_fan",
    title: "Naura Biggest Fan",
    description:
      "Raih 30 hari streak vote Top.gg atau 30 hari streak Daily Login.",
    category: "social",
    tier: "mythic",
    emojiKey: "ui_vote",
    emojiFallback: "🗳️",
    color: "#F43F5E",
  },
];

const achievementsPool = RAW_ACHIEVEMENTS.map((item) => {
  const tierMeta = TIERS[item.tier] || TIERS.bronze;
  const catMeta = CATEGORY_MAP[item.category] || CATEGORY_MAP.survival;
  const track = item.rewardTrack === "arcade" ? "arcade" : "standard";
  const rewards =
    TIER_REWARDS[track][item.tier] || TIER_REWARDS.standard.bronze;
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    category: item.category,
    categoryLabel: catMeta.label,
    categoryShortLabel: catMeta.shortLabel,
    tier: item.tier,
    tierLabel: tierMeta.label,
    rarity: tierMeta.rarity,
    emojiKey: item.emojiKey,
    emoji: getEmojiSafe(item.emojiKey, item.emojiFallback),
    color: item.color || tierMeta.color,
    rewards,
    rewardLabel: formatRewardLabel(rewards),
  };
});

function getById(id) {
  return achievementsPool.find((a) => a.id === id) || null;
}

function getByCategory(category) {
  return achievementsPool.filter((a) => a.category === category);
}

achievementsPool.CATEGORIES = CATEGORIES;
achievementsPool.CATEGORY_MAP = CATEGORY_MAP;
achievementsPool.TIERS = TIERS;
achievementsPool.TIER_REWARDS = TIER_REWARDS;
achievementsPool.formatRewardLabel = formatRewardLabel;
achievementsPool.getById = getById;
achievementsPool.getByCategory = getByCategory;

module.exports = achievementsPool;
