"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dailyHelpers = require("../src/interactions/helpers/dailyButtonsHelpers");
const { CYCLE_DAYS } = require("../src/domain/dailyClaim");
const notificationCenter = require("../src/services/notificationCenter");
const { renderTypeRaceCard } = require("../src/canvas/typeRaceCanvas");
const {
  clampMinesweeperConfig,
  createGrid,
  floodReveal,
} = require("../plugin/arcade/subcommands/minesweeper");
const {
  shuffleAnagram,
  normalizeDiff,
} = require("../plugin/arcade/subcommands/tebakkata");
const { evaluateWordleGuess } = require("../plugin/arcade/subcommands/wordle");
const { decideRpsWinner } = require("../plugin/arcade/subcommands/rps");
const { checkWin } = require("../plugin/arcade/subcommands/tictactoe");
const { MEMORY_SYMBOL_KEYS } = require("../plugin/arcade/subcommands/memory");
const { HANGMAN_WORDS } = require("../plugin/arcade/subcommands/hangman");
const shared = require("../plugin/arcade/helpers/minigameShared");

describe("DM Daily 30-Day SSOT & Notification Unification", () => {
  it("dailyButtonsHelpers uses canonical 30-day cycle and has no legacy 7-day text", () => {
    assert.equal(dailyHelpers.CYCLE_DAYS, 30);
    assert.equal(dailyHelpers.REWARD_TABLE.length, CYCLE_DAYS);

    const cal = dailyHelpers.getStreakCalendarCard(8);
    assert.ok(cal.includes("30 HARI"));
    assert.ok(cal.includes("Hari 8/30"));
    assert.equal(/7 HARI|Jackpot Kosmik|Progres Mingguan/i.test(cal), false);

    const rowJson = dailyHelpers.buildDailyHubRow(false, 1).toJSON();
    const ids = rowJson.components.map((c) => c.custom_id);
    assert.ok(ids.includes("daily_btn_claim"));
    assert.ok(ids.includes("daily_btn_calendar_full"));
    assert.ok(ids.includes("daily_btn_quests"));
    assert.ok(ids.includes("daily_btn_shield"));
  });

  it("dailyButtons.js exposes global daily_btn_calendar_full handler", () => {
    const handlers = require("../src/interactions/buttons/dailyButtons");
    const ids = handlers.map((h) => h.id);
    assert.ok(ids.includes("btn_daily_claim"));
    assert.ok(ids.includes("daily_btn_claim"));
    assert.ok(ids.includes("digest_btn_daily"));
    assert.ok(ids.includes("daily_btn_calendar_full"));
  });

  it("dailyReminder.js no longer uses EmbedBuilder or legacy work/mining text", () => {
    const src = fs.readFileSync(
      path.join(__dirname, "../src/events/ready/dailyReminder.js"),
      "utf8",
    );
    assert.equal(src.includes("EmbedBuilder"), false);
    assert.equal(src.includes("Mining** sudah bisa"), false);
    assert.ok(src.includes("checkAndDispatchAdventureDigest"));
  });

  it("notificationCenter uses 30-day cycle and current Adisha/SC templates", async () => {
    const readiness = await notificationCenter.aggregateUserReadiness(
      "123456789012345678",
      null,
      {
        profile: { cooldowns: { daily_streak: 8, daily: 0 } },
        survivalData: { stamina: 100 },
        prefs: { ...notificationCenter.DEFAULT_PREFS },
        questData: null,
        cafeData: {
          cafeName: "Kedai Kopi Sukamaju",
          level: 1,
          reputation: 0,
          uncollectedRevenue: 600,
        },
      },
    );
    assert.equal(readiness.streak.nextRewardDay, 9);
    assert.equal(readiness.cafe.cafeName, "Kedai Kopi Sukamaju");

    const stockMsg =
      notificationCenter.NOTIFICATION_TEMPLATES.stock_alert.renderMessage(
        { symbol: "$NRA", price: 120 },
        "Ryaa",
      );
    assert.ok(stockMsg.includes("SC"));
    assert.equal(/\bNC\b/.test(stockMsg), false);

    const idleMsg =
      notificationCenter.NOTIFICATION_TEMPLATES.idle_revenue.renderMessage(
        { amount: 500 },
        "Ryaa",
      );
    assert.ok(idleMsg.includes("/survival life cafe"));
    assert.equal(idleMsg.includes("Naura Coins"), false);

    const questMsg =
      notificationCenter.NOTIFICATION_TEMPLATES.quest_reset.renderMessage(
        {},
        "Ryaa",
      );
    assert.ok(questMsg.includes("/survival profile quest"));
  });
});

