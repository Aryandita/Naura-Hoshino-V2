"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const npcs = require("./npcs");
const { getGreeting } = require("./npcGreetings");
const { findPortrait } = require("../helpers/npcHelpers");

test("setiap NPC memiliki sapaan terkurasi dan identitas potret tersendiri", () => {
  const portraits = new Map();
  for (const [id, npc] of Object.entries(npcs)) {
    assert.equal(npc.id, id);
    assert.ok(getGreeting(id), `Sapaan ${id} belum tersedia`);
    assert.notEqual(getGreeting(id, 0), getGreeting(id, 2));
    assert.notEqual(getGreeting(id, 0, 12), getGreeting(id, 0, 22));
    if (npc.image) {
      assert.equal(
        portraits.has(npc.image),
        false,
        `Potret ${npc.image} dipakai oleh beberapa NPC`,
      );
      portraits.set(npc.image, id);
    }
  }
  assert.equal(getGreeting("npc_tidak_dikenal"), null);
});

test("NPC dengan aset cerita menggunakan potret miliknya sendiri", () => {
  for (const id of ["elsa_frost", "pak_wojo", "gargoyle_malakor"]) {
    const portrait = findPortrait(npcs[id]);
    assert.ok(portrait, id);
    assert.ok(portrait.endsWith(`${id}_neutral.png`), id);
  }
  assert.equal(findPortrait({ id: "../../unknown", image: null }), null);
  for (const id of ["ningsih", "gatot"]) {
    assert.ok(findPortrait(npcs[id]).endsWith(`${id}_profile_v2.png`), id);
  }
  for (const id of [
    "boris_es",
    "fatimah_salju",
    "pandai_es_tarek",
    "doro_penyelam",
  ]) {
    assert.ok(
      findPortrait(npcs[id]).endsWith(
        `${npcs[id].portraitStoryId}_neutral.png`,
      ),
      id,
    );
  }
});
