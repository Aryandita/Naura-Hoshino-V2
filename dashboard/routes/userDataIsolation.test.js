"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  requireSelfOrOwner,
  requireGuildManager,
  MANAGE_GUILD,
} = require("../middleware/auth");
const ticketRoutes = require("./tickets");
const apiRoutes = require("./api");

// Helper membuat mock request & response
function createMockReqRes(options = {}) {
  let statusCode = 200;
  let jsonBody = null;
  let textBody = null;
  const headers = {};

  const req = {
    isAuthenticated: () => Boolean(options.user),
    user: options.user || null,
    body: options.body || {},
    query: options.query || {},
    params: options.params || {},
    path: options.path || "/",
    originalUrl: options.originalUrl || options.path || "/",
    accepts: (type) =>
      options.accepts ? options.accepts.includes(type) : false,
    ...options.reqOverrides,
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
    send(text) {
      textBody = text;
      return this;
    },
    redirect(url) {
      statusCode = 302;
      headers.Location = url;
      return this;
    },
    setHeader(key, val) {
      headers[key] = val;
      return this;
    },
    sendFile(filePath) {
      textBody = `[FILE: ${filePath}]`;
      return this;
    },
  };

  return {
    req,
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getText: () => textBody,
    getHeaders: () => headers,
  };
}

// -----------------------------------------------------------------------------
// 1. Uji Anti-IDOR pada requireSelfOrOwner
// -----------------------------------------------------------------------------
test("Security: requireSelfOrOwner menolak request yang belum login dengan HTTP 401", () => {
  const { req, res, getStatus, getJson } = createMockReqRes({ user: null });
  let nextCalled = false;

  requireSelfOrOwner(req, res, () => {
    nextCalled = true;
  });

  assert.equal(
    nextCalled,
    false,
    "next() tidak boleh dipanggil saat unauthenticated",
  );
  assert.equal(getStatus(), 401);
  assert.equal(getJson()?.success, false);
});

test("profile reads require Discord authentication even with legacy preview parameters", () => {
  for (const query of [{}, { preview: "1" }, { demo: "1" }]) {
    const guest = createMockReqRes({ query, reqOverrides: { method: "GET" } });
    requireSelfOrOwner(guest.req, guest.res, () =>
      assert.fail("Guest is unauthorized"),
    );
    assert.equal(guest.getStatus(), 401);
  }
  const user = { id: "123456789012345678" };
  const live = createMockReqRes({
    user,
    query: { preview: "1" },
    reqOverrides: { method: "GET" },
  });
  requireSelfOrOwner(live.req, live.res, () => {
    assert.equal(live.req.targetUserId, user.id);
  });
  assert.equal(live.getStatus(), 200);
});

test("dashboard guild lists only show guilds from the Discord session", () => {
  const id = "123456789012345678";
  const router = require("./guild")({
    guilds: { cache: new Map([[id, { memberCount: 0 }]]) },
  });
  const route = (path) =>
    router.stack.find((layer) => layer.route?.path === path).route.stack[0]
      .handle;
  const guest = createMockReqRes();
  route("/api/guilds/manageable")(guest.req, guest.res);
  assert.deepEqual(guest.getJson(), {
    success: true,
    guilds: [],
    activeGuildId: null,
  });

  const live = createMockReqRes({
    user: { guilds: [{ id, name: "Test", owner: true }] },
    query: { selected: "sandbox" },
  });
  route("/api/guilds/manageable")(live.req, live.res);
  assert.equal(live.getJson().activeGuildId, id);
  assert.equal(live.getJson().guilds[0].memberCount, 0);
  assert.equal(live.getJson().guilds.length, 1);

  route("/api/guilds/managed")(live.req, live.res);
  assert.deepEqual(
    live.getJson().map((guild) => guild.id),
    [id],
  );
});

