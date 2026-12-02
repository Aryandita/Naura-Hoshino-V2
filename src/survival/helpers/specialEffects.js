"use strict";

const UserNPC = require("../../models/UserNPC");
const cacheManager = require("../../managers/cacheManager");
const npcs = require("../data/npcs");

// Khasiat permanen barang Naura Coupon. Semua jejaknya disimpan di
// `rpg_state.perks` supaya tidak perlu kolom database baru dan tidak bisa
// ditumpuk dua kali.
const LUCK_CROWN_BONUS = 0.8; // +80% permanen
const MAX_AFFECTION = 1000;
const MARRIED_LEVEL = 4;

const PERMANENT_PERKS = {
  luck_crown: "Mahkota Keberuntungan",
  midas_gloves: "Sarung Tangan Midas",
  void_backpack: "Tas Ruang Hampa",
  star_compass: "Kompas Bintang",
  memory_album: "Album Kenangan Naura",
  phoenix_charm: "Azimat Phoenix",
};

function stateOf(survival) {
  return (survival && survival.rpg_state) || {};
}

function perksOf(survival) {
  return stateOf(survival).perks || {};
}

function hasPerk(survival, key) {
  return Boolean(perksOf(survival)[key]);
}

// Penyimpanan selalu dibatasi ke kolom yang memang diubah.
//
// Objek survival yang sama biasanya baru saja dipakai untuk membayar barang, jadi
// kolom saldonya (starFragments, coupons) sudah dimajukan di memori oleh
// currency.charge(). Menyimpan seluruh objek akan menulis ulang angka itu sebagai
// nilai absolut dan membatalkan keuntungan pemotongan atomik.
async function writeState(survival, patch, perkPatch, userId) {
  const targetUserId = userId || (survival && survival.userId);
  if (
    targetUserId &&
    typeof cacheManager.mutateUserSurvivalJson === "function"
  ) {
    const outcome = await cacheManager.mutateUserSurvivalJson(
      targetUserId,
      "rpg_state",
      (current) => {
        const base =
          current && typeof current === "object" ? current : stateOf(survival);
        const next = { ...base, ...patch };
        if (perkPatch) {
          next.perks = { ...(base.perks || {}), ...perkPatch };
        }
        return next;
      },
    );
    if (!outcome || !outcome.ok) {
      throw new Error(outcome?.reason || "write_state_failed");
    }
    if (survival && typeof survival === "object") {
      survival.rpg_state = outcome.value;
    }
    return outcome.value;
  }

  const state = { ...stateOf(survival), ...patch };
  if (perkPatch) state.perks = { ...perksOf(survival), ...perkPatch };
  if (survival && typeof survival === "object") {
    survival.rpg_state = state;
  }
  if (typeof survival?.changed === "function")
    survival.changed("rpg_state", true);
  if (typeof survival?.save === "function") {
    await survival.save({ fields: ["rpg_state"] });
    return state;
  }
  throw new Error("Persistency target missing for writeState");
}

function npcNameOf(npcId) {
  const npc = npcs[npcId];
  return npc ? npc.name : npcId;
}

// Cincin Berlian: melejitkan hubungan dengan kekasih terdekat sampai batas
// maksimal, lalu langsung menikahkan keduanya.
async function applyMaxRomance(userId, survival) {
  const bonds = await UserNPC.findAll({ where: { userId } });
  if (!bonds || bonds.length === 0) {
    return { ok: false, reason: "no_bond" };
  }

  const married = bonds.find((b) => b.relationshipLevel >= MARRIED_LEVEL);
  if (married) {
    return {
      ok: false,
      reason: "already_married",
      npcName: npcNameOf(married.npcId),
    };
  }

  // Pasangan dipilih dari ikatan dengan afeksi tertinggi.
  const target = bonds
    .slice()
    .sort((a, b) => (b.affection || 0) - (a.affection || 0))[0];

  target.affection = MAX_AFFECTION;
  target.relationshipLevel = MARRIED_LEVEL;
  target.lastInteraction = new Date();
  await target.save({
    fields: ["affection", "relationshipLevel", "lastInteraction"],
  });

  const unlocked = stateOf(survival).unlocked_cutscenes || [];
  await writeState(
    survival,
    {
      married_to: target.npcId,
      unlocked_cutscenes: unlocked.includes("wedding")
        ? unlocked
        : [...unlocked, "wedding"],
    },
    null,
    userId,
  );

  return { ok: true, npcId: target.npcId, npcName: npcNameOf(target.npcId) };
}

