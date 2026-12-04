"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

// Pre-warm heavy static modules before node:test per-test timeout starts
require("express");
require("../src/utils/NauraContainerBuilder");
require("../src/utils/survivalUIHelper");
require("../src/models/UserProfile");
require("../src/config/ui");
require("../dashboard/routes/donationWebhooks");

function loadEnvWithOverrides(t, overrides) {
  overrides = { PORT: undefined, SERVER_PORT: undefined, ...overrides };
  const saved = {};
  for (const [k, v] of Object.entries(overrides)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }

  const envId = require.resolve("../src/config/env");
  delete require.cache[envId];
  const env = require("../src/config/env");

  t.after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    delete require.cache[envId];
  });

  return env;
}

function loadWebhooksWithEnv(t, overrides) {
  const saved = {};
  for (const [k, v] of Object.entries(overrides)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }

  const envId = require.resolve("../src/config/env");
  const webhooksId = require.resolve("../dashboard/routes/webhooks");
  delete require.cache[envId];
  delete require.cache[webhooksId];

  const env = require("../src/config/env");
  const createWebhookApp = require("../dashboard/routes/webhooks");

  t.after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    delete require.cache[envId];
    delete require.cache[webhooksId];
  });

  return { env, createWebhookApp };
}

function waitForListening(server) {
  if (!server || server.listening) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const onListen = () => {
      server.off("error", onError);
      resolve();
    };
    const onError = (err) => {
      server.off("listening", onListen);
      reject(err);
    };
    server.once("listening", onListen);
    server.once("error", onError);
  });
}

function closeServer(server) {
  return new Promise((resolve) => {
    if (!server) return resolve();
    server.closeAllConnections?.();
    if (!server.listening && !server._handle) return resolve();
    server.close(() => resolve());
  });
}

function requestJson(port, path) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path, method: "GET" },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");
          resolve({ status: res.statusCode, body: JSON.parse(body) });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

test("dashboard uses the host allocation before local settings and keeps webhook port independent", (t) => {
  {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: "0",
      SERVER_PORT: "4000",
      WEBHOOK_PORT: "0",
    });
    assert.equal(env.DASHBOARD_PORT, 4000);
    assert.equal(env.WEBHOOK_PORT, 0);
  }

  {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: undefined,
      SERVER_PORT: "0",
    });
    assert.equal(env.DASHBOARD_PORT, 0);
  }

  {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: "",
      SERVER_PORT: "0",
    });
    assert.equal(env.DASHBOARD_PORT, 0);
  }

  {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: "   ",
      SERVER_PORT: "8080",
    });
    assert.equal(env.DASHBOARD_PORT, 8080);
  }

  {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: undefined,
      SERVER_PORT: undefined,
      WEBHOOK_PORT: undefined,
    });
    assert.equal(env.DASHBOARD_PORT, 3000);
    assert.equal(env.WEBHOOK_PORT, 3071);
  }

  {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: '"0"',
      WEBHOOK_PORT: '"0"',
    });
    assert.equal(env.DASHBOARD_PORT, 0);
    assert.equal(env.WEBHOOK_PORT, 0);
  }

  {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: " 0 ",
      WEBHOOK_PORT: " 0 ",
    });
    assert.equal(env.DASHBOARD_PORT, 0);
    assert.equal(env.WEBHOOK_PORT, 0);
  }
});

test("Trivia prefers the platform PORT and respects the configured bind address", (t) => {
  const env = loadEnvWithOverrides(t, {
    PORT: "10000",
    DASHBOARD_PORT: "3000",
    SERVER_PORT: "3772",
    DASHBOARD_HOST: "127.0.0.1",
  });
  assert.equal(env.TRIVIA_PORT, 10000);
  assert.equal(env.DASHBOARD_HOST, "127.0.0.1");
  assert.equal(env.DASHBOARD_PORT, 3772);
});

test("dashboard uses PORT on hosts without SERVER_PORT", (t) => {
  const env = loadEnvWithOverrides(t, { PORT: "4567", DASHBOARD_PORT: "3000" });
  assert.equal(env.DASHBOARD_PORT, 4567);
});

test("Trivia uses the allocation port when PORT and DASHBOARD_PORT are absent or invalid", (t) => {
  const env = loadEnvWithOverrides(t, {
    PORT: "invalid",
    DASHBOARD_PORT: undefined,
    SERVER_PORT: "3772",
    DASHBOARD_HOST: undefined,
  });
  assert.equal(env.TRIVIA_PORT, 3772);
  assert.equal(env.DASHBOARD_HOST, "0.0.0.0");
});

