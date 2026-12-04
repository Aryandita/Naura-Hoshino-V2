"use strict";

/**
 * Helper murni untuk parsing atribut item DB (termasuk JSON terserialisasi ganda)
 * dan mengekstrak efek pemulihan vital secara konsisten di items.js & consume.js.
 */

function parseAttributesObject(raw) {
  let current = raw;
  for (let depth = 0; depth < 3 && typeof current === "string"; depth++) {
    const trimmed = current.trim();
    if (!trimmed) return {};
    try {
      current = JSON.parse(trimmed);
    } catch {
      return {};
    }
  }
  if (!current || typeof current !== "object" || Array.isArray(current)) {
    return {};
  }
  return current;
}

function toFiniteNumber(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function extractConsumableEffects(item) {
  if (!item || typeof item !== "object") {
    return { hp: 0, hunger: 0, thirst: 0, stamina: 0 };
  }
  const attrs = parseAttributesObject(item.attributes);
  const effects =
    item.effects &&
    typeof item.effects === "object" &&
    !Array.isArray(item.effects)
      ? item.effects
      : attrs.effects && typeof attrs.effects === "object"
        ? attrs.effects
        : {};

  const hp = toFiniteNumber(
    effects.hp ||
      effects.health ||
      effects.healthRestore ||
      item.hp ||
      item.health ||
      item.healthRestore ||
      attrs.hp ||
      attrs.health ||
      attrs.healthRestore,
  );
  const hunger = toFiniteNumber(
    effects.hunger ||
      effects.hungerRestore ||
      item.hunger ||
      item.hungerRestore ||
      attrs.hunger ||
      attrs.hungerRestore,
  );
  const thirst = toFiniteNumber(
    effects.thirst ||
      effects.thirstRestore ||
      item.thirst ||
      item.thirstRestore ||
      attrs.thirst ||
      attrs.thirstRestore,
  );
  const stamina = toFiniteNumber(
    effects.stamina ||
      effects.energyRestore ||
      item.stamina ||
      item.energyRestore ||
      attrs.stamina ||
      attrs.energyRestore,
  );

  return { hp, hunger, thirst, stamina };
}

function hasConsumableVitalEffects(item) {
  const eff = extractConsumableEffects(item);
  return eff.hp > 0 || eff.hunger > 0 || eff.thirst > 0 || eff.stamina > 0;
}

module.exports = {
  parseAttributesObject,
  extractConsumableEffects,
  hasConsumableVitalEffects,
};
