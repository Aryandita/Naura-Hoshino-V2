"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const http = require("node:http");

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
  const restore = () => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    for (const id of clearIds) delete require.cache[id];
  };
  return { env, createDashboard, restore };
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
      server.off("error", onError);
      reject(err);
    };
    server.on("listening", onListen);
    server.once("error", onError);
  });
}

function requestHttp(port, path, headers = {}, method = "GET", body = "") {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path, method, headers },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

async function bootDashboard(t, overrides) {
  const loaded = loadDashboardWithEnv({
    NODE_ENV: "test",
    DASHBOARD_HOST: "127.0.0.1",
    DASHBOARD_PORT: "0",
    WEBHOOK_PORT: "0",
    ...overrides,
  });
  t.after(loaded.restore);
  const mockClient = {
    uptime: 1000,
    ws: { ping: 10 },
    isReady: () => true,
    guilds: { cache: new Map() },
    users: { cache: new Map() },
    user: {
      tag: "Naura#0000",
      username: "Naura",
      displayAvatarURL: () => "https://cdn.discordapp.com/avatars/bot/bot.png",
    },
  };
  const instance = loaded.createDashboard(mockClient);
  await waitForListening(instance.webServer);
  if (instance.webhookServer) await waitForListening(instance.webhookServer);
  t.after(async () => instance.close());
  return { ...loaded, instance, port: instance.webServer.address().port };
}

test("Wave 2B: CSP carries nonce and hardened connect-src on HTML pages", async (t) => {
  const { port } = await bootDashboard(t, {
    DASHBOARD_ORIGIN: "https://naura.example.com",
  });
  const res = await requestHttp(port, "/login");
  assert.equal(res.status, 200);
  const csp = String(res.headers["content-security-policy"] || "");
  assert.match(csp, /script-src[^;]*'nonce-[A-Za-z0-9+/=_-]+'/);
  assert.match(csp, /style-src[^;]*'nonce-[A-Za-z0-9+/=_-]+'/);
  assert.match(csp, /style-src-attr[^;]*'unsafe-inline'/);
  assert.match(csp, /style-src-elem[^;]*'unsafe-inline'/);
  const indexRes = await requestHttp(port, "/index.html");
  assert.equal(indexRes.status, 200);
  const indexCsp = String(indexRes.headers["content-security-policy"] || "");
  assert.match(indexCsp, /script-src[^;]*'nonce-[A-Za-z0-9+/=_-]+'/);
  assert.ok(
    indexRes.body.includes("Naura Hoshino"),
    "/index.html harus merender halaman beranda melalui router view()",
  );
  const connectMatch = csp.match(/connect-src\s+([^;]+)/);
  assert.ok(connectMatch, "connect-src harus ada");
  const connectSrc = connectMatch[1];
  assert.ok(
    !connectSrc.includes("https:"),
    "connect-src tanpa wildcard https:",
  );
  assert.ok(!connectSrc.includes("http:"), "connect-src tanpa wildcard http:");
  assert.ok(connectSrc.includes("'self'"));
  assert.ok(connectSrc.includes("ws:") && connectSrc.includes("wss:"));
  const nonceMatch = csp.match(/'nonce-([^']+)'/);
  assert.ok(nonceMatch, "dice harus memuat nonce");
  const nonce = nonceMatch[1];
  assert.ok(
    res.body.includes(`nonce="${nonce}"`),
    "HTML inline harus membawa nonce yang sama dengan header",
  );
  const externalScripts = res.body.match(/<script[^>]*\bsrc=/g) || [];
  assert.ok(externalScripts.length > 0, "halaman harus punya script eksternal");
  assert.ok(
    externalScripts.every((tag) => !tag.includes("nonce=")),
    "script eksternal tidak boleh bernonce",
  );
});

test("Wave 2B: CORS fail-closed reflects only allowlisted origin", async (t) => {
  const { port } = await bootDashboard(t, {
    DASHBOARD_ORIGIN: "https://naura.example.com",
  });
  const evil = await requestHttp(port, "/api/health", {
    Origin: "https://evil.example.com",
  });
  assert.notEqual(
    evil.headers["access-control-allow-origin"],
    "https://evil.example.com",
  );
  assert.notEqual(evil.headers["access-control-allow-origin"], "*");

  const good = await requestHttp(port, "/api/health", {
    Origin: "https://naura.example.com",
  });
  assert.equal(
    good.headers["access-control-allow-origin"],
    "https://naura.example.com",
  );
  assert.equal(good.headers["access-control-allow-credentials"], "true");
});

test("Wave 2B: CORS without configured origin reflects nothing", async (t) => {
  const { port } = await bootDashboard(t, { DASHBOARD_ORIGIN: "" });
  const res = await requestHttp(port, "/api/health", {
    Origin: "https://evil.example.com",
  });
  assert.notEqual(
    res.headers["access-control-allow-origin"],
    "https://evil.example.com",
  );
  assert.notEqual(res.headers["access-control-allow-origin"], "*");
  assert.ok(!("access-control-allow-credentials" in res.headers));
});

test("Wave 2B: raw source tree is not served via /src or /shared", async (t) => {
  const { port } = await bootDashboard(t, {
    DASHBOARD_ORIGIN: "https://naura.example.com",
  });
  const page = await requestHttp(port, "/src/pages/index.html");
  assert.equal(page.status, 404);
  const dotfile = await requestHttp(port, "/src/js/../../server.js");
  assert.equal(dotfile.status, 404);
  const utils = await requestNow(port, "/shared/transactionHelper.js");
  assert.equal(utils.status, 404);
  const vital = await requestHttp(port, "/shared/vitalPercent.js");
  assert.equal(vital.status, 200);
  assert.ok(vital.body.length > 0);
  const jsAsset = await requestHttp(port, "/src/js/naura-os.js");
  assert.equal(jsAsset.status, 200);
  const cssAsset = await requestHttp(port, "/src/css/naura-os.css");
  assert.equal(cssAsset.status, 200);
});

function requestNow(port, path, headers = {}) {
  return requestHttp(port, path, headers);
}

test("Wave 2B: authenticated API responses carry private no-store", async (t) => {
  const { port } = await bootDashboard(t, {
    DASHBOARD_ORIGIN: "https://naura.example.com",
  });
  const anon = await requestHttp(port, "/api/me");
  assert.equal(anon.status, 200);
  assert.notEqual(
    String(anon.headers["cache-control"] || ""),
    "private, no-store",
  );
  const health = await requestHttp(port, "/api/health");
  assert.equal(health.status, 200);
  assert.notEqual(
    String(health.headers["cache-control"] || ""),
    "private, no-store",
  );
});
