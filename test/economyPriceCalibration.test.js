"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const shopStock = require("../src/survival/data/shopStock");
const { SHOPS } = require("../src/survival/data/shopkeepers");
const marketStock = require("../src/survival/helpers/marketStock");
const { BANNERS, getBannerPool } = require("../src/survival/data/gachaBanners");
const { ARCADE_SHOP_ITEMS } = require("../src/arcade/arcadeShop");
const {
  formatSellCatalogBody,
  buildSellConfirmPayload,
} = require("../src/survival/helpers/shopCatalogView");
const {
  normalizeRoleShopCurrency,
} = require("../src/interactions/buttons/roleshop");
const currencyHelper = require("../src/survival/engines/currency");

function loadMarketStockWithMocks({
  profile,
  survival,
  liveInventory,
  balance = 5000,
}) {
  const originalLoad = Module._load;
  const calls = {
    currentInventory: liveInventory,
    currentBalance: balance,
    charges: [],
    rewards: [],
    updateUserSurvival: [],
  };

  const mockCacheManager = {
    async getUserProfile() {
      return profile;
    },
    async getUserSurvival() {
      return survival;
    },
    async mutateUserProfileJson(_userId, field, mutator) {
      assert.equal(field, "inventory");
      const next = await mutator(calls.currentInventory);
      calls.currentInventory = next;
      return { ok: true, value: next };
    },
    async updateUserSurvival(userId, patch) {
      calls.updateUserSurvival.push({ userId, patch });
      return true;
    },
  };

  const mockCurrency = {
    FRAGMENT: "fragment",
    COIN: "coin",
    COUPON: "coupon",
    byKind(kind) {
      return kind;
    },
    balanceOf() {
      return calls.currentBalance;
    },
    async charge(_kind, _holders, amount) {
      if (calls.currentBalance < amount) return null;
      calls.currentBalance -= amount;
      calls.charges.push(amount);
      return calls.currentBalance;
    },
    async reward(_kind, _holders, amount) {
      calls.currentBalance += amount;
      calls.rewards.push(amount);
      return calls.currentBalance;
    },
  };

  const marketPath = require.resolve("../src/survival/helpers/marketStock");
  delete require.cache[marketPath];
  try {
    Module._load = function (request, parent, isMain) {
      if (parent && parent.filename === marketPath) {
        if (request === "../../managers/cacheManager") return mockCacheManager;
        if (request === "../engines/currency") return mockCurrency;
      }
      return originalLoad.call(this, request, parent, isMain);
    };
    return { market: require("../src/survival/helpers/marketStock"), calls };
  } finally {
    Module._load = originalLoad;
    delete require.cache[marketPath];
  }
}

function loadArcadeShopWithMocks({ balance = 2000, inventory = [] }) {
  const originalLoad = Module._load;
  const state = {
    balance,
    inventory: [...inventory],
    vbGained: 0,
    debits: [],
  };

  const mockCacheManager = {
    async getUserProfile() {
      return {
        userId: "u1",
        medaliPermainan: state.balance,
        inventory: state.inventory,
      };
    },
    async incrementUserSurvival(_userId, delta) {
      state.vbGained += Number(delta.scholarshipVouchers || 0);
      return true;
    },
  };

  const mockInventoryHelper = {
    safeParseInventory(inv) {
      return Array.isArray(inv) ? inv : [];
    },
    async addItemsAtomic(_userId, entry) {
      state.inventory.push(entry);
      return { ok: true, inventory: state.inventory };
    },
  };

  const mockTx = {
    async executeAtomicPayment({ amount, currency, action }) {
      assert.equal(currency, "medaliPermainan");
      if (state.balance < amount) {
        return { ok: false, reason: "insufficient" };
      }
      state.balance -= amount;
      state.debits.push(amount);
      await action();
      return { ok: true };
    },
  };

  const shopPath = require.resolve("../src/arcade/arcadeShop");
  delete require.cache[shopPath];
  try {
    Module._load = function (request, parent, isMain) {
      if (parent && parent.filename === shopPath) {
        if (request === "../managers/cacheManager") return mockCacheManager;
        if (request === "../survival/engines/inventoryHelper")
          return mockInventoryHelper;
        if (request === "../utils/transactionHelper") return mockTx;
      }
      return originalLoad.call(this, request, parent, isMain);
    };
    return { arcadeShop: require("../src/arcade/arcadeShop"), state };
  } finally {
    Module._load = originalLoad;
    delete require.cache[shopPath];
  }
}

