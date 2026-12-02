"use strict";

const { Op } = require("sequelize");

/** Proses greenhouse secara bertahap dengan cursor primary key. */
async function dispatchGreenhouseAlerts({
  UserGreenhouse,
  farmWebhook,
  isUserId,
  pageSize = 200,
}) {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 1000)
    throw new Error("Ukuran halaman greenhouse tidak valid");
  let cursor = null;
  while (true) {
    const rows = await UserGreenhouse.findAll({
      attributes: ["userId", "slots"],
      where: cursor === null ? {} : { userId: { [Op.gt]: cursor } },
      order: [["userId", "ASC"]],
      limit: pageSize,
    });
    for (const row of rows) {
      if (!row.userId || !isUserId(String(row.userId))) continue;
      if (!Array.isArray(row.slots) || !row.slots.length) continue;
      await farmWebhook.checkAndNotifyHarvest(row.userId, row);
    }
    if (rows.length < pageSize) break;
    cursor = rows[rows.length - 1].userId;
  }
}

module.exports = { dispatchGreenhouseAlerts };
