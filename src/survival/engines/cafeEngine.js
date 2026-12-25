"use strict";

const { Op } = require("sequelize");
const UserCafe = require("../../models/UserCafe");
const {
  CAFE_BRANCHES,
  CAFE_RECIPES,
  CAFE_THEMES,
  resolveCafeTheme,
  resolveCafeBranch,
  getEffectiveBranchId,
  getRecipePrice,
  checkRecipeAccess,
  getDailyCraving,
  getRecipeById,
} = require("../data/cafeRecipes");
const cacheManager = require("../../managers/cacheManager");
const inventoryHelper = require("../engines/inventoryHelper");
const currencyHelper = require("./currency");
const { executeAtomicPayment } = require("../../utils/transactionHelper");
const { applyCafeBuffAtomic } = require("../helpers/cafeBuffHelper");
const { logger } = require("../../managers/logger");

const MAX_IDLE_HOURS = 12;
const DAILY_VB_TARGET = 3;

function utcDateKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function hasShowcaseStock(activeDishes) {
  return Object.values(activeDishes || {}).some((count) => Number(count) > 0);
}

/**
 * Hitung pendapatan pasif kedai sesuai cabang operasional aktif.
 * - Desa Sukamaju (SC): 100% etalase aktif / 25% istirahat, maks 12 jam.
 * - Kota Pratama (PD): Wajib etalase aktif (0 PD/jam jika kosong), 8-25 PD/jam, maks 12 jam.
 */
function computeIdleGain(cafe, nowMs = Date.now()) {
  const branch = getEffectiveBranchId(cafe);
  const currency = branch === "kota_pratama" ? "PD" : "SC";
  const lastTime = new Date(cafe.lastCollectedAt || nowMs).getTime();
  const hoursPassed = Math.min(
    MAX_IDLE_HOURS,
    Math.max(0, (nowMs - lastTime) / (1000 * 60 * 60)),
  );
  const activeRate = hasShowcaseStock(cafe.activeDishes);
  const level = Math.max(1, Number(cafe.level) || 1);
  const rep = Math.max(0, Number(cafe.reputation) || 0);

  let effectiveHourly = 0;
  if (branch === "kota_pratama") {
    const baseHourlyPd = Math.max(
      8,
      Math.min(25, 6 + level * 2 + Math.floor(rep / 80)),
    );
    effectiveHourly = activeRate ? baseHourlyPd : 0;
  } else {
    const baseHourlySc = level * 35 + Math.floor(rep * 0.5);
    effectiveHourly = activeRate
      ? baseHourlySc
      : Math.floor(baseHourlySc * 0.25);
  }

  if (hoursPassed < 0.1) {
    return {
      hoursPassed,
      added: 0,
      activeRate,
      hourlyRate: effectiveHourly,
      currency,
      branch,
    };
  }

  return {
    hoursPassed,
    added: Math.floor(hoursPassed * effectiveHourly),
    activeRate,
    hourlyRate: effectiveHourly,
    currency,
    branch,
  };
}

function serializeCafe(cafe) {
  const raw = typeof cafe.toJSON === "function" ? cafe.toJSON() : { ...cafe };
  const branch = getEffectiveBranchId(raw);
  const idle = computeIdleGain(raw);
  return {
    ...raw,
    branch,
    pratamaUnlocked: Boolean(raw.pratamaUnlocked),
    uncollectedRevenue: Number(raw.uncollectedRevenue || 0),
    uncollectedPd: Number(raw.uncollectedPd || 0),
    branchInfo: resolveCafeBranch(branch),
    themeInfo: resolveCafeTheme(raw.theme),
    showcaseActive: hasShowcaseStock(raw.activeDishes),
    hourlyRate: idle.hourlyRate,
    activeCurrency: idle.currency,
  };
}