test("dashboard profile renders zero vitals and legacy inventory from its authenticated account", async (t) => {
  const id = "123456789012345678";
  const cache = require("../../src/managers/cacheManager");
  const achievements = require("../../src/models/UserAchievement");
  const npc = require("../../src/models/UserNPC");
  const profile = t.mock.method(cache, "getUserProfile", async () => ({
    economy_wallet: 41,
    economy_bank: 3,
    inventory: '[{"id":"apple","amount":2}]',
  }));
  t.mock.method(cache, "getUserSurvival", async () => ({
    hp: 0,
    stamina: 0,
    inGameHour: 0,
  }));
  t.mock.method(achievements, "findByPk", async () => null);
  t.mock.method(npc, "findAll", async () => []);
  const router = require("./user")({
    users: { cache: new Map(), fetch: async () => null },
  });
  const route = router.stack.find(
    (layer) => layer.route?.path === "/api/profile",
  );
  const run = async () => {
    const req = createMockReqRes({
      user: { id },
      reqOverrides: { method: "GET" },
    });
    await route.route.stack[0].handle(req.req, req.res, () =>
      route.route.stack[1].handle(req.req, req.res),
    );
    return req;
  };
  const live = (await run()).getJson();
  assert.equal(live.identity.userId, id);
  assert.equal(live.economy.wallet, 41);
  assert.equal(live.vitals.hp, 0);
  assert.equal(live.vitals.stamina, 0);
  assert.equal(live.survival.inGameHour, 0);
  assert.deepEqual(live.inventory, [{ id: "apple", amount: 2 }]);

  profile.mock.mockImplementation(async () => null);
  const unavailable = await run();
  assert.equal(unavailable.getStatus(), 503);
  assert.equal(unavailable.getJson().identity, undefined);
});

test("Security: requireSelfOrOwner menolak Pengguna A yang mencoba melihat/mengubah data Pengguna B via URL (?userId=...) dengan HTTP 403", () => {
  const userA = { id: "111111111111111111", username: "UserA" };
  const userBId = "222222222222222222";

  const { req, res, getStatus, getJson } = createMockReqRes({
    user: userA,
    query: { userId: userBId },
  });

  let nextCalled = false;
  requireSelfOrOwner(req, res, () => {
    nextCalled = true;
  });

  assert.equal(
    nextCalled,
    false,
    "next() tidak boleh dipanggil saat mengakses data user lain",
  );
  assert.equal(getStatus(), 403, "Harus mengembalikan HTTP 403 Forbidden");
  assert.equal(getJson()?.success, false);
  assert.match(getJson()?.error, /Akses ditolak/i);
});

test("Security: requireSelfOrOwner mengizinkan Pengguna A melihat/mengubah datanya sendiri", () => {
  const userA = { id: "111111111111111111", username: "UserA" };

  const { req, res, getStatus } = createMockReqRes({
    user: userA,
    query: { userId: "111111111111111111" },
  });

  let nextCalled = false;
  requireSelfOrOwner(req, res, () => {
    nextCalled = true;
  });

  assert.equal(
    nextCalled,
    true,
    "next() harus dipanggil saat user mengakses datanya sendiri",
  );
  assert.equal(getStatus(), 200);
  assert.equal(req.targetUserId, "111111111111111111");
});

