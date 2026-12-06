"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const apiRoutes = require("../api");
const RateLimiter = require("../../../src/utils/rateLimiter");
const MinecraftBridgeService = require("../../../src/services/minecraftBridge");
const cacheManager = require("../../../src/managers/cacheManager");
const env = require("../../../src/config/env");

function findPost(router, p) {
  return router.stack.find(
    (l) => l.route && l.route.path === p && l.route.methods.post,
  );
}
function mockRes() {
  let statusCode = 200;
  let body = null;
  return {
    status(c) {
      statusCode = c;
      return this;
    },
    json(d) {
      body = d;
      return this;
    },
    getStatus: () => statusCode,
    getBody: () => body,
  };
}
function reqFor(body, extra = {}) {
  return { ip: "127.0.0.1", headers: {}, body, query: {}, ...extra };
}

test("Minecraft verify: no secret configured and no session is 503 (fail-closed)", async (t) => {
  const origSecret = env.MINECRAFT_WEBHOOK_SECRET;
  const origConsume = RateLimiter.consume;
  env.MINECRAFT_WEBHOOK_SECRET = "";
  RateLimiter.consume = async () => ({ limited: false, remaining: 9 });
  t.after(() => {
    env.MINECRAFT_WEBHOOK_SECRET = origSecret;
    RateLimiter.consume = origConsume;
  });
  const router = apiRoutes({ users: { fetch: async () => null } });
  const layer = findPost(router, "/minecraft/verify");
  assert.ok(layer, "POST /minecraft/verify harus terdaftar");
  const handler = layer.route.stack[0].handle;
  const res = mockRes();
  await handler(reqFor({ code: "123456" }), res);
  assert.equal(res.getStatus(), 503);
  assert.equal(res.getBody().success, false);
});

test("Minecraft verify: wrong secret is 401", async (t) => {
  const origSecret = env.MINECRAFT_WEBHOOK_SECRET;
  const origConsume = RateLimiter.consume;
  env.MINECRAFT_WEBHOOK_SECRET = "test-mc-secret";
  RateLimiter.consume = async () => ({ limited: false, remaining: 9 });
  t.after(() => {
    env.MINECRAFT_WEBHOOK_SECRET = origSecret;
    RateLimiter.consume = origConsume;
  });
  const router = apiRoutes({ users: { fetch: async () => null } });
  const handler = findPost(router, "/minecraft/verify").route.stack[0].handle;
  const res = mockRes();
  await handler(reqFor({ code: "123456", secret: "wrong" }), res);
  assert.equal(res.getStatus(), 401);
});

test("Minecraft verify: correct secret passes auth gate (404 invalid code allowed path)", async (t) => {
  const origSecret = env.MINECRAFT_WEBHOOK_SECRET;
  const origConsume = RateLimiter.consume;
  const origVerify = MinecraftBridgeService.verifyAccount;
  env.MINECRAFT_WEBHOOK_SECRET = "test-mc-secret";
  RateLimiter.consume = async () => ({ limited: false, remaining: 9 });
  let verifyCalls = 0;
  MinecraftBridgeService.verifyAccount = async () => {
    verifyCalls++;
    return null;
  };
  t.after(() => {
    env.MINECRAFT_WEBHOOK_SECRET = origSecret;
    RateLimiter.consume = origConsume;
    MinecraftBridgeService.verifyAccount = origVerify;
  });
  const router = apiRoutes({ users: { fetch: async () => null } });
  const handler = findPost(router, "/minecraft/verify").route.stack[0].handle;
  const res = mockRes();
  await handler(
    reqFor(
      { code: "123456" },
      { headers: { "x-naura-secret": "test-mc-secret" } },
    ),
    res,
  );
  assert.equal(verifyCalls, 1, "auth lolos harus mencapai verifyAccount");
  assert.equal(res.getStatus(), 404);
});

