"use strict";

// Dagangan dan transaksi Pasar Tradisional Desa.
// Versi lama subcommand market memotong barang dari tas tetapi lupa menambah
// Naura Star Fragment ke dompet, jadi pemain menjual barangnya secara gratis.
// Seluruh transaksi sekarang lewat modul ini supaya kejadian itu tidak terulang.

const cacheManager = require("../../managers/cacheManager");
const items = require("../data/items");
const shopStock = require("../data/shopStock");
const { SHOPS } = require("../data/shopkeepers");
const { COUPON_ITEMS } = require("../data/items_coupon");
const currencyHelper = require("../engines/currency");
const { sellMultiplier } = require("./specialEffects");
const { getDifficultyConfig } = require("./difficultyHelper");
const {
  safeParseInventory,
  addOrStackItem,
} = require("../engines/inventoryHelper");

const FRAGMENT = currencyHelper.byKind(currencyHelper.FRAGMENT);

// Pasar desa hanya melayani kebutuhan sederhana. Barang mewah tetap milik kota.
const CATEGORIES = {
  consumable: { label: "Bahan Pangan & Obat", emojiKey: "apple" },
  material: { label: "Bahan Mentah & Umpan", emojiKey: "wood" },
  seed: { label: "Benih Pertanian", emojiKey: "farm_seed" },
  tools: { label: "Alat Kerja & Kendaraan", emojiKey: "tools" },
  special: { label: "Properti Sederhana", emojiKey: "property" },
};

const ALLOWED_IDS = [
  "purified_water",
  "coconut_water",
  "mineral_water",
  "apple",
  "potato",
  "wild_berry",
  "grilled_corn",
  "nasi_bungkus",
  "instant_noodles",
  "village_coffee",
  "bandaid",
  "herb_tea",
  "herbal_salve",
  "wood",
  "stone",
  "fiber",
  "worm_bait",
  "seed_wheat",
  "seed_potato",
  "seed_apple",
  "stone_hoe",
  "wooden_axe",
  "wooden_pickaxe",
  "bamboo_fishing_rod",
  "fishing_rod",
  "watering_can",
  "sickle",
];

// Penyelarasan harga pasar tradisional Nusantara (1 SC ~= Rp 1.000 kebutuhan harian).
const MARKET_PRICE_OVERRIDES = {
  purified_water: 10,
  coconut_water: 12,
  mineral_water: 10,
  apple: 12,
  potato: 10,
  wild_berry: 12,
  grilled_corn: 15,
  nasi_bungkus: 18,
  instant_noodles: 8,
  village_coffee: 10,
  bandaid: 15,
  herb_tea: 20,
  herbal_salve: 25,
  wood: 15,
  stone: 15,
  fiber: 10,
  worm_bait: 5,
  seed_wheat: 25,
  seed_potato: 45,
  seed_apple: 90,
  stone_hoe: 120,
  bamboo_fishing_rod: 140,
  wooden_axe: 150,
  wooden_pickaxe: 150,
  fishing_rod: 200,
  watering_can: 180,
  sickle: 220,
};

const EXTRA_STOCK = {
  tools: [
    {
      id: "veh_bicycle",
      name: "Sepeda Onthel / Harian (Kendaraan)",
      price: 2000,
      description:
        "Transportasi hemat bebas ongkos jalan untuk membuka travel ke kota.",
    },
  ],
  special: [
    {
      id: "prop_gudang",
      name: "Pondok Bambu / Gudang Desa (Properti)",
      price: 1500,
      description:
        "Hunian sederhana di desa yang nyaman untuk beristirahat & syarat travel.",
    },
  ],
};

function findItem(id) {
  return items.find((it) => it && it.id === id) || null;
}

// Peta harga beli terendah dari seluruh toko resmi untuk mencegah arbitrase beli->jual.
const MIN_SC_BUY_PRICE = new Map();
const KOTA_PD_BUY_PRICE = new Map();
const COUPON_VB_BUY_PRICE = new Map();

function recordMinPrice(map, id, price) {
  const value = Number(price) || 0;
  if (!id || value <= 0) return;
  if (!map.has(id) || value < map.get(id)) map.set(id, value);
}

