"use strict";

// Tiga aksi tempa yang dipakai subcommand craft. Semuanya memvalidasi ulang
// bahan tepat sebelum memotongnya, jadi tombol yang ditekan dua kali tidak bisa
// menghasilkan barang gratis.

const { logger } = require("../../managers/logger");
const cacheManager = require("../../managers/cacheManager");
const {
  safeParseInventory,
  parseInventoryStrict,
} = require("../engines/inventoryHelper");
const currency = require("../engines/currency");
const { getSmeltRecipe, getUpgradePlan } = require("../data/craftingRecipes");
const { getBlueprint } = require("../data/craftBlueprints");
const helpers = require("./craftHelpers");
const { advanceTime } = require("./survivalTime");

const STAMINA_ASSEMBLE = 10;
const STAMINA_SMELT = 8;
const STAMINA_UPGRADE = 15;

const HOURS_ASSEMBLE = 1;
const HOURS_SMELT = 2;
const HOURS_UPGRADE = 3;

// Stamina dipotong lewat debit bersyarat. Bila saldo stamina berubah
// bersamaan dan debit gagal, crafting ditolak sebelum bahan atau uang
// tersentuh sama sekali.
async function spendStamina(userId, survival, cost) {
  const debit = await cacheManager.debitUserSurvival(userId, "stamina", cost);
  if (!debit || !debit.ok) return false;
  survival.stamina = Math.max(0, (Number(survival.stamina) || 0) - cost);
  return true;
}

async function refundStamina(userId, survival, cost) {
  await cacheManager.incrementUserSurvival(userId, { stamina: cost });
  survival.stamina = (Number(survival.stamina) || 0) + cost;
}

// Refund biaya tempa memakai increment sesuai field mata uang resep.
// currency.reward mengembalikan saldo berikut buff klan, jadi increment
// langsung dipakai agar nominal refund selalu persis sebesar charge.
async function refundFee(userId, holders, kind, fee) {
  const amount = Math.max(0, Math.floor(Number(fee) || 0));
  if (amount <= 0) return;
  const meta = currency.CURRENCIES[kind];
  if (!meta) return;
  if (meta.owner === "profile") {
    await cacheManager.incrementUserProfile(userId, {
      [meta.field]: amount,
    });
    if (holders && holders.profile) {
      holders.profile[meta.field] =
        (Number(holders.profile[meta.field]) || 0) + amount;
    }
  } else {
    await cacheManager.incrementUserSurvival(userId, {
      [meta.field]: amount,
    });
    if (holders && holders.survival) {
      holders.survival[meta.field] =
        (Number(holders.survival[meta.field]) || 0) + amount;
    }
  }
}

// Mutasi inventory bekerja pada draft terkini dari baris terkunci.
// Bahan divalidasi ulang di dalam mutator; bahan kurang membatalkan
// mutasi tanpa menulis apa pun, lalu pemanggil mengembalikan kompensasi.
async function mutateCraftInventory(userId, applyToDraft) {
  let outcomeReason = null;
  const result = await cacheManager.mutateUserProfileJson(
    userId,
    "inventory",
    (raw) => {
      const parsed = parseInventoryStrict(raw);
      if (!parsed.ok) {
        outcomeReason = "corrupt_json";
        return null;
      }
      const draft = parsed.inventory;
      const applied = applyToDraft(draft);
      if (!applied) return null;
      return draft;
    },
  );
  if (result && result.ok) return { ok: true, inventory: result.value };
  if (outcomeReason === "corrupt_json")
    return { ok: false, reason: "corrupt_json" };
  if (result && result.reason === "corrupt_json")
    return { ok: false, reason: "corrupt_json" };
  if (result && result.reason === "aborted")
    return { ok: false, reason: "materials" };
  return { ok: false, reason: (result && result.reason) || "error" };
}

async function compensateCraftFailure(userId, holders, kind, fee) {
  try {
    if (fee > 0) await refundFee(userId, holders, kind, fee);
  } catch (err) {
    logger.error(
      "[craftActions] Refund biaya tempa gagal: " + (err?.message || err),
    );
  }
}

async function bumpQuest(userId) {
  try {
    const { incrementQuestProgress } = require("../engines/questGenerator");
    await incrementQuestProgress(userId, "craft");
  } catch (err) {
    // Intentional: Misi harian bersifat pelengkap; kegagalannya tidak boleh membatalkan tempa.
  }
}

