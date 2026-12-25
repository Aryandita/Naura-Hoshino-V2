"use strict";

const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/database");

const UserCafe = sequelize.define(
  "UserCafe",
  {
    userId: {
      type: DataTypes.STRING(32),
      primaryKey: true,
    },
    cafeName: {
      type: DataTypes.STRING(64),
      allowNull: false,
      defaultValue: "Kedai Kopitiam Sukamaju",
    },
    level: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    reputation: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    unlockedRecipes: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: ["kopi_gula_aren", "soto_mie_pratama"],
    },
    activeDishes: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: {}, // { recipeId: count }
    },
    theme: {
      type: DataTypes.STRING(32),
      allowNull: false,
      defaultValue: "KEDAI_SUKAMAJU", // KEDAI_SUKAMAJU, KOPITIAM_PRATAMA, SERAMBI_KHULKHAS
    },
    branch: {
      type: DataTypes.STRING(32),
      allowNull: false,
      defaultValue: "desa_sukamaju", // desa_sukamaju | kota_pratama
    },
    pratamaUnlocked: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    customersServed: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    uncollectedRevenue: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    uncollectedPd: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    lastCollectedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "user_cafes",
    timestamps: true,
  },
);

module.exports = UserCafe;