// Mahkota Keberuntungan: LUCK naik 80% permanen, hanya sekali seumur hidup.
async function applyLuckCrown(survival, userId) {
  if (hasPerk(survival, "luck_crown")) {
    return { ok: false, reason: "already_owned" };
  }

  const targetUserId = userId || (survival && survival.userId);
  const before = Number(survival?.luck) || 1;
  // Minimal naik 1 supaya pemain berstat rendah tetap merasakan efeknya.
  const gained = Math.max(1, Math.floor(before * LUCK_CROWN_BONUS));

  if (
    targetUserId &&
    typeof cacheManager.mutateUserSurvivalJson === "function"
  ) {
    const stateOutcome = await cacheManager.mutateUserSurvivalJson(
      targetUserId,
      "rpg_state",
      (current) => {
        const base =
          current && typeof current === "object" ? current : stateOf(survival);
        if (base.perks && base.perks.luck_crown) return null;
        return {
          ...base,
          perks: {
            ...(base.perks || {}),
            luck_crown: { gained, at: new Date().toISOString() },
          },
        };
      },
    );
    if (!stateOutcome || !stateOutcome.ok) {
      if (stateOutcome?.reason === "aborted") {
        return { ok: false, reason: "already_owned" };
      }
      throw new Error(stateOutcome?.reason || "luck_crown_state_failed");
    }
    const incOk = await cacheManager.incrementUserSurvival(
      targetUserId,
      "luck",
      gained,
    );
    if (!incOk) {
      await cacheManager
        .mutateUserSurvivalJson(targetUserId, "rpg_state", (current) => {
          if (!current || typeof current !== "object" || !current.perks)
            return current;
          const restPerks = { ...current.perks };
          delete restPerks.luck_crown;
          return { ...current, perks: restPerks };
        })
        .catch(() => {});
      throw new Error("luck_increment_failed");
    }
    if (survival && typeof survival === "object") {
      survival.luck = before + gained;
      survival.rpg_state = stateOutcome.value;
    }
    return { ok: true, before, after: before + gained, gained };
  }

  survival.luck = before + gained;
  if (typeof survival.save === "function")
    await survival.save({ fields: ["luck"] });

  await writeState(
    survival,
    {},
    { luck_crown: { gained, at: new Date().toISOString() } },
    targetUserId,
  );
  return { ok: true, before, after: survival.luck, gained };
}

async function applySimplePerk(survival, key, value, userId) {
  if (hasPerk(survival, key)) return { ok: false, reason: "already_owned" };
  const targetUserId = userId || (survival && survival.userId);
  if (
    targetUserId &&
    typeof cacheManager.mutateUserSurvivalJson === "function"
  ) {
    const outcome = await cacheManager.mutateUserSurvivalJson(
      targetUserId,
      "rpg_state",
      (current) => {
        const base =
          current && typeof current === "object" ? current : stateOf(survival);
        if (base.perks && base.perks[key]) return null;
        return {
          ...base,
          perks: {
            ...(base.perks || {}),
            [key]: value,
          },
        };
      },
    );
    if (!outcome || !outcome.ok) {
      if (outcome?.reason === "aborted") {
        return { ok: false, reason: "already_owned" };
      }
      throw new Error(outcome?.reason || "perk_state_failed");
    }
    if (survival && typeof survival === "object") {
      survival.rpg_state = outcome.value;
    }
    return { ok: true, perk: key, label: PERMANENT_PERKS[key] || key };
  }
  await writeState(survival, {}, { [key]: value }, targetUserId);
  return { ok: true, perk: key, label: PERMANENT_PERKS[key] || key };
}

// Pintu masuk tunggal yang dipakai `consume.js` maupun etalase kupon.
async function applyItemEffect(effect, { survival, userId }) {
  switch (effect) {
    case "max_romance":
      return applyMaxRomance(userId, survival);
    case "luck_crown":
      return applyLuckCrown(survival, userId);
    case "midas_gloves":
      return applySimplePerk(
        survival,
        "midas_gloves",
        { sellBonus: 0.5 },
        userId,
      );
    case "void_backpack":
      return applySimplePerk(
        survival,
        "void_backpack",
        { slotBonus: 50 },
        userId,
      );
    case "star_compass":
      return applySimplePerk(
        survival,
        "star_compass",
        { freeTravel: true },
        userId,
      );
    case "memory_album":
      return applySimplePerk(
        survival,
        "memory_album",
        { unlocked: true },
        userId,
      );
    case "phoenix_charm":
      return applySimplePerk(survival, "phoenix_charm", { charges: 1 }, userId);
    case "eternal_pet_egg":
      // Ditetaskan lewat `/survival consume` atau `/survival pet`
      return applySimplePerk(
        survival,
        "eternal_pet_egg",
        { pending: true },
        userId,
      );
    case "mythic_celestial_egg":
      return applySimplePerk(
        survival,
        "mythic_celestial_egg",
        {
          pending: true,
        },
        userId,
      );
    case "egg_leviathan":
      return applySimplePerk(
        survival,
        "egg_leviathan",
        { pending: true },
        userId,
      );
    case "egg_bahamut":
      return applySimplePerk(
        survival,
        "egg_bahamut",
        { pending: true },
        userId,
      );
    case "egg_garuda":
      return applySimplePerk(survival, "egg_garuda", { pending: true }, userId);
    case "trial_vip_1d": {
      const entitlementService = require("../../services/entitlementService");
      const expiry = await entitlementService.extendUserPremium(
        userId,
        24 * 60 * 60 * 1000,
        "vip_starter",
      );
      return {
        ok: true,
        effect: "trial_vip_1d",
        expiry,
        durationHours: 24,
        label: "Voucher VIP 1 Hari (Astral Surge)",
      };
    }
    default:
      return { ok: false, reason: "unknown_effect" };
  }
}

// Pengali harga jual dari Sarung Tangan Midas, dipakai market.js nanti.
function sellMultiplier(survival) {
  const perk = perksOf(survival).midas_gloves;
  return perk && perk.sellBonus ? 1 + perk.sellBonus : 1;
}

function hasMemoryAlbum(survival) {
  return hasPerk(survival, "memory_album");
}

module.exports = {
  LUCK_CROWN_BONUS,
  PERMANENT_PERKS,
  perksOf,
  hasPerk,
  applyItemEffect,
  applyMaxRomance,
  applyLuckCrown,
  sellMultiplier,
  hasMemoryAlbum,
};