// Merakit barang dasar. Tidak ada biaya uang, hanya bahan, stamina, dan waktu.
async function assemble({ userId, survival, profile, blueprintId }) {
  const blueprint = getBlueprint(blueprintId);
  if (!blueprint) return { ok: false, reason: "unknown" };

  const inventory = safeParseInventory(profile.inventory);
  const check = helpers.checkMaterials(inventory, blueprint.req);
  if (!check.ok) return { ok: false, reason: "materials", check };

  const staminaOk = await spendStamina(userId, survival, STAMINA_ASSEMBLE);
  if (!staminaOk) return { ok: false, reason: "stamina" };

  const amount = blueprint.amount || 1;
  const mutated = await mutateCraftInventory(userId, (draft) => {
    if (!helpers.takeAll(draft, blueprint.req)) return false;
    helpers.addItem(draft, blueprint.id, amount);
    return true;
  });
  if (!mutated.ok) {
    await refundStamina(userId, survival, STAMINA_ASSEMBLE);
    if (mutated.reason === "corrupt_json")
      return { ok: false, reason: "corrupt_json" };
    return { ok: false, reason: "materials", check };
  }
  profile.inventory = mutated.inventory;

  await advanceTime(userId, HOURS_ASSEMBLE);
  await bumpQuest(userId);

  try {
    const seasonEngine = require("../../services/seasonEngine");
    await seasonEngine.addSeasonXp(userId, 15);
  } catch (err) {
    // Intentional: Lingkungan atau modul opsional dilewati
  }

  return { ok: true, itemId: blueprint.id, name: blueprint.name, amount };
}

// Peleburan di tungku Bagas. Upah tempa dibayar sesuai mata uang resepnya
// (Naura Star Fragment, karena tungkunya berada di desa).
async function smelt({ userId, survival, profile, outputId }) {
  const recipe = getSmeltRecipe(outputId);
  if (!recipe) return { ok: false, reason: "unknown" };

  const currentLevel = survival.survival_level || survival.level || 1;
  if (recipe.reqLevel && currentLevel < recipe.reqLevel) {
    return {
      ok: false,
      reason: "level",
      needLevel: recipe.reqLevel,
      currentLevel,
    };
  }

  if (recipe.reqStat) {
    const userStatVal = survival[recipe.reqStat.stat] || 0;
    if (userStatVal < recipe.reqStat.value) {
      return {
        ok: false,
        reason: "stat",
        stat: recipe.reqStat.stat,
        needValue: recipe.reqStat.value,
        currentValue: userStatVal,
      };
    }
  }

  const inventory = safeParseInventory(profile.inventory);
  const check = helpers.checkMaterials(inventory, recipe.input);
  if (!check.ok) return { ok: false, reason: "materials", check };

  const holders = { survival, profile };
  if (!currency.canAfford(recipe.currency, holders, recipe.fee)) {
    return {
      ok: false,
      reason: "money",
      need: recipe.fee,
      kind: recipe.currency,
      balance: currency.balanceOf(recipe.currency, holders),
    };
  }

  const staminaOk = await spendStamina(userId, survival, STAMINA_SMELT);
  if (!staminaOk) return { ok: false, reason: "stamina" };

  const balance = await currency.charge(recipe.currency, holders, recipe.fee);
  if (balance === null) {
    await refundStamina(userId, survival, STAMINA_SMELT);
    return {
      ok: false,
      reason: "money",
      need: recipe.fee,
      kind: recipe.currency,
      balance: 0,
    };
  }

  const mutated = await mutateCraftInventory(userId, (draft) => {
    if (!helpers.takeAll(draft, recipe.input)) return false;
    helpers.addItem(draft, recipe.output.id, recipe.output.amount);
    return true;
  });
  if (!mutated.ok) {
    await compensateCraftFailure(userId, holders, recipe.currency, recipe.fee);
    await refundStamina(userId, survival, STAMINA_SMELT);
    if (mutated.reason === "corrupt_json")
      return { ok: false, reason: "corrupt_json" };
    return { ok: false, reason: "materials", check };
  }
  profile.inventory = mutated.inventory;

  await advanceTime(userId, HOURS_SMELT);
  await bumpQuest(userId);

  try {
    const seasonEngine = require("../../services/seasonEngine");
    await seasonEngine.addSeasonXp(userId, 20);
  } catch (err) {
    // Intentional: Lingkungan atau modul opsional dilewati
  }

  return {
    ok: true,
    itemId: recipe.output.id,
    name: helpers.nameOf(recipe.output.id),
    amount: recipe.output.amount,
    fee: recipe.fee,
    kind: recipe.currency,
    balance,
  };
}

