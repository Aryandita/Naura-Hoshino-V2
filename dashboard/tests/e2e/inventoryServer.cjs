"use strict";

async function start() {
  if (!process.send)
    throw new Error("Inventory fixture requires an IPC parent");
  const env = require("../../../src/config/env");
  if (!env.ISOLATED_TESTS || !env.USE_SQLITE)
    throw new Error("Inventory fixture requires isolated SQLite");
  const express = require("express");
  const { sequelize } = require("../../../src/config/database");
  const UserProfile = require("../../../src/models/UserProfile");
  const UserSurvival = require("../../../src/models/UserSurvival");
  const GameItem = require("../../../src/models/GameItem");
  const createUserRouter = require("../../routes/user");

  await UserProfile.sync();
  await UserSurvival.sync();
  await GameItem.sync();
  await GameItem.bulkCreate([
    { id: "wood", name: "Kayu", sellPrice: 50 },
    { id: "sword", name: "Pedang Dasar", category: "weapon", sellPrice: 500 },
    { id: "quest_item", name: "Barang Misi", category: "quest", sellPrice: 50 },
  ]);

  const app = express();
  app.use(express.json());
  let nextUserId = 123456789012345670n;
  app.post("/fixture", async (req, res) => {
    const userId = String(nextUserId++);
    await UserProfile.create({ userId, inventory: req.body.items });
    await UserSurvival.create({ userId, sukamajuCoins: 1000 });
    res.json({ userId });
  });
  app.use((req, _res, next) => {
    const userId = req.get("x-fixture-user");
    if (userId) req.user = { id: userId, username: "TraderUser" };
    req.isAuthenticated = () => Boolean(req.user);
    next();
  });
  app.use(createUserRouter({}));
  const server = app.listen(0, "127.0.0.1", () => {
    process.send({ port: server.address().port });
  });
  process.on("disconnect", () => {
    server.closeAllConnections();
    server.close(() => sequelize.close());
  });
}

start().catch((error) => {
  console.error(error);
  process.exitCode = 1;
  process.disconnect?.();
});