for (const [loc, shopCfg] of Object.entries(shopStock.REGIONAL_STOCK || {})) {
  const shopMeta = SHOPS[loc] || { currency: currencyHelper.FRAGMENT };
  const isScShop = shopMeta.currency === currencyHelper.FRAGMENT;
  const isKotaPdShop =
    loc === "kota" && shopMeta.currency === currencyHelper.COIN;
  for (const list of Object.values(shopCfg || {})) {
    for (const spec of list || []) {
      if (isScShop) recordMinPrice(MIN_SC_BUY_PRICE, spec.id, spec.price);
      else if (isKotaPdShop)
        recordMinPrice(KOTA_PD_BUY_PRICE, spec.id, spec.price);
    }
  }
}
for (const [id, price] of Object.entries(MARKET_PRICE_OVERRIDES)) {
  recordMinPrice(MIN_SC_BUY_PRICE, id, price);
}
for (const list of Object.values(EXTRA_STOCK)) {
  for (const entry of list) {
    recordMinPrice(MIN_SC_BUY_PRICE, entry.id, entry.price);
  }
}
for (const couponItem of COUPON_ITEMS || []) {
  if (couponItem && couponItem.id && Number(couponItem.couponPrice) > 0) {
    recordMinPrice(COUPON_VB_BUY_PRICE, couponItem.id, couponItem.couponPrice);
  }
}

/** Harga dasar penjualan sebuah barang, sebelum berkah apa pun. */
function baseSellPrice(item) {
  if (!item) return 0;
  const rawSell =
    Number(item.sellPrice) > 0
      ? Number(item.sellPrice)
      : Number(item.price) > 0
        ? Math.floor(Number(item.price) * 0.5)
        : 0;
  if (rawSell <= 0) return 0;

  if (MIN_SC_BUY_PRICE.has(item.id)) {
    const minBuy = MIN_SC_BUY_PRICE.get(item.id);
    // Pastikan bahkan dengan bonus Sarung Tangan Midas (1.5x), harga jual < harga beli.
    const maxSafeBase = Math.max(
      1,
      Math.min(Math.floor(minBuy * 0.55), Math.floor((minBuy - 1) / 1.5)),
    );
    return Math.min(rawSell, maxSafeBase);
  }

  if (COUPON_VB_BUY_PRICE.has(item.id)) {
    const vbPrice = COUPON_VB_BUY_PRICE.get(item.id);
    return Math.min(rawSell, Math.max(50, Math.floor(vbPrice * 250)));
  }

  if (KOTA_PD_BUY_PRICE.has(item.id)) {
    const pdPrice = KOTA_PD_BUY_PRICE.get(item.id);
    return Math.min(rawSell, Math.max(25, Math.floor(pdPrice * 3)));
  }

  return rawSell;
}

/** Dagangan yang dijual pasar untuk satu kategori. */
function poolFor(category, diffConfig = {}) {
  const isTools = category === "tools";
  const base = items
    .filter(
      (it) =>
        it &&
        (it.category === category || (isTools && it.category === "tool")) &&
        ALLOWED_IDS.includes(it.id) &&
        Number(it.price) > 0,
    )
    .map((it) =>
      Object.prototype.hasOwnProperty.call(MARKET_PRICE_OVERRIDES, it.id)
        ? { ...it, category, price: MARKET_PRICE_OVERRIDES[it.id] }
        : { ...it, category },
    );
  const pool = base.concat(EXTRA_STOCK[category] || []);

  return pool
    .map((it) => {
      let price = Number(it.price) || 0;
      if (diffConfig.extreme) price = Math.floor(price * 1.5);
      return { ...it, finalPrice: price };
    })
    .slice(0, 25);
}

/**
 * Barang di tas yang bisa dijual, sudah digabung per id dan sudah menghitung
 * berkah Sarung Tangan Midas.
 */
function sellableFrom(inventory, survival) {
  const multiplier = sellMultiplier(survival);
  const grouped = {};

  safeParseInventory(inventory).forEach((entry) => {
    if (!entry || !entry.id) return;
    grouped[entry.id] = (grouped[entry.id] || 0) + (Number(entry.amount) || 1);
  });

  return Object.entries(grouped)
    .map(([id, amount]) => {
      const item = findItem(id);
      const unitPrice = Math.floor(baseSellPrice(item) * multiplier);
      if (!item || unitPrice <= 0) return null;
      return {
        ...item,
        id,
        name: item.name,
        amount,
        unitPrice,
        multiplier,
      };
    })
    .filter(Boolean);
}

function encode(itemId, value, amount) {
  return `${itemId}|${value}|${amount || 0}`;
}

function decode(value) {
  const [itemId, valueStr, amountStr] = String(value || "").split("|");
  return {
    itemId,
    value: parseInt(valueStr, 10),
    amount: parseInt(amountStr, 10) || 0,
  };
}

