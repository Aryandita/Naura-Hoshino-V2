"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");

const env = require("../../src/config/env");
const lifecycleManager = require("../../src/managers/lifecycleManager");
const createOwnerRouter = require("./owner");

function startTestApp(user) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = user;
    req.isAuthenticated = () => Boolean(user);
    next();
  });
  app.use(createOwnerRouter({}));
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
      });
    });
  });
}

async function postJson(baseUrl, routePath, body) {
  const res = await fetch(`${baseUrl}${routePath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { status: res.status, data };
}

test("owner shutdown endpoints enforce phrase check and schedule lifecycle calls", async () => {
  const ownerId = "123456789012345678";
  const prevOwners = env.OWNER_IDS;
  const origShutdown = lifecycleManager.executeShutdown;
  const origDestructive = lifecycleManager.executeDestructiveShutdown;

  const calls = { shutdown: 0, destructive: 0 };
  env.OWNER_IDS = [ownerId];
  lifecycleManager.executeShutdown = async () => {
    calls.shutdown += 1;
  };
  lifecycleManager.executeDestructiveShutdown = async () => {
    calls.destructive += 1;
  };

  const { server, baseUrl } = await startTestApp({
    id: ownerId,
    username: "TestOwner",
  });

  try {
    const badMissing = await postJson(
      baseUrl,
      "/api/owner/destructive-shutdown",
      {},
    );
    assert.equal(badMissing.status, 400);
    assert.equal(badMissing.data.success, false);

    const badPhrase = await postJson(
      baseUrl,
      "/api/owner/destructive-shutdown",
      { confirmPhrase: "WRONG" },
    );
    assert.equal(badPhrase.status, 400);
    assert.equal(badPhrase.data.success, false);

    const okShutdown = await postJson(baseUrl, "/api/owner/shutdown", {
      reason: "Test graceful shutdown",
    });
    assert.equal(okShutdown.status, 200);
    assert.equal(okShutdown.data.success, true);

    const okDestructive = await postJson(
      baseUrl,
      "/api/owner/destructive-shutdown",
      { confirmPhrase: lifecycleManager.DESTRUCTIVE_CONFIRM_PHRASE },
    );
    assert.equal(okDestructive.status, 200);
    assert.equal(okDestructive.data.success, true);

    await new Promise((r) => setTimeout(r, 950));
    assert.equal(calls.shutdown, 1);
    assert.equal(calls.destructive, 1);
  } finally {
    server.close();
    env.OWNER_IDS = prevOwners;
    lifecycleManager.executeShutdown = origShutdown;
    lifecycleManager.executeDestructiveShutdown = origDestructive;
  }
});
