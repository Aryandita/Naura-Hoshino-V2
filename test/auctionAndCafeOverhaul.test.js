"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const {
  CAFE_RECIPES,
  CAFE_THEMES,
  resolveCafeTheme,
  getDailyCraving,
  getRecipeById,
} = require("../src/survival/data/cafeRecipes");
const {
  getActiveCafeBuff,
  getCafeBuffMultiplier,
  getCafeBuffFlatBonus,
  formatActiveCafeBuffLine,
} = require("../src/survival/helpers/cafeBuffHelper");
const CafeEngine = require("../src/survival/engines/cafeEngine");

function loadAuctionWithMocks({ takeOk = true, auctionRow = null } = {}) {
  const originalLoad = Module._load;
  const state = {
    addedItems: [],
    rewards: [],
    statusUpdated: null,
    created: null,
  };

  const mockMarketAuction = {
    async findOne({ where }) {
      if (where && where.startingPrice !== undefined) return null;
      return auctionRow;
    },
    async create(data) {
      state.created = data;
      return data;
    },
    async update(patch) {
      state.statusUpdated = patch;
      return [1];
    },
  };

  const mockCacheManager = {
    async getUserSurvival() {
      return { userId: "seller1", sukamajuCoins: 100 };
    },
    async getUserProfile() {
      return { userId: "seller1", pratamaDollars: 100 };
    },
  };

  const mockInvHelper = {
    safeParseInventory: (x) => (Array.isArray(x) ? x : []),
    async takeItemsAtomic() {
      return takeOk ? { ok: true } : { ok: false, reason: "insufficient_item" };
    },
    async addItemsAtomic(userId, list) {
      state.addedItems.push({ userId, list });
      return { ok: true };
    },
  };

  const mockCurrency = {
    FRAGMENT: "fragment",
    COIN: "coin",
    byKind(kind) {
      return {
        kind,
        short: kind === "coin" ? "PD" : "SC",
        field: kind === "coin" ? "pratamaDollars" : "sukamajuCoins",
        owner: kind === "coin" ? "profile" : "survival",
      };
    },
    async reward(cur, holders, amount) {
      state.rewards.push({ userId: holders.userId, cur: cur.short, amount });
      return amount;
    },
  };

  const mockGuard = {
    calculateDynamicTax: () => 0.05,
    evaluateTransaction: () => ({ allowed: true }),
    async getRecommendedPrice() {
      return {
        recommendedMin: 100,
        recommendedMax: 200,
        averagePrice: 150,
        sampleSize: 0,
      };
    },
  };

  const auctionPath = require.resolve("../plugin/survival/subcommands/auction");
  delete require.cache[auctionPath];
  try {
    Module._load = function (request, parent, isMain) {
      if (parent && parent.filename === auctionPath) {
        if (request === "../../../src/models/MarketAuction")
          return mockMarketAuction;
        if (request === "../../../src/managers/cacheManager")
          return mockCacheManager;
        if (request === "../../../src/survival/engines/inventoryHelper")
          return mockInvHelper;
        if (request === "../../../src/survival/engines/currency")
          return mockCurrency;
        if (request === "../../../src/services/economyGuardEngine")
          return mockGuard;
      }
      return originalLoad.call(this, request, parent, isMain);
    };
    return {
      auction: require("../plugin/survival/subcommands/auction"),
      state,
    };
  } finally {
    Module._load = originalLoad;
    delete require.cache[auctionPath];
  }
}

test("cafeRecipes selaras tema Naura Wilds (bebas cyber/neon/astronomik/maid/glitch/void)", () => {
  const banned = /cyber|neon|astronom|maid|glitch|void|sakura blossom/i;
  for (const r of CAFE_RECIPES) {
    assert.ok(r.id && r.name && r.description && r.price > 0);
    assert.equal(banned.test(r.name), false, `Nama tidak selaras: ${r.name}`);
    assert.equal(
      banned.test(r.description),
      false,
      `Deskripsi tidak selaras: ${r.description}`,
    );
  }
  for (const t of Object.values(CAFE_THEMES)) {
    assert.equal(banned.test(t.name), false, `Tema tidak selaras: ${t.name}`);
    assert.equal(
      banned.test(t.description),
      false,
      `Deskripsi tema tidak selaras: ${t.description}`,
    );
  }

  const legacyIds = [
    "sakura_latte",
    "cyber_ramen",
    "neon_boba",
    "glitch_bento",
    "star_parfait",
    "void_espresso",
  ];
  const expectedIds = [
    "kopi_gula_aren",
    "soto_mie_pratama",
    "es_dawet_rimba",
    "nasi_bakar_adisha",
    "es_campur_khulkhas",
    "wedang_jahe_tambang",
  ];
  assert.deepEqual(
    CAFE_RECIPES.map((r) => r.id),
    expectedIds,
  );
  for (const oldId of legacyIds) {
    assert.equal(getRecipeById(oldId), undefined);
  }
  assert.equal(resolveCafeTheme("UNKNOWN_THEME").id, "KEDAI_SUKAMAJU");
  assert.equal(resolveCafeTheme("KOPITIAM_PRATAMA").id, "KOPITIAM_PRATAMA");
  assert.equal(resolveCafeTheme("SERAMBI_KHULKHAS").id, "SERAMBI_KHULKHAS");

  // Craving harian deterministik pada tanggal yang sama
  const t0 = Date.UTC(2026, 11, 24, 1, 0, 0);
  const t1 = Date.UTC(2026, 11, 24, 22, 0, 0);
  assert.equal(getDailyCraving(t0).id, getDailyCraving(t1).id);
});

