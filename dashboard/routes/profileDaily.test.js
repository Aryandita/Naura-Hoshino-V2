"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  claimGlobalDaily,
  COOLDOWN_MS,
  REWARD_TABLE,
} = require("../../src/domain/dailyClaim");
const cacheManager = require("../../src/managers/cacheManager");
const createUserRouter = require("./user");

function findRouteHandler(router, method, routePath) {
  const layer = router.stack.find(
    (entry) =>
      entry.route &&
      entry.route.path === routePath &&
      entry.route.methods[method.toLowerCase()],
  );
  if (!layer) return null;
  return layer.route.stack.map((s) => s.handle);
}

async function runHandlers(handlers, req, res) {
  let idx = 0;
  async function next(err) {
    if (err) throw err;
    const fn = handlers[idx++];
    if (!fn) return;
    await fn(req, res, next);
  }
  await next();
}

function createReqRes(options = {}) {
  let statusCode = 200;
  let jsonBody = null;
  const req = {
    method: "POST",
    body: options.body || {},
    query: options.query || {},
    params: options.params || {},
    user: options.user || null,
    isAuthenticated: () => Boolean(options.user),
  };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      jsonBody = data;
      return this;
    },
  };
  return {
    req,
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
  };
}

test("POST /api/profile/daily menolak permintaan tamu dengan HTTP 401", async () => {
  const router = createUserRouter({
    users: { cache: new Map(), fetch: async () => null },
    user: { displayAvatarURL: () => "" },
  });
  const handlers = findRouteHandler(router, "post", "/api/profile/daily");
  assert.ok(handlers, "Route POST /api/profile/daily harus terdaftar");

  const { req, res, getStatus, getJson } = createReqRes({ user: null });
  await runHandlers(handlers, req, res);

  assert.equal(getStatus(), 401);
  assert.equal(getJson()?.success, false);
});