/** Jual barang dari tas. Uangnya benar-benar masuk ke dompet kali ini. */
async function sell(userId, itemId, sellAllOrQty) {
  const profile = await cacheManager.getUserProfile(userId);
  const survival = await cacheManager.getUserSurvival(userId);
  if (!profile || !survival) return { ok: false, reason: "no_profile" };

  const item = findItem(itemId);
  if (!item) return { ok: false, reason: "unknown_item" };

  const multiplier = sellMultiplier(survival);
  const unitPrice = Math.floor(baseSellPrice(item) * multiplier);
  if (unitPrice <= 0) return { ok: false, reason: "worthless" };

  let qty = 0;
  let earned = 0;
  let left = 0;
  let notOwned = false;

  const mutation = await cacheManager.mutateUserProfileJson(
    userId,
    "inventory",
    (curInv) => {
      const inventory = safeParseInventory(curInv);
      const kept = [];
      let owned = 0;

      inventory.forEach((entry) => {
        if (entry && entry.id === itemId) owned += Number(entry.amount) || 1;
        else kept.push(entry);
      });

      if (owned <= 0) {
        notOwned = true;
        return inventory;
      }

      if (typeof sellAllOrQty === "number" && Number.isFinite(sellAllOrQty)) {
        qty = Math.max(1, Math.min(owned, Math.floor(sellAllOrQty)));
      } else {
        qty = sellAllOrQty ? owned : 1;
      }
      earned = unitPrice * qty;
      left = owned - qty;

      return left > 0
        ? addOrStackItem(kept, { id: itemId, name: item.name, amount: left })
        : kept;
    },
  );

  if (!mutation || !mutation.ok)
    return { ok: false, reason: "inventory_unconfirmed" };
  if (notOwned) return { ok: false, reason: "not_owned" };

  const balance = await currencyHelper.reward(
    FRAGMENT,
    { survival, profile },
    earned,
  );

  return {
    ok: true,
    itemName: item.name,
    qty,
    unitPrice,
    earned,
    left,
    balance,
    multiplier,
  };
}

/** Beli barang dari pasar, termasuk gudang tua dan sepeda. */
async function buy(userId, itemId, price, quantity = 1) {
  const profile = await cacheManager.getUserProfile(userId);
  const survival = await cacheManager.getUserSurvival(userId);
  if (!profile || !survival) return { ok: false, reason: "no_profile" };

  const difficulty = getDifficultyConfig(
    survival.rpg_state?.difficulty || "Normal",
  );
  const matches = Object.keys(CATEGORIES)
    .flatMap((category) => poolFor(category, difficulty))
    .filter((entry) => entry.id === itemId);
  if (matches.length !== 1) return { ok: false, reason: "invalid_item" };
  const catalogPrice = matches[0].finalPrice;
  if (
    !Number.isSafeInteger(catalogPrice) ||
    catalogPrice < 1 ||
    !Number.isSafeInteger(price) ||
    price !== catalogPrice
  ) {
    return { ok: false, reason: "price_changed" };
  }
  const nonBulk = itemId === "prop_gudang" || itemId === "veh_bicycle";
  const qty = nonBulk
    ? 1
    : Math.max(1, Math.min(99, Math.floor(Number(quantity) || 1)));
  const totalPrice = catalogPrice * qty;
  if (!Number.isSafeInteger(totalPrice) || totalPrice <= 0) {
    return { ok: false, reason: "price_changed" };
  }
  const holders = { survival, profile };
  const balanceBefore = currencyHelper.balanceOf(FRAGMENT, holders);
  if (balanceBefore < totalPrice) {
    return {
      ok: false,
      reason: "insufficient",
      shortage: totalPrice - balanceBefore,
      quantity: qty,
    };
  }

  const balance = await currencyHelper.charge(FRAGMENT, holders, totalPrice);
  if (balance === null)
    return {
      ok: false,
      reason: "insufficient",
      shortage: Math.max(0, totalPrice - balanceBefore),
      quantity: qty,
    };

  if (itemId === "prop_gudang") {
    await cacheManager.updateUserSurvival(userId, { propertyId: "gudang" });
    return {
      ok: true,
      itemName: "Pondok Bambu / Gudang Desa",
      unitPrice: catalogPrice,
      price: totalPrice,
      quantity: 1,
      balance,
    };
  }

  if (itemId === "veh_bicycle") {
    await cacheManager.updateUserSurvival(userId, { vehicle: "bicycle" });
    return {
      ok: true,
      itemName: "Sepeda Onthel / Harian",
      unitPrice: catalogPrice,
      price: totalPrice,
      quantity: 1,
      balance,
    };
  }

  const item = findItem(itemId);
  const itemName = item ? item.name : itemId;
  await cacheManager.mutateUserProfileJson(userId, "inventory", (curInv) =>
    addOrStackItem(safeParseInventory(curInv), {
      id: itemId,
      name: itemName,
      amount: qty,
    }),
  );

  return {
    ok: true,
    itemName,
    unitPrice: catalogPrice,
    price: totalPrice,
    quantity: qty,
    balance,
  };
}

module.exports = {
  CATEGORIES,
  ALLOWED_IDS,
  EXTRA_STOCK,
  findItem,
  baseSellPrice,
  poolFor,
  sellableFrom,
  encode,
  decode,
  sell,
  buy,
};