test("env rejects invalid, negative, float, and out-of-range ports while accepting 65535", (t) => {
  const invalidValues = [
    "-1",
    "-3000",
    "3000.5",
    "0.0",
    "3000abc",
    "abc",
    "65536",
    "70000",
  ];

  for (const bad of invalidValues) {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: bad,
      SERVER_PORT: undefined,
      WEBHOOK_PORT: bad,
    });
    assert.equal(
      env.DASHBOARD_PORT,
      3000,
      `expected DASHBOARD_PORT fallback 3000 for ${bad}`,
    );
    assert.equal(
      env.WEBHOOK_PORT,
      3071,
      `expected WEBHOOK_PORT fallback 3071 for ${bad}`,
    );
  }

  {
    const env = loadEnvWithOverrides(t, {
      DASHBOARD_PORT: "65535",
      WEBHOOK_PORT: "65535",
    });
    assert.equal(env.DASHBOARD_PORT, 65535);
    assert.equal(env.WEBHOOK_PORT, 65535);
    assert.equal(Object.keys(env).includes("parsePort"), false);
    assert.equal(env.parsePort(0, 3000), 0);
    assert.equal(env.parsePort(65535, 3000), 65535);
    assert.equal(env.parsePort(-1, 3000), 3000);
    assert.equal(env.parsePort(3000.5, 3000), 3000);
    assert.equal(env.parsePort(Number.NaN, 3000), 3000);
    assert.equal(env.parsePort(Number.POSITIVE_INFINITY, 3000), 3000);
    assert.equal(env.parsePort(65536, 3000), 3000);
  }
});

test("env parses TRUST_PROXY, HTTPS_REDIRECT, DISCORD_CALLBACK_URL, and DASHBOARD_ORIGIN", (t) => {
  const proxyCases = [
    [undefined, false],
    ["", false],
    ["false", false],
    ["0", false],
    ["true", true],
    ["1", 1],
    ["2", 2],
    ["loopback", "loopback"],
  ];

  for (const [raw, expected] of proxyCases) {
    const env = loadEnvWithOverrides(t, { TRUST_PROXY: raw });
    assert.equal(env.TRUST_PROXY, expected);
  }

  {
    const env = loadEnvWithOverrides(t, {
      HTTPS_REDIRECT: "true",
      DISCORD_CALLBACK_URL: '"https://naura.example.com/auth/discord/callback"',
      DASHBOARD_ORIGIN: '"https://naura.example.com"',
    });
    assert.equal(env.HTTPS_REDIRECT, true);
    assert.equal(
      env.CALLBACK_URL,
      "https://naura.example.com/auth/discord/callback",
    );
    assert.equal(env.DASHBOARD_ORIGIN, "https://naura.example.com");
  }

  {
    const env = loadEnvWithOverrides(t, {
      HTTPS_REDIRECT: '"true"',
      DASHBOARD_ORIGIN: undefined,
    });
    assert.equal(env.HTTPS_REDIRECT, true);
    assert.equal(env.DASHBOARD_ORIGIN, "");
  }

  {
    const env = loadEnvWithOverrides(t, {
      HTTPS_REDIRECT: "false",
    });
    assert.equal(env.HTTPS_REDIRECT, false);
  }
});

test("webhooks.js honors WEBHOOK_PORT=0, exposes webhookServer, serves health, and handles EADDRINUSE", async (t) => {
  const mockClient = {
    users: { fetch: async () => null },
  };

  // 1. Ephemeral port 0
  {
    const { env, createWebhookApp } = loadWebhooksWithEnv(t, {
      NODE_ENV: "test",
      WEBHOOK_PORT: "0",
    });
    assert.equal(env.WEBHOOK_PORT, 0);

    const webhookApp = createWebhookApp(mockClient);
    assert.ok(webhookApp.webhookServer, "webhookServer must be exposed");
    try {
      await waitForListening(webhookApp.webhookServer);
      const boundPort = webhookApp.webhookServer.address().port;
      assert.ok(boundPort > 0, "ephemeral webhook port must be > 0");

      const health = await requestJson(boundPort, "/api/webhook/health");
      assert.equal(health.status, 200);
      assert.deepEqual(health.body, { ok: true });
    } finally {
      await closeServer(webhookApp.webhookServer);
    }
  }

  // 2. Opt-out listening
  {
    const { createWebhookApp } = loadWebhooksWithEnv(t, {
      NODE_ENV: "test",
      WEBHOOK_PORT: "0",
    });
    const webhookApp = createWebhookApp(mockClient, { listen: false });
    assert.equal(webhookApp.webhookServer, null);
  }

  // 3. EADDRINUSE graceful handling without uncaught exception
  {
    const blocker = http.createServer((_req, res) => res.end("busy"));
    await new Promise((resolve) => blocker.listen(0, resolve));
    const occupiedPort = blocker.address().port;
    t.after(() => closeServer(blocker));

    const { createWebhookApp } = loadWebhooksWithEnv(t, {
      NODE_ENV: "test",
      WEBHOOK_PORT: String(occupiedPort),
    });

    const webhookApp = createWebhookApp(mockClient);
    const server = webhookApp.webhookServer;
    if (server) {
      await new Promise((resolve) => {
        server.once("error", resolve);
        server.on("listening", () => {
          if (server.listening) resolve();
        });
      });
    }
    assert.equal(webhookApp.webhookServer, null);
  }
});
