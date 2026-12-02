"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

function defineEconomyEventOutbox(connection) {
  return connection.define(
    "EconomyEventOutbox",
    {
      eventId: { type: DataTypes.STRING(64), primaryKey: true },
      payload: { type: DataTypes.JSON, allowNull: false },
      dispatchedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      tableName: "economy_event_outbox",
      timestamps: true,
      indexes: [{ fields: ["dispatchedAt", "createdAt"] }],
    },
  );
}

module.exports = defineEconomyEventOutbox(sequelize);
module.exports.defineEconomyEventOutbox = defineEconomyEventOutbox;
