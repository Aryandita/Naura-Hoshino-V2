"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const resolve = require("../src/survival/helpers/resolveSubcommand");

test("Survival routes lowercase Discord names to their original module files", () => {
  assert.equal(
    resolve("dailyquest"),
    require("../plugin/survival/subcommands/dailyQuest"),
  );
  assert.equal(
    resolve("customdungeon"),
    require("../plugin/survival/subcommands/customDungeon"),
  );
  assert.equal(resolve("info.test"), null);
  assert.equal(resolve("inventorySortFilter"), null);
  assert.equal(resolve("../survival"), null);
});
