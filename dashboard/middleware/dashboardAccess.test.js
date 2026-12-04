"use strict";

const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const express = require("express");
const env = require("../../src/config/env");
const { requireLiveGuildManager, requireOwner } = require("./auth");
const {
  getDashboardAccess,
  protectDashboardDocuments,
  registerPrivilegedPages,
} = require("./dashboardAccess");

const guildA = "123456789012345678";
const guildB = "223456789012345678";
const moderator = "323456789012345678";
const ordinary = "423456789012345678";
const owner = "523456789012345678";

test("halaman dan rute live memverifikasi sesi, pemilik bot, dan pasangan guild Discord", async (t) => {
  const oldOwnerIds = env.OWNER_IDS;
  env.OWNER_IDS = [owner];
  t.after(() => {
    env.OWNER_IDS = oldOwnerIds;
  });
  const users = {
    member: { id: ordinary, guilds: [{ id: guildA, permissions: "0" }] },
    moderator: {
      id: moderator,
      guilds: [
        { id: guildA, permissions: "32" },
        { id: guildB, permissions: "0" },
      ],
    },
    owner: { id: owner, guilds: [{ id: guildA, permissions: "0" }] },
  };
  let currentPermission = true;
  let returnedId = moderator;
  let returnedGuild = guildA;
  let unavailable = false;
  const client = {
    guilds: {
      cache: new Map(
        [guildA, guildB].map((id) => [
          id,
          {
            members: {
              async fetch(options) {
                assert.equal(options.force, true);
                if (unavailable) throw new Error("Discord unavailable");
                return {
                  id: returnedId,
                  guild: { id: returnedGuild },
                  permissions: {
                    has: () =>
                      id === guildA &&
                      options.user === moderator &&
                      currentPermission,
                  },
                };
              },
            },
          },
        ]),
      ),
    },
  };

  const app = express();
  app.locals.discordClient = client;
  app.use(express.json());
  app.use(protectDashboardDocuments);
  app.use((req, _res, next) => {
    req.user = users[req.get("session-fixture")];
    req.isAuthenticated = () => Boolean(req.user);
    next();
  });
  app.get("/auth/dashboard-access", getDashboardAccess);
  app.post("/fixture/guild/:guildId", requireLiveGuildManager, (req, res) =>
    res.json({ guildId: req.guildId }),
  );
  app.get("/fixture/owner", requireOwner, (req, res) => res.sendStatus(204));
  registerPrivilegedPages(
    app,
    (file) => (req, res) => res.json({ file, guildId: req.guildId }),
  );

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const base = "http://127.0.0.1:" + server.address().port;
  function request(route, user, body) {
    const headers = user ? { "session-fixture": user } : {};
    return fetch(base + route, {
      headers: body
        ? { ...headers, "Content-Type": "application/json" }
        : headers,
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      redirect: "manual",
    });
  }

  assert.equal((await request("/automod")).status, 401);
  assert.equal((await request("/admin?preview=1")).status, 401);
  assert.equal((await request("/overview?demo=1", "member")).status, 403);
  assert.equal((await request("/admin", "moderator")).status, 403);
  assert.equal((await request("/fixture/owner", "owner")).status, 204);
  assert.equal((await request("/topology", "owner")).status, 200);
  assert.equal((await request("/src/pages/admin.html", "owner")).status, 404);

  assert.deepEqual(
    await (await request("/auth/dashboard-access", "member")).json(),
    { owner: false, guildId: null },
  );
  assert.deepEqual(
    await (await request("/auth/dashboard-access", "owner")).json(),
    { owner: true, guildId: null },
  );
  const moderatorEntry = await request("/auth/dashboard-access", "moderator");
  assert.match(moderatorEntry.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await moderatorEntry.json(), {
    owner: false,
    guildId: guildA,
  });

  const redirect = await request("/automod", "moderator");
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get("location"), "/automod?guildId=" + guildA);
  assert.equal(
    (await request("/automod?guildId=" + guildA, "moderator")).status,
    200,
  );
  assert.equal(
    (await request("/automod?guildId=" + guildA, "owner")).status,
    403,
  );
  assert.equal(
    (await request("/automod?guildId=" + guildB, "moderator")).status,
    403,
  );

  const target = "/fixture/guild/" + guildA;
  assert.equal(
    (await request(target, "moderator", { guildId: guildB })).status,
    400,
  );
  assert.equal(
    (await request("/fixture/guild/sandbox", "moderator", {})).status,
    400,
  );
  assert.equal((await request(target, "moderator", {})).status, 200);
  returnedId = ordinary;
  assert.equal((await request(target, "moderator", {})).status, 403);
  returnedId = moderator;
  returnedGuild = guildB;
  assert.equal((await request(target, "moderator", {})).status, 403);
  returnedGuild = guildA;
  currentPermission = false;
  assert.equal((await request(target, "moderator", {})).status, 403);
  unavailable = true;
  assert.equal((await request(target, "moderator", {})).status, 503);
});
