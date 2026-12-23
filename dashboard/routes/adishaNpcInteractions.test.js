"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const { registerAdishaNpcRoutes } = require("./adishaNpcInteractions");
const UserNPC = require("../../src/models/UserNPC");
const npcPerksEngine = require("../../src/survival/engines/npcPerksEngine");
const inventoryHelper = require("../../src/survival/engines/inventoryHelper");
const aiEnsembleRouter = require("../../src/ai/aiEnsembleRouter");
const RateLimiter = require("../../src/utils/rateLimiter");

function createFakeRouter() {
  const routes = [];
  const register = (method) => (routePath, ...handlers) => {
    routes.push({ method, path: routePath, handlers });
  };
  return {
    routes,
    get: register("GET"),
    post: register("POST"),
    find(method, routePath) {
      return routes.find((r) => r.method === method && r.path === routePath);
    },
  };
}

async function invoke(route, req) {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  let idx = 0;
  const next = async () => {
    const fn = route.handlers[idx++];
    if (fn) return fn(req, res, next);
  };
  await next();
  return res;
}

describe("Adisha NPC Interactions Routes", () => {
  let router;
  let origFindOne;
  let origFindOrCreate;
  let origGetRel;
  let origCalcDiscount;
  let origTakeItems;
  let origAddItems;
  let origAiGenerate;
  let origConsume;

  const state = {
    bond: null,
    sc: 500,
    pd: 1000,
    vb: 20,
    inv: [{ id: "apple", name: "Apel", amount: 2 }],
    aiCalls: 0,
    aiMode: "ok",
    paidReason: null,
  };

  beforeEach(() => {
    state.bond = {
      affection: 35,
      relationshipLevel: 1,
      lastInteraction: null,
      dailyGifts: 0,
      async save() {},
    };
    state.sc = 500;
    state.pd = 1000;
    state.vb = 20;
    state.inv = [{ id: "apple", name: "Apel", amount: 2 }];
    state.aiCalls = 0;
    state.aiMode = "ok";
    state.paidReason = null;

    origFindOne = UserNPC.findOne;
    origFindOrCreate = UserNPC.findOrCreate;
    origGetRel = npcPerksEngine.getNpcRelationship;
    origCalcDiscount = npcPerksEngine.calculateDiscount;
    origTakeItems = inventoryHelper.takeItemsAtomic;
    origAddItems = inventoryHelper.addItemsAtomic;
    origAiGenerate = aiEnsembleRouter.generate;
    origConsume = RateLimiter.consume;

    UserNPC.findOne = async () => state.bond;
    UserNPC.findOrCreate = async () => [state.bond, false];
    npcPerksEngine.getNpcRelationship = async () => ({
      affection: state.bond.affection,
      level: state.bond.relationshipLevel,
      title: "Teman",
      isMarried: false,
    });
    npcPerksEngine.calculateDiscount = async (_uid, _npcId, price) => {
      const saved = Math.floor(price * 0.1);
      return {
        discountedPrice: Math.max(1, price - saved),
        discountPercent: 10,
        savedAmount: saved,
      };
    };
    inventoryHelper.takeItemsAtomic = async () => ({ ok: true });
    inventoryHelper.addItemsAtomic = async () => ({ ok: true });
    aiEnsembleRouter.generate = async () => {
      state.aiCalls += 1;
      if (state.aiMode === "error") throw new Error("Provider offline");
      return {
        text: "<think>Rencana jawaban</think>Halo kawan! Hari ini udara desa segar sekali.",
        provider: "openrouter",
        model: "google/gemma-4-26b-a4b-it:free",
      };
    };
    RateLimiter.consume = async () => ({ limited: false, retryAfter: 0 });

    const deps = {
      cacheManager: {
        withLock: async (_k, _ttl, fn) => fn(),
        getUserProfile: async () => ({ inventory: state.inv }),
        getUserSurvival: async () => ({ sukamajuCoins: state.sc }),
      },
      requireApiLogin: (req, res, next) => {
        if (!req.isAuthenticated?.() || !req.user) {
          return res.status(401).json({ success: false, error: "Unauthorized" });
        }
        return next();
      },
      runPlayerMutation: async (req, fn) =>
        fn({
          userId: req.user.id,
          displayName: req.user.username || "Tester",
          sukamajuCoins: state.sc,
          pratamaDollars: state.pd,
          scholarshipVouchers: state.vb,
        }),
      runPaidMutation: async ({ currencyType, amount, reason, action }) => {
        state.paidReason = reason;
        if (currencyType === "SC") state.sc -= amount;
        else if (currencyType === "PD") state.pd -= amount;
        else if (currencyType === "VB") state.vb -= amount;
        await action();
        return { ok: true };
      },
      paymentFailure: (p, msg) => ({
        status: 400,
        body: { success: false, error: msg || p.reason },
      }),
      balanceOf: (player, cur) =>
        cur === "PD"
          ? player.pratamaDollars
          : cur === "VB"
            ? player.scholarshipVouchers
            : player.sukamajuCoins,
      freshBalance: async (_uid, cur) =>
        cur === "PD" ? state.pd : cur === "VB" ? state.vb : state.sc,
      strictKeyOf: () => null,
    };

    router = createFakeRouter();
    registerAdishaNpcRoutes(router, deps);
  });

  afterEach(() => {
    UserNPC.findOne = origFindOne;
    UserNPC.findOrCreate = origFindOrCreate;
    npcPerksEngine.getNpcRelationship = origGetRel;
    npcPerksEngine.calculateDiscount = origCalcDiscount;
    inventoryHelper.takeItemsAtomic = origTakeItems;
    inventoryHelper.addItemsAtomic = origAddItems;
    aiEnsembleRouter.generate = origAiGenerate;
    RateLimiter.consume = origConsume;
  });

  it("GET context tamu menampilkan preview toko tanpa data pribadi", async () => {
    const res = await invoke(router.find("GET", "/world/npc/:npcId/context"), {
      params: { npcId: "pak_damar" },
      isAuthenticated: () => false,
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.isLoggedIn, false);
    assert.ok(res.body.shop && res.body.shop.items.length > 0);
    assert.equal(res.body.shop.currencyCode, "SC");
    assert.equal(res.body.giftState.items.length, 0);
  });

  it("GET context login menerapkan diskon relasi dan menyertakan inventory hadiah", async () => {
    const res = await invoke(router.find("GET", "/world/npc/:npcId/context"), {
      params: { npcId: "mbak_rini" },
      isAuthenticated: () => true,
      user: { id: "u1", username: "Ardi" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.isLoggedIn, true);
    assert.equal(res.body.relationship.discountPercent, 10);
    assert.equal(res.body.shop.currencyCode, "PD");
    assert.ok(res.body.shop.items[0].finalPrice < res.body.shop.items[0].basePrice);
    assert.ok(res.body.giftState.items.some((it) => it.id === "apple"));
    assert.ok(res.body.giftState.items.some((it) => it.id === "__coin_gift__"));
  });

  it("POST greet menaikkan afeksi lalu mengenali cooldown", async () => {
    const req = {
      params: { npcId: "kades_tirto" },
      isAuthenticated: () => true,
      user: { id: "u1", username: "Ardi" },
    };
    const first = await invoke(router.find("POST", "/world/npc/:npcId/greet"), req);
    assert.equal(first.statusCode, 200);
    assert.equal(first.body.onCooldown, false);
    assert.ok(first.body.affectionDelta >= 1);

    const second = await invoke(router.find("POST", "/world/npc/:npcId/greet"), req);
    assert.equal(second.statusCode, 200);
    assert.equal(second.body.onCooldown, true);
    assert.equal(second.body.affectionDelta, 0);
  });

  it("POST gift mendukung item inventory dan bingkisan koin SC", async () => {
    const res = await invoke(router.find("POST", "/world/npc/:npcId/gift"), {
      params: { npcId: "ningsih" },
      body: { itemId: "__coin_gift__" },
      isAuthenticated: () => true,
      user: { id: "u1", username: "Ardi" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.currency, "SC");
    assert.equal(res.body.newBalance, 300);
    assert.equal(res.body.giftsToday, 1);
  });

  it("POST shop/buy menolak tamu (401), item palsu (404), dan memproses pembelian dengan diskon", async () => {
    const guestRes = await invoke(
      router.find("POST", "/world/npc/:npcId/shop/buy"),
      {
        params: { npcId: "pak_damar" },
        body: { category: "consumable", itemId: "apple" },
        isAuthenticated: () => false,
      },
    );
    assert.equal(guestRes.statusCode, 401);

    const missingRes = await invoke(
      router.find("POST", "/world/npc/:npcId/shop/buy"),
      {
        params: { npcId: "pak_damar" },
        body: { category: "consumable", itemId: "item_palsu" },
        isAuthenticated: () => true,
        user: { id: "u1", username: "Ardi" },
      },
    );
    assert.equal(missingRes.statusCode, 404);

    const buyRes = await invoke(
      router.find("POST", "/world/npc/:npcId/shop/buy"),
      {
        params: { npcId: "pak_damar" },
        body: { category: "consumable", itemId: "apple" },
        isAuthenticated: () => true,
        user: { id: "u1", username: "Ardi" },
      },
    );
    assert.equal(buyRes.statusCode, 200);
    assert.equal(buyRes.body.success, true);
    assert.equal(buyRes.body.item.discountPercent, 10);
    assert.ok(buyRes.body.item.finalPrice < buyRes.body.item.basePrice);
    assert.ok(buyRes.body.newBalance < 500);
  });

  it("POST chat membersihkan tag think, memvalidasi pesan kosong, dan fallback saat AI error", async () => {
    const emptyRes = await invoke(router.find("POST", "/world/npc/:npcId/chat"), {
      params: { npcId: "kades_tirto" },
      body: { message: "   " },
      isAuthenticated: () => true,
      user: { id: "u1", username: "Ardi" },
    });
    assert.equal(emptyRes.statusCode, 400);

    const okRes = await invoke(router.find("POST", "/world/npc/:npcId/chat"), {
      params: { npcId: "kades_tirto" },
      body: { message: "Apa kabar Pak Kades?" },
      isAuthenticated: () => true,
      user: { id: "u1", username: "Ardi" },
    });
    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.fallback, false);
    assert.equal(okRes.body.reply, "Halo kawan! Hari ini udara desa segar sekali.");

    state.aiMode = "error";
    const fbRes = await invoke(router.find("POST", "/world/npc/:npcId/chat"), {
      params: { npcId: "kades_tirto" },
      body: { message: "Halo lagi!" },
      isAuthenticated: () => true,
      user: { id: "u1", username: "Ardi" },
    });
    assert.equal(fbRes.statusCode, 200);
    assert.equal(fbRes.body.fallback, true);
    assert.ok(fbRes.body.reply.length > 0);
  });

  it("NPC non-relationship tidak menampilkan panel hadiah dan menolak POST gift (400)", async () => {
    const ctxRes = await invoke(
      router.find("GET", "/world/npc/:npcId/context"),
      {
        params: { npcId: "hoshino_neko" },
        isAuthenticated: () => true,
        user: { id: "u1", username: "Ardi" },
      },
    );
    assert.equal(ctxRes.statusCode, 200);
    assert.equal(ctxRes.body.relationship, null);
    assert.equal(ctxRes.body.giftState.items.length, 0);
    assert.equal(ctxRes.body.giftState.maxDailyGifts, 0);

    const giftRes = await invoke(router.find("POST", "/world/npc/:npcId/gift"), {
      params: { npcId: "hoshino_neko" },
      body: { itemId: "__coin_gift__" },
      isAuthenticated: () => true,
      user: { id: "u1", username: "Ardi" },
    });
    assert.equal(giftRes.statusCode, 400);
    assert.match(giftRes.body.error, /hubungan/i);
  });
});
