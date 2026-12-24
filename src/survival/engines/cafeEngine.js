"use strict";

const { Op } = require("sequelize");
const UserCafe = require("../../models/UserCafe");
const {
  CAFE_RECIPES,
  CAFE_THEMES,
  resolveCafeTheme,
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

function computeIdleGain(cafe, nowMs = Date.now()) {
  const lastTime = new Date(cafe.lastCollectedAt || nowMs).getTime();
  const hoursPassed = Math.min(
    MAX_IDLE_HOURS,
    Math.max(0, (nowMs - lastTime) / (1000 * 60 * 60)),
  );
  if (hoursPassed < 0.1) return { hoursPassed, added: 0, activeRate: false };

  const activeRate = hasShowcaseStock(cafe.activeDishes);
  const baseHourly =
    (cafe.level || 1) * 35 + Math.floor((cafe.reputation || 0) * 0.5);
  const effectiveHourly = activeRate
    ? baseHourly
    : Math.floor(baseHourly * 0.25);
  return {
    hoursPassed,
    added: Math.floor(hoursPassed * effectiveHourly),
    activeRate,
    hourlyRate: effectiveHourly,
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
        customersServed: 0,
        uncollectedRevenue: 0,
        lastCollectedAt: new Date(),
      },
    });

    const idle = computeIdleGain(cafe);
    if (idle.added > 0) {
      cafe.uncollectedRevenue =
        Number(cafe.uncollectedRevenue || 0) + idle.added;
      cafe.lastCollectedAt = new Date();
      await cafe.save({ fields: ["uncollectedRevenue", "lastCollectedAt"] });
    }

    if (created) {
      logger.info(
        `[CafeEngine] Kedai baru dibuka untuk ${userId} (${cafe.cafeName})`,
      );
    }

    return {
      ...cafe.toJSON(),
      themeInfo: resolveCafeTheme(cafe.theme),
      showcaseActive: hasShowcaseStock(cafe.activeDishes),
    };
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
      .map((row) => (typeof row.toJSON === "function" ? row.toJSON() : row))
      .filter((cafe) => hasShowcaseStock(cafe.activeDishes))
      .slice(0, limit)
      .map((cafe) => ({
        ...cafe,
        themeInfo: resolveCafeTheme(cafe.theme),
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
   * Masak menu dari bahan mentah survival (mendukung batch 1..10).
   */
  static async cookRecipe(userId, recipeId, quantity = 1) {
    const qty = Math.max(1, Math.min(10, Math.floor(Number(quantity) || 1)));
    const recipe = getRecipeById(recipeId);
    if (!recipe) return { success: false, reason: "RECIPE_NOT_FOUND" };

    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };

    const unlocked = Array.isArray(cafe.unlockedRecipes)
      ? cafe.unlockedRecipes
      : ["kopi_gula_aren", "soto_mie_pratama"];
    if (
      !unlocked.includes(recipeId) &&
      (cafe.level || 1) < recipe.requiredLevel
    ) {
      return {
        success: false,
        reason: "RECIPE_LOCKED",
        requiredLevel: recipe.requiredLevel,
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

    const repGain = 10 * qty;
    const newRep = Number(cafe.reputation || 0) + repGain;
    cafe.reputation = newRep;

    let levelUp = false;
    const nextLevelReq = cafe.level * 100;
    if (newRep >= nextLevelReq && cafe.level < 10) {
      cafe.level += 1;
      levelUp = true;
      const newRecipes = CAFE_RECIPES.filter(
        (r) => r.requiredLevel <= cafe.level,
      ).map((r) => r.id);
      cafe.unlockedRecipes = Array.from(new Set([...unlocked, ...newRecipes]));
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
    };
  }

  /**
   * Layani pelanggan NPC (dengan bonus Menu Favorit Harian + milestone 3/hari = +1 VB).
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

    const craving = getDailyCraving();
    const chosenKey = availableDishKeys.includes(craving.id)
      ? craving.id
      : availableDishKeys[Math.floor(Math.random() * availableDishKeys.length)];
    const recipe = getRecipeById(chosenKey);
    const maxCanSell = Math.min(3, Number(dishes[chosenKey]));
    const sellQty = Math.floor(Math.random() * maxCanSell) + 1;

    dishes[chosenKey] = Number(dishes[chosenKey]) - sellQty;
    cafe.activeDishes = dishes;
    cafe.changed("activeDishes", true);

    const pricePerDish = recipe ? recipe.price : 180;
    const isCravingBonus = chosenKey === craving.id;
    const totalEarned = pricePerDish * sellQty;
    const tips = Math.floor(Math.random() * 25) + 10;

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

    const survival = await cacheManager.getUserSurvival(userId);
    await currencyHelper.reward(
      currencyHelper.FRAGMENT,
      { userId, survival },
      finalEarnings,
    );

    // Progres harian kedai: 3 sajian/hari memberi +1 Voucher Beasiswa (VB).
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
      emoji: recipe ? recipe.emoji : "🍜",
      emojiKey: recipe?.emojiKey || "life_meal",
      soldQuantity: sellQty,
      earnings: finalEarnings,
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
   * Klaim pendapatan pasif idle kedai (cap 12 jam, 100% jika etalase terisi, 25% jika kosong).
   */
  static async collectIdleRevenue(userId) {
    const cafe = await UserCafe.findByPk(userId);
    if (!cafe) return { success: false, reason: "NO_CAFE" };

    const idle = computeIdleGain(cafe);
    const totalToCollect = Number(cafe.uncollectedRevenue || 0) + idle.added;
    if (totalToCollect <= 0) {
      return { success: false, reason: "NOTHING_TO_COLLECT" };
    }

    cafe.uncollectedRevenue = 0;
    cafe.lastCollectedAt = new Date();
    await cafe.save({ fields: ["uncollectedRevenue", "lastCollectedAt"] });

    const survival = await cacheManager.getUserSurvival(userId);
    await currencyHelper.reward(
      currencyHelper.FRAGMENT,
      { userId, survival },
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
      `[CafeEngine] User ${userId} mengklaim ${totalToCollect} Sukamaju Koin (SC) kas pasif kedai.`,
    );
    return {
      success: true,
      collectedAmount: totalToCollect,
      cafeName: cafe.cafeName,
      level: cafe.level,
      showcaseActive: idle.activeRate,
    };
  }

  /**
   * Beli hidangan langsung dari kedai pemain lain (P2P Social) dan aktifkan buff nyata!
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

    const buyerSurvival = await cacheManager.getUserSurvival(buyerId);
    const balanceBefore = currencyHelper.balanceOf(currencyHelper.FRAGMENT, {
      survival: buyerSurvival,
    });
    if (balanceBefore < recipe.price) {
      return {
        success: false,
        reason: "INSUFFICIENT_FUNDS",
        price: recipe.price,
        balance: balanceBefore,
      };
    }

    const reqId = `cafe_order_${buyerId}_${sellerId}_${recipeId}_${Date.now()}`;
    const payment = await executeAtomicPayment({
      userId: buyerId,
      amount: recipe.price,
      currency: "sukamajuCoins",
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

        await cacheManager.incrementUserSurvival(sellerId, {
          sukamajuCoins: recipe.price,
        });
      },
    });

    if (!payment || !payment.ok) {
      return {
        success: false,
        reason: "INSUFFICIENT_FUNDS",
        price: recipe.price,
        balance: balanceBefore,
      };
    }

    const buffRes = await applyCafeBuffAtomic(buyerId, recipe, {
      sellerName: sellerCafe.cafeName,
    });

    logger.info(
      `[CafeEngine] User ${buyerId} (${buyerUsername}) memesan ${recipe.name} dari ${sellerId} seharga ${recipe.price} SC`,
    );
    return {
      success: true,
      dishName: recipe.name,
      emoji: recipe.emoji,
      emojiKey: recipe.emojiKey,
      price: recipe.price,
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
CafeEngine.utcDateKey = utcDateKey;

module.exports = CafeEngine;
