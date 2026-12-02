"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const original = Module._load;
let response;
let calls = 0;
let family;
try {
  Module._load = function (request, parent, isMain) {
    if (parent && parent.filename.endsWith("familyEngine.js")) {
      if (request === "../../managers/cacheManager")
        return {
          async mutateUserSurvivalJson(userId, field, mutate) {
            calls++;
            assert.equal(userId, "test-user");
            assert.equal(field, "rpg_state");
            if (response === "fail") return { ok: false, reason: "error" };
            return { ok: true, value: mutate({ unlocked_cgs: ["existing"] }) };
          },
        };
      if (
        request === "../../models/UserNPC" ||
        request === "../../models/UserChild"
      )
        return {};
    }
    return original.call(this, request, parent, isMain);
  };
  family = require("./familyEngine");
} finally {
  Module._load = original;
}

test("unlockCg menyimpan objek cache dan menggunakan value dari kontrak mutasi", async () => {
  response = "success";
  calls = 0;
  const survival = { userId: "test-user", rpg_state: {} };
  assert.equal(await family.unlockCg(survival, "new"), true);
  assert.equal(calls, 1);
  assert.deepEqual(survival.rpg_state.unlocked_cgs, ["existing", "new"]);
});

test("unlockCg tidak melaporkan sukses saat mutasi gagal", async () => {
  response = "fail";
  const survival = { userId: "test-user", rpg_state: {} };
  await assert.rejects(family.unlockCg(survival, "new"), /Gagal menyimpan/);
  assert.deepEqual(survival.rpg_state, {});
});