class CafeEngine {
  /**
   * Buka atau ambil status kedai pemain.
   */
  static async openOrGetCafe(userId, username = "Petualang") {
    const [cafe, created] = await UserCafe.findOrCreate({
      where: { userId },
      defaults: {
        userId,
        cafeName: `Kedai ${username}`,
        level: 1,
        reputation: 0,
        unlockedRecipes: ["kopi_gula_aren", "soto_mie_pratama"],
        activeDishes: {},
        theme: "KEDAI_SUKAMAJU",
        branch: "desa_sukamaju",
        pratamaUnlocked: false,
        customersServed: 0,
        uncollectedRevenue: 0,
        uncollectedPd: 0,
        lastCollectedAt: new Date(),
      },
    });

    const idle = computeIdleGain(cafe);
    if (idle.added > 0) {
      if (idle.branch === "kota_pratama") {
        cafe.uncollectedPd = Number(cafe.uncollectedPd || 0) + idle.added;
        cafe.lastCollectedAt = new Date();
        await cafe.save({ fields: ["uncollectedPd", "lastCollectedAt"] });
      } else {
        cafe.uncollectedRevenue =
          Number(cafe.uncollectedRevenue || 0) + idle.added;
        cafe.lastCollectedAt = new Date();
        await cafe.save({ fields: ["uncollectedRevenue", "lastCollectedAt"] });
      }
    }

    if (created) {
      logger.info(
        `[CafeEngine] Kedai baru dibuka untuk ${userId} (${cafe.cafeName})`,
      );
    }

    return serializeCafe(cafe);
  }

  /**
   * Daftar kedai pemain lain yang etalasenya sedang buka (untuk loop sosial P2P).
   */
  static async listOpenCafes(excludeUserId, limit = 24) {
    const where = excludeUserId ? { userId: { [Op.ne]: excludeUserId } } : {};
    const rows = await UserCafe.findAll({
      where,
      order: [
        ["reputation", "DESC"],
        ["updatedAt", "DESC"],
      ],
      limit: Math.max(limit * 2, 30),
    });

    return rows
      .map((row) => serializeCafe(row))
      .filter((cafe) => cafe.showcaseActive)
      .slice(0, limit)
      .map((cafe) => ({
        ...cafe,
        dishCount: Object.values(cafe.activeDishes || {}).reduce(
          (sum, val) => sum + Math.max(0, Number(val) || 0),
          0,
        ),
        menuKinds: Object.entries(cafe.activeDishes || {}).filter(
          ([, val]) => Number(val) > 0,
        ).length,
      }));
  }

  /**
   * Ganti tema interior kedai berdasarkan level yang sudah tercapai.
   */
  static async setCafeTheme(userId, themeId) {
    const theme = CAFE_THEMES[String(themeId || "").toUpperCase()];
    if (!theme) return { success: false, reason: "INVALID_THEME" };

    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };

    if ((cafe.level || 1) < theme.requiredLevel) {
      return {
        success: false,
        reason: "THEME_LOCKED",
        requiredLevel: theme.requiredLevel,
      };
    }

