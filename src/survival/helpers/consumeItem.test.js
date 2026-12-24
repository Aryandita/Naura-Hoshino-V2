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

test("bulk consumeItem debits exact quantity and refunds exact quantity on domain rejection", async (t) => {
  const item = { id: "roasted_meat", amount: 10, name: "Sate" };
  const takeCalls = [];
  t.mock.method(inventory, "takeItemsAtomic", async (_uid, unit) => {
    takeCalls.push(unit);
    return { ok: true };
  });
  const restore = t.mock.method(inventory, "addItemsAtomic", async () => ({
    ok: true,
  }));

  const okRes = await consumeItem("u", item, async () => ({ ok: true }), 4);
  assert.deepEqual(okRes, { ok: true });
  assert.equal(takeCalls[0].amount, 4);
  assert.equal(restore.mock.callCount(), 0);

  const denied = { ok: false, reason: "already_owned" };
  const failRes = await consumeItem("u", item, async () => denied, 3);
  assert.equal(failRes, denied);
  assert.equal(takeCalls[1].amount, 3);
  assert.deepEqual(restore.mock.calls[0].arguments, [
    "u",
    { ...item, amount: 3 },
  ]);
});
