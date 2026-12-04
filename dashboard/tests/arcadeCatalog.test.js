"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const express = require("express");
const { register } = require("../routes/api/arcade");

test("katalog Discord bisa dibaca dan difilter dari kontrak API Arcade oleh pengguna biasa", async () => {
  const { normalizeArcadeCatalog } = await import("../src/js/pages/arcade.js");
  const router = express.Router();
  register(router, {});
  const path = router.stack.find(
    (item) => item.route?.path === "/arcade/games",
  );
  let result;
  await path.route.stack[0].handle(
    {},
    {
      json(value) {
        result = value;
      },
    },
  );
  assert.equal(result.success, true);
  const games = normalizeArcadeCatalog(result.games, result.config);
  assert.ok(games.length >= 10);
  assert.equal(
    games.some((game) => game.id === "leaderboard"),
    false,
  );
  assert.equal(games.find((game) => game.id === "memory").category, "puzzle");
  assert.equal(
    games.find((game) => game.id === "rps").fee,
    result.config.rps.fee,
  );
});

test("latihan Batu Gunting Kertas menentukan hasil untuk setiap pasangan pilihan", async () => {
  const { resolveRpsRound } = await import("../src/js/arcadePractice.js");
  const rounds = [
    ["rock", "rock", "draw"],
    ["rock", "paper", "loss"],
    ["rock", "scissors", "win"],
    ["paper", "rock", "win"],
    ["paper", "paper", "draw"],
    ["paper", "scissors", "loss"],
    ["scissors", "rock", "loss"],
    ["scissors", "paper", "win"],
    ["scissors", "scissors", "draw"],
  ];
  for (const [player, naura, expected] of rounds) {
    assert.equal(
      resolveRpsRound(player, naura),
      expected,
      player + " vs " + naura,
    );
  }
});

test("papan Cari Pasangan berisi tepat dua kartu untuk setiap simbol", async () => {
  const { shuffleMemoryDeck } = await import("../src/js/memoryPractice.js");
  const deck = shuffleMemoryDeck(() => 0);
  assert.equal(deck.length, 12);
  assert.deepEqual(deck.toSorted(), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
});

test("Cari Pasangan memakai satu percobaan per pasangan dan mempertahankan pasangan yang cocok", async () => {
  const { createMemoryRound } = await import("../src/js/memoryPractice.js");
  const round = createMemoryRound([0, 1, 0, 1]);
  assert.equal(round.pick(0), "first");
  assert.equal(round.pick(0), null);
  assert.equal(round.score.attempts, 0);
  assert.equal(round.pick(1), "miss");
  assert.equal(round.card(0), "open");
  assert.equal(round.card(1), "open");
  assert.equal(round.pick(2), "first");
  assert.equal(round.card(0), "covered");
  assert.equal(round.card(1), "covered");
  assert.equal(round.pick(0), "match");
  assert.equal(round.card(2), "matched");
  assert.equal(round.pick(2), null);
  assert.deepEqual(round.score, { attempts: 2, pairs: 1, total: 2 });
  assert.equal(round.pick(1), "first");
  assert.equal(round.pick(3), "complete");
  assert.deepEqual(round.score, { attempts: 3, pairs: 2, total: 2 });
});
