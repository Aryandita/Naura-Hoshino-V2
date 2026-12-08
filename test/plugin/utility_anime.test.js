"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const command = require("../../plugin/utility/anime");
test("anime memberikan petunjuk ketika prefix tidak menyertakan judul", async () => {
  let replied = null;
  const interaction = {
    options: { getString: () => null },
    user: { id: "123", username: "tester" },
    reply: async (payload) => {
      replied = payload;
    },
    deferReply: async () => {
      throw new Error("Tidak boleh menunggu pencarian");
    },
  };
  await command.execute(interaction);
  assert.ok(replied);
  assert.match(JSON.stringify(replied), /Judul Anime Diperlukan/);
});
