"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const arcade = require("../../plugin/arcade/arcade");
const contract = require("../../src/domain/contracts/arcadeContract");
const ArcadeEngine = require("../../src/arcade/arcadeEngine");
const cacheManager = require("../../src/managers/cacheManager");
const ui = require("../../src/config/ui");

test("hub arcade mengirim emoji aplikasi dalam menu dan tombol Discord", async (t) => {
  t.mock.method(contract, "getBalance", async () => 42);
  t.mock.method(contract, "hasClaimedDaily", async () => false);
  let payload;
  await arcade.showHub(
    {
      deferred: true,
      editReply(value) {
        payload = value;
      },
    },
    {
      id: "123",
      displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png",
    },
    "id",
  );
  const container = payload.components[0];
  const rows = container.components
    .filter((item) => item.type === 1)
    .map((row) => (typeof row.toJSON === "function" ? row.toJSON() : row));
  const menu = rows
    .flatMap((row) => row.components)
    .find((item) => item.type === 3);
  assert.equal(
    menu.options.length,
    Math.min(
      25,
      Object.keys(arcade.ALL_GAMES).filter((key) => key !== "leaderboard")
        .length,
    ),
  );
  assert.ok(
    menu.options.every((option) => /^\d{17,20}$/.test(option.emoji?.id || "")),
  );
  assert.equal(
    menu.options.find((option) => option.value === "blackjack").emoji.id,
    ui.parseEmoji(ui.getEmoji("card_deck")).id,
  );
  const buttons = rows
    .flatMap((row) => row.components)
    .filter((item) => item.type === 2);
  assert.equal(buttons.length, 3);
  assert.ok(
    buttons.every((button) => /^\d{17,20}$/.test(button.emoji?.id || "")),
  );
  assert.match(
    JSON.stringify(payload.components),
    /<:NauraGameMedal:1577871538676564110>/,
  );
});

test("profil arcade menampilkan ikon game dan tombol tanpa nilai undefined", async (t) => {
  t.mock.method(contract, "getBalance", async () => 42);
  t.mock.method(contract, "hasClaimedDaily", async () => false);
  let payload;
  await arcade.showProfile(
    {
      deferred: true,
      editReply(value) {
        payload = value;
      },
    },
    {
      id: "123",
      username: "Naura",
      displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png",
    },
    "id",
  );
  const json = JSON.stringify(payload.components);
  assert.doesNotMatch(json, /undefined/);
  assert.ok(json.includes(ui.getEmoji("card_deck")));
  const rows = payload.components[0].components.filter(
    (item) => item.type === 1,
  );
  const buttons = rows.flatMap((row) =>
    typeof row.toJSON === "function" ? row.toJSON().components : row.components,
  );
  assert.equal(buttons.length, 3);
  assert.ok(
    buttons.every((button) => /^\d{17,20}$/.test(button.emoji?.id || "")),
  );
});

test("game yang memerlukan opsi belum tersedia tidak memotong MP", async (t) => {
  const debit = t.mock.method(ArcadeEngine, "preGame", async () => ({
    ok: true,
  }));
  for (const game of ["duel", "wordle"]) {
    let payload;
    await arcade.playGame(
      {
        deferred: true,
        options: { getString: () => game },
        editReply(value) {
          payload = value;
        },
      },
      { id: "123" },
      "id",
    );
    assert.match(
      JSON.stringify(payload.components),
      /Tidak ada MP yang dipotong/,
    );
  }
  assert.equal(debit.mock.callCount(), 0);
});

test("kegagalan memuat konteks sebelum permainan tidak memotong MP", async (t) => {
  const debit = t.mock.method(ArcadeEngine, "preGame", async () => ({
    ok: true,
  }));
  t.mock.method(cacheManager, "getUserProfile", async () => {
    throw new Error("offline");
  });
  let payload;
  await arcade.playGame(
    {
      deferred: true,
      options: { getString: () => "trivia" },
      editReply(value) {
        payload = value;
      },
    },
    { id: "123" },
    "id",
  );
  assert.equal(debit.mock.callCount(), 0);
  assert.match(
    JSON.stringify(payload.components),
    /Tidak ada MP yang dipotong/,
  );
});
