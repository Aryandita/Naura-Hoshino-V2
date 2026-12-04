"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const ArcadeEngine = require("../../src/arcade/arcadeEngine");

test("roulette menolak angka bercampur teks", () => {
  assert.throws(
    () => ArcadeEngine.spinRoulette("12abc", 5),
    /Pilihan Roulette Tidak Valid/,
  );
});