describe("Arcade Minigame Overhaul", () => {
  it("renderTypeRaceCard produces a valid PNG Buffer", async () => {
    const buf = await renderTypeRaceCard({
      quote:
        "Di sudut Pasar Desa Sukamaju, para pedagang menyapa hangat setiap penjelajah.",
      difficulty: "medium",
      difficultyLabel: "Sedang",
      length: 77,
      timeLimitSeconds: 90,
    });
    assert.ok(Buffer.isBuffer(buf));
    assert.ok(buf.length > 2000);
    // PNG magic header
    assert.equal(buf[0], 0x89);
    assert.equal(buf[1], 0x50);
    assert.equal(buf[2], 0x4e);
    assert.equal(buf[3], 0x47);
  });

  it("Minesweeper clamps sizes to Discord 3..5 limits and floodReveal works", () => {
    assert.deepEqual(clampMinesweeperConfig(9, 20), { size: 5, bombs: 20 });
    assert.deepEqual(clampMinesweeperConfig(undefined, undefined), {
      size: 4,
      bombs: 3,
    });
    assert.deepEqual(clampMinesweeperConfig(1, 0), { size: 3, bombs: 1 });

    const grid = [
      [0, 0, 0],
      [0, 1, 1],
      [0, 1, "B"],
    ];
    const revealed = new Set();
    floodReveal(grid, 3, 0, 0, revealed, new Set());
    assert.ok(revealed.has("0_0"));
    assert.ok(revealed.has("1_1"));
    assert.ok(revealed.has("2_0"));
    assert.equal(revealed.has("2_2"), false);

    const randGrid = createGrid(4, 3);
    const bombCount = randGrid.flat().filter((c) => c === "B").length;
    assert.equal(bombCount, 3);
  });

  it("Tebak Kata anagram shuffle always scrambles target word", () => {
    for (const w of ["PINTU", "SUKAMAJU", "KOPITIAM", "AB"]) {
      const scrambled = shuffleAnagram(w);
      assert.notEqual(scrambled.replace(/\s+/g, ""), w);
    }
    assert.equal(normalizeDiff("pemula"), "mudah");
    assert.equal(normalizeDiff("lanjut"), "sulit");
    assert.equal(normalizeDiff("master"), "sulit");
  });

  it("Wordle, Tebak Gambar, TTS, Anagram, Hangman banks are expanded and valid", () => {
    assert.ok(shared.wordleWords.length >= 100);
    for (const w of shared.wordleWords) {
      assert.match(w, /^[A-Z]{5}$/, `Invalid wordle word: ${w}`);
    }
    assert.equal(shared.wordleWords.includes("LEMAR"), false);
    assert.ok(shared.tebakGambarDB.length >= 18);
    assert.ok(shared.ttsDB.length >= 16);
    assert.ok(
      shared.anagramDB.mudah.length + shared.anagramDB.sulit.length >= 50,
    );
    assert.ok(HANGMAN_WORDS.length >= 32);

    const evalRes = evaluateWordleGuess("KATAL", "KASUR");
    assert.deepEqual(evalRes, ["exact", "exact", "miss", "miss", "miss"]);
  });

  it("Memory Match uses only pure object custom emoji keys (no Naura faces)", () => {
    assert.equal(MEMORY_SYMBOL_KEYS.length, 6);
    for (const k of MEMORY_SYMBOL_KEYS) {
      assert.equal(k.startsWith("naura_"), false);
    }
  });

  it("RPS and Tic-Tac-Toe pure PvP helpers return correct outcomes", () => {
    assert.equal(decideRpsWinner("batu", "gunting"), "A");
    assert.equal(decideRpsWinner("batu", "kertas"), "B");
    assert.equal(decideRpsWinner("gunting", "gunting"), "DRAW");

    assert.equal(checkWin(["X", "X", "X", 3, 4, 5, 6, 7, 8]), "X");
    assert.equal(checkWin([0, 1, "O", 3, "O", 5, "O", 7, 8]), "O");
    assert.equal(
      checkWin(["X", "O", "X", "X", "O", "O", "O", "X", "X"]),
      "DRAW",
    );
  });

  it("buildArcadeEndRow returns valid unique button IDs", () => {
    const row = shared.buildArcadeEndRow("wordle").toJSON();
    const ids = row.components.map((c) => c.custom_id);
    assert.deepEqual(ids, [
      "arcade_replay_wordle",
      "arcade_hub",
      "arcade_profile",
    ]);
  });
});