test("Minecraft verify: session user cannot verify another users code", async (t) => {
  const origSecret = env.MINECRAFT_WEBHOOK_SECRET;
  const origConsume = RateLimiter.consume;
  const origVerify = MinecraftBridgeService.verifyAccount;
  const origUpdate = cacheManager.updateUserProfile;
  env.MINECRAFT_WEBHOOK_SECRET = "test-mc-secret";
  RateLimiter.consume = async () => ({ limited: false, remaining: 9 });
  MinecraftBridgeService.verifyAccount = async () => ({
    userId: "999999999999999999",
    mcUsername: "Steve",
    bonusGranted: false,
    save: async () => {},
  });
  let updates = 0;
  cacheManager.updateUserProfile = async () => {
    updates++;
    return true;
  };
  t.after(() => {
    env.MINECRAFT_WEBHOOK_SECRET = origSecret;
    RateLimiter.consume = origConsume;
    MinecraftBridgeService.verifyAccount = origVerify;
    cacheManager.updateUserProfile = origUpdate;
  });
  const router = apiRoutes({ users: { fetch: async () => null } });
  const handler = findPost(router, "/minecraft/verify").route.stack[0].handle;
  const res = mockRes();
  const sessionUser = { id: "111111111111111111", username: "Tester" };
  await handler(
    reqFor(
      { code: "123456", userId: "999999999999999999" },
      {
        headers: { "x-naura-secret": "test-mc-secret" },
        user: sessionUser,
        isAuthenticated: () => true,
      },
    ),
    res,
  );
  assert.equal(res.getStatus(), 403);
  assert.equal(updates, 0, "target orang lain tidak boleh ditulis");
});

test("Minecraft verify: secretless config rejects non-owner authenticated user (503)", async (t) => {
  const origSecret = env.MINECRAFT_WEBHOOK_SECRET;
  const origConsume = RateLimiter.consume;
  env.MINECRAFT_WEBHOOK_SECRET = "";
  RateLimiter.consume = async () => ({ limited: false, remaining: 9 });
  t.after(() => {
    env.MINECRAFT_WEBHOOK_SECRET = origSecret;
    RateLimiter.consume = origConsume;
  });
  const router = apiRoutes({ users: { fetch: async () => null } });
  const handler = findPost(router, "/minecraft/verify").route.stack[0].handle;
  const res = mockRes();
  await handler(
    reqFor(
      { code: "123456" },
      {
        user: { id: "111111111111111111", username: "Member" },
        isAuthenticated: () => true,
      },
    ),
    res,
  );
  assert.equal(res.getStatus(), 503);
  assert.equal(res.getBody().success, false);
});

test("Minecraft verify: forwards expectedUserId and maps forbidden before mutation to 403", async (t) => {
  const origSecret = env.MINECRAFT_WEBHOOK_SECRET;
  const origConsume = RateLimiter.consume;
  const origVerify = MinecraftBridgeService.verifyAccount;
  env.MINECRAFT_WEBHOOK_SECRET = "test-mc-secret";
  RateLimiter.consume = async () => ({ limited: false, remaining: 9 });
  let capturedOptions = null;
  MinecraftBridgeService.verifyAccount = async (_code, options) => {
    capturedOptions = options;
    return { forbidden: true, userId: "999999999999999999" };
  };
  t.after(() => {
    env.MINECRAFT_WEBHOOK_SECRET = origSecret;
    RateLimiter.consume = origConsume;
    MinecraftBridgeService.verifyAccount = origVerify;
  });
  const router = apiRoutes({ users: { fetch: async () => null } });
  const handler = findPost(router, "/minecraft/verify").route.stack[0].handle;
  const res = mockRes();
  await handler(
    reqFor(
      { code: "123456" },
      {
        headers: { "x-naura-secret": "test-mc-secret" },
        user: { id: "111111111111111111", username: "Member" },
        isAuthenticated: () => true,
      },
    ),
    res,
  );
  assert.deepEqual(capturedOptions, { expectedUserId: "111111111111111111" });
  assert.equal(res.getStatus(), 403);
});
