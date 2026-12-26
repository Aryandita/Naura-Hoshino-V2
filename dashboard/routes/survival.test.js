"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const createSurvivalRouter = require("./survival");
const cacheManager = require("../../src/managers/cacheManager");

const USER_ID = "888888888888888888";

function findRoute(router, method, routePath) {
  return router.stack.find(
    (layer) =>
      layer.route &&
      layer.route.path === routePath &&
      layer.route.methods[method.toLowerCase()],
  );
}

function createReqRes(body = {}) {
  let statusCode = 200;
  let jsonBody = null;
  const req = {
    method: "POST",
    body,
    query: {},
    params: {},
    session: {},
    user: { id: USER_ID, username: "SurvivalTester", avatar: null },
    isAuthenticated: () => true,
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

async function invokeRoute(route, req, res) {
  let index = 0;
  async function next(error) {
    if (error) throw error;
    const layer = route.route.stack[index++];
    if (!layer) return;
    await layer.handle(req, res, next);
  }
  await next();
}

test("Adisha map omits guest vitals and reports a data failure without substituting guest state", async (t) => {
  const load = t.mock.method(cacheManager, "getUserSurvival", async () => null);
  t.mock.method(cacheManager, "getUserProfile", async () => ({
    pratamaDollars: 0,
  }));
  const route = findRoute(
    createSurvivalRouter(),
    "GET",
    "/world/player-status",
  );
  const guest = createReqRes();
  guest.req.isAuthenticated = () => false;
  await invokeRoute(route, guest.req, guest.res);
  assert.equal(guest.getJson().player.isLoggedIn, false);
  assert.equal(guest.getJson().player.sukamajuCoins, undefined);
  assert.equal(guest.getJson().player.hp, undefined);
  assert.equal(load.mock.callCount(), 0);

  const unavailable = createReqRes();
  await invokeRoute(route, unavailable.req, unavailable.res);
  assert.equal(unavailable.getStatus(), 503);
  assert.equal(unavailable.getJson().player, undefined);

  t.mock.method(cacheManager, "withLock", async (_key, _ttl, work) => work());
  const write = t.mock.method(
    cacheManager,
    "updateUserSurvival",
    async () => true,
  );
  const work = findRoute(createSurvivalRouter(), "POST", "/world/work");
  const lostConnection = createReqRes({
    areaId: "desa_sukamaju",
    locationId: "kebun",
  });
  await invokeRoute(work, lostConnection.req, lostConnection.res);
  assert.equal(lostConnection.getStatus(), 503);
  assert.equal(write.mock.callCount(), 0);

  const online = createReqRes();
  load.mock.mockImplementation(async () => ({
    survival_level: 7,
    hp: 0,
    stamina: 0,
    thirst: 0,
    hunger: 0,
    sukamajuCoins: 0,
    starFragments: 99,
    scholarshipVouchers: 0,
    coupons: 9,
  }));
  await invokeRoute(route, online.req, online.res);
  assert.equal(online.getJson().player.level, 7);
  assert.equal(online.getJson().player.hp, 0);
  assert.equal(online.getJson().player.sukamajuCoins, 0);
  assert.equal(online.getJson().player.scholarshipVouchers, 0);
});

function installCacheFakes(t, initialState) {
  const originals = {
    getUserSurvival: cacheManager.getUserSurvival,
    getUserProfile: cacheManager.getUserProfile,
    updateUserSurvival: cacheManager.updateUserSurvival,
    updateUserProfile: cacheManager.updateUserProfile,
    incrementUserSurvival: cacheManager.incrementUserSurvival,
    incrementUserProfile: cacheManager.incrementUserProfile,
    debitUserSurvival: cacheManager.debitUserSurvival,
    debitUserProfile: cacheManager.debitUserProfile,
    mutateUserSurvivalJson: cacheManager.mutateUserSurvivalJson,
    withLock: cacheManager.withLock,
  };

  const state = {
    survival: {
      hp: 50,
      stamina: 50,
      hunger: 50,
      thirst: 50,
      sukamajuCoins: 0,
      scholarshipVouchers: 0,
      vehicle: null,
      strength: 10,
      intelligence: 10,
      agility: 10,
      charisma: 10,
      luck: 10,
      ...initialState.survival,
    },
    profile: {
      pratamaDollars: 0,
      ...initialState.profile,
    },
  };

  let lockTail = Promise.resolve();
  cacheManager.withLock = async (_key, _ttl, workFn) => {
    const previous = lockTail;
    let release;
    lockTail = new Promise((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await workFn();
    } finally {
      release();
    }
  };

  cacheManager.getUserSurvival = async () => ({ ...state.survival });
  cacheManager.getUserProfile = async () => ({ ...state.profile });
  cacheManager.updateUserSurvival = async (_userId, patch) => {
    assert.equal(
      Object.hasOwn(patch, "sukamajuCoins") ||
        Object.hasOwn(patch, "scholarshipVouchers"),
      false,
      "Saldo survival tidak boleh ditulis absolut lewat updateUserSurvival",
    );
    Object.assign(state.survival, patch);
    return true;
  };
  cacheManager.updateUserProfile = async (_userId, patch) => {
    assert.equal(
      Object.hasOwn(patch, "pratamaDollars"),
      false,
      "Saldo profil tidak boleh ditulis absolut lewat updateUserProfile",
    );
    Object.assign(state.profile, patch);
    return true;
  };
  cacheManager.incrementUserSurvival = async (_userId, deltas) => {
    for (const [field, amount] of Object.entries(deltas)) {
      state.survival[field] =
        Number(state.survival[field] || 0) + Number(amount);
    }
    return { ...state.survival };
  };
  cacheManager.incrementUserProfile = async (_userId, deltas) => {
    for (const [field, amount] of Object.entries(deltas)) {
      state.profile[field] = Number(state.profile[field] || 0) + Number(amount);
    }
    return { ...state.profile };
  };
  cacheManager.debitUserSurvival = async (_userId, field, amount) => {
    if (Number(state.survival[field] || 0) < amount) {
      return { ok: false, reason: "insufficient" };
    }
    state.survival[field] -= amount;
    return { ok: true, amount };
  };
  cacheManager.debitUserProfile = async (_userId, field, amount) => {
    if (Number(state.profile[field] || 0) < amount) {
      return { ok: false, reason: "insufficient" };
    }
    state.profile[field] -= amount;
    return { ok: true, amount };
  };
  cacheManager.mutateUserSurvivalJson = async (_userId, field, mutator) => {
    const nextValue = await mutator(state.survival[field]);
    if (nextValue === null || nextValue === undefined) {
      return { ok: false };
    }
    state.survival[field] = nextValue;
    return { ok: true, value: nextValue };
  };

  t.after(() => {
    Object.assign(cacheManager, originals);
  });

  return state;
}

test("Dashboard Survival: seluruh route mutasi menolak request tanpa autentikasi", async () => {
  const router = createSurvivalRouter();
  const paths = [
    "/territory/claim",
    "/world/roam",
    "/world/work",
    "/world/shop/buy",
    "/world/vehicle/buy",
    "/world/vehicle/sell",
  ];

  for (const routePath of paths) {
    const route = findRoute(router, "post", routePath);
    assert.ok(route, `POST ${routePath} harus terdaftar`);
    assert.ok(
      route.route.stack.length >= 2,
      `POST ${routePath} harus memiliki middleware autentikasi sebelum handler`,
    );

    const request = createReqRes();
    request.req.user = null;
    request.req.isAuthenticated = () => false;
    let nextCalled = false;
    await route.route.stack[0].handle(request.req, request.res, () => {
      nextCalled = true;
    });

    assert.equal(
      nextCalled,
      false,
      `POST ${routePath} tidak boleh meneruskan request guest`,
    );
    assert.equal(
      request.getStatus(),
      401,
      `POST ${routePath} harus membalas HTTP 401`,
    );
    assert.equal(request.getJson()?.success, false);
  }
});

test("Dashboard Survival: dua pembelian paralel tidak dapat memakai saldo yang sama", async (t) => {
  const state = installCacheFakes(t, {
    survival: { sukamajuCoins: 20 },
  });
  const router = createSurvivalRouter();
  const route = findRoute(router, "post", "/world/shop/buy");
  const first = createReqRes({
    areaId: "desa_sukamaju",
    locationId: "warung",
    itemId: "nasi_goreng",
  });
  const second = createReqRes({
    areaId: "desa_sukamaju",
    locationId: "warung",
    itemId: "nasi_goreng",
  });

  await Promise.all([
    invokeRoute(route, first.req, first.res),
    invokeRoute(route, second.req, second.res),
  ]);

  const responses = [first, second];
  assert.equal(
    responses.filter((entry) => entry.getJson()?.success === true).length,
    1,
    "Hanya satu pembelian boleh berhasil",
  );
  assert.equal(
    responses.filter((entry) => entry.getStatus() === 400).length,
    1,
    "Pembelian kedua harus ditolak karena saldo sudah terpotong",
  );
  assert.equal(state.survival.sukamajuCoins, 5);
});

test("Dashboard Survival: dua pembelian kendaraan paralel hanya mendebit sekali", async (t) => {
  const state = installCacheFakes(t, {
    survival: { sukamajuCoins: 4600, vehicle: null },
  });
  const router = createSurvivalRouter();
  const route = findRoute(router, "post", "/world/vehicle/buy");
  const first = createReqRes({ vehicleId: "motor_bebek_sukamaju" });
  const second = createReqRes({ vehicleId: "motor_bebek_sukamaju" });

  await Promise.all([
    invokeRoute(route, first.req, first.res),
    invokeRoute(route, second.req, second.res),
  ]);

  const responses = [first, second];
  assert.equal(
    responses.filter((entry) => entry.getJson()?.success === true).length,
    1,
    "Hanya satu pembelian kendaraan boleh berhasil",
  );
  assert.equal(
    responses.filter((entry) => entry.getStatus() === 400).length,
    1,
    "Pembelian kedua harus ditolak setelah kendaraan pertama tersimpan",
  );
  assert.equal(state.survival.vehicle, "motor_bebek_sukamaju");
  assert.equal(state.survival.sukamajuCoins, 100);
});

test("Dashboard Survival: hasil penyimpanan kendaraan yang tidak pasti tidak memicu refund", async (t) => {
  const state = installCacheFakes(t, {
    survival: { sukamajuCoins: 4600, vehicle: null },
  });
  let refunds = 0;
  cacheManager.updateUserSurvival = async (_id, patch) => {
    Object.assign(state.survival, patch);
    return false;
  };
  cacheManager.incrementUserSurvival = async () => {
    refunds++;
    return true;
  };
  const route = findRoute(createSurvivalRouter(), "post", "/world/vehicle/buy");
  const request = createReqRes({ vehicleId: "motor_bebek_sukamaju" });
  await invokeRoute(route, request.req, request.res);
  assert.equal(request.getStatus(), 409);
  assert.equal(request.getJson().code, "TRANSACTION_UNCONFIRMED");
  assert.match(request.getJson().reference, /^[a-f0-9-]{36}$/);
  assert.ok(request.getJson().error.includes(request.getJson().reference));
  assert.equal(state.survival.vehicle, "motor_bebek_sukamaju");
  assert.equal(state.survival.sukamajuCoins, 100);
  assert.equal(refunds, 0);
});

test("Dashboard Survival: error debit tidak dianggap saldo kurang", async (t) => {
  installCacheFakes(t, { survival: { sukamajuCoins: 20 } });
  cacheManager.debitUserSurvival = async () => ({ ok: false, reason: "error" });
  const route = findRoute(createSurvivalRouter(), "post", "/world/shop/buy");
  const request = createReqRes({
    areaId: "desa_sukamaju",
    locationId: "warung",
    itemId: "nasi_goreng",
  });
  await invokeRoute(route, request.req, request.res);
  assert.equal(request.getStatus(), 409);
  assert.equal(request.getJson().code, "TRANSACTION_UNCONFIRMED");
  assert.match(request.getJson().reference, /^[a-f0-9-]{36}$/);
  assert.ok(request.getJson().error.includes(request.getJson().reference));
});

test("Dashboard Survival: dua penjualan kendaraan paralel hanya memberi satu refund", async (t) => {
  const state = installCacheFakes(t, {
    survival: {
      sukamajuCoins: 0,
      vehicle: "motor_bebek_sukamaju",
    },
  });
  const router = createSurvivalRouter();
  const route = findRoute(router, "post", "/world/vehicle/sell");
  const first = createReqRes();
  const second = createReqRes();

  await Promise.all([
    invokeRoute(route, first.req, first.res),
    invokeRoute(route, second.req, second.res),
  ]);

  const responses = [first, second];
  assert.equal(
    responses.filter((entry) => entry.getJson()?.success === true).length,
    1,
    "Hanya satu penjualan boleh berhasil",
  );
  assert.equal(
    responses.filter((entry) => entry.getStatus() === 400).length,
    1,
    "Penjualan kedua harus ditolak setelah kendaraan dilepas",
  );
  assert.equal(state.survival.vehicle, null);
  assert.equal(state.survival.sukamajuCoins, 3150);
});

test("Dashboard Survival: pelepasan kendaraan yang tidak pasti tidak langsung dikredit", async (t) => {
  const state = installCacheFakes(t, {
    survival: { sukamajuCoins: 0, vehicle: "motor_bebek_sukamaju" },
  });
  let credits = 0;
  cacheManager.updateUserSurvival = async (_id, patch) => {
    Object.assign(state.survival, patch);
    return false;
  };
  cacheManager.incrementUserSurvival = async () => {
    credits++;
    return true;
  };
  const route = findRoute(
    createSurvivalRouter(),
    "post",
    "/world/vehicle/sell",
  );
  const request = createReqRes();
  await invokeRoute(route, request.req, request.res);
  assert.equal(request.getStatus(), 409);
  assert.equal(request.getJson().code, "TRANSACTION_UNCONFIRMED");
  assert.match(request.getJson().reference, /^[a-f0-9-]{36}$/);
  assert.equal(state.survival.vehicle, null);
  assert.equal(state.survival.sukamajuCoins, 0);
  assert.equal(credits, 0);
});

test("Dashboard Survival: kredit penjualan yang gagal dilaporkan tidak pasti", async (t) => {
  installCacheFakes(t, {
    survival: { sukamajuCoins: 0, vehicle: "motor_bebek_sukamaju" },
  });
  cacheManager.incrementUserSurvival = async () => false;
  const route = findRoute(
    createSurvivalRouter(),
    "post",
    "/world/vehicle/sell",
  );
  const request = createReqRes();
  await invokeRoute(route, request.req, request.res);
  assert.equal(request.getStatus(), 409);
  assert.equal(request.getJson().code, "TRANSACTION_UNCONFIRMED");
});

test("pengguna biasa dapat menjelajah Adisha dari API web dengan akun sesi sendiri", async (t) => {
  const state = installCacheFakes(t, {
    survival: { currentLocation: "desa_sukamaju" },
  });
  const route = findRoute(createSurvivalRouter(), "post", "/world/roam");
  const params = {
    targetAreaId: "desa_sukamaju",
    targetLocationId: "balai_desa",
  };
  const request = createReqRes(params);
  await invokeRoute(route, request.req, request.res);
  assert.equal(request.getStatus(), 200);
  assert.equal(request.getJson().success, true);
  assert.equal(state.survival.rpg_state.currentSubLocation, "balai_desa");
  assert.ok(state.survival.stamina < 50);
});