test("nol arbitrase beli->jual di seluruh 7 toko regional SC & pasar desa (termasuk Midas 1.5x)", () => {
  const leaks = [];

  for (const [loc, shopCfg] of Object.entries(shopStock.REGIONAL_STOCK)) {
    const shopMeta = SHOPS[loc] || { currency: "fragment" };
    if (shopMeta.currency !== "fragment") continue;
    for (const [cat, list] of Object.entries(shopCfg)) {
      for (const spec of list) {
        const item = shopStock.findItem(spec.id);
        if (!item) continue;
        const sell = marketStock.baseSellPrice(item);
        const midasSell = Math.floor(sell * 1.5);
        if (sell >= spec.price || midasSell >= spec.price) {
          leaks.push({
            loc,
            cat,
            id: spec.id,
            buy: spec.price,
            sell,
            midasSell,
          });
        }
      }
    }
  }

  for (const cat of Object.keys(marketStock.CATEGORIES)) {
    for (const it of marketStock.poolFor(cat, {})) {
      const sell = marketStock.baseSellPrice(it);
      const midasSell = Math.floor(sell * 1.5);
      if (sell >= it.finalPrice || midasSell >= it.finalPrice) {
        leaks.push({
          loc: "market",
          cat,
          id: it.id,
          buy: it.finalPrice,
          sell,
          midasSell,
        });
      }
    }
  }

  assert.deepEqual(leaks, []);
});

test("seluruh item REGIONAL_STOCK dan PROPERTIES memiliki deskripsi utuh dan harga valid", () => {
  for (const [loc, shopCfg] of Object.entries(shopStock.REGIONAL_STOCK)) {
    for (const list of Object.values(shopCfg)) {
      for (const spec of list) {
        const base =
          shopStock.findItem(spec.id) || shopStock.propertyById(spec.id);
        assert.ok(base, `Item ${spec.id} di ${loc} harus ada di katalog`);
        assert.ok(
          typeof base.description === "string" &&
            base.description.trim().length > 0,
          `Item ${spec.id} di ${loc} harus punya deskripsi`,
        );
        assert.ok(
          Number.isSafeInteger(spec.price) && spec.price > 0,
          `Harga ${spec.id} di ${loc} harus positif`,
        );
      }
    }
  }
});

test("marketStock.buy & sell mendukung jumlah massal dan kompatibilitas boolean", async () => {
  const { market, calls } = loadMarketStockWithMocks({
    profile: { inventory: [] },
    survival: { userId: "u1" },
    liveInventory: [{ id: "apple", name: "Apel", amount: 5 }],
    balance: 10000,
  });

  const apple = market.poolFor("consumable").find((it) => it.id === "apple");
  const bulkBuy = await market.buy("u1", "apple", apple.finalPrice, 5);
  assert.equal(bulkBuy.ok, true);
  assert.equal(bulkBuy.quantity, 5);
  assert.equal(bulkBuy.price, apple.finalPrice * 5);

  const clampedBuy = await market.buy("u1", "prop_gudang", 1500, 10);
  assert.equal(clampedBuy.ok, true);
  assert.equal(clampedBuy.quantity, 1);
  assert.equal(clampedBuy.price, 1500);

  const sell3 = await market.sell("u1", "apple", 3);
  assert.equal(sell3.ok, true);
  assert.equal(sell3.qty, 3);
  assert.equal(sell3.left, 7);

  const sell1 = await market.sell("u1", "apple", false);
  assert.equal(sell1.ok, true);
  assert.equal(sell1.qty, 1);
  assert.equal(sell1.left, 6);

  const sellAll = await market.sell("u1", "apple", true);
  assert.equal(sellAll.ok, true);
  assert.equal(sellAll.qty, 6);
  assert.equal(sellAll.left, 0);
  assert.equal(calls.rewards.length, 3);
});

