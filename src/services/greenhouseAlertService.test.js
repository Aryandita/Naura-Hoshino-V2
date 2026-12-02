"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Op } = require("sequelize");
const { dispatchGreenhouseAlerts } = require("./greenhouseAlertService");

test("notifikasi greenhouse memproses semua halaman dan melewati data yang tidak layak", async () => {
  const data = [
    { userId: "1", slots: [1] },
    { userId: "2", slots: [] },
    { userId: "3", slots: [1] },
    { userId: "4", slots: [1] },
    { userId: "bad", slots: [1] },
  ];
  const calls = [];
  const sent = [];
  const UserGreenhouse = {
    findAll: async (options) => {
      calls.push(options);
      const cursor = options.where.userId?.[Op.gt];
      return data
        .filter((row) => !cursor || row.userId > cursor)
        .slice(0, options.limit);
    },
  };
  await dispatchGreenhouseAlerts({
    UserGreenhouse,
    farmWebhook: { checkAndNotifyHarvest: async (id) => sent.push(id) },
    isUserId: (id) => /^\d+$/.test(id),
    pageSize: 2,
  });
  assert.deepEqual(sent, ["1", "3", "4"]);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((call) => call.limit === 2));
  assert.deepEqual(calls[0].order, [["userId", "ASC"]]);
});