    cafe.theme = theme.id;
    await cafe.save({ fields: ["theme"] });
    return { success: true, theme };
  }

  /**
   * Buka lisensi cabang Kota Pratama (Lv >= 3, REP >= 100, 3.000 SC + 250 PD).
   * Otomatis mencairkan kas SC tertunda lalu memindahkan cabang aktif ke Kota Pratama.
   */
  static async unlockPratamaBranch(userId) {
    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };
    if (cafe.pratamaUnlocked) {
      return { success: false, reason: "ALREADY_UNLOCKED" };
    }

    const meta = CAFE_BRANCHES.kota_pratama;
    if ((cafe.level || 1) < meta.requiredLevel) {
      return {
        success: false,
        reason: "LEVEL_TOO_LOW",
        requiredLevel: meta.requiredLevel,
      };
    }
    if ((cafe.reputation || 0) < meta.requiredReputation) {
      return {
        success: false,
        reason: "REPUTATION_TOO_LOW",
        requiredReputation: meta.requiredReputation,
      };
    }

    const [survival, profile] = await Promise.all([
      cacheManager.getUserSurvival(userId),
      cacheManager.getUserProfile(userId),
    ]);
    const balSc = currencyHelper.balanceOf(currencyHelper.FRAGMENT, {
      survival,
    });
    const balPd = currencyHelper.balanceOf(currencyHelper.COIN, { profile });

    if (balSc < meta.unlockCostSc) {
      return {
        success: false,
        reason: "INSUFFICIENT_SC",
        required: meta.unlockCostSc,
        balance: balSc,
      };
    }
    if (balPd < meta.unlockCostPd) {
      return {
        success: false,
        reason: "INSUFFICIENT_PD",
        required: meta.unlockCostPd,
        balance: balPd,
      };
    }

    const debitSc = await cacheManager.debitUserSurvival(
      userId,
      "sukamajuCoins",
      meta.unlockCostSc,
    );
    if (!debitSc || !debitSc.ok) {
      return {
        success: false,
        reason: "INSUFFICIENT_SC",
        required: meta.unlockCostSc,
        balance: balSc,
      };
    }

    const debitPd = await cacheManager.debitUserProfile(
      userId,
      "pratamaDollars",
      meta.unlockCostPd,
    );
    if (!debitPd || !debitPd.ok) {
      await cacheManager
        .incrementUserSurvival(userId, "sukamajuCoins", meta.unlockCostSc, {
          silent: true,
        })
        .catch(() => null);
      return {
        success: false,
        reason: "INSUFFICIENT_PD",
        required: meta.unlockCostPd,
        balance: balPd,
      };
    }

    // Auto-cairkan kas pasif SC yang masih tersimpan sebelum berpindah
    const idleSc = computeIdleGain(cafe);
    const autoCollectedSc =
      Number(cafe.uncollectedRevenue || 0) +
      (idleSc.currency === "SC" ? idleSc.added : 0);

    const unlocked = Array.isArray(cafe.unlockedRecipes)
      ? [...cafe.unlockedRecipes]
      : ["kopi_gula_aren", "soto_mie_pratama"];
    if (!unlocked.includes("kopi_arabika_pratama")) {
      unlocked.push("kopi_arabika_pratama");
    }

    try {
      cafe.pratamaUnlocked = true;
      cafe.branch = "kota_pratama";
      cafe.uncollectedRevenue = 0;
      cafe.lastCollectedAt = new Date();
      cafe.unlockedRecipes = Array.from(new Set(unlocked));
      cafe.changed("unlockedRecipes", true);
      await cafe.save({
        fields: [
          "pratamaUnlocked",
          "branch",
          "uncollectedRevenue",
          "lastCollectedAt",
          "unlockedRecipes",
        ],
      });
    } catch (err) {
      // Refund kedua mata uang bila penyimpanan gagal
      await cacheManager
        .incrementUserSurvival(userId, "sukamajuCoins", meta.unlockCostSc, {
          silent: true,
        })
        .catch(() => null);
      await cacheManager
        .incrementUserProfile(userId, "pratamaDollars", meta.unlockCostPd)
        .catch(() => null);
      logger.error(
        `[CafeEngine] Gagal menyimpan lisensi Pratama ${userId}: ${err.message}`,
      );
      return { success: false, reason: "SAVE_FAILED" };
    }

    if (autoCollectedSc > 0) {
      await cacheManager.incrementUserSurvival(
        userId,
        "sukamajuCoins",
        autoCollectedSc,
        { silent: true },
      );
    }

    logger.info(
      `[CafeEngine] User ${userId} membuka lisensi cabang Kota Pratama (-${meta.unlockCostSc} SC, -${meta.unlockCostPd} PD).`,
    );
    return {
      success: true,
      autoCollectedSc,
      unlockedRecipe: getRecipeById("kopi_arabika_pratama"),
      branch: meta,
      cafe: serializeCafe(cafe),
    };
  }

  /**
   * Pindah lokasi operasional kedai (Desa Sukamaju SC <-> Kota Pratama PD).
   * Otomatis mencairkan kas pasif cabang sebelumnya agar mata uang tidak tercampur.
   */
  static async switchCafeBranch(userId, targetBranch) {
    const target = String(targetBranch || "").toLowerCase();
    if (!CAFE_BRANCHES[target]) {
      return { success: false, reason: "INVALID_BRANCH" };
    }

    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };

    if (target === "kota_pratama" && !cafe.pratamaUnlocked) {
      return { success: false, reason: "PRATAMA_LOCKED" };
    }

    const currentBranch = getEffectiveBranchId(cafe);
    if (currentBranch === target) {
      return { success: false, reason: "ALREADY_AT_BRANCH" };
    }

    const idle = computeIdleGain(cafe);
    let autoCollectedAmount = 0;
    let autoCollectedCurrency = idle.currency;

    if (currentBranch === "kota_pratama") {
      autoCollectedAmount = Number(cafe.uncollectedPd || 0) + idle.added;
      cafe.uncollectedPd = 0;
      autoCollectedCurrency = "PD";
    } else {
      autoCollectedAmount = Number(cafe.uncollectedRevenue || 0) + idle.added;
      cafe.uncollectedRevenue = 0;
      autoCollectedCurrency = "SC";
    }

    cafe.branch = target;
    cafe.lastCollectedAt = new Date();
    await cafe.save({
      fields: [
        "branch",
        "uncollectedRevenue",
        "uncollectedPd",
        "lastCollectedAt",
      ],
    });

    if (autoCollectedAmount > 0) {
      if (autoCollectedCurrency === "PD") {
        await cacheManager.incrementUserProfile(
          userId,
          "pratamaDollars",
          autoCollectedAmount,
        );
      } else {
        await cacheManager.incrementUserSurvival(
          userId,
          "sukamajuCoins",
          autoCollectedAmount,
          { silent: true },
        );
      }
    }

    logger.info(
      `[CafeEngine] User ${userId} pindah cabang kedai: ${currentBranch} -> ${target} (auto-klaim ${autoCollectedAmount} ${autoCollectedCurrency}).`,
    );
    return {
      success: true,
      branch: resolveCafeBranch(target),
      autoCollected: {
        amount: autoCollectedAmount,
        currency: autoCollectedCurrency,
      },
      cafe: serializeCafe(cafe),
    };
  }

  /**
   * Beli lisensi resep spesial berbayar cabang Kota Pratama menggunakan PD.
   */
  static async unlockPratamaRecipe(userId, recipeId) {
    const recipe = getRecipeById(recipeId);
    if (!recipe) return { success: false, reason: "RECIPE_NOT_FOUND" };
    if (recipe.branchExclusive !== "kota_pratama") {
      return { success: false, reason: "NOT_PRATAMA_RECIPE" };
    }
    const costPd = Math.max(0, Number(recipe.unlockCostPd) || 0);
    if (costPd <= 0) {
      return { success: false, reason: "FREE_RECIPE" };
    }

    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };
    if (!cafe.pratamaUnlocked) {
      return { success: false, reason: "PRATAMA_LOCKED" };
    }
    if ((cafe.level || 1) < recipe.requiredLevel) {
      return {
        success: false,
        reason: "LEVEL_TOO_LOW",
        requiredLevel: recipe.requiredLevel,
      };
    }

    const unlocked = Array.isArray(cafe.unlockedRecipes)
      ? [...cafe.unlockedRecipes]
      : ["kopi_gula_aren", "soto_mie_pratama"];
    if (unlocked.includes(recipe.id)) {
      return { success: false, reason: "ALREADY_UNLOCKED" };
    }

    const profile = await cacheManager.getUserProfile(userId);
    const balPd = currencyHelper.balanceOf(currencyHelper.COIN, { profile });
    if (balPd < costPd) {
      return {
        success: false,
        reason: "INSUFFICIENT_PD",
        required: costPd,
        balance: balPd,
      };
    }

    const debit = await cacheManager.debitUserProfile(
      userId,
      "pratamaDollars",
      costPd,
    );
    if (!debit || !debit.ok) {
      return {
        success: false,
        reason: "INSUFFICIENT_PD",
        required: costPd,
        balance: balPd,
      };
    }

    try {
      unlocked.push(recipe.id);
      cafe.unlockedRecipes = Array.from(new Set(unlocked));
      cafe.changed("unlockedRecipes", true);
      await cafe.save({ fields: ["unlockedRecipes"] });
    } catch (err) {
      await cacheManager
        .incrementUserProfile(userId, "pratamaDollars", costPd)
        .catch(() => null);
      logger.error(
        `[CafeEngine] Gagal menyimpan buka resep ${recipe.id} untuk ${userId}: ${err.message}`,
      );
      return { success: false, reason: "SAVE_FAILED" };
    }

    logger.info(
      `[CafeEngine] User ${userId} membuka resep eksklusif ${recipe.id} (-${costPd} PD).`,
    );
    return {
      success: true,
      recipe,
      costPd,
      cafe: serializeCafe(cafe),
    };
  }

  /**
   * Masak menu dari bahan mentah survival (mendukung batch 1..10).
   */
  static async cookRecipe(userId, recipeId, quantity = 1) {
    const qty = Math.max(1, Math.min(10, Math.floor(Number(quantity) || 1)));
    const recipe = getRecipeById(recipeId);
    if (!recipe) return { success: false, reason: "RECIPE_NOT_FOUND" };

    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };

    const access = checkRecipeAccess(cafe, recipe);
    if (!access.allowed) {
      return {
        success: false,
        reason: access.reason,
        requiredLevel: access.requiredLevel,
        requiredBranch: access.requiredBranch,
        unlockCostPd: access.unlockCostPd,
      };
    }

    const takeRequests = recipe.ingredients.map((ing) => ({
      id: ing.id,
      amount: ing.amount * qty,
    }));

    const takeResult = await inventoryHelper.takeItemsAtomic(
      userId,
      takeRequests,
    );
    if (!takeResult || !takeResult.ok) {
      return {
        success: false,
        reason: "INSUFFICIENT_INGREDIENTS",
        missingItem: recipe.ingredients[0].name || recipe.ingredients[0].id,
      };
    }

    const dishes = { ...(cafe.activeDishes || {}) };
    dishes[recipeId] = Number(dishes[recipeId] || 0) + qty;
    cafe.activeDishes = dishes;
    cafe.changed("activeDishes", true);

    const unlocked = Array.isArray(cafe.unlockedRecipes)
      ? [...cafe.unlockedRecipes]
      : ["kopi_gula_aren", "soto_mie_pratama"];

    const repGain = 10 * qty;
    const newRep = Number(cafe.reputation || 0) + repGain;
    cafe.reputation = newRep;

    let levelUp = false;
    const nextLevelReq = cafe.level * 100;
    if (newRep >= nextLevelReq && cafe.level < 10) {
      cafe.level += 1;
      levelUp = true;
      const autoUnlocked = CAFE_RECIPES.filter((r) => {
        if (r.requiredLevel > cafe.level) return false;
        if (r.branchExclusive === "kota_pratama") {
          return Boolean(cafe.pratamaUnlocked) && Number(r.unlockCostPd) === 0;
        }
        return Number(r.unlockCostPd) === 0;
      }).map((r) => r.id);
      cafe.unlockedRecipes = Array.from(
        new Set([...unlocked, ...autoUnlocked]),
      );
      cafe.changed("unlockedRecipes", true);
    }

    await cafe.save({
      fields: ["activeDishes", "reputation", "level", "unlockedRecipes"],
    });

    logger.info(
      `[CafeEngine] User ${userId} memasak ${qty}x ${recipe.name}. Reputasi: +${repGain}`,
    );
    return {
      success: true,
      dishName: recipe.name,
      emoji: recipe.emoji,
      emojiKey: recipe.emojiKey,
      quantity: qty,
      totalStock: dishes[recipeId],
      repGain,
      currentRep: newRep,
      levelUp,
      newLevel: cafe.level,
      buff: recipe.buff,
      branch: getEffectiveBranchId(cafe),
    };
  }

  /**
   * Layani pelanggan NPC sesuai cabang aktif (SC di Sukamaju, PD di Pratama).
   */
  static async serveNpcCustomers(userId) {
    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };

    const dishes = { ...(cafe.activeDishes || {}) };
    const availableDishKeys = Object.keys(dishes).filter(
      (k) => Number(dishes[k]) > 0,
    );

    if (availableDishKeys.length === 0) {
      return { success: false, reason: "NO_FOOD_IN_STOCK" };
    }

    const branch = getEffectiveBranchId(cafe);
    const isPratama = branch === "kota_pratama";
    const currencyCode = isPratama ? "PD" : "SC";
    const craving = getDailyCraving(Date.now(), branch);
    const chosenKey = availableDishKeys.includes(craving.id)
      ? craving.id
      : availableDishKeys[Math.floor(Math.random() * availableDishKeys.length)];
    const recipe = getRecipeById(chosenKey);
    const maxCanSell = Math.min(3, Number(dishes[chosenKey]));
    const sellQty = Math.floor(Math.random() * maxCanSell) + 1;

    dishes[chosenKey] = Number(dishes[chosenKey]) - sellQty;
    cafe.activeDishes = dishes;
    cafe.changed("activeDishes", true);

    const pricePerDish = getRecipePrice(recipe, branch);
    const isCravingBonus = chosenKey === craving.id;
    const totalEarned = pricePerDish * sellQty;
    const tips = isPratama
      ? Math.floor(Math.random() * 4) + 1
      : Math.floor(Math.random() * 25) + 10;

    let weatherBonus = 1;
    try {
      const astralService = require("../../services/astralService");
      const weather = await astralService.getGuildAstralWeather("global");
      if (weather?.id === "sakura_breeze") {
        weatherBonus = 1.2;
      }
    } catch (_err) {
      // Abaikan jika layanan cuaca tidak tersedia
    }

    const cravingMult = isCravingBonus ? 1.5 : 1;
    const finalEarnings = Math.floor(
      (totalEarned + tips) * weatherBonus * cravingMult,
    );
    const repGain = isCravingBonus ? 20 : 10;

    cafe.customersServed = Number(cafe.customersServed || 0) + 1;
    cafe.reputation = Number(cafe.reputation || 0) + repGain;
    await cafe.save({
      fields: ["activeDishes", "customersServed", "reputation"],
    });

    const [survival, profile] = await Promise.all([
      cacheManager.getUserSurvival(userId),
      cacheManager.getUserProfile(userId),
    ]);
    await currencyHelper.reward(
      isPratama ? currencyHelper.COIN : currencyHelper.FRAGMENT,
      { userId, survival, profile },
      finalEarnings,
    );

    const today = utcDateKey();
    let dailyServed = 1;
    let dailyMilestoneVb = false;
    await cacheManager.mutateUserSurvivalJson(userId, "rpg_state", (raw) => {
      const state =
        raw && typeof raw === "object"
          ? { ...raw }
          : typeof raw === "string"
            ? JSON.parse(raw)
            : {};
      const prev =
        state.cafeDaily && state.cafeDaily.date === today
          ? state.cafeDaily
          : { date: today, served: 0, vbClaimed: false };
      const nextServed = (Number(prev.served) || 0) + 1;
      dailyServed = nextServed;
      if (!prev.vbClaimed && nextServed >= DAILY_VB_TARGET) {
        dailyMilestoneVb = true;
        state.cafeDaily = {
          date: today,
          served: nextServed,
          vbClaimed: true,
        };
      } else {
        state.cafeDaily = {
          date: today,
          served: nextServed,
          vbClaimed: Boolean(prev.vbClaimed),
        };
      }
      return state;
    });

    if (dailyMilestoneVb) {
      await cacheManager.incrementUserSurvival(userId, {
        scholarshipVouchers: 1,
      });
    }

    return {
      success: true,
      dishName: recipe ? recipe.name : chosenKey,
      emoji: recipe ? recipe.emoji : "\uD83C\uDF5C",
      emojiKey: recipe?.emojiKey || "life_meal",
      soldQuantity: sellQty,
      earnings: finalEarnings,
      currency: currencyCode,
      branch,
      tips,
      repGain,
      isCravingBonus,
      dailyServed,
      dailyVbTarget: DAILY_VB_TARGET,
      dailyMilestoneVb,
      remainingStock: dishes[chosenKey],
      customersServed: cafe.customersServed,
    };
  }

  /**
   * Klaim pendapatan pasif idle kedai sesuai cabang aktif (SC di Sukamaju, PD di Pratama).
   */
  static async collectIdleRevenue(userId) {
    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };

    const idle = computeIdleGain(cafe);
    const isPratama = idle.branch === "kota_pratama";
    const totalToCollect = isPratama
      ? Number(cafe.uncollectedPd || 0) + idle.added
      : Number(cafe.uncollectedRevenue || 0) + idle.added;

    if (totalToCollect <= 0) {
      return {
        success: false,
        reason: "NOTHING_TO_COLLECT",
        currency: idle.currency,
        branch: idle.branch,
      };
    }

    if (isPratama) {
      cafe.uncollectedPd = 0;
      cafe.lastCollectedAt = new Date();
      await cafe.save({ fields: ["uncollectedPd", "lastCollectedAt"] });
    } else {
      cafe.uncollectedRevenue = 0;
      cafe.lastCollectedAt = new Date();
      await cafe.save({ fields: ["uncollectedRevenue", "lastCollectedAt"] });
    }

    const [survival, profile] = await Promise.all([
      cacheManager.getUserSurvival(userId),
      cacheManager.getUserProfile(userId),
    ]);
    await currencyHelper.reward(
      isPratama ? currencyHelper.COIN : currencyHelper.FRAGMENT,
      { userId, survival, profile },
      totalToCollect,
    );

    try {
      await cacheManager.mutateUserProfileJson(
        userId,
        "notification_prefs",
        (cur) => {
          const obj = cur && typeof cur === "object" ? cur : {};
          obj.sent_idle_revenue = false;
          return obj;
        },
      );
    } catch (err) {
      logger.error(
        "[cafeEngine:collectIdleRevenue] Gagal memperbarui notification_prefs: " +
          (err?.message || err),
        err,
      );
    }

    logger.info(
      `[CafeEngine] User ${userId} mengklaim ${totalToCollect} ${idle.currency} kas pasif kedai (${idle.branch}).`,
    );
    return {
      success: true,
      collectedAmount: totalToCollect,
      currency: idle.currency,
      branch: idle.branch,
      cafeName: cafe.cafeName,
      level: cafe.level,
      showcaseActive: idle.activeRate,
    };
  }

  /**
   * Beli hidangan langsung dari kedai pemain lain (P2P Social) dan aktifkan buff nyata!
   * Mata uang mengikuti cabang aktif pemilik kedai (SC atau PD).
   */
  static async orderDishFromUser(
    buyerId,
    sellerId,
    recipeId,
    buyerUsername = "Pembeli",
  ) {
    if (buyerId === sellerId) {
      return { success: false, reason: "CANNOT_ORDER_FROM_SELF" };
    }

    const sellerCafe = await UserCafe.findByPk(sellerId);
    if (!sellerCafe) return { success: false, reason: "SELLER_NO_CAFE" };

    const dishes = { ...(sellerCafe.activeDishes || {}) };
    const stock = Number(dishes[recipeId] || 0);
    if (stock <= 0) return { success: false, reason: "OUT_OF_STOCK" };

    const recipe = getRecipeById(recipeId);
    if (!recipe) return { success: false, reason: "RECIPE_NOT_FOUND" };

    const sellerBranch = getEffectiveBranchId(sellerCafe);
    const isPratama = sellerBranch === "kota_pratama";
    const currencyCode = isPratama ? "PD" : "SC";
    const dbCurrency = isPratama ? "pratamaDollars" : "sukamajuCoins";
    const price = getRecipePrice(recipe, sellerBranch);

    const [buyerSurvival, buyerProfile] = await Promise.all([
      cacheManager.getUserSurvival(buyerId),
      cacheManager.getUserProfile(buyerId),
    ]);
    const balanceBefore = currencyHelper.balanceOf(
      isPratama ? currencyHelper.COIN : currencyHelper.FRAGMENT,
      { survival: buyerSurvival, profile: buyerProfile },
    );
    if (balanceBefore < price) {
      return {
        success: false,
        reason: "INSUFFICIENT_FUNDS",
        price,
        currency: currencyCode,
        balance: balanceBefore,
      };
    }

    const reqId = `cafe_order_${buyerId}_${sellerId}_${recipeId}_${Date.now()}`;
    const payment = await executeAtomicPayment({
      userId: buyerId,
      amount: price,
      currency: dbCurrency,
      requestId: reqId,
      idempotency: "required",
      reason: `cafe_order_${recipeId}`,
      action: async () => {
        dishes[recipeId] = stock - 1;
        sellerCafe.activeDishes = dishes;
        sellerCafe.customersServed =
          Number(sellerCafe.customersServed || 0) + 1;
        sellerCafe.reputation = Number(sellerCafe.reputation || 0) + 5;
        sellerCafe.changed("activeDishes", true);
        await sellerCafe.save({
          fields: ["activeDishes", "customersServed", "reputation"],
        });

        if (isPratama) {
          await cacheManager.incrementUserProfile(sellerId, {
            pratamaDollars: price,
          });
        } else {
          await cacheManager.incrementUserSurvival(sellerId, {
            sukamajuCoins: price,
          });
        }
      },
    });

    if (!payment || !payment.ok) {
      return {
        success: false,
        reason: "INSUFFICIENT_FUNDS",
        price,
        currency: currencyCode,
        balance: balanceBefore,
      };
    }

    const buffRes = await applyCafeBuffAtomic(buyerId, recipe, {
      sellerName: sellerCafe.cafeName,
    });

    logger.info(
      `[CafeEngine] User ${buyerId} (${buyerUsername}) memesan ${recipe.name} dari ${sellerId} seharga ${price} ${currencyCode}`,
    );
    return {
      success: true,
      dishName: recipe.name,
      emoji: recipe.emoji,
      emojiKey: recipe.emojiKey,
      price,
      currency: currencyCode,
      branch: sellerBranch,
      sellerCafeName: sellerCafe.cafeName,
      buff: recipe.buff,
      staminaRestored: buffRes.staminaRestored || 0,
      buffApplied: Boolean(buffRes.ok),
    };
  }
}

CafeEngine.DAILY_VB_TARGET = DAILY_VB_TARGET;
CafeEngine.MAX_IDLE_HOURS = MAX_IDLE_HOURS;
CafeEngine.hasShowcaseStock = hasShowcaseStock;
CafeEngine.computeIdleGain = computeIdleGain;
CafeEngine.serializeCafe = serializeCafe;
CafeEngine.utcDateKey = utcDateKey;

module.exports = CafeEngine;