test("cafeBuffHelper menghitung multiplier, flat bonus, dan kedaluwarsa dengan benar", () => {
  const now = 1_700_000_000_000;
  const activeSurv = {
    rpg_state: {
      cafeBuff: {
        type: "PROFESSION_XP",
        value: 15,
        dishName: "Soto Mie Rempah Pratama",
        sellerName: "Kedai Ryaa",
        description: "+15% Bonus XP Profesi",
        expiresAt: now + 3600_000,
      },
    },
  };
  const raidSurv = {
    rpg_state: {
      cafeBuff: {
        type: "RAID_DAMAGE",
        value: 25,
        dishName: "Nasi Bakar Pendekar Adisha",
        expiresAt: now + 3600_000,
      },
    },
  };
  const expiredSurv = {
    rpg_state: {
      cafeBuff: {
        type: "PROFESSION_XP",
        value: 15,
        expiresAt: now - 1000,
      },
    },
  };

  assert.equal(getActiveCafeBuff(activeSurv, now).value, 15);
  assert.equal(getCafeBuffMultiplier(activeSurv, "PROFESSION_XP", now), 1.15);
  assert.equal(getCafeBuffMultiplier(activeSurv, "FRAGMENT_YIELD", now), 1);
  assert.equal(getCafeBuffFlatBonus(raidSurv, "RAID_DAMAGE", now), 25);
  assert.equal(getActiveCafeBuff(expiredSurv, now), null);
  assert.equal(getCafeBuffMultiplier(expiredSurv, "PROFESSION_XP", now), 1);
  assert.ok(formatActiveCafeBuffLine(activeSurv, now).includes("Soto Mie"));
});

test("CafeEngine idle revenue memakai 100% saat etalase isi dan 25% saat kosong (cap 12 jam)", () => {
  const now = 1_700_000_000_000;
  const twentyHoursAgo = new Date(now - 20 * 3600_000);
  const full = CafeEngine.computeIdleGain(
    {
      level: 2,
      reputation: 100,
      activeDishes: { kopi_gula_aren: 2 },
      lastCollectedAt: twentyHoursAgo,
    },
    now,
  );
  const empty = CafeEngine.computeIdleGain(
    {
      level: 2,
      reputation: 100,
      activeDishes: {},
      lastCollectedAt: twentyHoursAgo,
    },
    now,
  );
  assert.equal(full.hoursPassed, 12);
  assert.equal(full.activeRate, true);
  assert.equal(full.added, 12 * 120);
  assert.equal(empty.activeRate, false);
  assert.equal(empty.added, 12 * 30);
});

test("auction memetakan enum DB nsf/coin, menolak duplikasi saat takeItemsAtomic gagal, dan settle ganda atomik", async () => {
  const { auction: a1, state: s1 } = loadAuctionWithMocks({ takeOk: false });
  assert.equal(a1.mapAuctionDbCurrency("PD").dbValue, "coin");
  assert.equal(a1.mapAuctionDbCurrency("SC").dbValue, "nsf");
  assert.equal(a1.mapAuctionDbCurrency("coin").currency.short, "PD");

  const dup = await a1.createAuctionListing({
    sellerId: "seller1",
    itemId: "apple",
    amount: 5,
    startingPrice: 100,
    rawCurrency: "SC",
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, "insufficient_item");
  assert.equal(s1.created, null);

  const { auction: a2, state: s2 } = loadAuctionWithMocks({
    auctionRow: {
      id: "AUC12345",
      sellerId: "seller1",
      highestBidderId: "winner9",
      itemId: "apple",
      amount: 3,
      currency: "coin",
      currentBid: 1000,
      status: "expired",
      expiresAt: new Date(Date.now() - 10_000),
    },
  });

  // Bahkan ketika PENJUAL yang klaim duluan, pemenang tetap menerima barang & penjual tetap dibayar.
  const settled = await a2.settleAuctionAtomic("AUC12345", "seller1");
  assert.equal(settled.ok, true);
  assert.equal(settled.sold, true);
  assert.equal(settled.sellerEarn, 950);
  assert.equal(s2.statusUpdated.status, "claimed");
  assert.equal(s2.addedItems.length, 1);
  assert.equal(s2.addedItems[0].userId, "winner9");
  assert.equal(s2.rewards.length, 1);
  assert.equal(s2.rewards[0].userId, "seller1");
  assert.equal(s2.rewards[0].cur, "PD");
  assert.equal(s2.rewards[0].amount, 950);
});
