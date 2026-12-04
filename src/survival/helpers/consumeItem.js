"use strict";

const inventory = require("../engines/inventoryHelper");

async function consumeItem(userId, item, apply) {
  const unit = { ...item, amount: 1 };
  const taken = await inventory.takeItemsAtomic(userId, unit);
  if (!taken.ok) {
    if (taken.reason === "not_enough") return taken;
    throw new Error(`Inventory debit unconfirmed: ${taken.reason}`);
  }

  const result = await apply();
  if (!result.ok) {
    // A domain rejection has no effect to keep. A thrown error can be post-commit.
    const restored = await inventory.addItemsAtomic(userId, unit);
    if (!restored.ok)
      throw new Error(`Inventory refund unconfirmed: ${restored.reason}`);
  }
  return result;
}

module.exports = consumeItem;
