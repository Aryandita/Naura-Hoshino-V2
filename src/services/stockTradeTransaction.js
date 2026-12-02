"use strict";

const { Transaction } = require("sequelize");

/** Mutasi harga, saham dan saldo dalam satu transaksi database. */
async function executeStockTrade({
  sequelize,
  ServerStock,
  UserStockHolding,
  UserSurvival,
  userId,
  ticker,
  action,
  quantity,
}) {
  const qty = Number(quantity);
  const side = typeof action === "string" ? action.toUpperCase() : "";
  if (
    !userId ||
    !ticker ||
    !Number.isSafeInteger(qty) ||
    qty < 1 ||
    qty > 2147483647 ||
    !["BUY", "SELL"].includes(side)
  ) {
    return { success: false, reason: "INVALID_TRADE" };
  }
  const isSqlite = sequelize.getDialect() === "sqlite";
  return sequelize.transaction(
    isSqlite ? { type: Transaction.TYPES.IMMEDIATE } : {},
    async (transaction) => {
      const locked = {
        transaction,
        ...(isSqlite ? {} : { lock: transaction.LOCK.UPDATE }),
      };
      const stock = await ServerStock.findOne({ where: { ticker }, ...locked });
      if (!stock) return { success: false, reason: "STOCK_NOT_FOUND" };
      const unitPrice = Number(stock.currentPrice);
      const totalCost = Math.floor(unitPrice * qty);
      if (
        !Number.isFinite(unitPrice) ||
        unitPrice <= 0 ||
        !Number.isSafeInteger(totalCost) ||
        totalCost <= 0 ||
        totalCost > 2147483647
      )
        throw new Error("Nilai transaksi saham tidak valid");
      const user = await UserSurvival.findOne({ where: { userId }, ...locked });
      if (!user)
        return {
          success: false,
          reason: side === "BUY" ? "INSUFFICIENT_FUNDS" : "USER_NOT_FOUND",
          cost: totalCost,
        };
      const balance = Number(user.sukamajuCoins);
      if (!Number.isSafeInteger(balance) || balance < 0 || balance > 2147483647)
        throw new Error("Saldo saham tidak valid");
      const holding = await UserStockHolding.findOne({
        where: { userId, ticker },
        ...locked,
      });
      const owned = holding ? Number(holding.sharesOwned) : 0;
      if (!Number.isSafeInteger(owned) || owned < 0)
        throw new Error("Jumlah saham tidak valid");
      if (side === "BUY" && balance < totalCost)
        return {
          success: false,
          reason: "INSUFFICIENT_FUNDS",
          cost: totalCost,
        };
      if (side === "SELL" && owned < qty)
        return {
          success: false,
          reason: "INSUFFICIENT_SHARES",
          owned,
          requested: qty,
        };
      const nextShares = side === "BUY" ? owned + qty : owned - qty;
      const nextBalance =
        side === "BUY" ? balance - totalCost : balance + totalCost;
      if (nextShares > 2147483647 || nextBalance > 2147483647)
        throw new Error("Hasil transaksi saham di luar rentang");
      user.sukamajuCoins = nextBalance;
      await user.save({ fields: ["sukamajuCoins"], transaction });
      if (side === "BUY" && !holding) {
        await UserStockHolding.create(
          { userId, ticker, sharesOwned: qty, avgBuyPrice: unitPrice },
          { transaction },
        );
      } else if (side === "BUY") {
        holding.avgBuyPrice = Number(
          (
            (owned * Number(holding.avgBuyPrice) + totalCost) /
            nextShares
          ).toFixed(2),
        );
        holding.sharesOwned = nextShares;
        await holding.save({
          fields: ["avgBuyPrice", "sharesOwned"],
          transaction,
        });
      } else if (nextShares === 0) {
        await holding.destroy({ transaction });
      } else {
        holding.sharesOwned = nextShares;
        await holding.save({ fields: ["sharesOwned"], transaction });
      }
      const impact = Math.min(0.05, (qty / 100) * 0.01);
      stock.previousPrice = unitPrice;
      stock.currentPrice = Math.max(
        side === "SELL" ? 10 : 0,
        Number(
          (unitPrice * (side === "BUY" ? 1 + impact : 1 - impact)).toFixed(2),
        ),
      );
      await stock.save({
        fields: ["previousPrice", "currentPrice"],
        transaction,
      });
      return side === "BUY"
        ? {
            success: true,
            action: side,
            ticker,
            quantity: qty,
            unitPrice,
            totalCost,
            currentShares: nextShares,
            newStockPrice: stock.currentPrice,
          }
        : {
            success: true,
            action: side,
            ticker,
            quantity: qty,
            unitPrice,
            totalGained: totalCost,
            remainingShares: nextShares,
            newStockPrice: stock.currentPrice,
          };
    },
  );
}

module.exports = { executeStockTrade };