test("Security: requireSelfOrOwner otomatis mengambil ID sesi saat query/body userId tidak dikirim", () => {
  const userA = { id: "111111111111111111", username: "UserA" };

  const { req, res, getStatus } = createMockReqRes({
    user: userA,
    query: {},
  });

  let nextCalled = false;
  requireSelfOrOwner(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(getStatus(), 200);
  assert.equal(req.targetUserId, "111111111111111111");
});

// -----------------------------------------------------------------------------
// 2. Uji Isolasi Pengaturan Server (requireGuildManager)
// -----------------------------------------------------------------------------
test("Security: requireGuildManager menolak akses jika tidak ada sesi login (HTTP 401)", () => {
  const { req, res, getStatus } = createMockReqRes({ user: null });
  let nextCalled = false;

  requireGuildManager(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(getStatus(), 401);
});

test("Security: requireGuildManager menolak request tanpa parameter guildId (HTTP 400)", () => {
  const user = { id: "123", guilds: [] };
  const { req, res, getStatus } = createMockReqRes({ user, query: {} });
  let nextCalled = false;

  requireGuildManager(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(getStatus(), 400);
});

test("Security: requireGuildManager menolak scope guild current yang tidak terverifikasi", () => {
  const user = {
    id: "123",
    guilds: [
      {
        id: "123456789012345678",
        permissions: String(MANAGE_GUILD),
        owner: false,
      },
    ],
  };
  const { req, res, getStatus, getJson } = createMockReqRes({
    user,
    query: { guildId: "current" },
  });
  let nextCalled = false;

  requireGuildManager(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(getStatus(), 400);
  assert.match(getJson()?.error, /Pilih server/i);
});

test("Security: requireGuildManager menolak format guildId bukan snowflake 17-20 digit (HTTP 400)", () => {
  const user = { id: "123", guilds: [] };
  const { req, res, getStatus, getJson } = createMockReqRes({
    user,
    query: { guildId: "bukan_snowflake_123" },
  });
  let nextCalled = false;

  requireGuildManager(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(getStatus(), 400);
  assert.match(getJson()?.error, /Format Guild ID tidak valid/i);
});

test("Security: requireGuildManager menolak pengguna yang tidak memiliki izin MANAGE_GUILD pada server target (HTTP 403)", () => {
  const user = {
    id: "123",
    guilds: [{ id: "123456789012345678", permissions: "0", owner: false }],
  };

  const { req, res, getStatus, getJson } = createMockReqRes({
    user,
    query: { guildId: "123456789012345678" },
  });

  let nextCalled = false;
  requireGuildManager(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(getStatus(), 403);
  assert.match(getJson()?.error, /tidak punya izin/i);
});

test("Security: requireGuildManager mengizinkan pengguna dengan izin MANAGE_GUILD sah", async () => {
  const user = {
    id: "111111111111111111",
    guilds: [
      {
        id: "123456789012345678",
        permissions: String(MANAGE_GUILD),
        owner: false,
      },
    ],
  };

  const { req, res, getStatus } = createMockReqRes({
    user,
    query: { guildId: "123456789012345678" },
  });
  req.app = {
    locals: {
      discordClient: {
        guilds: {
          cache: new Map([
            [
              "123456789012345678",
              {
                members: {
                  fetch: async () => ({
                    id: user.id,
                    guild: { id: "123456789012345678" },
                    permissions: {
                      has: (permission) => permission === MANAGE_GUILD,
                    },
                  }),
                },
              },
            ],
          ]),
        },
      },
    },
  };

  let nextCalled = false;
  await requireGuildManager(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(getStatus(), 200);
  assert.equal(req.guildId, "123456789012345678");
});

// -----------------------------------------------------------------------------
// 3. Uji Rute Terproteksi Transkrip Tiket (/transcripts/:filename)
// -----------------------------------------------------------------------------
test("Security: GET /transcripts/:filename menolak traversal path atau nama file ilegal (HTTP 400)", async () => {
  const mockClient = { guilds: { cache: new Map() } };
  const router = ticketRoutes(mockClient);

  const transcriptRoute = router.stack.find(
    (layer) => layer.route && layer.route.path === "/transcripts/:filename",
  );
  assert.ok(transcriptRoute, "Route /transcripts/:filename harus terdaftar");

  const handler = transcriptRoute.route.stack[0].handle;

  const { req, res, getStatus, getText } = createMockReqRes({
    params: { filename: "../secret.txt" },
    user: { id: "123" },
  });

  await handler(req, res);
  assert.equal(getStatus(), 400);
  assert.match(getText(), /tidak valid/i);
});

test("Security: GET /transcripts/:filename menolak akses jika pengguna belum login", async () => {
  const mockClient = { guilds: { cache: new Map() } };
  const router = ticketRoutes(mockClient);
  const transcriptRoute = router.stack.find(
    (layer) => layer.route && layer.route.path === "/transcripts/:filename",
  );
  const handler = transcriptRoute.route.stack[0].handle;

  const { req, res, getStatus } = createMockReqRes({
    params: { filename: "transcript-12345.html" },
    user: null,
    accepts: ["html"],
  });

  await handler(req, res);
  assert.equal(getStatus(), 302);
});

// -----------------------------------------------------------------------------
// 4. Uji Proteksi API Kendali Musik (/api/music/control)
// -----------------------------------------------------------------------------
test("Security: POST /api/music/control dijaga dengan requireGuildManager", () => {
  const mockClient = { poru: { players: new Map() } };
  const router = apiRoutes(mockClient);

  const musicControlRoute = router.stack.find(
    (layer) =>
      layer.route &&
      layer.route.path === "/music/control" &&
      layer.route.methods.post,
  );
  assert.ok(musicControlRoute, "Route POST /music/control harus terdaftar");

  assert.ok(
    musicControlRoute.route.stack.length >= 2,
    "POST /music/control harus memiliki middleware otorisasi requireGuildManager",
  );
});

// -----------------------------------------------------------------------------
// 5. Uji Keamanan Baru Milestone 2 (Auth Bypass, IDOR & Route Protection)
// -----------------------------------------------------------------------------
test("Security M2: POST /api/music/:action menolak akses tanpa autentikasi (HTTP 401)", async () => {
  const mockClient = { poru: { players: new Map() } };
  const router = apiRoutes(mockClient);

  const musicActionRoute = router.stack.find(
    (layer) =>
      layer.route &&
      layer.route.path === "/music/:action" &&
      layer.route.methods.post,
  );
  assert.ok(musicActionRoute, "Route POST /music/:action harus terdaftar");
  assert.ok(
    musicActionRoute.route.stack.length >= 2,
    "POST /music/:action harus memiliki middleware otorisasi requireGuildManager",
  );

  const { req, res, getStatus, getJson } = createMockReqRes({
    user: null,
    params: { action: "skip" },
    body: { guildId: "123456789012345678" },
  });

  const middleware = musicActionRoute.route.stack[0].handle;
  let nextCalled = false;
  await middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(
    nextCalled,
    false,
    "next() tidak boleh dipanggil untuk user yang belum login",
  );
  assert.equal(getStatus(), 401, "Harus mengembalikan HTTP 401 Unauthorized");
  assert.equal(getJson()?.success, false);
});

test("Security M2: GET /api/realtime/survival tidak membocorkan data vital pengguna lain ke non-owner", async () => {
  const mockClient = { poru: { players: new Map() } };
  const router = apiRoutes(mockClient);

  const survivalRoute = router.stack.find(
    (layer) =>
      layer.route &&
      layer.route.path === "/realtime/survival" &&
      layer.route.methods.get,
  );
  assert.ok(survivalRoute, "Route GET /realtime/survival harus terdaftar");

  // Non-owner meminta data korban via query param ?userId=victim_id
  const nonOwnerUser = { id: "111111111111111111", username: "RegularUser" };
  const victimId = "999999999999999999";

  const { req, res, getJson } = createMockReqRes({
    user: nonOwnerUser,
    query: { userId: victimId },
  });

  for (const layer of survivalRoute.route.stack) {
    let advanced = false;
    await layer.handle(req, res, () => {
      advanced = true;
    });
    if (!advanced) break;
  }

  const body = getJson();
  assert.ok(body, "Response harus berupa JSON");
  // currentUser tidak boleh membocorkan data victimId
  if (body.currentUser) {
    assert.notEqual(
      body.currentUser.id,
      victimId,
      "Data currentUser tidak boleh membocorkan ID pengguna korban",
    );
  }
});

test("Security M2: POST /api/inventory/action tidak dapat di-bypass dengan ?preview=1", async () => {
  const userRoutes = require("./user");
  const mockClient = { users: { cache: new Map() } };
  const router = userRoutes(mockClient);

  const inventoryActionRoute = router.stack.find(
    (layer) =>
      layer.route &&
      layer.route.path === "/api/inventory/action" &&
      layer.route.methods.post,
  );
  assert.ok(
    inventoryActionRoute,
    "Route POST /api/inventory/action harus terdaftar",
  );

  // Penyerang mencoba bypass auth dengan parameter ?preview=1 pada POST
  const { req, res, getStatus, getJson } = createMockReqRes({
    user: null,
    query: { preview: "1" },
    reqOverrides: { method: "POST" },
    body: { itemId: "wood", itemIdx: 0, action: "sell" },
  });

  const authMiddleware = inventoryActionRoute.route.stack[0].handle;
  let nextCalled = false;
  await authMiddleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(
    nextCalled,
    false,
    "next() tidak boleh dipanggil saat bypass preview dicoba pada POST",
  );
  assert.equal(getStatus(), 401, "Harus menolak akses dengan HTTP 401");
  assert.equal(getJson()?.success, false);
});

test("penjualan inventaris menyimpan debet barang dan kredit koin bersamaan", async (t) => {
  const UserProfile = require("../../src/models/UserProfile");
  const UserSurvival = require("../../src/models/UserSurvival");
  const GameItem = require("../../src/models/GameItem");
  const cacheManager = require("../../src/managers/cacheManager");
  const router = require("./user")({});
  const route = router.stack.find(
    (layer) => layer.route?.path === "/api/inventory/action",
  ).route;

  await UserProfile.sync({ force: true });
  await UserSurvival.sync({ force: true });
  await GameItem.sync({ force: true });
  const userId = "123456789012345678";
  const itemId = "audit_wood";
  await UserProfile.create({
    userId,
    inventory: [{ id: itemId, count: 2 }],
  });
  await UserSurvival.create({ userId, sukamajuCoins: 100 });
  await GameItem.create({ id: itemId, name: "Kayu", sellPrice: 25 });

  async function submit(action, id = itemId) {
    const result = createMockReqRes({
      user: { id: userId },
      reqOverrides: { method: "POST" },
      body: { action, itemId: id, itemIdx: 0 },
    });
    await route.stack[0].handle(result.req, result.res, () =>
      route.stack.at(-1).handle(result.req, result.res),
    );
    return result;
  }

  const legacyCredit = t.mock.method(
    cacheManager,
    "incrementUserSurvival",
    async () => false,
  );
  const databaseCredit = t.mock.method(UserSurvival, "increment", async () => {
    throw new Error("database credit failed");
  });
  const failed = await submit("sell");
  assert.equal(failed.getStatus(), 500);
  assert.deepEqual((await UserProfile.findByPk(userId)).inventory, [
    { id: itemId, count: 2 },
  ]);
  assert.equal((await UserSurvival.findByPk(userId)).sukamajuCoins, 100);
  legacyCredit.mock.restore();
  databaseCredit.mock.restore();

  const sold = await submit("sell");
  assert.equal(sold.getStatus(), 200);
  assert.equal(sold.getJson().success, true);
  assert.deepEqual((await UserProfile.findByPk(userId)).inventory, [
    { id: itemId, count: 1 },
  ]);
  assert.equal((await UserSurvival.findByPk(userId)).sukamajuCoins, 125);
  assert.equal((await submit("buy")).getStatus(), 400);

  const trashed = await submit("trash");
  assert.equal(trashed.getJson().success, true);
  assert.deepEqual((await UserProfile.findByPk(userId)).inventory, []);
  assert.equal((await UserSurvival.findByPk(userId)).sukamajuCoins, 125);
  assert.equal((await submit("sell")).getStatus(), 400);

  await UserProfile.findByPk(userId).then((profile) =>
    profile.update({ inventory: [{ id: itemId, amount: 1 }] }),
  );
  const concurrent = await Promise.all([submit("sell"), submit("sell")]);
  assert.deepEqual(
    concurrent.map((response) => response.getStatus()).sort(),
    [200, 400],
  );
  assert.deepEqual((await UserProfile.findByPk(userId)).inventory, []);
  assert.equal((await UserSurvival.findByPk(userId)).sukamajuCoins, 150);
});

test("pembacaan paralel membuat kedua profil di SQLite dengan aman", async () => {
  const UserProfile = require("../../src/models/UserProfile");
  const UserSurvival = require("../../src/models/UserSurvival");
  const cacheManager = require("../../src/managers/cacheManager");
  await UserProfile.sync();
  await UserSurvival.sync();
  const userId = "123456789012345677";
  const [profile, survival] = await Promise.all([
    cacheManager.getUserProfile(userId),
    cacheManager.getUserSurvival(userId),
  ]);
  assert.equal(profile?.userId, userId);
  assert.equal(survival?.userId, userId);
});

test("daftar tiket pribadi dan tiket staf memakai scope yang berbeda", async (t) => {
  const UserTicket = require("../../src/models/UserTicket");
  const userId = "111111111111111111";
  const guildA = "123456789012345678";
  const guildB = "223456789012345678";
  const otherUser = "333333333333333333";
  const scopes = [];
  const fixtures = [
    { id: 1, guildId: guildA, userId, ticketId: "own" },
    { id: 2, guildId: guildA, userId: otherUser, ticketId: "guild" },
    { id: 3, guildId: guildB, userId: otherUser, ticketId: "other" },
  ];
  t.mock.method(UserTicket, "findAll", async ({ where }) => {
    scopes.push(where);
    return fixtures;
  });
  const client = {
    guilds: {
      cache: new Map([
        [
          guildA,
          {
            members: {
              async fetch({ user, force }) {
                assert.equal(force, true);
                return {
                  id: user,
                  guild: { id: guildA },
                  permissions: { has: () => true },
                };
              },
            },
          },
        ],
      ]),
    },
  };
  const router = ticketRoutes(client);
  const route = router.stack.find(
    (layer) => layer.route?.path === "/api/tickets",
  );
  const [login, scope, list] = route.route.stack;
  const user = { id: userId, guilds: [{ id: guildA, permissions: "32" }] };
  const access = async (query) => {
    const data = createMockReqRes({
      user,
      query,
      reqOverrides: { app: { locals: { discordClient: client } } },
    });
    await login.handle(data.req, data.res, () =>
      scope.handle(data.req, data.res, () => list.handle(data.req, data.res)),
    );
    return data;
  };

  const mine = await access({});
  assert.deepEqual(scopes[0], { userId });
  assert.deepEqual(
    mine.getJson().tickets.map((t) => t.ticketId),
    ["own"],
  );
  const managed = await access({ guildId: guildA });
  assert.deepEqual(scopes[1], { guildId: guildA });
  assert.deepEqual(
    managed.getJson().tickets.map((t) => t.ticketId),
    ["own", "guild"],
  );
  assert.equal((await access({ guildId: guildB })).getStatus(), 403);
  assert.equal(scopes.length, 2);
});