// Naik level alat: alat lama ikut terpakai, bahan inti sesuai jenis bahannya,
// ditambah bahan sekunder dan biaya tempa.
async function upgrade({ userId, survival, profile, fromId }) {
  const plan = getUpgradePlan(fromId);
  if (!plan) return { ok: false, reason: "unknown" };

  const inventory = safeParseInventory(profile.inventory);
  if (helpers.countItem(inventory, fromId) < 1)
    return { ok: false, reason: "no_tool" };

  const check = helpers.checkMaterials(inventory, plan.materials);
  if (!check.ok) return { ok: false, reason: "materials", check };

  const holders = { survival, profile };
  if (!currency.canAfford(plan.currency, holders, plan.cost)) {
    return {
      ok: false,
      reason: "money",
      need: plan.cost,
      kind: plan.currency,
      balance: currency.balanceOf(plan.currency, holders),
    };
  }

  const staminaOk = await spendStamina(userId, survival, STAMINA_UPGRADE);
  if (!staminaOk) return { ok: false, reason: "stamina" };

  const balance = await currency.charge(plan.currency, holders, plan.cost);
  if (balance === null) {
    await refundStamina(userId, survival, STAMINA_UPGRADE);
    return {
      ok: false,
      reason: "money",
      need: plan.cost,
      kind: plan.currency,
      balance: 0,
    };
  }

  const mutated = await mutateCraftInventory(userId, (draft) => {
    if (!helpers.takeAll(draft, plan.materials)) return false;
    if (!helpers.takeItem(draft, fromId, 1)) return false;
    helpers.addItem(draft, plan.to, 1);
    return true;
  });
  if (!mutated.ok) {
    await compensateCraftFailure(userId, holders, plan.currency, plan.cost);
    await refundStamina(userId, survival, STAMINA_UPGRADE);
    if (mutated.reason === "corrupt_json")
      return { ok: false, reason: "corrupt_json" };
    return { ok: false, reason: "materials", check };
  }
  profile.inventory = mutated.inventory;

  await advanceTime(userId, HOURS_UPGRADE);
  await bumpQuest(userId);

  try {
    const seasonEngine = require("../../services/seasonEngine");
    await seasonEngine.addSeasonXp(userId, 30);
  } catch (err) {
    // Intentional: Lingkungan atau modul opsional dilewati
  }

  return {
    ok: true,
    itemId: plan.to,
    fromName: helpers.nameOf(plan.from),
    name: helpers.nameOf(plan.to),
    amount: 1,
    cost: plan.cost,
    kind: plan.currency,
    balance,
  };
}

/**
 * Generate AI crafting suggestions based on inventory (from pending_plugin/smartCraftingAdvisor)
 * @param {object} playerInventory - Current inventory items
 * @param {number} playerLevel - Player level
 * @returns {{ suggestions: Array, explanation: string, promptPrepared: string, readyForAiActivation: boolean }}
 */
function generateCraftSuggestions(playerInventory = [], playerLevel = 1) {
  try {
    const availableMaterials = new Set();
    for (const item of playerInventory) {
      if (item && item.type === "material") {
        availableMaterials.add(item.id || item.name);
      }
    }

    let promptTemplate = `Berikan saran crafting untuk pemain RPG:\n`;
    promptTemplate += `Level: ${playerLevel}. Material: ${[...availableMaterials].join(", ") || "tidak ada"}.\n`;
    promptTemplate += `Sarankan 3 resep optimal dalam format JSON: [{ name, materials{}, rarity, benefit }].`;

    const basicRecipes = [
      {
        name: "Health Potion",
        materials: ["herb_common"],
        rarity: "common",
        benefit: "Restore 50 HP",
      },
      {
        name: "Iron Sword",
        materials: ["ore_iron", "wood_log"],
        rarity: "uncommon",
        benefit: "+15 ATK",
      },
      {
        name: "Leather Armor",
        materials: ["leather_hide"],
        rarity: "common",
        benefit: "+10 DEF",
      },
    ];

    const feasible = basicRecipes.filter((r) =>
      r.materials.every((m) => availableMaterials.has(m)),
    );

    return {
      suggestions: feasible.length > 0 ? feasible : basicRecipes.slice(0, 1),
      explanation:
        feasible.length > 0
          ? `Berdasarkan material Anda, saya sarankan ${feasible[0].name} sebagai prioritas.`
          : "Material Anda belum cukup. Kumpulkan bahan terlebih dahulu.",
      promptPrepared: promptTemplate,
      readyForAiActivation: true,
    };
  } catch (error) {
    return {
      suggestions: [],
      explanation: "Tidak dapat memberikan saran saat ini.",
      promptPrepared: "",
      readyForAiActivation: false,
    };
  }
}

module.exports = {
  STAMINA_ASSEMBLE,
  STAMINA_SMELT,
  STAMINA_UPGRADE,
  assemble,
  smelt,
  upgrade,
  generateCraftSuggestions,
};
