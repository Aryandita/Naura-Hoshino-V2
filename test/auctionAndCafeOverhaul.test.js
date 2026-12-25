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
    "kopi_arabika_pratama",
    "rawon_iga_pratama",
    "nasi_liwet_salmon_pratama",
    "es_naga_draken_pratama",
  ];
  assert.deepEqual(
    CAFE_RECIPES.map((r) => r.id),
    expectedIds,
  );
  // Verifikasi seluruh bahan resep tersedia di items.js
  const items = require("../src/survival/data/items");
  const validItemIds = new Set(
    Object.values(items || {})
      .filter((x) => x && x.id)
      .map((x) => x.id),
  );
  for (const r of CAFE_RECIPES) {
    assert.ok(Number(r.pdPrice) > 0, `pdPrice belum ada: ${r.id}`);
    for (const ing of r.ingredients) {
      if (ing.id === "freshwater_carp") continue; // legacy base recipe ingredient
      assert.ok(
        validItemIds.has(ing.id),
        `Bahan ${ing.id} pada ${r.id} tidak ditemukan di items.js`,
      );
    }
  }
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

test("cafe 2-branch progression: Pratama idle PD anti-inflation, recipe gating, and 3D map sync", async () => {
  const {
    CAFE_BRANCHES,
    checkRecipeAccess,
  } = require("../src/survival/data/cafeRecipes");
  const { REGIONS } = require("../src/survival/data/worldMapData");
  const notificationCenter = require("../src/services/notificationCenter");

  assert.equal(CAFE_BRANCHES.kota_pratama.requiredLevel, 3);
  assert.equal(CAFE_BRANCHES.kota_pratama.requiredReputation, 100);
  assert.equal(CAFE_BRANCHES.kota_pratama.unlockCostSc, 3000);
  assert.equal(CAFE_BRANCHES.kota_pratama.unlockCostPd, 250);

  const now = Date.UTC(2026, 11, 25, 12, 0, 0);
  const fourHoursAgo = new Date(now - 4 * 3600_000);

  // Kota Pratama kosong -> 0 PD/jam
  const emptyPratama = CafeEngine.computeIdleGain(
    {
      level: 4,
      reputation: 240,
      branch: "kota_pratama",
      pratamaUnlocked: true,
      activeDishes: {},
      lastCollectedAt: fourHoursAgo,
    },
    now,
  );
  assert.equal(emptyPratama.currency, "PD");
  assert.equal(emptyPratama.hourlyRate, 0);
  assert.equal(emptyPratama.added, 0);

  // Kota Pratama aktif -> clamp 8..25 PD/jam, cap 12 jam
  const activePratama = CafeEngine.computeIdleGain(
    {
      level: 4,
      reputation: 240,
      branch: "kota_pratama",
      pratamaUnlocked: true,
      activeDishes: { kopi_arabika_pratama: 2 },
      lastCollectedAt: new Date(now - 20 * 3600_000),
    },
    now,
  );
  assert.equal(activePratama.currency, "PD");
  assert.ok(activePratama.hourlyRate >= 8 && activePratama.hourlyRate <= 25);
  assert.equal(activePratama.hoursPassed, 12);
  assert.equal(activePratama.added, activePratama.hourlyRate * 12);

  // Recipe access gating
  const kopiPratama = getRecipeById("kopi_arabika_pratama");
  const rawonPratama = getRecipeById("rawon_iga_pratama");
  const nasiLiwet = getRecipeById("nasi_liwet_salmon_pratama");
  const esNaga = getRecipeById("es_naga_draken_pratama");
  assert.equal(kopiPratama.unlockCostPd, 0);
  assert.equal(rawonPratama.unlockCostPd, 80);
  assert.equal(nasiLiwet.unlockCostPd, 120);
  assert.equal(esNaga.unlockCostPd, 160);

  assert.equal(
    checkRecipeAccess({ level: 4, pratamaUnlocked: false }, kopiPratama).reason,
    "PRATAMA_LOCKED",
  );
  assert.equal(
    checkRecipeAccess(
      { level: 4, pratamaUnlocked: true, branch: "desa_sukamaju" },
      kopiPratama,
    ).reason,
    "WRONG_BRANCH",
  );
  assert.equal(
    checkRecipeAccess(
      {
        level: 4,
        pratamaUnlocked: true,
        branch: "kota_pratama",
        unlockedRecipes: ["kopi_arabika_pratama"],
      },
      kopiPratama,
    ).allowed,
    true,
  );
  assert.equal(
    checkRecipeAccess(
      {
        level: 4,
        pratamaUnlocked: true,
        branch: "kota_pratama",
        unlockedRecipes: ["kopi_arabika_pratama"],
      },
      rawonPratama,
    ).reason,
    "RECIPE_PURCHASE_REQUIRED",
  );
  assert.equal(
    checkRecipeAccess(
      {
        level: 4,
        pratamaUnlocked: true,
        branch: "kota_pratama",
        unlockedRecipes: ["kopi_arabika_pratama", "rawon_iga_pratama"],
      },
      rawonPratama,
    ).allowed,
    true,
  );

  // 3D Map POI sync check
  const sukamajuCafe = REGIONS.desa_sukamaju.pois.find(
    (p) => p.id === "kedai_sukamaju",
  );
  assert.ok(sukamajuCafe, "POI kedai_sukamaju harus ada di desa_sukamaju");
  const pratamaCafe = REGIONS.kota_pratama.pois.find(
    (p) => p.id === "kafe_laras",
  );
  assert.ok(pratamaCafe, "POI kafe_laras harus ada di kota_pratama");
  assert.equal(pratamaCafe.name, "Kopitiam & Kafe Laras Pratama");
  assert.equal(/neo-cyber|neon/i.test(pratamaCafe.atmosphere), false);

  // NotificationCenter PD idle check
  const readiness = await notificationCenter.aggregateUserReadiness(
    "123456789012345678",
    null,
    {
      profile: { cooldowns: { daily_streak: 1, daily: Date.now() } },
      survivalData: { stamina: 50 },
      prefs: { ...notificationCenter.DEFAULT_PREFS },
      questData: null,
      cafeData: {
        cafeName: "Kedai Ryaa",
        level: 4,
        reputation: 240,
        branch: "kota_pratama",
        pratamaUnlocked: true,
        activeDishes: { kopi_arabika_pratama: 3 },
        uncollectedPd: 25,
        lastCollectedAt: new Date(),
      },
    },
  );
  assert.equal(readiness.cafe.currency, "PD");
  assert.equal(readiness.cafe.ready, true);
  assert.ok(readiness.cafe.totalRevenue >= 25);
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
