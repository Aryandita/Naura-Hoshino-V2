"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const analyticsRouter = require("./analytics");
const aiRouter = require("./ai");
const apiRouter = require("./api");
const { csrfProtection } = require("../middleware/csrf");

const USER_ID = "123456789012345678";

function authedApp(router, mountPath) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.sessionID = "fixture-session";
    const header = req.get("session-fixture");
    if (header === "user") {
      req.user = { id: USER_ID };
      req.isAuthenticated = () => true;
    } else {
      req.user = undefined;
      req.isAuthenticated = () => false;
    }
    next();
  });
  app.use(csrfProtection);
  app.use(mountPath, router);
  return app;
}

async function listen(t, app) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return "http://127.0.0.1:" + server.address().port;
}

async function req(base, path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (opts.session) headers["session-fixture"] = opts.session;
  if (opts.body) headers["Content-Type"] = "application/json";
  return fetch(base + path, {
    method: opts.method || "GET",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    redirect: "manual",
  });
}

test("analytics: tanpa sesi ditolak 401, dengan sesi tembus, CSRF asing ditolak", async (t) => {
  const client = { guilds: { cache: new Map() } };
  const base = await listen(
    t,
    authedApp(analyticsRouter(client), "/api/analytics"),
  );

  const anon = await req(base, "/api/analytics/overview");
  assert.equal(anon.status, 401);
  const anonDist = await req(base, "/api/analytics/economy-distribution");
  assert.equal(anonDist.status, 401);
  const anonCmd = await req(base, "/api/analytics/command-usage");
  assert.equal(anonCmd.status, 401);

  const authed = await req(base, "/api/analytics/overview", {
    session: "user",
  });
  assert.notEqual(authed.status, 401);

  const foreign = await req(base, "/api/analytics/overview", {
    session: "user",
    method: "POST",
    headers: { Origin: "https://evil.example.com" },
  });
  assert.equal(foreign.status, 403);
});

test("AI companion: tanpa sesi ditolak, dengan sesi tembus, CSRF asing ditolak", async (t) => {
  const base = await listen(t, authedApp(aiRouter(), "/api/ai"));
  const host = new URL(base).host;

  const anonChat = await req(base, "/api/ai/companion/chat", {
    method: "POST",
    body: { message: "halo" },
    headers: { Origin: base },
  });
  assert.equal(anonChat.status, 401);

  const anonTts = await req(base, "/api/ai/companion/tts", {
    method: "POST",
    body: { text: "halo" },
    headers: { Origin: base },
  });
  assert.equal(anonTts.status, 401);

  const anonTel = await req(base, "/api/ai/companion/telemetry");
  assert.equal(anonTel.status, 401);

  const memberChat = await req(base, "/api/ai/companion/chat", {
    session: "user",
    method: "POST",
    body: { message: "halo" },
    headers: { Origin: base },
  });
  assert.equal(memberChat.status, 200);
  const memberBody = await memberChat.json();
  assert.equal(memberBody.success, true);

  const memberTts = await req(base, "/api/ai/companion/tts", {
    session: "user",
    method: "POST",
    body: { text: "halo" },
    headers: { Origin: base },
  });
  assert.equal(memberTts.status, 200);

  const memberTel = await req(base, "/api/ai/companion/telemetry", {
    session: "user",
  });
  assert.equal(memberTel.status, 200);

  const foreign = await req(base, "/api/ai/companion/chat", {
    session: "user",
    method: "POST",
    body: { message: "halo" },
    headers: { Origin: "https://evil.example.com", Host: host },
  });
  assert.equal(foreign.status, 403);
});

test("health detailed: tanpa sesi 401, non-owner 403, jalur legacy route owner", async (t) => {
  const client = {
    poru: null,
    guilds: { cache: new Map() },
    ws: { ping: 0 },
    uptime: 1000,
    isReady: () => true,
  };
  const base = await listen(t, authedApp(apiRouter(client), "/api"));

  const anon = await req(base, "/api/health/detailed");
  assert.equal(anon.status, 401);

  const member = await req(base, "/api/health/detailed", { session: "user" });
  assert.equal(member.status, 403);

  // Jalur /api/health/external terdaftar sebagai /api/api/health/external
  // pada router ini; uji penolakannya lewat path aktual tersebut.
  const extAnon = await req(base, "/api/api/health/external");
  assert.equal(extAnon.status, 401);
  const cbAnon = await req(base, "/api/api/health/circuit-breakers");
  assert.equal(cbAnon.status, 401);
});
