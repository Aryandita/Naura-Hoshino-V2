"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const cacheManager = require("../../managers/cacheManager");
const craftActions = require("./craftActions");

function mockCraftEnv(t, opts) {
  const state = {
    stamina: opts.stamina,
    coins: opts.coins,
    rawInventory: opts.rawInventory,
    debits: [],
    increments: [],
    writes: 0,
  };
  t.mock.method(cacheManager, "debitUserSurvival", async (uid, field, amt) => {
    state.debits.push({ field, amt });
    if (field === "stamina") {
      if (state.stamina >= amt) {
        state.stamina -= amt;
        return { ok: true, amount: amt };
      }
      return { ok: false, reason: "insufficient" };
    }
    if (state.coins >= amt) {
      state.coins -= amt;
      return { ok: true, amount: amt };
    }
    return { ok: false, reason: "insufficient" };
  });
  t.mock.method(cacheManager, "incrementUserSurvival", async (uid, deltas) => {
    state.increments.push(deltas);
    if (deltas.stamina) state.stamina += deltas.stamina;
    if (deltas.sukamajuCoins) state.coins += deltas.sukamajuCoins;
    return true;
  });
  t.mock.method(cacheManager, "incrementUserProfile", async () => true);
  t.mock.method(
    cacheManager,
    "mutateUserProfileJson",
    async (uid, field, mutator) => {
      if (field !== "inventory") return { ok: true, value: null };
      const raw = state.rawInventory;
      let next;
      try {
        next = await mutator(raw);
      } catch (error) {
        if (error && error.corruptJson === true)
          return { ok: false, reason: "corrupt_json" };
        return { ok: false, reason: "error" };
      }
      if (next === null || next === undefined)
        return { ok: false, reason: "aborted" };
      state.rawInventory = next;
      state.writes += 1;
      return { ok: true, value: next };
    },
  );
  return state;
}

test("assemble mendebit stamina di awal dan memutasi draft terkunci", async (t) => {
  const survival = { userId: "crafter1", stamina: 50, survival_level: 5 };
  const profile = {
    userId: "crafter1",
    inventory: [
      { id: "oak_wood", amount: 3 },
      { id: "beast_fur", amount: 1 },
    ],
  };
  const state = mockCraftEnv(t, {
    stamina: 50,
    coins: 0,
    rawInventory: profile.inventory.map((i) => ({ ...i })),
  });
  const res = await craftActions.assemble({
    userId: "crafter1",
    survival,
    profile,
    blueprintId: "wooden_axe",
  });
  assert.equal(res.ok, true);
  assert.equal(res.itemId, "wooden_axe");
  assert.equal(state.stamina, 40);
  assert.equal(state.writes, 1);
  const inv = state.rawInventory;
  assert.ok(inv.some((i) => i.id === "wooden_axe"));
  const oakLeft = inv
    .filter((i) => i.id === "oak_wood")
    .reduce((total, i) => total + (Number(i.amount) || 0), 0);
  assert.equal(oakLeft, 0, "bahan oak_wood harus habis terpotong");
  const furLeft = inv
    .filter((i) => i.id === "beast_fur")
    .reduce((total, i) => total + (Number(i.amount) || 0), 0);
  assert.equal(furLeft, 0, "bahan beast_fur harus habis terpotong");
});

test("assemble menolak stamina kurang sebelum mutasi apa pun", async (t) => {
  const survival = { userId: "crafter2", stamina: 5, survival_level: 5 };
  const profile = {
    userId: "crafter2",
    inventory: [
      { id: "oak_wood", amount: 3 },
      { id: "beast_fur", amount: 1 },
    ],
  };
  const state = mockCraftEnv(t, {
    stamina: 5,
    coins: 0,
    rawInventory: profile.inventory.map((i) => ({ ...i })),
  });
  const res = await craftActions.assemble({
    userId: "crafter2",
    survival,
    profile,
    blueprintId: "wooden_axe",
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, "stamina");
  assert.equal(state.writes, 0);
  assert.equal(state.stamina, 5);
});

test("smelt mengembalikan uang dan stamina saat draft gagal", async (t) => {
  const survival = {
    userId: "crafter3",
    stamina: 50,
    survival_level: 5,
    sukamajuCoins: 500,
  };
  const profile = {
    userId: "crafter3",
    inventory: [
      { id: "copper_ore", amount: 3 },
      { id: "coal_lump", amount: 1 },
    ],
  };
  const state = mockCraftEnv(t, {
    stamina: 50,
    coins: 500,
    rawInventory: "bukan json korup",
  });
  const res = await craftActions.smelt({
    userId: "crafter3",
    survival,
    profile,
    outputId: "copper_ingot",
  });
  assert.equal(res.ok, false);
  assert.equal(res.reason, "corrupt_json");
  assert.equal(state.writes, 0);
  assert.equal(state.coins, 500, "biaya tempa harus kembali penuh");
  assert.equal(state.stamina, 50, "stamina harus kembali penuh");
});

test("smelt sukses memotong bahan pada draft dan menyimpan hasil", async (t) => {
  const survival = {
    userId: "crafter4",
    stamina: 50,
    survival_level: 5,
    sukamajuCoins: 500,
  };
  const profile = {
    userId: "crafter4",
    inventory: [
      { id: "copper_ore", amount: 3 },
      { id: "coal_lump", amount: 1 },
    ],
  };
  const state = mockCraftEnv(t, {
    stamina: 50,
    coins: 500,
    rawInventory: profile.inventory.map((i) => ({ ...i })),
  });
  const res = await craftActions.smelt({
    userId: "crafter4",
    survival,
    profile,
    outputId: "copper_ingot",
  });
  assert.equal(res.ok, true);
  assert.equal(res.itemId, "copper_ingot");
  assert.equal(res.fee, 45);
  assert.equal(state.coins, 455);
  assert.equal(state.stamina, 42);
  assert.equal(state.writes, 1);
  const ingots = state.rawInventory
    .filter((i) => i.id === "copper_ingot")
    .reduce((total, i) => total + (Number(i.amount) || 0), 0);
  assert.equal(ingots, 1);
  const oreLeft = state.rawInventory
    .filter((i) => i.id === "copper_ore")
    .reduce((total, i) => total + (Number(i.amount) || 0), 0);
  assert.equal(oreLeft, 0, "bijih harus habis terpotong pada draft");
});
