"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { resolveGear } = require("./infoStats");

test("beliung tidak dianggap sebagai kapak dalam profil", () => {
  const gear = resolveGear([{ id: "wooden_pickaxe" }]);
  assert.equal(gear.pickaxe, true);
  assert.equal(gear.axe, false);
  assert.equal(resolveGear([{ id: "wooden_axe" }]).axe, true);
});
