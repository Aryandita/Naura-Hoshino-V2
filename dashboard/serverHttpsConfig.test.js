"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

// Pre-warm heavy static modules before node:test per-test timeout starts
require("express");
require("socket.io");
require("../src/config/database");
require("../src/managers/languageManager");
require("../src/models/UserProfile");
require("./routes/auth");
require("./routes/public");
require("./routes/user");
require("./routes/guild");
require("./routes/owner");
require("./routes/tickets");
require("./routes/analytics");
require("./routes/socialFeed");
require("./routes/ai");
require("./routes/survival");
require("./routes/api");
require("./routes/portfolio");
require("./routes/donationWebhooks");
require("./sockets");

function loadDashboardWithEnv(overrides) {
  const saved = {};
  for (const [k, v] of Object.entries(overrides)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }

  const clearIds = [
    require.resolve("../src/config/env"),
    require.resolve("./routes/webhooks"),
    require.resolve("./server"),
  ];
  for (const id of clearIds) delete require.cache[id];

  const env = require("../src/config/env");
  const createDashboard = require("./server");
  const eventBus = require("../src/core/eventBus");

  const restore = () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const id of clearIds) delete require.cache[id];
  };

  return { env, createDashboard, eventBus, restore };
}

function waitForListening(server) {
  if (!server || server.listening) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onListen = () => {
      if (!server.listening) return;
      server.off("listening", onListen);
      server.off("error", onError);
      resolve();
    };
    const onError = (err) => {
      server.off("listening", onListen);
      reject(err);
    };
    server.on("listening", onListen);
    server.once("error", onError);
  });
}