test("gachaBanners mencakup 4 mata uang (SC, PD, VB, BA) dengan pool tidak kosong", async () => {
  const expected = [
    ["gold", "fragment"],
    ["standard", "coin"],
    ["premium", "coupon"],
    ["adisha", "diamond"],
  ];

  for (const [id, currency] of expected) {
    assert.ok(BANNERS[id], `Banner ${id} harus tersedia`);
    assert.equal(BANNERS[id].currency, currency);
    const data = await getBannerPool(id);
    assert.ok(data, `Pool ${id} harus valid`);
    for (const rate of BANNERS[id].rates) {
      assert.ok(
        Array.isArray(data.pool[rate.rarity]) &&
          data.pool[rate.rarity].length > 0,
        `Pool ${id}:${rate.rarity} tidak boleh kosong`,
      );
    }
  }
});

test("arcadeShop valid dan buyArcadePrize memotong MP atomik serta memblokir duplikat banner", async () => {
  assert.ok(ARCADE_SHOP_ITEMS.length >= 12);
  for (const item of ARCADE_SHOP_ITEMS) {
    assert.ok(item.name && item.description && item.price > 0);
  }

  const { arcadeShop, state } = loadArcadeShopWithMocks({
    balance: 2500,
    inventory: [{ id: "banner_cyberpunk", name: "Banner", amount: 1 }],
  });

  const vbRes = await arcadeShop.buyArcadePrize({
    userId: "u1",
    prizeId: "arcade_vb_1",
    quantity: 2,
  });
  assert.equal(vbRes.ok, true);
  assert.equal(state.vbGained, 2);
  assert.equal(state.balance, 1700);

  const dupRes = await arcadeShop.buyArcadePrize({
    userId: "u1",
    prizeId: "banner_cyberpunk",
    quantity: 1,
  });
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.reason, "already_owned");

  const itemRes = await arcadeShop.buyArcadePrize({
    userId: "u1",
    prizeId: "boba_tea",
    quantity: 3,
  });
  assert.equal(itemRes.ok, true);
  assert.equal(state.balance, 1580);
});

test("normalizeRoleShopCurrency mendukung alias sc/nsf, coin/pd, dan coupon/vb", () => {
  assert.equal(normalizeRoleShopCurrency("sc").currency.field, "sukamajuCoins");
  assert.equal(
    normalizeRoleShopCurrency("nsf").currency.field,
    "sukamajuCoins",
  );
  assert.equal(
    normalizeRoleShopCurrency("coin").currency.field,
    "pratamaDollars",
  );
  assert.equal(
    normalizeRoleShopCurrency("pd").currency.field,
    "pratamaDollars",
  );
  assert.equal(
    normalizeRoleShopCurrency("coupon").currency.field,
    "scholarshipVouchers",
  );
  assert.equal(
    normalizeRoleShopCurrency("vb").currency.field,
    "scholarshipVouchers",
  );
  assert.equal(normalizeRoleShopCurrency("unknown"), null);
});

test("formatSellCatalogBody & buildSellConfirmPayload menampilkan deskripsi utuh dan jumlah jual", () => {
  const sample = {
    id: "apple",
    name: "Apel Segar",
    description: "Buah segar kebun Sukamaju untuk mengganjal lapar.",
    amount: 7,
    unitPrice: 6,
    category: "consumable",
  };
  const body = formatSellCatalogBody({
    pageItems: [sample],
    currencyShort: "SC",
    page: 0,
    totalPages: 1,
  });
  assert.ok(body.includes("[1]"));
  assert.ok(body.includes("Buah segar kebun Sukamaju"));
  assert.ok(body.includes("6 SC**/unit"));

  const payload = buildSellConfirmPayload({
    accentColorHex: "#22c55e",
    npc: null,
    authorLabel: "Pasar Desa",
    shopName: "Warung Pak Damar",
    item: sample,
    unitPrice: 6,
    ownedCount: 7,
    quantity: 4,
    currency: currencyHelper.byKind(currencyHelper.FRAGMENT),
    balance: 100,
    confirmCustomId: "market_sell_confirm",
    backCustomId: "market_sell_init",
    closeCustomId: "market_close",
  });
  const json = JSON.stringify(payload);
  assert.ok(json.includes("Konfirmasi Penjualan"));
  assert.ok(json.includes("Konfirmasi Jual (4x)"));
  assert.ok(json.includes("+24"));
});
