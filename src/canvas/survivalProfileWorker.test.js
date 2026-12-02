"use strict";

const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const pool = require("./canvasWorkerPool");
const ui = require("../config/ui");

after(async () => pool.shutdown());

test("profil survival dirender worker menjadi PNG dengan data pemain lokal", async () => {
  const image = await pool.execute("renderSurvivalProfile", {
    user: {
      id: "123",
      username: "adventurer",
      avatarURL: ui.getSurvivalBackground("desa", 12),
    },
    profile: { economy_wallet: 120 },
    survival: {
      survival_level: 10,
      survival_xp: 100,
      hp: 200,
      hunger: 80,
      thirst: 90,
      stamina: 60,
      strength: 4,
      rpg_state: { class_bonus: { hp: 25 } },
    },
    extras: { activePets: [], marriedNPCs: [], gear: {}, isRegistered: true },
  });
  assert.ok(Buffer.isBuffer(image));
  assert.deepEqual(
    image.subarray(0, 8),
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  );
  assert.ok(image.length > 1000);
});
