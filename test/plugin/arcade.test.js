"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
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
  assert.equal(buttons.length, 4);
  assert.ok(buttons.some((button) => button.custom_id === "arcade_shop"));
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
  assert.equal(buttons.length, 4);
  assert.ok(buttons.some((button) => button.custom_id === "arcade_shop"));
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

test("claimDaily sukses tidak memuat placeholder mentah dan menampilkan 3 tombol navigasi", async (t) => {
  t.mock.method(contract, "claimDaily", async () => ({
    ok: true,
    amount: 50,
    balance: 1970,
  }));
  let payload;
  await arcade.claimDaily(
    {
      deferred: true,
      editReply(value) {
        payload = value;
      },
    },
    {
      id: "123",
      displayName: "Ryaa",
      username: "Ryaa",
      displayAvatarURL: () => "https://cdn.discordapp.com/embed/avatars/0.png",
    },
    "id",
  );
  const json = JSON.stringify(payload.components);
  assert.doesNotMatch(json, /\{amount\}|\{balance\}/);
  assert.match(json, /\+50 MP/);
  assert.match(json, /1\.970/);
  assert.match(json, /<:NauraGameMedal:1577871538676564110>/);
  const rows = payload.components[0].components.filter(
    (item) => item.type === 1,
  );
  const buttons = rows.flatMap((row) =>
    typeof row.toJSON === "function" ? row.toJSON().components : row.components,
  );
  assert.equal(buttons.length, 3);
  assert.deepEqual(
    buttons.map((b) => b.custom_id),
    ["arcade_hub", "arcade_profile", "arcade_leaderboard"],
  );
  assert.ok(
    buttons.every((button) => /^\d{17,20}$/.test(button.emoji?.id || "")),
  );
});

test("claimDaily gagal tidak membocorkan raw locale key", async (t) => {
  for (const reason of [
    "ALREADY_CLAIMED",
    "INVALID_USER",
    "CLAIM_UNAVAILABLE",
  ]) {
    t.mock.method(contract, "claimDaily", async () => ({
      ok: false,
      reason,
      balance: 120,
    }));
    let payload;
    await arcade.claimDaily(
      {
        deferred: true,
        editReply(value) {
          payload = value;
        },
      },
      {
        id: "123",
        displayName: "Ryaa",
        displayAvatarURL: () =>
          "https://cdn.discordapp.com/embed/avatars/0.png",
      },
      "id",
    );
    const json = JSON.stringify(payload.components);
    assert.doesNotMatch(
      json,
      /arcade\.daily\.(failed|invalid_user|claim_unavailable|already_claimed)/,
    );
    t.mock.restoreAll();
  }
});

test("playGame dengan saldo MP kurang menginterpolasi nilai saldo", async (t) => {
  t.mock.method(cacheManager, "getUserProfile", async () => ({
    userId: "123",
    medaliPermainan: 2,
  }));
  t.mock.method(cacheManager, "getUserSurvival", async () => ({
    userId: "123",
  }));
  t.mock.method(ArcadeEngine, "preGame", async () => ({
    ok: false,
    balance: 2,
    reason: "INSUFFICIENT_MP",
  }));
  let payload;
  await arcade.playGame(
    {
      deferred: true,
      options: { getString: () => "trivia" },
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
  const json = JSON.stringify(payload.components);
  assert.doesNotMatch(json, /\{balance\}/);
  assert.match(json, /2 MP/);
});

test("seluruh file plugin/arcade dan typeRaceModal bersih dari starFragments dan Sukamaju Koin", () => {
  const arcadeDir = path.join(__dirname, "..", "..", "plugin", "arcade");
  const files = [
    path.join(
      __dirname,
      "..",
      "..",
      "src",
      "interactions",
      "modals",
      "typeRaceModal.js",
    ),
  ];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".js")) files.push(full);
    }
  }
  walk(arcadeDir);
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(
      src,
      /starFragments|Sukamaju Koin/,
      `Found legacy SC reference in ${file}`,
    );
  }
});
