"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

// Pajak Pratama Dollar dipisahkan dari kolam Sukamaju Koin.
function defineEconomyTransferTax(connection) {
  return connection.define(
    "EconomyTransferTax",
    {
      id: {
        type:
          connection.getDialect() === "sqlite"
            ? DataTypes.INTEGER
            : DataTypes.BIGINT,
        primaryKey: true,
        autoIncrement: true,
      },
      amount: { type: DataTypes.INTEGER, allowNull: false },
    },
    { tableName: "economy_transfer_taxes", timestamps: true },
  );
}

module.exports = defineEconomyTransferTax(sequelize);
module.exports.defineEconomyTransferTax = defineEconomyTransferTax;
