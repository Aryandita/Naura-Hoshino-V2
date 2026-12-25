"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const typeRaceEngine = require("./typeRaceEngine");

test("TypeRaceEngine - Quotes Bank & Random Quote Retrieval", () => {
  const quoteId = typeRaceEngine.getRandomQuote("medium", "id");
  assert.ok(quoteId.quote);
  assert.equal(quoteId.difficulty, "medium");
  assert.equal(quoteId.lang, "id");
  assert.ok(quoteId.quote.length >= 50 && quoteId.quote.length <= 300);

  const quoteEn = typeRaceEngine.getRandomQuote("easy", "en");
  assert.ok(quoteEn.quote);
  assert.equal(quoteEn.difficulty, "easy");
  assert.equal(quoteEn.lang, "en");

  const quoteHard = typeRaceEngine.getRandomQuote("hard", "id");
  assert.ok(quoteHard.quote.length >= 100);

  // Indonesian arcade difficulty aliases map cleanly
  assert.equal(typeRaceEngine.normalizeDifficulty("pemula"), "easy");
  assert.equal(typeRaceEngine.normalizeDifficulty("mudah"), "easy");
  assert.equal(typeRaceEngine.normalizeDifficulty("lanjut"), "medium");
  assert.equal(typeRaceEngine.normalizeDifficulty("sedang"), "medium");
  assert.equal(typeRaceEngine.normalizeDifficulty("master"), "hard");
  assert.equal(typeRaceEngine.normalizeDifficulty("grandmaster"), "hard");
  assert.equal(typeRaceEngine.normalizeDifficulty("sulit"), "hard");

  // Check no em-dash or neon/cyberpunk terms in any quote in QUOTES_BANK
  for (const lang of Object.keys(typeRaceEngine.QUOTES_BANK)) {
    for (const diff of Object.keys(typeRaceEngine.QUOTES_BANK[lang])) {
      assert.ok(
        typeRaceEngine.QUOTES_BANK[lang][diff].length >= 6,
        `Expected >= 6 quotes for ${lang}.${diff}`,
      );
      for (const q of typeRaceEngine.QUOTES_BANK[lang][diff]) {
        assert.equal(
          q.includes("\u2014"),
          false,
          `Found em-dash in quote: ${q}`,
        );
        assert.equal(
          /neon|cyber|quantum/i.test(q),
          false,
          `Found outdated cyberpunk wording in quote: ${q}`,
        );
      }
    }
  }
});

test("TypeRaceEngine - WPM Calculation", () => {
  assert.equal(typeRaceEngine.calculateWPM(50, 30), 20);
  assert.equal(typeRaceEngine.calculateWPM(250, 60), 50);
  assert.equal(typeRaceEngine.calculateWPM(0, 30), 0);
  assert.equal(typeRaceEngine.calculateWPM(-10, 30), 0);
});

test("TypeRaceEngine - Accuracy & Levenshtein Distance", () => {
  const target = "Naura Hoshino V2";
  const exact = "Naura Hoshino V2";
  const typo = "Naura Hoshino V1";

  assert.equal(typeRaceEngine.calculateAccuracy(target, exact), 100);

  const accTypo = typeRaceEngine.calculateAccuracy(target, typo);
  assert.ok(
    accTypo >= 90 && accTypo < 100,
    `Expected 90 <= accTypo < 100, got ${accTypo}`,
  );

  const garbage = "ZZZZZZZZZZZZZZZZZZZZ";
  assert.ok(typeRaceEngine.calculateAccuracy(target, garbage) < 50);
  assert.equal(typeRaceEngine.calculateAccuracy("", "test"), 0);
  assert.equal(typeRaceEngine.calculateAccuracy("test", ""), 0);
});

test("TypeRaceEngine - Net WPM & Time Limit", () => {
  assert.equal(typeRaceEngine.calculateNetWPM(100, 90), 90);
  assert.equal(typeRaceEngine.calculateNetWPM(0, 100), 0);
  assert.equal(typeRaceEngine.calculateNetWPM(80, 0), 0);

  assert.equal(typeRaceEngine.isWithinTimeLimit(45, 90), true);
  assert.equal(typeRaceEngine.isWithinTimeLimit(90, 90), true);
  assert.equal(typeRaceEngine.isWithinTimeLimit(91, 90), false);
  assert.equal(typeRaceEngine.isWithinTimeLimit(0, 90), false);
  assert.equal(typeRaceEngine.isWithinTimeLimit(-5, 90), false);
});

test("TypeRaceEngine - Calibrated Reward Calculation (15-45 MP)", () => {
  const lowAcc = typeRaceEngine.calculateReward({
    wpm: 90,
    accuracy: 80,
    bet: 100,
    isPremium: false,
  });
  assert.equal(lowAcc.success, false);
  assert.equal(lowAcc.payout, 0);

  const easyPlay = typeRaceEngine.calculateReward({
    wpm: 45,
    accuracy: 95,
    difficulty: "easy",
    bet: 0,
    isPremium: false,
  });
  assert.equal(easyPlay.success, true);
  assert.ok(easyPlay.rewardMp >= 15 && easyPlay.rewardMp <= 25);
  assert.equal(easyPlay.payout, easyPlay.rewardMp);
  assert.equal(easyPlay.rewardNsf, easyPlay.rewardMp);

  const medPlay = typeRaceEngine.calculateReward({
    wpm: 60,
    accuracy: 95,
    difficulty: "medium",
    bet: 0,
    isPremium: false,
  });
  assert.equal(medPlay.success, true);
  assert.ok(medPlay.rewardMp >= 20 && medPlay.rewardMp <= 35);

  const hardPlay = typeRaceEngine.calculateReward({
    wpm: 80,
    accuracy: 100,
    difficulty: "hard",
    bet: 0,
    isPremium: false,
  });
  assert.equal(hardPlay.success, true);
  assert.equal(hardPlay.rewardMp, 45);

  const withBet = typeRaceEngine.calculateReward({
    wpm: 75,
    accuracy: 98,
    bet: 100,
    isPremium: false,
  });
  assert.equal(withBet.success, true);
  assert.equal(withBet.payout, 200);

  const premiumPlay = typeRaceEngine.calculateReward({
    wpm: 60,
    accuracy: 95,
    difficulty: "medium",
    bet: 0,
    isPremium: true,
  });
  assert.ok(premiumPlay.payout > medPlay.payout);
});

test("TypeRaceEngine - Anti-Copy Fallback Obfuscation", () => {
  const raw = "Desa Sukamaju Adisha";
  const obf = typeRaceEngine.obfuscateForAntiCopy(raw);
  assert.ok(obf.includes("\u200B"));
  assert.equal(obf.replace(/\u200B/g, ""), raw);
});
