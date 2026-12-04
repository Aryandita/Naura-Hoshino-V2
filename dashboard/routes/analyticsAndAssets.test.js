"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const createAnalyticsRouter = require("./analytics");
const createPublicRouter = require("./public");
const UserProfile = require("../../src/models/UserProfile");
const UserSurvival = require("../../src/models/UserSurvival");
const UserPet = require("../../src/models/UserPet");
const ServerTreasury = require("../../src/models/ServerTreasury");

const ROOT_DIR = path.resolve(__dirname, "../..");

function findRoute(router, method, routePath) {
  const layer = router.stack.find(
    (entry) =>
      entry.route &&
      entry.route.path === routePath &&
      entry.route.methods[method.toLowerCase()],
  );
  assert.ok(
    layer,
    `Route ${method.toUpperCase()} ${routePath} harus terdaftar`,
  );
  return layer.route.stack[layer.route.stack.length - 1].handle;
}

function createMockRes() {
  return {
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
}

test("Analytics dan Public routes memquery kolom mata uang nyata tanpa error kolom VIRTUAL", async () => {
  await UserProfile.sync({ force: true });
  await UserSurvival.sync({ force: true });
  await UserPet.sync({ force: true });
  await ServerTreasury.sync({ force: true });

  await UserProfile.bulkCreate([
    { userId: "ana_1", pratamaDollars: 1000, economy_bank: 500 },
    { userId: "ana_2", pratamaDollars: 4000, economy_bank: 2500 },
  ]);
  await UserSurvival.bulkCreate([
    { userId: "ana_1", sukamajuCoins: 750, scholarshipVouchers: 3 },
    { userId: "ana_2", sukamajuCoins: 1250, scholarshipVouchers: 7 },
  ]);
  await ServerTreasury.create({
    guildId: "global",
    lotteryJackpot: 100,
    noviceAidPool: 50,
    wanderingMerchantPool: 25,
  });

  const analyticsRouter = createAnalyticsRouter({
    guilds: { cache: { size: 1 } },
  });
  const overviewHandler = findRoute(analyticsRouter, "get", "/overview");
  const distHandler = findRoute(
    analyticsRouter,
    "get",
    "/economy-distribution",
  );

  const resOverview = createMockRes();
  await overviewHandler({ timeoutMs: 0 }, resOverview);
  assert.equal(resOverview.statusCode, 200);
  assert.equal(resOverview.body.economy.totalWallet, 5000);
  assert.equal(resOverview.body.economy.totalBank, 3000);
  assert.equal(resOverview.body.economy.totalCoupons, 10);
  assert.equal(resOverview.body.economy.totalFragments, 2000);

  const resDist = createMockRes();
  await distHandler({}, resDist);
  assert.equal(resDist.statusCode, 200);
  assert.equal(resDist.body.topHolders[0].userId, "ana_2");
  assert.equal(resDist.body.topHolders[0].totalWealth, 6500);

  const publicRouter = createPublicRouter({});
  const economyHandler = findRoute(publicRouter, "get", "/api/economy_stats");
  const lbHandler = findRoute(publicRouter, "get", "/api/leaderboard");
  const treasuryHandler = findRoute(
    publicRouter,
    "get",
    "/api/treasury/summary",
  );

  const resEconomy = createMockRes();
  await economyHandler({}, resEconomy);
  assert.equal(resEconomy.statusCode, 200);
  assert.deepEqual(resEconomy.body, {
    total_star_fragments: 2000,
    total_coupons: 10,
    total_users: 2,
  });

  const resLb = createMockRes();
  await lbHandler({ query: { type: "nsf", limit: "5" } }, resLb);
  assert.equal(resLb.statusCode, 200);
  assert.equal(resLb.body.success, true);
  assert.equal(resLb.body.entries[0].userId, "ana_2");
  assert.equal(resLb.body.entries[0].starFragments, 1250);

  const resTreasury = createMockRes();
  await treasuryHandler({}, resTreasury);
  assert.equal(resTreasury.statusCode, 200);
  assert.equal(resTreasury.body.success, true);
  assert.equal(resTreasury.body.pools_nc.total_wallet, 5000);
  assert.equal(resTreasury.body.pools_nc.total_bank, 3000);
  assert.equal(resTreasury.body.pools_nsf.total_star_fragments, 2000);
  assert.equal(resTreasury.body.pools_nsf.treasury_total, 175);
});

test("statistik ekonomi melaporkan kueri yang gagal tanpa mengganti total dengan nol", async (t) => {
  t.mock.method(UserSurvival, "count", async () => {
    throw new Error("database unavailable");
  });

  const handler = findRoute(
    createPublicRouter({}),
    "get",
    "/api/economy_stats",
  );
  const response = createMockRes();
  await handler({}, response);
  assert.equal(response.statusCode, 500);
  assert.equal(response.body.total_users, undefined);
});

test("Semua referensi aset statis di socialFeed dan activity API ada di disk", () => {
  const filesToCheck = [
    path.join(ROOT_DIR, "dashboard/routes/socialFeed.js"),
    path.join(ROOT_DIR, "dashboard/routes/api/activity.js"),
  ];

  for (const filePath of filesToCheck) {
    const content = fs.readFileSync(filePath, "utf8");
    const assetRefs = [
      ...content.matchAll(
        /["'`](\/(?:assets|models)\/[^"'`${}\n]+?\.(?:png|jpe?g|webp|gif|svg|vrm|glb))["'`]/gi,
      ),
    ].map((m) => m[1]);

    for (const ref of assetRefs) {
      const decoded = decodeURIComponent(ref);
      const diskPath = decoded.startsWith("/models/")
        ? path.join(ROOT_DIR, "dashboard/public", decoded.slice(1))
        : path.join(ROOT_DIR, decoded.slice(1));
      assert.ok(
        fs.existsSync(diskPath),
        `Referensi aset hilang di ${path.relative(ROOT_DIR, filePath)}: ${ref} -> ${diskPath}`,
      );
    }
  }
});
