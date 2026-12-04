"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const inventory = require("../engines/inventoryHelper");
const consumeItem = require("./consumeItem");

test("only a confirmed debit can apply an item effect", async (t) => {
  let stock = 1;
  const item = { id: "apple", amount: 5 };
  t.mock.method(inventory, "takeItemsAtomic", async (_, unit) => {
    assert.equal(unit.amount, 1);
    if (!stock) return { ok: false, reason: "not_enough" };
    stock--;
    return { ok: true };
  });
  const apply = t.mock.fn(async () => ({ ok: true }));
  const results = await Promise.all([
    consumeItem("u", item, apply),
    consumeItem("u", item, apply),
  ]);
  assert.deepEqual(results, [
    { ok: true },
    { ok: false, reason: "not_enough" },
  ]);
  assert.equal(apply.mock.callCount(), 1);
});

test("rejected perks restore one item, ambiguous outcomes do not grant another", async (t) => {
  const item = { id: "luck_crown", amount: 3, name: "Crown" };
  t.mock.method(inventory, "takeItemsAtomic", async () => ({ ok: true }));
  const restore = t.mock.method(inventory, "addItemsAtomic", async () => ({
    ok: true,
  }));
  const denied = { ok: false, reason: "already_owned" };
  assert.equal(await consumeItem("u", item, async () => denied), denied);
  assert.deepEqual(restore.mock.calls[0].arguments, [
    "u",
    { ...item, amount: 1 },
  ]);
  await assert.rejects(
    consumeItem("u", item, async () => {
      throw Error("unconfirmed");
    }),
    /unconfirmed/,
  );
  assert.equal(restore.mock.callCount(), 1);
});