test("POST /api/profile/daily mengklaim reward harian SC+XP dan menolak klik ulang selama cooldown", async (t) => {
  const userId = "888888888888888888";
  const originals = {
    getUserProfile: cacheManager.getUserProfile,
    incrementUserSurvival: cacheManager.incrementUserSurvival,
    incrementUserProfile: cacheManager.incrementUserProfile,
    mutateUserProfileJson: cacheManager.mutateUserProfileJson,
    updateUserProfile: cacheManager.updateUserProfile,
    smartInvalidateUserCanvas: cacheManager.smartInvalidateUserCanvas,
    withLock: cacheManager.withLock,
  };

  const state = {
    profile: {
      userId,
      language: "id",
      cooldowns: {},
      inventory: [],
      leveling_xp: 0,
    },
    survival: {
      sukamajuCoins: 500,
      scholarshipVouchers: 0,
    },
  };

  let lockTail = Promise.resolve();
  cacheManager.withLock = async (_key, _ttl, workFn) => {
    const prev = lockTail;
    let release;
    lockTail = new Promise((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await workFn();
    } finally {
      release();
    }
  };
  cacheManager.getUserProfile = async () => ({
    ...state.profile,
    cooldowns: { ...state.profile.cooldowns },
  });
  cacheManager.incrementUserSurvival = async (_uid, field, amount) => {
    state.survival[field] = (state.survival[field] || 0) + Number(amount);
    return { ok: true };
  };
  cacheManager.incrementUserProfile = async (_uid, field, amount) => {
    state.profile[field] = (state.profile[field] || 0) + Number(amount);
    return { ok: true };
  };
  cacheManager.mutateUserProfileJson = async (_uid, field, mutator) => {
    state.profile[field] = mutator({ ...(state.profile[field] || {}) });
    return { ok: true };
  };
  cacheManager.updateUserProfile = async (_uid, patch) => {
    Object.assign(state.profile, patch);
    return { ok: true };
  };
  cacheManager.smartInvalidateUserCanvas = () => {};

  t.after(() => {
    Object.assign(cacheManager, originals);
  });

  const router = createUserRouter({
    users: { cache: new Map(), fetch: async () => null },
    user: { displayAvatarURL: () => "" },
  });
  const handlers = findRouteHandler(router, "post", "/api/profile/daily");

  // Klaim pertama berhasil sesuai Day 1 REWARD_TABLE
  const first = createReqRes({ user: { id: userId, username: "Tester" } });
  await runHandlers(handlers, first.req, first.res);
  assert.equal(first.getStatus(), 200);
  const firstBody = first.getJson();
  assert.equal(firstBody.success, true);
  assert.equal(firstBody.amount, REWARD_TABLE[0].sukamajuCoins);
  assert.equal(firstBody.currency, "SC");
  assert.equal(firstBody.xp, REWARD_TABLE[0].xp);
  assert.equal(firstBody.streak, 1);
  assert.equal(
    state.survival.sukamajuCoins,
    500 + REWARD_TABLE[0].sukamajuCoins,
  );

  // Klik ulang langsung ditolak cooldown (HTTP 400) tanpa menggandakan hadiah
  const second = createReqRes({ user: { id: userId, username: "Tester" } });
  await runHandlers(handlers, second.req, second.res);
  assert.equal(second.getStatus(), 400);
  const secondBody = second.getJson();
  assert.equal(secondBody.success, false);
  assert.equal(secondBody.code, "DAILY_COOLDOWN");
  assert.ok(
    secondBody.remainingMs > 0 && secondBody.remainingMs <= COOLDOWN_MS,
  );
  assert.equal(
    state.survival.sukamajuCoins,
    500 + REWARD_TABLE[0].sukamajuCoins,
  );
});

test("claimGlobalDaily memproses klaim paralel secara berurutan lewat lock", async (t) => {
  const userId = "999999999999999999";
  const originals = {
    getUserProfile: cacheManager.getUserProfile,
    incrementUserSurvival: cacheManager.incrementUserSurvival,
    incrementUserProfile: cacheManager.incrementUserProfile,
    mutateUserProfileJson: cacheManager.mutateUserProfileJson,
    updateUserProfile: cacheManager.updateUserProfile,
    smartInvalidateUserCanvas: cacheManager.smartInvalidateUserCanvas,
    withLock: cacheManager.withLock,
  };

  let coins = 0;
  let cooldowns = {};
  let lockTail = Promise.resolve();
  cacheManager.withLock = async (_key, _ttl, workFn) => {
    const prev = lockTail;
    let release;
    lockTail = new Promise((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await workFn();
    } finally {
      release();
    }
  };
  cacheManager.getUserProfile = async () => ({
    userId,
    cooldowns: { ...cooldowns },
    inventory: [],
  });
  cacheManager.incrementUserSurvival = async (_uid, field, amount) => {
    if (field === "sukamajuCoins") coins += amount;
    return { ok: true };
  };
  cacheManager.incrementUserProfile = async () => ({ ok: true });
  cacheManager.mutateUserProfileJson = async (_uid, _field, mutator) => {
    cooldowns = mutator({ ...cooldowns });
    return { ok: true };
  };
  cacheManager.updateUserProfile = async () => ({ ok: true });
  cacheManager.smartInvalidateUserCanvas = () => {};

  t.after(() => {
    Object.assign(cacheManager, originals);
  });

  const [r1, r2] = await Promise.all([
    claimGlobalDaily(userId, 1_700_000_000_000),
    claimGlobalDaily(userId, 1_700_000_000_050),
  ]);

  assert.equal(r1.ok, true);
  assert.equal(r2.ok, false);
  assert.equal(r2.reason, "COOLDOWN");
  assert.equal(coins, REWARD_TABLE[0].sukamajuCoins);
});

test("profile.js dan economy.js tidak lagi memanggil endpoint fiktif /api/profile/work atau /api/economy/work", () => {
  const root = path.resolve(__dirname, "..");
  const profileJs = fs.readFileSync(
    path.join(root, "src/js/pages/profile.js"),
    "utf8",
  );
  const economyJs = fs.readFileSync(
    path.join(root, "src/js/pages/economy.js"),
    "utf8",
  );

  assert.doesNotMatch(profileJs, /\/api\/profile\/work/);
  assert.doesNotMatch(economyJs, /\/api\/economy\/(daily|work)/);
  assert.match(profileJs, /\/api\/profile\/daily/);
  assert.match(economyJs, /\/api\/profile\/daily/);
  assert.match(profileJs, /\/survival work/);
  assert.match(economyJs, /\/survival work/);
});

test("dailyButtons.js mendelegasikan klaim ke claimGlobalDaily yang memakai withDistributedLock", () => {
  const root = path.resolve(__dirname, "../..");
  const dailyButtonsSrc = fs.readFileSync(
    path.join(root, "src/interactions/buttons/dailyButtons.js"),
    "utf8",
  );
  const dailyClaimSrc = fs.readFileSync(
    path.join(root, "src/domain/dailyClaim.js"),
    "utf8",
  );
  assert.match(dailyButtonsSrc, /claimGlobalDaily\(\s*userId\s*,\s*now\s*\)/);
  assert.match(
    dailyClaimSrc,
    /withLock\(\s*`daily:\$\{userId\}`\s*,\s*10_?000\s*,\s*async\s*\(\)/,
  );
});
