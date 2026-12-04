"use strict";
const { logger } = require("../../managers/logger");

const GameItem = require("../../models/GameItem");
const staticItems = require("./items_static");
const woodenTools = require("./items_wooden");
const extraItems = require("./items_extra");
const refinedItems = require("./items_refined");
const { COUPON_ITEMS } = require("./items_coupon");
const { DUNGEON_ITEMS } = require("./items_dungeon");
const { BALANCED_ITEMS_CATALOG, CATALOG_BY_ID } = require("./items_catalog");

const {
  parseAttributesObject,
  extractConsumableEffects,
} = require("../helpers/itemEffects");

// Item warisan dan khusus yang harus tetap dapat dicari di inventaris pemain lama.
const LEGACY_ITEMS = [
  ...woodenTools,
  ...extraItems,
  ...refinedItems,
  ...COUPON_ITEMS,
  ...DUNGEON_ITEMS,
  ...staticItems,
];

const LEGACY_BY_ID = new Map(
  LEGACY_ITEMS.filter((item) => item && item.id).map((item) => [item.id, item]),
);

function flatten(row) {
  const data = row.toJSON();
  const attrs = parseAttributesObject(data.attributes);
  const catalogItem = CATALOG_BY_ID.get(data.id);
  const fallbackItem = catalogItem || LEGACY_BY_ID.get(data.id);
  const fallbackAttrs = parseAttributesObject(fallbackItem?.attributes);

  const dbEff = extractConsumableEffects({ ...attrs });
  const localEff = extractConsumableEffects(fallbackItem);
  const hasDbEff =
    dbEff.hp !== 0 ||
    dbEff.hunger !== 0 ||
    dbEff.thirst !== 0 ||
    dbEff.stamina !== 0;
  const resolvedEffects = hasDbEff
    ? {
        ...(fallbackItem?.effects || {}),
        ...(attrs.effects && typeof attrs.effects === "object"
          ? attrs.effects
          : {}),
        ...(dbEff.hp ? { hp: dbEff.hp } : {}),
        ...(dbEff.hunger ? { hunger: dbEff.hunger } : {}),
        ...(dbEff.thirst ? { thirst: dbEff.thirst } : {}),
        ...(dbEff.stamina ? { stamina: dbEff.stamina } : {}),
      }
    : fallbackItem?.effects ||
      (localEff.hp || localEff.hunger || localEff.thirst || localEff.stamina
        ? {
            ...(localEff.hp ? { hp: localEff.hp } : {}),
            ...(localEff.hunger ? { hunger: localEff.hunger } : {}),
            ...(localEff.thirst ? { thirst: localEff.thirst } : {}),
            ...(localEff.stamina ? { stamina: localEff.stamina } : {}),
          }
        : undefined);

  return {
    ...fallbackAttrs,
    ...attrs,
    id: data.id,
    name: data.name,
    description: data.description,
    price: data.price,
    sellPrice: data.sellPrice,
    category: data.category,
    rarity: data.rarity,
    tier: attrs.tier || (fallbackItem ? fallbackItem.tier : 1),
    tierColor:
      attrs.tierColor || (fallbackItem ? fallbackItem.tierColor : "#9CA3AF"),
    image:
      attrs.image ||
      (fallbackItem ? fallbackItem.image : `/items/${data.id}.svg`),
    emoji:
      attrs.emoji ||
      (fallbackItem && fallbackItem.emoji !== "📦"
        ? fallbackItem.emoji
        : null) ||
      "📦",
    ...(resolvedEffects ? { effects: resolvedEffects } : {}),
    ...(attrs.effect || fallbackItem?.effect
      ? { effect: attrs.effect || fallbackItem.effect }
      : {}),
  };
}

async function fetchFromDatabase() {
  try {
    const rows = await GameItem.findAll();
    if (rows && rows.length > 0) return rows.map(flatten);
  } catch (err) {
    logger.error(
      "[items:fetchFromDatabase] Operasi database gagal: " +
        (err?.message || err),
      err,
    );
  }
  return null;
}

// Data database selalu menang kalau ID-nya sama, lalu lengkapi dengan item katalog dan warisan.
function withRequiredItems(list) {
  const merged = [...list];
  const seenIds = new Set(merged.map((item) => item && item.id));

  // 1. Pastikan seluruh 150 item resmi ada
  for (const item of BALANCED_ITEMS_CATALOG) {
    if (!seenIds.has(item.id)) {
      merged.push(item);
      seenIds.add(item.id);
    }
  }

  // 2. Pastikan item warisan/kupon/dungeon tetap aman bagi pemain lama
  for (const item of LEGACY_ITEMS) {
    if (item && !seenIds.has(item.id)) {
      const enrichedItem = {
        ...item,
        tier: item.tier || 1,
        tierColor: item.tierColor || "#9CA3AF",
        image: item.image || `/items/${item.id}.svg`,
        emoji: item.emoji || "📦",
      };
      merged.push(enrichedItem);
      seenIds.add(item.id);
    }
  }

  return merged;
}

// Array ini diekspor apa adanya dengan 150 item seimbang sebagai fondasi utama.
const itemsArray = withRequiredItems(BALANCED_ITEMS_CATALOG);

fetchFromDatabase().then((dbItems) => {
  if (!dbItems) return;
  const next = withRequiredItems(dbItems);
  itemsArray.length = 0;
  itemsArray.push(...next);
});

module.exports = itemsArray;
