"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { Sequelize, DataTypes } = require("sequelize");
const { createRouter } = require("./telemetry");
const { sequelize } = require("../../../src/managers/dbManager");
const UserProfile = require("../../../src/models/UserProfile");
const UserSurvival = require("../../../src/models/UserSurvival");
const ServerTreasury = require("../../../src/models/ServerTreasury");

test("30 koneksi HTTP SSE menerima snapshot dari SQLite yang digunakan bersama", async (t) => {
  const database = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => database.close());
  const Profile = database.define("Profile", {
    userId: DataTypes.STRING,
    economy_bank: DataTypes.INTEGER,
  });
  const Survival = database.define("Survival", {
    userId: DataTypes.STRING,
  });
  const Treasury = database.define("Treasury", {
    lotteryJackpot: DataTypes.INTEGER,
    noviceAidPool: DataTypes.INTEGER,
    wanderingMerchantPool: DataTypes.INTEGER,
  });
  await database.sync();
  await Profile.bulkCreate([
    { userId: "100000000000000001", economy_bank: 50 },
    { userId: "100000000000000002", economy_bank: 75 },
  ]);
  await Survival.create({ userId: "100000000000000001" });
  await Treasury.create({
    lotteryJackpot: 3,
    noviceAidPool: 2,
    wanderingMerchantPool: 1,
  });
  const authenticate = t.mock.method(
    sequelize,
    "authenticate",
    database.authenticate.bind(database),
  );
  const count = t.mock.method(
    UserProfile,
    "count",
    Profile.count.bind(Profile),
  );
  t.mock.method(UserProfile, "sum", Profile.sum.bind(Profile));
  t.mock.method(UserSurvival, "count", Survival.count.bind(Survival));
  t.mock.method(ServerTreasury, "findOne", Treasury.findOne.bind(Treasury));
  const app = express();
  app.use((req, _res, next) => {
    req.user = { id: "test-user" };
    req.isAuthenticated = () => true;
    next();
  });
  app.use(createRouter({ guilds: { cache: { size: 2 } } }));
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  t.after(() => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  });
  const controllers = Array.from({ length: 30 }, () => new AbortController());
  t.after(() => controllers.forEach((controller) => controller.abort()));
  const url = `http://127.0.0.1:${server.address().port}/realtime/stream`;
  const payloads = await Promise.all(
    controllers.map(async (controller) => {
      const response = await fetch(url, { signal: controller.signal });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /text\/event-stream/);
      const reader = response.body.getReader();
      const first = await reader.read();
      const frame = new TextDecoder().decode(first.value);
      assert.match(frame, /^event: snapshot\ndata: /);
      return JSON.parse(frame.split("\n")[1].slice(6));
    }),
  );
  assert.ok(
    payloads.every(
      ({ overview }) =>
        overview.registeredUsers === 2 &&
        overview.activeSurvivalPlayers === 1 &&
        overview.treasuryPoolNc === 125 &&
        overview.treasuryPoolNsf === 6,
    ),
  );
  assert.equal(authenticate.mock.callCount(), 1);
  assert.equal(count.mock.callCount(), 1);
});
