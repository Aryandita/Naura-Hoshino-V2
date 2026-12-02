"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const currency = require("./currency");
const ui = require("../../config/ui");

test("emoji cadangan mata uang sesuai dengan emoji aplikasi yang terdaftar", () => {
  for (const [kind, key] of [
    [currency.DIAMOND, "berlian_adisha"],
    [currency.MEDAL, "medali_permainan"],
  ]) {
    const emoji = currency.EMOJI[kind];
    assert.equal(emoji.raw, `<:${emoji.name}:${emoji.id}>`);
    assert.equal(ui.getEmoji(key), emoji.raw);
    assert.equal(currency.emojiOf(kind), emoji.raw);
  }
});
