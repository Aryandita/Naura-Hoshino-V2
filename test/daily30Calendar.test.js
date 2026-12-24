"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CYCLE_DAYS,
  REWARD_TABLE,
  getRewardForStreak,
} = require("../src/domain/dailyClaim");
const items = require("../src/survival/data/items");

test("kalender login 30 hari memiliki 30 entri unik, anti-inflasi, dan seluruh item valid", () => {
  assert.equal(CYCLE_DAYS, 30);
  assert.equal(REWARD_TABLE.length, 30);

  let totalSc = 0;
  let totalPd = 0;
  let totalVb = 0;
  let totalMp = 0;
  let totalBa = 0;

  for (let i = 0; i < 30; i++) {
    const entry = REWARD_TABLE[i];
    assert.equal(entry.day, i + 1);
    assert.ok(entry.sukamajuCoins > 0);
    assert.ok(entry.xp > 0);

    totalSc += entry.sukamajuCoins;
    totalPd += entry.pratamaDollars || 0;
    totalVb += entry.scholarshipVouchers || 0;
    totalMp += entry.medaliPermainan || 0;
    totalBa += entry.adishaDiamonds || 0;

    for (const it of entry.items || []) {
      const found = items.find((c) => c && c.id === it.id);
      assert.ok(
        found,
        `Item reward Hari ke-${entry.day} (${it.id}) harus terdaftar di items.js`,
      );
      assert.ok(it.amount >= 1);
    }
  }

  // Batas anti-inflasi 30 hari (jauh di bawah 25.500 SC per 7 hari yang lama)
  assert.ok(totalSc >= 10000 && totalSc <= 16000, `totalSc=${totalSc}`);
  assert.ok(totalPd >= 1500 && totalPd <= 4000, `totalPd=${totalPd}`);
  assert.ok(totalVb >= 5 && totalVb <= 15, `totalVb=${totalVb}`);
  assert.ok(totalMp >= 150 && totalMp <= 400, `totalMp=${totalMp}`);
  assert.equal(totalBa, 1);

  const day30 = getRewardForStreak(30);
  assert.equal(day30.dayInCycle, 30);
  assert.equal(day30.cycleDays, 30);
  assert.equal(day30.reward.adishaDiamonds, 1);
  assert.ok(day30.reward.pratamaDollars >= 1000);
  assert.ok(day30.reward.scholarshipVouchers >= 3);
  assert.ok(day30.reward.medaliPermainan >= 100);
  assert.ok(day30.reward.items.length >= 1);

  // Wrap-around ke Hari 1 setelah Hari 30
  assert.equal(getRewardForStreak(31).dayInCycle, 1);
});
