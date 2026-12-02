"use strict";

const { Transaction } = require("sequelize");

/** `dispatchedAt` mencatat pemanggilan listener, bukan penerimaan socket. */
function createEconomyOutboxDispatcher({
  sequelize,
  Outbox,
  eventBus,
  logger,
  intervalMs = 5000,
}) {
  let timer = null;
  let running = false;
  let stopped = false;
  async function dispatchOnce() {
    const sqlite = sequelize.getDialect() === "sqlite";
    return sequelize.transaction(
      sqlite ? { type: Transaction.TYPES.IMMEDIATE } : {},
      async (transaction) => {
        const row = await Outbox.findOne({
          where: { dispatchedAt: null },
          order: [
            ["createdAt", "ASC"],
            ["eventId", "ASC"],
          ],
          transaction,
          ...(sqlite ? {} : { lock: true }),
        });
        if (!row) return false;
        const payload = row.payload;
        if (
          !payload ||
          typeof payload !== "object" ||
          Array.isArray(payload) ||
          payload.type !== "TRANSFER" ||
          typeof payload.from !== "string" ||
          typeof payload.to !== "string"
        )
          throw new Error("Payload outbox ekonomi tidak valid");
        if (
          !(await eventBus.emitAsync(
            "economy:transaction",
            { ...payload, eventId: row.eventId },
            { strict: true },
          ))
        )
          throw new Error("Listener transaksi ekonomi tidak tersedia");
        row.dispatchedAt = new Date();
        await row.save({ fields: ["dispatchedAt"], transaction });
        return true;
      },
    );
  }
  async function tick() {
    if (running || stopped) return;
    running = true;
    try {
      for (let i = 0; i < 25 && !stopped; i++)
        if (!(await dispatchOnce())) break;
    } catch (error) {
      logger.warn(`[EconomyOutbox] Event belum diproses: ${error.message}`);
    } finally {
      running = false;
    }
  }
  return {
    dispatchOnce,
    start() {
      if (timer) return;
      stopped = false;
      timer = setInterval(() => {
        void tick();
      }, intervalMs);
      timer.unref?.();
      void tick();
    },
    stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}

module.exports = { createEconomyOutboxDispatcher };
