"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

function loadNpcActionsWithMocks({
  debitOk = true,
  initialRpgState = {},
} = {}) {
  const originalLoad = Module._load;
  const calls = {
    debits: [],
    profileUpdates: [],
    survivalJsonMutations: [],
    replies: [],
  };

  const mockCacheManager = {
    async debitUserSurvival(userId, field, amount) {
      calls.debits.push({ userId, field, amount });
      return debitOk
        ? { ok: true, balance: 1000 }
        : { ok: false, reason: "insufficient" };
    },
    async updateUserProfile(userId, patch) {
      calls.profileUpdates.push({ userId, patch });
      return true;
    },
    async mutateUserSurvivalJson(userId, field, mutator) {
      const next = await mutator(initialRpgState);
      calls.survivalJsonMutations.push({ userId, field, next });
      return next;
    },
  };

  const npcActionsPath = require.resolve("./npcActions");
  delete require.cache[npcActionsPath];
  try {
    Module._load = function (request, parent, isMain) {
      if (parent && parent.filename === npcActionsPath) {
        if (request === "../../managers/cacheManager") return mockCacheManager;
        if (request === "./storyIntegration") {
          return { tryTriggerEvent: async () => null };
        }
      }
      return originalLoad.call(this, request, parent, isMain);
    };
    const npcActions = require("./npcActions");
    return { npcActions, calls };
  } finally {
    Module._load = originalLoad;
    delete require.cache[npcActionsPath];
  }
}

function makeCtx({ starFragments = 5000, rpgState = {} } = {}) {
  const replies = [];
  const interaction = {
    user: { id: "u1" },
    async followUp(payload) {
      replies.push(payload);
      return payload;
    },
  };
  const ctx = {
    npc: { id: "bagas", name: "Bagas", portraitVerified: false },
    npcData: {},
    survival: {
      userId: "u1",
      starFragments,
      rpg_state: rpgState,
      save() {
        throw new Error("survival.save langsung tidak boleh dipanggil");
      },
    },
    // Objek polos dari cacheManager.getUserProfile tidak memiliki .save().
    profile: {
      userId: "u1",
      tool_pickaxeDurability: 20,
      tool_axeDurability: 30,
      tool_fishingRodDurability: 40,
    },
    t: (key) => key,
    coin: "SF",
    now: new Date(),
  };
  return { interaction, ctx, replies };
}

test("npcActions.repair bekerja dengan profile cache polos dan memotong saldo sebelum update", async () => {
  const { npcActions, calls } = loadNpcActionsWithMocks({ debitOk: true });
  const { interaction, ctx } = makeCtx();

  await npcActions.repair(interaction, ctx);

  assert.equal(calls.debits.length, 1);
  assert.equal(calls.debits[0].amount, 500);
  assert.deepEqual(calls.profileUpdates, [
    {
      userId: "u1",
      patch: {
        tool_pickaxeDurability: 100,
        tool_axeDurability: 100,
        tool_fishingRodDurability: 100,
      },
    },
  ]);
  assert.equal(ctx.profile.tool_pickaxeDurability, 100);
});

test("npcActions.repair tidak mengubah ketahanan alat jika debit gagal", async () => {
  const { npcActions, calls } = loadNpcActionsWithMocks({ debitOk: false });
  const { interaction, ctx } = makeCtx();

  await npcActions.repair(interaction, ctx);

  assert.equal(calls.debits.length, 1);
  assert.equal(calls.profileUpdates.length, 0);
  assert.equal(ctx.profile.tool_pickaxeDurability, 20);
});

test("npcActions.tax memperbarui rpg_state lewat mutateUserSurvivalJson tanpa survival.save()", async () => {
  const { npcActions, calls } = loadNpcActionsWithMocks({
    debitOk: true,
    initialRpgState: { tax_due: 250, house_seized: false, streak: 4 },
  });
  const { interaction, ctx } = makeCtx({
    starFragments: 1000,
    rpgState: { tax_due: 250, house_seized: false, streak: 4 },
  });

  await npcActions.tax(interaction, ctx);

  assert.equal(calls.debits.length, 1);
  assert.equal(calls.debits[0].amount, 250);
  assert.deepEqual(calls.survivalJsonMutations, [
    {
      userId: "u1",
      field: "rpg_state",
      next: { tax_due: 0, house_seized: false, streak: 4 },
    },
  ]);
});
