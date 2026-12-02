"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Sequelize, DataTypes } = require("sequelize");
const { dispatchGreenhouseAlerts } = require("./greenhouseAlertService");
const farmWebhook = require("./farmNotificationWebhook");
const webhookDispatcher = require("./webhookDispatcher");

test("greenhouse menelusuri beberapa halaman SQLite dan meneruskan tanaman matang ke webhook", async (t) => {
  const database = new Sequelize({
    dialect: "sqlite",
    storage: ":memory:",
    logging: false,
  });
  t.after(() => database.close());
  const UserGreenhouse = database.define(
    "UserGreenhouse",
    {
      userId: { type: DataTypes.STRING(191), primaryKey: true },
      gridLevel: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      slots: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
      totalHarvests: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
    },
    { tableName: "user_greenhouses", timestamps: true },
  );
  await database.sync();
  const ids = Array.from(
    { length: 7 },
    (_, index) => `1000000000000000${index}`,
  );
  await UserGreenhouse.bulkCreate(
    ids.map((userId, index) => ({
      userId,
      slots:
        index === 2
          ? []
          : [
              {
                cropState: index === 4 ? "growing" : "ready",
                slotIndex: 0,
                plantedAt: `sqlite-test-${index}`,
                seedId: "seed",
                seedName: "Seed",
              },
            ],
    })),
  );
  await UserGreenhouse.create({
    userId: "invalid",
    slots: [{ cropState: "ready" }],
  });

  const sent = [];
  t.mock.method(
    farmWebhook,
    "getWebhook",
    async () => "https://example.invalid/webhook",
  );
  t.mock.method(webhookDispatcher, "dispatch", async (_url, event, payload) => {
    sent.push({ event, payload });
    return true;
  });
  const page = t.mock.method(UserGreenhouse, "findAll");
  const run = () =>
    dispatchGreenhouseAlerts({
      UserGreenhouse,
      farmWebhook,
      isUserId: (id) => /^\d{17}$/.test(id),
      pageSize: 3,
    });
  await run();
  assert.equal(page.mock.callCount(), 3);
  assert.deepEqual(
    sent.map(({ payload }) => payload.userId),
    ids.filter((_, index) => index !== 2 && index !== 4),
  );
  assert.ok(
    sent.every(
      ({ event, payload }) =>
        event === "farm.harvest_ready" && payload.readyCount === 1,
    ),
  );
  await run();
  assert.equal(sent.length, 5, "slot yang sama tidak dikirim ulang");
});

test("pengiriman webhook yang gagal dapat dicoba kembali pada siklus berikutnya", async (t) => {
  const userId = "10000000000009999";
  const greenhouse = {
    slots: [{ cropState: "ready", slotIndex: 1, plantedAt: "retry-test" }],
  };
  t.mock.method(
    farmWebhook,
    "getWebhook",
    async () => "https://example.invalid/webhook",
  );
  const dispatch = t.mock.method(
    webhookDispatcher,
    "dispatch",
    async () => false,
  );
  assert.equal(
    (await farmWebhook.checkAndNotifyHarvest(userId, greenhouse)).dispatched,
    false,
  );
  dispatch.mock.mockImplementation(async () => {
    throw new Error("offline");
  });
  await assert.rejects(
    farmWebhook.checkAndNotifyHarvest(userId, greenhouse),
    /offline/,
  );
  dispatch.mock.mockImplementation(async () => true);
  assert.equal(
    (await farmWebhook.checkAndNotifyHarvest(userId, greenhouse)).dispatched,
    true,
  );
  assert.equal(
    (await farmWebhook.checkAndNotifyHarvest(userId, greenhouse)).dispatched,
    false,
  );
  assert.equal(dispatch.mock.callCount(), 3);
});