function requestHttp(port, path, headers = {}, method = "GET") {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path, method, headers },
      (res) => {
        res.resume();
        res.on("end", () =>
          resolve({ status: res.statusCode, headers: res.headers }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}

test("dashboard and webhook serve HTTP on one hosting allocation", async (t) => {
  const probe = http.createServer();
  probe.listen(0, "127.0.0.1");
  await waitForListening(probe);
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const { createDashboard, restore } = loadDashboardWithEnv({
    NODE_ENV: "test",
    SERVER_PORT: String(port),
    DASHBOARD_PORT: "3000",
    DASHBOARD_HOST: "127.0.0.1",
    WEBHOOK_PORT: String(port),
  });
  t.after(restore);
  const instance = createDashboard({
    guilds: { cache: new Map() },
    ws: { ping: 0 },
  });
  try {
    await waitForListening(instance.webServer);
    assert.equal(instance.webhookServer, null);
    assert.equal((await requestHttp(port, "/api/webhook/health")).status, 200);
  } finally {
    await instance.close();
  }
});

test("Dashboard HTTPS reverse-proxy toggle preserves HTTP default, ephemeral port 0, and cleans up handles", async (t) => {
  // 1. Default direct HTTP mode (TRUST_PROXY=false, HTTPS_REDIRECT=false)
  {
    const { env, createDashboard, eventBus, restore } = loadDashboardWithEnv({
      NODE_ENV: "test",
      TRUST_PROXY: "false",
      HTTPS_REDIRECT: "false",
      DASHBOARD_HOST: "127.0.0.1",
      DASHBOARD_PORT: "0",
      WEBHOOK_PORT: "0",
    });
    t.after(restore);

    assert.equal(env.DASHBOARD_PORT, 0);
    assert.equal(env.WEBHOOK_PORT, 0);
    assert.equal(env.TRUST_PROXY, false);
    assert.equal(env.HTTPS_REDIRECT, false);

    const baseEcoListeners = eventBus.listenerCount("economy:transaction");
    const baseSysListeners = eventBus.listenerCount("system:log");

    const mockClient = {
      uptime: 1000,
      ws: { ping: 10 },
      isReady: () => true,
      guilds: { cache: new Map() },
      users: { cache: new Map() },
      user: { tag: "Naura#0000" },
    };
    const { webApp, webServer, webhookServer, close } =
      createDashboard(mockClient);
    assert.equal(webApp.get("trust proxy"), false);
    assert.ok(webhookServer, "webhookServer must be exposed");

    try {
      await waitForListening(webServer);
      await waitForListening(webhookServer);

      const port = webServer.address().port;
      const webhookPort = webhookServer.address().port;
      assert.ok(port > 0, "ephemeral dashboard port must be > 0");
      assert.ok(webhookPort > 0, "ephemeral webhook port must be > 0");

      const healthRes = await requestHttp(port, "/api/health", {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "https",
      });
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers["strict-transport-security"], "max-age=0");

      const loginRes = await requestHttp(port, "/login", {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "http",
      });
      assert.equal(loginRes.status, 200);
      assert.equal(loginRes.headers["strict-transport-security"], "max-age=0");
    } finally {
      await close();
      await close();
    }

    assert.equal(webServer.listening, false);
    assert.equal(webhookServer.listening, false);
    assert.equal(
      eventBus.listenerCount("economy:transaction"),
      baseEcoListeners,
    );
    assert.equal(eventBus.listenerCount("system:log"), baseSysListeners);
  }

  // 2. Proxy TLS mode (TRUST_PROXY=1, HTTPS_REDIRECT=true)
  {
    const { env, createDashboard, eventBus, restore } = loadDashboardWithEnv({
      NODE_ENV: "test",
      TRUST_PROXY: "1",
      HTTPS_REDIRECT: "true",
      DASHBOARD_HOST: "127.0.0.1",
      DASHBOARD_PORT: "0",
      WEBHOOK_PORT: "0",
    });
    t.after(restore);

    assert.equal(env.DASHBOARD_PORT, 0);
    assert.equal(env.WEBHOOK_PORT, 0);
    assert.equal(env.TRUST_PROXY, 1);
    assert.equal(env.HTTPS_REDIRECT, true);

    const baseEcoListeners = eventBus.listenerCount("economy:transaction");
    const baseSysListeners = eventBus.listenerCount("system:log");

    const mockClient = {
      uptime: 1000,
      ws: { ping: 10 },
      isReady: () => true,
      guilds: { cache: new Map() },
      users: { cache: new Map() },
      user: { tag: "Naura#0000" },
    };
    const { webApp, webServer, webhookServer, close } =
      createDashboard(mockClient);
    assert.equal(webApp.get("trust proxy"), 1);
    assert.ok(webhookServer, "webhookServer must be exposed");

    try {
      await waitForListening(webServer);
      await waitForListening(webhookServer);

      const port = webServer.address().port;
      const webhookPort = webhookServer.address().port;
      assert.ok(port > 0, "ephemeral dashboard port must be > 0");
      assert.ok(webhookPort > 0, "ephemeral webhook port must be > 0");

      // Plain request behind proxy -> 301 HTTPS redirect (except /api/health & /health)
      const httpRes = await requestHttp(port, "/login", {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "http",
      });
      assert.equal(httpRes.status, 301);
      assert.equal(httpRes.headers.location, "https://naura.example.com/login");

      // /api/health is excluded from HTTPS redirect
      const plainHealthRes = await requestHttp(port, "/api/health", {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "http",
      });
      assert.equal(plainHealthRes.status, 200);
      assert.equal(
        plainHealthRes.headers["strict-transport-security"],
        "max-age=0",
      );

      // /health redirects 302 to /api/health (excluded from 301 HTTPS redirect)
      const aliasHealthRes = await requestHttp(port, "/health", {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "http",
      });
      assert.equal(aliasHealthRes.status, 302);
      assert.equal(aliasHealthRes.headers.location, "/api/health");

      // Proxied HTTPS request -> sets HSTS header & serves cleanly
      const httpsRes = await requestHttp(port, "/api/health", {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "https",
      });
      assert.equal(httpsRes.status, 200);
      assert.equal(
        httpsRes.headers["strict-transport-security"],
        "max-age=31536000; includeSubDomains",
      );
    } finally {
      await close();
      await close();
    }

    assert.equal(webServer.listening, false);
    assert.equal(webhookServer.listening, false);
    assert.equal(
      eventBus.listenerCount("economy:transaction"),
      baseEcoListeners,
    );
    assert.equal(eventBus.listenerCount("system:log"), baseSysListeners);
  }

  // 3. Production startup without SESSION_SECRET must abort without leaking webhookServer
  {
    const { createDashboard, restore } = loadDashboardWithEnv({
      NODE_ENV: "production",
      SESSION_SECRET: "",
      DASHBOARD_HOST: "127.0.0.1",
      DASHBOARD_PORT: "0",
      WEBHOOK_PORT: "0",
    });
    t.after(restore);

    const mockClient = {
      uptime: 1000,
      ws: { ping: 10 },
      guilds: { cache: new Map() },
      user: { tag: "Naura#0000" },
    };
    const instance = createDashboard(mockClient);
    assert.equal(instance.webApp, null);
    assert.equal(instance.webServer, null);
    assert.equal(instance.io, null);
    assert.equal(instance.webhookServer, null);
    await instance.close();
  }
});

test("Dashboard HTTPS OAuth login and logout preserve Secure, HttpOnly, and SameSite=Lax cookie flags", async (t) => {
  const { env, createDashboard, eventBus, restore } = loadDashboardWithEnv({
    NODE_ENV: "production",
    SESSION_SECRET: "test-production-session-secret-0123456789abcdef",
    TRUST_PROXY: "1",
    HTTPS_REDIRECT: "true",
    DISCORD_CLIENT_ID: "123456789012345678",
    DISCORD_CLIENT_SECRET: "test-oauth-client-secret",
    DISCORD_CALLBACK_URL: "https://naura.example.com/auth/discord/callback",
    DASHBOARD_ORIGIN: "https://naura.example.com",
    DASHBOARD_HOST: "127.0.0.1",
    DASHBOARD_PORT: "0",
    WEBHOOK_PORT: "0",
  });
  t.after(restore);

  assert.equal(
    env.CALLBACK_URL,
    "https://naura.example.com/auth/discord/callback",
  );

  const baseEcoListeners = eventBus.listenerCount("economy:transaction");
  const baseSysListeners = eventBus.listenerCount("system:log");

  const mockClient = {
    uptime: 1000,
    ws: { ping: 10 },
    isReady: () => true,
    guilds: { cache: new Map() },
    users: { cache: new Map() },
    user: { tag: "Naura#0000" },
  };
  const { webServer, webhookServer, close } = createDashboard(mockClient);

  try {
    await waitForListening(webServer);
    await waitForListening(webhookServer);
    const port = webServer.address().port;

    const loginRes = await requestHttp(
      port,
      "/auth/discord?returnTo=/profile",
      {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "https",
      },
    );
    assert.equal(loginRes.status, 302);
    assert.ok(
      String(loginRes.headers.location || "").startsWith(
        "https://discord.com/api/oauth2/authorize",
      ),
    );
    assert.ok(
      String(loginRes.headers.location || "").includes(
        "redirect_uri=https%3A%2F%2Fnaura.example.com%2Fauth%2Fdiscord%2Fcallback",
      ),
    );

    const loginCookies = []
      .concat(loginRes.headers["set-cookie"] || [])
      .join("; ");
    assert.ok(
      loginCookies.includes("naura.sid="),
      "Session cookie naura.sid harus dikirim",
    );
    assert.match(loginCookies, /HttpOnly/i);
    assert.match(loginCookies, /SameSite=Lax/i);
    assert.match(loginCookies, /;\s*Secure(?:;|$)/i);

    const logoutRes = await requestHttp(
      port,
      "/auth/logout",
      {
        Host: "naura.example.com",
        "X-Forwarded-Proto": "https",
        Origin: "https://naura.example.com",
      },
      "POST",
    );
    assert.equal(logoutRes.status, 302);
    assert.equal(logoutRes.headers.location, "/");

    const logoutCookies = []
      .concat(logoutRes.headers["set-cookie"] || [])
      .join("; ");
    assert.ok(
      logoutCookies.includes("naura.sid="),
      "Logout harus menghapus cookie naura.sid",
    );
    assert.match(logoutCookies, /HttpOnly/i);
    assert.match(logoutCookies, /SameSite=Lax/i);
    assert.match(logoutCookies, /;\s*Secure(?:;|$)/i);
  } finally {
    await close();
  }

  assert.equal(webServer.listening, false);
  assert.equal(webhookServer.listening, false);
  assert.equal(eventBus.listenerCount("economy:transaction"), baseEcoListeners);
  assert.equal(eventBus.listenerCount("system:log"), baseSysListeners);
});
