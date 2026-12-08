"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const cache = require("../../src/managers/cacheManager");
const statsHelper = require("../../src/survival/helpers/infoStats");
const vitals = require("../../src/survival/helpers/survivalVitals");
const pet = require("../../src/models/UserPet");
const npc = require("../../src/models/UserNPC");
const achievement = require("../../src/models/UserAchievement");
const pool = require("../../src/canvas/canvasWorkerPool");
const {
  measureTextLength,
  countComponents,
} = require("../../src/utils/componentBudget");

test("info menampilkan seluruh kelompok statistik dan melampirkan gambar profil", async (t) => {
  const survival = {
    hp: 100,
    hunger: 80,
    thirst: 80,
    stamina: 80,
    strength: 2,
    agility: 2,
    intelligence: 2,
    luck: 2,
    currentLocation: "desa",
    rpg_state: {},
  };
  t.mock.method(cache, "getUserProfile", async () => ({}));
  t.mock.method(cache, "getUserSurvival", async () => survival);
  t.mock.method(pet, "findAll", async () => []);
  t.mock.method(npc, "findAll", async () => []);
  t.mock.method(achievement, "findOrCreate", async () => [
    { activeTitle: null },
    false,
  ]);
  t.mock.method(vitals, "checkAndApplyEnergyReset", async () => ({
    formattedCountdown: "1 jam",
  }));
  t.mock.method(pool, "execute", async () => Buffer.from("dummy image"));
  t.mock.method(statsHelper, "buildStats", async () => ({
    level: 10,
    xp: 400,
    reqXP: 10000,
    maxStat: 50,
    maxHp: 300,
    hp: 100,
    hpBar: "HP BAR",
    hungerBar: "HUNGER BAR",
    thirstBar: "THIRST BAR",
    staminaBar: "STAMINA BAR",
    xpBar: "XP BAR",
    gear: {
      axe: true,
      pickaxe: true,
      rod: true,
      sword: true,
      armorCount: 0,
      armorNames: [],
    },
    rpgState: {},
    rebirthCount: 1,
    timeState: { emoji: "☀️", label: "siang" },
    weather: { emoji: "☀️", name: "cerah" },
    balances: [
      "Sukamaju Koin",
      "Pratama Dollar",
      "Voucher Beasiswa",
      "Berlian Adisha",
      "Medali Permainan",
    ].map((name) => ({ emoji: "💰", name, amount: 123 })),
    perks: {},
    friendshipBuffs: [],
    pet: { display: "Kucing", bonusStrength: 0, bonusLuck: 2 },
    locationName: "Desa Sukamaju",
    propertyName: "Rumah",
    difficulty: "Normal",
    difficultyEmoji: "⭐",
    isRegistered: true,
  }));
  const info = require("../../plugin/survival/subcommands/info");
  const user = {
    id: "123456789012345678",
    username: "Adventurer",
    displayName: "Adventurer",
    displayAvatarURL: () => "https://example.com/avatar.png",
  };
  let result;
  await info.execute({
    user,
    client: { user },
    deferred: true,
    editReply: async (payload) => {
      result = payload;
    },
  });
  const components = result.components[0].components;
  const text = JSON.stringify(components);
  for (const label of [
    "Dompet",
    "Progres Level",
    "Statistik RPG",
    "Orang-orang",
    "Berlian Adisha",
    "Medali Permainan",
  ])
    assert.ok(text.includes(label), label);
  assert.ok(text.includes("attachment://naura-survival.png"));
  assert.ok(result.files.some((file) => file.name === "naura-survival.png"));
  assert.ok(measureTextLength(components) <= 4000);
  assert.ok(countComponents(components) <= 40);
});
