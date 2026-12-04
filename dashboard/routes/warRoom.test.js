"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const { registerWarRoom } = require("./warRoom");
const land = require("../../src/survival/engines/landEngine");
const worldBoss = require("../../src/survival/engines/worldBossEngine");
const federations = require("../../src/survival/engines/guildFederationEngine");
const ClanTerritory = require("../../src/models/ClanTerritory");

async function request(route, options = {}) {
  const router = express.Router();
  registerWarRoom(router);
  const handler = router.stack.find((entry) => entry.route?.path === route);
  let status = 200;
  let body;
  const req = { query: {}, ...options };
  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(json) {
      body = json;
    },
  };
  let index = 0;
  const next = () => handler.route.stack[index++].handle(req, res, next);
  await next();
  return { status, body };
}

test("peta War Room memakai koordinat kapling yang tersimpan dan membedakan Redis kosong dari kegagalan", async (t) => {
  const get = t.mock.method(land, "getGuildLandSnapshot", async () => ({
    source: "redis",
    land: {
      plots: {
        "2,3": {
          clanId: "clan-record",
          structures: { castle: 2 },
          defensePower: 0,
        },
      },
    },
  }));
  const actual = await request("/territory/grid", {
    query: { guildId: "123456789012345678" },
  });
  assert.equal(get.mock.calls[0].arguments[0], "123456789012345678");
  assert.equal(actual.body.claimedCount, 1);
  assert.equal(actual.body.grid[2][1].structure.name, "Iron Fortress");
  assert.equal(actual.body.grid[2][1].defensePower, 0);
  assert.deepEqual(actual.body.grid[3][3], { x: 4, y: 4, isClaimed: false });

  get.mock.mockImplementation(async () => ({
    source: "redis",
    land: { plots: {} },
  }));
  assert.equal((await request("/territory/grid")).body.claimedCount, 0);

  get.mock.mockImplementation(async () => null);
  const unavailable = await request("/territory/grid");
  assert.equal(unavailable.status, 503);
  assert.equal("grid" in unavailable.body, false);
  assert.equal(
    (await request("/territory/grid", { query: { guildId: "guild-invalid" } }))
      .status,
    400,
  );
});

test("sektor tanpa koordinat tetap terbaca sebagai daftar dari database", async (t) => {
  t.mock.method(ClanTerritory, "findAll", async () => [
    {
      name: "Sektor DB",
      clanId: 42,
      clanName: "Klan DB",
      controlPoints: 0,
      maxControlPoints: 1000,
    },
  ]);
  const { body } = await request("/territory/sectors");
  assert.deepEqual(body.sectors, [
    {
      name: "Sektor DB",
      claimed: true,
      clanName: "Klan DB",
      controlPoints: 0,
      maxControlPoints: 1000,
    },
  ]);
});

test("menara hanya ditampilkan dari mesin game, tanpa nilai minimum pertahanan rekaan", async (t) => {
  const get = t.mock.method(federations, "getRelicTowers", () => [
    {
      id: "tower",
      name: "Menara sesi",
      defenseHp: 0,
      maxHp: 500,
      controllerFedId: null,
    },
  ]);
  const towers = (await request("/territory/towers")).body;
  assert.equal(towers.source, "game-session");
  assert.equal(towers.towers[0].defensePercent, 0);
  assert.equal(towers.towers[0].controllerFedName, null);

  get.mock.mockImplementation(() => []);
  assert.deepEqual((await request("/territory/towers")).body.towers, []);
});

test("World Boss aktif memakai HP tersimpan; raid kosong dan gagal memiliki status berbeda", async (t) => {
  const get = t.mock.method(worldBoss, "getActiveBoss", async () => ({
    name: "Boss sesi",
    endTime: new Date(Date.now() + 4 * 60000),
    currentHp: 25,
    maxHp: 100,
    shieldHp: 0,
    maxShieldHp: 10,
  }));
  const active = (await request("/world-boss/active")).body.boss;
  assert.equal(active.hpPercent, 25);
  assert.equal(active.shieldPercent, 0);
  assert.equal(active.remainingMinutes, 4);

  get.mock.mockImplementation(async () => ({
    name: "Raid selesai",
    endTime: new Date(0),
  }));
  assert.equal((await request("/world-boss/active")).body.boss, null);
  get.mock.mockImplementation(async () => null);
  assert.equal((await request("/world-boss/active")).body.boss, null);
  get.mock.mockImplementation(async () => {
    throw new Error("Store unavailable");
  });
  assert.equal((await request("/world-boss/active")).status, 503);
});

test("riwayat dan klaim simulasi tidak memberikan respons sukses", async () => {
  assert.equal((await request("/territory/logs")).status, 503);
  assert.equal((await request("/territory/claim")).status, 401);
  assert.equal(
    (
      await request("/territory/claim", {
        isAuthenticated: () => true,
        user: { id: "123456789012345678" },
      })
    ).status,
    503,
  );
});
