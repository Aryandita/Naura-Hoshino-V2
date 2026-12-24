"use strict";

const itemsHelper = require("./items");

const RARITY_ALIASES = {
  Biasa: ["Biasa", "Common"],
  Langka: ["Langka", "Uncommon", "Rare", "Tidak Biasa", "Berharga"],
  Epic: ["Epic", "Epik", "Sangat Langka"],
  Legendary: ["Legendary", "Legendaris", "Luar Biasa"],
  Mythic: ["Mythic", "Mitos", "Mistis"],
};

const BANNERS = {
  gold: {
    id: "gold",
    name: "Gold Mystic Crate",
    description:
      "Peti perlengkapan alam & desa berkelas. Memerlukan Sukamaju Koin (SC).",
    currency: "fragment",
    cost: 450,
    pityMax: 40,
    maxBatch: 10,
    rates: [
      { rarity: "Biasa", chance: 20 },
      { rarity: "Langka", chance: 45 },
      { rarity: "Epic", chance: 30 },
      { rarity: "Legendary", chance: 5 },
    ],
  },
  standard: {
    id: "standard",
    name: "Silver Supply Drop",
    description:
      "Peti perbekalan modern Kota Pratama. Memerlukan Pratama Dollar (PD).",
    currency: "coin",
    cost: 1500,
    pityMax: 40,
    maxBatch: 10,
    rates: [
      { rarity: "Biasa", chance: 50 },
      { rarity: "Langka", chance: 35 },
      { rarity: "Epic", chance: 13 },
      { rarity: "Legendary", chance: 2 },
    ],
  },
  premium: {
    id: "premium",
    name: "Diamond Mythic Crate",
    description:
      "Peti harta magis Akademi Draken. Memerlukan Voucher Beasiswa (VB).",
    currency: "coupon",
    cost: 5,
    pityMax: 25,
    maxBatch: 10,
    rates: [
      { rarity: "Epic", chance: 60 },
      { rarity: "Legendary", chance: 35 },
      { rarity: "Mythic", chance: 5 },
    ],
  },
  adisha: {
    id: "adisha",
    name: "Mahkota Berlian Adisha",
    description:
      "Peti relik tertinggi dari jantung Benua Adisha. Memerlukan Berlian Adisha (BA) dengan peluang Mythic sangat tinggi.",
    currency: "diamond",
    cost: 1,
    pityMax: 5,
    maxBatch: 5,
    rates: [
      { rarity: "Legendary", chance: 65 },
      { rarity: "Mythic", chance: 35 },
    ],
  },
};

function itemsForRarity(allItems, rarityKey) {
  const aliases = new Set(RARITY_ALIASES[rarityKey] || [rarityKey]);
  const matched = allItems.filter((item) => item && aliases.has(item.rarity));
  if (matched.length > 0) return matched;
  return allItems.filter((item) => item && item.id);
}

// Ambil item pool berdasarkan banner dan kelangkaan (mendukung alias ID/EN).
async function getBannerPool(bannerId) {
  const allItems = Array.isArray(itemsHelper) ? itemsHelper : [];
  const banner = BANNERS[bannerId];
  if (!banner) return null;

  const pool = {};
  for (const rate of banner.rates) {
    pool[rate.rarity] = itemsForRarity(allItems, rate.rarity);
  }
  return { banner, pool };
}

module.exports = {
  BANNERS,
  RARITY_ALIASES,
  getBannerPool,
};
